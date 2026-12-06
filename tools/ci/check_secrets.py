"""Check Git changes for credentials and local files. Reports never include matched values."""

import argparse
import json
import re
import subprocess
import sys
from pathlib import PurePosixPath


TOKEN_RULES = tuple((name, re.compile(pattern, re.IGNORECASE)) for name, pattern in (
    ('Discord webhook', r'https://(?:canary\.|ptb\.)?discord(?:app)?\.com/api/(?:v\d+/)?webhooks/\d{17,22}/[\w-]{25,}'),
    ('GitHub token', r'\b(?:gh[pousr]_[a-z0-9]{36,}|github_pat_[a-z0-9_]{40,})\b'),
    ('AWS access key ID', r'\b(?:AKIA|ASIA)[A-Z0-9]{16}\b'),
    ('Private key', r'-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----'),
    ('Signed AWS URL', r'[?&]x-amz-signature=[a-f0-9]{64}\b'),
    ('Database URL with password', r'\b(?:mysql|mariadb|postgres(?:ql)?|redis|amqp)(?:s)?://[^\s:/@]+:[^\s/@]+@'),
))

CONFIG_KEYS = r'HUB_PASSWORD|COMMS_KEY|FEEDBACK_PASSWORD|TTS_HTTP_TOKEN|WEBHOOK_SECRET|AWS_SECRET_ACCESS_KEY'
CONFIG_ASSIGNMENT = re.compile(rf'\b(?:{CONFIG_KEYS})[\'\"]?\s*[:=]\s*([\'\"])(.*?)\1', re.IGNORECASE)
BYOND_SETTING = re.compile(rf'^\s*(?:{CONFIG_KEYS})\s+([^\s].*)$', re.IGNORECASE)
PLACEHOLDER = re.compile(r'\$\{[a-z_][a-z0-9_]*\}|<[a-z_][a-z0-9_]*>', re.IGNORECASE)
HUNK = re.compile(rb'^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@')

DIFF_OPTIONS = ('--no-color', '--no-ext-diff', '--no-textconv', '--no-renames',
                '--ignore-submodules=all', '--diff-filter=AMT')


def local_file(path):
    file = PurePosixPath(path.lower())
    if file.parts[:1] == ('data',):
        return 'Runtime data file'
    if file.parts[:2] == ('configuration', 'secrets') or file.as_posix() in {
        'config/dev_overrides.txt', 'config/secrets.txt',
    }:
        return 'Local secrets or overrides file'
    if set(file.parts) & {'.aws', '.ssh'} or file.name == '.env' or (
        file.name.startswith('.env.') and file.name != '.env.example'
    ):
        return 'Local credentials or environment file'
    if file.suffix in {'.p12', '.pfx', '.sqlite', '.sqlite3'}:
        return 'Local key store or database file'
    return None


def credential_types(line, path=''):
    for label, pattern in TOKEN_RULES:
        if pattern.search(line):
            yield label

    values = [match[2] for match in CONFIG_ASSIGNMENT.finditer(line)]
    if path.lower().startswith('config/') and path.lower().endswith('.txt'):
        setting = BYOND_SETTING.match(line)
        if setting:
            values.append(setting[1].strip().strip('"\''))
    if any(value.strip() and not PLACEHOLDER.fullmatch(value.strip()) for value in values):
        yield 'Hardcoded project credential'


def safe_path(path):
    if any(credential_types(path)):
        return '"[masked filename]"'
    return json.dumps(path, ensure_ascii=True)


def scan(command, refs):
    git = ('git', command, *DIFF_OPTIONS)
    names = subprocess.check_output((*git, '--name-only', '-z', *refs, '--'), stderr=subprocess.DEVNULL)
    paths = names.decode('utf-8', errors='surrogateescape').split('\0')[:-1]
    findings = [(path, None, reason) for path in paths if (reason := local_file(path))]

    with subprocess.Popen((*git, '--unified=0', *refs, '--'), stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL) as diff:
        index = -1
        previous_header = None
        line_number = None
        for line in diff.stdout:
            if line.startswith(b'diff --git '):
                # Git emits two patch sections when switching between a regular file and a symlink.
                if line != previous_header:
                    index += 1
                    previous_header = line
                line_number = None
                continue
            hunk = HUNK.match(line)
            if hunk:
                line_number = int(hunk[1])
                continue
            if line_number is None:
                continue
            if line.startswith(b'+'):
                if index < 0 or index >= len(paths):
                    raise ValueError('Git patch and filename list do not match.')
                content = line[1:].decode('utf-8', errors='replace').rstrip('\r\n')
                findings.extend((paths[index], line_number, label)
                                for label in credential_types(content, paths[index]))
                line_number += 1
            elif line.startswith(b' '):
                line_number += 1
        if diff.wait() or index + 1 != len(paths):
            raise ValueError('Git patch and filename list do not match.')
    return findings


def print_findings(findings, commit=None):
    prefix = f'{commit[:12]} ' if commit else ''
    for path, number, label in findings:
        location = f'{safe_path(path)}:{number}' if number else safe_path(path)
        print(f'{prefix}{location}: {label}')
    return bool(findings)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--staged', action='store_true', help='Check files in the Git index.')
    mode.add_argument('--base', help='Compare the current commit with this base commit.')
    parser.add_argument('--history', action='store_true', help='Check each commit after --base.')
    args = parser.parse_args(argv)
    if args.history and not args.base:
        parser.error('--history requires --base.')

    try:
        if args.staged:
            return int(print_findings(scan('diff', ('--cached',))))
        base = subprocess.check_output(('git', 'rev-parse', '--verify', '--end-of-options',
                                        f'{args.base}^{{commit}}'), stderr=subprocess.DEVNULL).decode().strip()
        if not args.history:
            return int(print_findings(scan('diff', (base, 'HEAD'))))

        commits = subprocess.check_output(('git', 'rev-list', f'{base}..HEAD'),
                                          stderr=subprocess.DEVNULL).decode().splitlines()
        found = False
        for commit in commits:
            refs = ('-r', '--root', '--no-commit-id', '--diff-merges=first-parent', commit)
            if print_findings(scan('diff-tree', refs), commit):
                found = True
        return int(found)
    except (OSError, ValueError, subprocess.CalledProcessError):
        print('Secret check could not read the selected Git changes.', file=sys.stderr)
        return 2


if __name__ == '__main__':
    sys.exit(main())
