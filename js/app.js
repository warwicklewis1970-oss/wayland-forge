/* Wayland Forge — text-on-path badge maker with true vector export. */
'use strict';
(() => {
const FONTS = [
  ['Cinzel', 'Cinzelwght.ttf', 'Classic'], ['Playfair Display', 'PlayfairDisplaywght.ttf', 'Classic'], ['Oswald', 'Oswaldwght.ttf', 'Classic'],
  ['Bebas Neue', 'BebasNeue-Regular.ttf', 'Classic'], ['Alfa Slab One', 'AlfaSlabOne-Regular.ttf', 'Classic'], ['Rye', 'Rye-Regular.ttf', 'Classic'],
  ['Pirata One', 'PirataOne-Regular.ttf', 'Classic'], ['Metal Mania', 'MetalMania-Regular.ttf', 'Classic'],
  ['Mountains of Christmas', 'MountainsofChristmas-Bold-sub.ttf', 'Festive'], ['Berkshire Swash', 'BerkshireSwash-Regular-sub.ttf', 'Festive'], ['Emilys Candy', 'EmilysCandy-Regular-sub.ttf', 'Festive'],
  ['Great Vibes', 'GreatVibes-Regular-sub.ttf', 'Script & soft', 1], ['Dancing Script', 'DancingScript-sub.ttf', 'Script & soft', 1], ['Pacifico', 'Pacifico-Regular-sub.ttf', 'Script & soft', 1],
  ['Lobster', 'Lobster-Regular-sub.ttf', 'Script & soft', 1], ['Fredoka', 'Fredoka-sub.ttf', 'Script & soft']
];
const SCRIPT = new Set(FONTS.filter(f => f[3]).map(f => f[0]));
const C = 500, ART = 1000, STORE = 'wayland-forge-project-v1';
const fonts = {};
// Google Drive sync: OAuth client ID (Google Cloud console > Credentials > OAuth client, type Web application).
const GOOGLE_CLIENT_ID = '691597600502-ldoveuit86b5c0j5gfhhnrq1ok5a35cg.apps.googleusercontent.com';
const $ = id => document.getElementById(id);
const f2 = n => Math.round(n * 100) / 100;
const uid = () => Math.random().toString(36).slice(2, 9);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// ---------- state ----------
const newLayer = (text, side) => ({ id: uid(), text, font: 'Cinzel', size: 70, color: '#1b1b1b', side, ring: 'between', offset: 0, spacing: 4, lift: 0, style: 'fill', letters: {} });
const baseDefaults = () => ({ shape: 'circle', rx: 400, ry: 400, sides: 6, points: 5, innerRatio: 0.55, dip: 0.45, corner: 14, smooth: 80, gap: 120, width: 8, stroke: '#1b1b1b', outer: true, inner: true, fillOn: false, fill: '#f4ede0', fillAbove: false });
const newShape = (name, base) => ({ id: uid(), name, visible: true, x: 0, y: 0, scale: 1, rot: 0, base: Object.assign(baseDefaults(), base || {}) });
const defaults = () => { const d = defaults0(); d.layers.forEach(l => { l.shape = d.shapes[0].id; }); return d; };
const defaults0 = () => ({
  bg: 'transparent', bgColor: '#ffffff',
  shapes: [newShape('Layer 1')],
  layers: [newLayer('WAYLAND FORGE', 'top'), newLayer('EST. 2026', 'bottom')],
  ornaments: [{ id: uid(), type: 'star', x: 160, y: 500, r: 22, rot: 0, color: '#1b1b1b' }, { id: uid(), type: 'star', x: 840, y: 500, r: 22, rot: 0, color: '#1b1b1b' }],
  images: [], laser: {}, hole: { on: false, x: 500, y: 150, d: 4 },
  swatches: ['#1b1b1b', '#ffffff', '#e0a043', '#8b1e1e', '#1e4d8b', '#2f6b3a']
});
let S = defaults();
let sel = { layer: S.layers[0].id, shape: S.shapes[0].id, letters: [], orn: null, img: false };
let mode = { multi: false, pan: false };
const hist = { stack: [], i: -1 };

const curLayer = () => S.layers.find(l => l.id === sel.layer) || null;
// shape layers: each has its own base (shape settings) + position/scale/rotation; text layers belong to one shape
let CUR = null; // shape being drawn right now (null = the active one)
const curShape = () => S.shapes.find(s => s.id === sel.shape) || S.shapes[0];
const SB = () => (CUR || curShape()).base;
const shapeOf = L => S.shapes.find(s => s.id === L.shape) || S.shapes[0];
const withShape = (sh, fn) => { const p = CUR; CUR = sh; try { return fn(); } finally { CUR = p; } };
const shTr = sh => { const k = sh.scale || 1; if (!sh.x && !sh.y && !sh.rot && k === 1) return ''; return `translate(${f2(sh.x)} ${f2(sh.y)}) rotate(${f2(sh.rot)} ${C} ${C}) translate(${f2(C * (1 - k))} ${f2(C * (1 - k))}) scale(${k})`; };
const shPt = (sh, x, y) => { const k = sh.scale || 1, a = (sh.rot || 0) * Math.PI / 180, u = (x - C) * k, v = (y - C) * k; return { x: C + sh.x + u * Math.cos(a) - v * Math.sin(a), y: C + sh.y + u * Math.sin(a) + v * Math.cos(a) }; };
const wrapSh = (sh, inner) => { const t = shTr(sh); return t && inner ? `<g transform="${t}">${inner}</g>` : inner; };
const imgShape = () => S.shapes[0];
const IM = () => S.images.find(i => i.id === sel.slot) || null; // image layer being edited
const setIM = v => { const i = S.images.findIndex(x => x.id === sel.slot); if (!v) { if (i >= 0) S.images.splice(i, 1); return; } if (i >= 0) S.images[i] = v; else S.images.push(v); };
const imgName = im => esc(im.name || 'Image') + (im.behind ? ' · behind' : '') + (im.src ? '' : ' (empty)');
const CLIPS = ['clip', 'clipout', 'outside', 'outin', 'free', 'frame'];
const clipOf = im => CLIPS.includes(im.clipMode) ? im.clipMode : (im.clip ? 'clip' : 'free');
const clipShapeOf = im => S.shapes.find(x => x.id === im.clipShape) || S.shapes[0];
// Clip outline for a picture: the chosen layer's line, at its inside edge (edge -1) or outside edge (+1) of the line width.
function clipEl(im, edge, attrs) { const sh = clipShapeOf(im); return withShape(sh, () => { const b = SB(), off = (im.clipLine === 'outer' ? 0 : -b.gap) + edge * b.width / 2, tr = shTr(sh);
  return shapeEl(off, (tr ? `transform="${tr}" ` : '') + (attrs || '')) || shapeEl(0, (tr ? `transform="${tr}" ` : '') + (attrs || '')); }); }
const curOrn = () => S.ornaments.find(o => o.id === sel.orn) || null;
// multi-letter selection: sel.letters = [{l: layerId, i: glyphIndex}], may span layers
const isSel = (l, i) => sel.letters.some(s => s.l === l && s.i === i);
function letterObj(l, i) {
  const L = S.layers.find(x => x.id === l); if (!L) return null;
  return L.letters[i] || (L.letters[i] = { dx: 0, dy: 0, rot: 0, scale: 1 });
}
const selObjs = () => sel.letters.map(s => letterObj(s.l, s.i)).filter(Boolean);

// ---------- geometry ----------
// Circle/ellipse are sampled directly. Polygon, star and heart are built as "filleted polygons":
// straight edges joined by circular corner arcs. Offsetting such a shape is exact — every edge
// shifts along its normal and every arc keeps its centre and changes radius — so inner/outer lines
// are true offset curves and the text path is a continuous, corner-rounded curve.
const FILLET = ['polygon', 'star', 'heart', 'aus', 'auss'];
// Stylised Australia: few points, big rounded corners, no Gulf/Bight notches, so text runs smoothly round it.
const AUSS = (() => { let P = [[142,-11],[145.2,-15.8],[148.5,-20.2],[152.5,-24.5],[153.6,-28.5],[151.8,-33.5],[149,-37.6],[144,-38.8],[139,-37.6],[133,-35],[126,-34.6],[119,-35.3],[115,-34],[113.6,-28],[114.2,-22.5],[118.5,-19.8],[123,-16.5],[126.5,-13.8],[131,-11.6],[136.5,-11.4]];
  for (let it = 0; it < 3; it++) { const Q = []; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; Q.push([.75 * p[0] + .25 * q[0], .75 * p[1] + .25 * q[1]], [.25 * p[0] + .75 * q[0], .25 * p[1] + .75 * q[1]]); }); P = Q; } return P; })(); // Chaikin-smoothed
// Australia (simplified mainland, clockwise from Cape York) + Tasmania, as lon/lat.
const AUS = [[142.5,-10.7],[143.5,-14],[145.4,-15],[146,-18.5],[149,-21],[151,-23.5],[153.2,-25.5],[153.6,-28.5],[153,-31.5],[151.3,-33.8],[150,-37.5],[147.5,-38],[146.3,-39.1],[144.5,-38.3],[141,-38.1],[139.7,-37.2],[138,-35.6],[138.1,-34.1],[137.5,-35.1],[137.4,-34],[137.8,-33],[135.9,-34.8],[134.2,-32.7],[131.2,-31.5],[126,-32.3],[123.6,-33.9],[118,-35],[115,-34.3],[115.7,-32],[115,-29.5],[113.5,-26],[113.7,-22.5],[116.8,-20.6],[121,-19.5],[122.2,-17.5],[125,-14.5],[127.5,-14],[129.5,-15],[130.2,-12.5],[132.5,-11.2],[136,-12],[135.7,-14],[137.7,-16.2],[140.8,-17.5],[141.6,-13]];
const TAS = [[144.6,-40.7],[148.3,-40.9],[148,-43.2],[146.8,-43.6],[145.2,-42.2]];
const ausXY = ([lo, la]) => [(lo - 133.5) / 20.5, (-la - 27.2) / 16.6];
function tasD(d) { const b = SB(); if (b.shape === 'auss') { if (d < -Math.max(b.width, 4)) return ''; const r = Math.max(2, 0.075 * b.rx + d), cx = C + 0.62 * b.rx, cy = C + 0.86 * b.ry; return `M${f2(cx - r)} ${f2(cy)}a${f2(r)} ${f2(r)} 0 1 0 ${f2(2 * r)} 0a${f2(r)} ${f2(r)} 0 1 0 ${f2(-2 * r)} 0Z`; }
  if (b.shape !== 'aus' || d < -Math.max(b.width, 4)) return '';
  const P = TAS.map(q => { const [x, y] = ausXY(q); return [C + b.rx * x, C + b.ry * y]; }), cx = P.reduce((a, q) => a + q[0], 0) / P.length, cy = P.reduce((a, q) => a + q[1], 0) / P.length;
  const r = Math.max(...P.map(q => Math.hypot(q[0] - cx, q[1] - cy))), k = Math.max(0.2, 1 + d / r);
  return 'M' + P.map(q => `${f2(cx + (q[0] - cx) * k)} ${f2(cy + (q[1] - cy) * k)}`).join('L') + 'Z'; }
const P2 = (x, y) => ({ x, y });
function shapeVerts() {
  const b = SB(), rx = b.rx, ry = b.ry, V = [], R = [], fixed = [], cr = b.corner || 0;
  if (b.shape === 'polygon' || b.shape === 'star') {
    const star = b.shape === 'star', n = star ? b.points * 2 : b.sides;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + i * 2 * Math.PI / n, k = star && i % 2 ? b.innerRatio : 1;
      V.push(P2(C + rx * k * Math.cos(a), C + ry * k * Math.sin(a))); R.push(cr); fixed.push(false);
    }
    return { V, R, fixed };
  }
  if (b.shape === 'auss') { for (const q of AUSS) { const [x, y] = ausXY(q); V.push(P2(C + rx * x, C + ry * y)); R.push(Math.min(cr, 4)); fixed.push(false); } return { V, R, fixed }; }
  if (b.shape === 'aus') { for (const q of AUS) { const [x, y] = ausXY(q); V.push(P2(C + rx * x, C + ry * y)); R.push(Math.min(cr, 6)); fixed.push(false); } return { V, R, fixed }; }
  // heart: two lobe circles + dip vertex + tip vertex. Lobes are emitted as several corners that all
  // circumscribe the same circle (fixed radius), so they join into one smooth arc.
  const rho = 0.47 * rx, top = C - 0.92 * ry, O = P2(C + 0.5 * rx, top + rho);
  const D = P2(C, O.y - rho * (0.85 - 0.95 * (b.dip ?? 0.45))), B = P2(C, C + 0.95 * ry);
  const tan = (Q, sign) => { const dx = Q.x - O.x, dy = Q.y - O.y; return Math.atan2(dy, dx) + sign * Math.acos(Math.min(1, rho / Math.hypot(dx, dy))); };
  let a0 = tan(D, 1), a1 = tan(B, -1); while (a1 <= a0) a1 += 2 * Math.PI;
  const k = 4, step = (a1 - a0) / k, right = [];
  for (let j = 0; j < k; j++) { const m = a0 + (j + 0.5) * step, r = rho / Math.cos(step / 2); right.push(P2(O.x + r * Math.cos(m), O.y + r * Math.sin(m))); }
  V.push(D); R.push(cr); fixed.push(false);
  right.forEach(p => { V.push(p); R.push(rho); fixed.push(true); });
  V.push(B); R.push(cr); fixed.push(false);
  right.slice().reverse().forEach(p => { V.push(P2(2 * C - p.x, p.y)); R.push(rho); fixed.push(true); });
  return { V, R, fixed };
}
function intersect(a, u, b, w) {
  const den = u.x * w.y - u.y * w.x; if (Math.abs(den) < 1e-9) return null;
  const t = ((b.x - a.x) * w.y - (b.y - a.y) * w.x) / den; return P2(a.x + u.x * t, a.y + u.y * t);
}
// Offset a filleted polygon by d (positive = outward). minR = minimum corner radius (text smoothing).
function filletOffset(G, d, minR) {
  const { V, R, fixed } = G, n = V.length, dir = [];
  for (let i = 0; i < n; i++) { const a = V[i], b = V[(i + 1) % n], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; dir.push(P2((b.x - a.x) / l, (b.y - a.y) / l)); }
  const cs = [];
  for (let i = 0; i < n; i++) {
    const u = dir[(i - 1 + n) % n], w = dir[i], cross = u.x * w.y - u.y * w.x, theta = Math.atan2(Math.abs(cross), u.x * w.x + u.y * w.y);
    const convex = cross > 0, nu = P2(u.y, -u.x), nw = P2(w.y, -w.x);
    const P = intersect(P2(V[i].x + nu.x * d, V[i].y + nu.y * d), u, P2(V[i].x + nw.x * d, V[i].y + nw.y * d), w) || P2(V[i].x + nu.x * d, V[i].y + nu.y * d);
    let r = convex ? R[i] + d : R[i] - d; if (!fixed[i]) r = Math.max(r, minR || 0); r = Math.max(r, 0);
    cs.push({ P, u, w, nu, convex, theta, r, fixed: fixed[i], t: r * Math.tan(theta / 2) });
  }
  const edge = i => { const a = cs[i].P, b = cs[(i + 1) % n].P; return (b.x - a.x) * dir[i].x + (b.y - a.y) * dir[i].y; };
  for (let i = 0; i < n; i++) { // shrink non-fixed corners that don't fit their edges
    const c = cs[i]; if (c.fixed || c.t <= 0) continue;
    const ip = (i - 1 + n) % n, inx = (i + 1) % n;
    const availP = cs[ip].fixed ? edge(ip) - cs[ip].t : edge(ip) / 2, availN = cs[inx].fixed ? edge(i) - cs[inx].t : edge(i) / 2;
    const t = Math.max(0, Math.min(c.t, availP, availN)); if (t < c.t) { c.t = t; c.r = t / Math.tan(c.theta / 2); }
  }
  let ok = true;
  for (let i = 0; i < n; i++) if (edge(i) - cs[i].t - cs[(i + 1) % n].t < -0.5 || edge(i) < -0.5) ok = false;
  for (const c of cs) {
    c.T1 = P2(c.P.x - c.u.x * c.t, c.P.y - c.u.y * c.t); c.T2 = P2(c.P.x + c.w.x * c.t, c.P.y + c.w.y * c.t);
    const s = c.convex ? -1 : 1; c.O = P2(c.T1.x + s * c.nu.x * c.r, c.T1.y + s * c.nu.y * c.r);
  }
  return { cs, ok };
}
// Largest-magnitude valid offset between 0 and d (keeps inner lines/text from self-intersecting).
function safeOffset(G, d, minR) {
  let g = filletOffset(G, d, minR); if (g.ok || d >= 0) return { g, d };
  let lo = 0, hi = d; for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (filletOffset(G, m, minR).ok) lo = m; else hi = m; }
  return { g: filletOffset(G, lo, minR), d: lo };
}
function filletPts(g) {
  const pts = [];
  for (const c of g.cs) {
    if (c.r > 0.01 && c.t > 0.01) {
      const a1 = Math.atan2(c.T1.y - c.O.y, c.T1.x - c.O.x), sw = (c.convex ? 1 : -1) * c.theta, k = Math.max(2, Math.ceil(c.theta / (Math.PI / 120)));
      for (let j = 0; j <= k; j++) { const a = a1 + sw * j / k; pts.push([c.O.x + c.r * Math.cos(a), c.O.y + c.r * Math.sin(a)]); }
    } else pts.push([c.P.x, c.P.y]);
  }
  return pts;
}
function filletD(g) {
  const c0 = g.cs[0]; let d = `M${f2(c0.T1.x)} ${f2(c0.T1.y)}`;
  g.cs.forEach((c, i) => {
    if (i) d += `L${f2(c.T1.x)} ${f2(c.T1.y)}`;
    if (c.r > 0.01 && c.t > 0.01) d += `A${f2(c.r)} ${f2(c.r)} 0 0 ${c.convex ? 1 : 0} ${f2(c.T2.x)} ${f2(c.T2.y)}`;
  });
  return d + 'Z';
}
let geoCache = { key: '', G: null };
function baseGeo() { const key = JSON.stringify(SB()); if (geoCache.key !== key) geoCache = { key, G: shapeVerts() }; return geoCache.G; }
function maxInnerGap() { if (!FILLET.includes(SB().shape)) return Infinity; return -safeOffset(baseGeo(), -2000, 0).d; }
function ringPtsRaw(d, text) {
  const b = SB();
  if (FILLET.includes(b.shape)) return filletPts(safeOffset(baseGeo(), d, text ? b.smooth : 0).g);
  const rx = b.rx + d, ry = (b.shape === 'circle' ? b.rx : b.ry) + d, pts = [];
  for (let i = 0; i < 1440; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / 1440; pts.push([C + rx * Math.cos(a), C + ry * Math.sin(a)]); }
  return pts;
}
function ringPts(d, text) { const pts = ringPtsRaw(d, text), pl = trimPlane(null, d); return pl ? clipPoly(pts, pl) : pts; }
// Arc-length walker. Starts where the closed (clockwise) path crosses the vertical centre line —
// at the top for top text (runs clockwise), at the bottom for bottom text (runs anticlockwise).
function walker(pts, side) {
  const n0 = pts.length; let best = null;
  for (let i = 0; i < n0; i++) {
    const a = pts[i], b = pts[(i + 1) % n0], da = a[0] - C, db = b[0] - C;
    if ((da <= 0 && db > 0) || (da >= 0 && db < 0) || (da === 0 && db === 0)) {
      const t = da === db ? 0 : da / (da - db), y = a[1] + (b[1] - a[1]) * t;
      if (!best || (side === 'top' ? y < best.y : y > best.y)) best = { i, y };
    }
  }
  const X = [C, best ? best.y : pts[0][1]], bi = best ? best.i : 0, P = [X];
  if (side === 'top') for (let k = 1; k <= n0; k++) P.push(pts[(bi + k) % n0]);
  else for (let k = 0; k < n0; k++) P.push(pts[(bi - k + n0) % n0]);
  const n = P.length, cum = [0];
  for (let i = 1; i <= n; i++) { const a = P[i - 1], b = P[i % n]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const L = cum[n];
  return { L, at(s) {
    s = ((s % L) + L) % L; let lo = 0, hi = n;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const a = P[lo], b = P[(lo + 1) % n], t = (s - cum[lo]) / ((cum[lo + 1] - cum[lo]) || 1);
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t };
  } };
}
function trimOf(sh) { sh = sh || CUR; return sh && sh.trimOn ? { ang: +sh.trimAng || 0, pos: Math.max(-90, Math.min(90, +sh.trimPos || 0)), keep: +sh.trimKeep === -1 ? -1 : 1 } : null; }
// Plane for a line offset d from the outline: outward lines (d >= 0, incl. the outside cut) stop exactly on the trim line; inward lines (inner ring, text, inner clip) run parallel to it, |d| inside, like they do along the curve.
function trimPlane(sh, d) { const t = trimOf(sh); if (!t) return null; sh = sh || CUR; const ins = Math.max(0, -(+d || 0)); const b = sh.base, a = t.ang * Math.PI / 180, tx = Math.cos(a), ty = Math.sin(a), nx = ty, ny = -tx;
  const ext = Math.max(b.rx, b.shape === 'circle' ? b.rx : (b.ry || b.rx)), off = t.pos / 100 * ext;
  return { nx: t.keep * nx, ny: t.keep * ny, c: t.keep * (nx * C + ny * C + off) + ins }; }
function clipPoly(pts, pl) { if (!pl || !pts || pts.length < 3) return pts || [];
  const inside = p => pl.nx * p[0] + pl.ny * p[1] >= pl.c - 1e-7;
  const hit = (a, b) => { const da = pl.nx * a[0] + pl.ny * a[1] - pl.c, db = pl.nx * b[0] + pl.ny * b[1] - pl.c, u = da / ((da - db) || 1e-12); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; };
  const out = [];
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], ia = inside(a), ib = inside(b);
    if (ia && ib) out.push(b); else if (ia && !ib) out.push(hit(a, b)); else if (!ia && ib) { out.push(hit(a, b)); out.push(b); } }
  return out; }
function ptsD(pts) { return pts && pts.length >= 3 ? 'M' + pts.map(q => f2(q[0]) + ' ' + f2(q[1])).join('L') + 'Z' : ''; }
function clipTas(d, pl) { const td = tasD(d); if (!td || !pl) return td || '';
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'); svg.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden'; svg.innerHTML = `<path d="${td}"/>`; document.body.appendChild(svg);
  const el = svg.firstElementChild, L = el && el.getTotalLength(), P = []; if (el && L > 0) for (let i = 0; i < 180; i++) { const q = el.getPointAtLength(L * i / 180); P.push([q.x, q.y]); }
  svg.remove(); return ptsD(clipPoly(P, pl)); }
function trimGuideEl() { const t = trimOf(), pl = trimPlane(); if (!t || !pl) return '';
  const tx = -pl.ny, ty = pl.nx, x0 = pl.nx * pl.c, y0 = pl.ny * pl.c, span = 1400;
  return `<path d="M${f2(x0 - tx * span)} ${f2(y0 - ty * span)}L${f2(x0 + tx * span)} ${f2(y0 + ty * span)}" fill="none" stroke="#2a7de1" stroke-width="2" stroke-dasharray="8 6" vector-effect="non-scaling-stroke" pointer-events="none"/>`; }
function ptInTrimmed(sh, x, y) { return withShape(sh, () => { const pl = trimPlane(sh), k = sh.scale || 1, a = -(sh.rot || 0) * Math.PI / 180, u = x - C - (sh.x || 0), v = y - C - (sh.y || 0), local = [C + (u * Math.cos(a) - v * Math.sin(a)) / k, C + (u * Math.sin(a) + v * Math.cos(a)) / k];
  if (pl && pl.nx * local[0] + pl.ny * local[1] < pl.c - 1e-6) return false; const pts = ringPts(0, false); if (!pts.length) return true;
  let ins = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const pa = pts[j], pb = pts[i]; if ((pa[1] > local[1]) !== (pb[1] > local[1]) && local[0] < pa[0] + (local[1] - pa[1]) * (pb[0] - pa[0]) / ((pb[1] - pa[1]) || 1e-9)) ins = !ins; } return ins; }); }
function trimWarnText() { const sh = curShape(); if (!sh || !sh.trimOn) return '';
  const bits = []; if (S.hole && S.hole.on && !ptInTrimmed(sh, S.hole.x, S.hole.y)) bits.push('The hanging hole is outside the trimmed shape — it is not removed, but it will not sit on the piece unless you move it or snap it.');
  const n = S.ornaments.filter(o => !ptInTrimmed(sh, o.x, o.y)).length; if (n) bits.push(n + ' ornament' + (n > 1 ? 's sit' : ' sits') + ' outside the trimmed shape (not clipped automatically).');
  const ft = S.layers.filter(l => l.free && l.text && !ptInTrimmed(sh, typeof l.x === 'number' ? l.x : C, typeof l.y === 'number' ? l.y : C)).length; if (ft) bits.push('Free text sits outside the trimmed shape (not clipped automatically).');
  return bits.join(' '); }
function shapeEl(d, attrs) {
  const b = SB(), pl = trimPlane(null, d);
  if (pl) { const pts = clipPoly(ringPtsRaw(d, false), pl), extra = clipTas(d, pl); return pts.length >= 3 ? `<path d="${ptsD(pts)}${extra}" ${attrs}/>` : (extra ? `<path d="${extra}" ${attrs}/>` : ''); }
  if (FILLET.includes(b.shape)) { const r = safeOffset(baseGeo(), d, 0); return `<path d="${filletD(r.g)}${tasD(d)}" ${attrs}/>`; }
  const rx = b.rx + d, ry = (b.shape === 'circle' ? b.rx : b.ry) + d;
  if (rx <= 0 || ry <= 0) return '';
  return `<ellipse cx="${C}" cy="${C}" rx="${f2(rx)}" ry="${f2(ry)}" ${attrs}/>`;
}
// Lay a text layer's glyph outlines along the ring.
function layoutLayer(Ly) { if (Ly.free) return layoutFree(Ly); return withShape(shapeOf(Ly), () => layoutLayer0(Ly)); }
// Straight text has its own centre/rotation and does not inherit a shape's transform.
function layoutFree(Ly) {
  const f = fonts[Ly.font]; if (!f || !Ly.text) return [];
  const gl = f.stringToGlyphs(Ly.text), sc = Ly.size / f.unitsPerEm, x0 = typeof Ly.x === 'number' ? Ly.x : C, y0 = typeof Ly.y === 'number' ? Ly.y : C;
  const adv = gl.map((g, i) => g.advanceWidth * sc + (i < gl.length - 1 ? Ly.spacing + f.getKerningValue(g, gl[i + 1]) * sc : 0));
  let cur = -adv.reduce((a, c) => a + c, 0) / 2;
  return gl.map((g, i) => { const w = g.advanceWidth * sc, a = Ly.letters[i] || {}, x = cur + w / 2, bb = g.getPath(-w / 2, 0, Ly.size).getBoundingBox(); cur += adv[i];
    const gp = g.getPath(-w / 2, 0, Ly.size);
    return { i, w, x: (x0 + x), y: y0, ang: 0, d: gp.toPathData(2), bb: bb.x2 > bb.x1 ? bb : null,
      tr: `translate(${f2(x0 + x + (a.dx || 0))} ${f2(y0 + (a.dy || 0))}) rotate(${f2((Ly.rot || 0) + (a.rot || 0))}) scale(${a.scale || 1})` };
  });
}
function layoutLayer0(Ly) {
  const f = fonts[Ly.font]; if (!f || !Ly.text) return [];
  const sc = Ly.size / f.unitsPerEm, cap = ((f.tables.os2 && f.tables.os2.sCapHeight) || f.unitsPerEm * 0.7) * sc;
  const b = SB(), m = b.width / 2 + 10, gap = Math.min(b.gap, maxInnerGap());
  const d = (Ly.ring === 'outer' ? m : Ly.ring === 'inner' ? -gap - m : -gap / 2) + Ly.lift;
  const top = Ly.side === 'top';
  const baseY = Ly.ring === 'between' ? cap / 2 : ((Ly.ring === 'outer') === top ? 0 : cap);
  const W = walker(ringPts(d, true), Ly.side);
  const gl = f.stringToGlyphs(Ly.text);
  const adv = gl.map((g, i) => g.advanceWidth * sc + (i < gl.length - 1 ? Ly.spacing + f.getKerningValue(g, gl[i + 1]) * sc : 0));
  const total = adv.reduce((a, c) => a + c, 0);
  let cur = (top ? 1 : -1) * Ly.offset / 360 * W.L - total / 2;
  return gl.map((g, i) => {
    const w = g.advanceWidth * sc, sm = cur + w / 2, a = Ly.letters[i] || {};
    const p = W.at(sm), h = Math.max(w / 2, Ly.size * 0.6), p0 = W.at(sm - h), p1 = W.at(sm + h);
    const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x); // chord direction: rotates smoothly round corners
    cur += adv[i];
    const gp = g.getPath(-w / 2, baseY, Ly.size), bb = gp.getBoundingBox();
    return { i, s: sm, w, x: p.x, y: p.y, ang, d: gp.toPathData(2), bb: bb.x2 > bb.x1 ? bb : null,
      tr: `translate(${f2(p.x + (a.dx || 0))} ${f2(p.y + (a.dy || 0))}) rotate(${f2(ang * 180 / Math.PI + (a.rot || 0))}) scale(${a.scale || 1})` };
  });
}

