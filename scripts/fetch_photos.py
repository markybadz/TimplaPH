"""Download freely licensed dish photos from Wikimedia Commons into www/img/dishes/.

Runs on GitHub Actions (open internet). For each recipe it searches Commons, keeps only
CC0 / public domain / CC BY / CC BY-SA images, saves an 800px JPEG and records credits in
www/img/dishes/credits.json. Existing photos are kept unless --refresh is passed.
Edit QUERY to steer a search, or add an id to SKIP to keep its illustration.
"""
import json, os, re, sys, time, urllib.error, urllib.parse, urllib.request, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "www", "img", "dishes")
API = "https://commons.wikimedia.org/w/api.php"
UA = {"User-Agent": "TimplaPH-photo-fetch/1.1 (recipe app build script; https://github.com) python-urllib"}

QUERY = {
    "garlic-mayo-dip": "garlic mayonnaise dip", "vinegar-garlic-sauce": "spiced vinegar sawsawan",
    "sweet-spicy-sauce": "banana ketchup", "achara": "atchara papaya", "vinegar-bagoong-sauce": "bagoong alamang",
    "sweet-sour-sauce": "sweet and sour sauce", "spicy-vinegar-dip": "sinamak vinegar",
    "tomato-salted-egg-salad": "salted egg tomato salad", "salted-eggs": "itlog na maalat salted egg",
    "crispy-fried-garlic": "fried garlic", "liver-paste": "liver spread", "steamed-rice": "steamed white rice bowl",
    "camaron-rebosado": "camaron rebosado", "calamares": "calamares fried squid", "chicken-tamales": "tamales Philippines",
    "empanada": "empanada Philippines", "pandesal": "pandesal", "lumpiang-shanghai": "lumpiang shanghai",
    "lumpiang-sariwa": "lumpiang sariwa", "crispy-fishballs": "fishball Philippines", "ukoy": "okoy fritter",
    "pesang-isda": "pesang isda", "pancit-molo": "pancit molo", "sinigang-hipon": "sinigang na hipon",
    "sopas": "sopas macaroni soup", "batchoy": "batchoy", "misua-manok": "misua soup", "tinola": "tinola",
    "nilagang-baboy": "nilagang baboy", "sopas-upo": "upo soup", "inihaw-na-baboy": "inihaw na liempo",
    "humba": "humba pork", "lechon-kawali": "lechon kawali", "hamon": "hamon Christmas ham Philippines",
    "bicol-express": "bicol express", "tocino": "tocino", "menudo": "pork menudo", "bistek": "bistek tagalog",
    "kaldereta": "kaldereta", "morcon": "morcon", "kare-kare": "kare-kare oxtail", "embutido": "embutido",
    "afritada": "afritada", "inihaw-na-manok": "inihaw na manok", "pininyahang-manok": "pininyahang manok",
    "asadong-manok": "chicken asado Filipino", "chicken-adobo": "chicken adobo", "pritong-manok": "Filipino fried chicken",
    "pochero": "pochero", "pastel-de-pollo": "chicken pastel", "guisadong-pusit": "squid Filipino dish",
    "estofadong-tulya": "clams Filipino", "sarsiadong-tilapia": "fried tilapia", "guisadong-sitaw": "sitaw shrimp",
    "daing-na-bangus": "daing na bangus", "escabeche": "escabeche fish Philippines", "paksiw-na-isda": "paksiw na isda",
    "rellenong-alimasag": "rellenong alimasag", "kinilaw": "kinilaw", "pinakbet": "pinakbet",
    "ginisang-munggo": "ginisang munggo", "ginisang-sayote": "chayote sauteed", "kilawing-puso-ng-saging": "banana blossom dish",
    "rellenong-talong": "rellenong talong", "ginisang-mais": "corn shrimp sauteed", "ensaladang-kangkong": "kangkong",
    "arroz-a-la-cubana": "arroz a la cubana", "bringhe": "bringhe", "seafood-paella": "paella seafood",
    "sinangag": "sinangag garlic fried rice", "arroz-caldo": "arroz caldo", "bihon-guisado": "pancit bihon",
    "pancit-luglug": "pancit palabok", "sotanghon-guisado": "sotanghon", "ginataang-bilo-bilo": "ginataang bilo-bilo",
    "champorado": "champorado", "ube-halaya": "ube halaya", "biko": "biko rice cake", "polvoron": "polvoron",
    "yema": "yema candy", "turon": "turon banana", "bibingka": "bibingka", "halo-halo": "halo-halo dessert",
    "hot-chocolate": "tsokolate tablea", "suman": "suman malagkit", "sago-gulaman": "sago at gulaman",
    "mango-juice": "mango shake", "green-mango-juice": "green mango shake", "salabat": "salabat ginger tea",
    "leche-flan": "leche flan", "pork-sisig": "sisig", "chicken-inasal": "chicken inasal", "pork-adobo": "adobong baboy",
    "sinigang-na-baboy": "sinigang na baboy", "bulalo": "bulalo", "laing": "laing", "dinuguan": "dinuguan",
    "tortang-talong": "tortang talong", "pancit-canton": "pancit canton", "pork-bbq": "pork barbecue Philippines",
    "beef-tapa": "tapsilog", "ginataang-kalabasa": "ginataang kalabasa", "ginisang-ampalaya": "ampalaya egg",
    "adobong-kangkong": "adobong kangkong", "puto": "puto rice cake", "maja-blanca": "maja blanca",
    "buko-pandan": "buko pandan", "taho": "taho",
}
# Sauces and sides with no clear photo on Commons keep their illustration.
SKIP = {"garlic-mayo-dip", "sweet-garlic-sauce", "crispy-fried-garlic", "tomato-salted-egg-salad",
        "vinegar-bagoong-sauce", "sweet-sour-sauce",
        # Commons had no correct photo for these when reviewed (Dec 2026):
        "asadong-manok", "estofadong-tulya", "guisadong-sitaw", "liver-paste", "paksiw-na-isda", "pastel-de-pollo", "rellenong-talong", "sopas-upo", "green-mango-juice", "guisadong-pusit", "kilawing-puso-ng-saging"}
