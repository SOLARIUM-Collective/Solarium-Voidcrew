"""Offline regression tests for PR classification and safe label updates."""

from copy import deepcopy
import unittest
from unittest.mock import Mock, patch
from urllib.parse import quote

from tools.ci.label_pull_requests import (
    BOT, CONFLICT, MANUAL, GitHub, classify, label_owners, label_pr,
    load_rules, make_plan, meaningful_text,
)


RULES = load_rules()
CATALOG = [{'name': rule['label']} for rule in RULES] + [{'name': CONFLICT}]


def pull(**changes):
    result = {'state': 'open', 'title': 'Changes', 'body': '', 'mergeable': True,
              'head': {'ref': 'feature', 'sha': 'head'}, 'base': {'sha': 'base'},
              'labels': [], 'changed_files': 1}
    result.update(changes)
    return result


def event(label, actor=BOT, number=1, kind='labeled'):
    return {'id': number, 'event': kind, 'label': {'name': label},
            'actor': {'login': actor}}


class ClassificationTests(unittest.TestCase):
    def test_paths(self):
        cases = {
            'code/modules/example.dm': {'🧱 Код'},
            'tgui/packages/tgui/interfaces/Example.tsx': {'🧱 Код', '💬 TGUI'},
            '_maps/voidcrew/ships/test.dmm': {'🗺 Маппинг', '🚀 Корабли'},
            '_maps/RandomRuins/Lava/test.dmm': {'🗺 Маппинг', '🏔 Руинки'},
            'sound/voice/test.ogg': {'🔊 Звуки'},
            'icons/mob/test.dmi': {'🎨 Спрайты'},
            '.github/workflows/test.yml': {'🏭 Github'},
            'tools/ci/requirements.txt': {'🏭 Github', '📌 Зависимости'},
            'SQL/migrations/new.sql': {'📚 SQL'},
            'config/game_options.txt': {'🔮 Конфиги'},
            'game.dme': {'🗃 DME Edit'},
            'code/modules/admin/tools.dm': {'🧱 Код', '👮‍♂️ Админ'},
            'docs/contributing.md': {'documentation'},
            'Horusheresy': set(),
            'Astramilitarum': {'🧱 Код'},
        }
        for filename, expected in cases.items():
            with self.subTest(filename=filename):
                self.assertEqual(set(classify(pull(), [{'filename': filename}], RULES)), expected)

    def test_russian_submodule_description(self):
        result = classify(pull(title='The outpost', body='Добавил 2 моба и мапинг.'),
                          [{'filename': 'Horusheresy'}], RULES)
        self.assertEqual(set(result), {'⭐ Новое', '🗺 Маппинг'})

    def test_russian_audio_description(self):
        self.assertIn('🔊 Звуки', classify(pull(body='Добавлены голосовые реакции.'), [], RULES))

    def test_bug_and_feature_titles(self):
        for title, label in [('fix(ui): layout', '🚨 Баг'), ('Починить окно', '🚨 Баг'),
                             ('feat: ship browser', '⭐ Новое'), ('Добавил кнопку', '⭐ Новое')]:
            with self.subTest(title=title):
                self.assertIn(label, classify(pull(title=title), [], RULES))

    def test_template_hints_do_not_classify(self):
        body = '<!-- Добавил звуки -->\n> исправлена ошибка\n- [ ] Добавлены спрайты\n```dm\nруины\n```'
        self.assertEqual(classify(pull(body=body), [], RULES), {})

    def test_checked_checkbox_is_content(self):
        self.assertIn('⭐ Новое', classify(pull(body='- [x] Добавлена кнопка'), [], RULES))

    def test_unclosed_comment_and_fence(self):
        self.assertEqual(meaningful_text('Ок\n<!-- звуки'), 'Ок')
        self.assertEqual(meaningful_text('Ок\n~~~\nзвуки'), 'Ок')

    def test_mirror_branch(self):
        pr = pull(title='Upstream #123', head={'ref': 'mirror/upstream-123'})
        self.assertEqual(set(classify(pr, [], RULES)), {'🆙 Обновление апстрима', '🧲 Зеркало'})

    def test_mirror_titles(self):
        for title in ('Mirror PR #12', 'Mirrored pull request #12', '[mirror] Update'):
            with self.subTest(title=title):
                self.assertIn('🧲 Зеркало', classify(pull(title=title), [], RULES))
        self.assertNotIn('🧲 Зеркало', classify(pull(title='Зеркало карт'), [], RULES))

    def test_rename_includes_previous_path(self):
        self.assertIn('🔊 Звуки', classify(pull(), [{'filename': 'archive/asset',
                                                   'previous_filename': 'SOUND/test.ogg'}], RULES))

    def test_review_statuses_remain_manual(self):
        result = classify(pull(title='✅ Одобрено', body='❌ Отклонено, 🔪 Порезать'), [], RULES)
        self.assertFalse(MANUAL.intersection(result))

    def test_conflict_requires_explicit_false(self):
        for value in (None, True):
            self.assertNotIn(CONFLICT, classify(pull(mergeable=value), [], RULES))
        self.assertIn(CONFLICT, classify(pull(mergeable=False), [], RULES))


