import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from tools.ci.check_secrets import credential_types, safe_path


SCANNER = Path(__file__).with_name('check_secrets.py').resolve()


class SecretCheckTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        hooks = self.root / 'empty-hooks'
        hooks.mkdir()
        self.git('init', '-q')
        self.git('config', 'core.hooksPath', str(hooks))
        self.git('config', 'user.name', 'Fixture')
        self.git('config', 'user.email', 'fixture@example.invalid')
        self.git('commit', '-qm', 'base', '--allow-empty')

    def git(self, *args):
        return subprocess.check_output(('git', *args), cwd=self.root, stderr=subprocess.PIPE, text=True).strip()

    def scan(self, *args):
        return subprocess.run((sys.executable, str(SCANNER), *args), cwd=self.root,
                              capture_output=True, text=True)

    def write(self, name, content):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding='utf-8')

    def test_scans_index_and_masks_credentials(self):
        webhook = 'https://discord.com/api/' + 'webhooks/' + '9' * 18 + '/' + 's' * 40
        self.write('notes with spaces.txt', f'comment\n{webhook}\n')
        self.git('add', '--', 'notes with spaces.txt')
        self.write('notes with spaces.txt', 'unstaged replacement\n')
        result = self.scan('--staged')
        self.assertEqual(1, result.returncode)
        self.assertIn('"notes with spaces.txt":2: Discord webhook', result.stdout)
        self.assertNotIn(webhook, result.stdout + result.stderr)

    def test_config_values_and_credential_formats(self):
        self.assertEqual(['Hardcoded project credential'], list(credential_types(
            'FEEDBACK_' + 'PASSWORD fixture-only', 'config/dbconfig.txt')))
        self.assertFalse(list(credential_types('COMMS_' + 'KEY ${KEY}', 'config/comms.txt')))
        self.assertFalse(list(credential_types('# HUB_' + 'PASSWORD none', 'config/config.txt')))
        self.assertEqual(['Private key'], list(credential_types('-----BEGIN OPENSSH ' + 'PRIVATE KEY-----')))
        token = 'ghp' + '_' + 'x' * 36
        self.assertEqual('"[masked filename]"', safe_path(token + '.txt'))

    def test_rejects_local_files_even_if_binary_and_allows_example(self):
        database = self.root / 'fixture.sqlite3'
        database.write_bytes(b'\x00fixture')
        self.write('.env.example', 'VARIABLE=\n')
        self.write('Configuration/Secrets/local.json', '{}\n')
        self.git('add', '--all')
        result = self.scan('--staged')
        self.assertEqual(1, result.returncode)
        self.assertIn('"fixture.sqlite3": Local key store or database file', result.stdout)
        self.assertIn('"Configuration/Secrets/local.json": Local secrets or overrides file', result.stdout)
        self.assertNotIn('.env.example', result.stdout)

    def test_commit_history_finds_a_removed_secret(self):
        base = self.git('rev-parse', 'HEAD')
        token = 'ghp' + '_' + 'p' * 36
        self.write('file.txt', token + '\n')
        self.git('add', 'file.txt')
        self.git('commit', '-qm', 'one')
        added_by = self.git('rev-parse', '--short=12', 'HEAD')
        self.git('rm', '-q', 'file.txt')
        self.git('commit', '-qm', 'two')
        self.assertEqual(0, self.scan('--base', base).returncode)
        result = self.scan('--base', base, '--history')
        self.assertEqual(1, result.returncode)
        self.assertIn(f'{added_by} "file.txt":1: GitHub token', result.stdout)
        self.assertNotIn(token, result.stdout + result.stderr)

    def test_reports_only_added_lines(self):
        token = 'ghp' + '_' + 'z' * 36
        self.write('file.txt', token + '\n')
        self.git('add', 'file.txt')
        self.git('commit', '-qm', 'existing')
        self.write('file.txt', token + '\nordinary text\n')
        self.git('add', 'file.txt')
        self.assertEqual(0, self.scan('--staged').returncode)
        self.assertEqual(2, self.scan('--base', 'missing-revision').returncode)


if __name__ == '__main__':
    unittest.main()