# Photos reviewed by hand and rejected as the wrong subject; the search moves on to the next result.
REJECT = [  "Sinangag Recipe (Garlic Fried Rice).jpg",  "Banana Ketchup.jpg",  "07163jfCuisine of the Philippines Bottle gourd fvf 12.jpg",  "Traditional Cebuano fermented condiments and dipping sauces inside Toledo Public Market.jpg",  "Pancit sotanghon (Philippines) 06.jpg",  "Chinese Convolvulus - Kangkong..jpg",  "Filet, broccoli gratin and crispy oven fries with truffle ketchup and garlic aioli to dip! #nomnom #itswhatsfordinner #f",  "food_meals_sandwiches_egg_salad_2",  "Wilted Kale Salad with Deep-fried Garlic & Lemon",  "Scampi Miso Soup - Sushi Bar at the Fish Market AUD6 - by Julia",  "Misua noodle making Taiwan",  "Freschezza Del Mare",  "小龙包 Xiao Long Bao - Din Tai Fung AUD8.80",  "Tokyo Banana Heart",  "corn shrimp chowder",  "Watermelon Mango Salad",  "01Sinabawang puso ng saging, talbos ng sitaw, sigarilyas, okra 07.jpg",  "788Common houseflies on Paksiw na isda 02.jpg",  "873Home cooking of ginisang upo with Campbells Cream of Mushroom Soup 20.jpg",  "Calamares is a popular dish in many cuisines, especially in Mediterranean and Filipino food cultures. It consists of battered and deep-fried squid rings, often served as an appetizer or snack.jpg",  "Chicken inasal (Philippines).jpg",  "Embutidos en una carniceria del Mercado Municipal de Sao Paulo.jpg",  "Fossil Clams and Snails.jpg",  "Galeopsis tetrahit - kare kõrvik Keilas.jpg",  "Green Mango imported from iNaturalist photo 282336546 on 17 March 2024.jpg",  "Lomo en adobo-2009.jpg",  "Pastel de pollo - ingredientes (2).jpg",  "Pinoy Pandesal.jpg",  "Poombe Kajipu (Banana Blossom Stir Fry with Coconut).jpg",  "Pork adobo, menudo, and rice in a takeout container at Taste of the Philippines.jpg",  "RenoLiverSpread.jpg",  "Suman Talwar.jpg",  "Sun halo optical phenomenon edit.jpg",  "Tortang Talong 2019.jpg",  "Tortang Talong 2019.jpg" ]
STOP = {"filipino", "philippines", "with", "dish", "sauteed", "soup", "food"}
OK_LICENSE = re.compile(r"^(cc0|public domain|pd|cc[ -]by(-sa)?[ -]?\d)", re.I)


