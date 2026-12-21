{
/* ---------- state ---------- */
const CATS = [
  ['all', 'All dishes'], ['meat', 'Pork & Beef'], ['poultry', 'Chicken'], ['seafood', 'Seafood'], ['soups', 'Soups'],
  ['vegetables', 'Gulay'], ['rice-noodles', 'Rice & Pancit'], ['appetizers', 'Merienda & Pica-pica'], ['desserts', 'Desserts & Drinks'], ['basics', 'Sawsawan & Basics'], ['mine', 'My recipes']];
const MEALS = [['breakfast', 'Almusal'], ['lunch', 'Tanghalian'], ['dinner', 'Hapunan'], ['merienda', 'Merienda'], ['pulutan', 'Pulutan'], ['party', 'Handaan'], ['holiday', 'Pasko & Fiesta'], ['drinks', 'Drinks'], ['side', 'Sawsawan & sides']];
/* native plugins (Capacitor); all are optional so the web preview still works */
const CAP = window.Capacitor, NATIVE = !!(CAP && CAP.isNativePlatform && CAP.isNativePlatform()), PLATFORM = (CAP && CAP.getPlatform && CAP.getPlatform()) || 'web';
const plug = n => { try { return NATIVE && CAP.isPluginAvailable(n) ? CAP.registerPlugin(n) : null; } catch { return null; } };
const AppP = plug('App'), Notif = plug('LocalNotifications'), Awake = plug('KeepAwake'), FSys = plug('Filesystem'), ShareP = plug('Share');
const TIPS = PLATFORM !== 'ios'; /* App Store requires in-app purchase for tips, so the tip jar is Android and web only */
const QUICK = [['quick', 'Under 30 min'], ['spicy', 'Maanghang'], ['web', 'New from the web']];
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('tp-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v, fromCloud) { try { localStorage.setItem('tp-' + k, JSON.stringify(v)); if (k === 'grocery') updBadge(); if (!fromCloud && SYNC_KEYS.includes(k)) touched(k); return true; } catch { return false; } }
};
/* things that follow you between phones when you sign in (photos stay on the phone) */
const SYNC_KEYS = ['favs', 'grocery', 'checks', 'done'];
/* change time per item; always later than the last synced one, even if phone clocks differ */
function touched(k) { const m = store.get('mod', {}); m[k] = Math.max(Date.now(), (m[k] || 0) + 1); store.set('mod', m); schedulePush(); }
let R = [], byId = {};
const S = { cat: store.get('cat', 'all'), meal: '', quick: '', q: '', sort: 'az', favs: new Set(), diet: '', scale: {}, checks: {}, done: {} };
function loadState() {
  S.favs = new Set(store.get('favs', [])); S.checks = {}; S.done = {};
  for (const [k, v] of Object.entries(store.get('checks', {}))) S.checks[k] = new Set(v);
  for (const [k, v] of Object.entries(store.get('done', {}))) S.done[k] = new Set(v);
}
loadState();
const saveTicks = () => { const o = m => Object.fromEntries(Object.entries(m).filter(([, v]) => v.size).map(([k, v]) => [k, [...v]])); store.set('checks', o(S.checks)); store.set('done', o(S.done)); };
const view = $('#view');
{ const th = store.get('theme', ''); if (th) document.documentElement.dataset.theme = th; }
function updBadge() {
  const n = store.get('grocery', []).filter(x => !x.done).length;
  document.querySelectorAll('[data-nav="grocery"]').forEach(a => { let b = a.querySelector('.bdg'); if (n) { if (!b) { b = document.createElement('i'); b.className = 'bdg'; a.append(b); } b.textContent = n > 99 ? '99+' : n; } else b?.remove(); });
}

/* ---------- helpers ---------- */
const total = r => (r.prep || 0) + (r.cook || 0);
const mins = m => m >= 60 ? `${Math.floor(m / 60)} hr${m % 60 ? ' ' + (m % 60) + ' min' : ''}` : `${m} min`;
const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
/* your own photos live in IndexedDB (much more room than localStorage's ~5 MB) */
const PHOTOS = {};
let dbp = null;
const idb = () => dbp || (dbp = new Promise((res, rej) => { const o = indexedDB.open('timplaph', 2); o.onupgradeneeded = () => { for (const n of ['photos', 'kv']) if (!o.result.objectStoreNames.contains(n)) o.result.createObjectStore(n); }; o.onsuccess = () => res(o.result); o.onerror = () => rej(o.error); }));
const idbDo = (mode, fn, name = 'photos') => idb().then(db => new Promise((res, rej) => { const tx = db.transaction(name, mode), r = fn(tx.objectStore(name)); tx.oncomplete = () => res(r && r.result); tx.onerror = tx.onabort = () => rej(tx.error); }));
const kvGet = k => idbDo('readonly', st => st.get(k), 'kv').catch(() => null), kvPut = (k, v) => idbDo('readwrite', st => st.put(v, k), 'kv').catch(() => {});
async function loadPhotos() {
  const old = Object.keys(localStorage).filter(k => k.startsWith('tp-photo-'));
  try {
    for (const k of old) { await idbDo('readwrite', st => st.put(JSON.parse(localStorage.getItem(k)), k.slice(9))); localStorage.removeItem(k); }
    const keys = await idbDo('readonly', st => st.getAllKeys()), vals = await idbDo('readonly', st => st.getAll());
    keys.forEach((k, i) => PHOTOS[k] = vals[i]);
  } catch { old.forEach(k => { try { PHOTOS[k.slice(9)] = JSON.parse(localStorage.getItem(k)); } catch {} }); }
}
const photo = id => PHOTOS[id] || null;
let PH = {};
const imgOf = (r, cls) => { const p = photo(r.id) || dishSrc(r.id); return p ? `<img class="photo" src="${esc(p)}" alt="Photo of ${esc(r.name)}" loading="lazy" onerror="this.outerHTML=dishArt(byIdG['${r.id}'],'${cls || 'art'}')">` : dishArt(r, cls || 'art'); };
const photoCredit = r => { const c = PH[r.id]; if (!c || photo(r.id)) return ''; if (c.own) return '<p class="credit">Photo: TimplaPH.</p>'; return `<p class="credit">Photo: <a href="${esc(c.page)}" target="_blank" rel="noopener">${esc(c.title)}</a> by ${esc(c.author)}, ${c.licenseUrl ? `<a href="${esc(c.licenseUrl)}" target="_blank" rel="noopener">${esc(c.license)}</a>` : esc(c.license)}, via ${esc(c.via || 'Wikimedia Commons')}, cropped or resized for this app. Photos show the dish in general and may differ from this recipe.</p>`; };
function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.append(t); setTimeout(() => t.remove(), 2200); }
function heart(on) { return `<svg viewBox="0 0 24 24"><path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z"/></svg>`; }

/* quantities: parse leading number (1, 1/2, 1 1/2, 1.5, 4–6) and scale it */
const NUM = '(\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:\\.\\d+)?)';
const QRE = new RegExp('^' + NUM + '(?:\\s*[–-]\\s*' + NUM + ')?');
const val = s => s.includes(' ') ? s.split(/\s+/).reduce((a, p) => a + val(p), 0) : s.includes('/') ? s.split('/')[0] / s.split('/')[1] : +s;
function fmt(x, metric) {
  if (metric) return x >= 100 ? String(Math.round(x / 5) * 5) : String(Math.round(x * 10) / 10);
  const w = Math.floor(x + 1e-9), f = x - w, F = [[0, ''], [.25, '1/4'], [.333, '1/3'], [.5, '1/2'], [.667, '2/3'], [.75, '3/4'], [1, '']];
  let best = F[0]; for (const c of F) if (Math.abs(f - c[0]) < Math.abs(f - best[0])) best = c;
  const whole = best[0] === 1 ? w + 1 : w;
  if (x < .2 && x > 0) return '1/8';
  return whole ? (best[1] ? `${whole} ${best[1]}` : String(whole)) : (best[1] || String(Math.round(x * 100) / 100));
}
function scaleLine(line, k) {
  const m = line.match(QRE); if (!m) return { q: '', rest: line };
  const rest = line.slice(m[0].length), metric = /^\s*(g|kg|ml|l|cm)\b/.test(rest);
  if (k === 1) return { q: m[0], rest };
  const unit = /^\s*(g|kg|ml|l|cm|cups?|tbsp|tsp|cans?|packs?|packets?|bars?|bags?|sachets?|bunch|bunches|heads?|stalks?|sheets?)\b/i.test(rest);
  const count = !unit && !/[./]/.test(m[0]);
  const f = x => count ? String(Math.max(1, Math.round(x))) : fmt(x, metric);
  const a = f(val(m[1]) * k), b = m[2] ? f(val(m[2]) * k) : '';
  return { q: b ? `${a}–${b}` : a, rest };
}
/* timers: find durations in a step */
function durations(text) {
  const out = [], re = /(\d+)(?:\s*(?:–|-|to)\s*(\d+))?\s*(minutes?|mins?|hours?|hrs?)\b/gi; let m;
  while ((m = re.exec(text))) { const n = +(m[2] || m[1]); const sec = /^h/i.test(m[3]) ? n * 3600 : n * 60; if (sec <= 6 * 3600 && !out.includes(sec)) out.push(sec); }
  return out;
}


/* ---------- diet types ----------
   Worked out from the ingredient list and method (not hand-checked per dish), so the app says
   "check labels" for store-bought sauces. Fish sauce, bagoong, oyster sauce, stock cubes, egg,
   dairy, honey, lard and gelatin all count as animal ingredients. */
const D_MEAT = /\b(pork|baboy|liempo|belly|ribs?|beef|baka|brisket|oxtail|tripe|shank|sirloin|chicken|manok|duck|itik|goat|kambing|lamb|ham|bacon|chorizo|longganisa|hotdogs?|sausages?|tocino|tapa|corned|bulalo|chicharr[oó]n|liver|atay|bones?|ground meat|bagnet|lechon|spam|blood|dugo|meat|steak|loin|ears|trotters|pata|tenderloin|giblets?|gizzards?)\b/;
const D_FISH = /\b(fish|isda|bangus|milkfish|tilapia|galunggong|tuna|sardines?|dilis|anchov\w*|tuyo|daing|mackerel|salmon|shrimps?|prawns?|hipon|squid|pusit|crabs?|alimango|alimasag|mussels?|tahong|clams?|oysters?|scallops?|lobster|shellfish|fishballs?|kikiam|tinapa|dried fish|eel|hito|catfish|lapu-lapu|maya-maya|talaba)\b/;
const D_SAUCE = /\b(patis|bagoong|alamang|fish sauce|shrimp paste|oyster sauce|worcestershire|anchovy)\b/;
const D_HIDDEN = /\b(lard|manteca|gelatin|gelatine|rennet|suet)\b/;
const D_DAIRY = /\b(eggs?|itlog|milk|gatas|cheese|keso|butter|cream|yogurt|ghee|honey|mayonnaise|mayo|condensed|evaporated|custard|leche flan|quick-melt|margarine)\b/;
const D_STOCK = /\b(broth|stock|bouillon|knorr|magic sarap|sarap|consomm[eé])\b/;
const D_OK = /coconut (milk|cream)|peanut butter|soy milk|almond milk|oat milk|vegetable (broth|stock)|vegetarian (broth|stock)|cream of tartar|cocoa butter|butter beans?|eggplant|plant-based/g;
const dietCache = {};
function dietOf(r) {
  const key = r.id + '|' + r.ing.length + '|' + r.steps.length; if (dietCache[key]) return dietCache[key];
  const text = norm(r.ing.join(' | ') + ' | ' + r.steps.join(' ')).replace(D_OK, ' ');
  const meat = D_MEAT.test(text), fish = D_FISH.test(text), sauce = D_SAUCE.test(text), hidden = D_HIDDEN.test(text), dairy = D_DAIRY.test(text), stock = D_STOCK.test(text);
  const t = new Set();
  if (!meat && !fish && !sauce && !hidden && !stock) { t.add('vegetarian'); if (!dairy) t.add('vegan'); }
  if (!meat && !hidden && !stock) t.add('pescatarian');
  if (meat) t.add('meat'); if (fish) t.add('seafood');
  return dietCache[key] = t;
}
const DIETS = [['vegan', 'Vegan'], ['vegetarian', 'Vegetarian (gulay lang)'], ['pescatarian', 'Pescatarian'], ['meat', 'Meat dishes'], ['seafood', 'Seafood dishes']];

/* ---------- views ---------- */
function filtered() {
  const q = norm(S.q.trim());
  let list = R.filter(r => (S.cat === 'all' || r.cat === S.cat) && (!S.diet || dietOf(r).has(S.diet)) && (!S.meal || r.meals.includes(S.meal)) &&
    (!S.quick || (S.quick === 'quick' ? total(r) <= 30 && !r.wait : S.quick === 'spicy' ? r.spicy || /chil|sili|labuyo/i.test(r.ing.join(' ')) : r.src.length)) &&
    (!q || q.split(/\s+/).every(w => norm([r.name, r.local, r.region, r.intro, r.ing.join(' ')].join(' ')).includes(w))));
  if (S.sort === 'quick') list.sort((a, b) => total(a) - total(b));
  else if (S.sort === 'cheap') list.sort((a, b) => estCost(a) - estCost(b));
  else if (S.sort === 'cat') list.sort((a, b) => a.cat.localeCompare(b.cat) || a.name.localeCompare(b.name));
  else list.sort((a, b) => a.name.localeCompare(b.name));
  return list;
}
function card(r, extra) {
  return `<div class="card"><a class="cardlink" href="#r-${r.id}">${imgOf(r)}
    <div class="body"><h3>${esc(r.name)}</h3>${r.local && r.local !== r.name ? `<div class="local">${esc(r.local)}</div>` : ''}
    <div class="meta"><span>${mins(total(r))}${r.wait ? ' + ' + esc(r.wait) : ''}</span><span>Serves ${esc(r.servesText)}</span><span>~₱${estCost(r)}</span></div>${extra ? `<div class="match">${extra}</div>` : ''}</div></a>
    ${r.src.length ? '<span class="badge web">Web pick</span>' : r.region ? `<span class="badge">${esc(r.region)}</span>` : ''}
    <button class="planbtn" data-plan="${r.id}" aria-label="Add ${esc(r.name)} to meal planner">${calSvg()}</button>
    <button class="fav ${S.favs.has(r.id) ? 'on' : ''}" data-fav="${r.id}" aria-label="Save ${esc(r.name)}" aria-pressed="${S.favs.has(r.id)}">${heart()}</button></div>`;
}
const CAT_PICK = { all: 'kare-kare', meat: 'lechon-kawali', poultry: 'chicken-adobo', seafood: 'daing-na-bangus', soups: 'sinigang-na-baboy', vegetables: 'pinakbet', 'rice-noodles': 'pancit-luglug', appetizers: 'lumpiang-shanghai', desserts: 'halo-halo', basics: 'achara' };
function catImg(k) {
  if (k === 'mine') return '<span class="catart emoji" aria-hidden="true">📒</span>';
  const want = CAT_PICK[k], r = (PH[want] && byId[want]) || R.find(x => (k === 'all' || x.cat === k) && PH[x.id]);
  return r ? `<img class="catart" src="${esc(dishSrc(r.id))}" alt="" loading="lazy" style="object-fit:cover">` : (k === 'all' ? dishArt({ id: 'all', cat: 'poultry', art: 'plate', color: '#5a3a22', name: 'all' }, 'catart') : catArt(k));
}
function dishOfDay() { const d = new Date(); const n = d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate(); const main = R.filter(r => r.cat !== 'basics' && PH[r.id]).length ? R.filter(r => r.cat !== 'basics' && PH[r.id]) : R.filter(r => r.cat !== 'basics'); return main[n % main.length]; }

