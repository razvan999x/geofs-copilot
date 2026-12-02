/* GeoFS Copilot – Livery Studio.
 * A layer editor that runs inside GeoFS and repaints the aircraft live while you work.
 * Loaded on demand by the plugin (geofs-copilot.user.js) and opened with GCStudio.open(ctx).
 * Works on the aircraft's own texture files, so it fits every aircraft. */
(function () {
  'use strict';
  if (window.GCStudio && window.GCStudio.version >= 1) return;

  const FONTS = ['Poppins', 'Montserrat', 'Oswald', 'Bebas Neue', 'Anton', 'Russo One', 'Orbitron', 'Exo 2', 'Roboto Condensed', 'Playfair Display', 'Pacifico', 'Permanent Marker'];
  const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Anton&family=Bebas+Neue&family=Exo+2:ital,wght@0,800;1,800&family=Montserrat:ital,wght@0,800;1,800&family=Orbitron:wght@800&family=Oswald:wght@700&family=Pacifico&family=Permanent+Marker&family=Playfair+Display:ital,wght@0,800;1,800&family=Poppins:ital,wght@0,800;1,800&family=Roboto+Condensed:ital,wght@0,800;1,800&family=Russo+One&display=swap';
  const BLENDS = [['source-over', 'Normal'], ['multiply', 'Multiply'], ['screen', 'Screen'], ['overlay', 'Overlay'], ['soft-light', 'Soft light'], ['color', 'Colour'], ['hue', 'Hue']];
  const SHAPES = ['rect', 'round', 'ellipse', 'triangle', 'slant', 'star', 'chevron'];
  const SHAPE_IC = { rect: '▬', round: '⬭', ellipse: '⬤', triangle: '▲', slant: '▱', star: '★', chevron: '❯' };
  const PV_MAX = 2048;                       // preview resolution while editing (full resolution for the aircraft / export)

  let X = null;                              // context from the plugin
  let D = null;                              // the document (project)
  const RT = { img: new Map(), bmp: new Map(), mask: new Map(), base: {}, dirtyBmp: new Set() };
  const ST = { tool: 'move', sel: null, color: '#e53935', color2: '#1e88e5', brush: 40, hard: 0.8, tol: 32, contig: true, shapeKind: 'rect', view: { s: 1, ox: 0, oy: 0 }, undo: [], redo: [], dirty: false, collapsed: false, dock: 'left', selMask: null, applyT: 0, lastUrls: {} };
  let UI = {};
  const L = (ro, en) => (X ? X.L(ro, en) : en);
  const uid = () => Math.random().toString(36).slice(2, 10);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const slot = () => D.slots[D.cur];
  const layers = () => slot().layers;
  const selL = () => layers().find((l) => l.id === ST.sel) || null;
  const isXform = (l) => l && (l.type === 'text' || l.type === 'shape' || l.type === 'image');
  const newCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const loadImage = (src) => new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => rej(new Error('image')); i.src = src; });
  const blobToDataURL = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
  const canvasBlob = (c, type, q) => new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), type, q));

  /* ======================= base textures ======================= */
  async function prepareBase(fn, blob) {
    const img = await loadImage(URL.createObjectURL(blob));
    const w = img.naturalWidth, h = img.naturalHeight;
    const tpl = newCanvas(w, h); tpl.getContext('2d').drawImage(img, 0, 0);
    const data = tpl.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h);
    // panel-line map: white everywhere except the fine details (lines, rivets, door outlines)
    const lum = newCanvas(w, h), lc = lum.getContext('2d'); lc.filter = 'grayscale(1)'; lc.drawImage(tpl, 0, 0);
    const blur = newCanvas(w, h), bc = blur.getContext('2d'); bc.filter = `grayscale(1) blur(${Math.max(2, Math.round(w / 700))}px)`; bc.drawImage(tpl, 0, 0);
    const a = lc.getImageData(0, 0, w, h), b = bc.getImageData(0, 0, w, h), o = lc.createImageData(w, h);
    for (let i = 0; i < a.data.length; i += 4) {
      const v = clamp(255 + (a.data[i] - b.data[i]) * 1.8, 90, 255);
      o.data[i] = o.data[i + 1] = o.data[i + 2] = v; o.data[i + 3] = 255;
    }
    const shade = newCanvas(w, h); shade.getContext('2d').putImageData(o, 0, 0);
    // primer: white paint with the panel lines (a clean start)
    const primer = newCanvas(w, h), pc = primer.getContext('2d'); pc.fillStyle = '#f2f3f5'; pc.fillRect(0, 0, w, h); pc.globalCompositeOperation = 'multiply'; pc.drawImage(shade, 0, 0);
    RT.base[fn] = { w, h, tpl, data, shade, primer };
    return { w, h };
  }

  /* ======================= paint specs ======================= */
  function paintStyle(ctx, p, w, h) {
    if (!p) return '#ffffff';
    if (p.k === 'gold' || p.k === 'silver' || p.k === 'chrome') {
      const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      const st = p.k === 'gold' ? [[0, '#7a571a'], [0.2, '#f6de80'], [0.42, '#fff6c4'], [0.55, '#c49634'], [0.78, '#946a1c'], [0.92, '#e8c460'], [1, '#7a5718']]
        : p.k === 'silver' ? [[0, '#5b6168'], [0.22, '#e9edf2'], [0.42, '#ffffff'], [0.55, '#a9b0b8'], [0.78, '#7d848c'], [0.92, '#d9dee4'], [1, '#575c63']]
          : [[0, '#1d2733'], [0.3, '#8fa3b8'], [0.48, '#ffffff'], [0.52, '#3a4654'], [0.75, '#9fb2c6'], [1, '#e7eef6']];
      st.forEach(([o, c]) => g.addColorStop(o, c)); return g;
    }
    if (p.k === 'lin') {
      const r = (p.a || 0) * Math.PI / 180, dx = Math.cos(r) * w / 2, dy = Math.sin(r) * h / 2;
      const g = ctx.createLinearGradient(-dx, -dy, dx, dy); g.addColorStop(0, p.c1); g.addColorStop(1, p.c2 || '#ffffff'); return g;
    }
    return p.c1 || '#ffffff';
  }

  /* ======================= rendering ======================= */
  const TMP = {};
  function tmp(which, w, h) { let c = TMP[which]; if (!c || c.width !== w || c.height !== h) c = TMP[which] = newCanvas(w, h); const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.filter = 'none'; x.clearRect(0, 0, w, h); return c; }

  function textMetrics(l) {
    const c = tmp('m', 8, 8).getContext('2d');
    c.font = `${l.italic ? 'italic ' : ''}${l.weight || 800} 200px "${l.font}"`;
    try { c.letterSpacing = (l.spacing || 0) + 'px'; } catch (e) { /* */ }
    const m = c.measureText(l.text || ' ');
    const left = m.actualBoundingBoxLeft || 0, right = m.actualBoundingBoxRight || m.width, asc = m.actualBoundingBoxAscent || 150, desc = m.actualBoundingBoxDescent || 40;
    return { w: Math.max(1, left + right), h: Math.max(1, asc + desc), left, asc };
  }

  function drawShape(c, l) {
    const w = l.w, h = l.h; c.beginPath();
    switch (l.shape) {
      case 'ellipse': c.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2); break;
      case 'round': { const r = Math.min(w, h) / 2; if (c.roundRect) c.roundRect(-w / 2, -h / 2, w, h, r); else c.rect(-w / 2, -h / 2, w, h); break; }
      case 'triangle': c.moveTo(0, -h / 2); c.lineTo(w / 2, h / 2); c.lineTo(-w / 2, h / 2); c.closePath(); break;
      case 'slant': { const s = Math.min(w * 0.45, h * 0.8); c.moveTo(-w / 2 + s, -h / 2); c.lineTo(w / 2, -h / 2); c.lineTo(w / 2 - s, h / 2); c.lineTo(-w / 2, h / 2); c.closePath(); break; }
      case 'chevron': { const t = Math.min(w, h) * 0.38; c.moveTo(-w / 2, -h / 2); c.lineTo(-w / 2 + t, -h / 2); c.lineTo(w / 2, 0); c.lineTo(-w / 2 + t, h / 2); c.lineTo(-w / 2, h / 2); c.lineTo(w / 2 - t, 0); c.closePath(); break; }
      case 'star': { for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.42 : 1, a = -Math.PI / 2 + i * Math.PI / 5; const px = Math.cos(a) * r * w / 2, py = Math.sin(a) * r * h / 2; if (i) c.lineTo(px, py); else c.moveTo(px, py); } c.closePath(); break; }
      default: c.rect(-w / 2, -h / 2, w, h);
    }
  }

  function drawContent(c, l, W, H) {
    if (l.type === 'region') {
      if (l.mask) { const m = RT.mask.get(l.mask); if (!m) return; c.drawImage(m, 0, 0, W, H); c.globalCompositeOperation = 'source-in'; }
      c.save(); c.translate(W / 2, H / 2); c.fillStyle = paintStyle(c, l.paint, W, H); c.fillRect(-W / 2, -H / 2, W, H); c.restore();
      c.globalCompositeOperation = 'source-over'; return;
    }
    if (l.type === 'paint') { const b = RT.bmp.get(l.id); if (b) c.drawImage(b, 0, 0, W, H); return; }
    c.save(); c.translate(l.x, l.y); c.rotate((l.rot || 0) * Math.PI / 180); c.scale(l.fx ? -1 : 1, l.fy ? -1 : 1);
    if (l.type === 'image') { const im = RT.img.get(l.src); if (im) c.drawImage(im, -l.w / 2, -l.h / 2, l.w, l.h); }
    else if (l.type === 'shape') {
      drawShape(c, l); c.fillStyle = paintStyle(c, l.paint, l.w, l.h); if (!l.noFill) c.fill();
      if (l.stroke && l.stroke.w > 0) { c.lineWidth = l.stroke.w; c.strokeStyle = l.stroke.c; c.lineJoin = 'round'; c.stroke(); }
    } else if (l.type === 'text') {
      const m = textMetrics(l); const sx = l.w / m.w, sy = l.h / m.h;
      c.scale(sx, sy);
      c.font = `${l.italic ? 'italic ' : ''}${l.weight || 800} 200px "${l.font}"`;
      try { c.letterSpacing = (l.spacing || 0) + 'px'; } catch (e) { /* */ }
      const tx = -m.w / 2 + m.left, ty = -m.h / 2 + m.asc;
      if (l.stroke && l.stroke.w > 0) { c.lineJoin = 'round'; c.lineWidth = l.stroke.w * 2 / ((sx + sy) / 2); c.strokeStyle = l.stroke.c; c.strokeText(l.text, tx, ty); }
      if (l.shadow) { c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 12; c.shadowOffsetX = 4; c.shadowOffsetY = 6; }
      c.fillStyle = paintStyle(c, l.paint, m.w, m.h); c.fillText(l.text, tx, ty);
    }
    c.restore();
  }

  /** draw one texture into `out` (resized to texture size × scale) */
  function compose(fn, out, scale) {
    const s = D.slots[fn], B = RT.base[fn]; if (!s || !B) return;
    const W = Math.round(B.w * scale), H = Math.round(B.h * scale);
    if (out.width !== W || out.height !== H) { out.width = W; out.height = H; }
    const ctx = out.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(s.base === 'primer' ? B.primer : B.tpl, 0, 0, W, H);
    for (const l of s.layers) {
      if (!l.visible) continue;
      const T = tmp('a', W, H), tc = T.getContext('2d');
      tc.setTransform(scale, 0, 0, scale, 0, 0);
      drawContent(tc, l, B.w, B.h);
      tc.setTransform(1, 0, 0, 1, 0, 0);
      if (l.clip && RT.mask.get(l.clip)) { tc.globalCompositeOperation = 'destination-in'; tc.drawImage(RT.mask.get(l.clip), 0, 0, W, H); tc.globalCompositeOperation = 'source-over'; }
      if (l.shade) {
        const A = tmp('b', W, H), ac = A.getContext('2d'); ac.drawImage(T, 0, 0);
        tc.globalCompositeOperation = 'multiply'; tc.drawImage(B.shade, 0, 0, W, H);
        tc.globalCompositeOperation = 'destination-in'; tc.drawImage(A, 0, 0);
        tc.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = l.opacity == null ? 1 : l.opacity; ctx.globalCompositeOperation = l.blend || 'source-over';
      ctx.drawImage(T, 0, 0);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  }

  /* ======================= assets in layers ======================= */
  async function ensureAssets() {
    const jobs = [];
    Object.values(D.slots).forEach((s) => {
      Object.entries(s.masks || {}).forEach(([k, url]) => { if (url && !RT.mask.has(k)) jobs.push(loadImage(url).then((im) => { const c = newCanvas(im.naturalWidth, im.naturalHeight); c.getContext('2d').drawImage(im, 0, 0); RT.mask.set(k, c); })); });
      s.layers.forEach((l) => {
        if (l.type === 'image' && l.src && !RT.img.has(l.src)) jobs.push(loadImage(l.src).then((im) => RT.img.set(l.src, im)));
        if (l.type === 'paint' && !RT.bmp.has(l.id)) {
          const B = RT.base[s.fn] || { w: s.w, h: s.h }, c = newCanvas(B.w, B.h); RT.bmp.set(l.id, c);
          if (l.bmp) jobs.push(loadImage(l.bmp).then((im) => c.getContext('2d').drawImage(im, 0, 0, c.width, c.height)));
        }
      });
    });
    await Promise.all(jobs.map((j) => j.catch(() => null)));
  }

  /* ======================= document ======================= */
  function newDoc(slots) {
    const d = { v: 1, id: uid(), name: L('Livreaua mea', 'My livery'), aircraft: X.acKey(), acName: X.acName(), t: Date.now(), cur: slots[0].filename, slots: {} };
    slots.forEach((t) => { d.slots[t.filename] = { fn: t.filename, w: 0, h: 0, base: 'template', layers: [], masks: {} }; });
    return d;
  }
  function snap() {
    const o = {};
    Object.entries(D.slots).forEach(([k, s]) => { o[k] = { base: s.base, masks: Object.assign({}, s.masks), layers: s.layers.map((l) => Object.assign({}, l, { paint: l.paint && Object.assign({}, l.paint), stroke: l.stroke && Object.assign({}, l.stroke) })) }; });
    return { kind: 'doc', slots: o, sel: ST.sel, cur: D.cur };
  }
  function restoreSnap(sn) { Object.entries(sn.slots).forEach(([k, v]) => { if (D.slots[k]) Object.assign(D.slots[k], v); }); ST.sel = sn.sel; D.cur = sn.cur; }
  function pushUndo(entry) { ST.undo.push(entry || snap()); if (ST.undo.length > 60) ST.undo.shift(); ST.redo.length = 0; }
  function changed(full) { ST.dirty = true; D.t = Date.now(); render(); if (full !== false) scheduleApply(); refreshPanels(); }
  function bmpSwap(e, from, to) {
    const c = RT.bmp.get(e.id) || RT.mask.get(e.id); if (!c) return false;
    const cx = c.getContext('2d'); const cur = cx.getImageData(e.x, e.y, e.w, e.h); cx.putImageData(e.data, e.x, e.y);
    to.push(Object.assign({}, e, { data: cur })); RT.dirtyBmp.add(e.id); return true;
  }
  function undo() { const e = ST.undo.pop(); if (!e) return; if (e.kind === 'bmp') bmpSwap(e, ST.undo, ST.redo); else { ST.redo.push(snap()); restoreSnap(e); } changed(); }
  function redo() { const e = ST.redo.pop(); if (!e) return; if (e.kind === 'bmp') bmpSwap(e, ST.redo, ST.undo); else { ST.undo.push(snap()); restoreSnap(e); } changed(); }

  function addLayer(l, atBottom) {
    pushUndo();
    l = Object.assign({ id: uid(), visible: true, locked: false, opacity: 1, blend: 'source-over', shade: false, clip: null }, l);
    const arr = layers(); if (atBottom) arr.unshift(l); else arr.push(l);
    ST.sel = l.id; changed(); return l;
  }
  function center() { const B = RT.base[D.cur]; const v = ST.view, c = UI.view; const x = (c.width / 2 - v.ox) / v.s, y = (c.height / 2 - v.oy) / v.s; return [clamp(x, 0, B.w), clamp(y, 0, B.h)]; }
  function addText(x, y) {
    const B = RT.base[D.cur]; if (x == null) [x, y] = center();
    const l = { type: 'text', name: 'Text', text: 'GeoFS Copilot', font: 'Poppins', weight: 800, italic: false, spacing: 0, paint: { k: 'solid', c1: ST.color, c2: ST.color2, a: 0 }, stroke: { c: '#000000', w: 0 }, x, y, rot: 0, fx: false, fy: false };
    const m = textMetrics(l), h = Math.round(B.h / 30); l.h = h; l.w = Math.round(m.w * h / m.h);
    return addLayer(l);
  }
  function addShape(kind, x, y, w, h) {
    const B = RT.base[D.cur]; if (x == null) [x, y] = center();
    return addLayer({ type: 'shape', name: L('Formă', 'Shape'), shape: kind || ST.shapeKind, paint: { k: 'solid', c1: ST.color, c2: ST.color2, a: 0 }, stroke: { c: '#ffffff', w: 0 }, x, y, w: w || B.w / 6, h: h || B.h / 40, rot: 0, fx: false, fy: false });
  }
  async function addImage(file, asFullTexture) {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) { X.toast(L('Imaginea e prea mare (max. 15 MB).', 'The image is too large (max 15 MB).')); return; }
    let url = await blobToDataURL(file);
    let im = await loadImage(url);
    const B = RT.base[D.cur], maxSide = asFullTexture ? Math.max(B.w, B.h) : 2048;
    if (Math.max(im.naturalWidth, im.naturalHeight) > maxSide || /svg/.test(file.type)) {
      const k = Math.min(1, maxSide / Math.max(im.naturalWidth, im.naturalHeight)), c = newCanvas(im.naturalWidth * k, im.naturalHeight * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      url = c.toDataURL(/png|svg|gif|webp/.test(file.type) ? 'image/png' : 'image/jpeg', 0.92); im = await loadImage(url);
    }
    RT.img.set(url, im);
    if (asFullTexture) return addLayer({ type: 'image', name: L('Textură importată', 'Imported texture'), src: url, x: B.w / 2, y: B.h / 2, w: B.w, h: B.h, rot: 0, fx: false, fy: false }, true);
    const [x, y] = center(); const k = Math.min(B.w / 5 / im.naturalWidth, B.h / 5 / im.naturalHeight);
    return addLayer({ type: 'image', name: (file.name || 'Image').slice(0, 24), src: url, x, y, w: im.naturalWidth * k, h: im.naturalHeight * k, rot: 0, fx: false, fy: false });
  }
  function addPaintLayer() { const B = RT.base[D.cur]; const id = uid(); RT.bmp.set(id, newCanvas(B.w, B.h)); return addLayer({ id, type: 'paint', name: L('Desen', 'Drawing') }); }
  function duplicate(mirror) {
    const l = selL(); if (!l) return; pushUndo();
    const B = RT.base[D.cur], c = Object.assign({}, l, { id: uid(), paint: l.paint && Object.assign({}, l.paint), stroke: l.stroke && Object.assign({}, l.stroke), name: l.name + (mirror ? ' ⇋' : ' 2') });
    if (isXform(c)) {
      if (mirror === 'h') { c.x = B.w - l.x; c.fx = !l.fx; c.rot = -(l.rot || 0); }
      else if (mirror === 'v') { c.y = B.h - l.y; c.fy = !l.fy; c.rot = -(l.rot || 0); }
      else { c.x += B.w / 60; c.y += B.h / 60; }
    }
    if (l.type === 'paint') { const src = RT.bmp.get(l.id), n = newCanvas(src.width, src.height), nc = n.getContext('2d'); if (mirror === 'h') { nc.translate(n.width, 0); nc.scale(-1, 1); } if (mirror === 'v') { nc.translate(0, n.height); nc.scale(1, -1); } nc.drawImage(src, 0, 0); RT.bmp.set(c.id, n); RT.dirtyBmp.add(c.id); }
    const arr = layers(); arr.splice(arr.indexOf(l) + 1, 0, c); ST.sel = c.id; changed();
  }
  function removeSel() { const l = selL(); if (!l) return; pushUndo(); const a = layers(); a.splice(a.indexOf(l), 1); ST.sel = null; changed(); }
  function moveLayer(d) { const l = selL(); if (!l) return; const a = layers(), i = a.indexOf(l), j = clamp(i + d, 0, a.length - 1); if (i === j) return; pushUndo(); a.splice(i, 1); a.splice(j, 0, l); changed(); }

  /* ======================= magic wand / selection ======================= */
  function wand(x, y, mode) {
    const B = RT.base[D.cur], w = B.w, h = B.h; x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= w || y >= h) return;
    const d = B.data.data, i0 = (y * w + x) * 4, r0 = d[i0], g0 = d[i0 + 1], b0 = d[i0 + 2], tol = ST.tol * 2.2;
    const like = (p) => { const j = p * 4; return Math.abs(d[j] - r0) <= tol && Math.abs(d[j + 1] - g0) <= tol && Math.abs(d[j + 2] - b0) <= tol; };
    const m = new Uint8Array(w * h);
    if (ST.contig) {
      const stack = [y * w + x]; m[y * w + x] = 1;
      while (stack.length) {
        const p = stack.pop(), px = p % w;
        if (px > 0 && !m[p - 1] && like(p - 1)) { m[p - 1] = 1; stack.push(p - 1); }
        if (px < w - 1 && !m[p + 1] && like(p + 1)) { m[p + 1] = 1; stack.push(p + 1); }
        if (p >= w && !m[p - w] && like(p - w)) { m[p - w] = 1; stack.push(p - w); }
        if (p + w < w * h && !m[p + w] && like(p + w)) { m[p + w] = 1; stack.push(p + w); }
      }
    } else { for (let p = 0; p < w * h; p++) if (like(p)) m[p] = 1; }
    const cur = ST.selMask && ST.selMask.fn === D.cur ? ST.selMask.m : null;
    if (cur && mode === 'add') for (let p = 0; p < m.length; p++) m[p] = m[p] | cur[p];
    if (cur && mode === 'sub') for (let p = 0; p < m.length; p++) m[p] = cur[p] && !m[p] ? 1 : 0;
    setSelection(m);
  }
  function setSelection(m) {
    if (!m) { ST.selMask = null; render(); refreshPanels(); return; }
    const B = RT.base[D.cur], c = newCanvas(B.w, B.h), cx = c.getContext('2d'), im = cx.createImageData(B.w, B.h);
    for (let p = 0; p < m.length; p++) if (m[p]) im.data[p * 4 + 3] = 255;
    cx.putImageData(im, 0, 0);
    const tint = newCanvas(B.w, B.h), tc = tint.getContext('2d'); tc.drawImage(c, 0, 0); tc.globalCompositeOperation = 'source-in'; tc.fillStyle = 'rgba(0,229,255,0.38)'; tc.fillRect(0, 0, B.w, B.h);
    ST.selMask = { fn: D.cur, m, canvas: c, tint };
    render(); refreshPanels();
  }
  function blurStep(src, r, grow) {
    const B = RT.base[D.cur], c = newCanvas(B.w, B.h), cx = c.getContext('2d'); cx.filter = `blur(${r}px)`; cx.drawImage(src, 0, 0); cx.filter = 'none';
    const a = cx.getImageData(0, 0, B.w, B.h); for (let i = 3; i < a.data.length; i += 4) a.data[i] = grow ? (a.data[i] > 6 ? 255 : 0) : (a.data[i] > 249 ? 255 : 0);
    cx.putImageData(a, 0, 0); return c;
  }
  function maskFrom(c) { const a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, m = new Uint8Array(c.width * c.height); for (let p = 0; p < m.length; p++) m[p] = a[p * 4 + 3] > 127 ? 1 : 0; return m; }
  function selGrow(px) { if (!ST.selMask) return; setSelection(maskFrom(blurStep(ST.selMask.canvas, px, true))); }
  /** take in small texts/logos inside the area; windows and other dark parts stay out */
  function selClose(px) {
    if (!ST.selMask) return; const B = RT.base[D.cur], d = B.data.data;
    const closed = maskFrom(blurStep(blurStep(ST.selMask.canvas, px, true), px, false)), cur = ST.selMask.m, m = new Uint8Array(cur.length);
    for (let p = 0; p < m.length; p++) m[p] = cur[p] || (closed[p] && d[p * 4] + d[p * 4 + 1] + d[p * 4 + 2] > 200) ? 1 : 0;
    setSelection(m);
  }
  function selInvert() { if (!ST.selMask) return; setSelection(ST.selMask.m.map((v) => (v ? 0 : 1))); }
  function selToMaskKey() { const k = 'm' + uid(); RT.mask.set(k, ST.selMask.canvas); slot().masks[k] = null; RT.dirtyBmp.add(k); return k; }
  function fillSelection() { if (!ST.selMask) return; const k = selToMaskKey(); addLayer({ type: 'region', name: L('Zonă colorată', 'Colour fill'), mask: k, paint: { k: 'solid', c1: ST.color, c2: ST.color2, a: 90 } }); }
  function clipToSelection() { const l = selL(); if (!l || !ST.selMask) return; pushUndo(); l.clip = selToMaskKey(); changed(); }

  /* ======================= view & interaction ======================= */
  const PV = { c: null, scale: 1 };
  function render() {
    if (!D || !UI.view) return;
    const B = RT.base[D.cur]; if (!B) return;
    PV.scale = Math.min(1, PV_MAX / Math.max(B.w, B.h)); PV.c = PV.c || newCanvas(1, 1);
    compose(D.cur, PV.c, PV.scale);
    drawView();
  }
  function drawView() {
    if (!UI.view) return;
    const c = UI.view, ctx = c.getContext('2d'), v = ST.view, B = D && RT.base[D.cur]; if (!B || !PV.c) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#0b0f16'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.imageSmoothingEnabled = v.s < 2.5; ctx.imageSmoothingQuality = 'high';
    ctx.setTransform(v.s / PV.scale, 0, 0, v.s / PV.scale, v.ox, v.oy); ctx.drawImage(PV.c, 0, 0);
    ctx.setTransform(v.s, 0, 0, v.s, v.ox, v.oy);
    if (ST.selMask && ST.selMask.fn === D.cur) ctx.drawImage(ST.selMask.tint, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.strokeStyle = 'rgba(255,255,255,.15)'; ctx.strokeRect(v.ox, v.oy, B.w * v.s, B.h * v.s);
    const l = selL();
    if (l && isXform(l) && ST.tool === 'move') {
      const pts = corners(l).map(([x, y]) => [v.ox + x * v.s, v.oy + y * v.s]);
      ctx.strokeStyle = '#00e5ff'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 4]); ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
      handles(l).forEach((hd) => { const x = v.ox + hd.x * v.s, y = v.oy + hd.y * v.s; ctx.fillStyle = hd.k === 'rot' ? '#ffd54f' : '#ffffff'; ctx.strokeStyle = '#0097a7'; ctx.beginPath(); if (hd.k === 'rot') ctx.arc(x, y, 6, 0, 7); else ctx.rect(x - 5, y - 5, 10, 10); ctx.fill(); ctx.stroke(); });
    }
    if ((ST.tool === 'brush' || ST.tool === 'eraser') && ST.mouse) { ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(ST.mouse[0], ST.mouse[1], ST.brush / 2 * v.s, 0, 7); ctx.stroke(); }
  }
  function corners(l) { const r = (l.rot || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const x = a * l.w / 2, y = b * l.h / 2; return [l.x + x * c - y * s, l.y + x * s + y * c]; }); }
  function toLocal(l, x, y) { const r = -(l.rot || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), dx = x - l.x, dy = y - l.y; return [dx * c - dy * s, dx * s + dy * c]; }
  function toDoc(l, lx, ly) { const r = (l.rot || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); return [l.x + lx * c - ly * s, l.y + lx * s + ly * c]; }
  function handles(l) {
    const out = []; [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([a, b]) => { const [x, y] = toDoc(l, a * l.w / 2, b * l.h / 2); out.push({ k: 'sz', a, b, x, y }); });
    const [rx, ry] = toDoc(l, 0, -l.h / 2 - 28 / ST.view.s); out.push({ k: 'rot', x: rx, y: ry }); return out;
  }
  function fit() { const B = RT.base[D.cur], c = UI.view; if (!B || !c) return; const s = Math.min(c.width / B.w, c.height / B.h) * 0.96; ST.view = { s, ox: (c.width - B.w * s) / 2, oy: (c.height - B.h * s) / 2 }; drawView(); }
  function zoomAt(f, sx, sy) { const v = ST.view, ns = clamp(v.s * f, 0.02, 12); const x = (sx - v.ox) / v.s, y = (sy - v.oy) / v.s; v.s = ns; v.ox = sx - x * ns; v.oy = sy - y * ns; drawView(); }
  const evDoc = (e) => { const r = UI.view.getBoundingClientRect(), sx = (e.clientX - r.left) * (UI.view.width / r.width), sy = (e.clientY - r.top) * (UI.view.height / r.height); return { sx, sy, x: (sx - ST.view.ox) / ST.view.s, y: (sy - ST.view.oy) / ST.view.s }; };

  function hitLayer(x, y) {
    const arr = layers();
    for (let i = arr.length - 1; i >= 0; i--) {
      const l = arr[i]; if (!l.visible || l.locked || !isXform(l)) continue;
      const [lx, ly] = toLocal(l, x, y); if (Math.abs(lx) <= l.w / 2 && Math.abs(ly) <= l.h / 2) return l;
    }
    return null;
  }

  let drag = null;
  function onDown(e) {
    if (!D) return; try { UI.view.setPointerCapture(e.pointerId); } catch (x) { /* */ }
    const p = evDoc(e);
    if (e.button === 1 || ST.space || ST.tool === 'pan') { drag = { k: 'pan', sx: p.sx, sy: p.sy, ox: ST.view.ox, oy: ST.view.oy }; return; }
    const tool = ST.tool, l = selL();
    if (tool === 'move') {
      if (l && isXform(l) && !l.locked) {
        const tol = 9 / ST.view.s;
        const hd = handles(l).find((h) => Math.abs(h.x - p.x) < tol && Math.abs(h.y - p.y) < tol);
        if (hd) { pushUndo(); drag = { k: hd.k, hd, l, start: Object.assign({}, l) }; return; }
        const [lx, ly] = toLocal(l, p.x, p.y); if (Math.abs(lx) <= l.w / 2 && Math.abs(ly) <= l.h / 2) { pushUndo(); drag = { k: 'move', l, dx: p.x - l.x, dy: p.y - l.y }; return; }
      }
      const hit = hitLayer(p.x, p.y); ST.sel = hit ? hit.id : null; refreshPanels(); drawView();
      if (hit) { pushUndo(); drag = { k: 'move', l: hit, dx: p.x - hit.x, dy: p.y - hit.y }; }
      return;
    }
    if (tool === 'wand') { wand(p.x, p.y, e.shiftKey ? 'add' : e.altKey ? 'sub' : 'new'); return; }
    if (tool === 'pick') { const c = PV.c.getContext('2d').getImageData(Math.floor(p.x * PV.scale), Math.floor(p.y * PV.scale), 1, 1).data; ST.color = '#' + [c[0], c[1], c[2]].map((v) => v.toString(16).padStart(2, '0')).join(''); refreshPanels(); return; }
    if (tool === 'text') { addText(p.x, p.y); setTool('move'); return; }
    if (tool === 'shape') { drag = { k: 'newshape', x0: p.x, y0: p.y, l: null }; return; }
    if (tool === 'brush' || tool === 'eraser') startStroke(p);
  }
  function onMove(e) {
    if (!D) return; const p = evDoc(e); ST.mouse = [p.sx, p.sy];
    if (!drag) { if (ST.tool === 'brush' || ST.tool === 'eraser') drawView(); return; }
    if (drag.k === 'pan') { ST.view.ox = drag.ox + (p.sx - drag.sx); ST.view.oy = drag.oy + (p.sy - drag.sy); drawView(); return; }
    if (drag.k === 'move') { let nx = p.x - drag.dx, ny = p.y - drag.dy; if (e.shiftKey) { if (Math.abs(nx - drag.l.x) > Math.abs(ny - drag.l.y)) ny = drag.l.y; else nx = drag.l.x; } drag.l.x = nx; drag.l.y = ny; render(); return; }
    if (drag.k === 'rot') { let a = Math.atan2(p.y - drag.l.y, p.x - drag.l.x) * 180 / Math.PI + 90; if (e.shiftKey) a = Math.round(a / 15) * 15; drag.l.rot = ((a + 540) % 360) - 180; render(); return; }
    if (drag.k === 'sz') {
      const s = drag.start, hd = drag.hd, l = drag.l;
      const [lx, ly] = toLocal(s, p.x, p.y);
      const ox = -hd.a * s.w / 2, oy = -hd.b * s.h / 2;           // the opposite point stays put
      let nw = hd.a ? Math.abs(lx - ox) : s.w, nh = hd.b ? Math.abs(ly - oy) : s.h;
      const keep = (l.type === 'image' || l.type === 'text') ? !e.shiftKey : e.shiftKey;
      if (keep && hd.a && hd.b) { const k = Math.max(nw / s.w, nh / s.h); nw = s.w * k; nh = s.h * k; }
      nw = Math.max(4, nw); nh = Math.max(4, nh);
      const cx = hd.a ? ox + hd.a * nw / 2 : 0, cy = hd.b ? oy + hd.b * nh / 2 : 0;
      const [dx, dy] = toDoc(s, cx, cy); l.x = dx; l.y = dy; l.w = nw; l.h = nh; render(); return;
    }
    if (drag.k === 'newshape') {
      const w = Math.abs(p.x - drag.x0), h = Math.abs(p.y - drag.y0);
      if (!drag.l && (w > 6 / ST.view.s || h > 6 / ST.view.s)) drag.l = addShape(ST.shapeKind, p.x, p.y, w, h);
      if (drag.l) { drag.l.x = (p.x + drag.x0) / 2; drag.l.y = (p.y + drag.y0) / 2; drag.l.w = Math.max(4, w); drag.l.h = Math.max(4, e.shiftKey ? w : h); render(); }
      return;
    }
    if (drag.k === 'stroke') moveStroke(p);
  }
  function onUp() {
    if (!drag) return; const k = drag.k;
    if (k === 'stroke') endStroke();
    const d = drag; drag = null;
    if (k === 'newshape' && d.l) setTool('move');
    if (k !== 'pan') changed();
  }

  /* ---------- brush ---------- */
  function startStroke(p) {
    let l = selL();
    if (ST.tool === 'eraser') { if (!l || !(l.type === 'paint' || (l.type === 'region' && l.mask))) { X.toast(L('Radiera merge pe un strat de desen sau de zonă colorată – selectează-l întâi.', 'The eraser works on a drawing or colour-fill layer – select one first.')); return; } }
    else if (!l || l.type !== 'paint') l = addPaintLayer();
    if (l.type === 'region') { const src = RT.mask.get(l.mask); const own = newCanvas(src.width, src.height); own.getContext('2d').drawImage(src, 0, 0); const k = 'm' + uid(); RT.mask.set(k, own); l.mask = k; slot().masks[k] = null; RT.dirtyBmp.add(k); }
    const target = l.type === 'paint' ? RT.bmp.get(l.id) : RT.mask.get(l.mask);
    const backup = newCanvas(target.width, target.height); backup.getContext('2d').drawImage(target, 0, 0);
    const stroke = newCanvas(target.width, target.height);
    drag = { k: 'stroke', l, target, backup, stroke, last: [p.x, p.y], box: [p.x, p.y, p.x, p.y], erase: ST.tool === 'eraser', id: l.type === 'paint' ? l.id : l.mask };
    dab(p.x, p.y, p.x, p.y); applyStroke();
  }
  function hexA(hx, a) { const v = parseInt(hx.slice(1), 16); return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`; }
  function dab(x0, y0, x1, y1) {
    const c = drag.stroke.getContext('2d'), r = ST.brush / 2, dist = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(dist / Math.max(1, r / 3)));
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
      const g = c.createRadialGradient(x, y, r * ST.hard * 0.98, x, y, r); g.addColorStop(0, drag.erase ? '#000' : ST.color); g.addColorStop(1, drag.erase ? 'rgba(0,0,0,0)' : hexA(ST.color, 0));
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    }
    const b = drag.box; b[0] = Math.min(b[0], x1 - r, x0 - r); b[1] = Math.min(b[1], y1 - r, y0 - r); b[2] = Math.max(b[2], x1 + r, x0 + r); b[3] = Math.max(b[3], y1 + r, y0 + r);
  }
  function applyStroke() {
    const t = drag.target, tc = t.getContext('2d');
    let src = drag.stroke;
    if (ST.selMask && ST.selMask.fn === D.cur) { const m = tmp('s', t.width, t.height), mc = m.getContext('2d'); mc.drawImage(drag.stroke, 0, 0); mc.globalCompositeOperation = 'destination-in'; mc.drawImage(ST.selMask.canvas, 0, 0); src = m; }
    tc.globalCompositeOperation = 'source-over'; tc.clearRect(0, 0, t.width, t.height); tc.drawImage(drag.backup, 0, 0);
    tc.globalCompositeOperation = drag.erase ? 'destination-out' : 'source-over'; tc.drawImage(src, 0, 0); tc.globalCompositeOperation = 'source-over';
    render();
  }
  function moveStroke(p) { dab(drag.last[0], drag.last[1], p.x, p.y); drag.last = [p.x, p.y]; applyStroke(); }
  function endStroke() {
    const b = drag.box.map(Math.round), t = drag.target, x = clamp(b[0], 0, t.width), y = clamp(b[1], 0, t.height), w = clamp(b[2], 0, t.width) - x, h = clamp(b[3], 0, t.height) - y;
    if (w > 0 && h > 0) pushUndo({ kind: 'bmp', id: drag.id, x, y, w, h, data: drag.backup.getContext('2d').getImageData(x, y, w, h) });
    RT.dirtyBmp.add(drag.id);
  }

  /* ======================= live apply on the aircraft ======================= */
  function scheduleApply() { clearTimeout(ST.applyT); ST.applyT = setTimeout(applyLive, 450); }
  async function applyLive() {
    if (!D) return;
    const imgs = {};
    for (const fn of Object.keys(D.slots)) {
      const s = D.slots[fn]; if (!RT.base[fn] || (!s.layers.length && s.base !== 'primer')) continue;
      const c = newCanvas(1, 1); compose(fn, c, 1);
      const b = await canvasBlob(c, 'image/jpeg', 0.9);
      if (ST.lastUrls[fn]) { const u = ST.lastUrls[fn]; setTimeout(() => URL.revokeObjectURL(u), 8000); }
      imgs[fn] = ST.lastUrls[fn] = URL.createObjectURL(b);
    }
    if (Object.keys(imgs).length && D) X.apply(imgs);
  }

  /* ======================= projects ======================= */
  async function serialize() {
    for (const s of Object.values(D.slots)) {
      for (const l of s.layers) if (l.type === 'paint' && RT.bmp.get(l.id) && (RT.dirtyBmp.has(l.id) || !l.bmp)) { l.bmp = RT.bmp.get(l.id).toDataURL('image/png'); RT.dirtyBmp.delete(l.id); }
      const used = new Set(s.layers.flatMap((l) => [l.mask, l.clip]).filter(Boolean));
      Object.keys(s.masks).forEach((k) => { if (!used.has(k)) { delete s.masks[k]; return; } if (!s.masks[k] || RT.dirtyBmp.has(k)) { const c = RT.mask.get(k); if (c) s.masks[k] = c.toDataURL('image/png'); RT.dirtyBmp.delete(k); } });
      used.forEach((k) => { if (!(k in s.masks)) { const c = RT.mask.get(k); if (c) s.masks[k] = c.toDataURL('image/png'); } });
    }
    return JSON.stringify(D);
  }
  async function saveProject(silent) {
    if (!D) return;
    const json = await serialize();
    let thumb = null; try { const c = newCanvas(256, 256 * (PV.c.height / PV.c.width)); c.getContext('2d').drawImage(PV.c, 0, 0, c.width, c.height); thumb = c.toDataURL('image/jpeg', 0.7); } catch (e) { /* */ }
    await X.idbSet('gst:p:' + D.id, json);
    const list = (await X.idbGet('gst:list')) || [];
    const i = list.findIndex((p) => p.id === D.id); const meta = { id: D.id, name: D.name, aircraft: D.aircraft, acName: D.acName, t: D.t, thumb };
    if (i >= 0) list[i] = meta; else list.unshift(meta);
    await X.idbSet('gst:list', list.slice(0, 80));
    ST.dirty = false;
    if (!silent) X.toast(L('💾 Proiect salvat.', '💾 Project saved.'));
  }
  async function loadDoc(d) {
    D = d; ST.sel = null; ST.undo = []; ST.redo = []; ST.selMask = null; ST.lastUrls = {};
    const slots = X.slots();
    slots.forEach((t) => { if (!D.slots[t.filename]) D.slots[t.filename] = { fn: t.filename, w: 0, h: 0, base: 'template', layers: [], masks: {} }; D.slots[t.filename].fn = t.filename; D.slots[t.filename].masks = D.slots[t.filename].masks || {}; });
    Object.keys(D.slots).forEach((k) => { if (!slots.some((t) => t.filename === k)) delete D.slots[k]; });
    if (!D.slots[D.cur]) D.cur = slots[0].filename;
    UI.busy.textContent = L('Se încarcă texturile avionului…', 'Loading the aircraft textures…'); UI.busy.style.display = '';
    for (const t of slots) {
      if (RT.base[t.filename] && RT.base[t.filename].ac === X.acKey()) continue;
      const b = await X.template(t);
      if (!b) throw new Error(L('Nu am putut citi textura ' + t.filename, 'Could not read the texture ' + t.filename));
      await prepareBase(t.filename, b); RT.base[t.filename].ac = X.acKey();
    }
    slots.forEach((t) => { D.slots[t.filename].w = RT.base[t.filename].w; D.slots[t.filename].h = RT.base[t.filename].h; });
    await ensureAssets();
    UI.busy.style.display = 'none';
    buildUI(); fit(); render(); scheduleApply();
  }

  /* ======================= publish ======================= */
  async function publish() {
    const name = UI.pubName.value.trim();
    const msg = UI.pubMsg; msg.style.color = '';
    if (name.length < 3) { msg.style.color = '#ff8a80'; msg.textContent = L('Dă-i un nume livrelei (minim 3 litere).', 'Give the livery a name (at least 3 letters).'); return; }
    UI.pubBtn.disabled = true;
    try {
      D.name = name;
      msg.textContent = L('Se generează texturile…', 'Rendering the textures…');
      const fd = new FormData(); const names = [];
      for (const fn of Object.keys(D.slots)) {
        const s = D.slots[fn]; if (!s.layers.length && s.base !== 'primer') continue;
        const c = newCanvas(1, 1); compose(fn, c, 1);
        fd.append('tex_' + names.length, await canvasBlob(c, 'image/jpeg', 0.9), fn + '.jpg'); names.push(fn);
      }
      if (!names.length) throw new Error(L('Livreaua e goală – adaugă întâi straturi.', 'The livery is empty – add some layers first.'));
      await applyLive();
      msg.textContent = L('Fac o poză avionului…', 'Taking a picture of the aircraft…');
      const thumb = await shot();
      const proj = await serialize();
      if (proj.length > 9.5 * 1024 * 1024) throw new Error(L('Proiectul e prea mare (imagini prea multe sau prea mari).', 'The project is too large (too many or too large images).'));
      fd.append('thumb', thumb, 'thumb.jpg');
      fd.append('project', new Blob([proj], { type: 'application/json' }), 'project.json');
      fd.append('meta', JSON.stringify({ aircraft: X.acKey(), acName: X.acName(), name, key: X.key(), author: X.callsign(), textures: names }));
      msg.textContent = L('Se încarcă…', 'Uploading…');
      const r = await fetch(X.uploadUrl, { method: 'POST', body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
      await saveProject(true);
      msg.style.color = '#69f0ae';
      msg.textContent = j.status === 'pending'
        ? L('✓ Trimisă! Are imagini încărcate, așa că apare la toți după ce o aprobă un admin. O vezi în „Livrelele mele publicate”.', '✓ Sent! It contains uploaded images, so it appears for everyone after an admin approves it. You can see it under “My published liveries”.')
        : L('✓ Publicată! Apare acum la toți piloții care zboară cu acest avion, și în galeria de pe site.', '✓ Published! It now appears for every pilot flying this aircraft, and in the website gallery.');
      if (X.refreshCommunity) X.refreshCommunity();
    } catch (e) { msg.style.color = '#ff8a80'; msg.textContent = '⚠ ' + e.message; }
    UI.pubBtn.disabled = false;
  }
  async function shot() {
    const was = ST.collapsed; setCollapsed(true);
    await new Promise((r) => setTimeout(r, 900));
    let b = null; try { b = await X.screenshot(); } catch (e) { /* */ }
    setCollapsed(was);
    if (b) return b;
    const c = newCanvas(512, 512 * (PV.c.height / PV.c.width)); c.getContext('2d').drawImage(PV.c, 0, 0, c.width, c.height); return canvasBlob(c, 'image/jpeg', 0.82);
  }

  /* ======================= UI ======================= */
  const css = `
  #gst{position:fixed;top:0;bottom:0;left:0;width:min(1240px,76vw);z-index:100000;background:#0d1219;color:#e8eef7;font:13px/1.35 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;display:flex;flex-direction:column;box-shadow:8px 0 40px rgba(0,0,0,.6);border-right:1px solid #243247}
  #gst.right{left:auto;right:0;border-right:0;border-left:1px solid #243247}
  #gst.col{display:none}
  #gst *{box-sizing:border-box}
  #gst .top{display:flex;align-items:center;gap:6px;padding:7px 9px;border-bottom:1px solid #223047;background:#101826;flex-wrap:wrap}
  #gst .top .ttl{font-weight:800;margin-right:6px;white-space:nowrap}
  #gst button{background:#18243a;color:#e8eef7;border:1px solid #2a3c5a;border-radius:7px;padding:5px 9px;cursor:pointer;font:inherit;white-space:nowrap}
  #gst button:hover{border-color:#4d6fa3;background:#1d2c47}
  #gst button.on{background:#3b1a52;border-color:#e040fb}
  #gst button.pri{background:linear-gradient(135deg,#8e24aa,#c51162);border-color:#d05ce3;font-weight:700}
  #gst button.ok{background:#11402a;border-color:#2bd96b}
  #gst button:disabled{opacity:.5;cursor:default}
  #gst input,#gst select,#gst textarea{background:#0a111c;color:#e8eef7;border:1px solid #2a3c5a;border-radius:6px;padding:4px 6px;font:inherit}
  #gst input[type=color]{width:34px;height:26px;padding:1px;cursor:pointer}
  #gst input[type=range]{padding:0}
  #gst .body{flex:1;display:flex;min-height:0}
  #gst .tools{width:46px;border-right:1px solid #223047;display:flex;flex-direction:column;gap:4px;padding:6px 4px;background:#0f1622}
  #gst .tools button{width:38px;height:36px;padding:0;font-size:17px}
  #gst .stage{flex:1;position:relative;min-width:0}
  #gst .stage canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}
  #gst .side{width:300px;border-left:1px solid #223047;overflow:auto;padding:8px;background:#0f1622}
  #gst h4{margin:10px 0 5px;font-size:11.5px;text-transform:uppercase;letter-spacing:.6px;color:#8a9ab3}
  #gst .row{display:flex;align-items:center;gap:6px;margin:4px 0;flex-wrap:wrap}
  #gst .row label{flex:1;min-width:70px;color:#b9c6da}
  #gst .lyr{display:flex;align-items:center;gap:5px;padding:5px 6px;border:1px solid #223047;border-radius:7px;margin-bottom:4px;cursor:pointer;background:#111a29}
  #gst .lyr.sel{border-color:#e040fb;background:#24123a}
  #gst .lyr .nm{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #gst .lyr button{padding:1px 5px;font-size:12px}
  #gst .busy{position:absolute;inset:0;display:grid;place-items:center;background:rgba(10,14,20,.82);font-size:15px;color:#b9c6da;z-index:3}
  #gst .hint{color:#8a9ab3;font-size:12px;margin:4px 0}
  #gst .proj{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
  #gst .proj > div{border:1px solid #223047;border-radius:8px;padding:6px;cursor:pointer;background:#111a29}
  #gst .proj img{width:100%;height:90px;object-fit:cover;border-radius:5px;background:#000;display:block;margin-bottom:4px}
  #gst-mini{position:fixed;left:12px;bottom:12px;z-index:100000;display:none;gap:6px}
  #gst-mini button{background:linear-gradient(135deg,#8e24aa,#c51162);color:#fff;border:0;border-radius:999px;padding:9px 14px;font:700 13px system-ui;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.5)}`;

  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v == null || v === false) return;
      if (k.startsWith('on')) e[k] = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k.startsWith('data-')) e.setAttribute(k, v);
      else if (k in e) { try { e[k] = v; } catch (x) { e.setAttribute(k, v); } }
      else e.setAttribute(k, v);
    });
    kids.flat(9).forEach((k) => { if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k))); });
    return e;
  }
  function setTool(t) { ST.tool = t; (UI.toolBtns || []).forEach((b) => b.classList.toggle('on', b.dataset.t === t)); if (UI.view) UI.view.style.cursor = t === 'pan' ? 'grab' : t === 'move' ? 'default' : 'crosshair'; refreshPanels(); drawView(); }
  function setCollapsed(v) { ST.collapsed = v; if (!UI.root) return; UI.root.classList.toggle('col', v); UI.mini.style.display = v ? 'flex' : 'none'; if (!v) resize(); }

  function buildShell() {
    if (!document.getElementById('gst-css')) { const s = h('style', { id: 'gst-css' }); s.textContent = css; document.head.append(s); }
    if (!document.getElementById('gst-fonts')) document.head.append(h('link', { id: 'gst-fonts', rel: 'stylesheet', href: FONT_CSS }));
    UI.root = h('div', { id: 'gst' });
    UI.mini = h('div', { id: 'gst-mini' }, h('button', { onclick: () => setCollapsed(false) }, '🎨 ' + L('Înapoi în studio', 'Back to the studio')));
    document.body.append(UI.root, UI.mini);
    window.addEventListener('keydown', onKey, true); window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('resize', resize);
  }
  function close(keep) {
    if (ST.dirty && D && Object.values(D.slots).some((s) => s.layers.length)) saveProject(true);
    window.removeEventListener('keydown', onKey, true); window.removeEventListener('keyup', onKeyUp, true); window.removeEventListener('resize', resize);
    if (UI.root) UI.root.remove(); if (UI.mini) UI.mini.remove(); UI = {};
    clearTimeout(ST.applyT);
    if (!keep) X.restore();
    D = null; ST.collapsed = false;
  }

  async function startScreen() {
    UI.root.innerHTML = '';
    const all = (await X.idbGet('gst:list')) || [];
    const list = all.filter((p) => p.aircraft === X.acKey());
    const box = h('div', { style: 'padding:22px;overflow:auto;flex:1' },
      h('div', { style: 'display:flex;align-items:center;gap:10px;margin-bottom:6px' }, h('div', { style: 'font-size:20px;font-weight:800;flex:1' }, '🎨 Livery Studio – ' + X.acName()), h('button', { onclick: () => close() }, '✕')),
      h('p', { class: 'hint', style: 'font-size:13.5px;max-width:760px' }, L('Pictezi direct pe textura avionului și îl vezi schimbându-se în joc în timp real. Straturi cu culori, zone selectate cu bagheta, pensulă, forme, texte și imagini – oriunde pe avion. Ascunde panoul (👁) ca să rotești camera în jurul avionului.',
        'Paint right on the aircraft texture and watch it change in the sim in real time. Layers with colours, areas picked with the magic wand, brush, shapes, texts and images – anywhere on the aircraft. Hide the panel (👁) to orbit the camera around the aircraft.')),
      h('div', { class: 'row', style: 'margin:14px 0' },
        h('button', { class: 'pri', onclick: () => start(newDoc(X.slots())) }, '✨ ' + L('Livrea nouă (pornind de la original)', 'New livery (from the original)')),
        h('button', { onclick: () => { const d = newDoc(X.slots()); Object.values(d.slots).forEach((s) => { s.base = 'primer'; }); start(d); } }, '⬜ ' + L('Livrea nouă pe alb', 'New livery on white primer'))),
      list.length ? h('h4', {}, L('Proiectele tale pentru acest avion', 'Your projects for this aircraft')) : null,
      list.length ? h('div', { class: 'proj' }, list.map((p) => h('div', { onclick: async () => { const j = await X.idbGet('gst:p:' + p.id); if (j) start(JSON.parse(j)); } },
        p.thumb ? h('img', { src: p.thumb }) : h('div', { style: 'height:90px;background:#000;border-radius:5px' }), h('b', {}, p.name), h('div', { class: 'hint' }, new Date(p.t).toLocaleString()),
        h('a', { href: '#', style: 'color:#ff8a80;font-size:12px', onclick: async (e) => { e.preventDefault(); e.stopPropagation(); if (!confirm(L('Ștergi proiectul?', 'Delete this project?'))) return; await X.idbSet('gst:p:' + p.id, null); await X.idbSet('gst:list', all.filter((q) => q.id !== p.id)); startScreen(); } }, L('șterge', 'delete'))))) : null,
      X.slots().length > 1 ? h('p', { class: 'hint' }, L(`Avionul are ${X.slots().length} texturi; le poți picta pe toate (alegi textura sus, în studio).`, `This aircraft has ${X.slots().length} textures; you can paint all of them (pick the texture at the top of the studio).`)) : null);
    UI.root.append(box);
  }
  async function start(d) {
    UI.root.innerHTML = '';
    UI.busy = h('div', { class: 'busy' }, L('Se încarcă…', 'Loading…'));
    UI.root.append(h('div', { style: 'position:relative;flex:1' }, UI.busy));
    try { await loadDoc(d); } catch (e) { UI.busy.textContent = '⚠ ' + e.message; X.toast('⚠ ' + e.message, 9000); }
  }

  function buildUI() {
    UI.root.innerHTML = '';
    const slots = Object.keys(D.slots);
    UI.name = h('input', { value: D.name, maxLength: 40, style: 'width:170px', oninput: () => { D.name = UI.name.value; ST.dirty = true; } });
    const top = h('div', { class: 'top' },
      h('span', { class: 'ttl' }, '🎨 ' + X.acName()), UI.name,
      slots.length > 1 ? h('select', { onchange: (e) => { D.cur = e.target.value; ST.sel = null; ST.selMask = null; buildUI(); fit(); render(); } }, slots.map((s) => h('option', { value: s, selected: s === D.cur }, s))) : null,
      h('button', { title: 'Ctrl+Z', onclick: undo }, '↶'), h('button', { title: 'Ctrl+Y', onclick: redo }, '↷'),
      h('button', { title: L('Micșorează', 'Zoom out'), onclick: () => zoomAt(1 / 1.25, UI.view.width / 2, UI.view.height / 2) }, '−'),
      h('button', { title: L('Toată textura', 'Fit'), onclick: fit }, '⤢'),
      h('button', { title: L('Mărește', 'Zoom in'), onclick: () => zoomAt(1.25, UI.view.width / 2, UI.view.height / 2) }, '+'),
      h('span', { style: 'flex:1' }),
      h('button', { title: L('Ascunde panoul ca să vezi avionul', 'Hide the panel to see the aircraft'), onclick: () => setCollapsed(true) }, '👁 ' + L('Vezi avionul', 'View aircraft')),
      h('button', { title: L('Mută panoul în partea cealaltă', 'Move the panel to the other side'), onclick: () => { ST.dock = ST.dock === 'left' ? 'right' : 'left'; UI.root.classList.toggle('right', ST.dock === 'right'); } }, '⇄'),
      h('button', { onclick: () => saveProject() }, '💾 ' + L('Salvează', 'Save')),
      h('button', { title: L('Scoate orice livrea și pune la loc vopseaua originală GeoFS pe avion', 'Remove any livery and put the original GeoFS paint back on the aircraft'), onclick: () => { if (!confirm(L('Pui la loc vopseaua originală GeoFS pe avion? Proiectul rămâne salvat.', 'Put the original GeoFS paint back on the aircraft? Your project stays saved.'))) return; saveProject(true).then(() => { close(true); if (X.resetOriginal) X.resetOriginal(); }); } }, '↺ ' + L('Original GeoFS', 'GeoFS original')),
      h('button', { class: 'ok', onclick: useInGame }, '✔ ' + L('Folosește pe avion', 'Use on my aircraft')),
      h('button', { onclick: () => close() }, '✕'));
    const tools = [['move', '🖐', L('Mută / redimensionează / rotește (V)', 'Move / resize / rotate (V)')], ['wand', '🪄', L('Baghetă: selectează o zonă după culoare (W). Shift = adaugă, Alt = scade', 'Magic wand: select an area by colour (W). Shift = add, Alt = subtract')],
      ['brush', '🖌️', L('Pensulă (B)', 'Brush (B)')], ['eraser', '🧽', L('Radieră (E)', 'Eraser (E)')], ['text', '🔤', L('Text: click unde vrei textul (T)', 'Text: click where you want it (T)')],
      ['shape', '⬛', L('Formă: trage ca s-o desenezi (U)', 'Shape: drag to draw it (U)')], ['pick', '💧', L('Pipetă: ia o culoare (I)', 'Eyedropper: pick a colour (I)')], ['pan', '✋', L('Deplasează imaginea (H sau Space)', 'Pan (H or Space)')]];
    UI.toolBtns = tools.map(([t, ic, tip]) => h('button', { 'data-t': t, title: tip, onclick: () => setTool(t) }, ic));
    UI.file = h('input', { type: 'file', accept: 'image/*', style: 'display:none', onchange: (e) => { addImage(e.target.files[0], UI.file.dataset.full === '1'); e.target.value = ''; } });
    const toolCol = h('div', { class: 'tools' }, UI.toolBtns, h('div', { style: 'flex:1' }),
      h('button', { title: L('Adaugă imagine (logo, poză)', 'Add an image (logo, photo)'), onclick: () => { UI.file.dataset.full = '0'; UI.file.click(); } }, '🖼️'), UI.file);
    UI.view = h('canvas', {});
    UI.busy = h('div', { class: 'busy', style: 'display:none' }, '');
    const stage = h('div', { class: 'stage' }, UI.view, UI.busy);
    UI.side = h('div', { class: 'side' });
    UI.root.append(top, h('div', { class: 'body' }, toolCol, stage, UI.side));
    UI.root.classList.toggle('right', ST.dock === 'right');
    UI.view.addEventListener('pointerdown', onDown); UI.view.addEventListener('pointermove', onMove); UI.view.addEventListener('pointerup', onUp); UI.view.addEventListener('pointercancel', onUp);
    UI.view.addEventListener('pointerleave', () => { ST.mouse = null; drawView(); });
    UI.view.addEventListener('wheel', (e) => { e.preventDefault(); const p = evDoc(e); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, p.sx, p.sy); }, { passive: false });
    UI.view.addEventListener('dragover', (e) => e.preventDefault());
    UI.view.addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f && /image/.test(f.type)) addImage(f); });
    resize(); setTool(ST.tool);
  }
  function resize() {
    if (!UI.view || ST.collapsed) return;
    const r = UI.view.parentElement.getBoundingClientRect(); const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(r.width * dpr), hh = Math.round(r.height * dpr);
    if (UI.view.width !== w || UI.view.height !== hh) { const was = UI.view.width; UI.view.width = w; UI.view.height = hh; if (!was || was < 10) fit(); else drawView(); }
  }

  /* ---------- side panel ---------- */
  function colorRow(label, get, set) { return h('div', { class: 'row' }, h('label', {}, label), h('input', { type: 'color', value: get(), oninput: (e) => set(e.target.value) })); }
  function paintEditor(l) {
    const p = l.paint; const live = () => { render(); scheduleApply(); };
    const kinds = [['solid', L('Culoare', 'Solid')], ['lin', L('Gradient', 'Gradient')], ['gold', L('Auriu metalic', 'Gold metallic')], ['silver', L('Argintiu metalic', 'Silver metallic')], ['chrome', L('Crom', 'Chrome')]];
    const wrap = h('div', {});
    const draw = () => {
      wrap.innerHTML = '';
      wrap.append(h('div', { class: 'row' }, h('label', {}, L('Umplere', 'Fill')), h('select', { onchange: (e) => { pushUndo(); p.k = e.target.value; draw(); live(); } }, kinds.map(([k, n]) => h('option', { value: k, selected: p.k === k }, n)))));
      if (p.k === 'solid' || p.k === 'lin') wrap.append(h('div', { class: 'row' }, h('label', {}, L('Culori', 'Colours')), h('input', { type: 'color', value: p.c1, onfocus: () => pushUndo(), oninput: (e) => { p.c1 = e.target.value; live(); } }),
        p.k === 'lin' ? h('input', { type: 'color', value: p.c2 || '#ffffff', onfocus: () => pushUndo(), oninput: (e) => { p.c2 = e.target.value; live(); } }) : null));
      if (p.k === 'lin') wrap.append(h('div', { class: 'row' }, h('label', {}, L('Unghi', 'Angle')), h('input', { type: 'range', min: 0, max: 360, value: p.a || 0, onpointerdown: () => pushUndo(), oninput: (e) => { p.a = +e.target.value; live(); } })));
    };
    draw(); return wrap;
  }
  function num(label, l, k, min, max) {
    return h('div', { class: 'row' }, h('label', {}, label), h('input', { type: 'number', value: Math.round((l[k] || 0) * 100) / 100, min, max, style: 'width:80px', onfocus: () => pushUndo(), onchange: (e) => { l[k] = +e.target.value; changed(); } }));
  }
  function refreshPanels() {
    if (!UI.side || !D) return;
    const side = UI.side; side.innerHTML = '';
    const s = { append: (...k) => side.append(...k.flat(9).filter((x) => x != null && x !== false)) };
    const l = selL();
    if (ST.tool === 'brush' || ST.tool === 'eraser') {
      s.append(h('h4', {}, ST.tool === 'brush' ? L('Pensulă', 'Brush') : L('Radieră', 'Eraser')),
        ST.tool === 'brush' ? colorRow(L('Culoare', 'Colour'), () => ST.color, (v) => { ST.color = v; }) : null,
        h('div', { class: 'row' }, h('label', {}, L('Mărime', 'Size') + ' ([ ])'), h('input', { type: 'range', min: 2, max: 600, value: ST.brush, oninput: (e) => { ST.brush = +e.target.value; } })),
        h('div', { class: 'row' }, h('label', {}, L('Duritate', 'Hardness')), h('input', { type: 'range', min: 0, max: 100, value: ST.hard * 100, oninput: (e) => { ST.hard = +e.target.value / 100; } })),
        h('p', { class: 'hint' }, ST.selMask ? L('Pictezi doar în zona selectată.', 'You only paint inside the selected area.') : L('Sfat: selectează întâi o zonă cu bagheta ca să nu ieși din contur.', 'Tip: select an area with the magic wand first to stay inside the lines.')));
    }
    if (ST.tool === 'wand') {
      s.append(h('h4', {}, L('Baghetă magică', 'Magic wand')),
        h('div', { class: 'row' }, h('label', {}, L('Toleranță', 'Tolerance')), h('input', { type: 'range', min: 1, max: 100, value: ST.tol, oninput: (e) => { ST.tol = +e.target.value; } })),
        h('div', { class: 'row' }, h('label', {}, h('input', { type: 'checkbox', checked: ST.contig, onchange: (e) => { ST.contig = e.target.checked; } }), ' ' + L('Doar zona legată de click', 'Only the connected area'))),
        h('p', { class: 'hint' }, L('Click pe o parte a avionului (ex. coada) ca s-o selectezi după culoarea originală. Shift+click adaugă, Alt+click scade.', 'Click a part of the aircraft (e.g. the tail) to select it by its original colour. Shift+click adds, Alt+click subtracts.')));
    }
    if (ST.tool === 'shape') {
      s.append(h('h4', {}, L('Formă', 'Shape')), h('div', { class: 'row' }, SHAPES.map((k) => h('button', { class: ST.shapeKind === k ? 'on' : '', onclick: () => { ST.shapeKind = k; refreshPanels(); } }, SHAPE_IC[k]))),
        colorRow(L('Culoare', 'Colour'), () => ST.color, (v) => { ST.color = v; }), h('p', { class: 'hint' }, L('Trage pe textură ca s-o desenezi. Dungile (cheatline) se fac cu ▬ sau ▱.', 'Drag on the texture to draw it. Use ▬ or ▱ for cheatlines.')));
    }
    if (ST.tool === 'pick') s.append(h('h4', {}, L('Pipetă', 'Eyedropper')), colorRow(L('Culoarea curentă', 'Current colour'), () => ST.color, (v) => { ST.color = v; }));
    if (ST.selMask && ST.selMask.fn === D.cur) {
      s.append(h('h4', {}, L('Zona selectată', 'Selected area')), colorRow(L('Culoare', 'Colour'), () => ST.color, (v) => { ST.color = v; }),
        h('div', { class: 'row' }, h('button', { class: 'pri', onclick: fillSelection }, '🪣 ' + L('Colorează zona', 'Fill the area')),
          l && l.type !== 'region' ? h('button', { title: L('Stratul selectat se vede doar în zonă', 'The selected layer shows only inside the area'), onclick: clipToSelection }, '✂ ' + L('Decupează stratul', 'Clip layer')) : null),
        h('div', { class: 'row' }, h('button', { title: L('Include și textele/logo-urile mici din interiorul zonei (hublourile rămân)', 'Also take in small texts/logos inside the area (windows stay out)'), onclick: () => selClose(14) }, L('Umple golurile', 'Fill gaps')),
          h('button', { onclick: () => selGrow(3) }, '+3px'), h('button', { onclick: selInvert }, L('Inversează', 'Invert')), h('button', { onclick: () => setSelection(null) }, L('Deselectează', 'Deselect'))));
    }
    if (l) {
      s.append(h('h4', {}, L('Strat: ', 'Layer: ') + l.name));
      s.append(h('div', { class: 'row' }, h('label', {}, L('Nume', 'Name')), h('input', { value: l.name, maxLength: 30, style: 'width:150px', onchange: (e) => { l.name = e.target.value; refreshPanels(); } })));
      if (l.type === 'text') {
        s.append(h('textarea', { rows: 2, style: 'width:100%', value: l.text, onfocus: () => pushUndo(), oninput: (e) => { const m0 = textMetrics(l); l.text = e.target.value.replace(/\n/g, ' ').slice(0, 60) || ' '; const m1 = textMetrics(l); l.w = l.w * m1.w / m0.w; render(); scheduleApply(); } }),
          h('div', { class: 'row' }, h('label', {}, 'Font'), h('select', { onchange: (e) => { pushUndo(); const m0 = textMetrics(l); l.font = e.target.value; const m1 = textMetrics(l); l.w = l.w * (m1.w / m1.h) / (m0.w / m0.h); changed(); } }, FONTS.map((f) => h('option', { value: f, selected: l.font === f }, f)))),
          h('div', { class: 'row' }, h('label', {}, h('input', { type: 'checkbox', checked: l.italic, onchange: (e) => { pushUndo(); l.italic = e.target.checked; changed(); } }), ' ' + L('Înclinat', 'Italic')),
            h('label', {}, h('input', { type: 'checkbox', checked: !!l.shadow, onchange: (e) => { pushUndo(); l.shadow = e.target.checked; changed(); } }), ' ' + L('Umbră', 'Shadow'))),
          h('div', { class: 'row' }, h('label', {}, L('Spațiere', 'Spacing')), h('input', { type: 'range', min: -20, max: 120, value: l.spacing || 0, onpointerdown: () => pushUndo(), oninput: (e) => { const m0 = textMetrics(l); l.spacing = +e.target.value; const m1 = textMetrics(l); l.w = l.w * m1.w / m0.w; render(); scheduleApply(); } })));
      }
      if (l.type === 'text' || l.type === 'shape' || l.type === 'region') s.append(paintEditor(l));
      if (l.type === 'text' || l.type === 'shape') s.append(h('div', { class: 'row' }, h('label', {}, L('Contur', 'Outline')), h('input', { type: 'color', value: l.stroke.c, onfocus: () => pushUndo(), oninput: (e) => { l.stroke.c = e.target.value; render(); scheduleApply(); } }),
        h('input', { type: 'range', min: 0, max: 60, value: l.stroke.w, style: 'width:90px', onpointerdown: () => pushUndo(), oninput: (e) => { l.stroke.w = +e.target.value; render(); scheduleApply(); } })));
      if (l.type === 'shape') s.append(h('div', { class: 'row' }, SHAPES.map((k) => h('button', { class: l.shape === k ? 'on' : '', onclick: () => { pushUndo(); l.shape = k; changed(); } }, SHAPE_IC[k]))));
      if (isXform(l)) {
        s.append(h('div', { class: 'row' }, num('X', l, 'x'), num('Y', l, 'y')), h('div', { class: 'row' }, num(L('Lățime', 'Width'), l, 'w', 1), num(L('Înălțime', 'Height'), l, 'h', 1)), num(L('Rotație °', 'Rotation °'), l, 'rot', -180, 180),
          h('div', { class: 'row' }, h('button', { onclick: () => { pushUndo(); l.fx = !l.fx; changed(); } }, '⇋ ' + L('Oglindă', 'Flip')), h('button', { onclick: () => { pushUndo(); l.fy = !l.fy; changed(); } }, '⇵ ' + L('Răstoarnă', 'Flip ↕')),
            h('button', { onclick: () => { pushUndo(); l.rot = ((l.rot || 0) + 90 + 180) % 360 - 180; changed(); } }, '⟳ 90°')));
      }
      s.append(h('div', { class: 'row' }, h('label', {}, L('Opacitate', 'Opacity')), h('input', { type: 'range', min: 0, max: 100, value: Math.round((l.opacity == null ? 1 : l.opacity) * 100), onpointerdown: () => pushUndo(), oninput: (e) => { l.opacity = +e.target.value / 100; render(); scheduleApply(); } })),
        h('div', { class: 'row' }, h('label', {}, L('Amestec', 'Blend')), h('select', { onchange: (e) => { pushUndo(); l.blend = e.target.value; changed(); } }, BLENDS.map(([k, n]) => h('option', { value: k, selected: l.blend === k }, n)))),
        h('div', { class: 'row' }, h('label', { title: L('Păstrează liniile panourilor, niturile și contururile ușilor peste acest strat', 'Keep panel lines, rivets and door outlines over this layer') }, h('input', { type: 'checkbox', checked: !!l.shade, onchange: (e) => { pushUndo(); l.shade = e.target.checked; changed(); } }), ' ' + L('Păstrează liniile panourilor', 'Keep panel lines'))),
        l.clip ? h('div', { class: 'row' }, h('span', { class: 'hint' }, '✂ ' + L('Decupat la o zonă', 'Clipped to an area')), h('button', { onclick: () => { pushUndo(); l.clip = null; changed(); } }, L('Scoate decuparea', 'Remove clip'))) : null,
        h('div', { class: 'row' }, h('button', { title: 'Ctrl+D', onclick: () => duplicate() }, '⧉ ' + L('Duplică', 'Duplicate')),
          h('button', { title: L('Copie în oglindă stânga↔dreapta pe textură (pentru cealaltă parte a avionului)', 'Mirrored copy left↔right on the texture (for the other side of the aircraft)'), onclick: () => duplicate('h') }, '⇋ ' + L('Copie oglindă ↔', 'Mirror copy ↔')),
          h('button', { title: L('Copie în oglindă sus↕jos pe textură', 'Mirrored copy top↕bottom on the texture'), onclick: () => duplicate('v') }, '⇵ ' + L('Copie oglindă ↕', 'Mirror copy ↕'))),
        h('p', { class: 'hint' }, L('Multe avioane au cele două părți ale fuzelajului în oglindă pe textură: fă o „copie oglindă”, mut-o pe cealaltă parte și verifică pe avion (👁).', 'Many aircraft have the two fuselage sides mirrored on the texture: make a “mirror copy”, move it to the other side and check on the aircraft (👁).')));
    }
    s.append(h('h4', {}, L('Adaugă', 'Add')), h('div', { class: 'row' },
      h('button', { onclick: () => addText() }, '🔤 Text'), h('button', { onclick: () => addShape('rect') }, '⬛ ' + L('Formă', 'Shape')),
      h('button', { onclick: () => { UI.file.dataset.full = '0'; UI.file.click(); } }, '🖼️ ' + L('Imagine', 'Image')),
      h('button', { onclick: () => addPaintLayer() }, '🖌️ ' + L('Strat desen', 'Drawing layer')),
      h('button', { title: L('Umple toată textura cu o culoare', 'Fill the whole texture with a colour'), onclick: () => addLayer({ type: 'region', name: L('Culoare peste tot', 'Full colour'), mask: null, paint: { k: 'solid', c1: ST.color, c2: ST.color2, a: 90 } }) }, '🪣 ' + L('Peste tot', 'Everywhere')),
      h('button', { title: L('Încarcă o textură întreagă (pictată în alt program)', 'Load a whole texture (painted in another program)'), onclick: () => { UI.file.dataset.full = '1'; UI.file.click(); } }, '📥 ' + L('Textură întreagă', 'Whole texture'))));
    s.append(h('h4', {}, L('Straturi', 'Layers') + ` (${layers().length})`));
    [...layers()].reverse().forEach((x) => {
      const ic = { text: '🔤', shape: '⬛', image: '🖼️', paint: '🖌️', region: '🪣' }[x.type];
      s.append(h('div', { class: 'lyr' + (x.id === ST.sel ? ' sel' : ''), onclick: () => { ST.sel = x.id; if (isXform(x)) setTool('move'); else { refreshPanels(); drawView(); } } },
        h('button', { title: L('Arată/ascunde', 'Show/hide'), onclick: (e) => { e.stopPropagation(); pushUndo(); x.visible = !x.visible; changed(); } }, x.visible ? '👁' : '◌'),
        h('span', { class: 'nm' }, ic + ' ' + x.name),
        h('button', { title: L('Blochează', 'Lock'), onclick: (e) => { e.stopPropagation(); x.locked = !x.locked; refreshPanels(); } }, x.locked ? '🔒' : '🔓')));
    });
    if (l) s.append(h('div', { class: 'row' }, h('button', { title: L('Mai sus', 'Up'), onclick: () => moveLayer(1) }, '▲'), h('button', { title: L('Mai jos', 'Down'), onclick: () => moveLayer(-1) }, '▼'), h('button', { onclick: removeSel, style: 'color:#ff8a80' }, '🗑 ' + L('Șterge', 'Delete'))));
    s.append(h('div', { class: 'row' }, h('label', {}, L('Fundal', 'Base')), h('select', { onchange: (e) => { pushUndo(); slot().base = e.target.value; changed(); } },
      h('option', { value: 'template', selected: slot().base !== 'primer' }, L('Vopseaua originală', 'Original paint')), h('option', { value: 'primer', selected: slot().base === 'primer' }, L('Alb (doar liniile panourilor)', 'White primer (panel lines only)')))));
    s.append(h('h4', {}, L('Exportă și publică', 'Export & publish')),
      h('div', { class: 'row' }, h('button', { onclick: exportJpg }, '⬇ JPG'), h('button', { onclick: exportTemplate }, '⬇ ' + L('Șablon original', 'Original template'))));
    UI.pubName = h('input', { value: D.name, maxLength: 40, style: 'width:100%', placeholder: L('Numele livrelei', 'Livery name') });
    UI.pubBtn = h('button', { class: 'pri', style: 'width:100%;margin-top:6px', onclick: publish }, '🚀 ' + L('Publică pentru toți', 'Publish for everyone'));
    UI.pubMsg = h('div', { class: 'hint' }, L('Apare la toți piloții care zboară cu acest avion. Livrelele cu imagini încărcate apar după aprobarea unui admin. Fără texte jignitoare sau logo-uri de firme reale.', 'It appears for every pilot flying this aircraft. Liveries with uploaded images appear after an admin approves them. No offensive texts or real company logos.'));
    s.append(UI.pubName, UI.pubBtn, UI.pubMsg,
      h('p', { class: 'hint', style: 'margin-top:10px' }, L('Scurtături: V W B E T U I H, Space = deplasare, rotița = zoom, Ctrl+Z/Y, Ctrl+D, Ctrl+S, Del, săgeți (Shift ×10).', 'Shortcuts: V W B E T U I H, Space = pan, wheel = zoom, Ctrl+Z/Y, Ctrl+D, Ctrl+S, Del, arrows (Shift ×10).')));
  }
  function download(blob, name) { const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }
  async function exportJpg() { const c = newCanvas(1, 1); compose(D.cur, c, 1); download(await canvasBlob(c, 'image/jpeg', 0.92), `livery-${X.acKey()}-${D.cur}.jpg`); }
  async function exportTemplate() { download(await canvasBlob(RT.base[D.cur].tpl, 'image/png'), `template-${X.acKey()}-${D.cur}.png`); }
  async function useInGame() {
    const imgs = {};
    for (const fn of Object.keys(D.slots)) { const s = D.slots[fn]; if (!s.layers.length && s.base !== 'primer') continue; const c = newCanvas(1, 1); compose(fn, c, 1); imgs[fn] = c.toDataURL('image/jpeg', 0.9); }
    if (!Object.keys(imgs).length) {
      if (!confirm(L('Proiectul nu are straturi. Pun la loc pe avion vopseaua originală GeoFS?', 'The project has no layers. Put the original GeoFS paint back on the aircraft?'))) return;
      await saveProject(true); close(true); if (X.resetOriginal) X.resetOriginal(); return;
    }
    await saveProject(true);
    await X.saveMine(imgs, D.name);
    X.toast(L('✔ Livreaua e pe avionul tău și rămâne salvată (o vezi doar tu).', '✔ The livery is on your aircraft and stays saved (only you see it).'), 7000);
    close(true);
  }

  /* ---------- keyboard ---------- */
  function onKey(e) {
    if (!UI.root || ST.collapsed) return;
    const inField = /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '');
    e.stopPropagation();                              // GeoFS must not fly the aircraft while you work in the studio
    if (inField || !D || !UI.view) return;
    const k = e.key, ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && (k === 'z' || k === 'Z')) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (ctrl && (k === 'y' || k === 'Y')) { e.preventDefault(); redo(); return; }
    if (ctrl && (k === 'd' || k === 'D')) { e.preventDefault(); duplicate(); return; }
    if (ctrl && (k === 's' || k === 'S')) { e.preventDefault(); saveProject(); return; }
    if (ctrl) return;
    if (k === ' ') { ST.space = true; e.preventDefault(); return; }
    if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); removeSel(); return; }
    if (k === 'Escape') { if (ST.selMask) setSelection(null); else { ST.sel = null; refreshPanels(); drawView(); } return; }
    const l = selL();
    if (l && isXform(l) && /^Arrow/.test(k)) {
      e.preventDefault(); const st = e.shiftKey ? 10 : 1; if (!ST.nudge) pushUndo(); ST.nudge = true;
      clearTimeout(ST.nudgeT); ST.nudgeT = setTimeout(() => { ST.nudge = false; scheduleApply(); refreshPanels(); }, 600);
      if (k === 'ArrowLeft') l.x -= st; if (k === 'ArrowRight') l.x += st; if (k === 'ArrowUp') l.y -= st; if (k === 'ArrowDown') l.y += st; render(); return;
    }
    if (k === '[') { ST.brush = Math.max(2, ST.brush / 1.25); refreshPanels(); drawView(); return; }
    if (k === ']') { ST.brush = Math.min(600, ST.brush * 1.25); refreshPanels(); drawView(); return; }
    if (k === '0') { fit(); return; }
    if (k === '+' || k === '=') { zoomAt(1.25, UI.view.width / 2, UI.view.height / 2); return; }
    if (k === '-') { zoomAt(1 / 1.25, UI.view.width / 2, UI.view.height / 2); return; }
    const map = { v: 'move', w: 'wand', b: 'brush', e: 'eraser', t: 'text', u: 'shape', i: 'pick', h: 'pan' };
    if (map[k.toLowerCase()]) setTool(map[k.toLowerCase()]);
  }
  function onKeyUp(e) { if (!UI.root || ST.collapsed) return; if (e.key === ' ') ST.space = false; e.stopPropagation(); }

  /* ======================= entry ======================= */
  async function open(ctx, opts) {
    X = ctx;
    if (UI.root) { setCollapsed(false); return; }
    if (!X.slots().length) { X.toast(L('Acest avion nu are texturi care se pot picta.', 'This aircraft has no paintable textures.')); return; }
    Object.keys(RT.base).forEach((k) => { if (RT.base[k].ac !== X.acKey()) delete RT.base[k]; });
    buildShell();
    if (opts && opts.project) {
      try {
        const d = typeof opts.project === 'string' ? JSON.parse(opts.project) : opts.project;
        if (String(d.aircraft) !== String(X.acKey())) throw new Error(L('Livreaua e pentru alt avion – alege întâi avionul ei.', 'This livery is for another aircraft – pick that aircraft first.'));
        d.id = uid(); d.name = (d.name || 'Remix') + (opts.remix ? ' (remix)' : ''); await start(d); return;
      } catch (e) { X.toast('⚠ ' + e.message, 7000); }
    }
    startScreen();
  }
  window.GCStudio = { version: 1, open, isOpen: () => !!UI.root };
})();
