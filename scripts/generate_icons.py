"""Gera ícones PNG reais Ubuntu 26.04 Mobile (180, 192, 512, 1024 Xcode) usando apenas stdlib."""

from __future__ import annotations

import math
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC_DIR = ROOT / "public"
ICONS_DIR = PUBLIC_DIR / "icons"
IOS_ICON_PATH = (
    ROOT / "ios" / "App" / "App" / "Assets.xcassets" / "AppIcon.appiconset" / "AppIcon-512@2x.png"
)


def _png_chunk(chunk_type: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(chunk_type + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + chunk_type + data + struct.pack(">I", crc)


def _encode_rgba_png(width: int, height: int, pixels: bytearray) -> bytes:
    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        start = y * stride
        raw.extend(pixels[start : start + stride])
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=9)
    return b"\x89PNG\r\n\x1a\n" + _png_chunk(b"IHDR", ihdr) + _png_chunk(b"IDAT", idat) + _png_chunk(b"IEND", b"")


def _smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = max(0.0, min(1.0, (x - edge0) / max(1e-9, edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def _blend(dst: tuple[float, float, float, float], src: tuple[float, float, float, float]) -> tuple[float, float, float, float]:
    sr, sg, sb, sa = src
    dr, dg, db, da = dst
    out_a = sa + da * (1.0 - sa)
    if out_a <= 1e-6:
        return (0.0, 0.0, 0.0, 0.0)
    return (
        (sr * sa + dr * da * (1.0 - sa)) / out_a,
        (sg * sa + dg * da * (1.0 - sa)) / out_a,
        (sb * sa + db * da * (1.0 - sa)) / out_a,
        out_a,
    )


def render_ubuntu_icon(size: int) -> bytes:
    pixels = bytearray(size * size * 4)
    aa = 1.4 / size
    ring_r = 0.23
    ring_w = 0.048
    dot_r = 0.068
    dot_orbit = 0.305
    angles = [math.radians(-30), math.radians(90), math.radians(210)]

    for y in range(size):
        ny = (y + 0.5) / size
        for x in range(size):
            nx = (x + 0.5) / size
            t = min(1.0, max(0.0, 0.35 * nx + 0.65 * ny))
            # Gradiente oficial Ubuntu Laranja -> Aubergine Profundo
            bg_r = 233.0 * (1.0 - t) + 72.0 * t
            bg_g = 84.0 * (1.0 - t) + 22.0 * t
            bg_b = 32.0 * (1.0 - t) + 64.0 * t
            col = (bg_r, bg_g, bg_b, 1.0)

            dx = nx - 0.5
            dy = ny - 0.5
            dist = math.hypot(dx, dy)
            ang = math.atan2(dy, dx)

            # Anel branco (Circle of Friends) com 3 recortes radiais suaves
            ring_d = abs(dist - ring_r) - ring_w
            cut = False
            for a in angles:
                diff = abs((ang - a + math.pi) % (2.0 * math.pi) - math.pi)
                if diff < 0.17:
                    cut = True
                    break
            if not cut:
                ra = 1.0 - _smoothstep(-aa, aa, ring_d)
                if ra > 0.001:
                    col = _blend(col, (255.0, 255.0, 255.0, ra))

            # 3 esferas brancas com halo sutil laranja
            for a in angles:
                cx = 0.5 + dot_orbit * math.cos(a)
                cy = 0.5 + dot_orbit * math.sin(a)
                dd = math.hypot(nx - cx, ny - cy)
                halo_a = (1.0 - _smoothstep(dot_r - aa, dot_r + 0.02 + aa, dd)) * 0.9
                if halo_a > 0.001:
                    col = _blend(col, (233.0, 84.0, 32.0, halo_a))
                da = 1.0 - _smoothstep(dot_r - aa, dot_r + aa, dd)
                if da > 0.001:
                    col = _blend(col, (255.0, 255.0, 255.0, da))

            idx = (y * size + x) * 4
            pixels[idx] = max(0, min(255, int(round(col[0]))))
            pixels[idx + 1] = max(0, min(255, int(round(col[1]))))
            pixels[idx + 2] = max(0, min(255, int(round(col[2]))))
            pixels[idx + 3] = 255

    return _encode_rgba_png(size, size, pixels)


FAVICON_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180">
  <defs>
    <linearGradient id="ub" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#E95420"/>
      <stop offset="100%" stop-color="#481640"/>
    </linearGradient>
  </defs>
  <rect width="180" height="180" rx="40" fill="url(#ub)"/>
  <circle cx="90" cy="90" r="42" fill="none" stroke="#fff" stroke-width="14" stroke-dasharray="68 20" stroke-dashoffset="10"/>
  <circle cx="137" cy="63" r="12" fill="#fff"/>
  <circle cx="90" cy="145" r="12" fill="#fff"/>
  <circle cx="43" cy="63" r="12" fill="#fff"/>
</svg>
"""


def main() -> None:
    ICONS_DIR.mkdir(parents=True, exist_ok=True)
    (ICONS_DIR / "apple-touch-icon.png").write_bytes(render_ubuntu_icon(180))
    (ICONS_DIR / "icon-192.png").write_bytes(render_ubuntu_icon(192))
    (ICONS_DIR / "icon-512.png").write_bytes(render_ubuntu_icon(512))
    (PUBLIC_DIR / "favicon.svg").write_text(FAVICON_SVG, encoding="utf-8")
    if IOS_ICON_PATH.parent.exists():
        IOS_ICON_PATH.write_bytes(render_ubuntu_icon(1024))
        print("Generated native iOS 1024x1024 Ubuntu icon:", IOS_ICON_PATH)
    print("Generated Ubuntu iOS icons in", ICONS_DIR)


if __name__ == "__main__":
    main()
