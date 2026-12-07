/* Leonida 100% Tracker — app logic (vanilla JS, no build step) */
(() => {
  'use strict';

  const APP_VERSION = '1.0.0';
  const KEY = 'leonida100.progress.v1';
  const CAT = window.CATALOG;
  const REGION_COLORS = ['#ff3d9a', '#2ee6d6', '#7ddc5a', '#ff9a3d', '#8b5cff', '#ffd23d'];

  // ---------- catalog helpers ----------
  const TASKS = [];
  const TASK_BY_ID = {};
  CAT.groups.forEach(g => g.tasks.forEach(t => { t.group = g; TASKS.push(t); TASK_BY_ID[t.id] = t; }));

  // ---------- state ----------
  function freshState() {
    const s = window.STARTING_PROGRESS || {};
    return {
      v: 1,
      base: { ...(s.base || {}) },
      done: {},            // taskId -> { n: timestamp }
      money: { ...(s.money || {}) },
      single: { ...(s.single || {}) },
      totals: {},          // taskId -> custom map total
      meta: {},            // "taskId:n" -> { name, region, note }
      ingame: s.ingame ?? null,
      ingameAt: s.ingame != null ? new Date().toISOString() : null,
      ui: { filter: 'all' }
    };
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const s = JSON.parse(raw);
        const f = freshState();
        for (const k of ['base','done','money','single','totals','meta','ui']) s[k] = s[k] || (k === 'ui' ? f.ui : {});
        return s;
      }
    } catch (e) { console.warn('load failed', e); }
    return freshState();
  }
  let state = load();
  let saveWarned = false;
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { if (!saveWarned) { saveWarned = true; setTimeout(() => toast('Storage unavailable here: progress will not be kept'), 300); } }
  }
  save();

  // ---------- task math ----------
  const req = t => t.type === 'single' ? 1 : t.required;
  const total = t => t.type === 'list' ? (state.totals[t.id] ?? t.total) : req(t);
  const checked = t => Object.keys(state.done[t.id] || {}).length;
  function count(t) {
    if (t.type === 'single') return state.single[t.id] ? 1 : 0;
    if (t.type === 'money') return state.money[t.id] || 0;
    return (state.base[t.id] || 0) + checked(t);
  }
  const ratio = t => Math.min(count(t) / req(t), 1);
  const isMet = t => count(t) >= req(t);
  const money = n => '$' + Math.round(n).toLocaleString('en-US');
  const fmt = (t, n) => t.type === 'money' ? money(n) : String(n);

  function itemLabel(t, n) {
    const m = state.meta[`${t.id}:${n}`];
    if (m && m.name) return { top: sectionShort(t, n), main: m.name, named: true };
    if (t.items && t.items[n - 1]) return { top: sectionShort(t, n), main: t.items[n - 1], named: true };
    if (t.sections) {
      let start = 0;
      for (const s of t.sections) {
        if (n <= start + s.count) return { top: s.short || s.name, main: '#' + (n - start), named: false };
        start += s.count;
      }
    }
    return { top: '', main: '#' + n, named: false };
  }
  function sectionShort(t, n) {
    if (!t.sections) return '';
    let start = 0;
    for (const s of t.sections) { if (n <= start + s.count) return s.short || s.name; start += s.count; }
    return '';
  }
  function sectionOf(t, n) {
    if (!t.sections) return null;
    let start = 0;
    for (const s of t.sections) { if (n <= start + s.count) return s.name; start += s.count; }
    return 'Other';
  }

  // ---------- utils ----------
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const view = $('#view');

  let toastTimer;
  function toast(msg, actionLabel, action, ms = 3500) {
    const el = $('#toast');
    $('#toastMsg').textContent = msg;
    const btn = $('#toastAction');
    btn.textContent = actionLabel || '';
    btn.onclick = () => { el.hidden = true; action && action(); };
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, ms);
  }

  // ---------- router ----------
  function route() {
    const h = location.hash || '#/';
    const [, page, arg] = h.split('/');
    if (page === 'task' && TASK_BY_ID[arg]) renderTask(TASK_BY_ID[arg]);
    else if (page === 'sync') renderSync();
    else if (page === 'settings') renderSettings();
    else renderHome();
  }
  window.addEventListener('hashchange', () => { $('#toast').hidden = true; route(); window.scrollTo(0, 0); });

  // ---------- HOME ----------
  function ringSvg(p) {
    const r = 54, c = 2 * Math.PI * r;
    return `<svg width="128" height="128" viewBox="0 0 128 128">
      <defs><linearGradient id="sg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#ff9a3d"/><stop offset=".55" stop-color="#ff3d9a"/><stop offset="1" stop-color="#8b5cff"/></linearGradient></defs>
      <circle cx="64" cy="64" r="${r}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="12"/>
      <circle cx="64" cy="64" r="${r}" fill="none" stroke="url(#sg)" stroke-width="12" stroke-linecap="round"
        stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}"/></svg>`;
  }

  function taskRow(t) {
    const met = isMet(t);
    const n = count(t), r = req(t);
    let sub = '';
    if (t.type === 'list') {
      const tot = total(t);
      const left = Math.max(r - n, 0);
      sub = met ? `Done · ${tot} on map` : `${left} to go · ${tot} on map${t.totalKnown ? '' : '?'}`;
    } else if (t.type === 'money') {
      sub = met ? 'Done' : `${money(r - n)} to go`;
    } else sub = met ? 'Done' : 'Not done';
    const countHtml = t.type === 'single'
      ? (met ? '✔' : '✗')
      : `${fmt(t, n)} <span class="req">/ ${fmt(t, r)}</span>`;
    return `<a class="task ${met ? 'met' : ''}" href="#/task/${t.id}">
      <div class="task-top"><span class="task-name">${met ? '<span class="check">✔</span>' : ''}${esc(t.name)}</span>
      <span class="task-count">${countHtml}</span></div>
      <div class="task-sub">${sub}</div>
      <div class="bar"><i style="width:${(ratio(t) * 100).toFixed(1)}%"></i></div></a>`;
  }

  function renderHome() {
    const metCount = TASKS.filter(isMet).length;
    const avg = TASKS.reduce((a, t) => a + ratio(t), 0) / TASKS.length;
    const f = state.ui.filter || 'all';
    const q = (state.ui.q || '').toLowerCase();
    const ingame = state.ingame != null ? state.ingame.toFixed(1) + '%' : 'set';
    const ingameDate = state.ingameAt ? new Date(state.ingameAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';

    let groupsHtml = '';
    for (const g of CAT.groups) {
      let tasks = g.tasks;
      if (f === 'todo') tasks = tasks.filter(t => !isMet(t));
      if (f === 'done') tasks = tasks.filter(isMet);
      if (q) tasks = tasks.filter(t => t.name.toLowerCase().includes(q));
      if (!tasks.length) continue;
      const gm = g.tasks.filter(isMet).length;
      groupsHtml += `<section class="group"><div class="group-head"><h2>${esc(g.name)}</h2>
        <span class="meta">${gm} / ${g.tasks.length} met</span></div>${tasks.map(taskRow).join('')}</section>`;
    }
    if (!groupsHtml) groupsHtml = `<div class="empty">${f === 'todo' ? 'Nothing left. 100% — congrats! 🌴' : 'No match.'}</div>`;

    view.innerHTML = `
      <section class="hero">
        <div class="ring">${ringSvg(metCount / TASKS.length)}
          <div class="center"><div class="big">${metCount}<span style="font-size:18px;color:var(--muted)">/${TASKS.length}</span></div>
          <div class="small">Requirements<br>met</div></div></div>
        <div class="stats">
          <div class="stat"><span class="label">Avg. progress</span><span class="val">${(avg * 100).toFixed(1)}%</span></div>
          <div class="stat"><span class="label">In-game 100%</span><button class="val" id="ingameBtn">${ingame}</button></div>
          <div class="stat-hint">${ingameDate ? 'In-game value updated ' + ingameDate + '. ' : ''}The game's own % weights each item differently.</div>
        </div>
      </section>
      <div class="toolbar">
        <div class="chips">
          <button class="chip-btn ${f === 'all' ? 'active' : ''}" data-f="all">All</button>
          <button class="chip-btn ${f === 'todo' ? 'active' : ''}" data-f="todo">To do</button>
          <button class="chip-btn ${f === 'done' ? 'active' : ''}" data-f="done">Done</button>
        </div>
        <input class="search" id="q" type="search" placeholder="Search…" value="${esc(state.ui.q || '')}">
      </div>
      ${groupsHtml}
      <div class="version">Leonida 100% · v${APP_VERSION} · fan-made, not affiliated with Rockstar Games</div>`;

    view.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { state.ui.filter = b.dataset.f; save(); renderHome(); });
    const qi = $('#q');
    qi.oninput = () => { state.ui.q = qi.value; save(); const pos = qi.selectionStart; renderHome(); const n = $('#q'); n.focus(); n.setSelectionRange(pos, pos); };
    $('#ingameBtn').onclick = editIngame;
  }

  function editIngame() {
    const v = prompt('In-game "100% Completion" value (e.g. 71.5):', state.ingame ?? '');
    if (v === null) return;
    const n = parseFloat(String(v).replace(',', '.').replace('%', ''));
    if (isNaN(n) || n < 0 || n > 100) return toast('Invalid value');
    state.ingame = n; state.ingameAt = new Date().toISOString(); save(); route();
  }

  // ---------- TASK DETAIL ----------
  let detailFilter = 'all', detailRegion = '';
  let lastTaskId = null;

  function renderTask(t) {
    if (lastTaskId !== t.id) { detailFilter = 'all'; detailRegion = ''; lastTaskId = t.id; }
    let body = '';
    if (t.type === 'single') {
      body = `<button class="btn ${isMet(t) ? 'teal' : 'primary'} big-toggle" id="singleBtn">${isMet(t) ? '✔ Completed' : 'Mark as completed'}</button>`;
    } else if (t.type === 'money') {
      body = `<div class="money-box">
        <div class="money-input"><input id="moneyIn" type="number" inputmode="numeric" value="${count(t)}"><button class="btn teal" id="moneySet">Set</button></div>
        <div class="quick">${[1000, 5000, 10000, 25000].map(v => `<button class="btn" data-add="${v}">+${money(v)}</button>`).join('')}
          <button class="btn" data-add="-1000">−$1,000</button></div>
        <div class="hint">Type the value shown in the stats screen, or add what you just fenced.</div></div>`;
    } else {
      body = listBody(t);
    }

    view.innerHTML = `
      <a class="back" href="#/">‹ Back</a>
      <section class="detail-head">
        <div class="detail-group">${esc(t.group.name)}</div>
        <h1>${esc(t.name)}</h1>
        <div id="detailCounts"></div>
        <div class="bar"><i id="detailBar"></i></div>
        ${t.type === 'list' ? `
        <div class="base-row">
          <div class="lbl"><b>Done before tracking</b>Already done, location not checked below</div>
          <div class="stepper"><button id="baseMinus">−</button><span id="baseVal"></span><button id="basePlus">+</button></div>
        </div>` : ''}
      </section>
      ${body}`;

    updateDetailHead(t);

    if (t.type === 'single') {
      $('#singleBtn').onclick = () => { state.single[t.id] = !state.single[t.id]; save(); renderTask(t); };
    } else if (t.type === 'money') {
      $('#moneySet').onclick = () => { const v = parseInt($('#moneyIn').value, 10); if (!isNaN(v)) { state.money[t.id] = Math.max(0, v); save(); renderTask(t); toast('Saved'); } };
      view.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { state.money[t.id] = Math.max(0, count(t) + parseInt(b.dataset.add, 10)); save(); renderTask(t); });
    } else {
      bindList(t);
    }
  }

  function updateDetailHead(t) {
    const n = count(t), r = req(t), met = isMet(t);
    let meta = '';
    if (t.type === 'list') {
      meta = `<div class="detail-meta"><span>Required: <b>${r}</b></span>
        <span>On map: <b>${total(t)}</b>${t.totalKnown ? '' : ' (unverified)'} <button class="linkish" id="editTotal">edit</button></span>
        <span>Checked below: <b>${checked(t)}</b></span>
        <button class="linkish" id="setCount">Set in-game count</button></div>`;
    }
    const big = t.type === 'single' ? (met ? '✔' : '—') : `${fmt(t, n)} <span class="req">/ ${fmt(t, r)}</span>`;
    $('#detailCounts').innerHTML = `<div class="bignum ${met ? 'met' : ''}">${big}</div>${meta}`;
    $('#detailBar').style.width = (ratio(t) * 100).toFixed(1) + '%';
    if (met) $('#detailBar').style.background = 'var(--teal)'; else $('#detailBar').style.background = '';
    if (t.type === 'list') {
      $('#baseVal').textContent = state.base[t.id] || 0;
      $('#editTotal').onclick = () => {
        const v = prompt(`How many "${t.name}" exist on the map?`, total(t));
        if (v === null) return;
        const k = parseInt(v, 10);
        if (isNaN(k) || k < 1 || k > 2000) return toast('Invalid number');
        state.totals[t.id] = k; save(); renderTask(t);
      };
      $('#setCount').onclick = () => {
        const v = prompt(`Value shown in-game for "${t.name}" (before the "/"):`, count(t));
        if (v === null) return;
        const k = parseInt(v, 10);
        if (isNaN(k) || k < 0) return toast('Invalid number');
        state.base[t.id] = Math.max(0, k - checked(t)); save(); updateDetailHead(t);
        if (k < checked(t)) toast('More locations are checked than this count — uncheck some.');
      };
    }
  }

  function listBody(t) {
    const tot = total(t);
    const usedRegions = new Set();
    for (let n = 1; n <= tot; n++) { const m = state.meta[`${t.id}:${n}`]; if (m && m.region) usedRegions.add(m.region); }
    const regionOpts = usedRegions.size ? `<select class="search" id="regionFilter">
        <option value="">All regions</option>${CAT.regions.filter(r => usedRegions.has(r)).map(r => `<option ${detailRegion === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}
        <option value="__none" ${detailRegion === '__none' ? 'selected' : ''}>No region</option></select>` : '';

    const done = state.done[t.id] || {};
    const buckets = new Map(); // section name (or '') -> [html]
    for (let n = 1; n <= tot; n++) {
      const isDone = !!done[n];
      if (detailFilter === 'todo' && isDone) continue;
      if (detailFilter === 'done' && !isDone) continue;
      const m = state.meta[`${t.id}:${n}`] || {};
      if (detailRegion === '__none' && m.region) continue;
      if (detailRegion && detailRegion !== '__none' && m.region !== detailRegion) continue;
      const sec = sectionOf(t, n) || '';
      if (!buckets.has(sec)) buckets.set(sec, []);
      buckets.get(sec).push(itemHtml(t, n, isDone, m));
    }
    let html = '';
    for (const [sec, items] of buckets) {
      html += `${sec ? `<div class="section-title">${esc(sec)}</div>` : ''}<div class="grid">${items.join('')}</div>`;
    }
    if (!html) html = `<div class="empty">${detailFilter === 'todo' ? 'All locations checked.' : 'Nothing here.'}</div>`;

    return `
      <div class="toolbar">
        <div class="chips">
          <button class="chip-btn ${detailFilter === 'all' ? 'active' : ''}" data-df="all">All</button>
          <button class="chip-btn ${detailFilter === 'todo' ? 'active' : ''}" data-df="todo">To do</button>
          <button class="chip-btn ${detailFilter === 'done' ? 'active' : ''}" data-df="done">Checked</button>
        </div>${regionOpts}
      </div>
      ${t.sections ? '' : '<div class="section-title">Locations</div>'}
      <div id="itemsWrap">${html}</div>
      <p class="hint">Tap to check / uncheck. <b>Long-press</b> to rename, set a region or add a note.</p>`;
  }

  function itemHtml(t, n, isDone, m) {
    const l = itemLabel(t, n);
    const ri = CAT.regions.indexOf(m.region);
    return `<div class="item ${isDone ? 'done' : ''} ${l.named ? 'named' : ''}" data-n="${n}" role="button" aria-pressed="${isDone}">
      ${ri >= 0 ? `<span class="dot" style="background:${REGION_COLORS[ri % REGION_COLORS.length]}"></span>` : ''}
      ${m.note ? '<span class="note-mark">✎</span>' : ''}
      ${l.top ? `<span class="top">${esc(l.top)}</span>` : ''}<span class="main">${esc(l.main)}</span></div>`;
  }

  function bindList(t) {
    view.querySelectorAll('[data-df]').forEach(b => b.onclick = () => { detailFilter = b.dataset.df; renderTask(t); });
    const rf = $('#regionFilter');
    if (rf) rf.onchange = () => { detailRegion = rf.value; renderTask(t); };
    $('#baseMinus').onclick = () => { state.base[t.id] = Math.max(0, (state.base[t.id] || 0) - 1); save(); updateDetailHead(t); };
    $('#basePlus').onclick = () => { state.base[t.id] = (state.base[t.id] || 0) + 1; save(); updateDetailHead(t); };

    const wrap = $('#itemsWrap');
    let timer = null, startX = 0, startY = 0, target = null, longFired = false;
    const cancel = () => { clearTimeout(timer); timer = null; if (target) target.classList.remove('pressing'); };
    wrap.addEventListener('pointerdown', e => {
      const el = e.target.closest('.item'); if (!el) return;
      target = el; longFired = false; startX = e.clientX; startY = e.clientY;
      el.classList.add('pressing');
      timer = setTimeout(() => { longFired = true; el.classList.remove('pressing'); if (navigator.vibrate) navigator.vibrate(20); openItemDialog(t, +el.dataset.n); }, 480);
    });
    wrap.addEventListener('pointermove', e => { if (timer && (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10)) { cancel(); target = null; } });
    wrap.addEventListener('pointercancel', () => { cancel(); target = null; });
    wrap.addEventListener('pointerup', e => {
      const el = target; const wasTimer = !!timer; cancel(); target = null;
      if (!el || longFired || !wasTimer) return;
      toggleItem(t, +el.dataset.n, el);
    });
    wrap.addEventListener('contextmenu', e => e.preventDefault());
  }

  function toggleItem(t, n, el) {
    const d = state.done[t.id] = state.done[t.id] || {};
    const wasMet = isMet(t);
    const label = itemLabel(t, n).main;
    if (d[n]) {
      delete d[n]; save();
      el.classList.remove('done'); el.setAttribute('aria-pressed', 'false');
      updateDetailHead(t);
      toast(`${label} unchecked`, 'Undo', () => { d[n] = Date.now(); save(); renderTask(t); });
    } else {
      d[n] = Date.now(); save();
      el.classList.add('done'); el.setAttribute('aria-pressed', 'true');
      if (navigator.vibrate) navigator.vibrate(12);
      updateDetailHead(t);
      const base = state.base[t.id] || 0;
      if (!wasMet && isMet(t)) toast(`🎉 ${t.name}: requirement met!`, '', null, 4000);
      else if (base > 0) {
        toast(`${label} ✔ · ${count(t)}/${req(t)}`, 'Was already counted', () => {
          state.base[t.id] = Math.max(0, (state.base[t.id] || 0) - 1); save(); updateDetailHead(t);
          toast(`Moved from "done before tracking": ${count(t)}/${req(t)}`);
        }, 5000);
      } else toast(`${label} ✔ · ${count(t)}/${req(t)}`);
    }
    if (detailFilter !== 'all') setTimeout(() => renderTask(t), 250);
  }

  // ---------- item dialog ----------
  const dlg = $('#itemDialog');
  let dlgCtx = null;
  $('#itemRegion').innerHTML = '<option value="">— none —</option>' + CAT.regions.map(r => `<option>${esc(r)}</option>`).join('');
  function openItemDialog(t, n) {
    const key = `${t.id}:${n}`;
    const m = state.meta[key] || {};
    const def = itemLabel({ ...t }, n);
    dlgCtx = { t, n, key };
    $('#itemDialogTitle').textContent = `${t.name.replace(/ (Fully )?Completed| Found| Cleared| Scanned| Destroyed| Won| Played| Defeated/g, '')} ${def.top ? def.top + ' ' : ''}#${n}`;
    $('#itemName').value = m.name || '';
    $('#itemName').placeholder = (t.items && t.items[n - 1]) || 'Custom name';
    $('#itemRegion').value = m.region || '';
    $('#itemNote').value = m.note || '';
    dlg.showModal();
  }
  dlg.addEventListener('close', () => {
    if (dlg.returnValue === 'save' && dlgCtx) {
      const name = $('#itemName').value.trim(), region = $('#itemRegion').value, note = $('#itemNote').value.trim();
      if (name || region || note) state.meta[dlgCtx.key] = { name, region, note };
      else delete state.meta[dlgCtx.key];
      save(); renderTask(dlgCtx.t);
    }
    dlgCtx = null; dlg.returnValue = '';
  });

  // ---------- SYNC ----------
  function renderSync() {
    let rows = '';
    for (const g of CAT.groups) {
      rows += `<div class="sync-group">${esc(g.name)}</div>`;
      for (const t of g.tasks) {
        const v = t.type === 'single' ? (state.single[t.id] ? 1 : 0) : count(t);
        rows += `<div class="sync-row"><span class="n">${esc(t.name)}</span>
          <input type="number" inputmode="numeric" min="0" data-id="${t.id}" value="${v}">
          <span class="r">/ ${t.type === 'money' ? money(req(t)) : req(t)}</span></div>`;
      }
    }
    view.innerHTML = `
      <a class="back" href="#/">‹ Back</a>
      <section class="panel">
        <h2>Sync with game</h2>
        <p>Copy the numbers from the in-game <b>Stats › 100% Completion</b> screen (the value before the "/"). Checked locations are kept; only the "done before tracking" part is adjusted. Story: 1 = done.</p>
        <div class="stat stat-inline" style="margin-bottom:6px"><span class="label">In-game 100% Completion</span>
          <input id="syncIngame" type="number" step="0.1" inputmode="decimal" value="${state.ingame ?? ''}" style="width:96px;padding:8px;border-radius:10px;border:1px solid var(--line);background:var(--bg2);color:var(--text);font:800 16px var(--cond);text-align:right"></div>
        ${rows}
        <div class="save-bar"><button class="btn primary wide" id="syncSave">Save all</button></div>
      </section>`;
    $('#syncSave').onclick = () => {
      const warn = [];
      view.querySelectorAll('input[data-id]').forEach(inp => {
        const t = TASK_BY_ID[inp.dataset.id]; const v = parseInt(inp.value, 10);
        if (isNaN(v) || v < 0) return;
        if (t.type === 'single') state.single[t.id] = v >= 1;
        else if (t.type === 'money') state.money[t.id] = v;
        else { state.base[t.id] = Math.max(0, v - checked(t)); if (v < checked(t)) warn.push(t.name); }
      });
      const ig = parseFloat($('#syncIngame').value);
      if (!isNaN(ig)) { state.ingame = ig; state.ingameAt = new Date().toISOString(); }
      save();
      location.hash = '#/';
      toast(warn.length ? `Synced. Check: ${warn.join(', ')} (more checked than count)` : 'Synced with game ✔', '', null, 5000);
    };
  }

  // ---------- SETTINGS ----------
  function renderSettings() {
    view.innerHTML = `
      <a class="back" href="#/">‹ Back</a>
      <section class="panel">
        <h2>Backup</h2>
        <p>Your progress is stored only on this phone (in the browser). Export a backup from time to time — Google Drive, WhatsApp to yourself, etc.</p>
        <div class="stack">
          <button class="btn teal wide" id="exportBtn">Export / share backup</button>
          <button class="btn wide" id="copyBtn">Copy backup to clipboard</button>
          <label class="btn wide" style="text-align:center">Import backup file<input type="file" id="importFile" accept=".json,application/json" hidden></label>
          <button class="btn wide" id="pasteBtn">Import from pasted text</button>
        </div>
      </section>
      <section class="panel">
        <h2>Map totals</h2>
        <p>How many of each exist on the map (community figures; edit if you find a better number).</p>
        ${TASKS.filter(t => t.type === 'list').map(t => `<div class="sync-row totals-row"><span class="n">${esc(t.name)}</span>
          <input type="number" inputmode="numeric" min="1" data-tot="${t.id}" value="${total(t)}"><span class="r">${t.totalKnown ? '' : '?'}</span></div>`).join('')}
        <div class="save-bar"><button class="btn primary wide" id="totSave">Save totals</button></div>
      </section>
      <section class="panel">
        <h2>Danger zone</h2>
        <div class="stack">
          <button class="btn danger wide" id="resetBtn">Reset to the 7 Dec. 2026 snapshot</button>
          <button class="btn ghost wide" id="updBtn">Check for app update</button>
        </div>
      </section>
      <div class="version">Leonida 100% · v${APP_VERSION} · catalog v${CAT.version}</div>`;

    const dump = () => JSON.stringify({ app: 'leonida100', exportedAt: new Date().toISOString(), state }, null, 1);
    const fname = () => `leonida100-backup-${new Date().toISOString().slice(0, 10)}.json`;
    $('#exportBtn').onclick = async () => {
      const file = new File([dump()], fname(), { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'Leonida 100% backup' }); return; } catch (e) { if (e.name === 'AbortError') return; }
      }
      const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = fname(); a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    };
    $('#copyBtn').onclick = async () => { try { await navigator.clipboard.writeText(dump()); toast('Backup copied'); } catch { toast('Copy failed'); } };
    $('#importFile').onchange = async e => { const f = e.target.files[0]; if (f) importText(await f.text()); };
    $('#pasteBtn').onclick = () => { const txt = prompt('Paste the backup text:'); if (txt) importText(txt); };
    $('#totSave').onclick = () => {
      view.querySelectorAll('input[data-tot]').forEach(inp => {
        const t = TASK_BY_ID[inp.dataset.tot]; const v = parseInt(inp.value, 10);
        if (isNaN(v) || v < 1) return;
        if (v === t.total) delete state.totals[t.id]; else state.totals[t.id] = v;
      });
      save(); toast('Totals saved');
    };
    $('#resetBtn').onclick = () => {
      if (!confirm('Erase all progress, names and notes, and go back to the starting snapshot?')) return;
      state = freshState(); save(); location.hash = '#/'; toast('Progress reset');
    };
    $('#updBtn').onclick = async () => {
      if (!('serviceWorker' in navigator)) return location.reload();
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) await reg.update();
      toast('Reloading latest version…'); setTimeout(() => location.reload(), 600);
    };
  }

  function importText(txt) {
    try {
      const obj = JSON.parse(txt);
      const s = obj.state || obj;
      if (!s || typeof s !== 'object' || !('base' in s) || !('done' in s)) throw new Error('not a backup');
      if (!confirm('Replace current progress with this backup?')) return;
      state = s; save(); location.hash = '#/'; route(); toast('Backup imported ✔');
    } catch (e) { toast('Invalid backup file'); }
  }

  // ---------- wake lock ----------
  let wakeLock = null;
  const wakeBtn = $('#wakeBtn');
  async function setWake(on) {
    try {
      if (on && 'wakeLock' in navigator) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { if (!document.hidden) { wakeLock = null; wakeBtn.classList.remove('on'); } });
        wakeBtn.classList.add('on'); toast('Screen stays on while the app is open');
      } else {
        if (wakeLock) await wakeLock.release();
        wakeLock = null; wakeBtn.classList.remove('on');
        if (on) toast('Not supported by this browser');
      }
    } catch (e) { toast('Could not keep screen on'); }
  }
  wakeBtn.onclick = () => setWake(!wakeBtn.classList.contains('on'));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && wakeBtn.classList.contains('on')) setWake(true); });

  // ---------- service worker (offline + auto update) ----------
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW failed', e));
  }

  route();
})();
