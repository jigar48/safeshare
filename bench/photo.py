"""Turns drawn documents into scans and simulated phone photos, and moves the known answers along with them.

    python bench/photo.py tune|final          Needs numpy and opencv-python-headless.
"""
import json
import shutil
import sys
from multiprocessing import Pool
from pathlib import Path

import cv2
import numpy as np

cv2.setNumThreads(1)
HERE, SET = Path(__file__).parent, sys.argv[1]
RAW, OUT = HERE.parent / ".cache" / SET, HERE / "sets" / SET
WORDS = "market report weather bridge season paper morning garden window simple report metal follow answer number water little second music copper lamp yellow".split()


def noise(rng, h, w, grain):
    small = rng.random((max(2, int(h / grain[0])), max(2, int(w / grain[1])))).astype(np.float32)
    return cv2.resize(small, (w, h), interpolation=cv2.INTER_CUBIC)


def surface(rng, h, w, busy):
    """A table, a cloth or a stone top, drawn from noise."""
    kind = rng.integers(0, 3)
    if kind == 0:
        a = 0.6 * noise(rng, h, w, (7, 420)) + 0.4 * noise(rng, h, w, (60, 900))
        base, tint = np.array([60, 95, 140]), np.array([45, 60, 70])
    elif kind == 1:
        y, x = np.mgrid[0:h, 0:w]
        size = int(rng.integers(40, 110))
        a = 0.45 * ((x // size) % 2) + 0.45 * ((y // size) % 2) + 0.15 * noise(rng, h, w, (3, 3))
        base, tint = np.array(rng.integers(60, 150, 3)), np.array(rng.integers(30, 100, 3))
    else:
        a = 0.7 * noise(rng, h, w, (160, 220)) + 0.3 * noise(rng, h, w, (9, 9))
        base, tint = np.array([120, 122, 125]), np.array([60, 58, 55])
    img = (base + a[..., None] * tint).astype(np.float32)
    if busy:
        for _ in range(int(rng.integers(5, 10))):  # Scraps of newspaper with ordinary words, coins and pens.
            pw, ph = int(rng.integers(260, 620)), int(rng.integers(180, 420))
            scrap = np.full((ph, pw, 3), rng.integers(170, 245), np.uint8)
            size = rng.uniform(0.5, 1.3)
            for y in range(28, ph - 8, int(30 * size + 8)):
                cv2.putText(scrap, " ".join(rng.choice(WORDS, 9)), (10, y), int(rng.choice([0, 3, 4])), size, (50, 50, 50), 1 + int(size > 0.9), cv2.LINE_AA)
            m = cv2.getRotationMatrix2D((pw / 2, ph / 2), rng.uniform(-70, 70), 1)
            m[:, 2] += [rng.uniform(-pw / 2, w - pw / 2), rng.uniform(-ph / 2, h - ph / 2)]
            mask = cv2.warpAffine(np.ones((ph, pw), np.float32), m, (w, h))[..., None]
            img = img * (1 - mask) + cv2.warpAffine(scrap.astype(np.float32), m, (w, h)) * mask
        for _ in range(int(rng.integers(4, 9))):
            c = (int(rng.integers(0, w)), int(rng.integers(0, h)))
            if rng.random() < 0.5:
                cv2.circle(img, c, int(rng.integers(24, 60)), [float(v) for v in rng.integers(60, 200, 3)], -1, cv2.LINE_AA)
            else:
                d = rng.uniform(0, 6.3)
                cv2.line(img, c, (int(c[0] + 420 * np.cos(d)), int(c[1] + 420 * np.sin(d))), [float(v) for v in rng.integers(0, 230, 3)], int(rng.integers(10, 24)), cv2.LINE_AA)
    return img


def grid(rect):
    x, y, w, h = rect
    return np.array([[x + w * u, y + h * v] for v in (0.35, 0.5, 0.67) for u in np.linspace(0.02, 0.98, 16)], np.float64)


def oval(rect):
    x, y, w, h = rect
    return np.array([[x + w / 2 + w / 2 * r * np.cos(a), y + h / 2 + h / 2 * r * np.sin(a)] for r in (0.25, 0.55, 0.85) for a in np.linspace(0, 2 * np.pi, 16, endpoint=False)])


def full(rect):
    x, y, w, h = rect
    return np.array([[x + w * u, y + h * v] for v in np.linspace(0.05, 0.95, 6) for u in np.linspace(0.05, 0.95, 8)])


def make(case):
    rng = np.random.default_rng(case["seed"])
    doc = cv2.imread(str(RAW / f"{case['id']}.png")).astype(np.float32)
    dh, dw = doc.shape[:2]
    look = case["look"]
    move = [lambda p: p]

    if look == "folded":  # Creases bend the page. Each one shifts and shades the paper.
        y, x = np.mgrid[0:dh, 0:dw].astype(np.float32)
        folds = [(rng.uniform(0.25, 0.75), rng.choice([0, 1]), rng.uniform(10, 24) * rng.choice([-1, 1]), rng.uniform(0.16, 0.34) * rng.choice([-1, 1])) for _ in range(int(rng.integers(2, 4)))]

        def shift(px, py):
            ox, oy = np.zeros_like(px), np.zeros_like(py)
            for at, axis, size, _ in folds:
                t = (px / dw if axis == 0 else py / dh) - at
                bump = size * np.exp(-np.abs(t) * 7)
                if axis == 0:
                    oy = oy + bump
                    ox = ox + 0.5 * bump * np.sign(t) * (1 - np.exp(-np.abs(t) * 30))
                else:
                    ox = ox + bump
                    oy = oy + 0.5 * bump * np.sign(t) * (1 - np.exp(-np.abs(t) * 30))
            return ox, oy
        ox, oy = shift(x, y)
        doc = cv2.remap(doc, (x + ox).astype(np.float32), (y + oy).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        for at, axis, _, dark in folds:
            t = (x / dw if axis == 0 else y / dh) - at
            doc *= (1 - np.where(t > 0, dark, -dark * 0.4) * np.exp(-np.abs(t) * 9) - 0.25 * np.exp(-(t * (dw if axis == 0 else dh) / 3) ** 2))[..., None]

        def unfold(p):
            q = p.copy()
            for _ in range(25):
                a, b = shift(q[:, 0], q[:, 1])
                q = np.stack([p[:, 0] - a, p[:, 1] - b], 1)
            return q
        move.append(unfold)

    long = {"clean": 1700, "small": 1800, "blurry": 1700}.get(look, 2000)
    if look == "clean":
        scale = long / max(dw, dh)
        W, H = round(dw * scale), round(dh * scale)
        m = np.vstack([cv2.getRotationMatrix2D((dw / 2, dh / 2), rng.uniform(-0.6, 0.6), 1), [0, 0, 1]])
        M = np.diag([scale, scale, 1]) @ m
        back = np.full((H, W, 3), 250, np.float32)
    else:
        W, H = (long, int(long * 0.75)) if dw > dh else (int(long * 0.75), long)
        if look == "tilted" and rng.random() < 0.3:
            angle = float(rng.choice([90, 180, 270])) + rng.uniform(-4, 4)
        elif look == "tilted":
            angle = rng.uniform(9, 28) * rng.choice([-1, 1])
        else:
            angle = rng.uniform(-4, 4)
        a = np.radians(angle)
        fit = {"small": rng.uniform(0.42, 0.55), "busy": 0.8, "tilted": 0.95}.get(look, 0.92)
        bw, bh = dw * abs(np.cos(a)) + dh * abs(np.sin(a)), dw * abs(np.sin(a)) + dh * abs(np.cos(a))
        s = fit * min(W / bw, H / bh)
        c = np.array([[-dw / 2, -dh / 2], [dw / 2, -dh / 2], [dw / 2, dh / 2], [-dw / 2, dh / 2]]) @ np.array([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]]) * s
        room = np.array([(W - bw * s) / 2, (H - bh * s) / 2])
        c += [W / 2, H / 2] + rng.uniform(-0.6, 0.6, 2) * room
        c += rng.uniform(-1, 1, (4, 2)) * (0.022 if look != "blurry" else 0.012) * max(bw, bh) * s
        M = cv2.getPerspectiveTransform(np.array([[0, 0], [dw, 0], [dw, dh], [0, dh]], np.float32), c.astype(np.float32))
        back = surface(rng, H, W, look == "busy")
        shadow = cv2.GaussianBlur(cv2.warpPerspective(np.ones((dh, dw), np.float32), M, (W, H)), (0, 0), 14)
        back *= (1 - 0.45 * np.roll(shadow, (10, 8), (0, 1)))[..., None]

    # Shrink in steps so small print keeps its true softness.
    shrink = np.sqrt(abs(np.linalg.det(M[:2, :2])))
    soft = cv2.GaussianBlur(doc, (0, 0), max(0.01, 0.42 / shrink)) if shrink < 0.9 else doc
    mask = cv2.warpPerspective(np.ones((dh, dw), np.float32), M, (W, H), flags=cv2.INTER_LINEAR)[..., None]
    img = back * (1 - mask) + cv2.warpPerspective(soft, M, (W, H), flags=cv2.INTER_LINEAR) * mask

    if look != "clean":  # Light falls unevenly.
        y, x = np.mgrid[0:H, 0:W].astype(np.float32)
        d = rng.uniform(0, 2 * np.pi)
        img *= (1 + rng.uniform(0.08, 0.24) * ((x / W - 0.5) * np.cos(d) + (y / H - 0.5) * np.sin(d)) * 2)[..., None]
        img *= np.array([rng.uniform(0.84, 1.02), 0.97, rng.uniform(0.95, 1.04)])
    grain = 2.5
    if look == "dark":
        img = 255 * np.clip(img / 255, 0, 1) ** 1.15 * rng.uniform(0.13, 0.26)
        img *= (0.55 + 0.9 * noise(rng, H, W, (700, 700)))[..., None]
        grain = rng.uniform(5, 8)
    if look == "blurry":
        if rng.random() < 0.5:
            img = cv2.GaussianBlur(img, (0, 0), rng.uniform(1.6, 2.7))
        else:
            n, k = int(rng.integers(7, 13)), np.zeros((15, 15), np.float32)
            t = rng.uniform(0, np.pi)
            cv2.line(k, (int(7 - n / 2 * np.cos(t)), int(7 - n / 2 * np.sin(t))), (int(7 + n / 2 * np.cos(t)), int(7 + n / 2 * np.sin(t))), 1.0, 1)
            img = cv2.filter2D(img, -1, k / k.sum())
    img = img + rng.normal(0, grain, img.shape)
    quality = int({"clean": 88, "small": 86}.get(look, rng.integers(72, 86)))
    cv2.imwrite(str(OUT / f"{case['id']}.jpg"), np.clip(img, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, quality])

    def place(p):
        for f in move:
            p = f(p)
        q = np.c_[p, np.ones(len(p))] @ M.T
        return np.round(q[:, :2] / q[:, 2:]).astype(int).ravel().tolist()
    points = {"face": oval, "code": full}
    return {"id": case["id"], "group": case["group"], "size": [W, H],
            "items": [{"kind": i["kind"], "text": i["text"], "parts": [place(points.get(i["kind"], grid)(r)) for r in i["rects"]]} for i in case["items"]],
            "words": [{"text": w["text"], "at": place(np.array([[w["rect"][0] + w["rect"][2] * u, w["rect"][1] + w["rect"][3] / 2] for u in (0.1, 0.3, 0.5, 0.7, 0.9)]))} for w in case["words"]]}


if __name__ == "__main__":
    shutil.rmtree(OUT, ignore_errors=True)
    OUT.mkdir(parents=True)
    with Pool(4) as pool:
        answers = pool.map(make, [json.loads(f.read_text()) for f in sorted(RAW.glob("*.json"))], chunksize=2)

    photos = HERE / "photos" / "scenes.json"  # Real photos, with faces marked by hand.
    if photos.exists():
        for n, s in enumerate(json.loads(photos.read_text())[SET], len(answers) + 1):
            group = "faces" if s["faces"] else "nothing"
            name = f"{n:03}-{group}-{Path(s['file']).stem}"
            img = cv2.imread(str(HERE / "photos" / s["file"]))
            cv2.imwrite(str(OUT / f"{name}.jpg"), img, [cv2.IMWRITE_JPEG_QUALITY, 88])
            answers.append({"id": name, "group": group, "size": [img.shape[1], img.shape[0]], "words": [],
                            "items": [{"kind": "face", "text": "", "parts": [np.round(oval(b)).astype(int).ravel().tolist()]} for b in s["faces"]] +
                            [{"kind": "name", "text": n["text"], "parts": [np.round(grid(n["box"])).astype(int).ravel().tolist()]} for n in s["names"]]})
    (OUT / "answers.json").write_text("[\n" + ",\n".join(json.dumps(a, ensure_ascii=False, separators=(",", ":")) for a in answers) + "\n]\n")
    print(len(answers), "pictures,", sum(len(a["items"]) for a in answers), "private details")