function home() {
  const pick = dishOfDay();
  view.innerHTML = `
  <section class="hero"><div>
    <h1>Lutong-bahay, <em>made easy.</em></h1>
    <p>${R.length} Filipino recipes, from adobo to halo-halo, with step timers, servings you can scale and tips from a very hungry home cook.</p>
    <form class="search" id="sf" role="search"><input id="q" type="search" placeholder="Search adobo, sinigang, ube…" value="${esc(S.q)}" aria-label="Search recipes"><button>Hanapin</button></form>
    <div class="heroacts"><a class="btn" href="#fridge">What's in my fridge?</a><a class="btn" href="#budget">Target budget</a><a class="btn" href="#wheel">🎡 Spin the wheel</a><a class="btn" href="#addrecipe">+ Add my recipe</a><button class="btn" data-shuffle>Surprise me</button></div>
    <div class="stats"><span>${R.filter(r => !r.src.length && !r.mine).length} from the cookbook</span><span>${R.filter(r => r.src.length).length} web picks</span><span>${S.favs.size} saved</span></div>
  </div><a class="heroart" href="#r-${pick.id}">${imgOf(pick)}<span>Ulam of the day: ${esc(pick.name)}</span></a></section>
  <section class="band">
    <div class="cats">${CATS.map(([k, l]) => `<button class="cat ${S.cat === k ? 'on' : ''}" data-cat="${k}" aria-pressed="${S.cat === k}">${catImg(k)}${esc(l)}</button>`).join('')}</div>
    <div class="chips">${MEALS.map(([k, l]) => `<button class="chip ${S.meal === k ? 'on' : ''}" data-meal="${k}">${l}</button>`).join('')}${QUICK.map(([k, l]) => `<button class="chip ${S.quick === k ? 'on' : ''}" data-quick="${k}">${l}</button>`).join('')}</div>
    <div class="chips dietrow" aria-label="Diet type">${DIETS.map(([k, l]) => `<button class="chip diet ${S.diet === k ? 'on' : ''}" data-diet="${k}" aria-pressed="${S.diet === k}">${k === 'vegan' ? '🌱 ' : ''}${l}</button>`).join('')}</div>
    <div class="sortrow"><h2 id="count"></h2><select id="sort" aria-label="Sort recipes"><option value="az">A to Z</option><option value="quick">Quickest first</option><option value="cat">By category</option><option value="cheap">Cheapest first</option></select></div>
    <div class="grid" id="grid"></div>
    ${TIPS ? `<a class="tipcta" href="#support">${cupSvg()}<span><b>Enjoying TimplaPH?</b>Treat the dev to a kape. Every tip keeps the recipes coming.</span></a>` : ''}
  </section>`;
  $('#sort').value = S.sort;
  renderGrid();
}
function renderGrid() {
  const list = filtered(), g = $('#grid'); if (!g) return;
  $('#count').textContent = `${list.length} recipe${list.length === 1 ? '' : 's'}`;
  g.innerHTML = list.length ? list.map(card).join('') : `<div class="empty"><h3>Walang nahanap</h3>No recipes match that. Try another word or clear the filters.<div class="row" style="justify-content:center"><button class="btn" data-clear>Clear filters</button></div></div>`;
}

function recipe(id) {
  const r = byId[id]; if (!r) return notFound();
  const k = S.scale[id] || 1, servings = Math.round(r.serves * k * 10) / 10;
  const checks = S.checks[id] || (S.checks[id] = new Set()), done = S.done[id] || (S.done[id] = new Set());
  let n = 0;
  const ing = r.ing.map(line => {
    if (line.startsWith('## ')) return `<li class="grp">${esc(line.slice(3))}</li>`;
    const i = n++, { q, rest } = scaleLine(line, k);
    return `<li class="${checks.has(i) ? 'done' : ''}"><input type="checkbox" id="i${i}" data-ing="${i}" ${checks.has(i) ? 'checked' : ''}><label for="i${i}">${q ? `<span class="q">${esc(q)}</span>` : ''}${esc(rest)}</label></li>`;
  }).join('');
  const steps = r.steps.map((s, i) => `<li class="${done.has(i) ? 'done' : ''}"><div><div data-step="${i}" role="button" tabindex="0" aria-pressed="${done.has(i)}" title="Tap to mark this step done">${esc(s)}</div>${durations(s).map(sec => `<button class="tbtn" data-timer="${sec}" data-label="${esc(r.name)}: step ${i + 1}">Start ${mins(sec / 60)} timer</button>`).join('')}</div></li>`).join('');
  view.innerHTML = `
  <div class="rhero">${imgOf(r, 'art')}
    <a class="pill back" href="#home" aria-label="Back to recipes">← Recipes</a>
    <div class="rtools"><label class="pill" for="ph">${photo(id) ? 'Change photo' : 'Add your photo'}</label><input id="ph" type="file" accept="image/*" hidden>
      ${photo(id) ? '<button class="pill" data-rmphoto>Remove photo</button>' : ''}
      <button class="pill" data-pdf1="${id}">PDF</button>${r.mine ? `<a class="pill" href="#edit-${id}">Edit</a>` : ''}<button class="pill" data-plan="${id}">Plan</button>
      <button class="pill" data-coll="${id}">Collect</button>
      <button class="pill ${S.favs.has(id) ? 'on' : ''}" data-fav="${id}">${S.favs.has(id) ? 'Saved' : 'Save'}</button></div></div>
  <div class="rhead"><div class="rcard">
    <h1>${esc(r.name)}</h1>${r.local && r.local !== r.name ? `<div class="local">${esc(r.local)}${r.region ? ' · ' + esc(r.region) : ''}</div>` : r.region ? `<div class="local">${esc(r.region)}</div>` : ''}
    <div class="dtags">${dietTags(r)}</div>
    <p class="intro">${esc(r.intro)}</p>
    <div class="facts"><div class="fact"><b>${mins(r.prep || 0)}</b><span>Prep</span></div><div class="fact"><b>${r.cook ? mins(r.cook) : 'No cook'}</b><span>Cook</span></div>
      ${r.wait ? `<div class="fact"><b style="white-space:normal;font-size:16px">${esc(r.wait)}</b><span>Plan ahead</span></div>` : ''}<div class="fact"><b>${esc(k === 1 ? r.servesText : servings)}</b><span>Serves</span></div></div>
    <button class="cookbtn" data-cook>Start cook mode</button>
  </div></div>
  <div class="cols">
    <section class="panel"><h2>Sangkap <span class="scale"><button data-sc="-1" aria-label="Fewer servings">−</button><output>${k === 1 ? '1×' : (Math.round(k * 100) / 100) + '×'}</output><button data-sc="1" aria-label="More servings">+</button></span></h2>
      <ul class="ing">${ing}</ul><button class="addg" data-grocery>Add to grocery list</button>${checks.size || done.size ? '<button class="btn alt reset" data-reset>Untick everything</button>' : ''}</section>
    <section class="panel"><h2>Paraan ng pagluluto</h2><p class="hint">Tap a step to mark it done.</p><ol class="steps">${steps}</ol>
      <div class="notes"><h3>My notes</h3><textarea id="note" rows="3" placeholder="Less sugar? More sili? Write it here. Stays on this phone." aria-label="My notes for ${esc(r.name)}">${esc(store.get('notes', {})[id] || '')}</textarea></div>
      <div class="notes"><h3>Video link</h3><input id="vid" type="url" inputmode="url" placeholder="Paste a YouTube, TikTok or Facebook link" value="${esc(store.get('videos', {})[id] || '')}" aria-label="Video link for ${esc(r.name)}">${store.get('videos', {})[id] ? `<a class="btn alt" href="${esc(store.get('videos', {})[id])}" target="_blank" rel="noopener">▶ Watch video</a>` : ''}</div>
      ${r.tip ? `<div class="tip"><b>Kitchen tip</b><br>${esc(r.tip)}</div>` : ''}
      ${r.pairs.length ? `<h3 style="margin-top:18px">Goes well with</h3><div class="pairs">${r.pairs.map(p => `<a class="chip" href="#r-${p}">${esc(byId[p].name)}</a>`).join('')}</div>` : ''}
      <p class="credit">${r.mine ? 'Added by you.' : r.src.length ? 'Recipe researched from: ' + r.src.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0])}</a>`).join(', ') + '. Method rewritten in our own words.' : 'Ingredients adapted from <i>The Filipino Cookbook</i> by Miki Garcia (Tuttle Publishing). Method, intro and tips written in our own words.'}</p>
      ${photoCredit(r)}
      ${TIPS ? `<a class="tipcta" href="#support">${cupSvg()}<span><b>Masarap ba?</b>If this hit the spot, buy the dev a coffee.</span></a>` : ''}
    </section></div>`;
  window.scrollTo(0, 0);
}
function calSvg() { return '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16M12 13v4M10 15h4"/></svg>'; }
function dietTags(r) {
  const d = dietOf(r), out = [];
  if (d.has('vegan')) out.push('<span class="dt v">🌱 Vegan</span>'); else if (d.has('vegetarian')) out.push('<span class="dt v">🥬 Vegetarian</span>'); else if (d.has('pescatarian') && d.has('seafood')) out.push('<span class="dt">🐟 Pescatarian</span>');
  if (d.has('meat')) out.push('<span class="dt m">🍖 Has meat</span>'); if (d.has('seafood')) out.push('<span class="dt">🦐 Has seafood</span>');
  return out.join('') + (d.has('vegan') || d.has('vegetarian') ? '<small>Worked out from the ingredient list. Check labels of store-bought sauces, wrappers and stock.</small>' : '');
}
function cupSvg() { return `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="23" fill="#f4b41a"/><path d="M12 18h20v9a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8z" fill="#fff"/><path d="M32 21h3a3.5 3.5 0 0 1 0 7h-3" stroke="#fff" stroke-width="3" fill="none"/><path d="M18 9c0 3 3 3 3 6M24 9c0 3 3 3 3 6" stroke="#7a3b1e" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>`; }


/* ---------- my own recipes ---------- */
const mineRecipes = () => store.get('mine', []).filter(x => x && okId(x.id) && Array.isArray(x.ing) && Array.isArray(x.steps));
const clean = t => String(t || '').replace(/\r/g, '');
const lines = t => clean(t).split(/\n+/).map(x => x.replace(/^\s*(?:[-•*–]|\d+[.)])\s+/, '').trim()).filter(Boolean);
/* turn pasted text (title, Ingredients, Steps/Method) into recipe fields */
function parseRecipeText(text) {
  const all = clean(text).split('\n').map(x => x.trim()).filter(Boolean), out = { name: '', ing: [], steps: [], serves: 0, prep: 0, cook: 0 };
  const hIng = /^(ingredients?|sangkap|ingredients? list|what you need)\s*:?$/i, hStep = /^(steps?|method|directions?|instructions?|procedure|paraan(?: ng pagluluto)?|preparation)\s*:?$/i;
  let mode = '', loose = [];
  all.forEach((l, i) => {
    let m;
    if (hIng.test(l)) { mode = 'ing'; return; } if (hStep.test(l)) { mode = 'step'; return; }
    if ((m = l.match(/serv(?:es|ings?)\s*:?\s*(\d+)/i))) out.serves = out.serves || +m[1];
    if ((m = l.match(/prep\w*\s*(?:time)?\s*:?\s*(\d+)\s*min/i))) out.prep = +m[1];
    if ((m = l.match(/cook\w*\s*(?:time)?\s*:?\s*(\d+)\s*min/i))) out.cook = +m[1];
    if (/^(serv|prep\w*\s*time|cook\w*\s*time)/i.test(l)) return;
    if (!out.name && i === 0 && !mode) { out.name = l.replace(/^#+\s*/, '').slice(0, 80); return; }
    const t = l.replace(/^\s*(?:[-•*–]|\d+[.)])\s+/, '');
    if (mode === 'ing') out.ing.push(t); else if (mode === 'step') out.steps.push(t); else loose.push(t);
  });
  if (!out.ing.length && !out.steps.length) { loose.forEach(t => (/^[\d½¼¾⅓]|\b(cups?|tbsp|tsp|kg|g|ml|cloves?|pcs?|pieces?)\b/i.test(t) && t.length < 70 ? out.ing : out.steps).push(t)); }
  return out;
}
function recipeFromJson(o) {
  const arr = Array.isArray(o) ? o : (o && Array.isArray(o.recipes) ? o.recipes : [o]), x = arr[0] || {};
  const list = v => Array.isArray(v) ? v.map(a => typeof a === 'string' ? a : a && (a.text || a.name || '')).filter(Boolean) : lines(v);
  return { name: String(x.name || x.title || '').slice(0, 80), ing: list(x.ingredients || x.ing), steps: list(x.instructions || x.steps || x.directions || x.method), serves: +(x.serves || x.servings || x.yield) || 0, prep: +x.prep || 0, cook: +x.cook || 0 };
}
function addRecipe(editId) {
  const r = editId && store.get('mine', []).find(x => x.id === editId) || null;
  view.innerHTML = `<div class="page"><h1>${r ? 'Edit my recipe' : 'Add my recipe'}</h1><p class="sub">Type it in, or paste the recipe text or pick a text file and tap Fill. Recipes you add stay on this phone.</p>
  <details class="paste" ${r ? '' : 'open'}><summary>📋 Paste text or import a file</summary><textarea id="rpaste" rows="6" placeholder="Title&#10;Ingredients&#10;1 kg pork&#10;...&#10;Method&#10;Boil the pork..." aria-label="Recipe text"></textarea>
   <div class="row"><button class="btn alt" type="button" data-rfill>Fill the form from this text</button><label class="btn alt" for="rfile">Choose a file</label><input id="rfile" type="file" accept=".txt,.md,.html,.htm,.json,text/plain,text/html,application/json" hidden></div><small class="sub">TXT, MD, HTML and JSON files work. Reading PDFs and photos needs text recognition, which isn't built in.</small></details>
  <form class="linkform" data-recipeform="${r ? r.id : ''}"><input name="name" type="text" placeholder="Recipe name" required maxlength="80" value="${esc(r ? r.name : '')}" aria-label="Recipe name">
   <div class="row" style="margin:0"><label class="mini">Serves<input name="serves" type="number" min="1" inputmode="numeric" value="${r ? r.serves : 4}"></label><label class="mini">Prep (min)<input name="prep" type="number" min="0" inputmode="numeric" value="${r ? r.prep : 10}"></label><label class="mini">Cook (min)<input name="cook" type="number" min="0" inputmode="numeric" value="${r ? r.cook : 20}"></label></div>
   <textarea name="ing" rows="7" placeholder="Ingredients, one per line&#10;1 kg pork belly&#10;3 cloves garlic" aria-label="Ingredients">${esc(r ? r.ing.join('\n') : '')}</textarea>
   <textarea name="steps" rows="7" placeholder="Steps, one per line" aria-label="Steps">${esc(r ? r.steps.join('\n') : '')}</textarea>
   <textarea name="tip" rows="2" placeholder="Tip or note (optional)" aria-label="Tip">${esc(r ? r.tip : '')}</textarea>
   <div class="row"><button class="btn">Save recipe</button>${r ? `<button class="btn danger" type="button" data-rdel="${r.id}">Delete</button>` : ''}<a class="btn alt" href="#${r ? 'r-' + r.id : 'home'}">Cancel</a></div></form></div>`;
}
function fillForm(o) {
  const f = $('[data-recipeform]'); if (!f) return;
  if (o.name) f.elements.name.value = o.name; if (o.serves) f.elements.serves.value = o.serves; if (o.prep) f.elements.prep.value = o.prep; if (o.cook) f.elements.cook.value = o.cook;
  if (o.ing.length) f.elements.ing.value = o.ing.join('\n'); if (o.steps.length) f.elements.steps.value = o.steps.join('\n');
  toast(o.ing.length || o.steps.length ? 'Filled. Check it, then save' : 'Could not find ingredients or steps in that text');
}
function saveMine(f) {
  const els = f.elements, id = f.dataset.recipeform || 'my-' + Date.now().toString(36), list = store.get('mine', []), ing = lines(els.ing.value), steps = lines(els.steps.value);
  if (!ing.length || !steps.length) { toast('Add at least one ingredient and one step'); return; }
  const serves = Math.max(1, +els.serves.value || 4), rec = { id, mine: true, name: els.name.value.trim(), local: '', cat: 'mine', meals: [], serves, servesText: String(serves), prep: Math.max(0, +els.prep.value || 0), cook: Math.max(0, +els.cook.value || 0), intro: 'My own recipe.', ing, steps, tip: els.tip.value.trim(), pairs: [], src: [], art: 'plate', color: '#c8742a', region: '', wait: '' };
  const i = list.findIndex(x => x.id === id); i >= 0 ? list[i] = rec : list.unshift(rec); store.set('mine', list); useMenu(MENU); toast('Recipe saved'); location.hash = '#r-' + id;
}

/* ---------- recipe wheel ---------- */
const WHEEL_SRC = [['all', 'All dishes'], ['favs', '♥ Saved'], ['vegan', 'Vegan'], ['vegetarian', 'Vegetarian'], ['meat', 'Meat dishes'], ['seafood', 'Seafood dishes'], ['quick', 'Under 30 minutes'], ['cheap', 'Under ₱300'], ['mine', 'My recipes']];
function wheelPool(src) {
  const base = R.filter(r => r.cat !== 'basics'), colls = store.get('colls', {});
  if (src === 'favs') return R.filter(r => S.favs.has(r.id)); if (src === 'mine') return R.filter(r => r.mine);
  if (src.startsWith('c:')) return (colls[src.slice(2)] || []).map(i => byId[i]).filter(Boolean);
  if (['vegan', 'vegetarian', 'meat', 'seafood'].includes(src)) return base.filter(r => dietOf(r).has(src));
  if (src === 'quick') return base.filter(r => total(r) <= 30 && !r.wait); if (src === 'cheap') return base.filter(r => estCost(r) <= 300);
  return base;
}
function wheel() {
  const src = S.wsrc || 'all', colls = Object.keys(store.get('colls', {})), n = wheelPool(src).length;
  view.innerHTML = `<div class="page"><h1>Ano ang ulam?</h1><p class="sub">Can't decide? Pick a group and spin the wheel.</p>
  <select id="wsrc" aria-label="What to spin">${WHEEL_SRC.map(([k, l]) => `<option value="${k}" ${src === k ? 'selected' : ''}>${l}</option>`).join('')}${colls.map(c => `<option value="c:${esc(c)}" ${src === 'c:' + c ? 'selected' : ''}>Collection: ${esc(c)}</option>`).join('')}</select>
  <div class="wheelbox"><div class="wptr">▼</div><svg id="wheel" viewBox="-160 -160 320 320" aria-hidden="true"><g id="wg">${wheelSlices([])}</g><circle r="150" fill="none" stroke="#1d5c38" stroke-width="6"/></svg><button class="spin" data-spin ${n ? '' : 'disabled'}>Spin</button></div>
  <p class="sub" style="text-align:center">${n} dish${n === 1 ? '' : 'es'} in this group</p><div id="wres" aria-live="polite"></div></div>`;
}
function wheelSlices(arr) {
  const n = arr.length || 12, step = 360 / n, Rr = 150, pal = ['#1d5c38', '#f4b41a', '#6b3fa0', '#d8442a'], pt = a => [Rr * Math.sin(a * Math.PI / 180), -Rr * Math.cos(a * Math.PI / 180)];
  return [...Array(n)].map((_, i) => { const [x0, y0] = pt(i * step), [x1, y1] = pt((i + 1) * step), c = pal[i % pal.length], nm = arr[i] ? (arr[i].name.length > 15 ? arr[i].name.slice(0, 14) + '…' : arr[i].name) : '';
    return `<path d="M0 0L${x0.toFixed(1)} ${y0.toFixed(1)}A${Rr} ${Rr} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}Z" fill="${c}" stroke="#fff" stroke-width="1.5"/><text transform="rotate(${(i + .5) * step - 90}) translate(34 0)" font-size="10.5" font-weight="800" fill="${c === '#f4b41a' ? '#2a1e00' : '#fff'}" dominant-baseline="middle">${esc(nm)}</text>`; }).join('');
}
let spinning = false;
function spin() {
  if (spinning) return; const pool = wheelPool(S.wsrc || 'all'); if (!pool.length) { toast('Nothing in this group yet'); return; }
  const shuf = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]), win = pool[Math.floor(Math.random() * pool.length)];
  const arr = shuf([win, ...shuf(pool.filter(r => r !== win)).slice(0, Math.min(11, pool.length - 1))]), idx = arr.indexOf(win), step = 360 / arr.length, g = $('#wg'); if (!g) return;
  g.style.transition = 'none'; g.style.transform = 'rotate(0deg)'; g.innerHTML = wheelSlices(arr); void g.getBoundingClientRect();
  spinning = true; $('#wres').innerHTML = ''; g.style.transition = 'transform 4s cubic-bezier(.12,.7,.2,1)'; g.style.transform = `rotate(${360 * 5 - (idx * step + step / 2)}deg)`;
  setTimeout(() => { spinning = false; const out = $('#wres'); if (!out) return;
    out.innerHTML = `<div class="tcard wres"><small class="sub">Tonight's ulam</small><h2>${esc(win.name)}</h2><p>${mins(total(win))} · ~₱${estCost(win)}</p><div class="row" style="justify-content:center"><a class="btn" href="#r-${win.id}">Open recipe</a><button class="btn alt" data-plan="${win.id}">Plan it</button><button class="btn alt" data-spin>Spin again</button></div></div>`; }, 4200);
}