class PlanTests(unittest.TestCase):
    def plan(self, labels, matched=None, events=(), mergeable=True, catalog=None):
        return make_plan(pull(labels=[{'name': name} for name in labels], mergeable=mergeable),
                         matched or {}, RULES, CATALOG if catalog is None else catalog, events)

    def test_stale_manual_labels_preserved(self):
        result = self.plan(['🚨 Баг', '✅ Одобрено', 'custom'])
        self.assertEqual(result['remove'], [])
        self.assertEqual(result['preserved_manual'], ['🚨 Баг'])

    def test_stale_bot_labels_removed(self):
        self.assertEqual(self.plan(['🚨 Баг'], events=[event('🚨 Баг')])['remove'], ['🚨 Баг'])

    def test_human_readded_label_preserved(self):
        events = [event('🚨 Баг', number=1), event('🚨 Баг', number=2, kind='unlabeled'),
                  event('🚨 Баг', actor='maintainer', number=3)]
        self.assertEqual(self.plan(['🚨 Баг'], events=events)['remove'], [])
        self.assertEqual(label_owners(list(reversed(events))), {'🚨 баг': 'maintainer'})

    def test_unlabel_clears_owner(self):
        self.assertEqual(label_owners([event('bug'), event('bug', number=2, kind='unlabeled')]), {})

    def test_deleted_actor_is_not_treated_as_bot(self):
        deleted = event('🚨 Баг')
        deleted['actor'] = None
        self.assertEqual(self.plan(['🚨 Баг'], events=[deleted])['remove'], [])
        self.assertEqual(label_owners([{'id': 2, 'event': 'commented', 'label': None}]), {})

    def test_unknown_mergeability_preserves_conflict(self):
        self.assertEqual(self.plan([CONFLICT], events=[event(CONFLICT)], mergeable=None)['remove'], [])

    def test_resolved_conflict_removes_bot_label(self):
        self.assertEqual(self.plan([CONFLICT], events=[event(CONFLICT)])['remove'], [CONFLICT])

    def test_missing_and_archived_labels_not_added(self):
        for catalog in ([], [{'name': '🚨 Баг', 'archived_at': 'yesterday'}]):
            result = self.plan([], {'🚨 Баг': 'reason'}, catalog=catalog)
            self.assertEqual(result['add'], [])
            self.assertEqual(result['missing'], ['🚨 Баг'])

    def test_existing_bug_alias_not_duplicated(self):
        for alias in ('bug', 'Баг', 'BUG'):
            self.assertEqual(self.plan([alias], {'🚨 Баг': 'reason'})['add'], [])

    def test_current_labels_not_readded(self):
        self.assertEqual(self.plan(['🚨 Баг'], {'🚨 Баг': 'reason'})['add'], [])


