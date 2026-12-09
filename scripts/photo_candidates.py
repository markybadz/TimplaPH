"""Collect several freely licensed photo candidates per dish for hand review.

Usage: python3 photo_candidates.py   (dishes and search terms are in CANDS below)
Saves candidates/<id>/<n>.jpg (960px) and candidates/<id>/meta.json with credits.
Pick the right one by hand, then copy it into www/img/dishes/ with its credit.
"""
import json, os, re, sys, time, urllib.parse
from itertools import zip_longest
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch_photos as fp

ROOT = fp.ROOT
OUT = os.path.join(ROOT, "candidates")
CANDS = {
    "garlic-mayo-dip": ["garlic mayonnaise", "aioli", "garlic dip", "mayonnaise dip"],
    "tomato-salted-egg-salad": ["salted egg", "itlog na maalat", "tomato salted egg", "ensaladang kamatis"],
    "crispy-fried-garlic": ["fried garlic", "garlic chips", "toasted garlic", "crispy garlic"],
    "pesang-isda": ["pesang isda", "pesa fish", "fish ginger soup", "fish soup bok choy", "pesang dalag"],
    "misua-manok": ["misua soup", "misua", "mee sua soup", "misua patola", "vermicelli chicken soup"],
    "estofadong-tulya": ["tulya", "clams garlic", "sauteed clams", "clam stir fry", "halaan"],
    "guisadong-sitaw": ["sitaw", "ginisang sitaw", "long beans stir fry", "yardlong bean dish", "string beans shrimp"],
    "kilawing-puso-ng-saging": ["puso ng saging", "banana blossom salad", "banana flower dish", "banana heart salad"],
    "ginisang-mais": ["ginisang mais", "corn soup", "corn spinach soup", "corn malunggay", "sauteed corn"],
    "green-mango-juice": ["green mango shake", "green mango juice", "raw mango drink", "mango juice glass", "aam panna"],
}
NEED = int(os.environ.get("PER_DISH", "8"))


def commons_all(q):
    data = fp.get({"action": "query", "generator": "search", "gsrnamespace": 6, "gsrlimit": 12,
                   "gsrsearch": f"{q} filetype:bitmap", "prop": "imageinfo",
                   "iiprop": "url|extmetadata|mime|size", "iiurlwidth": 960})
    out = []
    for p in sorted(data.get("query", {}).get("pages", {}).values(), key=lambda p: p.get("index", 99)):
        ii = (p.get("imageinfo") or [{}])[0]
        meta = ii.get("extmetadata", {})
        lic = fp.clean(meta.get("LicenseShortName", {}).get("value"))
        if ii.get("mime") not in ("image/jpeg", "image/png") or not fp.OK_LICENSE.match(lic) or ii.get("width", 0) < 500:
            continue
        out.append({"thumb": ii.get("thumburl") or ii.get("url"), "page": ii.get("descriptionurl"),
                    "title": p["title"].removeprefix("File:"), "license": lic,
                    "licenseUrl": fp.clean(meta.get("LicenseUrl", {}).get("value")),
                    "author": fp.clean(meta.get("Artist", {}).get("value"))[:120] or "Unknown author",
                    "via": "Wikimedia Commons"})
    return out


def openverse_all(q):
    url = fp.OV_API + "?" + urllib.parse.urlencode({"q": q, "license": ",".join(sorted(fp.OV_LICENSES)),
                                                    "page_size": 12, "mature": "false"})
    data = json.loads(fp.fetch(url, 30))
    out = []
    for it in data.get("results", []):
        if (it.get("width") or 0) < 500 or it.get("license") not in fp.OV_LICENSES:
            continue
        l = it["license"]
        lic = {"cc0": "CC0", "pdm": "Public domain", "by": "CC BY", "by-sa": "CC BY-SA"}[l]
        out.append({"thumb": it["url"], "page": it.get("foreign_landing_url") or it.get("detail_url"),
                    "title": (it.get("title") or "Untitled")[:120], "license": f"{lic} {it.get('license_version') or ''}".strip(),
                    "licenseUrl": it.get("license_url") or "", "author": (it.get("creator") or "Unknown author")[:120],
                    "via": (it.get("source") or it.get("provider") or "Openverse").title()})
    return out


def main():
    from PIL import Image
    import io
    for rid, qs in CANDS.items():
        d = os.path.join(OUT, rid); os.makedirs(d, exist_ok=True)
        pool, seen = [], set()
        for q in qs:
            for src in (commons_all, openverse_all):
                try:
                    for h in src(q):
                        if h["title"] in seen or h["title"] in fp.REJECT:
                            continue
                        seen.add(h["title"]); h["query"] = q; pool.append(h)
                except Exception as e:
                    print(f"! {rid} {q}: {e}")
                time.sleep(1)
        # interleave searches so the first candidates aren't all from one query
        by_q = {}
        for h in pool:
            by_q.setdefault(h["query"], []).append(h)
        pool = [h for group in zip_longest(*by_q.values()) for h in group if h]
        meta = []
        for h in pool:
            if len(meta) >= NEED:
                break
            try:
                im = Image.open(io.BytesIO(fp.fetch(h["thumb"]))).convert("RGB")
                im.thumbnail((960, 960))
                n = len(meta)
                im.save(os.path.join(d, f"{n}.jpg"), "JPEG", quality=80)
                meta.append(h)
            except Exception as e:
                print(f"! {rid} download: {e}")
            time.sleep(1)
        json.dump(meta, open(os.path.join(d, "meta.json"), "w"), ensure_ascii=False, indent=1)
        print(f"{rid}: {len(meta)} candidates")


if __name__ == "__main__":
    main()