// ---- Xmas & music ornaments: closed paths in units of r, centred on 0,0 ----
const ORN_TYPES = ['star', 'dot', 'holly1', 'holly2', 'note', 'notes', 'heart', 'bolt', 'dots']; // v57: heart, thunderbolt, dots
const ORN_R = { star: 26, dot: 10, holly1: 30, holly2: 34, note: 26, notes: 30, heart: 26, bolt: 28, dots: 24 };
// v57: default Colour for each ornament (used when you tap Colour)
const ORN_COL = { heart: '#d32029', bolt: '#f2c200', dot: '#1b1b1b', dots: '#1b1b1b', note: '#1d3f8f', notes: '#1d3f8f', star: '#e0a043', holly1: '#1f6b34', holly2: '#1f6b34' };
const ornIsLine = o => o.style === 'line' || (!!o.col && o.lcol === 'line'); // v57: a Colour ornament can burn as lines
const BOLT_PTS = [[0.22, -1], [-0.62, 0.12], [-0.12, 0.12], [-0.3, 1], [0.64, -0.2], [0.12, -0.2]];
function heartD(r) { const X = v => f2(v * r), Y = v => f2(v * r);
  return `M0 ${Y(0.92)}C${X(-0.12)} ${Y(0.8)} ${X(-1)} ${Y(0.28)} ${X(-1)} ${Y(-0.32)}C${X(-1)} ${Y(-0.78)} ${X(-0.62)} ${Y(-1)} ${X(-0.36)} ${Y(-1)}C${X(-0.16)} ${Y(-1)} ${X(-0.04)} ${Y(-0.88)} 0 ${Y(-0.72)}C${X(0.04)} ${Y(-0.88)} ${X(0.16)} ${Y(-1)} ${X(0.36)} ${Y(-1)}C${X(0.62)} ${Y(-1)} ${X(1)} ${Y(-0.78)} ${X(1)} ${Y(-0.32)}C${X(1)} ${Y(0.28)} ${X(0.12)} ${Y(0.8)} 0 ${Y(0.92)}Z`; }
function boltD(r) { return BOLT_PTS.map(([x, y], i) => (i ? 'L' : 'M') + f2(x * r) + ' ' + f2(y * r)).join('') + 'Z'; }
function leafPts(len, wid, k) { // spiky holly leaf along +x from 0 to len
  const P = [[0, 0]], top = [], bot = [];
  for (let i = 1; i <= k; i++) { const u = i / (k + 1), w = wid * Math.sin(Math.PI * u) ** 0.7; top.push([u * len, w * 1.12, (u - 0.5 / (k + 1)) * len, w * 0.55]); }
  return { top, len };
}
function leafD(len, wid, cx, cy, ang, vein) {
  const k = 4, c = Math.cos(ang), s = Math.sin(ang), T = (x, y) => f2(cx + x * c - y * s) + ' ' + f2(cy + x * s + y * c);
  const w = u => wid * Math.pow(Math.sin(Math.PI * u), 0.75);
  let d = `M${T(0, 0)}`;
  for (const sg of [1, -1]) {
    const us = []; for (let i = 1; i <= k; i++) us.push(i / (k + 1)); us.push(1);
    let prev = 0; const seq = sg === 1 ? us : us.slice(0, -1).reverse().concat([0]);
    if (sg === 1) { for (const u of seq) { const m = (prev + u) / 2; const tip = u === 1 ? [len, 0] : [u * len, sg * w(u) * 1.15]; d += ` Q${T(m * len, sg * w(m) * 0.55)} ${T(tip[0], tip[1])}`; prev = u; } }
    else { prev = 1; for (const u of seq) { const m = (prev + u) / 2; const tip = u === 0 ? [0, 0] : [u * len, sg * w(u) * 1.15]; d += ` Q${T(m * len, sg * w(m) * 0.55)} ${T(tip[0], tip[1])}`; prev = u; } }
  }
  d += 'Z';
  if (vein) { const a = len * 0.12, b = len * 0.86, h = Math.max(wid * 0.07, 0.6); d += ` M${T(a, 0)} Q${T((a + b) / 2, h)} ${T(b, 0)} Q${T((a + b) / 2, -h)} ${T(a, 0)}Z`; }
  return d;
}
const circD = (x, y, r) => `M${f2(x - r)} ${f2(y)}a${f2(r)} ${f2(r)} 0 1 0 ${f2(2 * r)} 0a${f2(r)} ${f2(r)} 0 1 0 ${f2(-2 * r)} 0Z`;
const ellD = (x, y, rx, ry, a) => { const c = Math.cos(a), s = Math.sin(a); return `M${f2(x - rx * c)} ${f2(y - rx * s)}A${f2(rx)} ${f2(ry)} ${f2(a * 180 / Math.PI)} 1 0 ${f2(x + rx * c)} ${f2(y + rx * s)}A${f2(rx)} ${f2(ry)} ${f2(a * 180 / Math.PI)} 1 0 ${f2(x - rx * c)} ${f2(y - rx * s)}Z`; };
// returns {body, berries} path data
function ornParts(o) {
  const r = o.r, D = Math.PI / 180;
  if (o.type === 'holly1') return { body: leafD(r * 1.9, r * 0.42, -r * 0.75, r * 0.55, -35 * D, true), berries: circD(-r * 0.62, r * 0.62, r * 0.24) };
  if (o.type === 'holly2') return { body: leafD(r * 1.5, r * 0.36, -r * 0.08, r * 0.35, -150 * D, true) + leafD(r * 1.5, r * 0.36, r * 0.08, r * 0.35, -30 * D, true), berries: circD(-r * 0.2, r * 0.5, r * 0.2) + circD(r * 0.2, r * 0.5, r * 0.2) + circD(0, r * 0.82, r * 0.2) };
  if (o.type === 'note') { const hx = -r * 0.3, hy = r * 0.62, sw = r * 0.11, sx = hx + r * 0.36; return { body: ellD(hx, hy, r * 0.42, r * 0.3, -22 * D) + `M${f2(sx - sw)} ${f2(hy - r * 0.05)}L${f2(sx - sw)} ${f2(-r)}L${f2(sx)} ${f2(-r)}C${f2(sx + r * 0.1)} ${f2(-r * 0.6)} ${f2(sx + r * 0.75)} ${f2(-r * 0.45)} ${f2(sx + r * 0.45)} ${f2(r * 0.15)}C${f2(sx + r * 0.55)} ${f2(-r * 0.3)} ${f2(sx + r * 0.2)} ${f2(-r * 0.45)} ${f2(sx)} ${f2(-r * 0.55)}L${f2(sx)} ${f2(hy - r * 0.05)}Z`, berries: '' }; }
  if (o.type === 'heart') return { body: heartD(r), berries: '' };
  if (o.type === 'bolt') return { body: boltD(r), berries: '' };
  if (o.type === 'dots') return { body: circD(-r * 0.66, 0, r * 0.27) + circD(0, 0, r * 0.27) + circD(r * 0.66, 0, r * 0.27), berries: '' };
  if (o.type === 'notes') { const sw = r * 0.11, b = r * 0.22, H = []; let d = ''; for (const [hx, hy] of [[-r * 0.62, r * 0.7], [r * 0.48, r * 0.5]]) { d += ellD(hx, hy, r * 0.34, r * 0.25, -22 * D); H.push([hx + r * 0.29, hy]); } const [a, c] = H, ya = -r * 0.75, yc = -r * 0.95; d += `M${f2(a[0] - sw)} ${f2(a[1] - r * 0.05)}L${f2(a[0] - sw)} ${f2(ya)}L${f2(c[0])} ${f2(yc)}L${f2(c[0])} ${f2(c[1] - r * 0.05)}L${f2(c[0] - sw)} ${f2(c[1] - r * 0.05)}L${f2(c[0] - sw)} ${f2(yc + b)}L${f2(a[0])} ${f2(ya + b)}L${f2(a[0])} ${f2(a[1] - r * 0.05)}Z`; return { body: d, berries: '' }; }
  return null;
}
function ornSvg(o, pic) { // inner markup for one ornament; pic=false => single fill inherited
  if (o.type === 'heart') return `<path d="${heartD(o.r)}"/>`;
  if (o.type === 'bolt') return `<path d="${boltD(o.r)}"/>`;
  if (o.type === 'star') return `<path d="${starD(o.r)}"/>`;
  if (o.type === 'dot') return `<circle r="${o.r}"/>`;
  const p = ornParts(o); if (!p) return '';
  return `<path fill-rule="evenodd" d="${p.body}"/>` + (p.berries ? `<path d="${p.berries}"${pic && o.color2 ? (o.style === 'line' ? ` stroke="${o.color2}"` : ` fill="${o.color2}"`) : ''}/>` : '');
}
const ornPaint = o => o.style === 'line' && !o.col ? ` fill="none" stroke="${o.color}" stroke-width="${o.lineWidth ? o.lineWidth / mmPerArt() : 2.5}" stroke-linejoin="round"` : ` fill="${o.color}"`; // Fill (default) or Line, like the letters
function starD(r) {
  let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.42 : r; d += (i ? 'L' : 'M') + f2(rr * Math.cos(a)) + ' ' + f2(rr * Math.sin(a)); }
  return d + 'Z';
}


// ---------- centre image: silhouette + vector trace ----------
function imgDefaults() { return { mode: 'orig', removeBg: false, tol: 60, flood: true, whiteLvl: 255, bgMode: 'light', threshold: 128, smooth: 2, invert: false, color: '#1a1410' }; }
const imgEls = new Map(), procCache = new Map();
function srcKey(s) { let h = 0; for (let i = 0; i < s.length; i += 97) h = (h * 31 + s.charCodeAt(i)) | 0; return s.length + ':' + h; }
function loadedImg(src) {
  let el = imgEls.get(src); if (el) return el.complete && el.naturalWidth ? el : null;
  el = new Image(); el.onload = () => { procCache.clear(); update(); }; el.src = src; imgEls.set(src, el); return null;
}
function grab(el, maxSide) {
  const k = Math.min(1, maxSide / Math.max(el.naturalWidth, el.naturalHeight)), w = Math.max(1, Math.round(el.naturalWidth * k)), h = Math.max(1, Math.round(el.naturalHeight * k));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d'); cx.drawImage(el, 0, 0, w, h);
  return { cv, cx, w, h, id: cx.getImageData(0, 0, w, h) };
}
function boxBlur(a, w, h, r) { // separable box blur, run twice (≈ gaussian); no ctx.filter so it works in Safari too
  const t = new Float32Array(a.length);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let x = -r; x <= r; x++) s += a[o + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) { t[o + x] = s / (2 * r + 1); s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) { a[y * w + x] = s / (2 * r + 1); s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
  }
}
function inkMask(g, im) { // 1 = ink, 0 = background
  const d = g.id.data, n = g.w * g.h, m = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = i * 4, lum = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
    let ink = d[p + 3] > 10 && (im.bgMode === 'dark' ? lum > im.threshold : lum < im.threshold); if (im.invert) ink = !ink; m[i] = ink ? 1 : 0; }
  if (im.smooth > 0) { boxBlur(m, g.w, g.h, Math.max(1, Math.round(im.smooth * Math.max(g.w, g.h) * 0.004))); for (let i = 0; i < n; i++) m[i] = m[i] > 0.5 ? 1 : 0; }
  return m;
}
function procImage(im) {
  if (im.mode === 'orig' && !im.removeBg && !(im.whiteLvl < 255)) return null;
  const key = im.mode === 'orig' ? ['o', im.removeBg, im.tol, im.flood, im.whiteLvl] : im.mode === 'sil' ? ['s', im.bgMode, im.threshold, im.smooth, im.invert, im.color] : ['t', im.bgMode, im.threshold, im.smooth, im.invert];
  const ck = srcKey(im.src) + '|' + key.join('|'); if (procCache.has(ck)) return procCache.get(ck);
  const el = loadedImg(im.src); if (!el) return null;
  let res;
  try {
    if (im.mode === 'orig') { // colour-preserving background removal: corners give the background colour
      const g = grab(el, 1600), d = g.id.data, W = g.w, H = g.h, cs = [0, W - 1, (H - 1) * W, H * W - 1].map(i => i * 4), bg = [0, 1, 2].map(c => cs.reduce((a, p) => a + d[p + c], 0) / 4);
      const dst = p => Math.hypot(d[p] - bg[0], d[p + 1] - bg[1], d[p + 2] - bg[2]), wl = im.whiteLvl < 255 ? im.whiteLvl : 999;
      if (im.removeBg && im.flood !== false) { // flood-fill from the edges: only background touching the border goes, light parts inside the subject stay
        const seen = new Uint8Array(W * H), q = []; for (let x = 0; x < W; x++) q.push(x, (H - 1) * W + x); for (let y = 0; y < H; y++) q.push(y * W, y * W + W - 1);
        while (q.length) { const i = q.pop(); if (seen[i]) continue; seen[i] = 1; const p = i * 4, dist = dst(p); if (dist >= im.tol * 1.3) continue;
          d[p + 3] = dist < im.tol ? 0 : Math.round(d[p + 3] * (dist - im.tol) / (im.tol * 0.3)); if (dist >= im.tol) continue; const x = i % W;
          if (x > 0) q.push(i - 1); if (x < W - 1) q.push(i + 1); if (i >= W) q.push(i - W); if (i < W * (H - 1)) q.push(i + W); } }
      else if (im.removeBg) for (let p = 0; p < d.length; p += 4) { const dist = dst(p); if (dist < im.tol) d[p + 3] = 0; else if (dist < im.tol * 1.3) d[p + 3] = Math.round(d[p + 3] * (dist - im.tol) / (im.tol * 0.3)); }
      if (wl < 999) for (let p = 0; p < d.length; p += 4) if (0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2] >= wl) d[p + 3] = 0; // "background to white": light greys become blank (white on the laser)
      g.cx.putImageData(g.id, 0, 0); res = { url: g.cv.toDataURL('image/png') };
    } else if (im.mode === 'sil') {
      const g = grab(el, 1200), m = inkMask(g, im), d = g.id.data, c = hexRgb(im.color);
      for (let i = 0; i < m.length; i++) { const p = i * 4; d[p] = c[0]; d[p + 1] = c[1]; d[p + 2] = c[2]; d[p + 3] = m[i] ? 255 : 0; }
      g.cx.putImageData(g.id, 0, 0); res = { url: g.cv.toDataURL('image/png') };
    } else { // vector trace with ImageTracer (public domain): 2-colour mask -> filled SVG paths
      const g = grab(el, 600), m = inkMask(g, im), d = g.id.data;
      for (let i = 0; i < m.length; i++) { const p = i * 4, v = m[i] ? 0 : 255; d[p] = d[p + 1] = d[p + 2] = v; d[p + 3] = 255; }
      const svg = ImageTracer.imagedataToSVG(g.id, { pal: [{ r: 0, g: 0, b: 0, a: 255 }, { r: 255, g: 255, b: 255, a: 255 }], numberofcolors: 2, colorquantcycles: 1, ltres: 0.5, qtres: 0.5, pathomit: 6, blurradius: 0, strokewidth: 0, roundcoords: 1, linefilter: true });
      const paths = []; svg.replace(/<path[^>]*fill="rgb\(0,0,0\)"[^>]*\sd="([^"]+)"/g, (_, dd) => paths.push(dd.trim()));
      res = { paths, w: g.w, h: g.h };
    }
  } catch (err) { console.warn('image processing failed', err); res = null; }
  procCache.set(ck, res); if (procCache.size > 30) procCache.delete(procCache.keys().next().value);
  return res;
}
function hexRgb(h) { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); const n = m ? parseInt(m[1], 16) : 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; }


// ---------- centre image: clip geometry + fit/fill ----------
// Inner-line geometry (identical to the drawn inner line), used whether or not the inner line is drawn.
function innerClipEl(tr) { return withShape(imgShape(), () => { const a = tr ? `transform="${tr}"` : ''; return shapeEl(-SB().gap, a) || shapeEl(0, a); }); } // exactly the drawn inner line
function imgAspect(im) { // content width/height of the image as drawn (meet inside the size×size box)
  const pr = procImage(im); if (pr && pr.paths) return pr.w / pr.h;
  const el = loadedImg(im.src); return el ? el.naturalWidth / el.naturalHeight : 1;
}
function innerProbe() { // temporary SVG path of the inner line for hit testing
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('visibility', 'hidden');
  g.innerHTML = innerClipEl(); stage.appendChild(g); const el = g.firstElementChild; return { el, bb: el.getBBox(), done: () => g.remove() };
}
// Largest image (keeping aspect) that sits entirely inside the inner line; returns {x,y,size}.
function fitInside(im) { return mapImg(fitInside0(im)); }
function fillInner(im) { return mapImg(fillInner0(im)); }
function mapImg(r) { const sh = imgShape(), p = shPt(sh, r.x, r.y); return { x: f2(p.x), y: f2(p.y), size: Math.floor(r.size * (sh.scale || 1)) }; }
function fitInside0(im) {
  const a = imgAspect(im), P = innerProbe(), bb = P.bb, sv = stage;
  const pt = sv.createSVGPoint(), inside = (x, y) => { pt.x = x; pt.y = y; return P.el.isPointInFill(pt); };
  const ok = (cx, cy, s) => { const w = a >= 1 ? s : s * a, h = a >= 1 ? s / a : s, n = 24;
    for (let i = 0; i <= n; i++) { const t = i / n, x = cx - w / 2 + w * t, y = cy - h / 2 + h * t;
      if (!inside(x, cy - h / 2) || !inside(x, cy + h / 2) || !inside(cx - w / 2, y) || !inside(cx + w / 2, y)) return false; }
    return true; };
  let best = { x: C, y: C, size: 40 };
  const cx = bb.x + bb.width / 2;
  for (let k = -6; k <= 6; k++) { const cy = bb.y + bb.height / 2 + k * bb.height / 30; if (!inside(cx, cy)) continue;
    let lo = 0, hi = Math.max(bb.width, bb.height) * Math.max(a, 1 / a);
    for (let it = 0; it < 22; it++) { const m = (lo + hi) / 2; if (ok(cx, cy, m)) lo = m; else hi = m; }
    if (lo > best.size) best = { x: cx, y: cy, size: lo }; }
  P.done(); best.size = Math.floor(best.size * 0.97); return best; // small margin off the line
}
// Smallest image that covers the whole inner shape (so the clip crops it neatly to the line).
function fillInner0(im) {
  const a = imgAspect(im), P = innerProbe(), bb = P.bb; P.done();
  const s = Math.ceil(Math.max(bb.width, bb.height, a >= 1 ? bb.height * a : bb.width / a) + 4);
  return { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2, size: s };
}

// ---------- SVG builder (shared by editor and exports) ----------
function imgWrap(im, el, cid) { const m = clipOf(im);
  if (m === 'frame') return window.FR && FR.on(im) ? `<defs><clipPath id="${cid}" clipPathUnits="userSpaceOnUse"><path d="${FR.d(im.frame)}"/></clipPath></defs><g clip-path="url(#${cid})">${el}</g>` : el; // v53 image frame
  if (m === 'clip' || m === 'clipout') return `<defs><clipPath id="${cid}" clipPathUnits="userSpaceOnUse">${clipEl(im, m === 'clip' ? -1 : 1)}</clipPath></defs><g clip-path="url(#${cid})">${el}</g>`;
  if (m === 'outside' || m === 'outin') return `<defs><mask id="${cid}" maskUnits="userSpaceOnUse" x="-6000" y="-6000" width="13000" height="13000"><rect x="-6000" y="-6000" width="13000" height="13000" fill="#fff"/>${clipEl(im, m === 'outside' ? 1 : -1, 'fill="#000"')}</mask></defs><g mask="url(#${cid})">${el}</g>`;
  return el; }
function imgArt(im, editor) { const slot = im.id;
  const pr = procImage(im), ek = editor ? ` data-k="img" data-slot="${slot}"` : '', cid = (editor ? 'wfclip-ed' : 'wfclip-ex') + slot; let el;
  if (pr && pr.paths) { const k = im.size / Math.max(pr.w, pr.h), x0 = im.x - pr.w * k / 2, y0 = im.y - pr.h * k / 2;
    el = `<g transform="translate(${f2(x0)} ${f2(y0)}) scale(${+k.toFixed(5)})" fill="${im.color}" fill-rule="evenodd"${ek}>` +
      (editor ? `<rect width="${pr.w}" height="${pr.h}" fill="none" pointer-events="all"/>` : '') + pr.paths.map(d => `<path d="${d}"/>`).join('') + '</g>';
  } else el = `<image href="${esc(pr && pr.url ? pr.url : im.src)}" x="${f2(im.x - im.size / 2)}" y="${f2(im.y - im.size / 2)}" width="${im.size}" height="${im.size}" preserveAspectRatio="xMidYMid meet"${ek}/>`;
  let o = imgWrap(im, el, cid);
  if (editor && sel.img && sel.slot === slot) o += `<rect x="${im.x - im.size / 2}" y="${im.y - im.size / 2}" width="${im.size}" height="${im.size}" fill="none" stroke="#e0a043" stroke-dasharray="8 6" stroke-width="2" pointer-events="none"/>`;
  return o; }
function buildArt(editor) {
  const out = [], vis = S.shapes.filter(s => s.visible !== false);
  const fills = above => { for (const sh of vis) withShape(sh, () => { const b = sh.base; if (b.fillOn && !!b.fillAbove === above) out.push(wrapSh(sh, shapeEl(0, `fill="${b.fill}"`))); }); };
  const imgs = S.images.filter(i => i.src && i.visible !== false);
  imgs.filter(i => i.behind).forEach(i => out.push(imgArt(i, editor))); // background image layers: behind everything
  fills(false);
  imgs.filter(i => !i.behind).forEach(i => out.push(imgArt(i, editor)));
  fills(true); // fills set to "draw above image" (e.g. a band behind text over the photo)
  for (const sh of vis) withShape(sh, () => {
    const b = sh.base, part = [];
    if (b.width > 0) {
      const st = `fill="none" stroke="${b.stroke}" stroke-width="${b.width}"`;
      if (b.outer) part.push(shapeEl(0, st));
      if (b.inner) part.push(shapeEl(-b.gap, st));
    }
    if (editor) { // fat invisible strokes: tap a line to pick (and drag) this layer
      const hs = `fill="none" stroke="transparent" stroke-width="${Math.max(26, b.width + 16)}" pointer-events="stroke" data-k="sh" data-id="${sh.id}"`;
      part.push(shapeEl(0, hs)); if (b.inner) part.push(shapeEl(-b.gap, hs));
      if (S.shapes.length > 1 && sh === curShape()) part.push(shapeEl(0, 'fill="none" stroke="#e0a043" stroke-width="2" stroke-dasharray="10 7" vector-effect="non-scaling-stroke" pointer-events="none"'));
      if (sh.trimOn && sh === curShape()) part.push(trimGuideEl());
    }
    for (const L of S.layers) if (shapeOf(L) === sh) part.push(textEl(L, editor));
    out.push(wrapSh(sh, part.join('')));
  });
  for (const o of S.ornaments) {
    const shape = ornSvg(o, true);
    out.push(`<g transform="translate(${f2(o.x)} ${f2(o.y)}) rotate(${o.rot})${o.flip ? ' scale(-1 1)' : ''}"${ornPaint(o)}${editor ? ` data-k="orn" data-id="${o.id}" pointer-events="visible"` : ''}>${shape}${editor && sel.orn === o.id ? `<circle r="${o.r * (o.type === 'star' || o.type === 'dot' ? 1 : 1.15) + 8}" fill="none" stroke="#e0a043" stroke-dasharray="6 4" stroke-width="2"/>` : ''}</g>`);
  }
  if (S.hole && S.hole.on) out.push(holeSvg(editor));
  if (S.imports && S.imports.length) out.push(importArt());
  return out.join('\n');
}
function importArt() {
  const W = +($('lzW') || {}).value || 100, H = +($('lzH') || {}).value || 100, P = lzPage(W, H);
  const inner = (S.imports || []).map(im => {
    const cut = im.role === 'cut-outer' || im.role === 'cut-inner';
    const sw = im.strokeMm || 0.3; // v56: the group below is already scaled mm -> artwork, so this is plain mm (was divided again = solid blobs)
    return '<path d="' + (im.dMm || im.d) + '" fill="none" stroke="' + (cut ? '#e03131' : '#1b1b1b') + '" stroke-width="' + f2(sw) + '" stroke-linejoin="round" stroke-linecap="round"/>';
  }).join('');
  return '<g data-wd="imports" transform="translate(' + f2(P.vx) + ' ' + f2(P.vy) + ') scale(' + (+P.k.toFixed(6)) + ')">' + inner + '</g>';
}
// ---- hanging hole (v39): one round hole, diameter in real mm, cut in the 'Cut inside' laser step ----
function mmPerArt() { const W = +($('lzW') || {}).value, H = +($('lzH') || {}).value, s = Math.min(W, H); return (s >= 5 ? s : 100) / ART; }
const holeR = () => S.hole.d / 2 / mmPerArt();
function holeD() { const h = S.hole, r = holeR(); return `M${f2(h.x - r)} ${f2(h.y)}A${f2(r)} ${f2(r)} 0 1 0 ${f2(h.x + r)} ${f2(h.y)}A${f2(r)} ${f2(r)} 0 1 0 ${f2(h.x - r)} ${f2(h.y)}Z`; }
function holeSvg(editor) { const h = S.hole, r = f2(holeR());
  if (!editor) return `<circle cx="${f2(h.x)}" cy="${f2(h.y)}" r="${r}" fill="none" stroke="#888" stroke-width="${f2(0.25 / mmPerArt())}"/>`;
  const bad = holeCheck(); return `<g data-k="hole"><circle cx="${f2(h.x)}" cy="${f2(h.y)}" r="${r}" fill="#fff" fill-opacity="0.01" stroke="${bad && bad.warn ? '#d0342c' : '#2a7de1'}" stroke-width="2" vector-effect="non-scaling-stroke" pointer-events="all"/><circle cx="${f2(h.x)}" cy="${f2(h.y)}" r="${f2(Math.max(+r + 14, 22))}" fill="none" stroke="transparent" stroke-width="16" pointer-events="all"/></g>`; }
function holeOuter() { // the outer cut edge as a polygon in art coords (the shape whose outer line is the outside cut)
  let it = null; try { it = laserItems().find(x => x.part === 'outer' && roleOf(x) === 'cutout'); } catch (e) { /* */ }
  const sh = it ? it.sh : S.shapes.find(x => x.visible !== false) || S.shapes[0]; if (!sh || !sh.base.outer && !it) return null;
  const ps = pathSamples(sh.id, 'outer'); return ps && ps.P.length ? { P: ps.P, half: sh.base.width / 2 * (sh.scale || 1) } : null; }
function holeEdgeDist(x, y, E) { let m = Infinity, ins = false; const P = E.P;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], b = P[i], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L));
    m = Math.min(m, Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy)); if ((a[1] > y) !== (b[1] > y) && x < a[0] + (y - a[1]) * dx / (dy || 1e-9)) ins = !ins; }
  return { ins, d: ins ? m + E.half : E.half - m }; } // distance from the point to the outside cut edge (cut is on the outside of the stroke)
function holeCheck() { if (!S.hole || !S.hole.on) return null; const E = holeOuter(); if (!E) return null; const q = holeEdgeDist(S.hole.x, S.hole.y, E), mm = (q.d - holeR()) * mmPerArt();
  return { mm, inside: q.ins || q.d > 0, warn: !(q.d > 0) || mm < 2 }; }
