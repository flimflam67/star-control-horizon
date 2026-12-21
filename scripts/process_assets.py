import os
import math
from collections import deque
from PIL import Image, ImageFilter

ART_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/5d53d637-12e4-450e-a500-e9619dc7e694"
OUT_DIR = "/home/antigravity/star-control-horizon/public/assets"
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(os.path.join(ART_DIR, "scratch"), exist_ok=True)

def find_latest(prefix):
    files = [f for f in os.listdir(ART_DIR) if f.startswith(prefix + "_") and f.endswith(".jpg")]
    files.sort()
    if not files:
        raise FileNotFoundError(f"No asset found for prefix {prefix}")
    return os.path.join(ART_DIR, files[-1])

def save_webp(src, dst_name, max_w=None, quality=85):
    im = Image.open(src).convert("RGB")
    if max_w and im.width > max_w:
        h = round(im.height * (max_w / im.width))
        im = im.resize((max_w, h), Image.Resampling.LANCZOS)
    im.save(os.path.join(OUT_DIR, dst_name), "WEBP", quality=quality, method=6)
    print(f"Saved {dst_name}: {im.size}")

def process_ship(name, out_size=512, bg_thresh=20, soft_high=34):
    src = find_latest(f"ship_{name}")
    im = Image.open(src).convert("RGB")
    w, h = im.size
    px = im.load()

    # Exterior BFS flood fill for true background (protects dark interior hull crevices!)
    is_bg = [[False] * w for _ in range(h)]
    q = deque()

    def is_bg_candidate(x, y):
        r, g, b = px[x, y]
        lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
        mx = max(r, g, b)
        mn = min(r, g, b)
        sat = mx - mn
        return lum <= bg_thresh and mx <= bg_thresh + 8 and sat <= 14

    for x in range(w):
        for y in (0, h - 1):
            if not is_bg[y][x] and is_bg_candidate(x, y):
                is_bg[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not is_bg[y][x] and is_bg_candidate(x, y):
                is_bg[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not is_bg[ny][nx]:
                if is_bg_candidate(nx, ny):
                    is_bg[ny][nx] = True
                    q.append((nx, ny))

    # Also treat tiny pure-black interior gap pockets inside Chenjesu/Mandibles only if truly black (max <= 7)
    if name == "chenjesu":
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                if not is_bg[y][x]:
                    r, g, b = px[x, y]
                    if max(r, g, b) <= 6:
                        is_bg[y][x] = True

    # Build alpha with soft edge ramp around bg boundary
    alpha = Image.new("L", (w, h), 255)
    apx = alpha.load()
    for y in range(h):
        for x in range(w):
            if is_bg[y][x]:
                apx[x, y] = 0
            else:
                # If touching bg, feather based on brightness
                touches = False
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and is_bg[ny][nx]:
                        touches = True
                        break
                if touches:
                    r, g, b = px[x, y]
                    lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
                    if lum < soft_high:
                        t = max(0.0, min(1.0, (lum - bg_thresh * 0.45) / (soft_high - bg_thresh * 0.45)))
                        apx[x, y] = int(255 * t)

    # Slight 0.6px anti-alias on alpha edge only
    blurred = alpha.filter(ImageFilter.GaussianBlur(radius=0.6))
    bpx = blurred.load()
    for y in range(h):
        for x in range(w):
            if is_bg[y][x] and bpx[x, y] < 90:
                apx[x, y] = 0
            else:
                apx[x, y] = max(apx[x, y] if not is_bg[y][x] else 0, min(255, bpx[x, y]))

    rgba = im.convert("RGBA")
    rgba.putalpha(alpha)

    # Bounding box tightly around ship
    bbox = alpha.point(lambda v: 255 if v > 20 else 0).getbbox()
    x0, y0, x1, y1 = bbox
    pad = int(max(x1 - x0, y1 - y0) * 0.05)
    cw, ch = x1 - x0, y1 - y0
    side = max(cw, ch) + pad * 2
    cx = (x0 + x1) // 2
    cy = (y0 + y1) // 2

    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    crop = rgba.crop((max(0, x0), max(0, y0), min(w, x1), min(h, y1)))
    dx = (side - crop.width) // 2
    dy = (side - crop.height) // 2
    canvas.paste(crop, (dx, dy))

    # Downsample cleanly to out_size
    ship_img = canvas.resize((out_size, out_size), Image.Resampling.LANCZOS)

    # Generate high-detail tangent-space Normal Map (luminance panel detail + smooth hull curvature bevel)
    gray = ship_img.convert("L")
    s_alpha = ship_img.split()[3]
    fine_h = gray.filter(ImageFilter.GaussianBlur(radius=0.7))
    broad_h = s_alpha.filter(ImageFilter.GaussianBlur(radius=14.0))
    mid_h = gray.filter(ImageFilter.GaussianBlur(radius=3.5))

    fpx = fine_h.load()
    mpx = mid_h.load()
    brpx = broad_h.load()
    sapx = s_alpha.load()

    def height_at(x, y):
        x = max(0, min(out_size - 1, x))
        y = max(0, min(out_size - 1, y))
        return (fpx[x, y] * 0.42 + mpx[x, y] * 0.25 + brpx[x, y] * 0.33) / 255.0

    normal_img = Image.new("RGB", (out_size, out_size), (128, 128, 255))
    npx = normal_img.load()
    strength = 4.2
    for y in range(out_size):
        for x in range(out_size):
            if sapx[x, y] < 8:
                npx[x, y] = (128, 128, 255)
                continue
            dx_h = (
                height_at(x + 1, y - 1) + 2 * height_at(x + 1, y) + height_at(x + 1, y + 1)
                - height_at(x - 1, y - 1) - 2 * height_at(x - 1, y) - height_at(x - 1, y + 1)
            ) * strength
            dy_h = (
                height_at(x - 1, y + 1) + 2 * height_at(x, y + 1) + height_at(x + 1, y + 1)
                - height_at(x - 1, y - 1) - 2 * height_at(x, y - 1) - height_at(x + 1, y - 1)
            ) * strength
            nx = -dx_h
            ny = dy_h  # OpenGL Y+ up
            nz = 1.0
            inv = 1.0 / math.sqrt(nx * nx + ny * ny + nz * nz)
            npx[x, y] = (
                max(0, min(255, int((nx * inv * 0.5 + 0.5) * 255))),
                max(0, min(255, int((ny * inv * 0.5 + 0.5) * 255))),
                max(0, min(255, int((nz * inv * 0.5 + 0.5) * 255))),
            )

    # Generate Emissive Map (glowing vents, crystal cores, running lights)
    em_img = Image.new("RGB", (out_size, out_size), (0, 0, 0))
    epx = em_img.load()
    spx = ship_img.load()
    for y in range(out_size):
        for x in range(out_size):
            r, g, b, a = spx[x, y]
            if a < 40:
                continue
            if name == "urquan":
                # Cold teal bio-vents
                if g > r + 14 and b > r + 12 and g > 70:
                    epx[x, y] = (int(r * 0.6), min(255, int(g * 1.45)), min(255, int(b * 1.45)))
            elif name == "kohrah":
                # Deep furnace amber slits
                if r > b + 35 and r > g + 10 and r > 80:
                    epx[x, y] = (min(255, int(r * 1.65)), int(g * 1.05), int(b * 0.35))
            elif name == "chenjesu":
                # Luminous ice-blue crystal resonator core
                if b > r + 28 and g > 130 and b > 175:
                    f = max(0.0, (b - 150) / 105.0)
                    epx[x, y] = (int(r * f * 0.8), int(g * f * 1.15), min(255, int(b * f * 1.35)))
            elif name == "flagship":
                # Warm amber running lights
                if r > b + 45 and r > 120 and g > 75:
                    epx[x, y] = (min(255, int(r * 1.5)), int(g * 1.2), int(b * 0.4))
            elif name == "earthling":
                # Subtle nav lights / sensor glow
                if (r > b + 50 and r > 130) or (b > r + 35 and b > 140):
                    epx[x, y] = (r, g, b)

    # Save crisp PNGs for ships (lossless alpha + normals)
    ship_img.save(os.path.join(OUT_DIR, f"ship_{name}.png"), "PNG", optimize=True)
    normal_img.save(os.path.join(OUT_DIR, f"ship_{name}_n.png"), "PNG", optimize=True)
    em_img.save(os.path.join(OUT_DIR, f"ship_{name}_e.png"), "PNG", optimize=True)
    print(f"Processed ship_{name}: bbox=({x0},{y0},{x1},{y1}) -> {ship_img.size}")
    return ship_img

def main():
    save_webp(find_latest("hero_title_bg"), "hero_title_bg.webp", max_w=1600, quality=86)
    for p in ["hayes", "urquan", "kohrah", "chenjesu", "spathi", "yehat"]:
        save_webp(find_latest(f"portrait_{p}"), f"portrait_{p}.webp", max_w=768, quality=85)

    ships = []
    for s in ["flagship", "earthling", "urquan", "kohrah", "chenjesu"]:
        ships.append((s, process_ship(s, out_size=512)))

    # Contact sheet preview over subtle slate-blue gradient to verify cutouts
    sheet = Image.new("RGB", (1024, 512), (24, 38, 56))
    spx = sheet.load()
    for y in range(512):
        for x in range(1024):
            ck = 8 if ((x // 16 + y // 16) % 2 == 0) else 0
            spx[x, y] = (20 + ck + y // 24, 32 + ck + y // 20, 48 + ck + y // 18)

    for i, (s, im) in enumerate(ships):
        thumb = im.resize((200, 200), Image.Resampling.LANCZOS)
        sheet.paste(thumb, (i * 204 + 2, 16), thumb)
        em = Image.open(os.path.join(OUT_DIR, f"ship_{s}_e.png")).resize((200, 200))
        sheet.paste(em, (i * 204 + 2, 236))

    sheet_path = os.path.join(ART_DIR, "scratch", "ships_preview.png")
    sheet.save(sheet_path)
    print("Wrote contact sheet:", sheet_path)

if __name__ == "__main__":
    main()