/* ---------- fridge matcher ---------- */
const PANTRY = [
  ['chicken', 'Manok', 'chicken'], ['pork', 'Baboy', 'pork|liempo|belly|ham|bacon|chorizo|longganisa'], ['beef', 'Baka', 'beef|brisket|sirloin|oxtail|tripe|shank'],
  ['fish', 'Isda', 'fish|bangus|milkfish|tilapia|galunggong|tuna|squid|mackerel'], ['shrimp', 'Hipon', 'shrimp|prawn|crab|mussel|clam'], ['egg', 'Itlog', 'egg'],
  ['rice', 'Kanin', 'rice'], ['noodles', 'Pansit', 'noodle|pancit|bihon|sotanghon|canton|macaroni|spaghetti|pasta'], ['garlic', 'Bawang', 'garlic'],
  ['onion', 'Sibuyas', 'onion|shallot|scallion'], ['tomato', 'Kamatis', 'tomato'], ['soy', 'Toyo', 'soy sauce'], ['vinegar', 'Suka', 'vinegar'],
  ['gata', 'Gata', 'coconut milk|coconut cream|gata'], ['potato', 'Patatas', 'potato'], ['carrot', 'Karot', 'carrot'], ['cabbage', 'Repolyo', 'cabbage|pechay|bok choy'],
  ['greens', 'Kangkong', 'kangkong|spinach|malunggay|water spinach|sitaw|string bean|green bean'], ['eggplant', 'Talong', 'eggplant|talong|okra|squash|kalabasa|ampalaya|bitter melon'],
  ['tofu', 'Tokwa', 'tofu|tokwa'], ['banana', 'Saging', 'banana|saba'], ['mango', 'Mangga', 'mango'], ['ube', 'Ube / kamote', 'ube|sweet potato|kamote|cassava|gabi|taro'], ['milk', 'Gatas', 'milk|cream|cheese|butter'],
  ['flour', 'Harina', 'flour|cornstarch|bread']];
