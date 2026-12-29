"""Prepare two byte-distinct Ogg Vorbis streams per selected jukebox track."""

import argparse
import hashlib
import json
import uuid
from pathlib import Path


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def crc_table():
    # Ogg uses the non-reflected polynomial with a zero seed and no final XOR.
    table = []
    for value in range(256):
        value <<= 24
        for _ in range(8):
            value = ((value << 1) ^ (0x04C11DB7 if value & 0x80000000 else 0)) & 0xFFFFFFFF
        table.append(value)
    return table


CRC = crc_table()


def checksum(page):
    result = 0
    for byte in page:
        result = ((result << 8) & 0xFFFFFFFF) ^ CRC[(result >> 24) ^ byte]
    return result.to_bytes(4, "little")


def pages(data):
    start = 0
    index = 0
    serial = data[14:18]
    while start < len(data):
        header = data[start:start + 27]
        require(len(header) == 27 and header[:5] == b"OggS\x00", "invalid Ogg page")
        payload = start + 27 + header[26]
        end = payload + sum(data[start + 27:payload])
        require(end <= len(data), "truncated Ogg page")
        if index == 0:
            require(data[payload:payload + 7] == b"\x01vorbis", "expected Ogg Vorbis")
        require(header[14:18] == serial, "chained or multiplexed stream")
        require(int.from_bytes(header[18:22], "little") == index, "out-of-order page")
        require(bool(header[5] & 2) == (start == 0), "invalid first page flag")
        require(bool(header[5] & 4) == (end == len(data)), "invalid last page flag")
        yield start, end
        index += 1
        start = end
    require(index >= 2, "incomplete Ogg stream")


def normalized(data):
    """Compare all bytes except the serial and checksum, after verifying each page."""
    out = bytearray(data)
    for start, end in pages(data):
        out[start + 22:start + 26] = bytes(4)
        require(checksum(out[start:end]) == data[start + 22:start + 26], "bad Ogg checksum")
        out[start + 14:start + 18] = bytes(4)
    return digest(out)


def copy_pages(data, serial):
    out = bytearray(data)
    for start, end in pages(data):
        out[start + 14:start + 18] = serial
        out[start + 22:start + 26] = bytes(4)
        out[start + 22:start + 26] = checksum(out[start:end])
    return out


def read_track(root, name):
    require(Path(name).name == name and not Path(name).drive, "expected a file name")
    require(name.lower().endswith(".ogg") and len(name.split("+")) == 3, "invalid track name")
    path = root / "sounds" / name
    require(path.is_file() and not path.is_symlink(), f"missing or unsafe track {name}")
    return path.read_bytes()


def verify(root, folder=None):
    folder = folder or root / "streams"
    require(not folder.is_symlink() and folder.resolve().parent == root.resolve(), "unsafe directory")
    records = json.loads((folder / "pairs.json").read_text(encoding="utf-8"))
    require(isinstance(records, dict) and records, "missing track list")
    expected = {"pairs.json"}
    seen = set()
    for name, entry in records.items():
        original = read_track(root, name)
        require(digest(original) == entry["source"] and len(original) == entry["bytes"], "stale source")
        reference = normalized(original)
        require(reference == entry["normalized"], "unexpected original payload")
        serials = {original[14:18], bytes(4)}
        for tag in ("a", "b"):
            key = f"{tag}-{name}"
            expected.add(key)
            path = folder / key
            require(path.is_file() and not path.is_symlink(), f"missing or unsafe copy {key}")
            copy = path.read_bytes()
            require(len(copy) == len(original) and digest(copy) == entry[tag], "changed copy")
            require(entry[tag] not in seen and copy[14:18] not in serials, "duplicate copy")
            require(normalized(copy) == reference, "audio packets changed")
            serials.add(copy[14:18])
            seen.add(entry[tag])
    require(expected == {p.name for p in folder.iterdir()}, "unexpected files in streams")
    return records


def build(root, names):
    dest = root / "streams"
    require(not dest.exists() and not dest.is_symlink(), "use a fresh catalog or --verify")
    require(names and len({n.casefold() for n in names}) == len(names), "select unique tracks")
    records = {}
    used = set()
    # Inherit the catalog's permissions. Publish both copies together after verification.
    staging = root / (".pair-build-" + uuid.uuid4().hex)
    staging.mkdir()
    created = []
    try:
        for name in names:
            data = read_track(root, name)
            entry = dict(source=digest(data), bytes=len(data), normalized=normalized(data))
            used.add(data[14:18])
            for tag in ("a", "b"):
                key = f"{tag}-{name}"
                attempt = 0
                while True:
                    seed = (key + entry["source"] + str(attempt)).encode("utf-8")
                    serial = hashlib.sha256(seed).digest()[:4]
                    if serial != bytes(4) and serial not in used:
                        break
                    attempt += 1
                used.add(serial)
                copy = copy_pages(data, serial)
                with (staging / key).open("xb") as output:
                    created.append(staging / key)
                    output.write(copy)
                entry[tag] = digest(copy)
            records[name] = entry
        with (staging / "pairs.json").open("x", encoding="utf-8") as output:
            created.append(staging / "pairs.json")
            json.dump(records, output, indent=2)
        verify(root, staging)
        require(not dest.exists() and not dest.is_symlink(), "destination appeared")
        staging.rename(dest)
    except Exception:
        for path in created:
            path.unlink(missing_ok=True)
        staging.rmdir()
        raise
    return records


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path, help="jukebox_music directory containing sounds/")
    parser.add_argument("names", nargs="*", help="file names from sounds/ to prepare")
    parser.add_argument("--verify", action="store_true", help="check all prepared pairs")
    args = parser.parse_args()
    if args.verify == bool(args.names):
        parser.error("supply track names or --verify")
    try:
        manifest = verify(args.root) if args.verify else build(args.root, args.names)
    except (ValueError, OSError, KeyError, TypeError) as error:
        parser.error(str(error))
    print("Validated pairs", len(manifest), "extra bytes", sum(r["bytes"] * 2 for r in manifest.values()))
