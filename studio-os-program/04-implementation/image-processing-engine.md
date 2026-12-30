# Image processing engine (Day 6)

**Library:** Sharp (existing dependency).

| Derivative | Long edge | Format | Quality |
| --- | --- | --- | --- |
| THUMB | 800 | WebP | 65 |
| WEB_FULL | 2400 | WebP | 80 |

- EXIF orientation applied via `sharp.rotate()`.
- `withoutEnlargement: true` — no upscale.
- Aspect ratio preserved (inside long-edge).
- GPS / orientation metadata stripped from web derivatives.
- Source object stores original upload bytes (not recompressed archive).
- Pixel limit: 80M; source size limit: 80 MiB.
