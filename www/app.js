{
/* ---------- state ---------- */
const CATS = [
  ['all', 'All dishes'], ['meat', 'Pork & Beef'], ['poultry', 'Chicken'], ['seafood', 'Seafood'], ['soups', 'Soups'],
  ['vegetables', 'Gulay'], ['rice-noodles', 'Rice & Pancit'], ['appetizers', 'Merienda & Pica-pica'], ['desserts', 'Desserts & Drinks'], ['basics', 'Sawsawan & Basics']];
const MEALS = [['breakfast', 'Almusal'], ['lunch', 'Tanghalian'], ['dinner', 'Hapunan'], ['merienda', 'Merienda'], ['pulutan', 'Pulutan'], ['party', 'Handaan'], ['holiday', 'Pasko & Fiesta'], ['drinks', 'Drinks']];
const QUICK = [['quick', 'Under 30 min'], ['spicy', 'Maanghang'], ['web', 'New from the web']];
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('tp-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('tp-' + k, JSON.stringify(v)); return true; } catch { return false; } }
};
let R = [], byId = {};
const S = { cat: store.get('cat', 'all'), meal: '', quick: '', q: '', sort: 'az', favs: new Set(store.get('favs', [])), scale: {}, checks: {}, done: {} };
const view = $('#view');

/* ---------- helpers ---------- */
const total = r => (r.prep || 0) + (r.cook || 0);
const mins = m => m >= 60 ? `${Math.floor(m / 60)} hr${m % 60 ? ' ' + (m % 60) + ' min' : ''}` : `${m} min`;
const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const photo = id => store.get('photo-' + id, null);
let PH = {};
const imgOf = (r, cls) => { const p = photo(r.id) || (PH[r.id] && 'img/dishes/' + PH[r.id].file); return p ? `<img class="photo" src="${esc(p)}" alt="Photo of ${esc(r.name)}" loading="lazy" onerror="this.outerHTML=dishArt(byIdG['${r.id}'],'${cls || 'art'}')">` : dishArt(r, cls || 'art'); };
const photoCredit = r => { const c = PH[r.id]; if (!c || photo(r.id)) return ''; return `<p class="credit">Photo: <a href="${esc(c.page)}" target="_blank" rel="noopener">${esc(c.title)}</a> by ${esc(c.author)}, ${c.licenseUrl ? `<a href="${esc(c.licenseUrl)}" target="_blank" rel="noopener">${esc(c.license)}</a>` : esc(c.license)}, via ${esc(c.via || 'Wikimedia Commons')}. Photos show the dish in general and may differ from this recipe.</p>`; };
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

/* ---------- views ---------- */
function filtered() {
  const q = norm(S.q.trim());
  let list = R.filter(r => (S.cat === 'all' || r.cat === S.cat) && (!S.meal || r.meals.includes(S.meal)) &&
    (!S.quick || (S.quick === 'quick' ? total(r) <= 30 && !r.wait : S.quick === 'spicy' ? r.spicy || /chil|sili|labuyo/i.test(r.ing.join(' ')) : r.src.length)) &&
    (!q || q.split(/\s+/).every(w => norm([r.name, r.local, r.region, r.intro, r.ing.join(' ')].join(' ')).includes(w))));
  if (S.sort === 'quick') list.sort((a, b) => total(a) - total(b));
  else if (S.sort === 'cat') list.sort((a, b) => a.cat.localeCompare(b.cat) || a.name.localeCompare(b.name));
  else list.sort((a, b) => a.name.localeCompare(b.name));
  return list;
}
function card(r) {
  return `<a class="card" href="#r-${r.id}">${imgOf(r)}
    ${r.src.length ? '<span class="badge web">Web pick</span>' : r.region ? `<span class="badge">${esc(r.region)}</span>` : ''}
    <button class="fav ${S.favs.has(r.id) ? 'on' : ''}" data-fav="${r.id}" aria-label="Save ${esc(r.name)}">${heart()}</button>
    <div class="body"><h3>${esc(r.name)}</h3>${r.local && r.local !== r.name ? `<div class="local">${esc(r.local)}</div>` : ''}
    <div class="meta"><span>${mins(total(r))}${r.wait ? ' + ' + esc(r.wait) : ''}</span><span>Serves ${esc(r.servesText)}</span></div></div></a>`;
}
const CAT_PICK = { all: 'kare-kare', meat: 'lechon-kawali', poultry: 'chicken-adobo', seafood: 'daing-na-bangus', soups: 'sinigang-na-baboy', vegetables: 'pinakbet', 'rice-noodles': 'pancit-luglug', appetizers: 'lumpiang-shanghai', desserts: 'halo-halo', basics: 'achara' };
function catImg(k) {
  const want = CAT_PICK[k], r = (PH[want] && byId[want]) || R.find(x => (k === 'all' || x.cat === k) && PH[x.id]);
  return r ? `<img class="catart" src="img/dishes/${esc(PH[r.id].file)}" alt="" loading="lazy" style="object-fit:cover">` : (k === 'all' ? dishArt({ id: 'all', cat: 'poultry', art: 'plate', color: '#5a3a22', name: 'all' }, 'catart') : catArt(k));
}
function dishOfDay() { const d = new Date(); const n = d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate(); const main = R.filter(r => r.cat !== 'basics' && PH[r.id]).length ? R.filter(r => r.cat !== 'basics' && PH[r.id]) : R.filter(r => r.cat !== 'basics'); return main[n % main.length]; }

function home() {
  const pick = dishOfDay();
  view.innerHTML = `
  <section class="hero"><div>
    <h1>Lutong-bahay, <em>made easy.</em></h1>
    <p>${R.length} Filipino recipes, from adobo to halo-halo, with step timers, servings you can scale and tips from a very hungry home cook.</p>
    <form class="search" id="sf" role="search"><input id="q" type="search" placeholder="Search adobo, sinigang, ube…" value="${esc(S.q)}" aria-label="Search recipes"><button>Hanapin</button></form>
    <div class="stats"><span>${R.filter(r => !r.src.length).length} from the cookbook</span><span>${R.filter(r => r.src.length).length} web picks</span><span>${S.favs.size} saved</span></div>
  </div><a class="heroart" href="#r-${pick.id}">${imgOf(pick)}<span>Ulam of the day: ${esc(pick.name)}</span></a></section>
  <section class="band">
    <div class="cats" role="list">${CATS.map(([k, l]) => `<button class="cat ${S.cat === k ? 'on' : ''}" data-cat="${k}" role="listitem">${catImg(k)}${esc(l)}</button>`).join('')}</div>
    <div class="chips">${MEALS.map(([k, l]) => `<button class="chip ${S.meal === k ? 'on' : ''}" data-meal="${k}">${l}</button>`).join('')}${QUICK.map(([k, l]) => `<button class="chip ${S.quick === k ? 'on' : ''}" data-quick="${k}">${l}</button>`).join('')}</div>
    <div class="sortrow"><h2 id="count"></h2><select id="sort" aria-label="Sort recipes"><option value="az">A to Z</option><option value="quick">Quickest first</option><option value="cat">By category</option></select></div>
    <div class="grid" id="grid"></div>
    <a class="tipcta" href="#support">${cupSvg()}<span><b>Enjoying TimplaPH?</b>Treat the dev to a kape. Every tip keeps the recipes coming.</span></a>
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
  const steps = r.steps.map((s, i) => `<li class="${done.has(i) ? 'done' : ''}"><div><div data-step="${i}">${esc(s)}</div>${durations(s).map(sec => `<button class="tbtn" data-timer="${sec}" data-label="${esc(r.name)}: step ${i + 1}">Start ${mins(sec / 60)} timer</button>`).join('')}</div></li>`).join('');
  view.innerHTML = `
  <div class="rhero">${imgOf(r, 'art')}
    <a class="pill back" href="#home" aria-label="Back to recipes">← Recipes</a>
    <div class="rtools"><label class="pill" for="ph">${photo(id) ? 'Change photo' : 'Add your photo'}</label><input id="ph" type="file" accept="image/*" hidden>
      ${photo(id) ? '<button class="pill" data-rmphoto>Remove photo</button>' : ''}
      <button class="pill ${S.favs.has(id) ? 'on' : ''}" data-fav="${id}">${S.favs.has(id) ? 'Saved' : 'Save'}</button></div></div>
  <div class="rhead"><div class="rcard">
    <h1>${esc(r.name)}</h1>${r.local && r.local !== r.name ? `<div class="local">${esc(r.local)}${r.region ? ' · ' + esc(r.region) : ''}</div>` : r.region ? `<div class="local">${esc(r.region)}</div>` : ''}
    <p class="intro">${esc(r.intro)}</p>
    <div class="facts"><div class="fact"><b>${mins(r.prep || 0)}</b><span>Prep</span></div><div class="fact"><b>${r.cook ? mins(r.cook) : 'No cook'}</b><span>Cook</span></div>
      ${r.wait ? `<div class="fact"><b style="white-space:normal;font-size:16px">${esc(r.wait)}</b><span>Plan ahead</span></div>` : ''}<div class="fact"><b>${esc(k === 1 ? r.servesText : servings)}</b><span>Serves</span></div></div>
    <button class="cookbtn" data-cook>Start cook mode</button>
  </div></div>
  <div class="cols">
    <section class="panel"><h2>Sangkap <span class="scale"><button data-sc="-1" aria-label="Fewer servings">−</button><output>${k === 1 ? '1×' : (Math.round(k * 100) / 100) + '×'}</output><button data-sc="1" aria-label="More servings">+</button></span></h2>
      <ul class="ing">${ing}</ul><button class="addg" data-grocery>Add to grocery list</button></section>
    <section class="panel"><h2>Paraan ng pagluluto</h2><ol class="steps">${steps}</ol>
      ${r.tip ? `<div class="tip"><b>Kitchen tip</b><br>${esc(r.tip)}</div>` : ''}
      ${r.pairs.length ? `<h3 style="margin-top:18px">Goes well with</h3><div class="pairs">${r.pairs.map(p => `<a class="chip" href="#r-${p}">${esc(byId[p].name)}</a>`).join('')}</div>` : ''}
      <p class="credit">${r.src.length ? 'Recipe researched from: ' + r.src.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0])}</a>`).join(', ') + '. Method rewritten in our own words.' : 'Ingredients adapted from <i>The Filipino Cookbook</i> by Miki Garcia (Tuttle Publishing). Method, intro and tips written in our own words.'}</p>
      ${photoCredit(r)}
      <a class="tipcta" href="#support">${cupSvg()}<span><b>Masarap ba?</b>If this hit the spot, buy the dev a coffee.</span></a>
    </section></div>`;
  window.scrollTo(0, 0);
}
function cupSvg() { return `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="23" fill="#f4b41a"/><path d="M12 18h20v9a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8z" fill="#fff"/><path d="M32 21h3a3.5 3.5 0 0 1 0 7h-3" stroke="#fff" stroke-width="3" fill="none"/><path d="M18 9c0 3 3 3 3 6M24 9c0 3 3 3 3 6" stroke="#7a3b1e" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>`; }