def fetch(url, timeout=60):
    """GET with polite retries: Wikimedia answers 429 when a client goes too fast."""
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503) or attempt == 5:
                raise
            wait = int(e.headers.get("Retry-After") or 0) or 10 * (attempt + 1)
            print(f"  rate limited, waiting {wait}s"); time.sleep(wait)


def get(params):
    return json.loads(fetch(API + "?" + urllib.parse.urlencode({**params, "format": "json"}), 30))


def clean(s):
    return html.unescape(re.sub(r"<[^>]+>", "", s or "")).strip()


def find(query):
    data = get({"action": "query", "generator": "search", "gsrnamespace": 6, "gsrlimit": 15,
                "gsrsearch": f"{query} filetype:bitmap", "prop": "imageinfo",
                "iiprop": "url|extmetadata|mime|size", "iiurlwidth": 960})
    pages = sorted(data.get("query", {}).get("pages", {}).values(), key=lambda p: p.get("index", 99))
    for p in pages:
        ii = (p.get("imageinfo") or [{}])[0]
        meta = ii.get("extmetadata", {})
        lic = clean(meta.get("LicenseShortName", {}).get("value"))
        if ii.get("mime") not in ("image/jpeg", "image/png") or not OK_LICENSE.match(lic):
            continue
        if ii.get("width", 0) < 500:
            continue
        words = [w for w in re.findall(r"[a-z]+", query.lower()) if len(w) > 3 and w not in STOP]
        if words and not any(w in p["title"].lower() for w in words):
            continue  # title doesn't mention the dish: likely an unrelated photo
        if p["title"].removeprefix("File:") in REJECT:
            continue
        return {"thumb": ii.get("thumburl") or ii.get("url"), "page": ii.get("descriptionurl"),
                "title": p["title"].removeprefix("File:"), "license": lic,
                "licenseUrl": clean(meta.get("LicenseUrl", {}).get("value")),
                "author": clean(meta.get("Artist", {}).get("value"))[:120] or "Unknown author"}
    return None


OV_API = "https://api.openverse.org/v1/images/"
# Second source (Openverse indexes Flickr and other CC collections) for dishes Commons couldn't cover.
OV_QUERY = {
    "garlic-mayo-dip": "garlic aioli dip", "vinegar-bagoong-sauce": "bagoong", "sweet-garlic-sauce": "lumpia sauce",
    "sweet-sour-sauce": "sweet and sour sauce", "tomato-salted-egg-salad": "salted egg tomato",
    "crispy-fried-garlic": "fried garlic", "liver-paste": "liver pate", "pesang-isda": "fish ginger soup",
    "misua-manok": "misua", "sopas-upo": "upo gourd", "hamon": "glazed ham pineapple",
    "inihaw-na-manok": "chicken barbecue skewers Philippines", "asadong-manok": "chicken asado",
    "pastel-de-pollo": "chicken pot pie", "guisadong-pusit": "adobong pusit", "estofadong-tulya": "clams sauteed garlic",
    "guisadong-sitaw": "long beans shrimp", "paksiw-na-isda": "paksiw", "rellenong-alimasag": "stuffed crab",
    "kilawing-puso-ng-saging": "banana heart", "rellenong-talong": "stuffed eggplant", "ginisang-mais": "corn shrimp",
    "green-mango-juice": "green mango juice",
}
OV_LICENSES = {"cc0", "pdm", "by", "by-sa"}


