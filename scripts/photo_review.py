"""One-off: collect free-licensed photo candidates for dishes that still lack a real photo.
Saves candidates-review/<id>/<n>.jpg (700px) and meta.json. Nothing here is used by the app."""
import io, json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch_photos as fp
import photo_candidates as pc

CANDS = {
    "sweet-garlic-sauce": ["garlic sauce", "sweet garlic sauce", "lumpia sauce", "dipping sauce garlic"],
    "chicken-curry": ["Philippine chicken curry", "Chicken Curry in the Philippines", "Filipino chicken curry"],
    "chop-suey": ["Chop suey (Philippines)", "Filipino chop suey", "chop suey vegetables"],
    "picadillo": ["picadillo", "Filipino picadillo", "giniling", "ground beef potato carrot tomato stew"],
    "ginisang-repolyo": ["ginisang repolyo", "Filipino sauteed cabbage", "sauteed cabbage egg Philippines", "cabbage stir fry egg"],
    "kutsinta": ["Puto kutsinta", "Kutsinta", "kutsinta"],
    "dinakdakan": ["dinakdakan", "Ilocano pork salad", "pig face salad Philippines", "pork ears salad mayonnaise"],
}
OUT = os.path.join(fp.ROOT, "candidates-review")


def main():
    from PIL import Image
    for rid, qs in CANDS.items():
        d = os.path.join(OUT, rid); os.makedirs(d, exist_ok=True)
        pool, seen = [], set()
        for q in qs:
            for src in (pc.commons_all, pc.openverse_all):
                try:
                    for h in src(q):
                        if h["title"] not in seen:
                            seen.add(h["title"]); h["query"] = q; pool.append(h)
                except Exception as e:
                    print(f"! {rid} {q}: {e}")
                time.sleep(1)
        meta = []
        for h in pool[:10]:
            try:
                im = Image.open(io.BytesIO(fp.fetch(h["thumb"]))).convert("RGB")
                im.thumbnail((700, 700))
                im.save(os.path.join(d, f"{len(meta)}.jpg"), "JPEG", quality=75)
                meta.append(h)
            except Exception as e:
                print(f"! {rid} download: {e}")
            time.sleep(1)
        json.dump(meta, open(os.path.join(d, "meta.json"), "w"), ensure_ascii=False, indent=1)
        print(f"{rid}: {len(meta)} candidates")


if __name__ == "__main__":
    main()