function holeSnap() { const E = holeOuter(); if (!E) return; const top = E.P[0], k = mmPerArt(), need = holeR() + 3 / k; // 3 mm of wood round a 4 mm hole = centre 5 mm in
  let y = top[1]; for (let i = 0; i < 2000; i++) { const q = holeEdgeDist(top[0], y, E); if (q.ins && q.d >= need) break; y += 0.1 / k; }
  S.hole.x = f2(top[0]); S.hole.y = f2(y); }
function textEl(L, editor) {
  {
    const g = layoutLayer(L).map(q => {
      if (!editor) return `<path d="${q.d}" transform="${q.tr}"/>`;
      const hi = isSel(L.id, q.i), at = ` data-k="ch" data-l="${L.id}" data-i="${q.i}"`, bb = q.bb, pd = 1;
      // tight bbox for marquee only (pointer-events none); actual taps hit the glyph path + a thin invisible stroke so nearby letters are not stolen
      const hit = bb ? `<rect data-hit="1" data-l="${L.id}" data-i="${q.i}" x="${f2(bb.x1 - pd)}" y="${f2(bb.y1 - pd)}" width="${f2(bb.x2 - bb.x1 + 2 * pd)}" height="${f2(bb.y2 - bb.y1 + 2 * pd)}" pointer-events="none" ${hi ? 'fill="#e0a043" fill-opacity="0.18" stroke="#e0a043" stroke-width="1.5" stroke-dasharray="4 3"' : 'fill="none"'}/>` : '';
      return `<g transform="${q.tr}"><path d="${q.d}"${at} pointer-events="all"${hi ? ' stroke="#e0a043" stroke-width="3"' : ''}/><path d="${q.d}"${at} fill="none" stroke="transparent" stroke-width="10" pointer-events="stroke"/>${hit}</g>`;
    }).join('');
    return L.style === 'hollow' ? `<g fill="none" stroke="${L.color}" stroke-width="2.5" stroke-linejoin="round">${g}</g>` : `<g fill="${L.color}">${g}</g>`;
  }
}
// Full export SVG at a physical page size; artwork (square) fitted centred, bleed added around.
function exportSVG(W, H, unit, bleed, pxOverride) {
  const s = Math.min(W, H), k = ART / s;
  const vw = (W + 2 * bleed) * k, vh = (H + 2 * bleed) * k, vx = C - vw / 2, vy = C - vh / 2;
  const size = pxOverride ? `width="${pxOverride[0]}" height="${pxOverride[1]}"` : `width="${f2(W + 2 * bleed)}${unit}" height="${f2(H + 2 * bleed)}${unit}"`;
  const bg = S.bg === 'color' ? `<rect x="${f2(vx)}" y="${f2(vy)}" width="${f2(vw)}" height="${f2(vh)}" fill="${S.bgColor}"/>` : '';
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ${size} viewBox="${f2(vx)} ${f2(vy)} ${f2(vw)} ${f2(vh)}">\n<title>Wayland Forge artwork</title>\n${bg}\n${buildArt(false)}\n</svg>\n`;
}

// ---------- editor rendering ----------
const stage = $('stage');
let view = { x: -40, y: -40, w: 1080, h: 1080 };

// ---- ornament movement: linked mirror pairs + follow-a-path ----
const pathCache = new Map();
function pathSamples(shId, which) { // closed polyline of the chosen line, clockwise from the top, in art coords
  const sh = S.shapes.find(x => x.id === shId) || S.shapes[0]; const key = JSON.stringify([sh.x, sh.y, sh.scale, sh.rot, sh.base, which, !!sh.trimOn, sh.trimAng, sh.trimPos, sh.trimKeep]);
  if (pathCache.has(key)) return pathCache.get(key);
  const gap = sh.base.gap, off = which === 'inner' ? -gap : which === 'mid' ? -gap / 2 : 0;
  const el = withShape(sh, () => shapeEl(off, ''));
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'); svg.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden'; svg.innerHTML = el || ''; document.body.appendChild(svg);
  let g = svg.firstElementChild, P = [];
  if (g) { if (g.tagName === 'ellipse') { const cx = +g.getAttribute('cx'), cy = +g.getAttribute('cy'), rx = +g.getAttribute('rx'), ry = +g.getAttribute('ry'); for (let i = 0; i < 720; i++) { const a = i / 720 * 2 * Math.PI; P.push([cx + rx * Math.sin(a), cy - ry * Math.cos(a)]); } }
    else { const L = g.getTotalLength(); for (let i = 0; i < 720; i++) { const q = g.getPointAtLength(L * i / 720); P.push([q.x, q.y]); } } }
  svg.remove();
  P = P.map(([x, y]) => { const q = shPt(sh, x, y); return [q.x, q.y]; });
  if (P.length) { let A = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; A += a[0] * b[1] - b[0] * a[1]; } if (A < 0) P.reverse();
    const cx = C + (sh.x || 0); let bi = 0, bv = Infinity; P.forEach(([x, y], i) => { const v = Math.abs(x - cx) * 3 + y; if (v < bv) { bv = v; bi = i; } }); P = P.slice(bi).concat(P.slice(0, bi)); }
  // re-sample evenly by length
  const cum = [0]; for (let i = 1; i <= P.length; i++) { const a = P[i - 1], b = P[i % P.length]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const res = { P, cum, len: cum[cum.length - 1] || 1 }; pathCache.set(key, res); if (pathCache.size > 60) pathCache.delete(pathCache.keys().next().value); return res;
}
function pathAt(ps, t) { // t in degrees -180..180 (0 = top, clockwise)
  const { P, cum, len } = ps; if (!P.length) return null; let L = ((t / 360) % 1 + 1) % 1 * len, i = 0; while (i < P.length - 1 && cum[i + 1] < L) i++;
  const a = P[i], b = P[(i + 1) % P.length], k = (L - cum[i]) / ((cum[i + 1] - cum[i]) || 1), tx = b[0] - a[0], ty = b[1] - a[1], n = Math.hypot(tx, ty) || 1;
  return { x: a[0] + tx * k, y: a[1] + ty * k, tx: tx / n, ty: ty / n };
}
function pathNearest(ps, x, y) { let bi = 0, bv = Infinity; ps.P.forEach(([px, py], i) => { const v = (px - x) ** 2 + (py - y) ** 2; if (v < bv) { bv = v; bi = i; } }); let t = ps.cum[bi] / ps.len * 360; if (t > 180) t -= 360; return Math.round(t * 10) / 10; }
function applyFollow(o) { const f = o.follow; if (!f || !f.on) return; const q = pathAt(pathSamples(f.shape, f.path), f.t || 0); if (!q) return;
  o.x = f2(q.x + q.ty * (f.off || 0)); o.y = f2(q.y - q.tx * (f.off || 0)); if (f.turn) o.rot = Math.round(Math.atan2(q.ty, q.tx) * 180 / Math.PI * 10) / 10; }
const partnerOf = o => o && o.pair ? S.ornaments.find(x => x.id === o.pair && x.pair === o.id) || null : null;
function mirrorInto(o, p) { Object.assign(p, { x: f2(ART - o.x), y: o.y, rot: -o.rot, r: o.r, color: o.color, color2: o.color2, style: o.style, col: o.col, lcol: o.lcol, colSet: o.colSet, flip: !o.flip, type: o.type }); if (o.follow) p.follow = { ...o.follow, t: -(o.follow.t || 0) }; else delete p.follow; }
function syncOrns() { const done = new Set(), lead = curOrn();
  const order = lead ? [lead, ...S.ornaments.filter(x => x !== lead)] : S.ornaments;
  for (const o of order) { if (done.has(o.id)) continue; done.add(o.id); applyFollow(o); const p = partnerOf(o); if (p) { done.add(p.id); mirrorInto(o, p); } } }
function linkMirrors(list) { for (const o of list) { if (o.pair && !list.some(x => x.id === o.pair)) delete o.pair; }
  for (const o of list) { if (o.pair) continue; const p = list.find(x => x !== o && !x.pair && x.type === o.type && Math.abs(x.x - (ART - o.x)) < 0.6 && Math.abs(x.y - o.y) < 0.6 && x.r === o.r && Math.abs((x.rot || 0) + (o.rot || 0)) < 0.6 && Math.abs(o.x - C) > 0.6); if (p) { o.pair = p.id; p.pair = o.id; } } return list; }
function render() {
  const bgFill = S.bg === 'color' ? S.bgColor : 'none';
  syncOrns();
  stage.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`);
  stage.innerHTML = `<rect x="0" y="0" width="${ART}" height="${ART}" fill="${bgFill}" stroke="#6b5f50" stroke-dasharray="6 6" data-k="bg"/>` + buildArt(true) + laserOverlay() + (window.FR ? FR.overlay() : '');
  persist();
}
function syncUI() {
  document.querySelectorAll('[data-b]').forEach(el => {
    const [scope, key] = el.dataset.b.split('.'); const o = target(scope);
    el.disabled = !o; if (!o) return;
    if (el.type === 'checkbox') el.checked = !!o[key]; else el.value = o[key];
    const out = el.nextElementSibling; if (out && out.tagName === 'OUTPUT') out.textContent = o[key];
  });
  if ($('holeOn')) { const h = S.hole; $('holeOn').checked = h.on; if (document.activeElement !== $('holeD')) $('holeD').value = h.d; $('holeD').disabled = $('holeSnap').disabled = false;
    const c = holeCheck(), i = $('holeInfo'); i.hidden = !h.on; i.classList.toggle('holewarn', !!(c && c.warn));
    let ht = !h.on ? '' : !c ? 'Drag the blue circle to place it.' : c.warn ? (c.inside ? `Too close to the edge: only ${Math.max(0, c.mm).toFixed(1)} mm of wood left (needs at least 2 mm). Drag it in or tap Snap to top.` : 'The hole is outside the outer cut. Drag it in or tap Snap to top.') : `Drag the circle to move it. ${c.mm.toFixed(1)} mm of wood to the edge at ${f2(Math.min(+$('lzW').value, +$('lzH').value))} mm size. Laser: cut in the Cut inside step, before the outside cut.`;
    if (h.on && curShape() && curShape().trimOn && !ptInTrimmed(curShape(), h.x, h.y)) { ht = 'The hanging hole is outside the trimmed shape. It has not been deleted — drag it onto the kept side or tap Snap to top.'; i.classList.add('holewarn'); }
    i.textContent = ht; }
  const sh = SB().shape;
  document.querySelectorAll('[data-shapes]').forEach(e => e.hidden = !e.dataset.shapes.split(' ').includes(sh));
  const trOn = !!(curShape() && curShape().trimOn); if ($('trimFields')) $('trimFields').hidden = !trOn; if ($('trimOn')) $('trimOn').checked = trOn;
  if (trOn && curShape()) { const o = curShape(); if (document.activeElement !== $('trimAng')) $('trimAng').value = +o.trimAng || 0; if (document.activeElement !== $('trimPos')) $('trimPos').value = +o.trimPos || 0; $('trimAngOut') && ($('trimAngOut').textContent = (+o.trimAng || 0) + '°');
    const mm = Math.abs(+o.trimPos || 0) / 100 * o.base.rx * (o.scale || 1) * mmPerArt(); $('trimPosOut') && ($('trimPosOut').textContent = (+o.trimPos || 0) + '%'); if ($('trimPosHint')) $('trimPosHint').textContent = (+o.trimPos || 0) === 0 ? 'Through the centre (a half-circle on a circle). About 0 mm from centre at your laser page size.' : (o.trimPos + '% of the radius — about ' + f2(mm) + ' mm from centre at your laser page size.');
    if ($('trimKeep')) $('trimKeep').value = +o.trimKeep === -1 ? '-1' : '1'; }
  if ($('trimWarn')) { const w = trimWarnText(); $('trimWarn').hidden = !w; $('trimWarn').textContent = w; $('trimWarn').classList.toggle('holewarn', !!w); }
  const mg = maxInnerGap(); $('gapWarn').hidden = !(SB().gap > mg); $('gapWarn').textContent = `Ring gap limited to ${Math.floor(mg)} for this shape so the inner line can't fold over itself.`;
  const order = S.shapes.slice().reverse();
  $('shapeSel').innerHTML = order.map(s => `<option value="${s.id}"${s === curShape() ? ' selected' : ''}>${s.visible === false ? '🚫 ' : ''}${esc(s.name)} · ${s.base.shape}</option>`).join('');
  $('shapeVis').textContent = curShape().visible === false ? 'Show' : 'Hide'; $('shapeDel').disabled = S.shapes.length < 2;
  $('shapeUp').disabled = curShape() === S.shapes[S.shapes.length - 1]; $('shapeDown').disabled = curShape() === S.shapes[0];
  $('layerSel').innerHTML = S.layers.filter(l => shapeOf(l) === curShape()).map(l => `<option value="${l.id}"${l.id === sel.layer ? ' selected' : ''}>${esc(l.text || '(empty)')} · ${l.side}</option>`).join('');
  $('layerFields').hidden = !curLayer();
  const free = !!(curLayer() && curLayer().free);
  $('freeSideRow').hidden = free; $('freeRingRow').hidden = free; $('layerLiftRow').hidden = free; $('dupOpp').hidden = free;
  $('layerRotateRow').hidden = free; $('freeRotateRow').hidden = !free;
  $('freeTextControls').hidden = !free; $('centreFree').hidden = !free; $('layerRotateRow').title = free ? 'Rotate the whole line of text' : 'Move curved text around its path';
  const n = sel.letters.length;
  $('letterBox').hidden = !n; $('letterNone').hidden = !!n;
  if (n) {
    const names = sel.letters.slice(0, 12).map(s => { const L = S.layers.find(x => x.id === s.l); return (L && L.text[s.i]) || '?'; });
    $('letterName').textContent = `${n} letter${n > 1 ? 's' : ''} selected: ${names.join(' ')}${n > 12 ? ' …' : ''}`;
    const o = selObjs()[0] || {};
    document.querySelectorAll('[data-rel]').forEach(el => { const v = el.dataset.rel === 'rot' ? (o.rot || 0) : (o.scale || 1); el.value = v; el._prev = +el.value; el.nextElementSibling.textContent = n > 1 ? 'rel' : v; });
  }
  $('selCount').hidden = !n; $('selCount').textContent = n + ' sel';
  document.querySelectorAll('.multitog').forEach(b => b.setAttribute('aria-pressed', mode.multi));
  $('multiBtn2').textContent = '✚ Multi-select: ' + (mode.multi ? 'on' : 'off');
  $('dragMode').classList.toggle('pan', mode.pan); $('dragMode').innerHTML = mode.pan ? '✋<span class="tl"> Pan</span>' : '▭<span class="tl"> Box</span>';
  const im = IM(); if (im) document.querySelectorAll('[data-imgmodes]').forEach(e => e.hidden = !e.dataset.imgmodes.split(' ').includes(im.mode));
  if (im && im.mode === 'trace') { const pr = procImage(im); $('traceInfo').textContent = pr && pr.paths ? `Traced ${pr.paths.length} vector shape${pr.paths.length === 1 ? '' : 's'}; they export as true paths in SVG and PDF.` : 'Tracing…'; }
  const oc = curOrn(); if (oc) { const f = oc.follow || {}, fo = !!f.on;
    document.querySelectorAll('[data-op]').forEach(el => { const k = el.dataset.op, v = k === 'x' ? Math.round(oc.x - C) : k === 'y' ? Math.round(oc.y - C) : k === 't' ? Math.round(f.t || 0) : Math.round(f.off || 0); if (document.activeElement !== el) el.value = v; el.nextElementSibling.textContent = el.value; });
    $('ornFollow').checked = fo; $('ornFree').hidden = fo; $('ornPathF').hidden = !fo; $('ornTurn').checked = !!f.turn; $('ornPath').value = f.path || 'outer'; $('ornRotRow').hidden = fo && !!f.turn;
    $('ornShapeSel').innerHTML = S.shapes.map(x => `<option value="${x.id}">${x.name}</option>`).join(''); $('ornShapeSel').value = f.shape || S.shapes[0].id; $('ornShapeSel').parentElement.hidden = S.shapes.length < 2;
    const pr = partnerOf(oc); $('ornLink').hidden = !pr; $('mirrorOrn').hidden = !!pr; }
  const isLineOrn = curOrn() && curOrn().style === 'line'; $('ornWidthRow').hidden = !isLineOrn; $('ornWidthHint').hidden = !isLineOrn; if (isLineOrn && document.activeElement !== $('ornWidth')) $('ornWidth').value = isLineOrn.lineWidth > 0 ? String(isLineOrn.lineWidth) : '';
  syncOrnStyle(); $('ornFields').hidden = !curOrn(); $('ornWidthRow').hidden = !isLineOrn || $('ornFields').hidden; $('ornWidthHint').hidden = $('ornWidthRow').hidden; $('ornBerry').hidden = !(curOrn() && /holly/.test(curOrn().type)); $('ornNone').hidden = !!curOrn() || !S.ornaments.length;
  $('imgFields').hidden = !IM(); $('imgClipRow').hidden = false; if (IM()) { const im = IM(); $('imgClipLine').innerHTML = S.shapes.map(x => ['inner', 'outer'].map(l => `<option value="${x.id}|${l}">${esc(x.name)} – ${l} line</option>`).join('')).join(''); $('imgClipLine').value = clipShapeOf(im).id + '|' + (im.clipLine || 'inner'); $('imgClipLine').parentElement.hidden = clipOf(im) === 'free' || clipOf(im) === 'frame'; } if (window.FR) FR.sync(); document.querySelectorAll('[data-slotbtn]').forEach(b => b.setAttribute('aria-pressed', String((sel.slot || 1) === +b.dataset.slotbtn)));
  $('imgSel').innerHTML = S.images.length ? S.images.slice().reverse().map(i => `<option value="${i.id}"${i.id === sel.slot ? ' selected' : ''}>${imgName(i)}</option>`).join('') : '<option value="">No image layers yet</option>';
  ['imgRen', 'imgUp', 'imgDown', 'delImg'].forEach(k => $(k).disabled = !IM()); $('imgUploadRow').hidden = !IM(); $('imgDepth').value = IM() && IM().behind ? 'behind' : 'front';
  $('imgSlotHint').textContent = !S.images.length ? 'Tap + Add image layer to add a picture, logo or map. You can add as many as you like.' : !IM() ? 'Pick an image layer above.' : (IM().behind ? 'This layer sits behind everything (good for a map). ' : 'This layer sits inside your design. ') + (IM().src ? '' : 'Tap Upload to choose its picture.');
  $('swatches').innerHTML = S.swatches.map(c => `<button style="background:${c}" data-c="${c}" title="${c}"></button>`).join('');
  laserUI(); if (curLayer()) $('fontSel').style.fontFamily = `'WF ${curLayer().font}'`;
  $('undoBtn').disabled = hist.i <= 0; $('redoBtn').disabled = hist.i >= hist.stack.length - 1;
}
function target(scope) {
  return scope === 'shape' ? curShape() : scope === 'base' ? SB() : scope === 'layer' ? curLayer() : scope === 'orn' ? curOrn() : scope === 'img' ? IM() : scope === 'doc' ? S : null;
}
const ORN_LABEL = { star: 'Star', dot: 'Dot', holly1: 'Holly', holly2: 'Holly', note: 'Note', notes: 'Notes', heart: 'Heart', bolt: 'Thunderbolt', dots: 'Dots' };
function railLabel(kind, obj) {
  if (kind === 'text') { const t = (obj.text || '').trim(); return (obj.free ? '↔ ' : 'T ') + (t ? t.slice(0, 16) : '(empty)'); }
  if (kind === 'orn') return ORN_LABEL[obj.type] || 'Ornament';
  if (kind === 'img') return (obj.name || 'Image').slice(0, 16);
  if (kind === 'shape') return (obj.name || obj.base.shape).slice(0, 16);
  return 'Layer';
}
function railOn(it) {
  if (it.kind === 'orn') return sel.orn === it.id;
  if (it.kind === 'img') return !!sel.img && sel.slot === it.id;
  if (it.kind === 'text') return !sel.orn && !sel.img && sel.layer === it.id;
  if (it.kind === 'shape') return sel.shape === it.id && !sel.orn && !sel.img && !sel.letters.length;
  return false;
}
function selectRail(kind, id) {
  sel.letters = [];
  if (kind === 'text') {
    const L = S.layers.find(l => l.id === id); if (!L) return;
    sel.layer = id; sel.orn = null; sel.img = false; sel.shape = shapeOf(L).id;
    openSec('sec-text');
  } else if (kind === 'orn') {
    sel.orn = id; sel.img = false; openSec('sec-orn');
  } else if (kind === 'img') {
    sel.slot = id; sel.img = true; sel.orn = null; openSec('sec-img');
  } else if (kind === 'shape') {
    sel.shape = id; sel.orn = null; sel.img = false; fixSel(); openSec('sec-shape');
  }
  try { if (isSheet() && panel.dataset.snap === 'collapsed') setSnap('small'); } catch (e) { /* */ }
  update();
}
function renderLayerRail() {
  const track = $('layerRailTrack'), count = $('layerRailCount'), rail = $('layerRail');
  if (!track || !count) return;
  const items = [];
  if (S.shapes.length > 1) S.shapes.slice().reverse().forEach(sh => items.push({ kind: 'shape', id: sh.id, label: '⬡ ' + railLabel('shape', sh) }));
  S.layers.forEach(l => items.push({ kind: 'text', id: l.id, label: railLabel('text', l) }));
  S.ornaments.forEach(o => items.push({ kind: 'orn', id: o.id, label: '✦ ' + railLabel('orn', o) }));
  S.images.slice().reverse().forEach(im => items.push({ kind: 'img', id: im.id, label: '🖼 ' + railLabel('img', im) }));
  count.textContent = items.length + ' layer' + (items.length === 1 ? '' : 's');
  if (rail) rail.hidden = items.length === 0;
  const html = items.map(it => `<button type="button" class="lrchip${railOn(it) ? ' on' : ''}" data-rk="${it.kind}" data-rid="${it.id}" title="${esc(it.label)}">${esc(it.label)}</button>`).join('');
  if (track.dataset.html === html) return; // skip DOM thrash on phone
  track.dataset.html = html; track.innerHTML = html;
}
function update() { render(); syncUI(); renderLayerRail(); }
function commit() {
  const snap = JSON.stringify(S);
  if (hist.stack[hist.i] === snap) return;
  hist.stack = hist.stack.slice(0, hist.i + 1); hist.stack.push(snap);
  if (hist.stack.length > 100) hist.stack.shift(); hist.i = hist.stack.length - 1;
  syncUI();
}
function restore(snap) { S = JSON.parse(snap); geoCache.key = ''; fixSel(); update(); }
function sanitize(raw) {
  const d = defaults(), o = raw || {};
  const st = { name: typeof o.name === 'string' ? o.name.slice(0, 60) : '', bg: o.bg === 'color' ? 'color' : 'transparent', bgColor: o.bgColor || d.bgColor,
    shapes: Array.isArray(o.shapes) && o.shapes.length ? o.shapes.map((x, i) => Object.assign(newShape('Layer ' + (i + 1)), x, { base: Object.assign(baseDefaults(), x.base || {}) })) : [newShape('Layer 1', o.base)], swatches: Array.isArray(o.swatches) ? o.swatches : d.swatches,
    layers: Array.isArray(o.layers) ? o.layers.map(l => Object.assign(newLayer('', 'top'), l)) : d.layers,
    ornaments: linkMirrors(Array.isArray(o.ornaments) ? o.ornaments.filter(x => x && ORN_TYPES.includes(x.type)).map(x => ({ ...x, style: x.style === 'line' ? 'line' : 'fill', ...(x.col ? { col: true, lcol: x.lcol === 'line' ? 'line' : 'fill' } : { col: undefined, lcol: undefined }) })) : d.ornaments),
    images: (Array.isArray(o.images) ? o.images : []).filter(x => x && x.src).map((x, i) => Object.assign(imgDefaults(), { id: uid(), name: 'Image ' + (i + 1) }, x)),
    laser: o.laser && typeof o.laser === 'object' ? Object.assign({}, o.laser) : {},
    hole: Object.assign({ on: false, x: 500, y: 150, d: 4 }, o.hole && typeof o.hole === 'object' ? o.hole : {}),
    imports: Array.isArray(o.imports) ? o.imports.filter(x => x && (x.d || x.dMm)).map(x => ({ id: x.id || uid(), name: x.name || 'Imported line', role: x.role || 'etch', d: x.d || x.dMm, closed: !!x.closed, ...(+x.strokeMm > 0 ? { strokeMm: +x.strokeMm } : {}) })) : [] };
  st.hole.on = !!st.hole.on; st.hole.x = +st.hole.x || C; st.hole.y = +st.hole.y || 150; st.hole.d = +st.hole.d > 0 ? +st.hole.d : 4;
  for (const sh of st.shapes) { if (!['circle', 'ellipse', 'polygon', 'star', 'heart', 'aus', 'auss'].includes(sh.base.shape)) sh.base.shape = 'circle'; ['x', 'y', 'rot'].forEach(k => { sh[k] = +sh[k] || 0; }); sh.scale = +sh.scale || 1; }
  if (!(Array.isArray(o.images) && o.images.some(x => x && x.src))) { // older projects: centre picture -> image layer 1, background picture -> image layer 2
    const lz = st.laser;
    [[o.image, 'img', 'Image 1', false], [o.image2, 'img2', 'Image 2 (map)', true]].forEach(([x, k, nm, bh]) => { if (!x || !x.src) return; const im = Object.assign(imgDefaults(), x, { id: uid(), name: nm, behind: bh }); st.images.push(im); if (lz[k]) { lz['img:' + im.id] = lz[k]; } delete lz[k]; });
    st.images.reverse(); st.images.sort((a, b) => b.behind - a.behind); }
  for (const im of st.images) { if (!CLIPS.includes(im.clipMode)) im.clipMode = im.clip ? 'clip' : 'free'; if (!im.clipLine) im.clipLine = 'inner'; }
  const ids = new Set(st.shapes.map(x => x.id)); st.layers.forEach(l => { if (!ids.has(l.shape)) l.shape = st.shapes[0].id; });
  return st; // anything else in old data (frames, templates, packs…) is dropped
}
function fixSel() {
  if (!S.shapes.some(s => s.id === sel.shape)) sel.shape = S.shapes[0].id;
  if (!curLayer() || shapeOf(curLayer()) !== curShape()) { const f = S.layers.find(l => shapeOf(l) === curShape()); sel.layer = f ? f.id : null; } if (!curOrn()) sel.orn = null; if (!IM()) { sel.img = false; sel.slot = S.images.length ? S.images[S.images.length - 1].id : null; } sel.letters = sel.letters.filter(s => { const L = S.layers.find(x => x.id === s.l); return L && s.i < L.text.length; }); }
// ---- projects: autosave "last session" + named projects kept in this browser ----
const PROJS = 'wayland-forge-projects-v1', META = 'wayland-forge-session-v1';
// ---- storage: IndexedDB (large quota) with an in-memory copy so reads stay instant ----
const KEYS = [STORE, META, PROJS], mem = {}; let idb = null, kvWarned = 0;
const idbReq = q => new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
async function kvLoad() {
  try { const q = indexedDB.open('wayland-forge', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv');
    idb = await idbReq(q);
    for (const k of KEYS) { const v = await idbReq(idb.transaction('kv').objectStore('kv').get(k)); if (v != null) mem[k] = v; }
    let moved = false; for (const k of KEYS) { const v = localStorage.getItem(k); if (v != null && mem[k] == null) { mem[k] = v; await kvPut(k, v); moved = true; } }
    if (moved) for (const k of KEYS) if (mem[k] != null && localStorage.getItem(k) != null) { const t = await idbReq(idb.transaction('kv').objectStore('kv').get(k)); if (t === mem[k]) localStorage.removeItem(k); }
  } catch (e) { console.warn('IndexedDB unavailable, using localStorage', e); idb = null; for (const k of KEYS) { const v = localStorage.getItem(k); if (v != null) mem[k] = v; } }
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* */ }
}
function kvPut(k, v) { if (!idb) { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return Promise.resolve(); }
  return new Promise((ok, no) => { const t = idb.transaction('kv', 'readwrite'); v == null ? t.objectStore('kv').delete(k) : t.objectStore('kv').put(v, k); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); }); }
