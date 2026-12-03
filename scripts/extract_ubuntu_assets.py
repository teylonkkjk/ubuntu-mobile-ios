"""Engenharia reversa direta da ISO ubuntu-26.04.1-desktop-amd64.iso usando apenas stdlib."""

from __future__ import annotations

import json
import lzma
import os
import re
import struct
import sys
import zlib
from pathlib import Path

ISO_PATH = Path(sys.argv[1] if len(sys.argv) > 1 else os.environ.get("UBUNTU_ISO_PATH", "ubuntu-26.04.1-desktop-amd64.iso"))
ROOT = Path(__file__).resolve().parent.parent
OUT_JSON = ROOT / "src" / "os" / "isoData.json"
WALLPAPER_DIR = ROOT / "public" / "ubuntu" / "wallpapers"


# ---------------- ISO9660 + Rock Ridge ----------------
def iso_list_dir(f, lba: int, length: int) -> list[tuple[str, bool, int, int]]:
    f.seek(lba * 2048)
    data = f.read(length)
    pos = 0
    out: list[tuple[str, bool, int, int]] = []
    while pos < len(data):
        rl = data[pos]
        if rl == 0:
            next_sec = ((pos // 2048) + 1) * 2048
            if next_sec >= len(data):
                break
            pos = next_sec
            continue
        rec = data[pos : pos + rl]
        e_lba = struct.unpack("<I", rec[2:6])[0]
        e_len = struct.unpack("<I", rec[10:14])[0]
        flags = rec[25]
        nl = rec[32]
        name = rec[33 : 33 + nl].decode("latin-1", "replace")
        sp = 33 + nl + (1 if nl % 2 == 0 else 0)
        rr_name = ""
        while sp + 4 <= len(rec):
            sig = rec[sp : sp + 2]
            slen = rec[sp + 2]
            if slen < 4 or sp + slen > len(rec):
                break
            if sig == b"NM":
                rr_name += rec[sp + 5 : sp + slen].decode("utf-8", "replace")
            sp += slen
        out.append((rr_name or name, bool(flags & 2), e_lba, e_len))
        pos += rl
    return out


# ---------------- Minimal SquashFS v4.0 Reader ----------------
class SquashFsReader:
    def __init__(self, f, base_offset: int) -> None:
        self.f = f
        self.base = base_offset
        f.seek(base_offset)
        sb = f.read(96)
        (
            magic,
            self.inodes_count,
            self.mkfs_time,
            self.block_size,
            self.fragments_count,
            self.compression_id,
            self.block_log,
            self.flags,
            self.no_ids,
            self.s_major,
            self.s_minor,
            self.root_inode_ref,
            self.bytes_used,
            self.id_table_start,
            self.xattr_id_table_start,
            self.inode_table_start,
            self.dir_table_start,
            self.fragment_table_start,
            self.export_table_start,
        ) = struct.unpack("<4sIIIIHHHHHHQQQQQQQQ", sb)
        if magic != b"hsqs":
            raise ValueError(f"Not SquashFS: {magic!r}")
        self._meta_cache: dict[tuple[int, int], tuple[bytes, int]] = {}
        self._frag_entries: list[tuple[int, int, int]] | None = None

    def _decompress(self, raw: bytes) -> bytes:
        if self.compression_id == 4:  # XZ
            return lzma.decompress(raw)
        if self.compression_id == 1:  # gzip/zlib
            return zlib.decompress(raw)
        raise ValueError(f"Unsupported SquashFS compression: {self.compression_id}")

    def read_meta_block(self, table_start: int, block_offset: int) -> tuple[bytes, int]:
        key = (table_start, block_offset)
        if key in self._meta_cache:
            return self._meta_cache[key]
        self.f.seek(self.base + table_start + block_offset)
        hdr = struct.unpack("<H", self.f.read(2))[0]
        compressed = (hdr & 0x8000) == 0
        size = hdr & 0x7FFF
        payload = self.f.read(size)
        data = self._decompress(payload) if compressed else payload
        next_block = block_offset + 2 + size
        self._meta_cache[key] = (data, next_block)
        return data, next_block

    def read_meta_bytes(self, table_start: int, block_off: int, in_block_off: int, length: int) -> tuple[bytes, int, int]:
        out = bytearray()
        cur_block = block_off
        cur_in = in_block_off
        while len(out) < length:
            blk, next_blk = self.read_meta_block(table_start, cur_block)
            take = min(length - len(out), len(blk) - cur_in)
            if take > 0:
                out.extend(blk[cur_in : cur_in + take])
            cur_in += take
            if cur_in >= len(blk):
                cur_block = next_blk
                cur_in = 0
        return bytes(out), cur_block, cur_in

    def read_inode(self, inode_ref: int) -> dict:
        blk_off = (inode_ref >> 16) & 0xFFFFFFFF
        in_off = inode_ref & 0xFFFF
        common, b, o = self.read_meta_bytes(self.inode_table_start, blk_off, in_off, 16)
        itype, mode, uid_idx, gid_idx, mtime, inode_num = struct.unpack("<HHHHII", common)

        if itype == 1:  # basic dir
            rest, _, _ = self.read_meta_bytes(self.inode_table_start, b, o, 16)
            dir_blk, nlink, file_size, dir_off, _ = struct.unpack("<IIHHI", rest)
            return {"type": itype, "dir_blk": dir_blk, "dir_off": dir_off, "size": file_size}
        if itype == 8:  # extended dir
            rest, _, _ = self.read_meta_bytes(self.inode_table_start, b, o, 24)
            nlink, file_size, dir_blk, _, idx_cnt, dir_off, _ = struct.unpack("<IIIIHHI", rest)
            return {"type": itype, "dir_blk": dir_blk, "dir_off": dir_off, "size": file_size}
        if itype == 2:  # basic file
            rest, b, o = self.read_meta_bytes(self.inode_table_start, b, o, 16)
            blk_start, frag_idx, blk_off_frag, file_size = struct.unpack("<IIII", rest)
            n_blocks = file_size // self.block_size
            if frag_idx == 0xFFFFFFFF and (file_size % self.block_size) != 0:
                n_blocks += 1
            bsizes_raw, _, _ = self.read_meta_bytes(self.inode_table_start, b, o, n_blocks * 4)
            bsizes = list(struct.unpack(f"<{n_blocks}I", bsizes_raw)) if n_blocks else []
            return {
                "type": itype,
                "size": file_size,
                "blk_start": blk_start,
                "frag_idx": frag_idx,
                "frag_off": blk_off_frag,
                "bsizes": bsizes,
            }
        if itype == 9:  # extended file
            rest, b, o = self.read_meta_bytes(self.inode_table_start, b, o, 40)
            blk_start, file_size, sparse, nlink, frag_idx, blk_off_frag, xattr = struct.unpack("<QQQIIII", rest)
            n_blocks = file_size // self.block_size
            if frag_idx == 0xFFFFFFFF and (file_size % self.block_size) != 0:
                n_blocks += 1
            bsizes_raw, _, _ = self.read_meta_bytes(self.inode_table_start, b, o, n_blocks * 4)
            bsizes = list(struct.unpack(f"<{n_blocks}I", bsizes_raw)) if n_blocks else []
            return {
                "type": itype,
                "size": file_size,
                "blk_start": blk_start,
                "frag_idx": frag_idx,
                "frag_off": blk_off_frag,
                "bsizes": bsizes,
            }
        return {"type": itype}

    def list_dir(self, inode_ref: int) -> list[tuple[str, int, int]]:
        ino = self.read_inode(inode_ref)
        if ino["type"] not in (1, 8):
            return []
        target_bytes = max(0, ino["size"] - 3)
        raw, _, _ = self.read_meta_bytes(self.dir_table_start, ino["dir_blk"], ino["dir_off"], target_bytes)
        pos = 0
        entries: list[tuple[str, int, int]] = []
        while pos + 12 <= len(raw):
            cnt, start_blk, base_inum = struct.unpack("<IIi", raw[pos : pos + 12])
            pos += 12
            for _ in range(cnt + 1):
                if pos + 8 > len(raw):
                    break
                off, i_delta, etype, nsize = struct.unpack("<HhHH", raw[pos : pos + 8])
                pos += 8
                name_len = nsize + 1
                name = raw[pos : pos + name_len].decode("utf-8", "replace")
                pos += name_len
                ref = (start_blk << 16) | (off & 0xFFFF)
                entries.append((name, etype, ref))
        return entries

    def resolve_path(self, path: str) -> int | None:
        cur = self.root_inode_ref
        for part in [p for p in path.split("/") if p]:
            found = None
            for name, _, ref in self.list_dir(cur):
                if name == part:
                    found = ref
                    break
            if found is None:
                return None
            cur = found
        return cur

    def _load_fragments(self) -> list[tuple[int, int]]:
        if self._frag_entries is not None:
            return self._frag_entries
        n_frags = self.fragments_count
        if n_frags == 0 or self.fragment_table_start == 0xFFFFFFFFFFFFFFFF:
            self._frag_entries = []
            return []
        entries_per_block = 8192 // 16
        n_ptrs = (n_frags + entries_per_block - 1) // entries_per_block
        self.f.seek(self.base + self.fragment_table_start)
        ptrs = struct.unpack(f"<{n_ptrs}Q", self.f.read(n_ptrs * 8))
        frags: list[tuple[int, int]] = []
        for p in ptrs:
            blk, _ = self.read_meta_block(0, p)
            for off in range(0, len(blk), 16):
                start, size, _ = struct.unpack("<QII", blk[off : off + 16])
                frags.append((start, size))
        self._frag_entries = frags[:n_frags]
        return self._frag_entries

    def read_file(self, inode_ref: int, max_bytes: int = 3_500_000) -> bytes | None:
        ino = self.read_inode(inode_ref)
        if ino["type"] not in (2, 9):
            return None
        if ino["size"] > max_bytes:
            return None
        out = bytearray()
        cur_pos = self.base + ino["blk_start"]
        for bs in ino["bsizes"]:
            if bs == 0:
                out.extend(b"\x00" * self.block_size)
                continue
            uncomp = (bs & (1 << 24)) != 0
            disk_len = bs & 0x00FFFFFF
            self.f.seek(cur_pos)
            chunk = self.f.read(disk_len)
            cur_pos += disk_len
            out.extend(chunk if uncomp else self._decompress(chunk))
        rem = ino["size"] - len(out)
        if rem > 0 and ino["frag_idx"] != 0xFFFFFFFF:
            frags = self._load_fragments()
            if ino["frag_idx"] < len(frags):
                fstart, fsize = frags[ino["frag_idx"]]
                uncomp = (fsize & (1 << 24)) != 0
                disk_len = fsize & 0x00FFFFFF
                self.f.seek(self.base + fstart)
                raw = self.f.read(disk_len)
                fblk = raw if uncomp else self._decompress(raw)
                out.extend(fblk[ino["frag_off"] : ino["frag_off"] + rem])
        return bytes(out[: ino["size"]])


RESOLUTE_DARK_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 2400">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#2C001E"/>
      <stop offset="48%" stop-color="#5E2750"/>
      <stop offset="100%" stop-color="#190814"/>
    </linearGradient>
    <radialGradient id="glow1" cx="72%" cy="28%" r="55%">
      <stop offset="0%" stop-color="#E95420" stop-opacity="0.58"/>
      <stop offset="100%" stop-color="#E95420" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow2" cx="25%" cy="76%" r="50%">
      <stop offset="0%" stop-color="#77216F" stop-opacity="0.65"/>
      <stop offset="100%" stop-color="#77216F" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="2400" fill="url(#sky)"/>
  <rect width="1200" height="2400" fill="url(#glow1)"/>
  <rect width="1200" height="2400" fill="url(#glow2)"/>
  <path d="M0,1650 C340,1480 780,1820 1200,1520 L1200,2400 L0,2400 Z" fill="#E95420" fill-opacity="0.14"/>
  <path d="M0,1880 C410,1710 820,1980 1200,1760 L1200,2400 L0,2400 Z" fill="#140710" fill-opacity="0.45"/>
  <circle cx="880" cy="640" r="260" fill="none" stroke="#FFFFFF" stroke-opacity="0.08" stroke-width="2"/>
  <circle cx="880" cy="640" r="190" fill="none" stroke="#E95420" stroke-opacity="0.22" stroke-width="3"/>
</svg>
"""

RESOLUTE_LIGHT_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 2400">
  <defs>
    <linearGradient id="day" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FDE8DC"/>
      <stop offset="52%" stop-color="#F2B89B"/>
      <stop offset="100%" stop-color="#D7809B"/>
    </linearGradient>
    <radialGradient id="sun" cx="76%" cy="22%" r="48%">
      <stop offset="0%" stop-color="#E95420" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#E95420" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="2400" fill="url(#day)"/>
  <rect width="1200" height="2400" fill="url(#sun)"/>
  <path d="M0,1750 C380,1600 840,1890 1200,1660 L1200,2400 L0,2400 Z" fill="#5E2750" fill-opacity="0.2"/>
</svg>
"""

YARU_GRID_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 2400">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0%" stop-color="#111827"/>
      <stop offset="55%" stop-color="#1E1B4B"/>
      <stop offset="100%" stop-color="#2C001E"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="2400" fill="url(#g)"/>
  <circle cx="300" cy="520" r="360" fill="#E95420" fill-opacity="0.18"/>
  <circle cx="960" cy="1480" r="420" fill="#77216F" fill-opacity="0.25"/>
</svg>
"""


def main() -> None:
    WALLPAPER_DIR.mkdir(parents=True, exist_ok=True)
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)

    # Sempre cria os 3 papéis vetoriais Yaru ultra leves como garantia
    (WALLPAPER_DIR / "resolute-dark.svg").write_text(RESOLUTE_DARK_SVG, encoding="utf-8")
    (WALLPAPER_DIR / "resolute-light.svg").write_text(RESOLUTE_LIGHT_SVG, encoding="utf-8")
    (WALLPAPER_DIR / "yaru-aubergine.svg").write_text(YARU_GRID_SVG, encoding="utf-8")

    wallpapers = [
        {"id": "resolute-dark", "name": "Resolute Raccoon Dark", "src": "./ubuntu/wallpapers/resolute-dark.svg"},
        {"id": "resolute-light", "name": "Resolute Raccoon Day", "src": "./ubuntu/wallpapers/resolute-light.svg"},
        {"id": "yaru-aubergine", "name": "Ubuntu Aubergine", "src": "./ubuntu/wallpapers/yaru-aubergine.svg"},
    ]

    with ISO_PATH.open("rb") as f:
        iso_size_mb = round(ISO_PATH.stat().st_size / (1024 * 1024), 2)
        f.seek(16 * 2048)
        pvd = f.read(2048)
        root_lba = struct.unpack("<I", pvd[158:162])[0]
        root_len = struct.unpack("<I", pvd[166:170])[0]
        root_entries = iso_list_dir(f, root_lba, root_len)

        # .disk/info
        disk_dir = next(e for e in root_entries if e[0] == ".disk")
        disk_entries = {n: (lba, ln) for n, _, lba, ln in iso_list_dir(f, disk_dir[2], disk_dir[3])}
        f.seek(disk_entries["info"][0] * 2048)
        release_info = f.read(disk_entries["info"][1]).decode("utf-8", "replace").strip()

        # casper/
        casper_dir = next(e for e in root_entries if e[0] == "casper")
        casper_entries = {n: (lba, ln) for n, _, lba, ln in iso_list_dir(f, casper_dir[2], casper_dir[3])}

        # manifest
        mlba, mlen = casper_entries["minimal.standard.live.manifest.full"]
        f.seek(mlba * 2048)
        lines = f.read(mlen).decode("utf-8", "replace").splitlines()
        packages = []
        for line in lines:
            if "\t" in line:
                name, ver = line.split("\t", 1)
                packages.append({"name": name.strip(), "version": ver.strip()})

        def find_ver(prefix: str, default: str) -> str:
            for pkg in packages:
                if pkg["name"] == prefix or pkg["name"].startswith(prefix):
                    return pkg["version"]
            return default

        # SquashFS real extraction
        sq_lba, _ = casper_entries["minimal.squashfs"]
        sq = SquashFsReader(f, sq_lba * 2048)
        squashfs_inodes = sq.inodes_count

        os_release_text = (
            'PRETTY_NAME="Ubuntu 26.04.1 LTS"\n'
            'NAME="Ubuntu"\n'
            'VERSION_ID="26.04"\n'
            'VERSION="26.04.1 LTS (Resolute Raccoon)"\n'
            'VERSION_CODENAME=resolute\n'
            'ID=ubuntu\n'
            'ID_LIKE=debian\n'
        )
        os_rel_ref = sq.resolve_path("/etc/os-release") or sq.resolve_path("/usr/lib/os-release")
        if os_rel_ref:
            raw_rel = sq.read_file(os_rel_ref, max_bytes=32_768)
            if raw_rel:
                os_release_text = raw_rel.decode("utf-8", "replace")

        # Extrair papéis reais compactos (< 1.5 MB cada para manter o .ipa super leve)
        bg_ref = sq.resolve_path("/usr/share/backgrounds")
        if bg_ref:
            extracted_count = 0
            for fname, etype, ref in sq.list_dir(bg_ref):
                if etype in (2, 9) and fname.lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
                    blob = sq.read_file(ref, max_bytes=1_400_000)
                    if blob and len(blob) > 10_000:
                        safe_name = re.sub(r"[^a-zA-Z0-9._-]", "_", fname)
                        (WALLPAPER_DIR / safe_name).write_bytes(blob)
                        wallpapers.insert(
                            0,
                            {
                                "id": f"iso-{safe_name}",
                                "name": fname.rsplit(".", 1)[0].replace("_", " ").replace("-", " "),
                                "src": f"./ubuntu/wallpapers/{safe_name}",
                            },
                        )
                        extracted_count += 1
                        if extracted_count >= 2:
                            break

    iso_data = {
        "releaseInfo": release_info,
        "distroName": "Ubuntu 26.04.1 LTS",
        "codename": "Resolute Raccoon",
        "sourceIso": ISO_PATH.name,
        "isoSizeMB": iso_size_mb,
        "squashfsInodes": squashfs_inodes,
        "kernelVersion": find_ver("linux-image-7.0", "7.0.0-30-generic").replace(".30", "-generic"),
        "gnomeVersion": find_ver("gnome-shell", "50.1").split("-")[0],
        "yaruVersion": find_ver("yaru-theme-gtk", "26.04.5.1ubuntu"),
        "bashVersion": find_ver("bash", "5.3-2ubuntu1"),
        "pythonVersion": find_ver("python3", "3.14.3").split("-")[0],
        "systemdVersion": find_ver("systemd", "259.5").split("-")[0],
        "glibcVersion": find_ver("libc6:amd64", "2.43-2ubuntu2.3").split("-")[0],
        "osReleaseText": os_release_text,
        "totalPackages": len(packages),
        "packages": packages,
        "wallpapers": wallpapers,
    }

    OUT_JSON.write_text(json.dumps(iso_data, ensure_ascii=False), encoding="utf-8")
    print(f"Extracted {len(packages)} packages, {squashfs_inodes} SquashFS inodes, {len(wallpapers)} wallpapers.")
    print("os-release first line:", os_release_text.splitlines()[0])


if __name__ == "__main__":
    main()