const STAPLE = /\b(salt|pepper|water|oil|sugar|ice|msg|asin|tubig)\b/i;
const lineName = l => scaleLine(l, 1).rest.replace(/^\s*(g|kg|ml|l|cm|cups?|tbsp|tsp|cans?|packs?|pieces?|cloves?|medium|large|small|whole)\b\s*(of\s+)?/i, '').replace(/\(.*?\)/g, '').split(',')[0].trim();
function fridgeScore(r, terms) {
  const lines = r.ing.filter(l => !l.startsWith('## ')); let have = 0, hits = 0; const miss = [];
  for (const l of lines) { const n = norm(l), hit = terms.some(t => t.test(n)); if (hit) hits++; if (hit || STAPLE.test(l)) have++; else miss.push(lineName(l)); }
  return { have, hits, total: lines.length, miss };
}
function fridgeTerms() {
  const sel = new Set(store.get('fridge', [])), extra = store.get('fridgeX', '');
  const t = PANTRY.filter(p => sel.has(p[0])).map(p => new RegExp('\\b(' + p[2] + ')', 'i'));
  pantry().forEach(x => { const w = norm(x.n).replace(/^[\d./\s]+(kg|g|ml|l|pcs?|pack|packs|can|cans|bottle|bottles|pieces?)?\s*/i, '').trim(); if (w.length >= 3) t.push(new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')); });
  norm(extra).split(/[,;\n]+/).map(x => x.trim()).filter(x => x.length >= 3).forEach(x => t.push(new RegExp('\\b' + x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')));
  return t;
}
function fridgeResults() {
  const terms = fridgeTerms(), out = $('#fres'); if (!out) return;
  if (!terms.length) { out.innerHTML = '<div class="empty">Tap what you have at home and the best dishes show up here.</div>'; return; }
  const list = R.map(r => ({ r, s: fridgeScore(r, terms) })).filter(x => x.s.hits > 0)
    .sort((a, b) => a.s.miss.length - b.s.miss.length || (a.r.cat === 'basics') - (b.r.cat === 'basics') || (b.s.have / b.s.total) - (a.s.have / a.s.total) || a.r.name.localeCompare(b.r.name)).slice(0, 30);
  out.innerHTML = list.length ? `<div class="grid">${list.map(({ r, s }) => card(r, s.miss.length ? `You have ${s.total - s.miss.length} of ${s.total}. Need: ${esc(s.miss.slice(0, 3).join(', '))}${s.miss.length > 3 ? ' +' + (s.miss.length - 3) + ' more' : ''}` : 'You have everything!')).join('')}</div>` : '<div class="empty">Nothing matches yet. Try adding another ingredient.</div>';
}
function fridge() {
  const sel = new Set(store.get('fridge', []));
  view.innerHTML = `<div class="page" style="max-width:1240px"><h1>What's in my fridge?</h1><p>Tap what you have. We rank dishes by how few extra things you need to buy. Salt, pepper, oil, sugar and water are assumed.</p>
  <div class="chips">${PANTRY.map(p => `<button class="chip ${sel.has(p[0]) ? 'on' : ''}" data-pantry="${p[0]}" aria-pressed="${sel.has(p[0])}">${esc(p[1])}</button>`).join('')}</div>
  <label class="fx">Anything else? <input id="fx" type="text" placeholder="e.g. hotdog, sayote, tuyo" value="${esc(store.get('fridgeX', ''))}"></label>
  <h2 style="margin:16px 0 8px">Best matches</h2><div id="fres"></div></div>`;
  fridgeResults();
}

/* ---------- target budget ----------
   Rough peso estimate from the ingredient list: meats and fish are priced per kilo from the
   amount in the recipe, everything else is a typical Philippine wet-market price per recipe line.
   Real prices change by place and week, so this is only a guide. */
const KILO = [[/shrimp|prawn|hipon/i, 450], [/crab|alimango|alimasag/i, 500], [/squid|pusit|mussel|tahong|clam/i, 300], [/bangus|milkfish|tilapia|galunggong|fish|isda|tuna/i, 240],
  [/beef|baka|brisket|oxtail|tripe|shank|sirloin/i, 480], [/pork|baboy|liempo|belly|ham\b|bacon|chorizo|longganisa|hotdog/i, 340], [/chicken|manok/i, 200], [/liver|atay/i, 180]];
const FLAT = [[/rice|bigas/i, 25], [/noodle|pancit|bihon|sotanghon|canton|macaroni|spaghetti|pasta/i, 40], [/coconut (milk|cream)|gata|condensed|evaporated|cheese|butter|cream/i, 45], [/egg|itlog/i, 12],
  [/tofu|tokwa/i, 25], [/flour|cornstarch|bread|wrapper/i, 20], [/mayonnaise|ketchup|oyster sauce|bagoong|fish sauce|patis|soy sauce|vinegar|banana ketchup/i, 8], [/mango|banana|saba|ube|kamote|cassava|gabi|jackfruit|langka|pineapple/i, 30],
  [/garlic|onion|ginger|tomato|chil|sili|lemon|calamansi|lime/i, 12]];
function kilos(l) {
  const m = l.match(new RegExp(NUM + '\\s*(kg|kilos?|g|grams?|lbs?|pounds?)\\b', 'i')); if (!m) return 0.4;
  const n = val(m[1]), u = m[2].toLowerCase(); return u.startsWith('k') ? n : u.startsWith('g') ? n / 1000 : n * 0.454;
}
function estCost(r) {
  let sum = 0;
  for (const l of r.ing) {
    if (l.startsWith('## ') || STAPLE.test(l) && !/oil\s*for/i.test(l)) continue;
    const k = KILO.find(x => x[0].test(l)), f = FLAT.find(x => x[0].test(l));
    sum += k ? k[1] * kilos(l) : f ? f[1] : 15;
  }
  return Math.max(10, Math.round(sum / 5) * 5);
}
function budget() {
  const b = store.get('budget', 300), per = store.get('budgetPer', false);
  view.innerHTML = `<div class="page" style="max-width:1240px"><h1>Target budget</h1><p>Set how many pesos you want to spend on the ulam and see dishes that should fit. These are rough estimates from typical palengke prices. Your market will differ.</p>
  <div class="budget"><label>Budget <span class="peso">₱</span><input id="bud" type="number" inputmode="numeric" min="0" step="10" value="${b}"></label>
   <div class="chips">${[100, 200, 300, 500, 800].map(x => `<button class="chip ${x === b ? 'on' : ''}" data-bud="${x}">₱${x}</button>`).join('')}</div>
   <div class="chips"><button class="chip ${per ? '' : 'on'}" data-budper="0">Whole dish</button><button class="chip ${per ? 'on' : ''}" data-budper="1">Per serving</button></div></div>
  <h2 id="bcount" style="margin:16px 0 8px"></h2><div id="bres"></div></div>`;
  budgetResults();
}
function budgetResults() {
  const b = +store.get('budget', 300), per = store.get('budgetPer', false), out = $('#bres'); if (!out) return;
  const list = R.filter(r => r.cat !== 'basics').map(r => ({ r, c: per ? estCost(r) / Math.max(1, r.serves) : estCost(r) })).filter(x => x.c <= b).sort((x, y) => y.c - x.c || x.r.name.localeCompare(y.r.name));
  $('#bcount').textContent = `${list.length} dish${list.length === 1 ? '' : 'es'} within ₱${b}${per ? ' per serving' : ''}`;
  out.innerHTML = list.length ? `<div class="grid">${list.map(({ r, c }) => card(r, `About ₱${Math.round(c / 5) * 5 || 5}${per ? ' per serving' : ''}${per ? '' : ' · ' + esc(r.servesText)}`)).join('')}</div>` : '<div class="empty">Nothing fits that budget. Try a higher amount.</div>';
}
function shuffle() {
  const list = filtered().filter(r => r.cat !== 'basics'); const pool = list.length ? list : R.filter(r => r.cat !== 'basics');
  location.hash = '#r-' + pool[Math.floor(Math.random() * pool.length)].id;
}


/* ---------- shared helpers for planner, pantry and grocery ---------- */
const SECTIONS = [
  ['sauce', '🧂', 'Sawsawan & Pampalasa', /soy sauce|vinegar|suka|patis|fish sauce|bagoong|\boil\b|salt|asin|(?<!bell )pepper|peppercorn|sugar|asukal|ketchup|mayonnaise|sauce|paste|msg|bay leaf|laurel|annatto|atsuete|sesame|seasoning|broth|stock|cube|vanilla|food coloring/i],
  ['meat', '🥩', 'Karne & Isda', /pork|baboy|liempo|belly|chicken|manok|beef|baka|brisket|oxtail|tripe|shank|sirloin|fish|isda|bangus|milkfish|tilapia|galunggong|tuna|shrimp|prawn|hipon|squid|pusit|crab|alimango|alimasag|mussel|tahong|clam|liver|atay|longganisa|chorizo|ham\b|bacon|hotdog|tuyo|daing|bone|ribs|ground|meat/i],
  ['dairy', '🥚', 'Itlog & Gatas', /\begg|itlog|milk|gatas|cheese|keso|butter|cream|yogurt|margarine/i],
  ['grain', '🍚', 'Bigas, Pansit & Pantry', /rice|bigas|noodle|pancit|bihon|sotanghon|canton|miki|macaroni|spaghetti|pasta|flour|harina|bread|pandesal|wrapper|cornstarch|sago|tapioca|lentil|beans|\bcans?\b|canned|peanut|nuts|oats|cocoa|chocolate|breadcrumbs|gelatin|gulaman|biscuit|cracker/i],
  ['produce', '🥬', 'Gulay & Prutas', /garlic|onion|shallot|scallion|ginger|tomato|potato|carrot|cabbage|pechay|bok choy|kangkong|spinach|talong|eggplant|sitaw|string bean|green bean|ampalaya|bitter melon|squash|kalabasa|banana|saging|saba|mango|pineapple|calamansi|lemon|lime|chil|sili|leaf|leaves|bell pepper|papaya|malunggay|okra|corn|togue|sprouts|gabi|taro|ube|kamote|cassava|lettuce|cucumber|pipino|radish|labanos|jackfruit|langka|coconut|herb|parsley|cilantro|celery|mushroom|bamboo|banana blossom|puso|apple|orange|grapes|melon|avocado|jicama|singkamas|sayote|chayote/i]];
const OTHER = ['other', '🛒', 'Iba pa'];
const sectionOf = t => SECTIONS.find(x => x[3].test(t)) || OTHER;
const SLOTS = [['breakfast', 'Almusal'], ['lunch', 'Tanghalian'], ['merienda', 'Merienda'], ['dinner', 'Hapunan']];
const slotName = k => (SLOTS.find(x => x[0] === k) || [0, k])[1];
const dkey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const dayLabel = (d, short) => d.toLocaleDateString(undefined, short ? { weekday: 'short', month: 'short', day: 'numeric' } : { weekday: 'long', month: 'short', day: 'numeric' });
const mondayOf = (off = 0) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + off * 7); return d; };
const getPlan = () => store.get('plan', {});
function addIngredients(r, k) {
  const g = store.get('grocery', []);
  r.ing.filter(l => !l.startsWith('## ')).forEach(l => {
    const { q, rest } = scaleLine(l, k), t = (q ? q + ' ' : '') + rest.trim(), same = g.find(x => !x.done && x.t === t);
    if (!same) g.push({ t, from: r.name, done: false }); else if (!same.from.split(', ').includes(r.name)) same.from += ', ' + r.name;
  });
  store.set('grocery', g);
}
/* "1 kg potatoes", "6 tomatoes", "gatas" typed into a list */
function addTyped(text, from) { const t = text.trim(); if (!t) return false; const g = store.get('grocery', []); if (!g.some(x => !x.done && x.t.toLowerCase() === t.toLowerCase())) g.push({ t, from, done: false }); store.set('grocery', g); return true; }

/* ---------- Today ---------- */
function greeting() { const h = new Date().getHours(); return h < 12 ? 'Magandang umaga' : h < 18 ? 'Magandang hapon' : 'Magandang gabi'; }
function today() {
  const key = dkey(new Date()), meals = (getPlan()[key] || []).slice().sort((a, b) => SLOTS.findIndex(x => x[0] === a.slot) - SLOTS.findIndex(x => x[0] === b.slot)).filter(m => byId[m.id]);
  const g = store.get('grocery', []).filter(x => !x.done), soon = pantryItems().filter(x => x.days != null && x.days <= 3).sort((a, b) => a.days - b.days);
  const pick = dishOfDay();
  view.innerHTML = `<div class="page today"><h1>${greeting()}!</h1><p class="sub">${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
  <section class="tcard"><div class="thead"><h2>${calSvg()} Today's meals</h2><a href="#planner">Planner</a></div>
   ${meals.length ? meals.map((m, i) => `<div class="meal ${i === 0 ? 'next' : ''}"><a href="#r-${m.id}"><small>${esc(slotName(m.slot))}${i === 0 ? ' · next up' : ''}</small><b>${esc(byId[m.id].name)}</b></a><button class="btn" data-cookrec="${m.id}">Cook</button></div>`).join('') :
   `<div class="meal"><a href="#r-${pick.id}"><small>Walang plano · idea for today</small><b>${esc(pick.name)}</b></a><button class="btn alt" data-plan="${pick.id}">Plan it</button></div>`}</section>
  <section class="tcard"><a class="thead" href="#grocery"><h2>🛍️ Grocery list</h2><span>${g.length} to buy ›</span></a>
   <form class="qadd" data-qadd="grocery"><input name="t" type="text" placeholder="Add to list, e.g. 1 kg bigas" aria-label="Add to grocery list" autocomplete="off"><button class="plus" aria-label="Add">+</button></form></section>
  ${soon.length ? `<section class="tcard"><a class="thead" href="#pantry"><h2>⚠️ Use soon</h2><span>${pantryItems().length} in pantry ›</span></a>${soon.slice(0, 4).map(x => `<p class="soon"><b>${esc(x.n)}</b> · ${x.days < 0 ? 'expired' : x.days === 0 ? 'expires today' : x.days === 1 ? 'expires tomorrow' : 'expires in ' + x.days + ' days'}</p>`).join('')}<a class="btn alt" href="#fridge">What can I cook with it?</a></section>` : ''}
  <section class="tcard quick"><a href="#fridge">🧊 What's in my fridge?</a><a href="#budget">💰 Target budget</a><a href="#wheel">🎡 Spin the wheel</a><a href="#pdf">📄 PDF cookbook</a><a href="#addrecipe">＋ Add my recipe</a><a href="#favorites">♥ Saved</a><a href="#links">🔗 My links</a><a href="#about">ℹ️ About</a>${TIPS ? '<a href="#support">☕ Tip the dev</a>' : ''}</section></div>`;
}

/* ---------- Planner ---------- */
function planner() {
  const start = mondayOf(S.week || 0), plan = getPlan(), days = [...Array(7)].map((_, i) => addDays(start, i)), tk = dkey(new Date());
  const cost = d => (plan[dkey(d)] || []).reduce((a, m) => a + (byId[m.id] ? Math.round(estCost(byId[m.id]) / Math.max(1, byId[m.id].serves) * 4 / 5) * 5 : 0), 0);
  view.innerHTML = `<div class="page"><h1>Meal planner</h1>
  <div class="row"><button class="btn alt" data-fillweek>✨ Fill my week</button><button class="btn" data-weekshop>🛒 Shopping list</button></div>
  <div class="chips"><button class="chip ${S.pmode === 'month' ? '' : 'on'}" data-pmode="week">Week</button><button class="chip ${S.pmode === 'month' ? 'on' : ''}" data-pmode="month">Month</button></div>
  ${S.pmode === 'month' ? monthView(plan) : `<div class="weeknav"><button class="pill2" data-week="-1" aria-label="Previous week">‹</button><b>${dayLabel(days[0], 1)} – ${dayLabel(days[6], 1)}</b><button class="pill2" data-week="1" aria-label="Next week">›</button></div>
  <p class="sub">Estimated ₱ per day is for 4 people and is only a guide.</p>
  ${days.map(d => { const k = dkey(d), ms = (plan[k] || []).filter(m => byId[m.id]).sort((a, b) => SLOTS.findIndex(x => x[0] === a.slot) - SLOTS.findIndex(x => x[0] === b.slot));
    return `<section class="day ${k === tk ? 'today' : ''}"><div class="dh"><b>${dayLabel(d)}</b>${k === tk ? '<span class="tag">Today</span>' : ''}${ms.length ? `<small>~₱${cost(d)}</small>` : ''}<button class="plus" data-pickday="${k}" aria-label="Add a meal on ${dayLabel(d)}">+</button></div>
    ${ms.map(m => `<div class="pm"><a href="#r-${m.id}"><span>${esc(slotName(m.slot))}:</span> ${esc(byId[m.id].name)}</a><button data-unplan="${k}|${m.slot}|${m.id}" aria-label="Remove">×</button></div>`).join('')}</section>`; }).join('')}`}</div>`;
}
function monthView(plan) {
  const first = new Date(); first.setHours(12, 0, 0, 0); first.setDate(1); first.setMonth(first.getMonth() + (S.month || 0));
  const lead = (first.getDay() + 6) % 7, days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), tk = dkey(new Date());
  const cells = [...Array(lead)].map(() => '<span></span>').concat([...Array(days)].map((_, i) => { const d = addDays(first, i), k = dkey(d), n = (plan[k] || []).filter(m => byId[m.id]).length;
    return `<button class="mday ${k === tk ? 'today' : ''} ${n ? 'has' : ''}" data-gotoday="${k}" aria-label="${dayLabel(d)}${n ? ', ' + n + ' meals' : ''}">${i + 1}${n ? `<i>${n}</i>` : ''}</button>`; }));
  return `<div class="weeknav"><button class="pill2" data-month="-1" aria-label="Previous month">‹</button><b>${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b><button class="pill2" data-month="1" aria-label="Next month">›</button></div>
  <div class="mgrid">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => `<small>${x}</small>`).join('')}${cells.join('')}</div><p class="sub">Tap a day to plan it.</p>`;
}
let SHEET = null;
function sheet() {
  let el = $('.sheet'); if (!SHEET) { el?.remove(); return; }
  if (!el) { el = document.createElement('div'); el.className = 'sheet'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Add to meal planner'); document.body.append(el); }
  if (SHEET.coll) { const colls = store.get('colls', {}), rr = byId[SHEET.coll]; const names = Object.keys(colls);
    el.innerHTML = `<div class="sbody"><div class="sh"><h2>Collect ${esc(rr.name)}</h2><button class="pill2" data-sclose aria-label="Close">×</button></div>
     ${names.length ? names.map(n => `<button class="srow" data-ctoggle="${esc(n)}"><b>${esc(n)}</b><small>${colls[n].includes(rr.id) ? '✓ In this collection' : 'Tap to add'}</small></button>`).join('') : '<p class="sub">No collections yet. Make one on the Saved screen first.</p><a class="btn" href="#favorites" data-sclose>Go to Saved</a>'}</div>`; return; }
  const { id, day, slot } = SHEET, base = mondayOf(0), r = id && byId[id];
  const days = [...Array(14)].map((_, i) => addDays(new Date(new Date().setHours(12, 0, 0, 0)), i));
  el.innerHTML = `<div class="sbody"><div class="sh"><h2>${r ? 'Plan ' + esc(r.name) : 'Add a meal'}</h2><button class="pill2" data-sclose aria-label="Close">×</button></div>
   ${r ? '' : `<p class="sub">${dayLabel(new Date(day + 'T12:00'))}</p>`}
   ${r ? `<div class="chips dayspick">${days.map(d => `<button class="chip ${dkey(d) === day ? 'on' : ''}" data-sday="${dkey(d)}">${dayLabel(d, 1)}</button>`).join('')}</div>` : ''}
   <div class="chips">${SLOTS.map(([k, l]) => `<button class="chip ${k === slot ? 'on' : ''}" data-sslot="${k}">${l}</button>`).join('')}</div>
   ${r ? '<div class="row"><button class="btn" data-sgo>Add to planner</button></div>' : `<input id="sq" type="search" placeholder="Search a dish…" aria-label="Search a dish" autocomplete="off"><div id="sres"></div>`}</div>`;
  if (!r) sheetResults();
}
function sheetResults() {
  const out = $('#sres'); if (!out) return; const q = norm(($('#sq') || {}).value || '').trim();
  const list = R.filter(r => r.cat !== 'basics' && (!q || norm(r.name + ' ' + r.local).includes(q))).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 20);
  out.innerHTML = list.map(r => `<button class="srow" data-spick="${r.id}"><b>${esc(r.name)}</b><small>${mins(total(r))} · ~₱${estCost(r)}</small></button>`).join('') || '<p class="sub">No dish found.</p>';
}
function planAdd(day, slot, id) { const p = getPlan(); (p[day] = p[day] || []); if (!p[day].some(m => m.slot === slot && m.id === id)) p[day].push({ slot, id }); store.set('plan', p); }
function defaultSlot(r) { const m = r.meals || []; return m.includes('breakfast') ? 'breakfast' : m.includes('merienda') ? 'merienda' : m.includes('lunch') && !m.includes('dinner') ? 'lunch' : 'dinner'; }
function fillWeek() {
  const start = mondayOf(S.week || 0), p = getPlan(), todayK = dkey(new Date());
  const mains = R.filter(r => ['meat', 'poultry', 'seafood', 'soups', 'vegetables', 'rice-noodles'].includes(r.cat)), used = new Set(Object.values(p).flat().map(m => m.id)); let n = 0;
  for (let i = 0; i < 7; i++) { const k = dkey(addDays(start, i)); if (k < todayK || (p[k] || []).some(m => m.slot === 'dinner')) continue;
    const pool = mains.filter(r => !used.has(r.id) && (!r.meals.length || r.meals.includes('dinner') || r.meals.includes('lunch'))); if (!pool.length) break;
    const r = pool[Math.floor(Math.random() * pool.length)]; used.add(r.id); planAdd(k, 'dinner', r.id); n++; }
  toast(n ? `Planned ${n} dinner${n > 1 ? 's' : ''}` : 'Your week already has dinners'); planner();
}
function weekShop() {
  const start = mondayOf(S.week || 0), p = getPlan(); const ids = [];
  for (let i = 0; i < 7; i++) (p[dkey(addDays(start, i))] || []).forEach(m => byId[m.id] && ids.push(m.id));
  if (!ids.length) { toast('Plan a meal first'); return; }
  ids.forEach(id => addIngredients(byId[id], 1)); toast(`Added ${new Set(ids).size} dish${new Set(ids).size > 1 ? 'es' : ''} to your grocery list`); location.hash = '#grocery';
}

/* ---------- Pantry ---------- */
const pantry = () => store.get('pantry', []);
function pantryItems() { const t0 = new Date().setHours(0, 0, 0, 0); return pantry().map(x => ({ ...x, days: x.exp ? Math.round((new Date(x.exp + 'T00:00') - t0) / 864e5) : null })); }
function pantryView() {
  const items = pantryItems();
  const groups = [...SECTIONS, OTHER].map(sec => [sec, items.map((x, i) => ({ ...x, i })).filter(x => sectionOf(x.n)[0] === sec[0])]).filter(([, l]) => l.length);
  view.innerHTML = `<div class="page"><h1>Pantry</h1><p class="sub">What you already have at home. TimplaPH uses it in "What can I cook?" and warns you before things expire.</p>
  <form class="qadd" data-qadd="pantry"><input name="t" type="text" placeholder="e.g. 2 kg bigas" aria-label="Add pantry item" autocomplete="off"><input name="e" type="date" aria-label="Expiry date (optional)"><button class="plus" aria-label="Add">+</button></form>
  <div class="row"><a class="btn" href="#fridge">🧊 What can I cook?</a></div>
  ${groups.length ? groups.map(([sec, l]) => `<section class="gsec"><div class="gh"><span>${sec[1]}</span><b>${sec[2]}</b><i>${l.length}</i></div><ul class="glist">${l.map(x => `<li><label><span>${esc(x.n)}</span>${x.days != null ? `<small class="${x.days <= 1 ? 'warn' : ''}">${x.days < 0 ? 'Expired' : x.days === 0 ? 'Expires today' : x.days === 1 ? 'Expires tomorrow' : 'Expires ' + new Date(x.exp + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small>` : ''}</label><button data-pdel="${x.i}" aria-label="Remove">×</button></li>`).join('')}</ul></section>`).join('') :
   '<div class="empty"><h2>Walang laman</h2>Add what is in your kitchen, then check what you can cook.</div>'}</div>`;
}


/* ---------- PDF cookbook ----------
   Builds the PDF inside the app (no server): A4 pages, built-in Helvetica fonts, dish photos as JPEG,
   photo credits and recipe sources kept. On the phone it is saved to the app's cache and handed to the
   share sheet (Save to Drive, Print, WhatsApp...). In a browser it downloads. */
const HW_R = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const HW_B = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
const WINANSI = { 0x2013: 0x96, 0x2014: 0x97, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2026: 0x85, 0x2009: 0x20, 0x202F: 0x20, 0x2212: 0x2D };
const WA_W = { 0x96: 556, 0x97: 1000, 0x91: 222, 0x92: 222, 0x93: 333, 0x94: 333, 0x95: 350, 0x85: 1000 };
/* text -> WinAnsi bytes (peso sign and anything the built-in fonts lack becomes plain text or is dropped) */
function waBytes(str) {
  const out = []; for (const ch of String(str).replace(/₱/g, 'PHP ').replace(/→/g, '->').replace(/\s+/g, ' ')) {
    let c = ch.codePointAt(0); if (WINANSI[c]) c = WINANSI[c]; if (c >= 32 && c < 127 || c >= 0xA0 && c <= 0xFF || c === 0x96 || c === 0x97 || c === 0x91 || c === 0x92 || c === 0x93 || c === 0x94 || c === 0x95 || c === 0x85) out.push(c); }
  return out;
}
const pdfW = (b, size, bold) => b.reduce((a, c) => a + ((c >= 32 && c < 127 ? (bold ? HW_B : HW_R)[c - 32] : WA_W[c] || 556)), 0) * size / 1000;
const bytesStr = b => b.map(c => String.fromCharCode(c)).join('');
function pdfWrap(text, size, maxW, bold) {
  const words = waBytes(text), lines = []; let cur = [], curW = 0; const spaceW = pdfW([32], size, bold);
  const parts = []; let w = []; for (const c of words) { if (c === 32) { if (w.length) parts.push(w); w = []; } else w.push(c); } if (w.length) parts.push(w);
  for (let wd of parts) {
    let ww = pdfW(wd, size, bold);
    while (ww > maxW) { /* very long word (a link): break it */ let k = 1; while (k < wd.length && pdfW(wd.slice(0, k + 1), size, bold) <= maxW - curW - (cur.length ? spaceW : 0)) k++; if (cur.length && curW + spaceW + pdfW(wd.slice(0, k), size, bold) > maxW) { lines.push(cur); cur = []; curW = 0; k = 1; while (k < wd.length && pdfW(wd.slice(0, k + 1), size, bold) <= maxW) k++; } cur = cur.concat(cur.length ? [32] : [], wd.slice(0, k)); curW = pdfW(cur, size, bold); lines.push(cur); cur = []; curW = 0; wd = wd.slice(k); ww = pdfW(wd, size, bold); }
    if (!wd.length) continue;
    if (cur.length && curW + spaceW + ww > maxW) { lines.push(cur); cur = []; curW = 0; }
    cur = cur.concat(cur.length ? [32] : [], wd); curW = pdfW(cur, size, bold);
  }
  if (cur.length) lines.push(cur); return lines;
}
const PDFC = { green: [.114, .361, .22], mango: [.957, .706, .102], ink: [.12, .16, .13], soft: [.38, .42, .39], pale: [.9, .95, .91], cream: [1, .97, .88], white: [1, 1, 1] };
const f2 = n => (Math.round(n * 100) / 100).toString();
function pdfPage(doc) {
  const pg = { ops: [], im: [] }; doc.pages.push(pg);
  pg.text = (x, y, bytes, size, font, col) => pg.ops.push(`${col.map(f2).join(' ')} rg BT /${font} ${size} Tf ${f2(x)} ${f2(y)} Td (${bytesStr(bytes).replace(/[\\()]/g, m => '\\' + m).replace(/[\x80-\xff]/g, m => '\\' + m.charCodeAt(0).toString(8))}) Tj ET`);
  pg.rect = (x, y, w, h, col) => pg.ops.push(`${col.map(f2).join(' ')} rg ${f2(x)} ${f2(y)} ${f2(w)} ${f2(h)} re f`);
  pg.line = (x1, y1, x2, y2, col, wd) => pg.ops.push(`${col.map(f2).join(' ')} RG ${wd || .8} w ${f2(x1)} ${f2(y1)} m ${f2(x2)} ${f2(y2)} l S`);
  pg.image = (idx, x, y, w, h) => { if (!pg.im.includes(idx)) pg.im.push(idx); pg.ops.push(`q ${f2(w)} 0 0 ${f2(h)} ${f2(x)} ${f2(y)} cm /Im${idx} Do Q`); };
  return pg;
}
const PW = 595, PH_ = 842, PM = 48, CW = PW - PM * 2;
function recipeToPdf(doc, r, img) {
  let pg, y;
  const head = () => { pg = pdfPage(doc); pg.rect(0, PH_ - 26, PW, 26, PDFC.green); pg.text(PM, PH_ - 17, waBytes('TimplaPH'), 11, 'F2', PDFC.white); pg.text(PW - PM - pdfW(waBytes(r.name.slice(0, 40)), 9, false), PH_ - 17, waBytes(r.name.slice(0, 40)), 9, 'F1', PDFC.white); y = PH_ - 26 - 34; };
  const ensure = h => { if (y - h < PM + 24) head(); };
  const para = (text, size, font, col, lead, x0, maxW) => { for (const ln of pdfWrap(text, size, maxW || CW, font === 'F2')) { ensure(lead); pg.text(x0 || PM, y, ln, size, font, col); y -= lead; } };
  head(); const start = doc.pages.length - 1;
  para(r.name, 24, 'F2', PDFC.green, 29);
  const sub = [r.local && r.local !== r.name ? r.local : '', r.region].filter(Boolean).join(' · '); if (sub) para(sub, 12, 'F3', PDFC.soft, 16);
  const d = dietOf(r), tags = [d.has('vegan') ? 'Vegan' : d.has('vegetarian') ? 'Vegetarian' : '', d.has('meat') ? 'Has meat' : '', d.has('seafood') ? 'Has seafood' : ''].filter(Boolean);
  y -= 4; para(`Prep ${mins(r.prep || 0)}  |  Cook ${r.cook ? mins(r.cook) : 'none'}${r.wait ? '  |  ' + r.wait : ''}  |  Serves ${r.servesText}  |  About PHP ${estCost(r)}${tags.length ? '  |  ' + tags.join(', ') : ''}`, 10, 'F2', PDFC.green, 14); y -= 6;
  if (img) { const h = CW * img.h / img.w; ensure(h + 8); pg.image(img.idx, PM, y - h, CW, h); y -= h + 12; }
  if (r.intro) { para(r.intro, 11, 'F3', PDFC.ink, 15); y -= 6; }
  const h2 = t => { ensure(40); y -= 6; pg.text(PM, y, waBytes(t), 14, 'F2', PDFC.green); pg.line(PM, y - 4, PW - PM, y - 4, PDFC.mango, 1.5); y -= 20; };
  h2('Ingredients (sangkap)');
  for (const l of r.ing) { if (l.startsWith('## ')) { y -= 3; para(l.slice(3), 10.5, 'F2', PDFC.soft, 14); continue; } const ls = pdfWrap(l, 11, CW - 14, false); ensure(14 * ls.length); pg.text(PM + 2, y, [0x95], 11, 'F1', PDFC.green); ls.forEach(ln => { pg.text(PM + 14, y, ln, 11, 'F1', PDFC.ink); y -= 14; }); }
  h2('Method (paraan ng pagluluto)');
  r.steps.forEach((st, i) => { const ls = pdfWrap(st, 11, CW - 22, false); ensure(15 * Math.min(ls.length, 3)); pg.text(PM, y, waBytes((i + 1) + '.'), 11, 'F2', PDFC.green); ls.forEach(ln => { ensure(15); pg.text(PM + 22, y, ln, 11, 'F1', PDFC.ink); y -= 15; }); y -= 3; });
  if (r.tip) { const ls = pdfWrap('Kitchen tip: ' + r.tip, 10.5, CW - 20, false), h = ls.length * 14 + 14; ensure(h + 6); pg.rect(PM, y - h + 8, CW, h, PDFC.cream); let ty = y - 6; ls.forEach(ln => { pg.text(PM + 10, ty, ln, 10.5, 'F1', PDFC.ink); ty -= 14; }); y -= h + 8; }
  y -= 4;
  const c = PH[r.id], credit = [];
  if (r.mine) credit.push('Added by you.'); else if (r.src.length) credit.push('Recipe researched from: ' + r.src.join(', ') + '. Method rewritten in our own words.'); else credit.push('Ingredients adapted from The Filipino Cookbook by Miki Garcia (Tuttle Publishing). Method, intro and tips written in our own words.');
  if (img && photo(r.id)) credit.push('Photo: yours.'); else if (img && c) credit.push(c.own ? 'Photo: TimplaPH.' : `Photo: ${c.title} by ${c.author}, ${c.license}, via ${c.via || 'Wikimedia Commons'}${c.page ? ' (' + c.page + ')' : ''}. Photos show the dish in general and may differ from this recipe.`);
  if (tags.includes('Vegan') || tags.includes('Vegetarian')) credit.push('Vegan and vegetarian tags are worked out from the ingredient list. Check labels of store-bought sauces, wrappers and stock.');
  credit.forEach(t => para(t, 8, 'F1', PDFC.soft, 10.5));
  return start;
}
async function pdfPhoto(r) {
  const src = photo(r.id) || dishSrc(r.id); if (!src) return null;
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = src; setTimeout(() => rej(new Error('slow')), 8000); });
    const W = 900, H = 360, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), k = Math.max(W / img.width, H / img.height), w = img.width * k, h = img.height * k;
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
    const bin = atob(c.toDataURL('image/jpeg', .72).split(',')[1]), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return { bytes: b, w: W, h: H };
  } catch { return null; }
}
const u8 = s => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b; };
function serializePdf(doc, title) {
  const parts = [], offs = []; let len = 0;
  const push = b => { parts.push(b); len += b.length; }, obj = (n, body) => { offs[n] = len; push(u8(`${n} 0 obj\n`)); (Array.isArray(body) ? body : [body]).forEach(x => push(typeof x === 'string' ? u8(x) : x)); push(u8('\nendobj\n')); };
  const nI = doc.imgs.length, firstPage = 6 + nI, nP = doc.pages.length;
  push(u8('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'));
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Count ${nP} /Kids [${doc.pages.map((_, j) => `${firstPage + j * 2 + 1} 0 R`).join(' ')}] >>`);
  ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique'].forEach((f, i) => obj(3 + i, `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`));
  doc.imgs.forEach((im, i) => obj(6 + i, [`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bytes.length} >>\nstream\n`, im.bytes, '\nendstream']));
  doc.pages.forEach((pg, j) => {
    pg.ops.push(`0.5 g BT /F1 8 Tf ${PW / 2 - 40} 24 Td (TimplaPH - page ${j + 1} of ${nP}) Tj ET`);
    const content = u8(pg.ops.join('\n')), cn = firstPage + j * 2, pn = cn + 1;
    obj(cn, [`<< /Length ${content.length} >>\nstream\n`, content, '\nendstream']);
    obj(pn, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH_}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> /XObject << ${pg.im.map(i => `/Im${i} ${6 + i} 0 R`).join(' ')} >> >> /Contents ${cn} 0 R >>`);
  });
  const infoN = firstPage + nP * 2; obj(infoN, `<< /Title (${bytesStr(waBytes(title)).replace(/[\\()]/g, m => '\\' + m)}) /Producer (TimplaPH) >>`);
  const xr = len, total = infoN + 1; push(u8(`xref\n0 ${total}\n0000000000 65535 f \n`)); for (let n = 1; n < total; n++) push(u8(String(offs[n]).padStart(10, '0') + ' 00000 n \n'));
  push(u8(`trailer\n<< /Size ${total} /Root 1 0 R /Info ${infoN} 0 R >>\nstartxref\n${xr}\n%%EOF\n`));
  const out = new Uint8Array(len); let o = 0; parts.forEach(b => { out.set(b, o); o += b.length; }); return out;
}
async function buildPdf(list, title, withPhotos, progress) {
  const doc = { pages: [], imgs: [] }, multi = list.length > 1, tocPages = multi ? (list.length <= 30 ? 1 : 1 + Math.ceil((list.length - 30) / 48)) : 0;
  const front = [...Array(tocPages)].map(() => pdfPage(doc)), starts = [];
  for (let i = 0; i < list.length; i++) {
    progress && progress(i + 1, list.length); await new Promise(r => setTimeout(r, 0));
    const ph = withPhotos ? await pdfPhoto(list[i]) : null; let img = null; if (ph) { doc.imgs.push(ph); img = { idx: doc.imgs.length - 1, w: ph.w, h: ph.h }; }
    starts.push(recipeToPdf(doc, list[i], img));
  }
  if (multi) {
    let pg = front[0]; pg.rect(0, PH_ - 250, PW, 250, PDFC.green); pg.rect(0, PH_ - 256, PW, 6, PDFC.mango);
    pdfWrap(title, 34, CW, true).forEach((ln, i) => pg.text(PM, PH_ - 110 - i * 40, ln, 34, 'F2', PDFC.white));
    pg.text(PM, PH_ - 215, waBytes(`${list.length} recipes  |  ${new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}`), 13, 'F1', PDFC.white);
    pg.text(PM, PH_ - 232, waBytes('Made with TimplaPH, the Filipino cooking guide'), 10, 'F3', PDFC.white);
    let y = PH_ - 290, pi = 0; pg.text(PM, y, waBytes('Contents'), 16, 'F2', PDFC.green); y -= 24;
    list.forEach((r, i) => { if (y < PM + 30) { pi++; pg = front[pi]; y = PH_ - PM - 20; } const nm = waBytes(r.name.slice(0, 60)), no = waBytes(String(starts[i] + 1)); pg.text(PM, y, nm, 11, 'F1', PDFC.ink); pg.text(PW - PM - pdfW(no, 11, false), y, no, 11, 'F1', PDFC.green); y -= 16; });
  }
  return serializePdf(doc, title);
}
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
async function deliverPdf(bytes, name, title) {
  const file = name.replace(/[^\w.-]+/g, '-').replace(/-+/g, '-') + '.pdf';
  if (FSys && ShareP) {
    try { const w = await FSys.writeFile({ path: file, data: b64(bytes), directory: 'CACHE', recursive: true }); await ShareP.share({ title, text: title, url: w.uri, dialogTitle: 'Save or share your PDF' }); return 'shared'; }
    catch (e) { if (/cancel/i.test(String(e && e.message))) return 'cancelled'; }
  }
  const blob = new Blob([bytes], { type: 'application/pdf' }), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); return 'downloaded';
}
let pdfBusy = false;
async function exportPdf(list, title, photos, btn) {
  if (pdfBusy) return; if (!list.length) { toast('Nothing to put in the PDF yet'); return; }
  pdfBusy = true; const old = btn && btn.textContent;
  try { const bytes = await buildPdf(list, title, photos, (i, n) => { if (btn) btn.textContent = `Building ${i} of ${n}…`; }); const r = await deliverPdf(bytes, title, title); if (r !== 'cancelled') toast(r === 'downloaded' ? 'PDF saved to your downloads' : 'PDF ready'); }
  catch (e) { toast('Could not build the PDF'); }
  finally { pdfBusy = false; if (btn) btn.textContent = old; }
}
const PDF_SRC = () => [['shown', 'Dishes shown on Recipes'], ['favs', '♥ Saved'], ...Object.keys(store.get('colls', {})).map(c => ['c:' + c, 'Collection: ' + c]), ['mine', 'My recipes'], ['plan', 'This week\'s meal plan'], ['all', 'All dishes']];
function pdfList(src) {
  const colls = store.get('colls', {});
  if (src === 'favs') return R.filter(r => S.favs.has(r.id)); if (src === 'mine') return R.filter(r => r.mine); if (src === 'all') return R.slice();
  if (src.startsWith('c:')) return (colls[src.slice(2)] || []).map(i => byId[i]).filter(Boolean);
  if (src === 'plan') { const p = getPlan(), st = mondayOf(S.week || 0), ids = []; for (let i = 0; i < 7; i++) (p[dkey(addDays(st, i))] || []).forEach(m => !ids.includes(m.id) && ids.push(m.id)); return ids.map(i => byId[i]).filter(Boolean); }
  return filtered();
}
function pdfView() {
  const src = S.pdfsrc || 'favs', n = pdfList(src).length;
  view.innerHTML = `<div class="page"><h1>PDF cookbook</h1><p class="sub">Make a nicely laid out PDF of your recipes with photos, photo credits and recipe sources, to save, share or print. Works offline.</p>
  <label class="fx">What to include<select id="psrc" aria-label="Recipes to include">${PDF_SRC().map(([k, l]) => `<option value="${esc(k)}" ${k === src ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
  <label class="fx">Title<input id="ptitle" type="text" maxlength="60" value="${esc(S.ptitle || 'My TimplaPH Cookbook')}" aria-label="Cookbook title"></label>
  <label class="fx"><span><input id="pphotos" type="checkbox" ${S.pphotos === false ? '' : 'checked'}> Include photos</span></label>
  <p class="sub" id="pcount">${n} recipe${n === 1 ? '' : 's'}${n > 40 ? '. Big cookbooks take a minute to build; switch photos off for a smaller file.' : ''}</p>
  <div class="row"><button class="btn" data-pdfgo ${n ? '' : 'disabled'}>Build PDF</button></div></div>`;
}

function favorites() {
  const colls = store.get('colls', {}), cur = S.fcoll && colls[S.fcoll] ? S.fcoll : '';
  const list = cur ? colls[cur].map(id => byId[id]).filter(Boolean) : R.filter(r => S.favs.has(r.id));
  view.innerHTML = `<div class="page" style="max-width:1240px"><h1>Saved recipes</h1>${syncNudge()}
   <div class="chips"><button class="chip ${cur ? '' : 'on'}" data-fcoll="">♥ All saved</button>${Object.keys(colls).map(n => `<button class="chip ${cur === n ? 'on' : ''}" data-fcoll="${esc(n)}">${esc(n)} ${colls[n].length}</button>`).join('')}</div>
   <form class="qadd" data-newcoll><input name="t" type="text" placeholder="New collection, e.g. Handaan or Pang-ulam sa weekdays" aria-label="New collection name" maxlength="40"><button class="plus" aria-label="Create collection">+</button></form>
   <div class="row"><a class="btn alt" href="#pdf" data-pdfsrc="${cur ? 'c:' + esc(cur) : 'favs'}">📄 Export as PDF</a></div>
   ${cur ? `<div class="row"><button class="btn alt" data-delcoll="${esc(cur)}">Delete this collection</button></div>` : ''}
   ${list.length ? `<div class="grid">${list.map(card).join('')}</div>` : `<div class="empty"><h2>${cur ? 'Empty collection' : 'Wala pang naka-save'}</h2>${cur ? 'Open a recipe and tap Collect to add it here.' : 'Tap the heart on any dish to keep it here for later.'}<div class="row" style="justify-content:center"><a class="btn" href="#home">Browse recipes</a></div></div>`}</div>`;
}
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
function linksView() {
  const l = store.get('links', []);
  view.innerHTML = `<div class="page"><h1>My links</h1><p class="sub">Found a recipe on Facebook, TikTok, YouTube or a website? Paste the link here with your own title and notes (ingredients one per line) so it is in the same place as your other recipes.</p>
  <form class="linkform" data-linkform><input name="u" type="url" inputmode="url" placeholder="Paste the link" aria-label="Link" required><input name="t" type="text" placeholder="Title, e.g. Ate Joy's kare-kare" aria-label="Title" maxlength="80"><textarea name="n" rows="4" placeholder="Ingredients or notes, one per line" aria-label="Ingredients or notes"></textarea><button class="btn">Save link</button></form>
  ${l.length ? l.map((x, i) => `<section class="tcard"><h2 style="font-size:20px">${esc(x.t)}</h2><small class="sub">${esc(hostOf(x.u))}</small>${x.n ? `<p style="white-space:pre-wrap;margin:8px 0">${esc(x.n)}</p>` : ''}
   <div class="row"><a class="btn" href="${esc(x.u)}" target="_blank" rel="noopener">Open</a>${x.n ? `<button class="btn alt" data-linkgro="${i}">Add notes to grocery list</button>` : ''}<button class="btn alt" data-linkdel="${i}">Delete</button></div></section>`).join('') : '<div class="empty">No saved links yet.</div>'}</div>`;
}
function grocery() {
  const g = store.get('grocery', []), n = g.filter(x => x.done).length, tab = S.gtab || 'pending';
  const groups = [...SECTIONS, OTHER].map(sec => [sec, g.map((x, i) => ({ ...x, i })).filter(x => sectionOf(x.t)[0] === sec[0] && !!x.done === (tab === 'bought'))]).filter(([, l]) => l.length);
  view.innerHTML = `<div class="page"><h1>Grocery list</h1>${syncNudge()}<p class="sub">${g.length ? `${n} of ${g.length} bought` : 'Your palengke list.'}</p>
  <form class="qadd" data-qadd="grocery"><input name="t" type="text" placeholder="Add items, e.g. 1 kg bigas" aria-label="Add an item" autocomplete="off"><button class="plus" aria-label="Add">+</button></form>
  <details class="paste"><summary>📋 Paste a list</summary><form data-qpaste><textarea name="t" rows="4" placeholder="One item per line, e.g.&#10;1 kg bigas&#10;6 itlog&#10;toyo" aria-label="Paste a shopping list"></textarea><button class="btn">Add all</button></form></details>
  <div class="chips"><button class="chip ${tab === 'pending' ? 'on' : ''}" data-gtab="pending">To buy ${g.length - n}</button><button class="chip ${tab === 'bought' ? 'on' : ''}" data-gtab="bought">Bought ${n}</button></div>
  ${g.length ? (groups.length ? '' : `<div class="empty">${tab === 'bought' ? 'Nothing ticked off yet.' : 'Everything is bought. Sarap!'}</div>`) + groups.map(([sec, l]) => `<section class="gsec"><div class="gh"><span>${sec[1]}</span><b>${sec[2]}</b><i>${l.filter(x => !x.done).length}</i></div><ul class="glist">${l.map(it => S.gedit === it.i ? `<li><form class="qadd" data-gedit-form="${it.i}" style="margin:0;flex:1"><input name="t" type="text" value="${esc(it.t)}" aria-label="Edit item" autocomplete="off"><button class="plus" aria-label="Save">✓</button></form></li>` : `<li class="${it.done ? 'done' : ''}"><input type="checkbox" data-g="${it.i}" ${it.done ? 'checked' : ''} id="g${it.i}" style="width:22px;height:22px;accent-color:#1d5c38"><label for="g${it.i}"><span>${esc(it.t)}</span><small>${esc(it.from)}</small></label><button data-gedit="${it.i}" aria-label="Edit ${esc(it.t)}">✎</button><button data-gdel="${it.i}" aria-label="Remove">×</button></li>`).join('')}</ul></section>`).join('') + `<div class="row"><button class="btn" data-gshare>Share list</button><button class="btn alt" data-gcopy>Copy list</button><button class="btn alt" data-gclear>Clear ticked items</button><button class="btn alt" data-gall>Clear all</button></div>` :
   `<div class="empty"><h2>Empty basket</h2>Type an item above, open a recipe and tap “Add to grocery list”, or build a list from your <a href="#planner">meal planner</a>.</div>`}</div>`;
}
function support() {
  view.innerHTML = `<div class="page"><h1>Tip the dev, salamat!</h1>
  <p>TimplaPH is free, with no ads. If a recipe saved your dinner or won you compliments at the handaan, a small tip for kape keeps new recipes and features coming.</p>
  <div class="tipjar"><div class="qr"><img src="img/donate-qr.png" alt="InstaPay QR code for tipping the developer"><p>Scan with any InstaPay app</p></div>
  <div><h2 style="font-size:26px">How to send a tip</h2>
   <ol class="ol"><li>Open GCash, Maya or your bank app.</li><li>Choose <b>Scan QR</b>. On the same phone, screenshot this QR and pick <b>Upload QR</b> from your gallery.</li><li>Enter any amount you like and send.</li></ol>
   <div class="cups"><span>Kape · ₱50</span><span>Merienda · ₱100</span><span>Lunch · ₱250</span></div>
   <p style="font-size:14px;color:var(--soft)">Works with GCash, Maya and InstaPay-enabled banks. Transfer fees may apply depending on your app.</p></div></div>
  <p style="margin-top:20px">Maraming salamat for cooking with TimplaPH. Have a recipe request or found a typo? Let the dev know when you send your tip.</p></div>`;
}
function about() {
  view.innerHTML = `<div class="page"><h1>About TimplaPH</h1>
  <p><b>Timpla</b> means the mix, the seasoning, the way each family adjusts a dish to taste. This app is a pocket kusina of ${R.length} Filipino recipes with scalable servings, ingredient checklists, built-in timers and a hands-free cook mode.</p>
  <h2 style="margin-top:18px">Sources and credits</h2>
  <ul class="ol"><li>${R.filter(r => !r.src.length && !r.mine).length} recipes (the book's main dishes plus their sawsawan and side recipes, each listed on its own) are adapted from the ingredient lists in <i>The Filipino Cookbook: 85 Homestyle Recipes to Delight Your Family and Friends</i> by Miki Garcia (Tuttle Publishing). Buy the book for the full original text and photography.</li>
  <li>${R.filter(r => r.src.length).length} extra dishes (marked “Web pick”) were researched from Filipino food sites and references such as Panlasang Pinoy, Kawaling Pinoy, Foxy Folksy and Wikipedia; each recipe links its sources.</li>
  <li>All intros, methods and tips are written in our own words.</li>
  <li>${Object.values(PH).filter(c => !c.own).length} dish photos are freely licensed images from Wikimedia Commons and Openverse (CC0, public domain, CC BY or CC BY-SA); each recipe credits its photographer and license. Photos show the dish in general and may differ from the recipe. You can add your own photo to any recipe.</li></ul>
  <h2 style="margin-top:18px">Look</h2><div class="chips">${[['', 'Match my phone'], ['light', 'Light'], ['dark', 'Dark']].map(([k, l]) => `<button class="chip ${store.get('theme', '') === k ? 'on' : ''}" data-theme="${k}">${l}</button>`).join('')}</div>
  <h2 style="margin-top:18px">Fresh from the kusina</h2><p>New dishes and photos arrive on their own when you're online, no app update needed. Menu last updated ${esc(menuDate())}.</p>
  <div class="row"><button class="btn alt" data-menucheck>Check for new recipes</button></div>
  <h2 style="margin-top:18px">Your data</h2><p>${SYNC ? (USER ? `Signed in as ${esc(USER.email || 'your account')}. Your saved recipes, grocery list and cooking progress sync between your phones. Your own photos stay on this phone.` : 'Saved recipes, grocery list and photos stay on this phone. Sign in if you want to back them up and sync them to your other phones. It is optional.') : 'Saved recipes, grocery list and photos stay on this device only.'} Read the full <a href="privacy.html">privacy policy</a>.</p>
  ${SYNC ? `<div class="row"><a class="btn" href="#account">${USER ? 'Account and sync' : 'Sign in to sync'}</a></div>` : ''}
  <div class="row">${TIPS ? '<a class="btn" href="#support">Tip the dev</a>' : ''}<a class="btn alt" href="#home">Back to recipes</a></div>
  <p class="ver">TimplaPH version ${esc(window.APP_VERSION || '1.0.0')}</p></div>`;
}
function syncNudge() { return SYNC && !USER ? '<a class="syncnudge" href="#account">☁️ <span><b>Back up and sync</b> Sign in to keep your saved recipes and grocery list on all your phones. Optional.</span></a>' : ''; }
function notFound() { view.innerHTML = `<div class="empty"><h3>Recipe not found</h3><a class="btn" href="#home">Back to recipes</a></div>`; }

/* ---------- cook mode ---------- */
let wake = null;
function cookMode(id, i = 0) {
  const r = byId[id]; let el = $('.cook'); if (!el) { el = document.createElement('div'); el.className = 'cook'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Cook mode'); document.body.append(el); }
  keepAwake(true); stopSpeak();
  const s = r.steps[i];
  el.innerHTML = `<div class="ct"><h2>${esc(r.name)}</h2><button class="pill" data-cookclose>Close</button></div>
   <div class="ctools"><button class="pill3" data-speak="${i}">🔊 ${SPEAKING ? 'Stop reading' : 'Read aloud'}</button>${store.get('videos', {})[id] ? `<a class="pill3" href="${esc(store.get('videos', {})[id])}" target="_blank" rel="noopener">▶ Watch video</a>` : ''}</div>
   <div class="bar"><i style="width:${((i + 1) / r.steps.length) * 100}%"></i></div>
   <div class="cs"><div class="num">Step ${i + 1} of ${r.steps.length}</div><p>${esc(s)}</p><div>${durations(s).map(sec => `<button class="tbtn" data-timer="${sec}" data-label="${esc(r.name)}: step ${i + 1}">Start ${mins(sec / 60)} timer</button>`).join('')}</div></div>
   <details class="cing"><summary>Ingredients · ${esc(S.scale[id] ? Math.round(r.serves * S.scale[id] * 10) / 10 : r.servesText)} servings</summary><ul class="ing">${cookIng(r, id)}</ul></details>
   <div class="cn"><button class="prev" data-cstep="${i - 1}" ${i ? '' : 'disabled'}>Back</button><button class="next" data-cstep="${i + 1 < r.steps.length ? i + 1 : 'end'}">${i + 1 < r.steps.length ? 'Next step' : 'Kain na! Done'}</button></div>`;
  el.dataset.id = id;
}
let SPEAKING = false;
function stopSpeak() { SPEAKING = false; try { window.speechSynthesis && speechSynthesis.cancel(); } catch {} }
function speak(text) {
  if (!('speechSynthesis' in window)) { toast('Read aloud is not available on this phone'); return; }
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = .95; u.onend = u.onerror = () => { SPEAKING = false; const b = $('[data-speak]'); if (b) b.textContent = '🔊 Read aloud'; }; SPEAKING = true; speechSynthesis.speak(u); } catch { toast('Read aloud is not available on this phone'); }
}
function cookIng(r, id) {
  const k = S.scale[id] || 1, checks = S.checks[id] || (S.checks[id] = new Set()); let n = 0;
  return r.ing.map(line => { if (line.startsWith('## ')) return `<li class="grp">${esc(line.slice(3))}</li>`; const i = n++, { q, rest } = scaleLine(line, k);
    return `<li class="${checks.has(i) ? 'done' : ''}"><input type="checkbox" id="ci${i}" data-ing="${i}" ${checks.has(i) ? 'checked' : ''}><label for="ci${i}">${q ? `<span class="q">${esc(q)}</span>` : ''}${esc(rest)}</label></li>`; }).join('');
}
function keepAwake(on) {
  if (Awake) { (on ? Awake.keepAwake() : Awake.allowSleep()).catch(() => {}); return; }
  if (on && !wake) { try { navigator.wakeLock?.request('screen').then(w => { wake = w; w.addEventListener('release', () => { if (wake === w) wake = null; }); }).catch(() => {}); } catch {} }
  if (!on && wake) { try { wake.release(); } catch {} wake = null; }
}
/* the browser drops a wake lock when the page is hidden; take it again when cook mode is still open */
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && $('.cook')) keepAwake(true); });
function closeCook() { stopSpeak(); const open = $('.cook'); open?.remove(); if (open) keepAwake(false); }

/* swipe left or right in cook mode to change step */
let sx = null;
document.addEventListener('touchstart', e => { sx = e.target.closest('.cook .cs') ? e.touches[0].clientX : null; }, { passive: true });
document.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; const c = $('.cook'); if (c && Math.abs(dx) > 70) c.querySelector(dx < 0 ? '.next' : '.prev:not([disabled])')?.click(); }, { passive: true });

/* ---------- timers ---------- */
const T = []; let ac = null;
function beep() {
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); [0, .35, .7].forEach(t => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ac.destination); g.gain.setValueAtTime(.25, ac.currentTime + t); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + t + .3); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + .3); }); } catch {}
  try { navigator.vibrate?.([300, 150, 300]); } catch {}
}
/* timers are saved and also scheduled as phone notifications, so they still go off when the screen is locked */
const saveTimers = () => store.set('timers', T.map(({ id, end, label, nid, total, paused, left }) => ({ id, end, label, nid, total, paused, left })));
let notifAsked = false;
async function notify(t) {
  if (!Notif) return;
  try {
    let p = await Notif.checkPermissions();
    if (p.display !== 'granted' && !notifAsked) { notifAsked = true; p = await Notif.requestPermissions(); }
    if (p.display !== 'granted') { toast('Allow notifications to hear timers when the screen is off'); return; }
    await Notif.schedule({ notifications: [{ id: t.nid, title: 'Timer done: kain na!', body: t.label, schedule: { at: new Date(t.end), allowWhileIdle: true } }] });
  } catch {}
}
const unnotify = t => { try { Notif?.cancel({ notifications: [{ id: t.nid }] }).catch(() => {}); } catch {} };
function addTimer(sec, label) {
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume?.(); } catch {}
  const t = { id: Date.now() + Math.random(), nid: Math.floor(Math.random() * 2e9) + 1, end: Date.now() + sec * 1000, label, rang: false, total: sec, paused: false, left: sec };
  T.push(t); saveTimers(); notify(t); drawTimers(); toast(`Timer set: ${mins(sec / 60)}`);
}
/* bring back timers from the last session; drop ones that finished more than 10 minutes ago */
store.get('timers', []).forEach(t => { if (t.paused || t.end > Date.now() - 600000) T.push({ ...t, total: t.total || 60, rang: !t.paused && t.end <= Date.now() }); });
function drawTimers() {
  const now = Date.now();
  $('#timers').innerHTML = T.map(t => { const left = t.paused ? t.left : Math.max(0, Math.round((t.end - now) / 1000)); const mm = String(Math.floor(left / 60)).padStart(2, '0'), ss = String(left % 60).padStart(2, '0'), pct = t.total ? Math.max(0, Math.min(100, left / t.total * 100)) : 0;
    return `<div class="timer ${left === 0 ? 'ring' : ''}"><div><time>${left === 0 ? 'Done!' : mm + ':' + ss}${t.paused ? ' ⏸' : ''}</time><small>${esc(t.label)}</small><span class="tbar"><i style="width:${pct}%"></i></span></div>${left ? `<button data-tpause="${t.id}" aria-label="${t.paused ? 'Resume' : 'Pause'} timer">${t.paused ? '▶' : '⏸'}</button><button data-tadd="${t.id}" aria-label="Add one minute">+1</button>` : ''}<button data-treset="${t.id}" aria-label="Restart timer">↺</button><button data-tdel="${t.id}" aria-label="Dismiss timer">×</button></div>`; }).join('');
}
setInterval(() => { if (!T.length) return; const now = Date.now(); T.forEach(t => { if (t.paused) return; if (!t.rang && t.end <= now) { t.rang = true; beep(); } else if (t.rang && (now - t.end) % 4000 < 500) beep(); }); drawTimers(); }, 500);

/* ---------- photos ---------- */
function savePhoto(id, file) {
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => { const max = 900, k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    const data = c.toDataURL('image/jpeg', .78);
    idbDo('readwrite', st => st.put(data, id)).then(() => { PHOTOS[id] = data; toast('Photo saved'); route(); }, () => toast('Not enough storage for this photo')); };
  img.onerror = () => toast('Could not read that image'); img.src = url;
}

/* ---------- events ---------- */
function toggleFav(id) { S.favs.has(id) ? S.favs.delete(id) : S.favs.add(id); store.set('favs', [...S.favs]); }
function toggleStep(el) {
  const id = location.hash.slice(3), i = +el.dataset.step, s = S.done[id] || (S.done[id] = new Set());
  const on = !s.has(i); on ? s.add(i) : s.delete(i); saveTicks();
  el.setAttribute('aria-pressed', on); el.closest('li').classList.toggle('done', on);
}
document.addEventListener('click', e => {
  const st = !e.target.closest('button,a') && e.target.closest('.steps [data-step]'); if (st) return toggleStep(st);
  const t = e.target.closest('button,a'); if (!t) return; const d = t.dataset;
  if (location.hash === '#account' && t.tagName === 'BUTTON') { e.preventDefault(); accountClick(d, t); return; }
  if (d.pdfsrc) S.pdfsrc = d.pdfsrc;
  if (d.pdf1) { exportPdf([byId[d.pdf1]], byId[d.pdf1].name, true, t); return; }
  if (d.pdfgo != null) { const l = pdfList(S.pdfsrc || 'favs'); exportPdf(l, ($('#ptitle').value.trim() || 'My TimplaPH Cookbook'), $('#pphotos').checked, t); return; }
  if (d.spin != null) { spin(); return; }
  if (d.rfill != null) { const v = $('#rpaste').value; if (v.trim()) fillForm(parseRecipeText(v)); else toast('Paste some recipe text first'); return; }
  if (d.rdel) { const l = store.get('mine', []).filter(x => x.id !== d.rdel); store.set('mine', l); useMenu(MENU); toast('Recipe deleted'); location.hash = '#home'; return; }
  if (d.cookrec) { location.hash = '#r-' + d.cookrec; setTimeout(() => cookMode(d.cookrec), 60); return; }
  if (d.plan) { SHEET = { id: d.plan, day: dkey(new Date()), slot: defaultSlot(byId[d.plan]) }; sheet(); return; }
  if (d.pickday) { SHEET = { day: d.pickday, slot: 'dinner' }; sheet(); return; }
  if (d.sclose != null) { SHEET = null; sheet(); return; }
  if (d.sday) { SHEET.day = d.sday; sheet(); return; }
  if (d.sslot) { SHEET.slot = d.sslot; sheet(); return; }
  if (d.sgo != null) { planAdd(SHEET.day, SHEET.slot, SHEET.id); toast('Added to ' + dayLabel(new Date(SHEET.day + 'T12:00'), 1)); SHEET = null; sheet(); if (location.hash === '#today' || location.hash === '#planner') route(); return; }
  if (d.spick) { planAdd(SHEET.day, SHEET.slot, d.spick); SHEET = null; sheet(); toast('Meal added'); route(); return; }
  if (d.unplan) { const [k, sl, mid] = d.unplan.split('|'), p = getPlan(); p[k] = (p[k] || []).filter(m => !(m.slot === sl && m.id === mid)); if (!p[k].length) delete p[k]; store.set('plan', p); planner(); return; }
  if (d.pmode) { S.pmode = d.pmode; planner(); return; }
  if (d.month) { S.month = (S.month || 0) + +d.month; planner(); return; }
  if (d.gotoday) { const dd = new Date(d.gotoday + 'T12:00'), w = Math.round((dd - mondayOf(0)) / (7 * 864e5) - 0.01); S.week = Math.floor((dd - mondayOf(0)) / (7 * 864e5)); S.pmode = 'week'; planner(); return; }
  if (d.week) { S.week = (S.week || 0) + +d.week; planner(); return; }
  if (d.fillweek != null) { fillWeek(); return; }
  if (d.weekshop != null) { weekShop(); return; }
  if (d.pdel) { const l = pantry(); l.splice(+d.pdel, 1); store.set('pantry', l); pantryView(); return; }
  if (d.fcoll != null) { S.fcoll = d.fcoll; favorites(); return; }
  if (d.delcoll) { const c = store.get('colls', {}); delete c[d.delcoll]; store.set('colls', c); S.fcoll = ''; favorites(); return; }
  if (d.coll) { SHEET = { coll: d.coll }; sheet(); return; }
  if (d.ctoggle != null) { const c = store.get('colls', {}), a = c[d.ctoggle] || (c[d.ctoggle] = []), id = SHEET.coll, i = a.indexOf(id); i >= 0 ? a.splice(i, 1) : a.push(id); store.set('colls', c); sheet(); return; }
  if (d.linkdel) { const l = store.get('links', []); l.splice(+d.linkdel, 1); store.set('links', l); linksView(); return; }
  if (d.linkgro) { const x = store.get('links', [])[+d.linkgro]; let n = 0; x.n.split(/\n+/).map(v => v.replace(/^[\s•*\-–]+/, '').trim()).filter(Boolean).forEach(v => addTyped(v, x.t) && n++); toast(`Added ${n} item${n === 1 ? '' : 's'} to your grocery list`); return; }
  if (d.theme != null) { store.set('theme', d.theme); d.theme ? document.documentElement.dataset.theme = d.theme : delete document.documentElement.dataset.theme; about(); return; }
  if (d.gedit != null) { S.gedit = +d.gedit; grocery(); return; }
  if (d.gshare != null) { const txt = store.get('grocery', []).filter(x => !x.done).map(x => '• ' + x.t).join('\n'); if (navigator.share) navigator.share({ title: 'Grocery list', text: txt }).catch(() => {}); else navigator.clipboard?.writeText(txt).then(() => toast('List copied'), () => toast('Sharing is not available here')); return; }
  if (d.gtab) { S.gtab = d.gtab; grocery(); return; }
  if (d.shuffle != null) { shuffle(); return; }
  if (d.pantry) { const f = new Set(store.get('fridge', [])); f.has(d.pantry) ? f.delete(d.pantry) : f.add(d.pantry); store.set('fridge', [...f]); t.classList.toggle('on', f.has(d.pantry)); t.setAttribute('aria-pressed', f.has(d.pantry)); fridgeResults(); return; }
  if (d.bud) { store.set('budget', +d.bud); budget(); return; }
  if (d.budper != null) { store.set('budgetPer', d.budper === '1'); budget(); return; }
  if (d.menucheck != null) { checkMenu(true); return; }
  if (d.fav) { e.preventDefault(); toggleFav(d.fav); location.hash.startsWith('#r-') ? route() : (t.classList.toggle('on'), t.setAttribute('aria-pressed', S.favs.has(d.fav)), location.hash === '#favorites' && favorites()); return; }
  if (d.cat) { S.cat = d.cat; store.set('cat', S.cat); document.querySelectorAll('.cat').forEach(b => { b.classList.toggle('on', b === t); b.setAttribute('aria-pressed', b === t); }); renderGrid(); }
  if (d.meal != null) { S.meal = S.meal === d.meal ? '' : d.meal; document.querySelectorAll('[data-meal]').forEach(b => b.classList.toggle('on', b.dataset.meal === S.meal)); renderGrid(); }
  if (d.quick != null) { S.quick = S.quick === d.quick ? '' : d.quick; document.querySelectorAll('[data-quick]').forEach(b => b.classList.toggle('on', b.dataset.quick === S.quick)); renderGrid(); }
  if (d.diet) { S.diet = S.diet === d.diet ? '' : d.diet; document.querySelectorAll('[data-diet]').forEach(b => { b.classList.toggle('on', b.dataset.diet === S.diet); b.setAttribute('aria-pressed', b.dataset.diet === S.diet); }); renderGrid(); return; }
  if (d.clear != null) { S.cat = 'all'; S.meal = S.quick = S.diet = S.q = ''; home(); }
  const id = location.hash.slice(3);
  if (d.sc) { const steps = [.5, 1, 1.5, 2, 3, 4], cur = S.scale[id] || 1; const i = steps.indexOf(cur) + +d.sc; if (i >= 0 && i < steps.length) { S.scale[id] = steps[i]; route(); } }
  if (d.timer) addTimer(+d.timer, d.label);
  if (d.tdel) { const i = T.findIndex(x => String(x.id) === d.tdel); if (i >= 0) { unnotify(T[i]); T.splice(i, 1); } saveTimers(); drawTimers(); }
  if (d.tadd) { const x = T.find(x => String(x.id) === d.tadd); if (x) { if (x.paused) x.left += 60; else { x.end += 60000; unnotify(x); notify(x); } x.total += 60; saveTimers(); } drawTimers(); }
  if (d.tpause) { const x = T.find(x => String(x.id) === d.tpause); if (x) { if (x.paused) { x.end = Date.now() + x.left * 1000; x.paused = false; notify(x); } else { x.left = Math.max(0, Math.round((x.end - Date.now()) / 1000)); x.paused = true; unnotify(x); } saveTimers(); drawTimers(); } return; }
  if (d.treset) { const x = T.find(x => String(x.id) === d.treset); if (x) { unnotify(x); x.end = Date.now() + x.total * 1000; x.left = x.total; x.paused = false; x.rang = false; notify(x); saveTimers(); drawTimers(); } return; }
  if (d.speak != null) { if (SPEAKING) { stopSpeak(); t.textContent = '🔊 Read aloud'; } else { const c = $('.cook'); speak(byId[c.dataset.id].steps[+d.speak]); t.textContent = '🔊 Stop reading'; } return; }
  if (d.cook != null) cookMode(id);
  if (d.cookclose != null) closeCook();
  if (d.cstep != null) { const cid = $('.cook').dataset.id; d.cstep === 'end' ? (closeCook(), toast('Kain na! Enjoy your meal')) : cookMode(cid, +d.cstep); }
  if (d.rmphoto != null) { delete PHOTOS[id]; idbDo('readwrite', st => st.delete(id)).catch(() => {}); route(); }
  if (d.reset != null) { S.checks[id] = new Set(); S.done[id] = new Set(); saveTicks(); route(); }
  if (d.grocery != null) { addIngredients(byId[id], S.scale[id] || 1); toast('Added to your grocery list'); }
  const g = store.get('grocery', []);
  if (d.gdel) { g.splice(+d.gdel, 1); store.set('grocery', g); grocery(); }
  if (d.gclear != null) { store.set('grocery', g.filter(x => !x.done)); grocery(); }
  if (d.gall != null) { store.set('grocery', []); grocery(); }
  if (d.gcopy != null) { const txt = g.filter(x => !x.done).map(x => '• ' + x.t).join('\n'); navigator.clipboard?.writeText(txt).then(() => toast('List copied'), () => toast('Copy not allowed here')); }
});
document.addEventListener('change', e => {
  const t = e.target, id = location.hash.slice(3);
  if (t.dataset.ing) { const s = S.checks[id] || (S.checks[id] = new Set()); t.checked ? s.add(+t.dataset.ing) : s.delete(+t.dataset.ing); t.closest('li').classList.toggle('done', t.checked); saveTicks(); }
  if (t.dataset.g) { const g = store.get('grocery', []); g[+t.dataset.g].done = t.checked; store.set('grocery', g); t.closest('li').classList.toggle('done', t.checked); }
  if (t.id === 'sort') { S.sort = t.value; renderGrid(); }
  if (t.id === 'ph' && t.files[0]) savePhoto(id, t.files[0]);
  if (t.id === 'wsrc') { S.wsrc = t.value; wheel(); }
  if (t.id === 'psrc') { S.pdfsrc = t.value; pdfView(); }
  if (t.id === 'pphotos') S.pphotos = t.checked;
  if (t.id === 'rfile' && t.files[0]) { const fr = new FileReader(), f = t.files[0]; fr.onload = () => { let txt = String(fr.result || '').slice(0, 200000); let o; try { if (/\.json$/i.test(f.name)) o = recipeFromJson(JSON.parse(txt)); else { if (/\.html?$/i.test(f.name)) txt = txt.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<\/?(br|p|li|h\d|div|tr)[^>]*>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&'); o = parseRecipeText(txt); $('#rpaste').value = txt.slice(0, 20000); } } catch { toast('Could not read that file'); return; } fillForm(o); }; fr.onerror = () => toast('Could not read that file'); fr.readAsText(f); }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { S.q = t.value; renderGrid(); }
  if (t.id === 'sq') sheetResults();
  if (t.id === 'ptitle') S.ptitle = t.value;
  if (t.id === 'vid') { const v = store.get('videos', {}), id = location.hash.slice(3), u = t.value.trim(); /^https?:\/\//i.test(u) ? v[id] = u : delete v[id]; store.set('videos', v); }
  if (t.id === 'fx') { store.set('fridgeX', t.value); fridgeResults(); }
  if (t.id === 'bud') { store.set('budget', Math.max(0, +t.value || 0)); document.querySelectorAll('[data-bud]').forEach(b => b.classList.toggle('on', +b.dataset.bud === +t.value)); budgetResults(); }
  if (t.id === 'note') { const n = store.get('notes', {}), id = location.hash.slice(3); t.value.trim() ? n[id] = t.value : delete n[id]; store.set('notes', n); }
});
document.addEventListener('submit', e => {
  const rf = e.target.closest('[data-recipeform]');
  if (rf) { e.preventDefault(); saveMine(rf); return; }
  const ge = e.target.closest('[data-gedit-form]');
  if (ge) { e.preventDefault(); const g = store.get('grocery', []), i = +ge.dataset.geditForm, v = ge.elements.t.value.trim(); if (g[i] && v) { g[i].t = v; store.set('grocery', g); } S.gedit = -1; grocery(); return; }
  const pf = e.target.closest('[data-qpaste]');
  if (pf) { e.preventDefault(); const lines = pf.elements.t.value.split(/\n+/).map(x => x.replace(/^[\s•*\-–]+/, '').trim()).filter(Boolean); let n = 0; lines.forEach(l => { if (addTyped(l, 'Pasted list')) n++; }); toast(n ? `Added ${n} item${n > 1 ? 's' : ''}` : 'Nothing to add'); grocery(); return; }
  const lf = e.target.closest('[data-linkform]');
  if (lf) { e.preventDefault(); const u = lf.elements.u.value.trim(), t = lf.elements.t.value.trim(); if (!/^https?:\/\//i.test(u)) { toast('Paste a link that starts with http'); return; } const l = store.get('links', []); l.unshift({ t: t || u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0], u, n: lf.elements.n.value.trim() }); store.set('links', l); linksView(); toast('Link saved'); return; }
  const nc = e.target.closest('[data-newcoll]');
  if (nc) { e.preventDefault(); const nm = nc.elements.t.value.trim(); if (nm) { const c = store.get('colls', {}); c[nm] = c[nm] || []; store.set('colls', c); S.fcoll = nm; favorites(); } return; }
  const f = e.target.closest('[data-qadd]');
  if (f) {
    e.preventDefault(); const t = f.elements.t.value;
    if (f.dataset.qadd === 'grocery') { if (addTyped(t, 'Added by me')) { toast('Added'); location.hash === '#grocery' ? grocery() : route(); } }
    else if (t.trim()) { const l = pantry(); l.push({ n: t.trim(), exp: f.elements.e.value || '' }); store.set('pantry', l); pantryView(); }
    return;
  }
  e.preventDefault(); $('#grid')?.scrollIntoView({ behavior: 'smooth' }); $('#q')?.blur(); });
document.addEventListener('keydown', e => { const st = e.target.closest?.('.steps [data-step]'); if (st && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleStep(st); return; } const c = $('.cook'); if (!c) return; if (e.key === 'Escape') closeCook(); if (e.key === 'ArrowRight') c.querySelector('.next')?.click(); if (e.key === 'ArrowLeft') c.querySelector('.prev:not([disabled])')?.click(); });

/* ---------- online menu ----------
   Recipes and photos ship inside the app (works offline). The app also checks the public
   TimplaPH repo for a newer menu.json, keeps the newest copy on the phone, and downloads
   only the photos that are new or changed. See MENU.md. */
const MENU_BASES = ['https://raw.githubusercontent.com/markybadz/TimplaPH/main/www/', 'https://cdn.jsdelivr.net/gh/markybadz/TimplaPH@main/www/'];
const MENU_EVERY = 3 * 3600 * 1000; /* look for new recipes at most every 3 hours */
let MENU = null, BUNDLED = null, BUNDLED_PH = {};
const PHOTO_URL = {}; /* recipe id -> object URL of a downloaded photo saved on the phone */
const PHOTO_CACHE = 'tp-dish-photos';
const okId = id => typeof id === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id);
const okUrl = u => typeof u === 'string' && /^https:\/\//.test(u);
const okStr = (x, need) => typeof x === 'string' ? !!x.trim() || !need : x == null && !need;
const okNum = x => typeof x === 'number' && isFinite(x) && x >= 0;
const okList = (x, need) => Array.isArray(x) && x.every(v => typeof v === 'string') && (!need || x.length > 0);
/* a menu from the internet is only used when every recipe in it is complete, so a typo can't break the app */
function cleanMenu(m) {
  if (!m || m.schema !== 1 || typeof m.version !== 'string' || typeof m.updated !== 'string' || !Array.isArray(m.recipes) || m.recipes.length < 20) return null;
  const cats = new Set(CATS.map(c => c[0])), ids = new Set();
  for (const r of m.recipes) {
    if (!r || !okId(r.id) || ids.has(r.id) || !cats.has(r.cat) || !okStr(r.name, 1) || !okStr(r.intro, 1) || !okStr(r.servesText, 1) || !okNum(r.serves) || !okNum(r.prep) || !okNum(r.cook) ||
      !okList(r.ing, 1) || !okList(r.steps, 1) || !okList(r.meals) || !okList(r.pairs) || !Array.isArray(r.src) || !r.src.every(okUrl) || !['local', 'region', 'tip', 'wait', 'art', 'color'].every(k => okStr(r[k]))) return null;
    ids.add(r.id);
  }
  m.recipes.forEach(r => r.pairs = r.pairs.filter(p => ids.has(p) && p !== r.id));
  const ph = {};
  for (const [id, c] of Object.entries(m.photos || {})) if (ids.has(id) && c && typeof c.file === 'string' && /^[\w.-]+$/.test(c.file) && typeof c.v === 'string' && (c.own || (okUrl(c.page) && (!c.licenseUrl || /^https?:\/\//.test(c.licenseUrl))))) ph[id] = c;
  m.photos = ph;
  return m;
}
/* a dish photo: the one built into the app if it is still current, else the downloaded one */
function dishSrc(id) {
  const c = PH[id]; if (!c) return null;
  const b = BUNDLED_PH[id];
  if (b && b.v === c.v && b.file === c.file) return 'img/dishes/' + c.file;
  return PHOTO_URL[id] || (MENU && MENU.base ? MENU.base + 'img/dishes/' + encodeURIComponent(c.file) + '?v=' + c.v : null);
}
const remotePhotoIds = () => Object.keys(PH).filter(id => { const b = BUNDLED_PH[id]; return !b || b.v !== PH[id].v || b.file !== PH[id].file; });
async function loadSavedPhotos() {
  if (!window.caches || !MENU || !MENU.base) return;
  try {
    const cache = await caches.open(PHOTO_CACHE);
    for (const id of remotePhotoIds()) { const res = await cache.match(dishSrc(id)); if (res) PHOTO_URL[id] = URL.createObjectURL(await res.blob()); }
  } catch {}
}
/* save new photos on the phone so they still show offline, and drop ones the menu no longer uses */
async function savePhotosOffline() {
  if (!window.caches || !MENU || !MENU.base) return;
  try {
    const cache = await caches.open(PHOTO_CACHE), want = new Set();
    for (const id of remotePhotoIds()) {
      const url = MENU.base + 'img/dishes/' + encodeURIComponent(PH[id].file) + '?v=' + PH[id].v; want.add(url);
      if (PHOTO_URL[id] || await cache.match(url)) continue;
      const res = await fetch(url); if (res.ok) { await cache.put(url, res.clone()); PHOTO_URL[id] = URL.createObjectURL(await res.blob()); }
    }
    for (const req of await cache.keys()) if (!want.has(req.url)) await cache.delete(req);
  } catch {}
}
function useMenu(m) {
  MENU = m; R = m.recipes.concat(mineRecipes()); PH = m.photos || {}; byId = {}; R.forEach(r => byId[r.id] = r); window.byIdG = byId;
}
async function checkMenu(manual) {
  const last = store.get('menuChecked', 0);
  if (!manual && Date.now() - last < MENU_EVERY) return;
  let m = null, base = '';
  for (const b of MENU_BASES) {
    try { const res = await fetch(b + 'menu.json?t=' + Date.now(), { cache: 'no-store' }); if (res.ok) { m = cleanMenu(await res.json()); base = b; } } catch {}
    if (m) break;
  }
  if (!m) { if (manual) toast('Could not reach the online menu. Your saved recipes still work.'); return; }
  store.set('menuChecked', Date.now());
  m.base = base;
  if (m.version === MENU.version || m.updated < MENU.updated) { if (MENU.base !== base && MENU !== BUNDLED) { MENU.base = base; kvPut('menu', MENU); } if (manual) { toast('You have the latest recipes'); if (location.hash === '#about') about(); } return; }
  const added = m.recipes.filter(r => !byId[r.id]).length;
  await kvPut('menu', m);
  useMenu(m);
  await savePhotosOffline();
  toast(added ? `${added} new dish${added > 1 ? 'es' : ''} on the menu!` : 'Recipes updated');
  /* refresh what's on screen, but never pull the page out from under someone cooking */
  if (!$('.cook') && !/^#(r-|grocery)/.test(location.hash)) route();
}
async function startMenu() {
  const [bundled, saved] = await Promise.all([
    fetch('menu.json').then(res => res.json()).then(cleanMenu).catch(() => null),
    kvGet('menu').then(cleanMenu).catch(() => null)]);
  BUNDLED = bundled; BUNDLED_PH = (bundled && bundled.photos) || {};
  /* use the downloaded menu only while it is newer than the one built into this version of the app */
  const m = saved && (!bundled || saved.updated > bundled.updated) ? saved : bundled;
  if (m) { useMenu(m); await loadSavedPhotos(); }
}
const menuDate = () => { try { return new Date(MENU.updated).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); } catch { return ''; } };

/* ---------- sign-in and sync (optional) ----------
   Uses Firebase on the phone (Google or email sign-in, Firestore for storage). The app works the
   same without an account; signing in only backs up and syncs saved recipes, the grocery list
   and ticked-off ingredients and steps. Builds without Firebase set up simply hide this. */
const Auth = plug('FirebaseAuthentication'), FS = plug('FirebaseFirestore');
const SYNC = !!(Auth && FS);
let USER = null, pushT = null, syncing = Promise.resolve(), authBusy = false;
const docRef = () => 'users/' + USER.uid;
const DEF = { favs: [], grocery: [], checks: {}, done: {} };
function mergeVal(k, a, b) { /* first sync on this phone: keep everything from both sides */
  if (k === 'favs') return [...new Set([...a, ...b])];
  if (k === 'grocery') { const seen = new Set(), out = []; for (const it of [...b, ...a]) { const key = it.t + '|' + it.from; if (!seen.has(key)) { seen.add(key); out.push(it); } } return out; }
  const o = { ...b }; for (const [id, v] of Object.entries(a)) o[id] = [...new Set([...(o[id] || []), ...v])]; return o;
}
async function doSync() {
  if (!USER || store.get('pendingDelete', '') === USER.uid) return;
  const uid = USER.uid, { snapshot } = await FS.getDocument({ reference: docRef() });
  const remote = (snapshot && snapshot.data) || null, rmod = (remote && remote.mod) || {};
  const lmod = store.get('mod', {}), first = store.get('syncUid', '') !== uid, mod = {}, data = {};
  let localChanged = false, remoteChanged = !remote;
  for (const k of SYNC_KEYS) {
    const lv = store.get(k, DEF[k]); let rv;
    try { rv = remote && typeof remote[k] === 'string' ? JSON.parse(remote[k]) : undefined; } catch { rv = undefined; }
    let v = lv; mod[k] = lmod[k] || 0;
    if (rv !== undefined) {
      if (first) { v = mergeVal(k, lv, rv); mod[k] = Date.now(); }
      else if ((rmod[k] || 0) > (lmod[k] || 0)) { v = rv; mod[k] = rmod[k]; }
    }
    if (JSON.stringify(v) !== JSON.stringify(lv)) { store.set(k, v, true); localChanged = true; }
    if (rv === undefined || JSON.stringify(v) !== JSON.stringify(rv) || mod[k] !== (rmod[k] || 0)) remoteChanged = true;
    data[k] = JSON.stringify(v);
  }
  if (!USER || USER.uid !== uid) return;
  if (remoteChanged) await FS.setDocument({ reference: 'users/' + uid, data: { ...data, mod, updatedAt: Date.now(), app: window.APP_VERSION || '' } });
  store.set('mod', mod); store.set('syncUid', uid); store.set('lastSync', Date.now());
  if (localChanged) { loadState(); if (!$('.cook')) route(); }
}
function syncNow(quiet) {
  syncing = syncing.then(doSync).then(() => { if (location.hash === '#account') account(); },
    e => { if (!quiet) toast(/network|offline|unavailable/i.test(String(e && e.message)) ? 'Offline. Your changes will sync later.' : 'Sync failed. Will try again later.'); });
  return syncing;
}
function schedulePush() { if (!USER) return; clearTimeout(pushT); pushT = setTimeout(() => syncNow(true), 2500); }
const authMsg = e => {
  const s = String((e && (e.code || e.message)) || '');
  if (/cancel/i.test(s)) return '';
  if (/invalid-credential|wrong-password|user-not-found|INVALID_LOGIN/i.test(s)) return 'Wrong email or password.';
  if (/email-already-in-use|EMAIL_EXISTS/i.test(s)) return 'That email already has an account. Tap Sign in instead.';
  if (/weak-password|WEAK_PASSWORD/i.test(s)) return 'Use a password with at least 6 characters.';
  if (/invalid-email|INVALID_EMAIL/i.test(s)) return 'That email address doesn’t look right.';
  if (/too-many|TOO_MANY/i.test(s)) return 'Too many tries. Wait a few minutes and try again.';
  if (/network/i.test(s)) return 'No internet connection.';
  if (/recent-login|RECENT_LOGIN/i.test(s)) return 'recent';
  return 'Something went wrong. Please try again.';
};
async function authDo(fn) {
  if (authBusy) return; authBusy = true;
  try { const r = await fn(); return r || true; } catch (e) { const m = authMsg(e); if (m && m !== 'recent') toast(m); return m === 'recent' ? 'recent' : null; } finally { authBusy = false; }
}
async function signedIn(user) {
  USER = user || null;
  if (location.hash === '#account') account();
  if (USER) syncNow(true);
}
async function deleteAccount() {
  if (!USER) return;
  const uid = USER.uid;
  store.set('pendingDelete', uid);
  const r = await authDo(async () => { await FS.deleteDocument({ reference: 'users/' + uid }); await Auth.deleteUser(); });
  if (r === 'recent') { toast('For your safety, sign in again to finish deleting your account.'); await Auth.signOut().catch(() => {}); USER = null; account(); return; }
  if (!r) return;
  store.set('pendingDelete', ''); store.set('syncUid', ''); store.set('lastSync', 0);
  USER = null; toast('Account deleted. Your recipes are still on this phone.'); account();
}
function account() {
  const u = USER, pending = u && store.get('pendingDelete', '') === u.uid, last = store.get('lastSync', 0);
  view.innerHTML = `<div class="page"><h1>Account and sync</h1>
  ${!SYNC ? `<p>Sign-in is not available in this version of the app. Everything you save stays on this phone.</p>` : u ? `
   <div class="acct"><p>Signed in as <b>${esc(u.email || u.displayName || 'your account')}</b></p>
   ${pending ? `<p>You started deleting this account. Tap the button below to finish.</p><div class="row"><button class="btn danger" data-delacct="go">Finish deleting my account</button></div>` : `
   <p>Your saved recipes, grocery list and ticked-off ingredients and steps are backed up and sync to every phone where you sign in with this account. ${last ? 'Last synced ' + esc(new Date(last).toLocaleString()) + '.' : ''}</p>
   <div class="row"><button class="btn" data-syncnow>Sync now</button><button class="btn alt" data-signout>Sign out</button></div>`}</div>
   <h2 style="margin-top:28px">Delete account</h2>
   <p>This permanently deletes your TimplaPH account and the copy of your saved recipes, grocery list and progress stored online. Recipes saved on this phone stay here.</p>
   <div class="row">${pending ? '' : `<button class="btn danger" data-delacct="ask">Delete my account</button>`}</div>` : `
   <p>Signing in is optional. TimplaPH works fully without an account. Sign in to back up your saved recipes, grocery list and cooking progress, and to sync them between your phones.</p>
   <div class="row"><button class="btn gbtn" data-gsignin><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#4285F4" d="M22.5 12.3c0-.8-.1-1.5-.2-2.3H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.8h3.6c2.1-1.9 3.2-4.8 3.2-8.1z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.8c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.9A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7H2.1a11 11 0 0 0 0 10z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7l3.7 2.9C6.7 7.3 9.1 5.4 12 5.4z"/></svg>Continue with Google</button></div>
   <h2 style="margin-top:24px">Or use your email</h2>
   <form class="emailform" id="ef"><label>Email<input id="em" type="email" autocomplete="email" required></label>
    <label>Password<input id="pw" type="password" autocomplete="current-password" minlength="6" required></label>
    <div class="row"><button class="btn" data-esignin>Sign in</button><button class="btn alt" data-esignup>Create account</button><button class="btn link" type="button" data-reset-pw>Forgot password?</button></div></form>`}
  ${SYNC ? '<p style="font-size:14px;color:var(--soft);margin-top:24px">Your own dish photos stay on this phone and are never uploaded. Read the <a href="privacy.html">privacy policy</a>.</p>' : ''}
  <div class="row"><a class="btn alt" href="#about">Back</a></div></div>`;
}
async function accountClick(d, t) {
  if (d.gsignin != null) { const r = await authDo(() => Auth.signInWithGoogle()); if (r && r.user) { toast('Signed in. Syncing your recipes'); signedIn(r.user); } }
  if (d.esignin != null || d.esignup != null) {
    const f = $('#ef'); if (!f.reportValidity()) return;
    const email = $('#em').value.trim(), password = $('#pw').value;
    const r = await authDo(() => d.esignup != null ? Auth.createUserWithEmailAndPassword({ email, password }) : Auth.signInWithEmailAndPassword({ email, password }));
    if (r && r.user) { toast(d.esignup != null ? 'Account created. Syncing your recipes' : 'Signed in. Syncing your recipes'); signedIn(r.user); }
  }
  if (d.resetPw != null) { const email = $('#em').value.trim(); if (!email) { toast('Type your email first'); $('#em').focus(); return; } if (await authDo(() => Auth.sendPasswordResetEmail({ email }))) toast('Check your email for a reset link'); }
  if (d.syncnow != null) { await syncNow(); toast('Synced'); }
  if (d.signout != null) { await syncNow(true); await authDo(() => Auth.signOut()); USER = null; toast('Signed out. Your recipes stay on this phone.'); account(); }
  if (d.delacct === 'ask') { t.dataset.delacct = 'go'; t.textContent = 'Tap again to delete for good'; return; }
  if (d.delacct === 'go') deleteAccount();
}
async function startSync() {
  if (!SYNC) return;
  try {
    Auth.addListener('authStateChange', ch => { const u = ch && ch.user; if ((u && u.uid) !== (USER && USER.uid)) signedIn(u); });
    const { user } = await Auth.getCurrentUser(); if (user) signedIn(user);
  } catch {}
}

/* ---------- router ---------- */
function route() {
  const h = location.hash.slice(1) || 'today';
  if (!h.startsWith('r-')) closeCook();
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === (h.startsWith('r-') ? 'home' : h)));
  updBadge();
  if (h.startsWith('r-')) recipe(h.slice(2));
  else if (h === 'favorites') favorites();
  else if (h === 'grocery') grocery();
  else if (h === 'support' && TIPS) support();
  else if (h === 'about') about();
  else if (h === 'account') account();
  else if (h === 'home') home();
  else if (h === 'planner') planner();
  else if (h === 'links') linksView();
  else if (h === 'wheel') wheel();
  else if (h === 'pdf') pdfView();
  else if (h === 'addrecipe') addRecipe();
  else if (h.startsWith('edit-')) addRecipe(h.slice(5));
  else if (h === 'pantry') pantryView();
  else if (h === 'fridge') fridge();
  else if (h === 'budget') budget();
  else today();
}
window.addEventListener('hashchange', () => { route(); if (!location.hash.startsWith('#r-')) window.scrollTo(0, 0); });

/* Android back button: close cook mode, then go back a screen, then leave the app from the recipe list */
AppP?.addListener('backButton', () => {
  if ($('.cook')) return closeCook();
  const h = location.hash.slice(1) || 'today';
  if (h === 'today') return AppP.exitApp();
  if (['home', 'planner', 'grocery', 'pantry'].includes(h)) { location.hash = '#today'; return; }
  history.length > 1 ? history.back() : (location.hash = '#today');
});
/* coming back to the app: look for new recipes and pull changes made on another phone */
AppP?.addListener('resume', () => { if (R.length) checkMenu(false); if (USER) syncNow(true); });
document.addEventListener('visibilitychange', () => { if (!NATIVE && document.visibilityState === 'visible' && R.length) checkMenu(false); });
if (!TIPS) document.querySelectorAll('[data-nav="support"]').forEach(a => a.remove());

Promise.all([loadPhotos(), startMenu()]).then(() => {
  if (!R.length) { view.innerHTML = '<p class="loading">Could not load recipes.</p>'; return; }
  route();
  checkMenu(false);
  startSync();
});
}
