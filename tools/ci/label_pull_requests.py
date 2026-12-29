"""Assign existing PR labels using trusted rules, paths and Russian/English text.

Preview: python -m tools.ci.label_pull_requests --repo OWNER/REPO --pr 84 --dry-run
Actions uses GITHUB_TOKEN; local writes require GH_TOKEN. No PR code is executed.
Rules live in .github/pr_label_rules.json. Paths use case-insensitive fnmatch
(a '*' can match directory separators). A rule matches any path or expression.
Manual labels are retained. Stale configured labels are removed only when their
latest label event belongs to github-actions[bot]. Reviews remain manual.

Same-repository PRs are labeled on pull_request events. Every half hour,
the default branch checks forks, conflicts and PRs without labels.
To process a specific PR immediately, run
Actions > Метки PR > Run workflow, supply pr_number, and optionally dry_run.
Submodule contents are not expanded: describe those changes in the PR text.
This is a deterministic classifier, not an LLM; edit the JSON rules to tune it.
"""

import argparse
from fnmatch import fnmatchcase
import json
import os
from pathlib import Path
import re
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen


RULES = Path(__file__).resolve().parents[2] / '.github/pr_label_rules.json'
CONFLICT = '🔥 Merge Conflict'
BOT = 'github-actions[bot]'
MANUAL = {'✅ Одобрено', '❌ Отклонено', '🛑 Есть проблемы 🛑', '🔪 Порезать'}


def load_rules(path=RULES):
    document = json.loads(Path(path).read_text(encoding='utf-8'))
    if set(document) != {'rules'} or not isinstance(document['rules'], list):
        raise ValueError('Expected a rules array in the label configuration.')
    seen = set()
    for rule in document['rules']:
        if not isinstance(rule, dict) or set(rule) - {'label', 'description', 'paths', 'title', 'text', 'branch', 'aliases'}:
            raise ValueError('Unknown label rule fields.')
        label = rule.get('label')
        if not isinstance(label, str) or not label.strip() or label.casefold() in seen:
            raise ValueError('Each rule needs a unique label name.')
        if label in MANUAL or label == CONFLICT:
            raise ValueError(f'{label}: review and conflict states are not keyword rules.')
        seen.add(label.casefold())
        if not any(rule.get(key) for key in ('paths', 'title', 'text', 'branch')):
            raise ValueError(f'{label}: rule has no conditions.')
        for key in ('paths', 'title', 'text', 'branch', 'aliases'):
            values = rule.get(key, [])
            if not isinstance(values, list) or not all(isinstance(value, str) and value for value in values):
                raise ValueError(f'{label}: {key} must be an array of nonempty strings.')
            if key in ('title', 'text', 'branch'):
                for value in values:
                    re.compile(value, re.IGNORECASE)
    return document['rules']


def meaningful_text(text):
    """Template hints, quoted text and code samples are not the PR's intent."""
    text = re.sub(r'<!--(?:.*?-->|.*\Z)', '', text or '', flags=re.DOTALL)
    output, fence = [], None
    for line in text.splitlines():
        stripped = line.lstrip()
        opening = re.match(r'(`{3,}|~{3,})', stripped)
        if opening:
            token = opening[1]
            if fence is None:
                fence = token
            elif token[0] == fence[0] and len(token) >= len(fence):
                fence = None
            continue
        if fence or stripped.startswith('>') or re.match(r'[-*+]\s+\[\s\]', stripped):
            continue
        output.append(line)
    return '\n'.join(output)


def classify(pr, files, rules):
    paths = set()
    for file in files:
        for key in ('filename', 'previous_filename'):
            if file.get(key):
                paths.add(file[key].replace('\\', '/').casefold())
    title = meaningful_text(pr.get('title', ''))
    subjects = {'title': title, 'text': title + '\n' + meaningful_text(pr.get('body', '')),
                'branch': pr.get('head', {}).get('ref', '')}
    matched = {}
    for rule in rules:
        by_path = any(fnmatchcase(path, pattern.casefold()) for path in paths for pattern in rule.get('paths', []))
        by_text = any(re.search(pattern, subjects[key], re.IGNORECASE)
                      for key in subjects for pattern in rule.get(key, []))
        if by_path or by_text:
            matched[rule['label']] = rule.get('description', rule['label'])
    if pr.get('mergeable') is False:
        matched[CONFLICT] = 'GitHub reports unresolved merge conflicts.'
    return matched


