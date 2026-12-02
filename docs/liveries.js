/* GeoFS Copilot – community liveries: gallery + live editor (website).
 * Uses globals from index.html: app, lang, esc, fmt, ago, rpc, rpcErr, voterKey, SG_ADMIN, KEY. */
(function () {
  const SB = 'https://hpsvmyidwqgptgiaweuo.supabase.co';
  const PUB = SB + '/storage/v1/object/public/liveries/';
  const UPLOAD = SB + '/functions/v1/livery-upload';
  const ED = 'liveries/editor/';
  const LL = (en, ro) => (lang === 'ro' ? ro : en);
  const FONTS = [
    { key: 'poppins', css: '800 {s}px Poppins', name: 'Poppins' },
    { key: 'montserrat', css: 'italic 800 {s}px Montserrat', name: 'Montserrat Italic' },
    { key: 'playfair', css: '700 {s}px "Playfair Display"', name: 'Playfair (classic)' },
    { key: 'orbitron', css: '700 {s}px Orbitron', name: 'Orbitron (tech)' },
  ];
  const STYLES = [['solid', ['Solid colour', 'Culoare simplă']], ['gold', ['Gold metallic', 'Auriu metalic']], ['silver', ['Silver metallic', 'Argintiu metalic']], ['grad', ['Two-colour gradient', 'Gradient în două culori']]];
  let META = null;
  const loadMeta = async () => META || (META = await (await fetch(ED + 'meta.json?v=1')).json());
  const acName = (id, nm) => (META && META[id] ? META[id].name : nm || 'Aircraft ' + id);

  /* ---------------- rendering ---------------- */
  const assetCache = {};
  function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => rej(new Error('image ' + src)); i.src = src; }); }
  async function assets(ac, small) {
    const k = ac + (small ? 's' : 'f'); if (assetCache[k]) return assetCache[k];
    const sfx = small ? '_s' : '';
    const [b, z, s] = await Promise.all([loadImg(`${ED}${ac}/base${sfx}.jpg`), loadImg(`${ED}${ac}/zones${sfx}.png`), loadImg(`${ED}${ac}/shade${sfx}.jpg`)]);
    const n = b.width, data = (img) => { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); return x.getImageData(0, 0, n, n).data; };
    const zd = data(z), sd = data(s), Z = new Uint8Array(n * n), S = new Uint8Array(n * n);
    for (let i = 0; i < n * n; i++) { Z[i] = zd[i * 4]; S[i] = sd[i * 4]; }
    const base = data(b);
    return (assetCache[k] = { n, base, Z, S });
  }
  const hex = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); const v = m ? parseInt(m[1], 16) : 0; return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
  function paintZones(ctx, A, cfg) {
    const img = ctx.createImageData(A.n, A.n), o = img.data, B = A.base;
    const col = {}; (META[cfg.ac].zones).forEach((z) => { col[z.id] = hex(cfg.zones[z.key] || z.color); });
    for (let i = 0, j = 0; i < A.Z.length; i++, j += 4) {
      const z = A.Z[i];
      if (!z || !col[z]) { o[j] = B[j]; o[j + 1] = B[j + 1]; o[j + 2] = B[j + 2]; o[j + 3] = 255; continue; }
      const s = A.S[i] / 128, c = col[z], d = (s - 1) * 55;
      o[j] = c[0] * s + d; o[j + 1] = c[1] * s + d; o[j + 2] = c[2] * s + d; o[j + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  function textFill(ctx, st, w, h) {
    if (st.style === 'gold' || st.style === 'silver') {
      const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      const stops = st.style === 'gold'
        ? [[0, '#78561a'], [0.22, '#f6de80'], [0.42, '#fff6c4'], [0.55, '#c49634'], [0.78, '#966c1e'], [0.92, '#e8c460'], [1, '#7e5a18']]
        : [[0, '#5b6168'], [0.22, '#e9edf2'], [0.42, '#ffffff'], [0.55, '#a9b0b8'], [0.78, '#7d848c'], [0.92, '#d9dee4'], [1, '#575c63']];
      stops.forEach(([p, c]) => g.addColorStop(p, c)); return g;
    }
    if (st.style === 'grad') { const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0); g.addColorStop(0, st.color); g.addColorStop(1, st.color2 || '#ffffff'); return g; }
    return st.color;
  }
  function drawTexts(ctx, cfg, scale) {
    META[cfg.ac].texts.forEach((grp) => {
      const st = cfg.texts[grp.key]; if (!st || !st.on || !String(st.text || '').trim()) return;
      const font = FONTS.find((f) => f.key === st.font) || FONTS[0];
      grp.slots.forEach((sl) => {
        const w = sl.w * scale * (st.size || 100) / 100, h = sl.h * scale * (st.size || 100) / 100;
        ctx.save(); ctx.translate(sl.cx * scale, sl.cy * scale);
        if (sl.t === 'v') ctx.scale(1, -1); else if (sl.t === 'h') ctx.scale(-1, 1); else if (sl.t === 'r180') ctx.rotate(Math.PI);
        else if (sl.t === 'r90') ctx.rotate(-Math.PI / 2); else if (sl.t === 'r90h') { ctx.scale(-1, 1); ctx.rotate(-Math.PI / 2); }
        let size = h; ctx.font = font.css.replace('{s}', size);
        let m = ctx.measureText(st.text);
        const tw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, th = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
        size *= Math.min(w / Math.max(tw, 1), h / Math.max(th, 1)); ctx.font = font.css.replace('{s}', size.toFixed(1));
        m = ctx.measureText(st.text);
        const x = -(m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, y = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
        if (st.style === 'gold' || st.style === 'silver') { ctx.lineWidth = Math.max(1, size * 0.035); ctx.strokeStyle = st.style === 'gold' ? '#3c2a0a' : '#2a2e33'; ctx.lineJoin = 'round'; ctx.strokeText(st.text, x, y); }
        ctx.fillStyle = textFill(ctx, st, w, h); ctx.fillText(st.text, x, y);
        ctx.restore();
      });
    });
  }
  async function fontsReady(cfg) { try { await Promise.all(FONTS.map((f) => document.fonts.load(f.css.replace('{s}', 60), 'GeoFS'))); } catch (e) { /* */ } }
  async function renderTo(canvas, cfg, small) {
    const A = await assets(cfg.ac, small);
    canvas.width = canvas.height = A.n;
    const ctx = canvas.getContext('2d');
    paintZones(ctx, A, cfg);
    await fontsReady(cfg);
    drawTexts(ctx, cfg, A.n / 4096);
    return canvas;
  }
  function defaultCfg(ac) {
    const m = META[ac], cfg = { v: 1, ac, zones: {}, texts: {} };
    m.zones.forEach((z) => { cfg.zones[z.key] = z.color; });
    m.texts.forEach((t) => { cfg.texts[t.key] = { on: true, text: t.text, color: t.color, color2: '#ffffff', style: 'solid', font: 'poppins', size: 100 }; });
    return cfg;
  }
  const PRESETS = {
    gold: (ac) => { const c = defaultCfg(ac); Object.keys(c.zones).forEach((k) => { c.zones[k] = '#16171b'; }); Object.values(c.texts).forEach((t) => { t.style = 'gold'; }); return c; },
    lime: (ac) => { const c = defaultCfg(ac); Object.assign(c.zones, { body: '#7ccb1a', belly: '#0f3d24', tail: '#0f3d24', accent: '#0f3d24', stripe: '#eef0ea' }); Object.entries(c.texts).forEach(([k, t]) => { t.color = k === 'title' || k === 'belly' ? '#0f3d24' : '#a3e635'; }); return c; },
    copilot: (ac) => { const c = defaultCfg(ac); Object.assign(c.zones, { body: '#f4f5f7', belly: '#dfe2e8', tail: '#6d28d9', accent: '#4f46e5', stripe: '#7c3aed' }); Object.entries(c.texts).forEach(([k, t]) => { t.style = k === 'tail' || k === 'winglet' ? 'solid' : 'grad'; t.color = k === 'tail' || k === 'winglet' ? '#ffffff' : '#7c3aed'; t.color2 = '#2563eb'; }); return c; },
  };

  /* ---------------- my designs (this browser) ---------------- */
  const MYK = 'gcLiveryDesigns';
  const myDesigns = () => { try { return JSON.parse(localStorage.getItem(MYK) || '[]'); } catch (e) { return []; } };
  const saveDesigns = (l) => { try { localStorage.setItem(MYK, JSON.stringify(l.slice(0, 30))); } catch (e) { /* */ } };

  /* ---------------- gallery ---------------- */
  async function gallery(sortArg) {
    await loadMeta();
    const [sort, acF] = String(sortArg || 'new').split('-');
    app.innerHTML = `<section><h2>🎨 ${LL('Liveries', 'Livrele')}</h2>
      <p class="muted">${LL('Paint an aircraft in the editor and share it with everyone. In GeoFS, open Copilot → Aircraft tab → 🎨 Livery: every livery for the aircraft you are flying is listed there, ready to apply with one click. Only you see your livery; other pilots see their own.',
        'Pictează un avion în editor și împarte-l cu toată lumea. În GeoFS deschizi Copilot → tab-ul Avion → 🎨 Livrea: acolo apar toate livrelele pentru avionul cu care zbori, gata de aplicat dintr-un clic. Livreaua o vezi doar tu; ceilalți piloți o văd pe a lor.')}</p>
      <div class="card" style="padding:14px 16px;margin:10px 0 14px"><b>🎨 ${LL('Livery Studio – in the game', 'Livery Studio – în joc')}</b>
        <p class="muted" style="margin:6px 0 0">${LL('The full editor runs inside GeoFS and repaints the aircraft live: colour any part (magic-wand selection), brush, shapes, texts in 12 fonts (gold, silver, chrome, gradients) and your own images, on every aircraft. Open Copilot → Aircraft tab → 🎨 Livery → <b>Livery Studio</b>. Liveries with uploaded images appear here after an admin approves them.',
          'Editorul complet rulează în GeoFS și repictează avionul pe loc: colorezi orice parte (selecție cu bagheta), pensulă, forme, texte în 12 fonturi (auriu, argintiu, crom, gradient) și imaginile tale, pe orice avion. Deschide Copilot → tab-ul Avion → 🎨 Livrea → <b>Livery Studio</b>. Livrelele cu imagini încărcate apar aici după ce le aprobă un admin.')}</p></div>
      <p><a class="btn" href="#/livery-editor">🖌️ ${LL('Quick editor on the website (A350, 737)', 'Editor rapid pe site (A350, 737)')}</a></p>
      ${SG_ADMIN ? `<div id="lvpend"></div>` : ''}
      <div class="tabs" id="lvs"><button data-s="new" class="${sort !== 'top' ? 'on' : ''}">${LL('Newest', 'Cele mai noi')}</button><button data-s="top" class="${sort === 'top' ? 'on' : ''}">${LL('Most liked', 'Cele mai apreciate')}</button>
        <span style="flex:1"></span>${['all', ...Object.keys(META)].map((a) => `<button data-a="${a}" class="${(acF || 'all') === a ? 'on' : ''}">${a === 'all' ? LL('All aircraft', 'Toate avioanele') : esc(acName(a))}</button>`).join('')}</div>
      <div id="lvg" class="lvgrid"><div class="empty">${LL('Loading…', 'Se încarcă…')}</div></div>
      <h2 style="margin-top:26px">⭐ ${LL('Official GeoFS Copilot liveries', 'Livrelele oficiale GeoFS Copilot')}</h2><div id="lvo" class="lvgrid"></div>
      <p style="text-align:right;margin-top:14px"><a href="#" id="lva" class="muted" style="font-size:12px;opacity:.5">${SG_ADMIN ? '🛡️ admin ✓' : '🛡️'}</a></p></section>`;
    app.querySelectorAll('#lvs button[data-s]').forEach((b) => b.onclick = () => { location.hash = `#/liveries/${b.dataset.s}${acF && acF !== 'all' ? '-' + acF : ''}`; });
    app.querySelectorAll('#lvs button[data-a]').forEach((b) => b.onclick = () => { location.hash = `#/liveries/${sort === 'top' ? 'top' : 'new'}${b.dataset.a !== 'all' ? '-' + b.dataset.a : ''}`; });
    document.getElementById('lva').onclick = (e) => {
      e.preventDefault();
      if (SG_ADMIN) { SG_ADMIN = null; try { sessionStorage.removeItem('gcAdminPw'); } catch (x) { /* */ } gallery(sortArg); return; }
      const p = prompt('Admin password'); if (!p) return; SG_ADMIN = p; try { sessionStorage.setItem('gcAdminPw', p); } catch (x) { /* */ } gallery(sortArg);
    };
    // official
    try {
      const idx = await (await fetch('liveries/index.json?t=' + Math.floor(Date.now() / 300000))).json();
      document.getElementById('lvo').innerHTML = (idx.liveries || []).filter((l) => !acF || acF === 'all' || l.aircraft === acF).map((l) => {
        const img = 'liveries/' + Object.values(l.textures)[0];
        return `<div class="card lvc"><a href="${esc(img)}" target="_blank" rel="noopener"><img loading="lazy" src="${esc(img)}" alt=""></a><div class="lvb"><b>${esc(l.name)}</b><div class="muted">${esc(acName(l.aircraft))} · ⭐ ${LL('official', 'oficială')}</div></div></div>`;
      }).join('') || `<div class="muted">—</div>`;
    } catch (e) { /* */ }
    if (SG_ADMIN) loadPending(() => gallery(sortArg));
    const box = document.getElementById('lvg');
    try {
      const list = await rpcErr('get_community_liveries', { p_aircraft: acF && acF !== 'all' ? acF : null, p_sort: sort === 'top' ? 'top' : 'new', p_limit: 120, p_voter: voterKey() });
      if (!list.length) { box.innerHTML = `<div class="card"><div class="empty">${LL('No community liveries yet – paint the first one!', 'Încă nicio livrea a comunității – pictează-o pe prima!')}</div></div>`; return; }
      box.innerHTML = list.map((x) => `<div class="card lvc">
        <a href="#/livery/${x.id}"><img loading="lazy" src="${PUB}${esc(x.thumb_path || x.path)}" alt=""></a>
        <div class="lvb"><a href="#/livery/${x.id}"><b>${esc(x.name)}</b></a><div class="muted">${esc(acName(x.aircraft, x.aircraft_name))} · ${LL('by', 'de')} ${esc(x.author)} · ${ago(x.created_at)}</div>
        <div class="lvr"><button class="lvl${x.liked ? ' on' : ''}" data-l="${x.id}" data-on="${x.liked ? 0 : 1}">❤ ${fmt(x.likes)}</button><span class="muted" title="${LL('times applied in GeoFS', 'de câte ori a fost aplicată în GeoFS')}">✈ ${fmt(x.uses)}</span>
        ${SG_ADMIN ? `<button class="lvd" data-d="${x.id}">🗑</button>` : ''}</div></div></div>`).join('');
      bindLikes(box, () => gallery(sortArg));
      box.querySelectorAll('[data-d]').forEach((b) => b.onclick = async () => {
        if (!confirm(LL('Remove this livery from the gallery?', 'Scoți livreaua din galerie?'))) return;
        try { await rpcErr('admin_delete_livery', { p_password: SG_ADMIN, p_id: b.dataset.d }); gallery(sortArg); } catch (e) { alert(e.message); }
      });
    } catch (e) { box.innerHTML = `<div class="empty">⚠ ${esc(e.message)}</div>`; }
  }
  async function loadPending(after) {
    const box = document.getElementById('lvpend'); if (!box) return;
    try {
      const list = await rpcErr('admin_pending_liveries', { p_password: SG_ADMIN });
      if (!list.length) { box.innerHTML = `<p class="muted">🛡️ ${LL('No liveries waiting for approval.', 'Nicio livrea nu așteaptă aprobarea.')}</p>`; return; }
      box.innerHTML = `<h3>🛡️ ${LL('Waiting for approval', 'Așteaptă aprobarea')} (${list.length})</h3><div class="lvgrid">${list.map((x) => `<div class="card lvc">
        <a href="${PUB}${esc(x.path)}" target="_blank" rel="noopener"><img loading="lazy" src="${PUB}${esc(x.thumb_path || x.path)}" alt=""></a>
        <div class="lvb"><b>${esc(x.name)}</b><div class="muted">${esc(acName(x.aircraft, x.aircraft_name))} · ${esc(x.author)} · ${ago(x.created_at)}</div>
        <div class="muted">${Object.values(x.textures || {}).map((pth, i) => `<a href="${PUB}${esc(pth)}" target="_blank" rel="noopener">${LL('texture', 'textura')} ${i + 1}</a>`).join(' · ')}</div>
        <div class="lvr"><button class="btn" data-ok="${x.id}">✔ ${LL('Approve', 'Aprobă')}</button><button class="lvd" data-no="${x.id}">✖ ${LL('Reject', 'Respinge')}</button></div></div></div>`).join('')}</div>`;
      box.querySelectorAll('[data-ok],[data-no]').forEach((b) => b.onclick = async () => {
        try { await rpcErr('admin_review_livery', { p_id: b.dataset.ok || b.dataset.no, p_approve: !!b.dataset.ok, p_password: SG_ADMIN }); after(); } catch (e) { alert(e.message); }
      });
    } catch (e) { box.innerHTML = `<p class="muted">⚠ ${esc(e.message)}</p>`; }
  }
  function bindLikes(root, after) {
    root.querySelectorAll('[data-l]').forEach((b) => b.onclick = async () => {
      b.disabled = true;
      try { const n = await rpcErr('like_livery', { p_voter: voterKey(), p_id: b.dataset.l, p_on: b.dataset.on === '1' }); b.dataset.on = b.dataset.on === '1' ? '0' : '1'; b.classList.toggle('on', b.dataset.on === '0'); b.textContent = '❤ ' + fmt(n); } catch (e) { alert(e.message); }
      b.disabled = false;
    });
  }
  async function liveryPage(id) {
    await loadMeta();
    app.innerHTML = `<div class="empty">${LL('Loading…', 'Se încarcă…')}</div>`;
    try {
      const x = await rpcErr('get_community_livery', { p_id: id });
      if (!x) { app.innerHTML = `<div class="empty">${LL('Livery not found.', 'Livreaua nu există.')}</div>`; return; }
      app.innerHTML = `<section><p><a href="#/liveries">← ${LL('Liveries', 'Livrele')}</a></p>
        <h2>🎨 ${esc(x.name)}</h2><p class="muted">${esc(acName(x.aircraft, x.aircraft_name))} · ${LL('by', 'de')} ${esc(x.author)} · ${ago(x.created_at)} · ✈ ${fmt(x.uses)} ${LL('uses', 'utilizări')}</p>
        <div class="grid2"><div><img src="${PUB}${esc(x.path)}" alt="" style="width:100%;border-radius:12px;border:1px solid var(--line);background:#000"></div>
        <div><div class="card" style="padding:14px 16px">
          <b>${LL('Use it in GeoFS', 'Folosește-o în GeoFS')}</b>
          <ol style="margin:8px 0 0;padding-left:20px;line-height:1.7">
            <li>${LL(`Pick the <b>${esc(acName(x.aircraft, x.aircraft_name))}</b> in GeoFS.`, `Alege <b>${esc(acName(x.aircraft, x.aircraft_name))}</b> în GeoFS.`)}</li>
            <li>${LL('Copilot → <b>Aircraft</b> tab → <b>🎨 Livery</b>.', 'Copilot → tab-ul <b>Avion</b> → <b>🎨 Livrea</b>.')}</li>
            <li>${LL(`Press <b>Apply</b> next to “${esc(x.name)}”.`, `Apasă <b>Aplică</b> lângă „${esc(x.name)}”.`)}</li></ol>
          <p style="display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 0">
            <button class="btn lvl" data-l="${x.id}" data-on="1">❤ ${fmt(x.likes)}</button>
            ${x.config ? `<a class="btn" href="#/livery-editor/remix/${x.id}">🖌️ ${LL('Remix in the editor', 'Modific-o în editor')}</a>` : ''}
            <a class="btn" href="${PUB}${esc(x.path)}" download>⬇ JPG</a></p></div></div></div></section>`;
      bindLikes(app, null);
    } catch (e) { app.innerHTML = `<div class="empty">⚠ ${esc(e.message)}</div>`; }
  }

  /* ---------------- editor ---------------- */
  async function editor(arg, arg2) {
    await loadMeta();
    let cfg = null;
    if (arg === 'remix' && arg2) { try { const x = await rpcErr('get_community_livery', { p_id: arg2 }); if (x && x.config && META[x.config.ac]) cfg = x.config; } catch (e) { /* */ } }
    if (!cfg) { try { const last = JSON.parse(localStorage.getItem('gcLiveryLast') || 'null'); if (last && META[last.ac] && (!arg || arg === last.ac)) cfg = last; } catch (e) { /* */ } }
    if (!cfg) cfg = PRESETS.copilot(META[arg] ? arg : '24');
    const m0 = defaultCfg(cfg.ac); cfg.zones = Object.assign(m0.zones, cfg.zones); Object.keys(m0.texts).forEach((k) => { cfg.texts[k] = Object.assign(m0.texts[k], cfg.texts[k] || {}); });

    app.innerHTML = `<section><p><a href="#/liveries">← ${LL('Liveries', 'Livrele')}</a></p>
      <h2>🖌️ ${LL('Livery editor', 'Editor de livrele')}</h2>
      <p class="muted">${LL('Pick colours for each part of the aircraft and write your titles – the preview updates live. This is the flat texture of the aircraft (the shape you see is how it is unwrapped): the texts are placed and oriented for you, so they read correctly on both sides in GeoFS.',
        'Alege culorile pentru fiecare parte a avionului și scrie textele – previzualizarea se schimbă pe loc. Vezi textura „desfășurată” a avionului: textele sunt așezate și întoarse automat, ca să se citească bine pe ambele părți în GeoFS.')}</p>
      <div class="lved">
        <div class="lvctl card" id="lvctl"></div>
        <div class="lvprev"><div class="card" style="padding:8px;position:relative"><canvas id="lvcv" style="width:100%;height:auto;display:block;border-radius:8px;background:#000"></canvas><div id="lvbusy" class="lvbusy">${LL('Loading the aircraft…', 'Se încarcă avionul…')}</div></div>
          <p class="muted" style="font-size:12.5px;margin-top:6px">${LL('Tip: grey areas you cannot colour are windows, cockpit, landing gear and engine parts – they stay as they are.', 'Sfat: zonele gri pe care nu le poți colora sunt hublourile, cockpitul, trenul de aterizare și părți de motor – rămân cum sunt.')}</p></div>
      </div></section>`;
    const cv = document.getElementById('lvcv'), busy = document.getElementById('lvbusy');
    let pending = false, running = false;
    const redraw = () => {
      try { localStorage.setItem('gcLiveryLast', JSON.stringify(cfg)); } catch (e) { /* */ }
      if (running) { pending = true; return; }
      running = true;
      renderTo(cv, cfg, true).then(() => { busy.style.display = 'none'; }).catch((e) => { busy.textContent = '⚠ ' + e.message; }).finally(() => { running = false; if (pending) { pending = false; redraw(); } });
    };
    const ctl = document.getElementById('lvctl');
    function build() {
      const m = META[cfg.ac];
      const designs = myDesigns();
      ctl.innerHTML = `
        <label class="lvrow"><span>${LL('Aircraft', 'Avion')}</span><select id="lvac">${Object.values(META).map((a) => `<option value="${a.aircraft}"${a.aircraft === cfg.ac ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
        <div class="lvrow"><span>${LL('Start from', 'Pornește de la')}</span><span style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" data-p="copilot">GeoFS Copilot</button><button class="btn sm" data-p="gold">Black &amp; Gold</button><button class="btn sm" data-p="lime">Lime</button></span></div>
        <h3>${LL('Colours', 'Culori')}</h3>
        ${m.zones.map((z) => `<label class="lvrow"><span>${esc(lang === 'ro' ? z.ro : z.en)}</span><input type="color" data-z="${z.key}" value="${esc(cfg.zones[z.key])}"></label>`).join('')}
        <h3>${LL('Texts', 'Texte')}</h3>
        ${m.texts.map((g) => { const s = cfg.texts[g.key]; return `<div class="lvtxt" data-g="${g.key}">
          <label class="lvrow"><span><input type="checkbox" data-f="on"${s.on ? ' checked' : ''}> ${esc(lang === 'ro' ? g.ro : g.en)}</span></label>
          <input data-f="text" maxlength="24" value="${esc(s.text)}" style="width:100%">
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px">
            <select data-f="style">${STYLES.map(([k, n]) => `<option value="${k}"${s.style === k ? ' selected' : ''}>${n[lang === 'ro' ? 1 : 0]}</option>`).join('')}</select>
            <input type="color" data-f="color" value="${esc(s.color)}" title="${LL('colour', 'culoare')}"${s.style === 'gold' || s.style === 'silver' ? ' style="display:none"' : ''}>
            <input type="color" data-f="color2" value="${esc(s.color2)}" title="${LL('second colour', 'a doua culoare')}"${s.style === 'grad' ? '' : ' style="display:none"'}>
            <select data-f="font">${FONTS.map((f) => `<option value="${f.key}"${s.font === f.key ? ' selected' : ''}>${f.name}</option>`).join('')}</select>
          </div>
          <label class="lvrow" style="margin-top:4px"><span>${LL('Size', 'Mărime')}</span><input type="range" min="40" max="100" data-f="size" value="${s.size}"></label></div>`; }).join('')}
        <h3>${LL('Save & share', 'Salvează și împarte')}</h3>
        <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" id="lvsave">💾 ${LL('Save design', 'Salvează designul')}</button><button class="btn sm" id="lvdl">⬇ ${LL('Download JPG', 'Descarcă JPG')}</button></div>
        ${designs.length ? `<div class="lvmy">${designs.map((d, i) => `<div><a href="#" data-load="${i}">${esc(d.name)}</a> <span class="muted">· ${esc(acName(d.cfg.ac))}</span> <a href="#" data-del="${i}" class="muted">✕</a></div>`).join('')}</div>` : ''}
        <div class="lvpub">
          <b>🌍 ${LL('Publish for the community', 'Publică pentru comunitate')}</b>
          <input id="lvname" maxlength="40" placeholder="${LL('Livery name (e.g. Sunset Air)', 'Numele livrelei (ex. Sunset Air)')}">
          <input id="lvauth" maxlength="30" placeholder="${LL('Your GeoFS callsign', 'Indicativul tău GeoFS')}">
          <button class="btn pri" id="lvpub" style="width:100%;justify-content:center">🚀 ${LL('Publish', 'Publică')}</button>
          <div id="lvmsg" class="muted" style="font-size:13px;margin-top:6px">${LL('It appears in the gallery and in the plugin right away, for every pilot flying this aircraft. Please keep it friendly: no offensive texts or real company logos.', 'Apare imediat în galerie și în plugin, pentru toți piloții care zboară cu acest avion. Te rugăm să fie prietenoasă: fără texte jignitoare sau logo-uri de firme reale.')}</div>
        </div>`;
      try { document.getElementById('lvauth').value = localStorage.getItem('gcCallsign') || ''; } catch (e) { /* */ }
      document.getElementById('lvac').onchange = (e) => { const ac = e.target.value; const keepT = cfg.texts; cfg = PRESETS.copilot(ac); Object.keys(cfg.texts).forEach((k) => { if (keepT[k]) cfg.texts[k] = Object.assign(cfg.texts[k], keepT[k]); }); busy.style.display = ''; busy.textContent = LL('Loading the aircraft…', 'Se încarcă avionul…'); build(); redraw(); };
      ctl.querySelectorAll('[data-p]').forEach((b) => b.onclick = () => { cfg = PRESETS[b.dataset.p](cfg.ac); build(); redraw(); });
      ctl.querySelectorAll('[data-z]').forEach((i) => i.oninput = () => { cfg.zones[i.dataset.z] = i.value; redraw(); });
      ctl.querySelectorAll('.lvtxt').forEach((box) => {
        const s = cfg.texts[box.dataset.g];
        box.querySelectorAll('[data-f]').forEach((i) => {
          const ev = i.type === 'checkbox' || i.tagName === 'SELECT' ? 'onchange' : 'oninput';
          i[ev] = () => {
            const f = i.dataset.f; s[f] = i.type === 'checkbox' ? i.checked : f === 'size' ? +i.value : i.value;
            if (f === 'style') { box.querySelector('[data-f=color]').style.display = s.style === 'gold' || s.style === 'silver' ? 'none' : ''; box.querySelector('[data-f=color2]').style.display = s.style === 'grad' ? '' : 'none'; }
            redraw();
          };
        });
      });
      document.getElementById('lvsave').onclick = () => {
        const name = prompt(LL('Name this design', 'Numele designului'), document.getElementById('lvname').value || 'My livery'); if (!name) return;
        const l = myDesigns(); l.unshift({ name: name.slice(0, 40), t: Date.now(), cfg: JSON.parse(JSON.stringify(cfg)) }); saveDesigns(l); build();
      };
      ctl.querySelectorAll('[data-load]').forEach((a) => a.onclick = (e) => { e.preventDefault(); const d = myDesigns()[+a.dataset.load]; if (!d) return; cfg = JSON.parse(JSON.stringify(d.cfg)); build(); redraw(); });
      ctl.querySelectorAll('[data-del]').forEach((a) => a.onclick = (e) => { e.preventDefault(); const l = myDesigns(); l.splice(+a.dataset.del, 1); saveDesigns(l); build(); });
      document.getElementById('lvdl').onclick = async (e) => {
        const b = e.target; b.disabled = true; const old = b.textContent; b.textContent = LL('Rendering…', 'Se generează…');
        try { const blob = await fullJpeg(cfg); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `livery-${cfg.ac}.jpg`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }
        catch (x) { alert(x.message); }
        b.disabled = false; b.textContent = old;
      };
      document.getElementById('lvpub').onclick = async (e) => {
        const b = e.target, msg = document.getElementById('lvmsg');
        const name = document.getElementById('lvname').value.trim(), author = document.getElementById('lvauth').value.trim();
        if (name.length < 3) { msg.style.color = '#ff8a80'; msg.textContent = LL('Give the livery a name (at least 3 letters).', 'Dă-i un nume livrelei (minim 3 litere).'); return; }
        if (author.length < 2) { msg.style.color = '#ff8a80'; msg.textContent = LL('Write your GeoFS callsign.', 'Scrie indicativul tău GeoFS.'); return; }
        try { localStorage.setItem('gcCallsign', author); } catch (x) { /* */ }
        b.disabled = true; msg.style.color = ''; msg.textContent = LL('Rendering the full-size texture…', 'Se generează textura la rezoluție maximă…');
        try {
          const big = await fullJpeg(cfg);
          const thumb = await new Promise((res) => { const c = document.createElement('canvas'); c.width = c.height = 512; c.getContext('2d').drawImage(cv, 0, 0, 512, 512); c.toBlob(res, 'image/jpeg', 0.82); });
          msg.textContent = LL('Uploading…', 'Se încarcă…');
          const fd = new FormData();
          fd.append('meta', JSON.stringify({ aircraft: cfg.ac, name, author, config: cfg }));
          fd.append('image', big, 'livery.jpg'); fd.append('thumb', thumb, 'thumb.jpg');
          const r = await fetch(UPLOAD, { method: 'POST', body: fd, headers: { apikey: KEY } });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
          msg.style.color = '#2bd96b';
          msg.innerHTML = `✓ ${LL('Published!', 'Publicată!')} <a href="#/livery/${j.id}">${LL('Open its page →', 'Deschide pagina ei →')}</a><br>${LL('In GeoFS: Copilot → Aircraft tab → 🎨 Livery → Apply.', 'În GeoFS: Copilot → tab-ul Avion → 🎨 Livrea → Aplică.')}`;
        } catch (x) { msg.style.color = '#ff8a80'; msg.textContent = '⚠ ' + x.message; }
        b.disabled = false;
      };
    }
    build(); redraw();
  }
  async function fullJpeg(cfg) {
    const c = document.createElement('canvas');
    await renderTo(c, cfg, false);
    return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('render failed'))), 'image/jpeg', 0.9));
  }

  // styles
  const css = document.createElement('style');
  css.textContent = `.lvgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
    .lvc img{width:100%;aspect-ratio:1;object-fit:cover;display:block;background:#000}
    .lvb{padding:10px 12px}.lvb .muted{font-size:12.5px}
    .lvr{display:flex;align-items:center;gap:10px;margin-top:6px}
    .lvl{background:none;border:1px solid var(--line);color:var(--text);border-radius:999px;padding:3px 10px;cursor:pointer;font:inherit;font-size:13px}
    .lvl.on{border-color:#ff4f8b;color:#ff8fb3;background:rgba(255,79,139,.12)}
    .lvd{margin-left:auto;background:none;border:1px solid #5a2a2a;color:#ff8a80;border-radius:8px;cursor:pointer}
    .lved{display:grid;grid-template-columns:340px 1fr;gap:16px;align-items:start}
    @media (max-width:900px){.lved{grid-template-columns:1fr}.lvprev{order:-1}}
    .lvctl{padding:12px 14px;max-height:calc(100vh - 40px);overflow:auto;position:sticky;top:10px}
    .lvctl h3{font-size:14px;margin:14px 0 6px;color:var(--muted);text-transform:uppercase;letter-spacing:.5px}
    .lvrow{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:5px 0;font-size:14px}
    .lvctl input,.lvctl select{background:#0d1522;color:inherit;border:1px solid var(--line);border-radius:8px;padding:6px 8px;font:inherit;font-size:13.5px}
    .lvctl input[type=color]{width:46px;height:30px;padding:2px;cursor:pointer}
    .lvctl input[type=range]{flex:1;padding:0}
    .lvtxt{border:1px solid var(--line);border-radius:10px;padding:8px 10px;margin-bottom:8px;background:rgba(255,255,255,.02)}
    .btn.sm{padding:6px 10px;font-size:13px}
    .lvmy{margin-top:8px;font-size:13.5px;line-height:1.7}
    .lvpub{margin-top:14px;border-top:1px solid var(--line);padding-top:12px;display:flex;flex-direction:column;gap:6px}
    .lvbusy{position:absolute;inset:8px;display:grid;place-items:center;background:rgba(7,11,18,.75);border-radius:8px;color:var(--muted)}`;
  document.head.append(css);

  window.GCLiveries = { gallery, liveryPage, editor };
})();