const kvGet = k => mem[k] == null ? null : mem[k];
function kvSet(k, v) { mem[k] = v; kvPut(k, v).catch(e => { console.warn(e); if (Date.now() - kvWarned > 20000) { kvWarned = Date.now(); alert('This device has run out of storage for Wayland Forge projects (' + mb(v.length) + ' needed). Your design is still open - use Download file in the Projects section to keep a copy, or delete old projects.'); } }); return true; }
function kvDel(k) { delete mem[k]; kvPut(k, null).catch(() => {}); }
const mb = n => (n / 1048576 < 0.1 ? '<0.1' : (n / 1048576).toFixed(1)) + ' MB';
let homeOpen = true, projId = null;
const pid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); // stable, unique across devices
const readProjs = () => { try { const a = JSON.parse(kvGet(PROJS) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
function migrateProjs() { const a = readProjs(), seen = new Set(); let ch = false; // give every project a unique id + updated time, keeping all of them
  for (const x of a) { if (!x.id || x.id === 'last' || seen.has(x.id)) { x.id = pid(); ch = true; } seen.add(x.id); if (!(x.updated > 0)) { x.updated = Date.now(); ch = true; } if (!x.name) { x.name = 'Untitled'; ch = true; } }
  if (ch) writeProjs(a, true); }
const writeProjs = (a, quiet) => { try { const ok = kvSet(PROJS, JSON.stringify(a)); if (ok && !quiet && window.wfSyncSoon) wfSyncSoon(); return ok; } catch (e) { alert('Not enough space in this browser to save the project (a large picture?). Use Download file instead.'); return false; } };
function saveNow() { nameBtnUI(); if (homeOpen) return; try { kvSet(STORE, JSON.stringify(S)); kvSet(META, JSON.stringify({ projId, t: Date.now() })); } catch (e) { /* storage full (large image) */ }
  if (projId) { const a = readProjs(), x = a.find(q => q.id === projId); if (x && JSON.stringify(x.state) !== JSON.stringify(S)) { x.state = JSON.parse(JSON.stringify(S)); x.updated = Date.now(); writeProjs(a); } } } // only a real change counts as newer (matters for sync); deep-clone so editor edits don't mutate the Projects list
let saveT; function persist() { if (homeOpen) return; clearTimeout(saveT); saveT = setTimeout(saveNow, 300); }

// ---------- control bindings ----------
document.querySelectorAll('[data-b]').forEach(el => {
  el.addEventListener('input', () => {
    const [scope, key] = el.dataset.b.split('.'); const o = target(scope); if (!o) return;
    o[key] = el.type === 'checkbox' ? el.checked : (el.type === 'range' || el.type === 'number') ? parseFloat(el.value) : el.value;
    if (scope === 'layer' && key === 'text') fixSel();
    if (scope === 'orn' && key === 'style') { const pr = partnerOf(o); if (pr) pr.style = o.style; }
    if (scope === 'shape' && key === 'trimOn' && o.trimOn) { if (o.trimAng == null) o.trimAng = 0; if (o.trimPos == null) o.trimPos = 0; if (o.trimKeep == null) o.trimKeep = 1; }
    const out = el.nextElementSibling; if (out && out.tagName === 'OUTPUT') out.textContent = o[key];
    render(); if (scope === 'layer') renderLayerRail(); if (scope === 'base' || scope === 'img') syncUI();
    if (el.tagName === 'SELECT' || el.type === 'checkbox') { syncUI(); commit(); }
  });
  el.addEventListener('change', commit);
});
$('fontSel').innerHTML = [...new Set(FONTS.map(f => f[2]))].map(g => `<optgroup label="${g}">` + FONTS.filter(f => f[2] === g).map(f => `<option style="font-family:'WF ${f[0]}'">${f[0]}</option>`).join('') + '</optgroup>').join('');
$('fontSel').addEventListener('change', () => { const L = curLayer(); if (L && SCRIPT.has(L.font) && L.spacing > 0) { L.spacing = 0; update(); commit(); } $('fontSel').style.fontFamily = `'WF ${$('fontSel').value}'`; });
$('layerSel').addEventListener('change', e => { sel.layer = e.target.value; update(); });
const act = (id, fn) => $(id).addEventListener('click', () => { fn(); fixSel(); update(); commit(); });
act('addLayer', () => { const L = newLayer('NEW TEXT', 'top'), sh = curShape(), used = S.layers.filter(l => !l.free && l.text && shapeOf(l) === sh).map(l => l.side + ':' + l.ring);
  const slot = [['top', 'between'], ['bottom', 'between'], ['top', 'inner'], ['bottom', 'inner'], ['top', 'outer'], ['bottom', 'outer']].find(([s, r]) => !used.includes(s + ':' + r)) || ['top', 'inner']; // first free spot on this shape, so new text doesn't land on top of existing words
  L.side = slot[0]; L.ring = slot[1]; L.shape = sh.id; S.layers.push(L); sel.layer = L.id; sel.letters = []; sel.orn = null; sel.img = false; openSec('sec-text');
  setTimeout(() => { const el = document.querySelector('[data-b="layer.text"]'); if (el) { el.focus(); el.select(); } }, 0); });
// v50: one obvious way to add more text on the CURRENT shape (no new shape layer, outline or cut)
async function addTextAsk() { const sh = curShape(), many = S.shapes.length > 1;
  const k = await askDlg('Add text' + (many ? ' on "' + sh.name + '"' : '') + ' - no new outline or cut', [['curved', 'Curved – follows the shape', 'accent'], ['free', 'Straight (free text)'], [null, 'Cancel']]);
  if (k === 'curved') $('addLayer').click(); else if (k === 'free') $('addFreeLayer').click(); }
$('addTextBtn') && ($('addTextBtn').onclick = addTextAsk); $('railAddText') && ($('railAddText').onclick = addTextAsk);
act('addFreeLayer', () => { const L = newLayer('Your text', 'top'); L.free = true; L.x = C; L.y = C; L.rot = 0; L.size = 70; L.shape = curShape().id;
  S.layers.push(L); sel.layer = L.id; sel.letters = []; sel.orn = null; sel.img = false; openSec('sec-text');
  setTimeout(() => { const el = document.querySelector('[data-b="layer.text"]'); if (el) { el.focus(); el.select(); } }, 0); });
act('delLayer', () => { S.layers = S.layers.filter(l => l.id !== sel.layer); });
act('centreFree', () => { const L = curLayer(); if (L && L.free) { L.x = C; L.y = C; L.rot = 0; } });
act('dupOpp', () => { const L = curLayer(); if (!L) return; const c = JSON.parse(JSON.stringify(L)); c.id = uid(); c.side = L.side === 'top' ? 'bottom' : 'top'; c.offset = -L.offset; S.layers.push(c); sel.layer = c.id; });
act('resetLetter', () => { for (const s of sel.letters) { const L = S.layers.find(x => x.id === s.l); if (L) delete L.letters[s.i]; } });
act('resetLetters', () => { const L = curLayer(); if (L) L.letters = {}; });

// ---- v57: Outline / Fill / Colour per ornament ----
const ORN_SW = ['#d32029', '#f2c200', '#1f6b34', '#1d3f8f', '#e07b1c', '#7b3fa0', '#e58aa8', '#8b5a2b', '#1b1b1b', '#ffffff'];
const ornStyleOf = o => o.col ? 'colour' : o.style === 'line' ? 'line' : 'fill';
function setOrnStyle(o, v) { if (!o) return; const pr = partnerOf(o);
  for (const x of pr ? [o, pr] : [o]) {
    if (v === 'colour') { if (!x.col) { x.lcol = x.style === 'line' ? 'line' : 'fill'; if (!x.colSet && ORN_COL[x.type]) x.color = ORN_COL[x.type]; } x.col = true; x.style = 'fill'; }
    else { delete x.col; delete x.lcol; x.style = v === 'line' ? 'line' : 'fill'; } }
  update(); commit(); }
function setOrnColour(o, c, berry) { if (!o) return; const pr = partnerOf(o);
  for (const x of pr ? [o, pr] : [o]) { if (berry) x.color2 = c; else { x.color = c; x.colSet = true; } }
  update(); commit(); }
$('ornStyleBtns').addEventListener('click', e => { const b = e.target.closest('[data-ost]'); if (b) setOrnStyle(curOrn(), b.dataset.ost); });
$('ornColPick').addEventListener('input', () => setOrnColour(curOrn(), $('ornColPick').value, false));
$('ornSwatches').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) setOrnColour(curOrn(), b.dataset.c, false); });
$('ornBerrySw').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) setOrnColour(curOrn(), b.dataset.c, true); });
$('ornLaserCol').addEventListener('change', () => { const o = curOrn(); if (!o) return; const v = $('ornLaserCol').value === 'line' ? 'line' : 'fill', pr = partnerOf(o); o.lcol = v; if (pr) pr.lcol = v; update(); commit(); });
function syncOrnStyle() { const o = curOrn(), st = o ? ornStyleOf(o) : '';
  document.querySelectorAll('#ornStyleBtns [data-ost]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.ost === st)));
  $('ornColBox').hidden = !o || st !== 'colour';
  if (o && st === 'colour') { const sw = (c, cur) => `<button type="button" data-c="${c}" style="background:${c}" aria-pressed="${String(c).toLowerCase() === String(cur || '').toLowerCase()}" title="${c}"></button>`;
    if (document.activeElement !== $('ornColPick')) $('ornColPick').value = /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : '#1b1b1b';
    $('ornSwatches').innerHTML = [...new Set([...ORN_SW, ...(S.swatches || []).filter(c => /^#[0-9a-f]{6}$/i.test(c))])].map(c => sw(c, o.color)).join('');
    const holly = /holly/.test(o.type); $('ornBerry2Row').hidden = !holly;
    if (holly) $('ornBerrySw').innerHTML = ['#c0262d', '#d32029', '#8b1e1e', '#e58aa8', '#f2c200', '#1b1b1b'].map(c => sw(c, o.color2)).join('');
    $('ornLaserCol').value = o.lcol === 'line' ? 'line' : 'fill'; } }
const addOrn = type => { const o = { id: uid(), type, style: 'fill', x: C, y: C, r: ORN_R[type] || 20, rot: 0, color: (type === 'holly1' || type === 'holly2') ? '#1f6b34' : SB().stroke, ...(type === 'holly1' || type === 'holly2' ? { color2: '#c0262d' } : {}) }; S.ornaments.push(o); sel.orn = o.id; };
act('addHeart', () => addOrn('heart')); act('addBolt', () => addOrn('bolt')); act('addDots', () => addOrn('dots'));
act('addStar', () => addOrn('star')); act('addDot', () => addOrn('dot')); act('addHolly1', () => addOrn('holly1')); act('addHolly2', () => addOrn('holly2')); act('addNote', () => addOrn('note')); act('addNotes', () => addOrn('notes'));
act('ornStyleAll', () => { const o = curOrn(); if (!o) return; const v = o.style === 'line' ? 'line' : 'fill', c = !!o.col, lc = o.lcol === 'line' ? 'line' : 'fill'; S.ornaments.forEach(x => { x.style = v; if (c) { x.col = true; x.lcol = lc; } else { delete x.col; delete x.lcol; } }); toast('All ornaments set to ' + (c ? 'Colour' : v === 'line' ? 'Line (outline)' : 'Fill (solid)')); });
$('ornWidth').placeholder = 'Suggest 0.6'; $('ornWidth').addEventListener('change', () => { const o = curOrn(); if (!o || o.style !== 'line') return; const v = +$('ornWidth').value;
  if (!(v >= 0.1 && v <= 1.2)) { $('ornWidth').value = o.lineWidth > 0 ? String(o.lineWidth) : ''; return; }
  o.lineWidth = Math.round(v * 10) / 10; const pr = partnerOf(o); if (pr && pr.style === 'line') pr.lineWidth = o.lineWidth; // applies only when Line (outline) is selected (deliberate laser/output opt-in)
  update(); commit(); o; });
act('ornWidthAll', () => { const o = curOrn(); if (!o || o.style !== 'line') return; const w = o.lineWidth || 0.6; S.ornaments.forEach(x => { if (x.style === 'line') x.lineWidth = w; }); toast('Line (outline) ornaments use ' + w + ' mm width'); });
act('mirrorOrn', () => { const o = curOrn(); if (!o) return; const c = { ...o, id: uid(), follow: o.follow ? { ...o.follow } : undefined }; if (Math.abs(o.x - C) < 1) o.x = C - 120; c.pair = o.id; o.pair = c.id; mirrorInto(o, c); S.ornaments.push(c); sel.orn = c.id; });
act('delOrn', () => { const p = partnerOf(curOrn()); if (p) delete p.pair; S.ornaments = S.ornaments.filter(o => o.id !== sel.orn); });
act('clearOrn', () => { S.ornaments = []; });
$('holeOn').addEventListener('change', () => { S.hole.on = $('holeOn').checked; if (S.hole.on && !S.hole.placed) { holeSnap(); S.hole.placed = 1; } update(); commit(); });
$('holeD').addEventListener('change', () => { const v = +$('holeD').value; if (v > 0 && v <= 30) S.hole.d = Math.round(v * 100) / 100; update(); commit(); });
act('holeSnap', () => { S.hole.on = true; S.hole.placed = 1; holeSnap(); });
act('centreImg', () => { const im = IM(); if (im) { im.x = C; im.y = C; } });
act('fitImg', () => { const im = IM(); if (im) Object.assign(im, fitInside(im)); });
act('fillImg', () => { const im = IM(); if (im) Object.assign(im, fillInner(im), { clipMode: 'clip', clip: true }); });
$('imgClipLine').addEventListener('change', e => { const im = IM(); if (!im) return; const [id, l] = e.target.value.split('|'); im.clipShape = id; im.clipLine = l; update(); commit(); });
$('imgSel').addEventListener('change', e => { sel.slot = e.target.value; sel.img = !!(IM() && IM().src); sel.orn = null; sel.letters = []; update(); });
$('imgDepth').addEventListener('change', e => { const im = IM(); if (!im) return; im.behind = e.target.value === 'behind'; update(); commit(); });
function addImageLayer(behind) { const n = S.images.length + 1, im = Object.assign(imgDefaults(), { id: uid(), name: 'Image ' + n + (behind ? ' (map)' : ''), behind: !!behind, src: null });
  S.images.push(im); sel.slot = im.id; sel.img = false; sel.orn = null; sel.letters = []; $('addPicMenu').hidden = true; openSec('sec-img'); update(); commit(); $('imgFile').click(); }
$('addPicBtn').onclick = () => { $('addPicMenu').hidden = !$('addPicMenu').hidden; };
document.querySelectorAll('[data-addpicopen]').forEach(b => b.onclick = () => { $('addPicMenu').hidden = false; $('addPicMenu').scrollIntoView({ block: 'nearest' }); });
document.querySelectorAll('[data-addpic]').forEach(b => b.onclick = () => { const v = b.dataset.addpic; if (v === '0') { $('addPicMenu').hidden = true; return; } addImageLayer(v === '2'); });
act('imgRen', () => { const im = IM(); if (!im) return; const n = prompt('Name this image layer', im.name || ''); if (n) im.name = n.slice(0, 40); });
const imgMove = d => { const i = S.images.findIndex(x => x.id === sel.slot), j = i + d; if (i < 0 || j < 0 || j >= S.images.length) return; [S.images[i], S.images[j]] = [S.images[j], S.images[i]]; };
act('imgUp', () => imgMove(1)); act('imgDown', () => imgMove(-1));
act('delImg', () => { const im = IM(); if (!im) return; if (im.src && !confirm(`Delete image layer "${im.name || 'Image'}"?`)) return; setIM(null); sel.slot = null; });
act('addSwatch', () => { const c = $('swatchPick').value; if (!S.swatches.includes(c)) S.swatches.push(c); });
act('newProj', () => { if (confirm('Start a new design? (Your current one stays in Projects.)')) { archiveSession(); openState(defaults(), null); } });
function archiveSession() { // keep an unnamed last session so starting fresh never loses work
  try { const m = JSON.parse(kvGet(META) || '{}'), raw = kvGet(STORE); if (!raw || m.projId) return;
    const st = JSON.parse(raw), d = defaults(); if (JSON.stringify(st.layers.map(l => l.text)) === JSON.stringify(d.layers.map(l => l.text)) && !(st.images || []).length && !st.image && st.shapes && st.shapes.length === 1 && JSON.stringify(st.shapes[0].base) === JSON.stringify(d.shapes[0].base)) return;
    const a = readProjs(); if (a.some(q => JSON.stringify(q.state) === JSON.stringify(st))) { kvSet(META, JSON.stringify({ projId: null, archived: true })); return; } a.unshift({ id: pid(), name: 'Untitled ' + new Date(m.t || Date.now()).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), updated: m.t || Date.now(), state: st }); writeProjs(a); kvSet(META, JSON.stringify({ projId: null, archived: true })); } catch (e) { /* ignore */ } }
function openState(st, id, keepLast) {
  clearTimeout(saveT); saveT = null; drag = null; mode.multi = false;
  if (!keepLast) archiveSession();
  // deep-clone so Projects list / Drive sync never share live objects with the editor
  S = sanitize(JSON.parse(JSON.stringify(st)));
  projId = id;
  sel = { layer: null, shape: S.shapes[0].id, letters: [], orn: null, img: false, slot: null };
  fixSel(); hist.stack = []; hist.i = -1;
  geoCache.key = ''; pathCache.clear(); procCache.clear();
  closeHome();
  try { if (isSheet() && panel.dataset.snap === 'collapsed') setSnap('small'); } catch (e) { /* */ }
  update(); commit(); fitView(); saveNow();
  requestAnimationFrame(() => { try { fitView(); update(); } catch (e) { /* */ } });
}
const slug = t => (String(t || '').normalize('NFKD').replace(/[^A-Za-z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join('') || '').slice(0, 20);
function designName() { return projName() || S.name || ''; }
function nameBtnUI() { const b = $('nameBtn'); if (b) { const n = designName(); b.textContent = (n || 'Untitled') + ' ✎'; b.title = 'Design name (used for file names). Tap to rename.'; } }
function setDesignName(n) { n = String(n || '').trim().slice(0, 60); if (!n) return false;
  if (projId) { const a = readProjs(), x = a.find(q => q.id === projId); if (x) { x.name = n; x.updated = Date.now(); writeProjs(a); } }
  else { const a = readProjs(), id = pid(); a.unshift({ id, name: n, updated: Date.now(), state: S }); if (writeProjs(a)) projId = id; }
  S.name = n; saveNow(); return true; }
function fileBase() { let n = designName();
  if (!n) { const top = slug(S.layers[0] && S.layers[0].text) || 'MyBadge'; const a = prompt('Name this design (used for file names):', top); if (a == null) throw new Error('Export cancelled - no design name.'); setDesignName(slug(a) || top); n = designName(); }
  return slug(n) || 'MyBadge'; }
function projName() { const x = projId && readProjs().find(q => q.id === projId); return x ? x.name : null; }
$('nameBtn') && $('nameBtn').addEventListener('click', () => { const n = prompt('Design name (used for file names):', designName() || slug(S.layers[0] && S.layers[0].text) || 'MyBadge'); if (n != null && setDesignName(n)) toast('Name: ' + designName()); });
function askDlg(msg, btns) { return new Promise(res => { const d = document.createElement('div'); d.className = 'wfask'; d.setAttribute('role', 'dialog');
  d.innerHTML = '<div class="wfaskbox"><p></p><div class="wfaskbtn"></div></div>'; d.querySelector('p').textContent = msg;
  btns.forEach(([k, t, cls]) => { const b = document.createElement('button'); b.textContent = t; if (cls) b.className = cls; b.onclick = () => { d.remove(); res(k); }; d.querySelector('.wfaskbtn').appendChild(b); });
  d.addEventListener('click', e => { if (e.target === d) { d.remove(); res(null); } }); document.body.appendChild(d); }); }
function saveAsNew() { const name = prompt('Name this project:', (projName() ? projName() + ' 2' : (S.layers[0] && S.layers[0].text) || 'My badge')); if (!name || !name.trim()) return;
  const a = readProjs(), id = pid(), st = JSON.parse(JSON.stringify(S)); a.unshift({ id, name: name.trim().slice(0, 60), updated: Date.now(), state: st }); if (writeProjs(a)) { projId = id; saveNow(); toast('Saved to Projects: ' + name.trim()); window.wfSyncSoon && wfSyncSoon(1); } }
act('saveToProjects', async () => { const n = projName();
  if (!n) { const cur = JSON.stringify(S), same = readProjs().find(q => JSON.stringify(q.state) === cur); // identical project already saved: just link to it
    if (same) { projId = same.id; saveNow(); toast('Already in Projects: ' + same.name); return; } return saveAsNew(); }
  const k = await askDlg('Save this design', [['up', 'Update "' + n + '"', 'accent'], ['new', 'Save as new'], [null, 'Cancel']]);
  if (k === 'up') { saveNow(); const a = readProjs(), x = a.find(q => q.id === projId); if (x) { x.updated = Date.now(); writeProjs(a); } toast('Updated: ' + n); window.wfSyncSoon && wfSyncSoon(1); }
  else if (k === 'new') saveAsNew(); });
// ---- home / start screen ----
function showHome(view) { saveNow(); homeOpen = true; document.body.classList.add('home'); $('home').hidden = false; homeView(view || 'main'); }
function closeHome() { homeOpen = false; nameBtnUI(); document.body.classList.remove('home'); $('home').hidden = true; }
function homeView(v) { $('homeMain').hidden = v !== 'main'; $('homeProjs').hidden = v !== 'projs'; window.wfNewsShow && wfNewsShow(); if (v === 'projs') { listProjs(); window.wfSyncOpen && wfSyncOpen(); } }
const ago = t => { if (!t) return ''; const d = new Date(t); return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };
function listProjs() { const a = readProjs(); let m = {}; try { m = JSON.parse(kvGet(META) || '{}'); } catch (e) { /* */ }
  const last = !m.projId && !m.archived && kvGet(STORE);
  const row = (id, name, t, extra) => `<li data-pid="${id}"><button class="po grow" data-pa="open"><b>${esc(name)}</b><span class="dim">${extra || ''}${ago(t)}</span></button>${id === 'last' ? '' : '<button data-pa="ren" title="Rename" aria-label="Rename">✎</button>'}<button data-pa="del" class="danger" title="Delete" aria-label="Delete">✕</button></li>`;
  const sz = x => JSON.stringify(x).length, tot = a.reduce((t, x) => t + sz(x.state), 0) + (last ? last.length : 0);
  const html = (last ? row('last', 'Last session', m.t, 'Only on this device – not synced · ' + mb(last.length) + ' · ') : '') + a.map(x => row(x.id, x.name, x.updated, mb(sz(x.state)) + ' · ')).join('') + (a.length || last ? `<li class="hint">Total used: ${mb(tot)}${idb ? '' : ' (old storage, about 5 MB limit)'}</li>` : '');
  $('projList').innerHTML = html || '<li class="hint">No saved projects yet. Start a New design and tap <b>Save to Projects</b>.</li>'; }
$('projList').addEventListener('click', e => { const b = e.target.closest('[data-pa]'); if (!b) return; const id = b.closest('li').dataset.pid, a = readProjs(), x = a.find(q => q.id === id);
  if (b.dataset.pa === 'open') { if (id === 'last') { try { openState(JSON.parse(kvGet(STORE)), null, true); } catch (er) { alert('Could not open the last session.'); } } else if (x) openState(x.state, x.id); }
  else if (b.dataset.pa === 'ren' && x) { const n = prompt('Rename project:', x.name); if (n) { x.name = n.trim().slice(0, 60); x.updated = Date.now(); writeProjs(a); listProjs(); } }
  else if (b.dataset.pa === 'del') { if (!confirm('Delete "' + (x ? x.name : 'Last session') + '"? This cannot be undone.')) return; if (id === 'last') { kvDel(STORE); kvDel(META); } else { writeProjs(a.filter(q => q.id !== id)); if (projId === id) projId = null; window.wfSyncDel && wfSyncDel(id); } listProjs(); } });
$('homeNew').onclick = () => { archiveSession(); openState(defaults(), null); window.dispatchEvent(new Event('wf-newdesign')); };
$('homeProjects').onclick = () => homeView('projs');
$('homeBack').onclick = () => homeView('main');
($('layerRailTrack') || { addEventListener() {} }).addEventListener('click', e => {
  const b = e.target.closest('[data-rk]'); if (!b) return;
  e.preventDefault(); selectRail(b.dataset.rk, b.dataset.rid);
});
$('homeTour').onclick = () => { if (homeOpen && !$('homeTour').dataset.keep) { archiveSession(); const d = defaults(); d.layers[0].text = 'HAPPY BIRTHDAY'; d.layers[1].text = 'MAX'; openState(d, null); } window.dispatchEvent(new Event('wf-tutorial')); };
$('homeLoad').addEventListener('change', e => { $('loadProj').files = e.target.files; $('loadProj').dispatchEvent(new Event('change')); });
$('homeBtn').onclick = () => showHome('main');
// Direct, labelled routes back to saved projects. Autosave runs first; no save/naming dialog blocks navigation.
$('projectsBtn').onclick = $('changeProjectBtn').onclick = () => { clearTimeout(saveT); saveT = null; showHome('projs'); };
function toast(t) { let el = $('wfToast'); if (!el) { el = document.createElement('div'); el.id = 'wfToast'; document.body.appendChild(el); } el.textContent = t; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 2200); }
// ---------- shape layers ----------
$('shapeSel').addEventListener('change', e => { sel.shape = e.target.value; sel.letters = []; fixSel(); update(); });
$('addShape').addEventListener('change', e => { const t = e.target.value; e.target.value = ''; if (!t) return;
  const half = t === 'halfcircle', kind = half ? 'circle' : t;
  const sh = newShape('Layer ' + (S.shapes.length + 1), { shape: kind, rx: 200, ry: kind === 'circle' ? 200 : 160, gap: 70, width: 6 });
  if (half) { sh.trimOn = true; sh.trimAng = 0; sh.trimPos = 0; sh.trimKeep = 1; sh.name = 'Half circle'; }
  S.shapes.push(sh); const L = newLayer('NEW TEXT', 'top'); L.size = 40; L.spacing = 2; L.shape = sh.id; S.layers.push(L);
  sel.shape = sh.id; sel.layer = L.id; sel.letters = []; fixSel(); update(); commit(); openSec('sec-shape'); });
act('shapeDup', () => { const o = curShape(), c = JSON.parse(JSON.stringify(o)); c.id = uid(); c.name = o.name + ' copy'; c.x = o.x + 40; c.y = o.y + 40;
  S.shapes.splice(S.shapes.indexOf(o) + 1, 0, c);
  S.layers.filter(l => shapeOf(l) === o).forEach(l => { const n = JSON.parse(JSON.stringify(l)); n.id = uid(); n.shape = c.id; S.layers.push(n); });
  sel.shape = c.id; sel.letters = []; });
act('shapeDel', () => { if (S.shapes.length < 2) return; const o = curShape(); if (!confirm(`Delete "${o.name}" and its text?`)) return;
  S.layers = S.layers.filter(l => shapeOf(l) !== o); S.shapes = S.shapes.filter(s => s !== o); sel.letters = []; });
act('shapeRen', () => { const o = curShape(), n = prompt('Name for this layer:', o.name); if (n && n.trim()) o.name = n.trim().slice(0, 30); });
act('shapeVis', () => { const o = curShape(); o.visible = o.visible === false; });
const moveShape = d => { const a = S.shapes, i = a.indexOf(curShape()), j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; };
act('shapeUp', () => moveShape(1)); act('shapeDown', () => moveShape(-1));
act('shapeCentre', () => { const o = curShape(); o.x = 0; o.y = 0; });
function applyTrimPreset(kind) { const o = curShape(); if (!o) return; o.trimOn = true;
  if (kind === 'bottom') { o.trimAng = 0; o.trimKeep = 1; } else if (kind === 'top') { o.trimAng = 0; o.trimKeep = -1; } else if (kind === 'left') { o.trimAng = 90; o.trimKeep = 1; } else if (kind === 'right') { o.trimAng = 90; o.trimKeep = -1; }
  if (o.trimPos == null) o.trimPos = 0; update(); commit(); }
document.querySelectorAll('[data-trim]').forEach(b => b.addEventListener('click', () => applyTrimPreset(b.dataset.trim)));
$('trimOn') && $('trimOn').addEventListener('change', () => { const o = curShape(); if (!o) return; o.trimOn = $('trimOn').checked; if (o.trimOn) { if (o.trimAng == null) o.trimAng = 0; if (o.trimPos == null) o.trimPos = 0; if (o.trimKeep == null) o.trimKeep = 1; } update(); commit(); });
$('trimAng') && $('trimAng').addEventListener('input', () => { const o = curShape(); if (!o || !o.trimOn) return; o.trimAng = +$('trimAng').value; update(); });
$('trimAng') && $('trimAng').addEventListener('change', () => commit());
$('trimPos') && $('trimPos').addEventListener('input', () => { const o = curShape(); if (!o || !o.trimOn) return; o.trimPos = +$('trimPos').value; update(); });
$('trimPos') && $('trimPos').addEventListener('change', () => commit());
$('trimKeep') && $('trimKeep').addEventListener('change', () => { const o = curShape(); if (!o) return; o.trimKeep = +$('trimKeep').value === -1 ? -1 : 1; update(); commit(); });
$('trimFlip') && ($('trimFlip').onclick = () => { const o = curShape(); if (!o) return; o.trimOn = true; o.trimKeep = +o.trimKeep === -1 ? 1 : -1; update(); commit(); });
$('swatches').addEventListener('click', e => {
  const c = e.target.dataset && e.target.dataset.c; if (!c) return;
  if (curOrn()) curOrn().color = c; else if (curLayer()) curLayer().color = c; else SB().stroke = c;
  update(); commit();
});
$('imgFile').addEventListener('change', e => {
  const file = e.target.files[0]; if (!file) return;
  const r = new FileReader();
  r.onload = () => placeImage(r.result, file);
  r.readAsDataURL(file); e.target.value = '';
});
function placeImage(src0, file, force, onErr) { // shared by file upload and Load from link
  {
    const el = new Image(); let src = src0;
    el.onload = () => { if (!el.dataset.shrunk) { const out = shrinkImg(el, file, force); if (out) { el.dataset.shrunk = 1; src = out; el.src = out; return; } } imgEls.set(src, el); if (!IM()) { addImageLayer.noPick = 1; const im = Object.assign(imgDefaults(), { id: uid(), name: 'Image ' + (S.images.length + 1), behind: false, src: null }); S.images.push(im); sel.slot = im.id; } const old = IM(), bgp = !!old.behind, ni = Object.assign(imgDefaults(), { id: old.id, name: old.name, behind: bgp, src, x: C, y: C, size: bgp ? 900 : 200, clip: !bgp, clipMode: bgp ? 'free' : 'clip' }); setIM(ni); if (!bgp) Object.assign(ni, fitInside(ni)); sel.img = true; sel.orn = null; procCache.clear(); update(); commit(); };
    el.onerror = () => (onErr || (() => alert('Could not read that image.')))(); el.src = src;
  }
}
function shrinkImg(el, file, force) { // keep imported pictures to a sensible size: 2400 px long side (300 dpi at ~200 mm)
  const M = 2400, w = el.naturalWidth, h = el.naturalHeight, k = Math.min(1, M / Math.max(w, h)), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d'); cx.drawImage(el, 0, 0, W, H);
  let alpha = false; try { const d = cx.getImageData(0, 0, W, H).data; for (let i = 3; i < d.length; i += 4 * 7) if (d[i] < 250) { alpha = true; break; } } catch (e) { return null; }
  const out = alpha ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', 0.92);
  el.dataset.shrunk = 1; return force || out.length < el.src.length || k < 1 ? out : null;
}

$('undoBtn').onclick = () => { if (hist.i > 0) restore(hist.stack[--hist.i]); };
$('redoBtn').onclick = () => { if (hist.i < hist.stack.length - 1) restore(hist.stack[++hist.i]); };
$('fitBtn').onclick = () => fitView();
document.addEventListener('keydown', e => {
  if (e.target.matches('input[type=text]')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); (e.shiftKey ? $('redoBtn') : $('undoBtn')).click(); }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); $('redoBtn').click(); }
  if (e.target.matches('input,select,textarea')) return;
  if (k === 'escape' && sel.letters.length) { sel.letters = []; update(); }
  if ((e.ctrlKey || e.metaKey) && k === 'a') { e.preventDefault(); $('selAll').click(); }
  if (e.key === ' ') { spaceDown = true; e.preventDefault(); }
  const ar = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
  if (ar && sel.letters.length) { e.preventDefault(); nudge(ar[0], ar[1], e.shiftKey ? 10 : 2); }
});
document.addEventListener('keyup', e => { if (e.key === ' ') spaceDown = false; });

// ---------- pointer: select, drag, pan, zoom ----------
function svgPt(e) { const p = stage.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(stage.getScreenCTM().inverse()); }
let drag = null, spaceDown = false;
function nudge(x, y, step) { // screen directions: free lines counter-rotate; curved lines undo shape turn and scale
  const L = S.layers.find(q => sel.letters[0] && q.id === sel.letters[0].l), sh = L && L.free ? { rot: L.rot || 0, scale: 1 } : L ? shapeOf(L) : null; let ux = x * step, uy = y * step;
  if (sh) { const a = -(sh.rot || 0) * Math.PI / 180, k = sh.scale || 1; [ux, uy] = [(ux * Math.cos(a) - uy * Math.sin(a)) / k, (ux * Math.sin(a) + uy * Math.cos(a)) / k]; }
  for (const o of selObjs()) { o.dx = f2(o.dx + ux); o.dy = f2(o.dy + uy); } update(); commit(); }
document.querySelectorAll('[data-nudge]').forEach(b => b.addEventListener('click', () => { const [x, y] = b.dataset.nudge.split(',').map(Number); nudge(x, y, 2); }));
document.querySelectorAll('[data-rel]').forEach(el => {
  el.addEventListener('input', () => { // relative: every selected letter changes by the same delta / ratio
    const v = parseFloat(el.value), prev = el._prev == null ? v : el._prev;
    for (const o of selObjs()) {
      if (el.dataset.rel === 'rot') o.rot = f2((o.rot || 0) + v - prev);
      else o.scale = Math.max(0.1, Math.min(5, +((o.scale || 1) * v / prev).toFixed(4)));
    }
    el._prev = v; el.nextElementSibling.textContent = sel.letters.length > 1 ? 'rel' : v; render();
  });
  el.addEventListener('change', () => { commit(); syncUI(); });
});
document.querySelectorAll('[data-op]').forEach(el => {
  el.addEventListener('input', () => { const o = curOrn(); if (!o) return; const k = el.dataset.op, v = +el.value;
    if (k === 'x') o.x = C + v; else if (k === 'y') o.y = C + v; else if (o.follow) { if (k === 't') o.follow.t = v; else o.follow.off = v; }
    el.nextElementSibling.textContent = el.value; render(); });
  el.addEventListener('change', () => { commit(); syncUI(); });
});
document.querySelectorAll('[data-onudge]').forEach(bt => bt.addEventListener('click', () => { const o = curOrn(); if (!o) return; const [x, y] = bt.dataset.onudge.split(',').map(Number); if (o.follow && o.follow.on) { o.follow.t = Math.round(((o.follow.t || 0) + x + 540) % 360 - 180); o.follow.off = (o.follow.off || 0) - y * 2; } else { o.x = f2(o.x + x * 2); o.y = f2(o.y + y * 2); } update(); commit(); }));
act('centreOrn', () => { const o = curOrn(); if (!o) return; if (o.follow && o.follow.on) { o.follow.t = 0; o.follow.off = 0; } else { o.x = C; o.y = C; } });
const followFrom = o => ({ on: true, shape: (o.follow && o.follow.shape) || curShape().id, path: (o.follow && o.follow.path) || 'outer', t: 0, off: 0, turn: !!(o.follow && o.follow.turn) });
$('ornFollow').addEventListener('change', e => { const o = curOrn(); if (!o) return; if (e.target.checked) { const f = followFrom(o); const ps = pathSamples(f.shape, f.path); f.t = pathNearest(ps, o.x, o.y); o.follow = f; } else if (o.follow) o.follow.on = false; update(); commit(); });
$('ornPath').addEventListener('change', e => { const o = curOrn(); if (o && o.follow) { o.follow.path = e.target.value; update(); commit(); } });
$('ornShapeSel').addEventListener('change', e => { const o = curOrn(); if (o && o.follow) { o.follow.shape = e.target.value; update(); commit(); } });
$('ornTurn').addEventListener('change', e => { const o = curOrn(); if (o && o.follow) { o.follow.turn = e.target.checked; if (!o.follow.turn) o.rot = 0; update(); commit(); } });
act('ornLink', () => { const o = curOrn(), p = partnerOf(o); if (p) { delete o.pair; delete p.pair; } });
$('multiBtn').onclick = $('multiBtn2').onclick = () => { mode.multi = !mode.multi; syncUI(); };
$('dragMode').onclick = () => { mode.pan = !mode.pan; syncUI(); };
$('clearSel').onclick = () => { sel.letters = []; update(); };
act('selAll', () => { const L = curLayer(); if (!L) return; const add = layoutLayer(L).filter(q => q.bb && !isSel(L.id, q.i)).map(q => ({ l: L.id, i: q.i })); sel.letters = sel.letters.concat(add); openSec('sec-letter'); });
const additive = e => e.shiftKey || e.ctrlKey || e.metaKey || mode.multi;
function startLetterDrag(p) { const L = S.layers.find(x => sel.letters[0] && x.id === sel.letters[0].l); drag = { letters: selObjs().map(o => ({ o, x0: o.dx, y0: o.dy })), p, sh: L ? (L.free ? { rot: L.rot || 0, scale: 1 } : shapeOf(L)) : null }; }
stage.addEventListener('pointerdown', e => {
  if (drag) return; // second finger etc.
  const t = e.target.closest('[data-k]'), k = t && t.dataset.k, p = svgPt(e);
  stage.setPointerCapture(e.pointerId);
  if (e.button === 1 || spaceDown || (mode.pan && k !== 'ch' && k !== 'orn' && k !== 'img' && k !== 'frm')) {
    e.preventDefault(); drag = { pan: true, sx: e.clientX, sy: e.clientY, v: { ...view } }; stage.classList.add('panning'); return;
  }
  if (e.button > 0) return;
  if (k === 'frm' && window.FR) { const g = FR.down(t, p); if (g) { drag = g; drag.sx = e.clientX; drag.sy = e.clientY; sel.img = true; update(); return; } } // v53 image frame handles
  sel.img = false;
  if (k === 'ch') {
    const l = t.dataset.l, i = +t.dataset.i; sel.layer = l; sel.orn = null; { const L0 = S.layers.find(x => x.id === l); if (L0) sel.shape = shapeOf(L0).id; }
    if (additive(e)) {
      if (isSel(l, i)) { sel.letters = sel.letters.filter(s => !(s.l === l && s.i === i)); drag = { none: true }; }
      else { sel.letters.push({ l, i }); startLetterDrag(p); }
    } else if (isSel(l, i)) { startLetterDrag(p); drag.collapse = { l, i }; } // drag the whole group; a plain click narrows to this one
    else { sel.letters = [{ l, i }]; startLetterDrag(p); }
    drag.openLetter = true; // open letter panel on pointerup if this was a real letter tap (not a mis-hit drag elsewhere)
  } else if (k === 'sh') { const sh = S.shapes.find(s => s.id === t.dataset.id); sel.shape = sh.id; sel.orn = null; sel.letters = []; fixSel(); drag = { obj: sh, x0: sh.x, y0: sh.y, p }; if (S.shapes.length > 1) openSec('sec-shape'); }
  else if (k === 'orn') { sel.orn = t.dataset.id; sel.letters = []; const o = curOrn(); drag = { obj: o, x0: o.x, y0: o.y, p, orn: true }; openSec('sec-orn'); }
  else if (k === 'hole') { sel.orn = null; sel.letters = []; drag = { obj: S.hole, x0: S.hole.x, y0: S.hole.y, p }; openSec('sec-orn'); }
  else if (k === 'img') { sel.slot = t.dataset.slot || (t.closest('[data-slot]') || { dataset: {} }).dataset.slot || null; sel.img = true; sel.orn = null; sel.letters = []; const im = IM(); drag = { obj: im, x0: im.x, y0: im.y, p }; openSec('sec-img'); }
  else { sel.orn = null; if (!additive(e)) sel.letters = []; drag = { mq: true, p, cx: e.clientX, cy: e.clientY }; }
  drag.sx = e.clientX; drag.sy = e.clientY;
  update(); // drag state lives in JS, not in the (re-rendered) DOM node
});
function drawMarquee(p) {
  let r = stage.querySelector('#wfmq'); if (!r) { r = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); r.id = 'wfmq'; r.setAttribute('fill', 'rgba(224,160,67,0.12)'); r.setAttribute('stroke', '#e0a043'); r.setAttribute('stroke-dasharray', '6 4'); r.setAttribute('vector-effect', 'non-scaling-stroke'); r.setAttribute('pointer-events', 'none'); stage.appendChild(r); }
  r.setAttribute('x', Math.min(p.x, drag.p.x)); r.setAttribute('y', Math.min(p.y, drag.p.y)); r.setAttribute('width', Math.abs(p.x - drag.p.x)); r.setAttribute('height', Math.abs(p.y - drag.p.y));
}
stage.addEventListener('pointermove', e => {
  if (!drag || drag.none) return;
  if (drag.pan) { const r = stage.getBoundingClientRect(), s = drag.v.w / Math.min(r.width, r.height); view.x = drag.v.x - (e.clientX - drag.sx) * s; view.y = drag.v.y - (e.clientY - drag.sy) * s; render(); return; }
  if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 3) return; // click tolerance
  drag.moved = true; const p = svgPt(e), dx = p.x - drag.p.x, dy = p.y - drag.p.y;
  if (drag.mq) { drawMarquee(p); return; }
  if (drag.frm) { FR.move(drag, p); return; }
  if (drag.letters) { let ux = dx, uy = dy; if (drag.sh) { const a = -(drag.sh.rot || 0) * Math.PI / 180, k = drag.sh.scale || 1; ux = (dx * Math.cos(a) - dy * Math.sin(a)) / k; uy = (dx * Math.sin(a) + dy * Math.cos(a)) / k; }
    for (const q of drag.letters) { q.o.dx = f2(q.x0 + ux); q.o.dy = f2(q.y0 + uy); } }
  else if (drag.orn && drag.obj.follow && drag.obj.follow.on) { const f = drag.obj.follow; f.t = pathNearest(pathSamples(f.shape, f.path), drag.x0 + dx, drag.y0 + dy); }
  else { drag.obj.x = f2(drag.x0 + dx); drag.obj.y = f2(drag.y0 + dy); }
  render(); if (drag.orn) syncUI();
});
function endDrag(e) {
  const d = drag; drag = null; stage.classList.remove('panning'); if (!d) return;
  if (d.mq && d.moved) {
    const x1 = Math.min(d.cx, e.clientX), x2 = Math.max(d.cx, e.clientX), y1 = Math.min(d.cy, e.clientY), y2 = Math.max(d.cy, e.clientY);
    stage.querySelectorAll('rect[data-hit]').forEach(r => {
      const b = r.getBoundingClientRect(), mx = b.left + b.width / 2, my = b.top + b.height / 2;
      if (mx >= x1 && mx <= x2 && my >= y1 && my <= y2 && !isSel(r.dataset.l, +r.dataset.i)) sel.letters.push({ l: r.dataset.l, i: +r.dataset.i });
    });
    if (sel.letters.length) openSec('sec-letter');
  }
  if (d.frm) { FR.up(d, d.moved); update(); if (d.moved) commit(); return; }
  if (d.collapse && !d.moved) sel.letters = [d.collapse];
  if (d.openLetter && !d.moved && sel.letters.length) openSec('sec-letter');
  update(); if (d.moved && !d.mq && !d.pan) commit();
}
stage.addEventListener('pointerup', endDrag);
stage.addEventListener('pointercancel', endDrag);
stage.addEventListener('wheel', e => {
  e.preventDefault(); const p = svgPt(e), z = Math.exp(e.deltaY * 0.0015), w = Math.min(4000, Math.max(120, view.w * z)), r = w / view.w;
  view = { x: p.x - (p.x - view.x) * r, y: p.y - (p.y - view.y) * r, w, h: w }; render();
}, { passive: false });