function favorites() {
  const list = R.filter(r => S.favs.has(r.id));
  view.innerHTML = `<div class="page" style="max-width:1240px"><h1>Saved recipes</h1>
   ${list.length ? `<div class="grid">${list.map(card).join('')}</div>` : `<div class="empty"><h3>Wala pang naka-save</h3>Tap the heart on any dish to keep it here for later.<div class="row" style="justify-content:center"><a class="btn" href="#home">Browse recipes</a></div></div>`}</div>`;
}
function grocery() {
  const g = store.get('grocery', []);
  view.innerHTML = `<div class="page"><h1>Grocery list</h1><p>Your palengke list. Add ingredients from any recipe, then tick them off while you shop.</p>
  ${g.length ? `<ul class="glist">${g.map((it, i) => `<li class="${it.done ? 'done' : ''}"><input type="checkbox" data-g="${i}" ${it.done ? 'checked' : ''} id="g${i}" style="width:22px;height:22px;accent-color:#1d5c38"><label for="g${i}"><span>${esc(it.t)}</span><small>${esc(it.from)}</small></label><button data-gdel="${i}" aria-label="Remove">×</button></li>`).join('')}</ul>
   <div class="row"><button class="btn" data-gcopy>Copy list</button><button class="btn alt" data-gclear>Clear ticked items</button><button class="btn alt" data-gall>Clear all</button></div>` :
   `<div class="empty"><h3>Empty basket</h3>Open a recipe and tap “Add to grocery list”.</div>`}</div>`;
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
  <ul class="ol"><li>${R.filter(r => !r.src.length).length} recipes are adapted from the ingredient lists in <i>The Filipino Cookbook: 85 Homestyle Recipes to Delight Your Family and Friends</i> by Miki Garcia (Tuttle Publishing). Buy the book for the full original text and photography.</li>
  <li>${R.filter(r => r.src.length).length} extra dishes (marked “Web pick”) were researched from Filipino food sites and references such as Panlasang Pinoy, Kawaling Pinoy, Foxy Folksy and Wikipedia; each recipe links its sources.</li>
  <li>All intros, methods and tips are written in our own words.</li>
  <li>${Object.keys(PH).length} dish photos are freely licensed images from Wikimedia Commons and Openverse (CC0, public domain, CC BY or CC BY-SA); each recipe credits its photographer and license. Photos show the dish in general and may differ from the recipe. You can add your own photo to any recipe.</li></ul>
  <h2 style="margin-top:18px">Your data</h2><p>Saved recipes, grocery list and photos stay on this device only. Read the full <a href="privacy.html">privacy policy</a>.</p>
  <div class="row"><a class="btn" href="#support">Tip the dev</a><a class="btn alt" href="#home">Back to recipes</a></div>
  <p class="ver">TimplaPH version ${esc(window.APP_VERSION || '1.0.0')}</p></div>`;
}
function notFound() { view.innerHTML = `<div class="empty"><h3>Recipe not found</h3><a class="btn" href="#home">Back to recipes</a></div>`; }

/* ---------- cook mode ---------- */
let wake = null;
function cookMode(id, i = 0) {
  const r = byId[id]; let el = $('.cook'); if (!el) { el = document.createElement('div'); el.className = 'cook'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Cook mode'); document.body.append(el); }
  try { navigator.wakeLock?.request('screen').then(w => wake = w).catch(() => {}); } catch {}
  const s = r.steps[i];
  el.innerHTML = `<div class="ct"><h2>${esc(r.name)}</h2><button class="pill" data-cookclose>Close</button></div>
   <div class="bar"><i style="width:${((i + 1) / r.steps.length) * 100}%"></i></div>
   <div class="cs"><div class="num">Step ${i + 1} of ${r.steps.length}</div><p>${esc(s)}</p><div>${durations(s).map(sec => `<button class="tbtn" data-timer="${sec}" data-label="${esc(r.name)}: step ${i + 1}">Start ${mins(sec / 60)} timer</button>`).join('')}</div></div>
   <div class="cn"><button class="prev" data-cstep="${i - 1}" ${i ? '' : 'disabled'}>Back</button><button class="next" data-cstep="${i + 1 < r.steps.length ? i + 1 : 'end'}">${i + 1 < r.steps.length ? 'Next step' : 'Kain na! Done'}</button></div>`;
  el.dataset.id = id;
}
function closeCook() { $('.cook')?.remove(); try { wake?.release(); } catch {} wake = null; }

/* ---------- timers ---------- */
const T = []; let ac = null;
function beep() {
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); [0, .35, .7].forEach(t => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ac.destination); g.gain.setValueAtTime(.25, ac.currentTime + t); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + t + .3); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + .3); }); } catch {}
  try { navigator.vibrate?.([300, 150, 300]); } catch {}
}
function addTimer(sec, label) { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume?.(); } catch {} T.push({ id: Date.now() + Math.random(), end: Date.now() + sec * 1000, label, rang: false }); drawTimers(); toast(`Timer set: ${mins(sec / 60)}`); }
function drawTimers() {
  const now = Date.now();
  $('#timers').innerHTML = T.map(t => { const left = Math.max(0, Math.round((t.end - now) / 1000)); const mm = String(Math.floor(left / 60)).padStart(2, '0'), ss = String(left % 60).padStart(2, '0');
    return `<div class="timer ${left === 0 ? 'ring' : ''}"><div><time>${left === 0 ? 'Done!' : mm + ':' + ss}</time><small>${esc(t.label)}</small></div>${left ? `<button data-tadd="${t.id}" aria-label="Add one minute">+1</button>` : ''}<button data-tdel="${t.id}" aria-label="Dismiss timer">×</button></div>`; }).join('');
}
setInterval(() => { if (!T.length) return; const now = Date.now(); T.forEach(t => { if (!t.rang && t.end <= now) { t.rang = true; beep(); } else if (t.rang && (now - t.end) % 4000 < 500) beep(); }); drawTimers(); }, 500);

/* ---------- photos ---------- */
function savePhoto(id, file) {
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => { const max = 900, k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    if (store.set('photo-' + id, c.toDataURL('image/jpeg', .78))) { toast('Photo saved'); route(); } else toast('Not enough storage for this photo'); };
  img.onerror = () => toast('Could not read that image'); img.src = url;
}

/* ---------- events ---------- */
function toggleFav(id) { S.favs.has(id) ? S.favs.delete(id) : S.favs.add(id); store.set('favs', [...S.favs]); }
document.addEventListener('click', e => {
  const t = e.target.closest('button,a'); if (!t) return; const d = t.dataset;
  if (d.fav) { e.preventDefault(); toggleFav(d.fav); location.hash.startsWith('#r-') ? route() : (t.classList.toggle('on'), location.hash === '#favorites' && favorites()); return; }
  if (d.cat) { S.cat = d.cat; store.set('cat', S.cat); document.querySelectorAll('.cat').forEach(b => b.classList.toggle('on', b === t)); renderGrid(); }
  if (d.meal != null) { S.meal = S.meal === d.meal ? '' : d.meal; document.querySelectorAll('[data-meal]').forEach(b => b.classList.toggle('on', b.dataset.meal === S.meal)); renderGrid(); }
  if (d.quick != null) { S.quick = S.quick === d.quick ? '' : d.quick; document.querySelectorAll('[data-quick]').forEach(b => b.classList.toggle('on', b.dataset.quick === S.quick)); renderGrid(); }
  if (d.clear != null) { S.cat = 'all'; S.meal = S.quick = S.q = ''; home(); }
  const id = location.hash.slice(3);
  if (d.sc) { const steps = [.5, 1, 1.5, 2, 3, 4], cur = S.scale[id] || 1; const i = steps.indexOf(cur) + +d.sc; if (i >= 0 && i < steps.length) { S.scale[id] = steps[i]; route(); } }
  if (d.timer) addTimer(+d.timer, d.label);
  if (d.tdel) { T.splice(T.findIndex(x => String(x.id) === d.tdel), 1); drawTimers(); }
  if (d.tadd) { const x = T.find(x => String(x.id) === d.tadd); if (x) x.end += 60000; drawTimers(); }
  if (d.cook != null) cookMode(id);
  if (d.cookclose != null) closeCook();
  if (d.cstep != null) { const cid = $('.cook').dataset.id; d.cstep === 'end' ? (closeCook(), toast('Kain na! Enjoy your meal')) : cookMode(cid, +d.cstep); }
  if (d.rmphoto != null) { try { localStorage.removeItem('tp-photo-' + id); } catch {} route(); }
  if (d.grocery != null) { const r = byId[id], k = S.scale[id] || 1, g = store.get('grocery', []); r.ing.filter(l => !l.startsWith('## ')).forEach(l => { const { q, rest } = scaleLine(l, k); g.push({ t: (q ? q + ' ' : '') + rest.trim(), from: r.name, done: false }); }); store.set('grocery', g); toast('Added to your grocery list'); }
  const g = store.get('grocery', []);
  if (d.gdel) { g.splice(+d.gdel, 1); store.set('grocery', g); grocery(); }
  if (d.gclear != null) { store.set('grocery', g.filter(x => !x.done)); grocery(); }
  if (d.gall != null) { store.set('grocery', []); grocery(); }
  if (d.gcopy != null) { const txt = g.filter(x => !x.done).map(x => '• ' + x.t).join('\n'); navigator.clipboard?.writeText(txt).then(() => toast('List copied'), () => toast('Copy not allowed here')); }
});
document.addEventListener('change', e => {
  const t = e.target, id = location.hash.slice(3);
  if (t.dataset.ing) { const s = S.checks[id]; t.checked ? s.add(+t.dataset.ing) : s.delete(+t.dataset.ing); t.closest('li').classList.toggle('done', t.checked); }
  if (t.dataset.g) { const g = store.get('grocery', []); g[+t.dataset.g].done = t.checked; store.set('grocery', g); t.closest('li').classList.toggle('done', t.checked); }
  if (t.id === 'sort') { S.sort = t.value; renderGrid(); }
  if (t.id === 'ph' && t.files[0]) savePhoto(id, t.files[0]);
});
document.addEventListener('input', e => { if (e.target.id === 'q') { S.q = e.target.value; renderGrid(); } });
document.addEventListener('submit', e => { e.preventDefault(); $('#grid')?.scrollIntoView({ behavior: 'smooth' }); $('#q')?.blur(); });
document.addEventListener('keydown', e => { const c = $('.cook'); if (!c) return; if (e.key === 'Escape') closeCook(); if (e.key === 'ArrowRight') c.querySelector('.next')?.click(); if (e.key === 'ArrowLeft') c.querySelector('.prev:not([disabled])')?.click(); });

/* ---------- router ---------- */
function route() {
  const h = location.hash.slice(1) || 'home';
  if (!h.startsWith('r-')) closeCook();
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === (h.startsWith('r-') ? 'home' : h)));
  if (h.startsWith('r-')) recipe(h.slice(2));
  else if (h === 'favorites') favorites();
  else if (h === 'grocery') grocery();
  else if (h === 'support') support();
  else if (h === 'about') about();
  else home();
}
window.addEventListener('hashchange', () => { route(); if (!location.hash.startsWith('#r-')) window.scrollTo(0, 0); });

Promise.all([
  fetch('recipes.json').then(res => res.json()).catch(() => window.RECIPES || []),
  fetch('img/dishes/credits.json').then(res => res.ok ? res.json() : {}).catch(() => ({}))
]).then(([data, ph]) => {
  R = data; PH = ph || {}; R.forEach(r => byId[r.id] = r); window.byIdG = byId;
  if (!R.length) { view.innerHTML = '<p class="loading">Could not load recipes.</p>'; return; }
  route();
});
}
