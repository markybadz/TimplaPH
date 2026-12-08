/* TimplaPH dish illustrations: original SVG art generated per recipe (no external images). */
(function () {
  function hash(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let x = seed || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 10000) / 10000; }; }
  function shade(hex, p) {
    const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const f = p < 0 ? 0 : 255, t = Math.abs(p);
    r = Math.round((f - r) * t + r); g = Math.round((f - g) * t + g); b = Math.round((f - b) * t + b);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }
  const BG = { basics: ['#fde6c8', '#f7c98f'], appetizers: ['#ffe2b8', '#f6b25c'], soups: ['#d9efe0', '#9fd0b0'],
    meat: ['#fbd9c9', '#e9997a'], poultry: ['#fff0c4', '#f5c94e'], seafood: ['#d4ecf5', '#86c2dc'],
    vegetables: ['#e3f1cf', '#a9d27f'], 'rice-noodles': ['#fff3d1', '#f2cf6b'], desserts: ['#efe0fb', '#c7a3ec'] };

  function leaf(cx, cy, rx, ry, rot) {
    return `<g transform="rotate(${rot} ${cx} ${cy})"><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#2f8a4a"/><ellipse cx="${cx}" cy="${cy - 4}" rx="${rx - 8}" ry="${ry - 10}" fill="#3fa35a"/>` +
      `<path d="M${cx - rx + 10} ${cy}H${cx + rx - 10}" stroke="#2a7a40" stroke-width="3"/>` +
      Array.from({ length: 9 }, (_, i) => { const x = cx - rx + 30 + i * (2 * rx - 60) / 8; return `<path d="M${x} ${cy}l18 ${-ry * .7}M${x} ${cy}l18 ${ry * .7}" stroke="#2a7a40" stroke-width="1.5" opacity=".6"/>`; }).join('') + '</g>';
  }
  const shadow = (cx, cy, rx, ry) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#000" opacity=".14"/>`;
  function plateBase(cx, cy, rx, ry) {
    return shadow(cx, cy + 10, rx, ry) + `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#fbfaf6"/><ellipse cx="${cx}" cy="${cy - 2}" rx="${rx - 16}" ry="${ry - 10}" fill="#efece3"/><ellipse cx="${cx}" cy="${cy - 4}" rx="${rx - 20}" ry="${ry - 14}" fill="#f8f6ef"/>`;
  }
  function pile(R, cx, cy, w, h, c, n) {
    let s = '';
    for (let i = 0; i < n; i++) {
      const x = cx + (R() - .5) * w, y = cy + (R() - .5) * h, r = 10 + R() * 14, k = R();
      s += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${r.toFixed(1)}" ry="${(r * .78).toFixed(1)}" fill="${shade(c, k < .3 ? -.25 : k < .6 ? 0 : .18)}"/>` +
        `<ellipse cx="${(x - r * .3).toFixed(1)}" cy="${(y - r * .3).toFixed(1)}" rx="${(r * .35).toFixed(1)}" ry="${(r * .2).toFixed(1)}" fill="#fff" opacity=".22"/>`;
    }
    return s;
  }
  function garnish(R, cx, cy, w, h, n, col) {
    let s = '';
    for (let i = 0; i < n; i++) { const x = cx + (R() - .5) * w, y = cy + (R() - .5) * h; s += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="7" height="4" rx="2" fill="${col || (R() > .5 ? '#3d9a3d' : '#6cc04a')}" transform="rotate(${(R() * 180) | 0} ${x.toFixed(1)} ${y.toFixed(1)})"/>`; }
    return s;
  }
  const steam = (x, y) => [0, 1, 2].map(i => `<path class="steam" d="M${x + i * 26} ${y}c-10-12 10-20 0-32s10-18 0-28" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7" style="animation-delay:${i * .6}s"/>`).join('');
  const rice = (cx, cy) => `<ellipse cx="${cx}" cy="${cy}" rx="52" ry="30" fill="#fff"/><ellipse cx="${cx - 6}" cy="${cy - 8}" rx="36" ry="18" fill="#fff" stroke="#ece6d6"/>` +
    Array.from({ length: 14 }, (_, i) => `<ellipse cx="${cx - 34 + (i * 37) % 68}" cy="${cy - 14 + (i * 13) % 28}" rx="4" ry="2" fill="#eee7d4"/>`).join('');

  const shapes = {
    plate(r, c, R) { return leaf(200, 158, 175, 66, -6) + plateBase(200, 150, 150, 80) + rice(140, 146) + pile(R, 238, 146, 90, 50, c, 12) + garnish(R, 240, 140, 90, 40, 6); },
    bowl(r, c, R) {
      const bowl = '#2f6db0';
      return leaf(200, 176, 170, 56, 4) + shadow(200, 214, 128, 22) +
        `<path d="M78 128a122 96 0 0 0 244 0z" fill="${bowl}"/><path d="M78 128a122 96 0 0 0 244 0" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="2 14" opacity=".6"/>` +
        `<ellipse cx="200" cy="128" rx="122" ry="40" fill="#f6f3ea"/><ellipse cx="200" cy="131" rx="110" ry="32" fill="${c}"/>` +
        pile(R, 200, 128, 150, 28, shade(c, -.2), 7) + garnish(R, 200, 128, 170, 30, 10) + steam(170, 78);
    },
    skewer(r, c, R) {
      let s = leaf(200, 156, 175, 66, -4) + plateBase(200, 150, 150, 78);
      for (let k = 0; k < 3; k++) {
        const y = 118 + k * 28; s += `<path d="M70 ${y + 18}L330 ${y - 12}" stroke="#c9a56b" stroke-width="5" stroke-linecap="round"/>`;
        for (let j = 0; j < 5; j++) { const x = 110 + j * 40, yy = y + 12 - j * 4.6; s += `<rect x="${x - 15}" y="${yy - 13}" width="30" height="26" rx="9" fill="${shade(c, R() * .2 - .1)}"/><path d="M${x - 10} ${yy - 4}l20-6M${x - 10} ${yy + 6}l20-6" stroke="${shade(c, -.5)}" stroke-width="3" opacity=".7"/>`; }
      }
      return s;
    },
    rolls(r, c, R) {
      let s = leaf(200, 156, 175, 66, 3) + plateBase(200, 150, 150, 78);
      for (let k = 0; k < 6; k++) { const x = 105 + (k % 3) * 64, y = 120 + (k > 2 ? 42 : 0); s += `<g transform="rotate(-18 ${x} ${y})"><rect x="${x - 34}" y="${y - 13}" width="76" height="26" rx="13" fill="${c}"/><rect x="${x - 28}" y="${y - 9}" width="60" height="6" rx="3" fill="#fff" opacity=".3"/><ellipse cx="${x + 40}" cy="${y}" rx="6" ry="12" fill="${shade(c, -.25)}"/></g>`; }
      return s + `<ellipse cx="300" cy="172" rx="32" ry="14" fill="#fff"/><ellipse cx="300" cy="170" rx="25" ry="9" fill="#d8442a"/>`;
    },
    glass(r, c, R) {
      return shadow(200, 226, 70, 12) + `<path d="M150 50h100l-12 172h-76z" fill="#ffffff" opacity=".55"/>` +
        `<path d="M156 150h88l-6 72h-76z" fill="${c}"/><path d="M152 102h96l-4 48h-88z" fill="${shade(c, .45)}"/>` +
        pile(R, 200, 186, 60, 40, shade(c, -.2), 6) +
        Array.from({ length: 7 }, (_, i) => `<rect x="${158 + (i * 23) % 76}" y="${62 + (i * 11) % 40}" width="18" height="16" rx="4" fill="#fff" opacity=".85" transform="rotate(${i * 25} ${167 + (i * 23) % 76} ${70 + (i * 11) % 40})"/>`).join('') +
        `<path d="M232 30l-22 120" stroke="#e8442f" stroke-width="8" stroke-linecap="round"/><path d="M150 50h100" stroke="#fff" stroke-width="4"/>` +
        `<circle cx="300" cy="80" r="16" fill="#f4b41a"/><circle cx="96" cy="190" r="12" fill="${shade(c, .2)}"/>`;
    },
    flan(r, c, R) {
      return leaf(200, 160, 170, 60, -3) + plateBase(200, 156, 140, 70) +
        `<path d="M110 150v-38a90 30 0 0 1 180 0v38a90 30 0 0 1-180 0z" fill="${c}"/><ellipse cx="200" cy="112" rx="90" ry="30" fill="${shade(c, -.35)}"/>` +
        `<ellipse cx="176" cy="104" rx="38" ry="8" fill="#fff" opacity=".3"/><path d="M118 140c20 10 40 12 60 10" stroke="${shade(c, .3)}" stroke-width="4" fill="none" opacity=".6"/>`;
    },
    leaf(r, c, R) {
      let s = leaf(200, 150, 180, 80, -8);
      for (let k = 0; k < 3; k++) { const x = 120 + k * 80, y = 140 + (k % 2) * 14; s += shadow(x, y + 24, 36, 8) + `<rect x="${x - 34}" y="${y - 26}" width="68" height="50" rx="22" fill="${c}"/><rect x="${x - 26}" y="${y - 20}" width="52" height="12" rx="6" fill="#fff" opacity=".28"/>` + `<ellipse cx="${x}" cy="${y - 4}" rx="12" ry="6" fill="#f6d36b" opacity=".9"/>`; }
      return s + garnish(R, 200, 120, 220, 30, 10, '#fff');
    },
    noodles(r, c, R) {
      let s = leaf(200, 156, 175, 66, 5) + plateBase(200, 150, 150, 78);
      for (let k = 0; k < 16; k++) { const y = 118 + k * 4, x = 110 + R() * 20; s += `<path d="M${x} ${y}c30 ${-14} 40 ${14} 70 0s40 ${-14} 70 0s30 ${14} 40 4" stroke="${shade(c, R() * .3 - .1)}" stroke-width="5" fill="none" stroke-linecap="round"/>`; }
      return s + pile(R, 210, 132, 120, 30, '#e8836a', 5) + garnish(R, 200, 130, 140, 40, 10) + `<circle cx="300" cy="120" r="12" fill="#a8d04a"/><circle cx="300" cy="120" r="7" fill="#d9ef8a"/>`;
    },
    fish(r, c, R) {
      return leaf(200, 156, 180, 64, -3) + shadow(200, 168, 150, 40) + `<ellipse cx="200" cy="152" rx="160" ry="62" fill="#fbfaf6"/>` +
        `<path d="M90 150c40-50 150-56 200-6c-50 46-160 50-200 6z" fill="${c}"/><path d="M286 146l44-30v66z" fill="${shade(c, -.2)}"/>` +
        `<circle cx="116" cy="140" r="7" fill="#fff"/><circle cx="116" cy="140" r="3.5" fill="#222"/>` +
        Array.from({ length: 5 }, (_, i) => `<path d="M${150 + i * 26} 124c8 12 8 30 0 46" stroke="${shade(c, -.3)}" stroke-width="3" fill="none" opacity=".6"/>`).join('') +
        garnish(R, 200, 150, 200, 60, 12, '#e8442f') + garnish(R, 200, 150, 200, 60, 8);
    },
    dip(r, c, R) {
      const cols = [c, '#e8b53a', '#7a3b1e'];
      return leaf(200, 162, 175, 60, 4) + cols.map((k, i) => { const x = 110 + i * 90, y = 140 + (i % 2) * 18; return shadow(x, y + 22, 40, 9) + `<ellipse cx="${x}" cy="${y}" rx="42" ry="24" fill="#fff"/><ellipse cx="${x}" cy="${y + 2}" rx="32" ry="15" fill="${k}"/><ellipse cx="${x - 10}" cy="${y - 2}" rx="10" ry="4" fill="#fff" opacity=".35"/>`; }).join('') + garnish(R, 200, 150, 240, 50, 8, '#f3efe0');
    },
    sizzle(r, c, R) {
      return `<rect x="40" y="96" width="320" height="140" rx="22" fill="#8a5a2b"/><rect x="40" y="96" width="320" height="16" rx="8" fill="#a8743c"/>` +
        `<ellipse cx="200" cy="150" rx="140" ry="62" fill="#222"/><ellipse cx="200" cy="146" rx="124" ry="52" fill="#333"/>` +
        pile(R, 200, 146, 200, 60, c, 26) + garnish(R, 200, 146, 200, 60, 12, '#f3e2c2') + garnish(R, 200, 146, 200, 60, 8, '#d93a2a') +
        `<ellipse cx="206" cy="140" rx="30" ry="20" fill="#fff"/><circle cx="206" cy="138" r="11" fill="#f4b41a"/>` + steam(150, 80);
    }
  };

  window.dishArt = function (r, cls) {
    const R = rng(hash(r.id)); const [a, b] = BG[r.cat] || BG.basics; const id = 'g' + (hash(r.id) % 1e6);
    const dots = Array.from({ length: 18 }, () => `<circle cx="${(R() * 400) | 0}" cy="${(R() * 260) | 0}" r="${(2 + R() * 4).toFixed(1)}" fill="#fff" opacity=".35"/>`).join('');
    const body = (shapes[r.art] || shapes.plate)(r, r.color || '#c8742a', R);
    return `<svg class="${cls || 'art'}" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Illustration of ${r.name.replace(/[<&"]/g, '')}">` +
      `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>` +
      `<rect width="400" height="260" fill="url(#${id})"/>${dots}${body}</svg>`;
  };
  window.catArt = function (cat) {
    const sample = { basics: 'dip', appetizers: 'rolls', soups: 'bowl', meat: 'skewer', poultry: 'plate', seafood: 'fish', vegetables: 'plate', 'rice-noodles': 'noodles', desserts: 'glass' };
    const color = { basics: '#c94a22', appetizers: '#d4892b', soups: '#e0c47a', meat: '#8a3a1e', poultry: '#c8742a', seafood: '#e07a4a', vegetables: '#5e8a3a', 'rice-noodles': '#e3b85a', desserts: '#8a5cc0' };
    return window.dishArt({ id: 'cat-' + cat, cat, art: sample[cat], color: color[cat], name: cat }, 'catart');
  };
})();