// ---------- export ----------
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
async function doExport() {
  const fmt = $('exFmt').value, unit = $('exUnit').value, W = +$('exW').value, H = +$('exH').value, bleed = +$('exBleed').value || 0, dpi = +$('exDpi').value || 300;
  const name = fileBase() + ' print';
  if (!(W > 0 && H > 0)) throw new Error('Enter a width and height.');
  if (fmt === 'svg') { download(new Blob([exportSVG(W, H, unit, bleed)], { type: 'image/svg+xml' }), name + '.svg'); return `SVG ${W}×${H}${unit}${bleed ? ' + ' + bleed + unit + ' bleed' : ''}`; }
  if (fmt === 'pdf') {
    const PW = W + 2 * bleed, PH = H + 2 * bleed;
    const doc = new window.jspdf.jsPDF({ unit, format: [PW, PH], orientation: PW > PH ? 'landscape' : 'portrait' });
    const holder = document.createElement('div'); holder.style.cssText = 'position:absolute;left:-99999px;top:0';
    holder.innerHTML = exportSVG(W, H, unit, bleed).replace(/^<\?xml[^>]*>\n/, ''); document.body.appendChild(holder);
    try { await doc.svg(holder.querySelector('svg'), { x: 0, y: 0, width: PW, height: PH }); } finally { holder.remove(); }
    download(doc.output('blob'), name + '.pdf'); return `PDF ${f2(PW)}×${f2(PH)}${unit} page (vector)`;
  }
  const pf = $('exPrintify').checked, inch = unit === 'in' ? 1 : 1 / 25.4;
  let pw = pf ? 4500 : Math.round((W + 2 * bleed) * inch * dpi), ph = pf ? 4500 : Math.round((H + 2 * bleed) * inch * dpi);
  if (Math.max(pw, ph) > 12000) throw new Error(`That is ${pw}×${ph}px — too big for the browser. Lower the DPI or size.`);
  const svg = pf ? exportSVG(1, 1, 'in', 0, [pw, ph]) : exportSVG(W, H, unit, bleed, [pw, ph]);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  const img = new Image(); img.decoding = 'sync';
  await new Promise((ok, bad) => { img.onload = ok; img.onerror = () => bad(new Error('Could not rasterise artwork.')); img.src = url; });
  const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph; cv.getContext('2d').drawImage(img, 0, 0, pw, ph); URL.revokeObjectURL(url);
  const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
  download(blob, (pf ? name.replace(/ print$/, ' printify') : name) + '.png'); return `PNG ${pw}×${ph}px${pf ? ' (Printify)' : ` @ ${dpi} DPI`}`;
}
$('exportBtn').addEventListener('click', async () => {
  $('exInfo').textContent = 'Exporting…';
  try { $('exInfo').textContent = 'Saved: ' + await doExport(); } catch (err) { console.warn(err); $('exInfo').textContent = 'Export failed: ' + err.message; }
});
$('saveProj').onclick = () => download(new Blob([JSON.stringify({ app: 'wayland-forge', version: 1, state: S }, null, 1)], { type: 'application/json' }), (designName() ? fileBase() : 'MyBadge') + ' project.json');
$('loadProj').addEventListener('change', async e => {
  const file = e.target.files[0]; if (!file) return; e.target.value = '';
  try { const text = await file.text(), j = JSON.parse(text);
    if (window.WD && WD.isDesign(j)) { await openWaylandInForge(j); return; }
    if (!j.state || !Array.isArray(j.state.layers)) throw new Error('Not a Wayland Forge project or Wayland design file');
    saveNow(); openState(j.state, null); // always full reset (state, sel, undo, caches) so phone does not need a reopen
  } catch (err) { alert('Could not load project: ' + err.message); }
});

// ---------- panel: accordion, presets, mobile sheet ----------
const secs = [...document.querySelectorAll('aside details')];
function openSec(id) { secs.forEach(d => { d.open = d.id === id; }); }
secs.forEach(d => d.addEventListener('toggle', () => {
  if (!d.open) return;
  secs.forEach(o => { if (o !== d) o.open = false; }); // one open at a time (fallback for browsers without <details name>)
  try { localStorage.setItem('wf-open-section', d.id); } catch (e) { /* ignore */ }
}));
openSec((() => { try { return localStorage.getItem('wf-open-section'); } catch (e) { return null; } })() || 'sec-text');
if (!secs.some(d => d.open)) openSec('sec-text');
$('quickExport').onclick = () => $('exportBtn').click();
const PRESETS = { printify: { fmt: 'png' }, '100mm': { w: 100, h: 100, unit: 'mm' }, '4in': { w: 4, h: 4, unit: 'in' }, a4: { w: 210, h: 297, unit: 'mm' } };
$('exPreset').addEventListener('change', e => {
  const pr = PRESETS[e.target.value]; $('exPrintify').checked = e.target.value === 'printify';
  if (pr) { if (pr.fmt) $('exFmt').value = pr.fmt; if (pr.w) { $('exW').value = pr.w; $('exH').value = pr.h; $('exUnit').value = pr.unit; } }
  exportUI();
});
['exW', 'exH', 'exUnit'].forEach(id => $(id).addEventListener('input', () => { $('exPreset').value = ''; $('exPrintify').checked = false; exportUI(); }));
$('exFmt').addEventListener('change', () => { if ($('exFmt').value !== 'png' && $('exPrintify').checked) { $('exPreset').value = ''; $('exPrintify').checked = false; } exportUI(); });
function exportUI() {
  const png = $('exFmt').value === 'png', pf = $('exPrintify').checked;
  $('exDpi').disabled = !png || pf; ['exW', 'exH', 'exUnit', 'exBleed'].forEach(id => $(id).disabled = pf);
  $('exBleed').disabled = pf || $('exFmt').value === 'svg' && false;
}
exportUI();
const panel = $('panel');
// mobile sheet: snap points collapsed / small (~38%) / tall (~70%); stage re-fits above it
const isSheet = () => matchMedia('(max-width:820px) and (orientation:portrait)').matches;
const SNAPS = { collapsed: () => 34, small: () => innerHeight * 0.38, tall: () => innerHeight * 0.70 };
function fitView() { view = { x: -40, y: -40, w: 1080, h: 1080 };
  // v56: a design brought in from Path can be a wide or tall page; Fit then shows the whole page (designs without imported lines: unchanged)
  if (S.imports && S.imports.length) { const W = +($('lzW') || {}).value, H = +($('lzH') || {}).value; if (W >= 5 && H >= 5) { const P = lzPage(W, H), w = Math.max(1080, Math.max(P.vw, P.vh) + 80); view = { x: C - w / 2, y: C - w / 2, w, h: w }; } }
  render(); }
function setSnap(name) {
  panel.dataset.snap = name; panel.style.setProperty('--sheet', name === 'small' ? '38dvh' : name === 'tall' ? '70dvh' : '34px');
  if (name === 'collapsed') panel.scrollTop = 0;
  $('panelToggle').setAttribute('aria-expanded', name !== 'collapsed'); fitView();
}
const setSheet = open => setSnap(open ? 'small' : 'collapsed');
panel.addEventListener('click', e => { if (isSheet() && panel.dataset.snap === 'collapsed' && !e.target.closest('#sheetHandle')) setSnap('small'); });
$('panelToggle').onclick = () => setSheet(panel.dataset.snap === 'collapsed');
(() => {
  const hd = $('sheetHandle'); let st = null;
  hd.addEventListener('pointerdown', e => { if (!isSheet()) return; hd.setPointerCapture(e.pointerId); st = { y: e.clientY, h: panel.getBoundingClientRect().height, moved: false }; panel.classList.add('dragging'); });
  hd.addEventListener('pointermove', e => {
    if (!st) return; const dy = st.y - e.clientY; if (Math.abs(dy) > 4) st.moved = true; if (!st.moved) return;
    panel.style.setProperty('--sheet', Math.max(34, Math.min(innerHeight * 0.8, st.h + dy)) + 'px');
  });
  const end = () => {
    if (!st) return; panel.classList.remove('dragging');
    const order = ['collapsed', 'small', 'tall'];
    if (!st.moved) setSnap(order[(order.indexOf(panel.dataset.snap) + 1) % 3]);
    else { const h = panel.getBoundingClientRect().height; setSnap(order.reduce((a, n) => Math.abs(SNAPS[n]() - h) < Math.abs(SNAPS[a]() - h) ? n : a, 'small')); }
    st = null;
  };
  hd.addEventListener('pointerup', end); hd.addEventListener('pointercancel', end);
  hd.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const o = ['collapsed', 'small', 'tall']; setSnap(o[(o.indexOf(panel.dataset.snap) + 1) % 3]); } });
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(fitView, 120); });
})();