def label_owners(events):
    owners = {}
    for event in sorted(events, key=lambda item: item.get('id', 0)):
        name = (event.get('label') or {}).get('name', '').casefold()
        if event.get('event') == 'labeled':
            owners[name] = (event.get('actor') or {}).get('login', '')
        elif event.get('event') == 'unlabeled':
            owners.pop(name, None)
    return owners


def make_plan(pr, matched, rules, available, events):
    catalog = {item['name'].casefold(): item['name'] for item in available if not item.get('archived_at')}
    current = {item['name'].casefold(): item['name'] for item in pr.get('labels', [])}
    wanted = {name.casefold() for name in matched}
    managed = {rule['label'].casefold() for rule in rules} | {CONFLICT.casefold()}
    # GitHub computes mergeability asynchronously. Unknown never means resolved.
    if pr.get('mergeable') is None:
        managed.discard(CONFLICT.casefold())
    owners = label_owners(events)
    aliases = {rule['label'].casefold(): {alias.casefold() for alias in rule.get('aliases', [])} for rule in rules}
    additions = {catalog[name] for name in wanted - current.keys() if name in catalog
                 and not aliases.get(name, set()).intersection(current)}
    stale = (current.keys() & managed) - wanted
    removals = {current[name] for name in stale if owners.get(name) == BOT}
    return {
        'add': sorted(additions),
        'remove': sorted(removals),
        'matched': matched,
        'missing': sorted(name for name in matched if name.casefold() not in catalog),
        'preserved_manual': sorted(current[name] for name in stale if owners.get(name) != BOT),
    }


class GitHub:
    def __init__(self, token=None):
        self.token = token

    def request(self, method, path, payload=None):
        headers = {'Accept': 'application/vnd.github+json', 'User-Agent': 'Solarium-PR-Labels',
                   'X-GitHub-Api-Version': '2022-11-28'}
        if self.token:
            headers['Authorization'] = 'Bearer ' + self.token
        data = None if payload is None else json.dumps(payload).encode('utf-8')
        if data is not None:
            headers['Content-Type'] = 'application/json'
        request = Request('https://api.github.com' + path, data=data, headers=headers, method=method)
        for attempt in range(3):
            try:
                with urlopen(request, timeout=20) as response:
                    body = response.read()
                    return json.loads(body) if body else None
            except HTTPError as error:
                if method == 'DELETE' and error.code == 404:
                    return None  # Already removed, possibly by a maintainer.
                if error.code in (429, 500, 502, 503, 504) and attempt < 2:
                    time.sleep(2 ** attempt)
                    continue
                raise RuntimeError(f'GitHub {method} {path}: HTTP {error.code}') from None
            except (URLError, TimeoutError) as error:
                if attempt < 2:
                    time.sleep(2 ** attempt)
                    continue
                raise RuntimeError(f'GitHub {method} {path}: connection failed') from error

    def pages(self, path, max_pages=100):
        result = []
        separator = '&' if '?' in path else '?'
        for page in range(1, max_pages + 1):
            items = self.request('GET', f'{path}{separator}per_page=100&page={page}')
            if not isinstance(items, list):
                raise RuntimeError('Expected a paginated GitHub array.')
            result.extend(items)
            if len(items) < 100:
                return result
        raise RuntimeError('GitHub pagination exceeded the safety limit; labels were not changed.')


def snapshot(pr):
    return (pr.get('state'), pr.get('title'), pr.get('body'),
            pr.get('head', {}).get('sha'), pr.get('base', {}).get('sha'))


