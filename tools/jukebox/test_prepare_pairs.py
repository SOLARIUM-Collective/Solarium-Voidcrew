"""Exercise the container logic with artificial pages, without requiring music files."""

import tempfile
import unittest
from pathlib import Path

from prepare_pairs import build, checksum, normalized, verify


def page(index, flags, payload):
    header = b"OggS\x00" + bytes([flags]) + bytes(8) + b"demo" + index.to_bytes(4, "little")
    data = bytearray(header + bytes(4) + bytes([1, len(payload)]) + payload)
    data[22:26] = checksum(data)
    return bytes(data)


class PairTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        (self.root / "sounds").mkdir()
        self.track = self.root / "sounds" / "test+80+10.ogg"
        self.data = page(0, 2, b"\x01vorbis") + page(1, 4, bytes(range(64)))
        self.track.write_bytes(self.data)
        self.folder = self.root / "streams"

    def test_distinct_copies_preserve_original(self):
        records = build(self.root, [self.track.name])
        self.assertEqual(verify(self.root), records)
        self.assertEqual(self.track.read_bytes(), self.data)
        copies = [p.read_bytes() for p in self.folder.glob("*.ogg")]
        self.assertEqual(len(set(copies + [self.data])), 3)
        for copy in copies:
            self.assertEqual(normalized(self.data), normalized(copy))
        with self.assertRaises(ValueError):
            build(self.root, [self.track.name])

    def test_reject_bad_input_without_publishing(self):
        for names in (["../" + self.track.name], [self.track.name] * 2):
            with self.assertRaises(ValueError):
                build(self.root, names)
        for data in (self.data[:-1], self.data[:-1] + b"!", b""):
            self.track.write_bytes(data)
            with self.assertRaises(ValueError):
                build(self.root, [self.track.name])
        self.assertEqual(list(self.root.iterdir()), [self.root / "sounds"])

    def test_detect_stale_source_and_duplicate_stream(self):
        build(self.root, [self.track.name])
        self.track.write_bytes(self.data[:-1])
        with self.assertRaises(ValueError):
            verify(self.root)
        self.track.write_bytes(self.data)
        a, b = sorted(self.folder.glob("*.ogg"))
        b.write_bytes(a.read_bytes())
        with self.assertRaises(ValueError):
            verify(self.root)


if __name__ == "__main__":
    unittest.main()