def find_openverse(query):
    url = OV_API + "?" + urllib.parse.urlencode({"q": query, "license": ",".join(sorted(OV_LICENSES)),
                                                 "page_size": 20, "mature": "false"})
    data = json.loads(fetch(url, 30))
    words = [w for w in re.findall(r"[a-z]+", query.lower()) if len(w) > 3 and w not in STOP]
    for it in data.get("results", []):
        title = it.get("title") or ""
        if (it.get("width") or 0) < 500 or title in REJECT or it.get("license") not in OV_LICENSES:
            continue
        hay = (title + " " + " ".join(t.get("name", "") for t in it.get("tags") or [])).lower()
        if words and not any(w in hay for w in words):
            continue
        lic = it["license"].upper().replace("PDM", "Public domain").replace("BY-SA", "CC BY-SA").replace("BY", "CC BY") if it["license"] != "cc0" else "CC0"
        if it["license"] == "by-sa": lic = "CC BY-SA"
        return {"thumb": it["url"], "page": it.get("foreign_landing_url") or it.get("detail_url"),
                "title": title[:120] or "Untitled", "license": f"{lic} {it.get('license_version') or ''}".strip(),
                "licenseUrl": it.get("license_url") or "", "author": (it.get("creator") or "Unknown author")[:120],
                "via": (it.get("source") or it.get("provider") or "Openverse").title()}
    return None


def save(rid, hit, credits):
    fname = f"{rid}.jpg"
    raw = fetch(hit["thumb"])
    try:  # shrink big originals to 960px when Pillow is available
        from PIL import Image
        import io
        im = Image.open(io.BytesIO(raw)).convert("RGB")
        im.thumbnail((960, 960))
        im.save(os.path.join(OUT, fname), "JPEG", quality=80)
    except ImportError:
        open(os.path.join(OUT, fname), "wb").write(raw)
    credits[rid] = {"file": fname, "via": hit.get("via", "Wikimedia Commons"),
                    **{k: hit[k] for k in ("title", "author", "license", "licenseUrl", "page")}}
    print(f"+ {rid}: {hit['title']} ({hit['license']}, {credits[rid]['via']})")


def main():
    refresh = "--refresh" in sys.argv
    os.makedirs(OUT, exist_ok=True)
    cpath = os.path.join(OUT, "credits.json")
    credits = json.load(open(cpath)) if os.path.exists(cpath) and not refresh else {}
    recipes = json.load(open(os.path.join(ROOT, "www", "menu.json"), encoding="utf-8"))["recipes"]
    got = 0
    for r in recipes:
        rid = r["id"]
        if rid in credits and os.path.exists(os.path.join(OUT, credits[rid]["file"])):
            continue
        try:
            hit = None if rid in SKIP else find(QUERY.get(rid, r.get("local") or r["name"]))
            if not hit:
                hit = find_openverse(OV_QUERY.get(rid, QUERY.get(rid, r["name"])))
            if not hit:
                print(f"- {rid}: no free image found"); continue
            save(rid, hit, credits)
            got += 1
        except Exception as e:  # keep going; the app falls back to the illustration
            print(f"! {rid}: {e}")
        time.sleep(2)
    with open(cpath, "w", encoding="utf-8") as fh:
        json.dump(dict(sorted(credits.items())), fh, ensure_ascii=False, indent=1)
    print(f"{got} new photos, {len(credits)} total")


if __name__ == "__main__":
    main()