def label_pr(api, repo, number, rules, dry_run=False):
    prefix = f'/repos/{repo}'
    endpoint = f'{prefix}/pulls/{number}'
    pr = api.request('GET', endpoint)
    if pr.get('state') != 'open' and not dry_run:
        return {'skipped': 'PR is closed.'}
    for _ in range(2):
        if pr.get('mergeable') is not None or pr.get('state') != 'open':
            break
        time.sleep(1)
        pr = api.request('GET', endpoint)
    if pr.get('changed_files', 0) > 3000:
        raise RuntimeError('GitHub exposes at most 3000 changed files; labels were not changed.')
    files = api.pages(endpoint + '/files', max_pages=31)
    if 'changed_files' in pr and len(files) != pr['changed_files']:
        raise RuntimeError('The file list is incomplete or the PR changed; retry the workflow.')
    available = api.pages(prefix + '/labels')
    fresh = api.request('GET', endpoint)
    if snapshot(pr) != snapshot(fresh):
        raise RuntimeError('The PR changed while reading its files; retry the workflow.')
    events = api.pages(f'{prefix}/issues/{number}/events')
    plan = make_plan(fresh, classify(fresh, files, rules), rules, available, events)
    if not dry_run:
        if plan['add']:
            # Additive POST, never PUT: unrelated/manual labels stay in place.
            api.request('POST', f'{prefix}/issues/{number}/labels', {'labels': plan['add']})
        for label in plan['remove']:
            api.request('DELETE', f'{prefix}/issues/{number}/labels/{quote(label, safe="")}')
    return plan


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', default=os.environ.get('GITHUB_REPOSITORY'))
    parser.add_argument('--pr', type=int)
    parser.add_argument('--rules', type=Path, default=RULES)
    parser.add_argument('--dry-run', action='store_true')
    args = parser.parse_args(argv)
    try:
        if not args.repo or not re.fullmatch(r'[\w.-]+/[\w.-]+', args.repo) or any(part in ('.', '..') for part in args.repo.split('/')):
            raise ValueError('Provide OWNER/REPO through --repo or GITHUB_REPOSITORY.')
        number = args.pr
        if number is None and os.environ.get('PR_NUMBER', '').strip():
            number = int(os.environ['PR_NUMBER'])
        if number is None and os.environ.get('GITHUB_EVENT_PATH'):
            event = json.loads(Path(os.environ['GITHUB_EVENT_PATH']).read_text(encoding='utf-8'))
            number = event.get('pull_request', {}).get('number')
        if not isinstance(number, int) or isinstance(number, bool) or number < 1:
            raise ValueError('Provide a positive PR number.')
        dry_run = args.dry_run or os.environ.get('DRY_RUN', '').lower() == 'true'
        token = os.environ.get('GH_TOKEN') or os.environ.get('GITHUB_TOKEN')
        if not dry_run and not token:
            raise ValueError('GH_TOKEN is required to apply labels; use --dry-run to preview.')
        plan = label_pr(GitHub(token), args.repo, number, load_rules(args.rules), dry_run)
        if hasattr(sys.stdout, 'reconfigure'):
            sys.stdout.reconfigure(encoding='utf-8')
        print(json.dumps({'pr': number, 'dry_run': dry_run, **plan}, ensure_ascii=False, indent=2))
        summary = os.environ.get('GITHUB_STEP_SUMMARY')
        if summary:
            with open(summary, 'a', encoding='utf-8') as output:
                output.write(f'### Метки PR #{number}\n\n')
                if 'skipped' in plan:
                    output.write(plan['skipped'] + '\n')
                else:
                    for action, key in [('Добавить', 'add'), ('Снять автоматические', 'remove'), ('Сохранить ручные', 'preserved_manual'), ('Нет в репозитории', 'missing')]:
                        output.write(f'- {action}: {", ".join(plan[key]) or "—"}\n')
                    if dry_run:
                        output.write('\nПредпросмотр: метки не изменялись.\n')
        return 0
    except (ValueError, RuntimeError, OSError, re.error) as error:
        print(f'PR labels: {error}', file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