class ApiTests(unittest.TestCase):
    def api(self, pr=None, files=None, fresh=None):
        pr = pr or pull(title='fix: layout', labels=[{'name': '🔊 Звуки'}])
        api = Mock()
        api.request.side_effect = [pr, deepcopy(pr) if fresh is None else fresh, None, None]
        api.pages.side_effect = [files if files is not None else [{'filename': 'code/test.dm'}],
                                 CATALOG, [event('🔊 Звуки')]]
        return api

    def test_dry_run_never_writes(self):
        api = self.api()
        result = label_pr(api, 'owner/repo', 84, RULES, dry_run=True)
        self.assertEqual(result['remove'], ['🔊 Звуки'])
        self.assertIn('🚨 Баг', result['add'])
        self.assertTrue(all(call.args[0] == 'GET' for call in api.request.call_args_list))

    def test_additive_post_and_encoded_delete(self):
        api = self.api()
        result = label_pr(api, 'owner/repo', 84, RULES)
        calls = api.request.call_args_list
        self.assertEqual(calls[2].args, ('POST', '/repos/owner/repo/issues/84/labels', {'labels': result['add']}))
        self.assertEqual(calls[3].args, ('DELETE', '/repos/owner/repo/issues/84/labels/' + quote('🔊 Звуки', safe='')))
        self.assertNotIn('PUT', [call.args[0] for call in calls])

    def test_closed_pr_skipped(self):
        api = self.api(pull(state='closed'))
        self.assertIn('skipped', label_pr(api, 'owner/repo', 84, RULES))
        api.pages.assert_not_called()

    def test_changes_during_read_abort(self):
        for key, value in [('head', {'sha': 'different'}), ('base', {'sha': 'different'}),
                           ('title', 'new title'), ('body', 'new body'), ('state', 'closed')]:
            with self.subTest(key=key):
                fresh = pull()
                fresh[key] = value
                api = self.api(pull(), fresh=fresh)
                with self.assertRaisesRegex(RuntimeError, 'PR changed'):
                    label_pr(api, 'owner/repo', 84, RULES)
                self.assertTrue(all(call.args[0] == 'GET' for call in api.request.call_args_list))

    def test_incomplete_file_list_aborts(self):
        with self.assertRaisesRegex(RuntimeError, 'incomplete'):
            label_pr(self.api(files=[]), 'owner/repo', 84, RULES)

    def test_file_limit_aborts_before_pagination(self):
        api = self.api(pull(changed_files=3001))
        with self.assertRaisesRegex(RuntimeError, '3000'):
            label_pr(api, 'owner/repo', 84, RULES)
        api.pages.assert_not_called()

    def test_unknown_mergeability_retried(self):
        api = self.api(pull(mergeable=None))
        api.request.side_effect = [pull(mergeable=None), pull(mergeable=None), pull(), pull()]
        with patch('tools.ci.label_pull_requests.time.sleep') as sleep:
            label_pr(api, 'owner/repo', 84, RULES, dry_run=True)
        self.assertEqual(sleep.call_count, 2)

    def test_all_file_pages_read(self):
        api = GitHub()
        api.request = Mock(side_effect=[[{'filename': 'code/test.dm'}] * 100, [{'filename': 'sound/test.ogg'}]])
        files = api.pages('/repos/owner/repo/pulls/84/files')
        self.assertEqual(len(files), 101)
        self.assertIn('page=2', api.request.call_args.args[1])

    def test_pagination_limit_raises(self):
        api = GitHub()
        api.request = Mock(return_value=[{}] * 100)
        with self.assertRaisesRegex(RuntimeError, 'safety limit'):
            api.pages('/events', max_pages=2)


if __name__ == '__main__':
    unittest.main()