// ---------- laser pack (LaserGRBL): one file per job, all on the same mm page ----------
const ROLES = [['off', 'Skip'], ['image', 'Image (photo engrave)'], ['etch', 'Etch (fill)'], ['cutin', 'Cut inside edge'], ['cutout', 'Cut outside edge']];
const ROLES_IMP = [['off', 'Skip'], ['etch', 'Etch (lines)'], ['etchfill', 'Etch (solid fill)'], ['cutin', 'Cut inside edge'], ['cutout', 'Cut outside edge']]; // v56: lines brought in from Path/Post burn as lines unless you pick solid fill
function laserItems() {
  const it = [], many = S.shapes.length > 1;
  S.shapes.forEach((sh, i) => { if (sh.visible === false) return; const b = sh.base, pre = i ? sh.id + ':' : '', nm = many ? sh.name + ' – ' : '';
    if (b.outer) it.push({ key: pre + 'outer', part: 'outer', sh, name: nm + 'Outer line', def: i ? 'etch' : 'cutout' });
    if (b.inner) it.push({ key: pre + 'inner', part: 'inner', sh, name: nm + 'Inner line', def: 'etch' });
    if (b.fillOn) it.push({ key: pre + 'fill', part: 'fill', sh, name: nm + 'Shape fill', def: 'off' });
    for (const L of S.layers) if (L.text && !L.free && shapeOf(L) === sh) it.push({ key: 't:' + L.id, sh, name: nm + 'Text: ' + L.text, def: 'etch' }); });
  if (S.ornaments.length) { const nl = S.ornaments.filter(ornIsLine).length, nf = S.ornaments.length - nl;
    it.push({ key: 'orn', name: 'Ornaments' + (!nl ? ' (fill)' : !nf ? ' (line)' : ` (${nf} fill, ${nl} line)`), def: 'etch' }); }
  if (S.hole && S.hole.on) it.push({ key: 'hole', name: `Hanging hole (${S.hole.d} mm)`, def: 'cutin' });
  S.images.filter(im => im.src && im.visible !== false).forEach(im => it.push({ key: 'img:' + im.id, im, name: (im.name || 'Image') + (im.mode === 'trace' ? ' (trace)' : im.mode === 'sil' ? ' (silhouette)' : ''), def: im.mode === 'orig' ? 'image' : 'etch' }));
  const z = x => x.im ? (x.im.behind ? 0 : 2) : x.part === 'fill' && !x.sh.base.fillAbove ? 1 : x.part === 'fill' ? 3 : 4; // same stacking as the design
  for (const L of S.layers) if (L.free && L.text) it.push({ key: 't:' + L.id, name: 'Free text: ' + L.text, def: 'etch' });
  if (window.FR) S.images.filter(im => im.src && im.visible !== false && FR.on(im)).forEach(im => it.push({ key: 'frm:' + im.id, name: (im.name || 'Image') + ' – frame line', def: 'off' })); // v53: off (Skip) unless chosen
  (S.imports || []).forEach(im => it.push({ key: 'imp:' + im.id, import: im, name: im.name || 'Imported line', def: im.role === 'cut-outer' ? 'cutout' : im.role === 'cut-inner' ? 'cutin' : im.role === 'etch' ? 'etch' : 'off' }));
  return it.map((x, i) => [x, i]).sort((p, q) => z(p[0]) - z(q[0]) || p[1] - q[1]).map(p => p[0]);
}
const roleOf = it => S.laser[it.key] || it.def;
function ringD(d) {
  const b = SB(), pl = trimPlane(null, d);
  if (pl) { const pts = clipPoly(ringPtsRaw(d, false), pl); return ptsD(pts) + clipTas(d, pl); }
  if (FILLET.includes(b.shape)) return filletD(safeOffset(baseGeo(), d, 0).g) + tasD(d);
  const rx = b.rx + d, ry = (b.shape === 'circle' ? b.rx : b.ry) + d; if (rx <= 0.5 || ry <= 0.5) return '';
  return `M${f2(C - rx)} ${C}A${f2(rx)} ${f2(ry)} 0 1 0 ${f2(C + rx)} ${C}A${f2(rx)} ${f2(ry)} 0 1 0 ${f2(C - rx)} ${C}Z`;
}
function imgBox(im) { const a = imgAspect(im), w = a >= 1 ? im.size : im.size * a, h = a >= 1 ? im.size / a : im.size; return `M${f2(im.x - w / 2)} ${f2(im.y - h / 2)}h${f2(w)}v${f2(h)}h${f2(-w)}Z`; }
// Markup (artwork units) for one item. kind: 'pic' (as it looks), 'fill' (solid black shapes), 'cutout' / 'cutin' (outline paths, no style).
function laserPart(it, kind) { const sh = it.sh || imgShape(); const r = withShape(sh, () => laserPart0(it, kind)); return it.sh ? wrapSh(sh, r) : r; }
function laserPart0(it, kind) {
  if (it.import || (it.key && String(it.key).indexOf('imp:') === 0)) {
    const im = it.import || (S.imports || []).find(x => ('imp:' + x.id) === it.key); if (!im) return '';
    const W = +($('lzW') || {}).value || 100, H = +($('lzH') || {}).value || 100, P = lzPage(W, H);
    return '<g transform="translate(' + f2(P.vx) + ' ' + f2(P.vy) + ') scale(' + (+P.k.toFixed(6)) + ')"><path d="' + (im.dMm || im.d) + '"/></g>';
  }
  const b = SB(), k = it.part || it.key, cut = kind === 'cutout' || kind === 'cutin';
  if (k === 'outer' || k === 'inner') {
    const d0 = k === 'outer' ? 0 : -b.gap, w = b.width / 2;
    if (cut) { const d = ringD(kind === 'cutout' ? d0 + w : d0 - w); return d ? `<path d="${d}"/>` : ''; }
    return w > 0 ? `<path d="${ringD(d0 + w)}${ringD(d0 - w)}" fill-rule="evenodd"${kind === 'pic' ? ` fill="${b.stroke}"` : ''}/>` : '';
  }
  if (k === 'hole') return S.hole && S.hole.on && kind !== 'pic' ? `<path d="${holeD()}"/>` : '';
  if (k === 'fill') return `<path d="${ringD(0)}"${kind === 'pic' ? ` fill="${b.fill}"` : ''}/>`;
  if (k === 'orn') return S.ornaments.filter(o => !it.ornStyle || (ornIsLine(o) ? 'line' : 'fill') === it.ornStyle).filter(o => it.wide ? o.lineWidth > 0 : !(ornIsLine(o) && o.lineWidth > 0)).map(o => `<g transform="translate(${f2(o.x)} ${f2(o.y)}) rotate(${o.rot})${o.flip ? ' scale(-1 1)' : ''}"${kind === 'pic' || kind === 'wide' ? ornPaint(o) : ''}>${ornSvg(o, kind === 'pic')}</g>`).join('');
  if (k.startsWith('t:')) { const L = S.layers.find(l => 't:' + l.id === k); if (!L) return ''; return `<g${kind === 'pic' ? (L.style === 'hollow' ? ` fill="none" stroke="${L.color}" stroke-width="2.5"` : ` fill="${L.color}"`) : ''}>` + layoutLayer(L).map(q => `<path d="${q.d}" transform="${q.tr}"/>`).join('') + '</g>'; }
  if (k.startsWith('frm:')) { const im = S.images.find(i => 'frm:' + i.id === k); return im && window.FR && FR.on(im) ? `<path d="${FR.d(im.frame)}"${kind === 'pic' ? ' fill="none" stroke="#000" stroke-width="2"' : ''}/>` : ''; } // v53 image frame line (only when its burn is not Skip)
  if (k.startsWith('img:') && (it.im || S.images.find(i => 'img:' + i.id === k))) {
    const im = it.im || S.images.find(i => 'img:' + i.id === k), pr = procImage(im), vec = pr && pr.paths;
    const cm = clipOf(im); if (cut && cm === 'frame' && window.FR && FR.on(im)) return `<path d="${FR.d(im.frame)}"/>`; // v53: cutting a framed picture cuts along its frame
    if (cut && (cm === 'clip' || cm === 'clipout' || !vec)) return cm === 'clip' || cm === 'clipout' ? clipEl(im, cm === 'clip' ? -1 : 1) : `<path d="${imgBox(im)}"/>`;
    if (vec && (cut || kind === 'fill')) { const s = im.size / Math.max(pr.w, pr.h);
      return imgWrap(cut ? { clipMode: 'free' } : im, `<g transform="translate(${f2(im.x - pr.w * s / 2)} ${f2(im.y - pr.h * s / 2)}) scale(${+s.toFixed(5)})" fill-rule="evenodd">${pr.paths.map(d => `<path d="${d}"/>`).join('')}</g>`, 'wflz' + uid()); }
    const cid = 'wflz' + uid(); // raster picture (also used for "etch" of a photo/silhouette: it goes in the etch PNG)
    const el = `<image href="${esc(pr && pr.url ? pr.url : im.src)}" x="${f2(im.x - im.size / 2)}" y="${f2(im.y - im.size / 2)}" width="${im.size}" height="${im.size}" preserveAspectRatio="xMidYMid meet"/>`;
    return imgWrap(im, el, cid);
  }
  return '';
}
function lzPage(W, H) { const s = Math.min(W, H), k = ART / s, vw = W * k, vh = H * k; return { k, vx: C - vw / 2, vy: C - vh / 2, vw, vh }; }
function lzMarks(P, style) { const m = 0.4 * P.k, xs = [P.vx, P.vx + P.vw - m], ys = [P.vy, P.vy + P.vh - m];
  return xs.flatMap(x => ys.map(y => `<path d="M${f2(x)} ${f2(y)}h${f2(m)}v${f2(m)}h${f2(-m)}Z"${style}/>`)).join(''); }
// Flatten markup (artwork units, any transforms) into plain absolute polylines in mm: LaserGRBL's SVG reader mis-handles nested/combined transforms.
function lzFlat(W, H, body) { const P = lzPage(W, H), NS = 'http://www.w3.org/2000/svg', host = document.createElementNS(NS, 'svg');
  host.setAttribute('viewBox', `${P.vx} ${P.vy} ${P.vw} ${P.vh}`); host.setAttribute('width', '1000'); host.setAttribute('height', '1000');
  host.style.cssText = 'position:fixed;left:-99999px;top:0;visibility:hidden'; host.innerHTML = body; document.body.appendChild(host);
  const out = [], step = 0.08 * P.k, tol = 0.01 * P.k, R = n => +n.toFixed(3);
  try { const inv = host.getScreenCTM().inverse();
    for (const el of host.querySelectorAll('path,circle,ellipse,rect,polygon,polyline,line')) { if (el.closest('defs,clipPath')) continue;
      const len = el.getTotalLength(); if (!(len > 0)) continue; const m = inv.multiply(el.getScreenCTM()), pt = host.createSVGPoint();
      const n = Math.max(8, Math.ceil(len / step)), ds = len / n, subs = []; let cur = [], prev = null;
      for (let i = 0; i <= n; i++) { const q = el.getPointAtLength(Math.min(len, i * ds)); if (prev && Math.hypot(q.x - prev.x, q.y - prev.y) > ds * 1.05 + 1e-6) { if (cur.length > 1) subs.push(cur); cur = []; }
        pt.x = q.x; pt.y = q.y; const g = pt.matrixTransform(m); cur.push([g.x, g.y]); prev = q; }
      if (cur.length > 1) subs.push(cur);
      for (const sp of subs) { const k = rdp(sp, tol); out.push('M' + k.map(([x, y]) => `${R((x - P.vx) / P.k)} ${R((y - P.vy) / P.k)}`).join('L')); } }
  } finally { host.remove(); }
  return out; }
function rdp(pts, e) { if (pts.length < 3) return pts; const [a, b] = [pts[0], pts[pts.length - 1]]; let mi = 0, md = 0; const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
  for (let i = 1; i < pts.length - 1; i++) { const d = L < 1e-6 ? Math.hypot(pts[i][0] - a[0], pts[i][1] - a[1]) : Math.abs(dy * pts[i][0] - dx * pts[i][1] + b[0] * a[1] - b[1] * a[0]) / L; if (d > md) { md = d; mi = i; } }
  return md > e ? rdp(pts.slice(0, mi + 1), e).slice(0, -1).concat(rdp(pts.slice(mi), e)) : [a, b]; }
// Vector file in true mm: viewBox 0 0 W H with width/height in mm (LaserGRBL maps that 1:1 to mm), all paths already flattened.
function lzVec(W, H, body, title) { const ds = lzFlat(W, H, body);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${f2(W)}mm" height="${f2(H)}mm" viewBox="0 0 ${f2(W)} ${f2(H)}">\n<title>${esc(title)}</title>\n<g fill="none" stroke="#000" stroke-width="0.1">\n${ds.map(d => `<path d="${d}"/>`).join('\n')}\n</g>\n</svg>\n`; }
function lzSVG(W, H, body, title) { const P = lzPage(W, H);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${f2(W)}mm" height="${f2(H)}mm" viewBox="${f2(P.vx)} ${f2(P.vy)} ${f2(P.vw)} ${f2(P.vh)}">\n<title>${esc(title)}</title>\n${body}\n</svg>\n`; }
// Filled etch as vector scan lines (0.1 mm apart) in true mm. LaserGRBL places SVG by the page itself (no offset/size boxes),
// so this lines up exactly with the cut files - no raster wizard numbers to get wrong.
async function lzHatch(W, H, body, title, gap) { gap = gap || 0.1; const pxmm = Math.min(20, Math.floor(7900 / Math.max(W, H))), step = Math.max(1, Math.round(gap * pxmm));
  const { id, pw, ph } = await lzRaster(W, H, pxmm * 25.4, body, true), d = id.data, R = n => +n.toFixed(2), rows = [];
  for (let y = Math.floor(step / 2), r = 0; y < ph; y += step, r++) { const segs = []; let st = -1;
    for (let x = 0; x <= pw; x++) { const on = x < pw && d[(y * pw + x) * 4] < 128; if (on && st < 0) st = x; else if (!on && st >= 0) { segs.push([st, x]); st = -1; } }
    if (!segs.length) continue; const yy = R((y + 0.5) / pxmm); if (r % 2) segs.reverse();
    rows.push(segs.map(([a, b]) => r % 2 ? `M${R(b / pxmm)} ${yy}L${R(a / pxmm)} ${yy}` : `M${R(a / pxmm)} ${yy}L${R(b / pxmm)} ${yy}`).join('')); }
  const paths = []; for (let i = 0; i < rows.length; i += 40) paths.push(`<path d="${rows.slice(i, i + 40).join('')}"/>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${f2(W)}mm" height="${f2(H)}mm" viewBox="0 0 ${f2(W)} ${f2(H)}">\n<title>${esc(title)}</title>\n<g fill="none" stroke="#000" stroke-width="0.1">\n${paths.join('\n')}\n</g>\n</svg>\n`; }
// Vector G-code (etch lines, cuts) from the same flattened mm paths as the SVG files. SVG is y-down from the page top;
// G-code origin is the page's bottom-left (laser 0,0), as LaserGRBL places the SVG steps, so y = H - y.
function lzVecG(W, H, body, title, F, pct, smax, passes) { const ds = lzFlat(W, H, body), Smax = Math.round(smax * pct / 100), R = v => (Math.round(v * 1000) / 1000).toString();
  const cx = v => R(Math.min(W, Math.max(0, v))), cy = v => R(Math.min(H, Math.max(0, H - v)));
  const L = [`; Wayland Forge ${String(title).replace(/[^\w .-]/g, '').slice(0, 30)}`, `; F${F} S${Smax} of ${smax} x${passes}`, 'G90', 'G21', 'M5', 'G0 X0 Y0', 'M4 S0'];
  const polys = ds.map(d => d.slice(1).split('L').map(q => q.split(' ').map(Number)));
  for (let k = 0; k < passes; k++) { if (passes > 1) L.push(`; pass ${k + 1}`);
    polys.forEach((pl, j) => { L.push(`G0 X${cx(pl[0][0])} Y${cy(pl[0][1])} S0`);
      pl.slice(1).forEach(([x, y], i) => L.push(`G1 X${cx(x)} Y${cy(y)} S${Smax}${i === 0 && j === 0 ? ` F${F}` : ''}`)); }); }
  L.push('M5', 'G0 X0 Y0'); return L.join('\n') + '\n'; }
// Line To Line G-code, same style as LaserGRBL's own (M4 dynamic power, horizontal zig-zag rows, G0 over white), in true page mm
// with the page's bottom-left corner at 0,0 - the same origin LaserGRBL uses for the SVG steps, so nothing to size or offset.
async function lzGcode(W, H, dpi, body, crisp, mask, F, pct, smax, title, dith) {
  const { id, pw, ph } = await lzRaster(W, H, dpi, body, crisp), d = id.data;
  if (mask) { const m = (await lzRaster(W, H, dpi, mask, true)).id.data; let n = 0; for (let p = 0; p < d.length; p += 4) if (m[p] > 127) n++;
    if (n < d.length / 4) for (let p = 0; p < d.length; p += 4) if (m[p] > 127) d[p] = 255; }
  if (dith) { lzDither(d, pw, ph); crisp = true; }
  const mm = 25.4 / dpi, R = v => (Math.round(v * 1000) / 1000).toString(), Smax = Math.round(smax * pct / 100), gap = Math.max(2, Math.round(2 / mm));
  const S = g => g >= 250 ? 0 : crisp ? Smax : Math.round(Smax * (255 - g) / 255);
  const cx = v => R(Math.min(W, Math.max(0, v))), cy = v => R(Math.min(H, Math.max(0, v))); // never below 0 or past the page (soft limits)
  const L = [`; Wayland Forge ${String(title).replace(/[^\w .-]/g, '').slice(0, 30)}`, `; F${F} S${Smax} of ${smax}`, 'G90', 'G21', 'M5', 'G0 X0 Y0', 'M4 S0'];
  let n = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let r = ph - 1; r >= 0; r--) { const segs = []; let st = -1, sv = 0; // runs of equal power on this row
    for (let x = 0; x <= pw; x++) { const v = x < pw ? S(d[(r * pw + x) * 4]) : -1; if (st < 0) { st = x; sv = v; } else if (v !== sv) { segs.push([st, x, sv]); st = x; sv = v; } }
    while (segs.length && segs[0][2] === 0) segs.shift(); while (segs.length && segs[segs.length - 1][2] === 0) segs.pop();
    if (!segs.length) continue; const fwd = n % 2 === 0, y = cy((ph - 1 - r + 0.5) * mm); n++;
    const yy = +y; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy;
    const order = fwd ? segs : segs.slice().reverse(), sx = fwd ? order[0][0] : order[0][1];
    L.push(`G0 X${cx(sx * mm)} Y${y} S0`); let first = n === 1;
    for (const [a, b, v] of order) { const ex = (fwd ? b : a) * mm; if (a * mm < x0) x0 = a * mm; if (b * mm > x1) x1 = b * mm;
      if (v === 0 && b - a >= gap) L.push(`G0 X${cx(ex)} S0`); else { L.push(`G1 X${cx(ex)} S${v}${first ? ` F${F}` : ''}`); first = false; } } }
  L.push('M5', 'G0 X0 Y0', `; area X${R(x0)}-${R(x1)} Y${R(y0)}-${R(y1)}`);
  return L.join('\n') + '\n';
}
// Floyd-Steinberg 1-bit dither in place (red channel = grey); afterwards every pixel is 0 or 255.
function lzDither(d, pw, ph) { const g = new Float32Array(pw * ph); for (let i = 0; i < g.length; i++) g[i] = d[i * 4];
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) { const i = y * pw + x, o = g[i], nv = o < 128 ? 0 : 255, e = o - nv; g[i] = nv;
    if (x + 1 < pw) g[i + 1] += e * 7 / 16; if (y + 1 < ph) { if (x > 0) g[i + pw - 1] += e * 3 / 16; g[i + pw] += e * 5 / 16; if (x + 1 < pw) g[i + pw + 1] += e / 16; } }
  for (let i = 0; i < g.length; i++) d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = g[i]; }
// Vector mode for raster steps: threshold the picture (outside the outer cut whitened), trace dark areas to outlines, burn them as G-code paths.
async function lzTraceG(W, H, body, mask, F, pct, smax, title) { const tdpi = Math.min(254, Math.floor(2400 * 25.4 / Math.max(W, H)));
  const { id, pw, ph } = await lzRaster(W, H, tdpi, body, true), d = id.data;
  if (mask) { const m = (await lzRaster(W, H, tdpi, mask, true)).id.data; let n = 0; for (let p = 0; p < d.length; p += 4) if (m[p] > 127) n++;
    if (n < d.length / 4) for (let p = 0; p < d.length; p += 4) if (m[p] > 127) d[p] = d[p + 1] = d[p + 2] = 255; }
  const svg = ImageTracer.imagedataToSVG(id, { pal: [{ r: 0, g: 0, b: 0, a: 255 }, { r: 255, g: 255, b: 255, a: 255 }], numberofcolors: 2, colorquantcycles: 1, ltres: 0.5, qtres: 0.5, pathomit: 6, blurradius: 0, strokewidth: 0, roundcoords: 1, linefilter: true });
  const paths = []; svg.replace(/<path[^>]*fill="rgb\(0,0,0\)"[^>]*\sd="([^"]+)"/g, (_, dd) => paths.push(dd.trim()));
  const P = lzPage(W, H), k = P.vw / pw;
  return lzVecG(W, H, `<g transform="translate(${P.vx} ${P.vy}) scale(${k})">${paths.map(q => `<path d="${q}"/>`).join('')}</g>`, title, F, pct, smax, 1); }
async function lzPNG(W, H, dpi, body, crisp, reg, out, mask) { const { cv, id, pw, ph } = await lzRaster(W, H, dpi, body, crisp, reg);
  let c = cv;
  if (mask) { // nothing outside the outer cut can end up on the piece: whiten it, so a full-page photo/map can't blow the frame up to the whole page
    const m = (await lzRaster(W, H, dpi, mask, true)).id.data, d = id.data; let n = 0;
    for (let p = 0; p < d.length; p += 4) if (m[p] > 127) { d[p] = d[p + 1] = d[p + 2] = 255; n++; }
    if (n < d.length / 4) cv.getContext('2d').putImageData(id, 0, 0); }
  if (out) { // crop tightly to what burns, so LaserGRBL's Frame matches the SVG steps; out gets exact W/H/X/Y in mm (bottom-left origin)
    const d = id.data; let x0 = pw, y0 = ph, x1 = -1, y1 = -1;
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) if (d[(y * pw + x) * 4] < 250) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) { x0 = y0 = 0; x1 = pw - 1; y1 = ph - 1; }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, mm = v => Math.round(v * 25.4 / dpi * 100) / 100;
    c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(cv, x0, y0, w, h, 0, 0, w, h);
    Object.assign(out, { px: [w, h], W: mm(w), H: mm(h), X: mm(x0), Y: mm(ph - 1 - y1) });
  }
  return new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer()); }
async function lzRaster(W, H, dpi, body, crisp, reg) { // greyscale-looking PNG on white, full page size (LaserGRBL uses the whole image)
  const pw = Math.round(W / 25.4 * dpi), ph = Math.round(H / 25.4 * dpi);
  if (Math.max(pw, ph) > 8000) throw new Error('Laser image too big: lower the size or detail.');
  const P = lzPage(W, H), svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${pw}" height="${ph}" viewBox="${f2(P.vx)} ${f2(P.vy)} ${f2(P.vw)} ${f2(P.vh)}">${body}</svg>`;
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), img = new Image();
  await new Promise((ok, bad) => { img.onload = ok; img.onerror = () => bad(new Error('Could not draw the laser image.')); img.src = url; });
  const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph; const cx = cv.getContext('2d'); cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high';
  cx.fillStyle = '#fff'; cx.fillRect(0, 0, pw, ph); cx.drawImage(img, 0, 0, pw, ph); URL.revokeObjectURL(url);
  const id = cx.getImageData(0, 0, pw, ph), d = id.data;
  for (let p = 0; p < d.length; p += 4) { const g = Math.round(0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]); d[p] = d[p + 1] = d[p + 2] = crisp ? (g < 128 ? 0 : 255) : g; d[p + 3] = 255; }
  if (reg) { // registration dots: 0.3 mm light-grey squares in all 4 page corners, so LaserGRBL's burn area (and Frame) is the FULL page, matching the SVG steps
    const q = Math.max(3, Math.round(0.3 / 25.4 * dpi)), G = 200;
    for (const [x0, y0] of [[0, 0], [pw - q, 0], [0, ph - q], [pw - q, ph - q]]) for (let y = y0; y < y0 + q; y++) for (let x = x0; x < x0 + q; x++) { const p = (y * pw + x) * 4; if (d[p] > G) d[p] = d[p + 1] = d[p + 2] = G; } }
  cx.putImageData(id, 0, 0);
  return { cv, id, pw, ph };
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u) { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function makeZip(files) { // plain "stored" zip: opens in Windows Explorer with no extra software
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(10, 0, true); h.setUint16(12, 0x5821, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    parts.push(h.buffer, name, data);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(14, 0x5821, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    cen.push(c.buffer, name); off += 30 + name.length + data.length;
  }
  const cl = cen.reduce((a, b) => a + b.byteLength, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cl, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cen, e.buffer], { type: 'application/zip' });
}
function pngDpi(u, dpi) { // insert a pHYs chunk (pixels per metre) right after IHDR so LaserGRBL knows the real size
  const ppm = Math.round(dpi / 0.0254), c = new Uint8Array(21), v = new DataView(c.buffer);
  v.setUint32(0, 9); c.set([112, 72, 89, 115], 4); v.setUint32(8, ppm); v.setUint32(12, ppm); c[16] = 1; v.setUint32(17, crc32(c.subarray(4, 17)));
  const o = new Uint8Array(u.length + 21); o.set(u.subarray(0, 33)); o.set(c, 33); o.set(u.subarray(33), 54); return o;
}
// Build the list of steps (one file each). Every file is the same W x H mm page, origin = bottom-left corner.
async function imgReady() { for (const im of S.images) if (im.src) await imgReady1(im); }
async function imgReady1(im) { if (!im) return; const need = !(im.mode === 'orig' && !im.removeBg && !(im.whiteLvl < 255));
  for (let i = 0; i < 100; i++) { const el = loadedImg(im.src); if (el && (!need || procImage(im))) return; await new Promise(r => setTimeout(r, 100)); }
  throw new Error('A picture is still loading - try again in a moment.'); }
async function laserSteps() { await imgReady();
  const W = +$('lzW').value, H = +$('lzH').value, dpi = +$('lzDpi').value || 254, marks = $('lzMarks').checked;
  if (!(W >= 5 && H >= 5)) throw new Error('Enter the size in mm.');
  const B = fileBase();
  const P = lzPage(W, H), hair = f2(0.1 * P.k), items = laserItems(), by = r => items.filter(it => roleOf(it) === r);
  const imgItems = by('image'), etch = items.filter(it => roleOf(it) === 'etch' || roleOf(it) === 'etchfill').flatMap(it => it.key !== 'orn' ? [it] : ['fill', 'line'].filter(y => S.ornaments.some(o => (ornIsLine(o) ? 'line' : 'fill') === y)).map(y => ({ ...it, ornStyle: y }))), cin = by('cutin'), cout = by('cutout');
  if (!imgItems.length && !etch.length && !cin.length && !cout.length) throw new Error('Every part is set to Skip.');
  const mk = st => marks ? lzMarks(P, st) : '', st = [], lpm = Math.round(dpi / 25.4 * 10) / 10, sz = `${f2(W)}x${f2(H)}mm`;
  const nm = l => l.map(x => x.name.replace(/^.* – /, '')).join(', ');
  const cPh = {}, cEf = {}, cMask = cout.length ? `<g fill="#000" stroke="none">${cout.map(it => laserPart(it, 'cutout')).join('')}</g>` : null;
  const nc = ($('lzPic') ? $('lzPic').value : 'nc') !== 'png', num = (id, d) => { const v = +($(id) || {}).value; return v > 0 ? v : d; }, smax = num('lzSmax', 1000);
  const bz = lzBurnOf, ph = bz('photo'), ef = bz('fill'), phF = ph.F, phS = ph.P, efF = ef.F, efS = ef.P;
  const MN = { ltl: 'Line To Line', dith: 'Dithering', vec: 'Vector (traced outlines)' };
  const rasG = (b, body, crisp, title) => b.mode === 'vec' ? lzTraceG(W, H, body, cMask, b.F, b.P, smax, title) : lzGcode(W, H, dpi, body, crisp && b.mode !== 'dith', cMask, b.F, b.P, smax, title, b.mode === 'dith');
  const phBody = () => imgItems.map(it => laserPart(it, 'pic')).join('') + mk(' fill="#000"');
  if (imgItems.length && nc) st.push({ kind: 'ENGRAVE', what: 'photo', job: 'photo', short: `photo ${lzTagOf('photo', ph)}`, type: 'nc', items: imgItems, mode: `G-code, ${MN[ph.mode]}${ph.mode === 'vec' ? '' : `, ${lpm} lines/mm`}, speed ${phF}, power ${phS}%`,
    warn: `Speed ${phF} and power ${phS}% are written into this file (change them in the app and export again, or use LaserGRBL's S and G1 override buttons).`,
    data: async () => rasG(ph, phBody(), false, 'photo') });
  if (imgItems.length && !nc) st.push({ kind: 'ENGRAVE', job: 'photo', what: 'photo', type: 'png', items: imgItems, crop: cPh, mode: `Line To Line Tracing, ${lpm} lines/mm`,
    warn: 'PHOTO = LOW POWER, HIGH SPEED. Start with S-MAX about 20-30% of your max and a fast engraving speed. Full power burns straight through.',
    data: async () => pngDpi(await lzPNG(W, H, dpi, phBody(), false, false, cPh, cMask), dpi) });
  const isLine = it => it.key.startsWith('frm:') || (it.key.startsWith('imp:') && roleOf(it) !== 'etchfill') || (it.key === 'orn' && it.ornStyle === 'line') || (it.key.startsWith('t:') && (S.layers.find(l => 't:' + l.id === it.key) || {}).style === 'hollow');
  const wideOrns = S.ornaments.filter(o => ornIsLine(o) && o.lineWidth > 0);
  const eWide = wideOrns.length ? etch.filter(it => it.key === 'orn' && it.ornStyle === 'line').map(it => ({ ...it, wide: true })) : [];
  const eThin = etch.filter(it => !(it.key === 'orn' && it.ornStyle === 'line') || wideOrns.length !== S.ornaments.filter(ornIsLine).length);
  const eLine = [...eThin.filter(isLine), ...eWide].filter(isLine), eFill = etch.filter(it => !isLine(it)), edpi = Math.min(Math.max(dpi * 2, 508), Math.floor(7900 * 25.4 / Math.max(W, H)));
  const what = l => [...new Set(l.map(x => x.key === 'orn' ? 'ornaments' : x.key.startsWith('img') ? 'image' : x.key.includes('t:') ? 'text' : 'lines'))].join('+');
  const eAsPng = ($('lzEtch') ? $('lzEtch').value : 'png') !== 'svg', eBody = `<g fill="#000">${eFill.map(it => laserPart(it, 'fill')).join('')}</g>` + mk(' fill="#000"');
  if (eFill.length && eAsPng && nc) st.push({ kind: 'ETCH', what: what(eFill), job: 'fill', short: `etch fill ${lzTagOf('fill', ef)}`, type: 'nc', items: eFill, mode: `G-code, ${ef.mode === 'vec' ? 'Vector outlines of the filled shapes' : `${MN[ef.mode]}, ${lpm} lines/mm`}, speed ${efF}, power ${efS}%`,
    warn: `Speed ${efF} and power ${efS}% are written into this file . Fine-tune with LaserGRBL's S and G1 override buttons.`,
    data: async () => ef.mode === 'vec' ? lzVecG(W, H, eBody, 'etch fill', efF, efS, smax, 1) : lzGcode(W, H, dpi, eBody, ef.mode !== 'dith', cMask, efF, efS, smax, 'etch fill', ef.mode === 'dith') });
  if (eFill.length && eAsPng && !nc) st.push({ kind: 'ETCH', what: what(eFill), job: 'fill', short: 'etch fill', type: 'png', items: eFill, crop: cEf, mode: `Picture, Line To Line Tracing, ${lpm} lines/mm, pure black and white`,
    warn: 'Solid filled letters/shapes as a black-and-white picture. Use Line To Line. Normal etch power (you found 50% / speed 3000 good on 4 mm beech ply).',
    data: async () => pngDpi(await lzPNG(W, H, dpi, eBody, true, false, cEf, cMask), dpi) });
  if (eFill.length && !eAsPng) st.push({ kind: 'ETCH', what: what(eFill), job: 'fill', short: 'etch fill lines', type: 'svg', items: eFill, mode: 'Vector (SVG) fill lines 0.1 mm apart - opens straight into the speed/power box, no size or offset to set',
    warn: 'Solid filled letters/shapes, burned as tight lines. This burns HOTTER than the picture version at the same power - start well below 50% and use a fast speed.',
    data: async () => lzHatch(W, H, eBody, 'etch fill lines') });
  const lnc = ($('lzLine') ? $('lzLine').value : 'nc') !== 'svg', lb = bz('lines'), ci = bz('cin'), co = bz('cout');
  const eWideFill = eLine.filter(it => it.wide), ePlainLine = eLine.filter(it => !it.wide);
  if (eWideFill.length) st.push({ kind: 'ETCH', what: 'ornaments thick outline', job: 'lines', short: `etch thick outlines ${lzTagOf('lines', lb).replace(/^(?:VEC|DITH)/, 'LTL')}`, type: 'nc', items: eWideFill, mode: `G-code, Line To Line filled ${[...new Set(wideOrns.map(o => f2(o.lineWidth)))].join('/') } mm bands, speed ${lb.F}, power ${lb.P}%`,
    warn: 'NEW thicker outline option: real filled bands (not a doubled outline). Uses your usual outline-lettering settings. More burned area and time. Artwork width, not guaranteed burn width; test on scrap.',
    data: async () => lzGcode(W, H, dpi, eWideFill.map(it => laserPart(it, 'wide')).join('') + mk(''), true, cMask, lb.F, lb.P, smax, 'ornaments thick outline', false) });
  if (ePlainLine.length && lnc) st.push({ kind: 'ETCH', what: what(ePlainLine) + ' outline', job: 'lines', short: `etch lines ${lzTagOf('lines', lb)}`, type: 'nc', items: eLine, mode: `G-code outlines, speed ${lb.F}, power ${lb.P}%`,
    warn: 'Outline etch (hollow letters, line ornaments). Speed and power are in the file.',
    data: async () => lzVecG(W, H, ePlainLine.map(it => laserPart(it, 'fill')).join('') + mk('') + (eWideFill.length ? `<g fill="#0ff" stroke="none">${eWideFill.map(it => laserPart(it, 'wide')).join('')}</g>` : ''), 'etch lines', lb.F, lb.P, smax, 1) });
  if (ePlainLine.length && !lnc) st.push({ kind: 'ETCH', what: what(eLine) + ' outline', job: 'lines', short: 'etch lines', type: 'svg', items: eLine, mode: 'Vector (SVG) smooth outlines - LaserGRBL takes the size from the file',
    warn: 'Outline etch (hollow letters, line ornaments). Etch power, 1 pass.',
    data: async () => lzVec(W, H, ePlainLine.map(it => laserPart(it, 'fill')).join('') + mk(''), 'etch lines') });
  const cut = (list, kind, label, warn) => { const b = label === 'inside' ? ci : co, job = label === 'inside' ? 'cin' : 'cout';
    if (lnc) st.push({ kind: 'CUT', job, what: label, short: `cut ${label} ${lzTagOf(job, b)}`, type: 'nc', items: list, mode: `G-code cut, speed ${b.F}, power ${b.P}%, ${b.passes} pass${b.passes > 1 ? 'es' : ''}`, warn,
      data: async () => lzVecG(W, H, list.map(it => laserPart(it, kind)).join('') + mk(''), 'cut ' + label, b.F, b.P, smax, b.passes) });
    else st.push({ kind: 'CUT', job, what: label, type: 'svg', items: list, mode: 'Vector (SVG) - LaserGRBL takes the size from the file', warn,
      data: async () => lzVec(W, H, list.map(it => laserPart(it, kind)).join('') + mk(''), 'cut ' + label) }); };
  const hc = cin.some(x => x.key === 'hole') ? holeCheck() : null;
  const trimCut = list => list.some(it => it.sh && it.sh.trimOn) ? ' NEW: this outline includes a straight trim edge as part of one closed path (not an extra open cut). Frame it before burning.' : '';
  if (cin.length) cut(cin, 'cutin', 'inside', (hc && hc.warn ? `WARNING: the hanging hole has only ${Math.max(0, hc.mm).toFixed(1)} mm of wood to the edge (under 2 mm) - it may break out. ` : '') + 'Cutting. Passes are built into the .nc file.' + (hc ? ' Includes the hanging hole. Runs before the outside cut so the piece stays put.' : '') + (S.hole && S.hole.on && S.shapes.some(sh => sh.trimOn && !ptInTrimmed(sh, S.hole.x, S.hole.y)) ? ' WARNING: the hanging hole is outside the trimmed shape — it was not deleted.' : '') + trimCut(cin));
  if (cout.length) cut(cout, 'cutout', 'outside', 'Always LAST - the piece is free after this.' + trimCut(cout));
  st.forEach((s, i) => { s.n = i + 1; s.W = W; s.H = H; s.dpi = s.dpi || dpi; s.px = s.type === 'png' ? [Math.round(W / 25.4 * s.dpi), Math.round(H / 25.4 * s.dpi)] : null;
    s.short = s.short || (s.kind === 'ENGRAVE' ? 'photo' : 'cut ' + s.what); s.b = bz(s.job); if (s.type !== 'nc') s.short += ' ' + lzTagOf(s.job, s.b); s.file = `${B} ${s.n} ${s.short}.${s.type}`; });
  return st;
}
// ---------- burn settings (v38): one collapsible section per export step, each with its own Mode / Power / Speed (+ Passes for cuts) ----------
const LZ_JOBS = [['photo', 'Image'], ['fill', 'Lettering & ornaments'], ['lines', 'Lettering & ornaments – outline'], ['cin', 'Cut inside'], ['cout', 'Cut outside']];
const LZ_NAME = Object.fromEntries(LZ_JOBS);
const LZ_MODES = [['ltl', 'Line To Line'], ['dith', 'Dithering'], ['vec', 'Vector']], LZ_TAG = { ltl: 'LTL', dith: 'DITH', vec: 'VEC' };
const lzRasterJob = k => k === 'photo' || k === 'fill';
const lzDef = () => ({ photo: { mode: 'ltl', P: 25, F: 3000, untested: 1 }, fill: { mode: 'ltl', P: 25, F: 3000, untested: 1 }, lines: { mode: 'vec', P: 25, F: 3000, untested: 1 },
  cin: { mode: 'vec', P: 100, F: 1000, passes: 3, untested: 1 }, cout: { mode: 'vec', P: 100, F: 1000, passes: 3, untested: 1 } });
let LZW = null; // last-used values per step, kept on this device. Each step has its own job key, so its own object: editing one never touches another.
const LZ_KEY = 'wf-burn38'; // new key in v38 so the new cautious defaults apply (v37's 100%/1000 for everything is not carried over)
function lzBurnLoad() { let sv = null; try { sv = JSON.parse(localStorage.getItem(LZ_KEY) || 'null'); } catch (e) { sv = null; } const d = lzDef(); LZW = {};
  LZ_JOBS.forEach(([k]) => { LZW[k] = Object.assign({}, d[k], (sv && sv[k]) || {}); if (!lzRasterJob(k)) LZW[k].mode = 'vec'; if (!LZ_TAG[LZW[k].mode]) LZW[k].mode = d[k].mode; }); }
function lzBurnStore() { try { localStorage.setItem(LZ_KEY, JSON.stringify(LZW)); } catch (e) { /* */ } }
function lzBurnOf(job) { const j = LZW[job] || {}, d = lzDef()[job] || {}, P = +j.P, F = +j.F;
  return { mode: LZ_TAG[j.mode] ? j.mode : 'vec', P: P > 0 ? Math.min(100, Math.max(1, Math.round(P * 10) / 10)) : d.P, F: F > 0 ? Math.round(F * 10) / 10 : d.F,
    passes: Math.min(5, Math.max(1, Math.round(+j.passes || 1))), untested: !!j.untested }; }
const lzTagOf = (job, b) => `${LZ_TAG[b.mode]} P${b.P} F${b.F}${(job === 'cin' || job === 'cout') && b.passes > 1 ? ` x${b.passes}` : ''}`;
const lzFwarn = F => F < 100 || F > 20000 ? ' <span class="lzunt">speed outside 100–20000 – check</span>' : '';
const lzSum = k => { const b = lzBurnOf(k), cut = k === 'cin' || k === 'cout'; return `${LZ_TAG[b.mode]} ${b.P}% ${b.F}${cut ? ` ×${b.passes}` : ''}`; };
function lzCtl(k) { const b = lzBurnOf(k), cut = k === 'cin' || k === 'cout', ras = lzRasterJob(k);
  return `${ras ? `<label>Mode <select data-bj="${k}" data-bf="mode">${LZ_MODES.map(([v, t]) => `<option value="${v}"${b.mode === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>` : `<label>Mode <span class="lzfix">Vector</span></label>`}
    <label>Power % <input type="number" inputmode="decimal" min="1" max="100" step="any" data-bj="${k}" data-bf="P" value="${b.P}"></label>
    <label>Speed <input type="number" inputmode="decimal" min="1" step="any" data-bj="${k}" data-bf="F" value="${b.F}"></label>${cut ? `<label>Passes <input type="number" inputmode="numeric" min="1" max="5" step="1" data-bj="${k}" data-bf="passes" value="${b.passes}"></label>` : ''}
    <div class="lzflag" data-flag="${k}">${b.untested ? '<span class="lzunt">starting guess</span>' : ''}${lzFwarn(b.F)}</div>`; }
const lzOpen = new Set(); // which step sections are expanded (kept across redraws)
function lzAcc(n, k, extra) { return `<details class="lzacc" data-acc="${k}"${lzOpen.has(k) ? ' open' : ''}><summary><span class="lzst">Step ${n} – ${esc(LZ_NAME[k] || k)}</span> <span class="lzsum" data-sum="${k}">· ${lzSum(k)}</span></summary><div class="lzcb">${lzCtl(k)}${extra || ''}</div></details>`; }
async function lzBurnUI() { const box = $('lzBurn'); if (!box || !LZW) return; let st = null;
  try { st = await laserSteps(); } catch (e) { box.innerHTML = `<div class="hint">${esc(e.message)}</div>`; return; }
  box.innerHTML = `<div class="hint">Tap a step to open it. Each step has its own settings. Power is % of your laser max S, speed in mm/min.</div>` + st.map(s => lzAcc(s.n, s.job)).join(''); }
async function lzPreview() { const st = await laserSteps(); for (const s of st) { s.bytes = await s.data(); if (s.crop && s.crop.px) { const c = s.crop, g = v => String(Math.round(v * 10) / 10); s.file = `${fileBase()} ${s.n} ${s.short} W${g(c.W)} H${g(c.H)} X${g(c.X)} Y${g(c.Y)}.png`; } } lzLast = st; lzStepsUI(st); }
function lzCardBurn(s) { const b = s.b, smax = +($('lzSmax') || {}).value || 1000, cut = s.kind === 'CUT';
  return lzAcc(s.n, s.job, `<div class="dim">${s.type === 'nc' ? 'Written into this file. Change a number and the file updates.' : `Type in LaserGRBL: <b class="lzval">speed ${b.F} &nbsp; S-MAX ${Math.round(b.P / 100 * smax)}</b> (${b.P}% of ${smax})${cut && b.passes > 1 ? `, <b>${b.passes} passes</b>` : ''}. SVG/PNG files can't carry speed or power.`}</div>`); }
function lzBurnEdit(e) { const k = e.target.dataset.bj, f = e.target.dataset.bf; if (!k || !f || !LZW[k]) return;
  if (f === 'mode') LZW[k].mode = e.target.value;
  else { const v = +e.target.value; if (!(v > 0)) { e.target.value = lzBurnOf(k)[f]; return; } LZW[k][f] = f === 'P' ? Math.min(100, Math.max(1, v)) : f === 'passes' ? Math.min(5, Math.max(1, Math.round(v))) : v; }
  delete LZW[k].untested; lzBurnStore();
  document.querySelectorAll(`[data-sum="${k}"]`).forEach(x => { x.textContent = '· ' + lzSum(k); });
  document.querySelectorAll(`[data-flag="${k}"]`).forEach(x => { x.innerHTML = lzFwarn(lzBurnOf(k).F); });
  document.querySelectorAll(`[data-bj="${k}"][data-bf="${f}"]`).forEach(x => { if (x !== e.target) x.value = f === 'mode' ? LZW[k].mode : lzBurnOf(k)[f]; });
  if (lzLast && e.currentTarget === $('lzSteps')) lzPreview().catch(er => console.warn(er)); }
['lzBurn', 'lzSteps'].forEach(id => $(id) && $(id).addEventListener('change', lzBurnEdit));
['lzBurn', 'lzSteps'].forEach(id => $(id) && $(id).addEventListener('toggle', e => { const d = e.target; if (!d.dataset || !d.dataset.acc) return; if (d.open) lzOpen.add(d.dataset.acc); else lzOpen.delete(d.dataset.acc); }, true));
$('lzSmax') && $('lzSmax').addEventListener('change', () => { if (lzLast) lzPreview().catch(e => console.warn(e)); });
lzBurnLoad();
let lzLast = null;
const lzMime = t => t === 'png' ? 'image/png' : t === 'nc' ? 'text/plain' : 'image/svg+xml', lzBlob = s => new Blob([s.bytes], { type: lzMime(s.type) });
async function laserPack(asZip) {
  const st = await laserSteps(), files = [];
  for (const s of st) { s.bytes = await s.data(); if (s.crop && s.crop.px) { const c = s.crop, g = v => String(Math.round(v * 10) / 10); s.file = `${fileBase()} ${s.n} ${s.short} W${g(c.W)} H${g(c.H)} X${g(c.X)} Y${g(c.Y)}.png`; } files.push({ name: s.file, data: s.bytes }); }
  lzLast = st; lzStepsUI(st);
  if (asZip) { files.push({ name: `${st[0].file.replace(/ 1 .*$/, '')} 0 read me.txt`, data: lzReadme(st, $('lzMarks').checked) }); const blob = makeZip(files);
    const zn = st[0].file.replace(/ 1 .*$/, '') + ' laser.zip'; download(blob, zn); return `${zn} (${st.length} steps) is in your Downloads folder. Right-click it > Extract All > Extract before opening in LaserGRBL.`; }
  for (const s of st) { download(lzBlob(s), s.file); await new Promise(r => setTimeout(r, 900)); }
  return `${st.length} files saved to your Downloads folder: ${st.map(s => s.file).join(' · ')}. If the browser asks to allow multiple downloads, tap Allow.`;
}
function lzStepText(s) {
  const L = [`STEP ${s.n}: ${s.kind} ${s.what}`, `  File: ${s.file}`];
  if (s.type === 'png') { const c = s.crop; L.push(`  Picture file, cropped to what burns: ${f2(c.W)} x ${f2(c.H)} mm (${c.px[0]} x ${c.px[1]} px at ${s.dpi} DPI).`,
    `  LaserGRBL: File > Open File > pick it > choose Line To Line Tracing > Next.`,
    `  In "Target image": UNTICK Autosize (LaserGRBL otherwise keeps the size from your last job). Then TYPE all four numbers:`,
    `     W ${f2(c.W)}   H ${f2(c.H)}   Offset X ${f2(c.X)}   Y ${f2(c.Y)}   (also in the file name). If H jumps when you type W, check it still reads ${f2(c.H)}.`,
    `  Then set speed and S-MAX > Create!  Frame now shows just the picture, in the same place it will burn.`); }
  else if (s.type === 'nc') L.push(`  G-code file: File > Open File > pick it > Start. No box opens - nothing to size or offset, it lines up by itself.`, `  Power/speed: ${s.mode}. To adjust, use the S [1.00x] (power) and G1 [1.00x] (speed) buttons in LaserGRBL's bottom bar.`);
  else L.push(`  LaserGRBL: File > Open File > pick it > set speed and S-MAX > Create!  Nothing else to set - it lines up by itself.`);
  L.push(`  ${s.warn}`, `  Mode ${s.what === 'ornaments thick outline' ? 'LTL' : LZ_TAG[s.b.mode]}. Speed ${s.b.F}, power ${s.b.P}%${s.kind === 'CUT' ? `, passes ${s.b.passes}` : ''}${s.b.untested ? ' (starting guess)' : ''}${s.type === 'nc' ? ' - already in the file.' : ` - type in LaserGRBL (S-MAX ${Math.round(s.b.P / 100 * (+($('lzSmax') || {}).value || 1000))}).`}`, `  Result: ______________`, ``);
  return L.join('\r\n');
}
function lzReadme(st, marks) {
  const s0 = st[0], L = [`WAYLAND FORGE - LASER PACK`, `Every file is the same ${f2(s0.W)} x ${f2(s0.H)} mm page with its corner at the laser's 0,0 (front-left / home).`,
    `Run the files in number order, one at a time, without moving the wood. For each file: File > Open File > pick it > speed and power > Create! > Start.`,
    `SVG files (outlines and cuts) and .nc G-code files (photo, filled letters) line up by themselves. SVG: set speed and power > Create!. NC: just Start (speed and power are in the file). Only if you chose PNG picture files: Line To Line, untick Autosize, type W, H, X and Y for that step (in the file name too).`,
    `Unzip first (right-click > Extract All). Don't use "Reload Last File" between steps.`, ``];
  st.forEach(s => L.push(lzStepText(s)));
  L.push(`Use the Frame button before the first file if you want to see where it goes.`, `Test on scrap first: a photo on 1-4 mm wood needs very little power.`,
    marks ? `Corner marks are ON: tiny 0.4 mm squares at each page corner in every file.` : ``, `Cut lines are 0.1 mm hairlines; no kerf offset. Power and speed are typed in LaserGRBL for SVG steps; for .nc steps they are in the file (see each step).`);
  return L.join('\r\n') + '\r\n';
}
function lzStepsUI(st) {
  const box = $('lzSteps'); if (!box) return;
  const s0 = st[0];
  box.innerHTML = `<b>Laser steps</b> <span class="dim">— run in order, one file at a time</span>
    <div class="lzhow">Files go to your <b>Downloads</b> folder. In LaserGRBL: <b>File &gt; Open File</b>, click <b>Downloads</b> on the left, pick the next file.
    Every file is the same ${f2(s0.W)} × ${f2(s0.H)} mm page and lines up by itself. Don't move the wood between files. For each file just set <b>speed</b> and <b>power</b>, then <b>Create!</b>${st.some(x => x.type === 'nc') ? ` <b>.nc</b> files (photo, filled letters) have speed and power built in: just open and <b>Start</b>. Fine-tune with LaserGRBL's <b>S</b> and <b>G1</b> override buttons.` : ''}${st.some(x => x.type === 'png') ? ` Picture files (photo and filled letters): <b>untick Autosize</b> and type all four numbers <b>W, H, X, Y</b> shown for that step (they're in the file name too).` : ''}</div>` + st.map((s, i) => {
    const url = s.type === 'nc' ? '' : URL.createObjectURL(new Blob([s.bytes], { type: lzMime(s.type) })); s.url = url;
    return `<div class="lzstep">${url ? `<img src="${url}" alt="Step ${s.n} preview">` : '<div class="dim">G-code</div>'}<div><b>${s.n}. ${esc(s.kind)} ${esc(s.what)}</b><div class="dim">${esc(s.file)}</div>
      <div>${s.crop ? `${f2(s.crop.W)} × ${f2(s.crop.H)} mm · ${s.crop.px[0]}×${s.crop.px[1]} px @ ${s.dpi} DPI` : `${f2(s.W)} × ${f2(s.H)} mm page`}</div>
      <div class="${s.type === 'png' ? 'lzdo' : 'dim'}">${s.type === 'nc' ? `Open → <b>Start</b>. ${esc(s.mode)}. Lines up by itself.` : s.type === 'png' ? `Line To Line Tracing → Next. <b>Untick Autosize</b>, then TYPE all four: <b class="lzval">W ${f2(s.crop.W)} &nbsp; H ${f2(s.crop.H)} &nbsp; X ${f2(s.crop.X)} &nbsp; Y ${f2(s.crop.Y)}</b>. If H changes when you type W, check it still reads ${f2(s.crop.H)} (the 🔒 lock keeps the shape). Speed, S-MAX, Create! Frame should match the cut.` : 'Open → speed and S-MAX → Create! Lines up by itself.'}</div><div class="${s.kind === 'ENGRAVE' ? 'lzwarn' : 'dim'}">${esc(s.warn)}</div>
      ${lzCardBurn(s, i)}
      <button data-lzdl="${i}">⬇ Download step ${s.n} only</button></div></div>`; }).join('');
  box.hidden = false;
}
$('lzSteps') && $('lzSteps').addEventListener('click', e => { const i = e.target.dataset.lzdl; if (i == null || !lzLast) return; const s = lzLast[+i];
  download(lzBlob(s), s.file); });
function laserKeyOfSel() { return sel.img ? 'img:' + sel.slot : sel.orn ? 'orn' : sel.letters.length ? 't:' + sel.letters[0].l : null; }
function laserUI() {
  const box = $('laserList'); if (!box || box.contains(document.activeElement)) return;
  const sk = laserKeyOfSel();
  box.innerHTML = laserItems().map(it => `<label class="lrow${it.key === sk ? ' on' : ''}"><span title="${esc(it.name)}">${esc(it.name)}</span><select data-lk="${it.key}">${(it.import ? ROLES_IMP : ROLES).map(([v, t]) => `<option value="${v}"${roleOf(it) === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`).join('') || '<div class="hint">Nothing to laser yet.</div>';
}
function laserOverlay() {
  if (!$('laserPrev') || !$('laserPrev').checked) return '';
  const it = laserItems(), sw = 'stroke-width="3" vector-effect="non-scaling-stroke" fill="none" pointer-events="none"';
  return `<g stroke="#e0302a" ${sw}>${it.filter(x => roleOf(x) === 'cutout').map(x => laserPart(x, 'cutout')).join('')}</g><g stroke="#2a6fe0" ${sw}>${it.filter(x => roleOf(x) === 'cutin').map(x => laserPart(x, 'cutin')).join('')}</g>`;
}
$('laserList').addEventListener('change', e => { const k = e.target.dataset.lk; if (!k) return; S.laser[k] = e.target.value; e.target.blur(); update(); commit(); });
$('laserPrev').addEventListener('change', () => render());
let lzZipMode = true;
function lzOpenBurn(zip) { lzZipMode = zip; lzBurnUI(); $('lzDlg').showModal ? $('lzDlg').showModal() : $('lzDlg').setAttribute('open', ''); }
$('laserZip').addEventListener('click', () => lzOpenBurn(true));
$('laserBtn').addEventListener('click', () => lzOpenBurn(false));
$('lzDlgCancel').addEventListener('click', () => $('lzDlg').close());
$('lzDlgGo').addEventListener('click', async () => { $('lzDlg').close(); $('lzInfo').textContent = 'Building laser pack…';
  try { $('lzInfo').textContent = await laserPack(lzZipMode); } catch (err) { console.warn(err); $('lzInfo').textContent = 'Laser export failed: ' + err.message; } });
['lzPic', 'lzLine', 'lzSmax'].forEach(id => { const e = $(id); if (!e) return; try { const v = localStorage.getItem('wf-' + id); if (v) e.value = v; } catch (x) { /* */ }
  e.addEventListener('change', () => { try { localStorage.setItem('wf-' + id, e.value); } catch (x) { /* */ } }); });
$('lzEtch') && $('lzEtch').addEventListener('change', () => { try { localStorage.setItem('wf-lzetch', $('lzEtch').value); } catch (e) { /* */ } });
try { const v = localStorage.getItem('wf-lzetch'); if (v && $('lzEtch')) $('lzEtch').value = v; } catch (e) { /* */ }
['lzW', 'lzH'].forEach(id => $(id).addEventListener('input', () => { if (S.hole && S.hole.on) update(); }));
['lzW', 'lzH'].forEach(id => $(id).addEventListener('change', () => { try { localStorage.setItem('wf-lz', JSON.stringify([$('lzW').value, $('lzH').value])); } catch (e) { /* */ } }));
try { const z = JSON.parse(localStorage.getItem('wf-lz') || 'null'); if (z) { $('lzW').value = z[0]; $('lzH').value = z[1]; } } catch (e) { /* */ }

// ---------- install / offline ----------
let deferred = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('installBtn').hidden = false; });
$('installBtn').onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('installBtn').hidden = true; };
window.addEventListener('appinstalled', () => { $('installBtn').hidden = true; });
const APP_VERSION = 'v57';
const WHATS_NEW = "v57: New ornaments – love heart, thunderbolt and dots – plus a Style choice for every ornament: Outline, Fill or Colour. Tap an ornament, then tap Outline, Fill or Colour. Colour is for colour printing and shows in colour on screen; the laser burns it as solid fill (or as lines, if you choose). Saved designs without the new choices burn exactly as before. v56: Lines sent from Waylands Path now arrive as thin lines (they were solid black blobs) and the laser burns them as lines. v55: Send to Waylands Post – preview and make the files there. Your usual Export buttons stay as they are, and a saved copy of v53 is still kept. v54: Save as Wayland design – a file Waylands Path can open too. Send to Waylands Path still works as before. A saved copy of v53 is kept if you need to go back. Your usual Export buttons are unchanged. v53: New Image frame. In Image layers › Placement choose \"Inside my own frame\": a separate shape (oval, rectangle, rounded or your path shape) that trims the picture. Drag its dots to bend it, the side squares to stretch it, the ⟳ to turn it, or type the size. Pull it in to clear letters that sit outside the path. The frame is not burned unless you choose to etch or cut it. Laser files are unchanged unless you use a frame. v52: New ✏️ Send to Waylands Path button (in Laser and Export). It opens your design in Waylands Path as a new project for line editing - letters arrive as outlines. Your Forge design and laser files are unchanged. v50: Add more text without making a new shape. Tap + Text in the layer bar at the top, T + Add text under Layers, or + Curved text / + Straight text in the Text section. The new text sits on your current shape and uses the usual lettering laser step; no extra outline or cut is made. + Add shape (new outline) is now clearly labelled.";
$('homeNews') && ($('homeNews').textContent = WHATS_NEW);
(() => { const w = $('homeNewsWrap'); if (!w) return; const k = 'wfNewsDismissed';
  const show = () => { w.hidden = !$('homeMain').hidden ? localStorage.getItem(k) === APP_VERSION : true; };
  $('homeNewsTap').textContent = "What's new in " + APP_VERSION + ' – tap to read';
  $('homeNewsTap').onclick = () => { $('homeNewsBody').hidden = !$('homeNewsBody').hidden; };
  $('homeNewsClose').onclick = () => { $('homeNewsBody').hidden = true; };
  $('homeNewsX').onclick = () => { localStorage.setItem(k, APP_VERSION); w.hidden = true; };
  window.wfNewsShow = show; show(); })(); $('updNews') && ($('updNews').textContent = 'v33: photo and filled letters are now .nc G-code - open and Start, nothing to type. Speed/power set in the app.');
$('homeVer').textContent = 'Wayland Forge ' + APP_VERSION;
$('updBtn').onclick = () => location.reload();
if ('serviceWorker' in navigator && location.protocol !== 'file:') window.addEventListener('load', () => {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) $('updBar').hidden = false; });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    const chk = () => reg.update().catch(() => {}); chk(); setInterval(chk, 30 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') chk(); });
    reg.addEventListener('updatefound', () => { const w = reg.installing; if (w) w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) $('updBar').hidden = false; }); });
  }).catch(err => console.warn('SW failed', err));
});


// ---- Load a picture from a link (button, or ?img=<https url> e.g. from Line Art Forge) ----
function svgSized(txt) { // give the SVG a real pixel size (2400 px long side) so it rasterises sharply
  const d = new DOMParser().parseFromString(txt, 'image/svg+xml'), sv = d.documentElement; if (!sv || sv.nodeName.toLowerCase() !== 'svg') return null;
  let vb = (sv.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number), w = parseFloat(sv.getAttribute('width')), h = parseFloat(sv.getAttribute('height'));
  if (vb.length !== 4 || vb.some(isNaN)) { vb = null; } const bw = vb ? vb[2] : w, bh = vb ? vb[3] : h; if (!(bw > 0 && bh > 0)) return null;
  if (!vb) sv.setAttribute('viewBox', '0 0 ' + bw + ' ' + bh); const k = 2400 / Math.max(bw, bh);
  sv.setAttribute('width', Math.round(bw * k)); sv.setAttribute('height', Math.round(bh * k));
  return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(new XMLSerializer().serializeToString(sv)))); }
async function loadImageLink(url) {
  let u; try { u = new URL(String(url || '').trim()); } catch (e) { u = null; }
  if (!u || u.protocol !== 'https:') { alert('That link can\'t be used. It needs to be a full web address starting with https://'); return false; }
  const fail = why => { alert('Could not load the picture from that link.\n\n' + why + '\n\nTip: download the picture and use Upload / replace picture instead.'); return false; };
  let res; try { res = await fetch(u.href, { mode: 'cors', cache: 'no-store' }); } catch (e) { return fail('The website did not allow it to be opened here, or you are offline.'); }
  if (!res.ok) return fail(res.status === 404 ? 'The picture was not found (404) – the link may have expired.' : 'The website answered with an error (' + res.status + ').');
  const blob = await res.blob(), ct = (res.headers.get('content-type') || blob.type || '').toLowerCase(), head = await blob.slice(0, 512).text();
  const isSvg = ct.includes('svg') || /<svg[\s>]/i.test(head), isImg = isSvg || ct.startsWith('image/') || /^\x89PNG/.test(head);
  if (!isImg) return fail('That link is not a picture (PNG or SVG).');
  let src; if (isSvg) { src = svgSized(await blob.text()); if (!src) return fail('That SVG file could not be read.'); }
  else src = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ok(null); r.readAsDataURL(blob); }); if (!src) return fail('The picture could not be read.');
  if (homeOpen) { archiveSession(); openState(defaults(), null); }
  const im = Object.assign(imgDefaults(), { id: uid(), name: (decodeURIComponent(u.pathname.split('/').pop() || '').replace(/\.\w+$/, '').slice(0, 30)) || 'Image ' + (S.images.length + 1), behind: false, src: null });
  S.images.push(im); sel.slot = im.id; sel.img = false; sel.orn = null; sel.letters = []; openSec('sec-img');
  return new Promise(ok => placeImage(src, null, isSvg, () => { S.images = S.images.filter(x => x !== im); fixSel(); update(); ok(fail('The file is not a picture this app can open.')); }) || setTimeout(() => ok(true), 0)); }
$('imgLink').onclick = () => { const v = prompt('Paste the picture link (PNG or SVG, starting with https://):'); if (v) loadImageLink(v); };
function imgParamBoot() { const q = new URLSearchParams(location.search), v = q.get('img'); if (!v) return;
  q.delete('img'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); loadImageLink(v); }

// ---------- Google Drive sync (appDataFolder: hidden folder only this app can see) ----------
// One Drive file per project: wfp-<id>.json holding the whole project (pictures included).
const SYNCK = 'wf-sync-v1', GAPI = 'https://www.googleapis.com', GSCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const sy = { tok: null, exp: 0, tc: null, busy: null, again: false, state: 'off', err: '', t: null, big: 4 * 1048576 };
const sm = () => { try { const m = JSON.parse(localStorage.getItem(SYNCK) || '{}'); m.files = m.files || {}; m.del = m.del || []; return m; } catch (e) { return { files: {}, del: [] }; } };
const smSet = m => localStorage.setItem(SYNCK, JSON.stringify(m));
function loadGis() { if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
  if (sy.gis) return sy.gis; sy.gis = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = ok; s.onerror = () => { sy.gis = null; no(new Error('offline')); }; document.head.appendChild(s); }); return sy.gis; }
const TOKK = 'wf-sync-tok';
function tokLoad() { if (sy.tok && Date.now() < sy.exp - 60000) return sy.tok; try { const t = JSON.parse(localStorage.getItem(TOKK) || 'null'); if (t && t.tok && Date.now() < t.exp - 60000) { sy.tok = t.tok; sy.exp = t.exp; return sy.tok; } } catch (e) { /* */ } return null; }
const withTimeout = (p, ms, msg) => Promise.race([p, new Promise((ok, no) => setTimeout(() => no(new Error(msg || 'timeout')), ms))]);
function getToken(interactive) { // only a button tap may show Google's pop-up; otherwise use the saved token (valid ~1 hour) or give up quietly
  const t = tokLoad(); if (t) return Promise.resolve(t);
  if (!interactive) return Promise.reject(new Error('auth'));
  if (!GOOGLE_CLIENT_ID || GOOGLE_CLIENT_ID === 'REPLACE_ME') return Promise.reject(new Error('setup'));
  return withTimeout(loadGis(), 20000, 'offline').then(() => withTimeout(new Promise((ok, no) => {
    const m = sm(), tc = google.accounts.oauth2.initTokenClient({ client_id: GOOGLE_CLIENT_ID, scope: GSCOPE, login_hint: m.email || undefined,
      callback: r => { if (r && r.access_token) { sy.tok = r.access_token; sy.exp = Date.now() + (r.expires_in || 3600) * 1000; try { localStorage.setItem(TOKK, JSON.stringify({ tok: sy.tok, exp: sy.exp })); } catch (e) { /* */ } ok(sy.tok); } else no(new Error('auth')); },
      error_callback: () => no(new Error('auth')) });
    tc.requestAccessToken({ prompt: m.connected ? '' : 'consent', login_hint: m.email || undefined });
  }), 180000, 'auth')); }
function tokForget() { sy.tok = null; sy.exp = 0; try { localStorage.removeItem(TOKK); } catch (e) { /* */ } }
async function rememberEmail() { try { const m = sm(); if (m.email) return; const r = await gfetch(GAPI + '/drive/v3/about?fields=user(emailAddress)'); const j = await r.json(); const e = j && j.user && j.user.emailAddress; if (e) { const m2 = sm(); m2.email = e; smSet(m2); } } catch (e) { /* not important */ } }
const idle = () => new Promise(r => setTimeout(r, 0));
async function gfetch(url, opt = {}) { const t = await getToken(false);
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 90000);
  let r; try { r = await fetch(url, { ...opt, signal: ac.signal, headers: { ...(opt.headers || {}), Authorization: 'Bearer ' + t } }); } catch (e) { throw new Error(ac.signal.aborted ? 'timeout' : 'offline'); } finally { clearTimeout(tm); }
  if (r.status === 401) { tokForget(); throw new Error('auth'); }
  if (!r.ok && r.status !== 404) throw new Error('http ' + r.status); return r; }
async function driveList() { let out = [], pt = '';
  do { const r = await gfetch(GAPI + '/drive/v3/files?spaces=appDataFolder&pageSize=1000&fields=' + encodeURIComponent('nextPageToken,files(id,name,appProperties)') + (pt ? '&pageToken=' + pt : ''));
    const j = await r.json(); out = out.concat(j.files || []); pt = j.nextPageToken || ''; } while (pt);
  return out.filter(f => /^wfp-.+\.json$/.test(f.name)); }
async function driveGet(fid) { const r = await gfetch(GAPI + '/drive/v3/files/' + fid + '?alt=media'); if (r.status === 404) return null; return r.json(); }
async function drivePut(x, fid) { // multipart for normal projects, resumable for big ones (large pictures)
  const meta = { name: 'wfp-' + x.id + '.json', mimeType: 'application/json', appProperties: { pid: x.id, updated: String(x.updated) } };
  if (!fid) meta.parents = ['appDataFolder'];
  const body = JSON.stringify(x), base = GAPI + '/upload/drive/v3/files' + (fid ? '/' + fid : ''), meth = fid ? 'PATCH' : 'POST';
  if (body.length > sy.big) {
    const r = await gfetch(base + '?uploadType=resumable&fields=id', { method: meth, headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'application/json' }, body: JSON.stringify(meta) });
    const loc = r.headers.get('Location'); if (!loc) throw new Error('upload');
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 300000); let r2; try { r2 = await fetch(loc, { method: 'PUT', signal: ac.signal, headers: { 'Content-Type': 'application/json' }, body }); } catch (e) { throw new Error('offline'); } finally { clearTimeout(tm); } if (!r2.ok) throw new Error('upload ' + r2.status); return (await r2.json()).id; }
  const bd = 'wfsync' + Math.random().toString(36).slice(2);
  const mp = '--' + bd + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + bd + '\r\nContent-Type: application/json\r\n\r\n' + body + '\r\n--' + bd + '--';
  const r = await gfetch(base + '?uploadType=multipart&fields=id', { method: meth, headers: { 'Content-Type': 'multipart/related; boundary=' + bd }, body: mp });
  if (r.status === 404) return drivePut(x, null); return (await r.json()).id; }
const shortDay = t => new Date(t).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
async function syncRun() { // pull newer, push changed, apply deletions; newest save wins, both kept if both changed
  const m = sm(), a = readProjs(), byId = new Map(a.map(x => [x.id, x])); let changed = false;
  for (const id of m.del.slice()) { const f = m.files[id]; if (f && f.fid) await gfetch(GAPI + '/drive/v3/files/' + f.fid, { method: 'DELETE' }); delete m.files[id]; m.del = m.del.filter(q => q !== id); smSet(m); }
  const remote = await driveList(), seen = new Set();
  for (const f of remote) { await idle(); const id = (f.appProperties && f.appProperties.pid) || f.name.slice(4, -5), ru = +(f.appProperties && f.appProperties.updated) || 0; seen.add(id);
    const x = byId.get(id), rec = m.files[id], base = rec ? rec.u : 0;
    if (!x) { if (rec && rec.u >= ru) { await gfetch(GAPI + '/drive/v3/files/' + f.id, { method: 'DELETE' }); delete m.files[id]; continue; } // deleted here earlier
      const p = await driveGet(f.id); if (p && p.state) { p.id = id; p.updated = p.updated || ru; a.push(p); byId.set(id, p); m.files[id] = { fid: f.id, u: p.updated }; changed = true; } continue; }
    if (ru === x.updated) { m.files[id] = { fid: f.id, u: ru }; continue; }
    const localCh = x.updated > base, remoteCh = ru > base;
    if (remoteCh && !localCh) { const p = await driveGet(f.id); if (p && p.state) { Object.assign(x, { name: p.name, state: p.state, updated: p.updated || ru }); m.files[id] = { fid: f.id, u: x.updated }; changed = true; } continue; }
    if (localCh && !remoteCh) { m.files[id] = { fid: await drivePut(x, f.id), u: x.updated }; continue; }
    // both devices changed it since the last sync: keep both, newest keeps the name
    const p = await driveGet(f.id); if (!p || !p.state) continue; p.updated = p.updated || ru;
    const older = p.updated > x.updated ? { ...x } : p, newer = p.updated > x.updated ? p : x;
    if (JSON.stringify(older.state) === JSON.stringify(newer.state)) { Object.assign(x, { name: newer.name, updated: newer.updated }); m.files[id] = { fid: newer === p ? f.id : await drivePut(x, f.id), u: x.updated }; changed = true; continue; } // same design on both: no copy
    Object.assign(x, { name: newer.name, state: newer.state, updated: newer.updated });
    const cp = { id: pid(), name: (older.name + ' (other device copy ' + shortDay(older.updated) + ')').slice(0, 90), updated: older.updated, state: older.state };
    a.splice(a.indexOf(x) + 1, 0, cp); byId.set(cp.id, cp); changed = true;
    m.files[id] = { fid: newer === p ? f.id : await drivePut(x, f.id), u: x.updated };
    m.files[cp.id] = { fid: await drivePut(cp, null), u: cp.updated }; seen.add(cp.id); }
  for (const x of a.slice()) { if (seen.has(x.id)) continue; await idle();
    const rec = m.files[x.id];
    if (rec && rec.fid && !seen.has(x.id) && x.updated <= rec.u) { a.splice(a.indexOf(x), 1); delete m.files[x.id]; changed = true; if (projId === x.id) projId = null; continue; } // deleted on the other device
    if (!rec || x.updated > rec.u || !seen.has(x.id)) m.files[x.id] = { fid: await drivePut(x, null), u: x.updated }; }
  m.last = Date.now(); m.connected = true; smSet(m);
  if (changed) { a.sort((p, q) => q.updated - p.updated); writeProjs(a, true); clearTimeout(sy.listT); sy.listT = setTimeout(() => { if (!$('homeProjs').hidden) listProjs(); }, 400); }
  return changed; }
function syncNow(interactive) { const m = sm(); if (!m.connected && !interactive) return Promise.resolve();
  if (!navigator.onLine) { sy.state = 'offline'; syncStatusUI(); return Promise.resolve(); }
  if (sy.busy) { sy.again = true; return sy.busy; }
  sy.state = 'busy'; syncStatusUI();
  if (!interactive && !tokLoad()) { sy.state = 'auth'; syncStatusUI(); return Promise.resolve(); } // never pop up on its own
  sy.busy = (interactive ? getToken(true) : Promise.resolve()).then(() => withTimeout(syncRun(), 600000, 'timeout')).then(() => { sy.state = 'ok'; rememberEmail(); },
    e => { const msg = String(e && e.message); sy.state = msg === 'setup' ? 'setup' : (msg === 'auth' ? 'auth' : (!navigator.onLine || msg === 'offline' || e instanceof TypeError ? 'offline' : 'err')); sy.err = msg; console.warn('sync', e); })
    .catch(e => console.warn('sync', e)).finally(() => { sy.busy = null; try { syncStatusUI(); } catch (e) { /* */ } if (sy.again) { sy.again = false; syncSoon(); } });
  return sy.busy; }
function syncSoon(fast) { if (!sm().connected) return; if (!tokLoad()) { sy.state = 'auth'; syncStatusUI(); return; } clearTimeout(sy.t); sy.t = setTimeout(() => syncNow(false), fast ? 300 : 6000); if (sy.state !== 'busy') { sy.state = navigator.onLine ? sy.state : 'offline'; syncStatusUI(); } }
const agoShort = t => { const s = (Date.now() - t) / 1000; return s < 60 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : ago(t); };
function syncStatusUI() { const box = $('syncBox'); if (!box) return; const m = sm();
  $('syncConnect').hidden = !!m.connected; $('syncNow').hidden = !m.connected;
  const st = $('syncStatus'); st.className = 'syncst ' + sy.state;
  st.textContent = !m.connected ? (sy.state === 'setup' ? 'Drive sync is not set up yet in this version.' : sy.state === 'auth' ? 'Could not connect – try again.' : 'Keep projects in step between your phone and laptop.')
    : sy.state === 'busy' ? '☁ Syncing…' : sy.state === 'offline' ? 'Offline – will sync later' : sy.state === 'auth' ? 'Sign in again – tap Sync now to reconnect'
    : sy.state === 'err' ? 'Sync problem – tap Sync now to try again' : sy.state === 'setup' ? 'Drive sync is not set up yet in this version.' : m.last ? '☁ Synced ' + agoShort(m.last) : '☁ Connected'; }
window.wfSyncSoon = syncSoon;
window.wfSyncDel = id => { const m = sm(); if (!m.connected) return; if (m.files[id]) { m.del.push(id); smSet(m); } syncSoon(1); };
window.wfSyncOpen = () => { syncStatusUI(); syncSoon(1); };
$('syncConnect').onclick = () => syncNow(true).then(() => { if (sy.state === 'ok') toast('Google Drive connected'); });
$('syncNow').onclick = () => syncNow(!tokLoad());
window.addEventListener('online', () => syncSoon(1)); window.addEventListener('offline', () => { sy.state = 'offline'; syncStatusUI(); });
setInterval(() => { if (!$('homeProjs').hidden) syncStatusUI(); }, 30000);
function syncBoot() { try { syncStatusUI(); if (sm().connected) { if (tokLoad()) setTimeout(() => syncNow(false), 4000); else { sy.state = 'auth'; syncStatusUI(); } } } catch (e) { console.warn('sync boot', e); } }
function dedupeProjs() { const a = readProjs(), seen = new Map(), out = [], gone = [];
  for (const x of a.slice().sort((p, q) => q.updated - p.updated)) { const k = JSON.stringify(x.state); if (seen.has(k)) { gone.push(x); continue; } seen.set(k, x); out.push(x); }
  return { out, gone }; }
$('projDedupe') && ($('projDedupe').onclick = async () => { const { out, gone } = dedupeProjs();
  if (!gone.length) { toast('No exact duplicates found'); return; }
  const k = await askDlg('Found ' + gone.length + ' exact duplicate' + (gone.length > 1 ? 's' : '') + ' (same design, saved more than once). Remove them and keep the newest of each?', [['go', 'Remove ' + gone.length, 'accent'], [null, 'Cancel']]); if (k !== 'go') return;
  if (writeProjs(out)) { gone.forEach(x => { if (projId === x.id) projId = null; window.wfSyncDel && wfSyncDel(x.id); }); listProjs(); toast('Removed ' + gone.length + ' duplicate' + (gone.length > 1 ? 's' : '')); } });
window.WF_SYNC = { now: syncNow, meta: sm, get state() { return sy.state; }, set big(v) { sy.big = v; }, forget() { tokForget(); }, dedupe: dedupeProjs };

// ---------- boot ----------
// ---------- v52: Send to Waylands Path. Writes the artwork as an SVG in true mm (letters already outlines) into storage both apps share
// (same website), then opens Waylands Path, which imports it as a new project. Read-only for the design; the laser export is not touched.
function shareDb() { return new Promise((ok, no) => { const r = indexedDB.open('wayland-share', 1); r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('x')) r.result.createObjectStore('x'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
async function sharePut(key, val) { const db = await shareDb(); try { await new Promise((ok, no) => { const t = db.transaction('x', 'readwrite'); t.objectStore('x').put(val, key); t.oncomplete = ok; t.onerror = () => no(t.error); }); } finally { db.close(); } }
async function pathArt() { await imgReady();
  const W = +$('lzW').value, H = +$('lzH').value; if (!(W >= 5 && H >= 5)) throw new Error('Set the size (W mm and H mm) in the Laser section first.');
  const P = lzPage(W, H), mm = a => +(a / P.k).toFixed(3), etchL = [], cutL = []; let photos = 0, n = 0;
  for (const it of laserItems()) { const r = roleOf(it); if (r === 'off') continue;
    if (it.im) { const pr = procImage(it.im); if (r === 'image' || !(pr && pr.paths)) { photos++; continue; } }
    if (r === 'cutin' || r === 'cutout') { const m = laserPart(it, r); if (m) { cutL.push(m); n++; } continue; }
    if (it.part === 'outer' || it.part === 'inner') { const sh = it.sh, m = withShape(sh, () => { const b = SB(), d = ringD(it.part === 'outer' ? 0 : -b.gap); return d ? `<path d="${d}" data-wpw="${mm(b.width)}"/>` : ''; }); if (m) { etchL.push(wrapSh(sh, m)); n++; } continue; } // shape line = one centre line with its width
    const m = laserPart(it, 'fill') + (it.key === 'orn' ? laserPart({ ...it, wide: true }, 'fill') : ''); if (m) { etchL.push(m); n++; } }
  if (!n) throw new Error(photos ? 'This design is only a photo - Waylands Path works with lines. Open the picture straight in Waylands Path to trace it.' : 'Nothing to send - every part is set to Skip.');
  const sw = f2(0.2 * P.k), body = `<g data-wp="etch" fill="none" stroke="#000" stroke-width="${sw}">${etchL.join('')}</g><g data-wp="cut" fill="none" stroke="#000" stroke-width="${sw}">${cutL.join('')}</g>`;
  return { svg: lzSVG(W, H, body, designName() || 'Wayland Forge design'), W, H, photos, name: designName() || 'Forge design' }; }
async function sendToPath() { let a; try { a = await pathArt(); } catch (e) { toast(e.message); return; }
  if (!confirm(`Open this design in Waylands Path to edit the lines?\n\n• It opens there as a new project, ${f2(a.W)} × ${f2(a.H)} mm page.\n• Letters arrive as outlines (a line round each letter), not single lines.${a.photos ? `\n• ${a.photos} photo${a.photos > 1 ? 's stay' : ' stays'} in Forge (Waylands Path works with lines).` : ''}\n• Your design here in Forge is kept just as it is.`)) return;
  let design = null; try { design = WD.fromForge(S, { W: a.W, H: a.H, name: a.name, version: APP_VERSION, svg: a.svg, photos: a.photos, items: [] }); } catch (e) { design = null; }
  try { saveNow(); await sharePut('toPath', { v: 2, from: 'wayland-forge', name: a.name, svg: a.svg, design, W: a.W, H: a.H, photos: a.photos, t: Date.now() }); }
  catch (e) { toast('Could not hand the design over: ' + (e.message || e)); return; }
  location.href = new URL('../waylands-path/?from=forge', location.href).href; }
document.querySelectorAll('[data-topath]').forEach(b => b.addEventListener('click', sendToPath));
  ['wdSave','wdSave2'].forEach(id => { const el = $(id); if (el) el.addEventListener('click', () => saveWaylandDesign().catch(e => toast(e.message || String(e)))); });
  ['toPostBtn','toPostBtn2'].forEach(id => { const el = $(id); if (el) el.addEventListener('click', () => sendToPost().catch(e => toast(e.message || String(e)))); });


async function sendToPost() {
  let art = null; try { art = await pathArt(); } catch (e) { art = null; }
  if (!art || !art.svg) { toast('Nothing to send yet'); return; }
  if (!confirm('Open this design in Waylands Post?\n\n• Post previews it and makes the laser or print files.\n• Your design here in Wayland Forge is kept just as it is.\n• Your usual Export buttons here still work.\n• If you are sending it to a laptop, tap Cancel and use Save as Wayland design instead.')) return;
  const design = WD.fromForge(S, { W: art.W, H: art.H, name: art.name || designName() || 'Untitled', version: APP_VERSION, svg: art.svg, photos: art.photos, items: [] });
  try { saveNow(); await sharePut('toPost', { v: 2, from: 'wayland-forge', name: design.name, design, svg: art.svg, W: art.W, H: art.H, t: Date.now() }); }
  catch (e) { toast('Could not hand the design over: ' + (e.message || e)); return; }
  location.href = new URL('../waylands-post/?from=forge', location.href).href;
}

async function saveWaylandDesign() {
  let art = null; try { art = await pathArt(); } catch (e) { art = null; }
  const W = art ? art.W : +($('lzW') || {}).value || 100, H = art ? art.H : +($('lzH') || {}).value || 100;
  const doc = WD.fromForge(S, { W, H, name: designName() || 'Untitled', version: APP_VERSION, svg: art && art.svg, photos: art && art.photos, items: [] });
  const blob = new Blob([WD.stringify(doc)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = WD.fileName(doc); a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Saved ' + WD.fileName(doc));
}
async function openWaylandInForge(doc) {
  const r = WD.toForge(doc);
  if (r.kind === 'project' && r.state) { saveNow(); openState(r.state, null); toast('Opened Wayland design'); return; }
  saveNow();
  const st = defaults(); st.name = r.name || 'Untitled'; st.layers = []; st.ornaments = [];
  if (st.shapes && st.shapes[0] && st.shapes[0].base) { st.shapes[0].base.outer = false; st.shapes[0].base.inner = false; }
  const sMm = {}; try { (doc.layers || []).forEach(L => (L.items || []).forEach(it => { if (it && it.id && +it.strokeMm > 0) sMm[it.id] = +it.strokeMm; })); } catch (e) { /* */ }
  st.imports = (r.imports || []).map(im => { const o = { id: im.id || uid(), name: im.name || 'Imported line', role: im.role || 'etch', d: im.d, dMm: im.d, closed: !!im.closed }; if (sMm[im.id]) o.strokeMm = sMm[im.id]; return o; });
  let w = (r.artboard && r.artboard.width) || 100, h = (r.artboard && r.artboard.height) || 100;
  // v56: Path writes its lines in mm from the picture's own corner, not from the page corner, so the drawing can sit off the page
  // (e.g. 5 mm in and 18 mm down) and its bottom runs off the end. If the lines stick out of the page, slide them so their top-left is the page corner.
  try {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, okAll = st.imports.length > 0;
    for (const im of st.imports) { if (!/^[MLCZmlcz0-9\s.,eE+-]*$/.test(im.d || '') || /[mlc]/.test(im.d)) { okAll = false; break; }
      const nums = (im.d.match(/-?\d*\.?\d+(?:e[+-]?\d+)?/gi) || []).map(Number);
      for (let i = 0; i + 1 < nums.length; i += 2) { x0 = Math.min(x0, nums[i]); x1 = Math.max(x1, nums[i]); y0 = Math.min(y0, nums[i + 1]); y1 = Math.max(y1, nums[i + 1]); } }
    if (okAll && isFinite(x0) && (x0 < -0.5 || y0 < -0.5 || x1 > w + 0.5 || y1 > h + 0.5)) {
      const R = n => +n.toFixed(4);
      st.imports.forEach(im => { let k = 0; im.d = im.d.replace(/-?\d*\.?\d+(?:e[+-]?\d+)?/gi, m => R(+m - (k++ % 2 ? y0 : x0))); im.dMm = im.d; });
      w = Math.max(w, R(x1 - x0)); h = Math.max(h, R(y1 - y0));
    }
  } catch (e) { /* leave the lines where they are */ }
  openState(st, null);
  if ($('lzW')) $('lzW').value = w; if ($('lzH')) $('lzH').value = h;
  if ($('exW')) $('exW').value = w; if ($('exH')) $('exH').value = h;
  try { update(); } catch (e) { /* redraw with the real page size */ }
  try { fitView(); } catch (e) { /* */ }
  toast('Opened Wayland design as lines. Your usual Export still works.');
}
async function shareGet(key) {
  const db = await shareDb();
  try { return await new Promise((ok, no) => { const tx = db.transaction('x', 'readonly'); const q = tx.objectStore('x').get(key); tx.oncomplete = () => ok(q.result); tx.onerror = () => no(tx.error); }); }
  finally { db.close(); }
}
async function shareDel(key) {
  const db = await shareDb();
  try { await new Promise((ok, no) => { const tx = db.transaction('x', 'readwrite'); tx.objectStore('x').delete(key); tx.oncomplete = ok; tx.onerror = () => no(tx.error); }); }
  finally { db.close(); }
}
let pendingPath = null;
async function checkPath() {
  let rec = null; try { rec = await shareGet('toForge'); } catch (e) { return; }
  if (!rec || !rec.design) return;
  pendingPath = rec;
  const openIt = async () => { const d = pendingPath && pendingPath.design; pendingPath = null; try { await shareDel('toForge'); } catch (e) {} if (d) await openWaylandInForge(d); };
  if (/[?&]from=path\b/.test(location.search)) { try { history.replaceState(null, '', location.pathname); } catch (e) {} await openIt(); return; }
  const dlg = $('fromPathDlg'), note = $('fromPathNote');
  if (note) note.textContent = (rec.name || 'A design') + ' is waiting from Waylands Path. Open it here? Your current Forge design is saved first.';
  if (dlg && dlg.showModal) dlg.showModal(); else if (confirm('Open the design from Waylands Path?')) await openIt();
  if ($('fromPathOk')) $('fromPathOk').onclick = async () => { if (dlg && dlg.close) dlg.close(); await openIt(); };
  if ($('fromPathDrop')) $('fromPathDrop').onclick = async () => { if (dlg && dlg.close) dlg.close(); pendingPath = null; try { await shareDel('toForge'); } catch (e) {} };
}

window.FR = window.FRmake ? window.FRmake({ get S() { return S; }, get sel() { return sel; }, get view() { return view; }, stage, render, update, commit, IM, imgAspect, mmPerArt, pathSamples, clipShapeOf, toast }) : null; if (window.FR) FR.init(); // v53 image frame
window.WF = { pathArt, sendToPath, saveWaylandDesign, openWaylandInForge, sendToPost, get FR() { return window.FR; }, IM: () => IM(), laserSteps, mmPerArt: () => mmPerArt(), render: () => render(), commit: () => commit(), loadImageLink: u => loadImageLink(u), showHome, closeHome, openState, newDesign: () => $('homeNew').click(), get projId() { return projId; }, openSec: id => openSec(id), setSnap: n => setSnap(n), isSheet: () => isSheet(), fitView: () => fitView(), fitInside, fillInner, get sel() { return sel; }, mode, procImage, get state() { return S; }, set state(v) { S = sanitize(v); geoCache.key = ''; fixSel(); update(); commit(); }, exportSVG, layoutLayer, buildArt, curShape, doExport, update, maxInnerGap, laserPack, laserItems, selectRail, renderLayerRail };
(async () => {
  await kvLoad(); migrateProjs();
  setTimeout(() => checkPath().catch(e => console.warn(e)), 80);
  await Promise.all(FONTS.map(async ([name, file]) => { const buf = window.WF_FONTS ? Uint8Array.from(atob(window.WF_FONTS[file]), c => c.charCodeAt(0)).buffer : await (await fetch('fonts/' + file)).arrayBuffer(); fonts[name] = opentype.parse(buf); try { const ff = new FontFace('WF ' + name, buf.slice(0)); document.fonts.add(ff); ff.load(); } catch (e) { /* preview only */ } }));
  // start on the home screen; projects open only from Projects
  $('loading').remove(); update(); commit();
  document.body.dataset.ready = '1';
  syncBoot(); imgParamBoot();
})().catch(err => { $('loading').textContent = 'Failed to load fonts: ' + err.message; console.error(err); });
})();
