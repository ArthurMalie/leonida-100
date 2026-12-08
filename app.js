/* Leonida 100% Tracker — app logic (vanilla JS, no build step) */
(() => {
  'use strict';

  const APP_VERSION = '1.1.3';
  const KEY = 'leonida100.progress.v1';
  const GUIDE = 'https://game-checklists.com/gta6/';
  const CAT = window.CATALOG;
  const LOC = window.LOCATIONS || {};
  const REGIONS = CAT.regions;
  const REGION_COLORS = ['#ff3d9a', '#2ee6d6', '#7ddc5a', '#ff9a3d', '#ffd23d', '#8b5cff', '#5aa9ff'];

  // ---------- catalog helpers ----------
  const TASKS = [];
  const TASK_BY_ID = {};
  CAT.groups.forEach(g => g.tasks.forEach(t => {
    t.group = g; TASKS.push(t); TASK_BY_ID[t.id] = t;
    const l = LOC[t.id];
    if (l && t.type === 'list') {
      t.loc = l;
      t.secs = l.sections.map(([name, page]) => ({ name, page, items: [] }));
      l.items.forEach((it, i) => t.secs[it[1]].items.push(i + 1));
    }
  }));

  // ---------- state ----------
  function freshState() {
    const s = window.STARTING_PROGRESS || {};
    return {
      v: 1,
      base: { ...(s.base || {}) },
      done: {},            // taskId -> { n: timestamp }
      money: { ...(s.money || {}) },
      single: { ...(s.single || {}) },
      totals: {},          // taskId -> custom total (tasks without a location list)
      meta: {},            // "taskId:n" -> { name, region, note }
      ingame: s.ingame ?? null,
      ingameAt: s.ingame != null ? new Date().toISOString() : null,
      ui: { filter: 'all', col: {} }
    };
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const s = JSON.parse(raw);
        for (const k of ['base', 'done', 'money', 'single', 'totals', 'meta']) s[k] = s[k] || {};
        s.ui = s.ui || { filter: 'all' }; s.ui.col = s.ui.col || {};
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
  const bySections = t => t.countMode === 'sections' && t.secs;
  // number of sub-items shown in the list
  const nItems = t => t.loc ? t.loc.items.length : (state.totals[t.id] ?? t.total);
  // how many exist in the game (for display)
  const mapTotal = t => t.type === 'list' ? (t.loc ? (bySections(t) ? t.secs.length : t.total) : nItems(t)) : req(t);
  const doneMap = t => state.done[t.id] || {};
  const checked = t => Object.keys(doneMap(t)).length;
  const secDone = (t, sec) => { const d = doneMap(t); return sec.items.filter(n => d[n]).length; };
  const fullSections = t => t.secs.filter(s => secDone(t, s) === s.items.length).length;
  const progressUnits = t => bySections(t) ? fullSections(t) : checked(t);
  function count(t) {
    if (t.type === 'single') return state.single[t.id] ? 1 : 0;
    if (t.type === 'money') return state.money[t.id] || 0;
    return (state.base[t.id] || 0) + progressUnits(t);
  }
  const ratio = t => Math.min(count(t) / req(t), 1);
  const isMet = t => count(t) >= req(t);
  const money = n => '$' + Math.round(n).toLocaleString('en-US');
  const fmt = (t, n) => t.type === 'money' ? money(n) : String(n);
  const unitWord = t => bySections(t) ? (t.id === 'card-sets' ? 'sets' : 'playlists') : '';

  // item info: name, section index, region index, marker, guide link
  function info(t, n) {
    const m = state.meta[`${t.id}:${n}`] || {};
    let name = '#' + n, sec = 0, region = -1, marker = 0, link = '';
    if (t.loc) {
      const it = t.loc.items[n - 1];
      if (it) {
        [name, sec, region, marker] = it;
        link = `${GUIDE}${t.loc.sections[sec][1]}-checklist/#${it[4]}`;
      }
    }
    if (m.region) region = REGIONS.indexOf(m.region);
    return { name: m.name || name, origName: name, custom: !!m.name, sec, region, marker, link, note: m.note || '' };
  }

  const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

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
      const left = Math.max(r - n, 0);
      const tot = `${mapTotal(t)}${t.totalKnown || t.loc ? '' : '?'} ${bySections(t) ? unitWord(t) : 'in game'}`;
      sub = met ? `Done · ${tot}` : `${left} to go · ${tot}`;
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
    const ingame = state.ingame != null ? Number(state.ingame).toFixed(1) + '%' : 'set';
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
        <span class="meta">${gm} / ${g.tasks.length}</span></div>${tasks.map(taskRow).join('')}</section>`;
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
      <div class="version">Leonida 100% · v${APP_VERSION} · locations from game-checklists.com · fan-made, not affiliated with Rockstar Games</div>`;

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
  let dFilter = 'all', dRegion = '', dQuery = '', lastTaskId = null;

  function renderTask(t) {
    if (lastTaskId !== t.id) { dFilter = 'all'; dRegion = ''; dQuery = ''; lastTaskId = t.id; }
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
      body = listShell(t);
    }

    view.innerHTML = `
      <a class="back" href="#/">‹ Back</a>
      <section class="detail-head">
        <div class="detail-group">${esc(t.group.name)}</div>
        <h1>${esc(t.name)}</h1>
        <div id="detailCounts"></div>
        <div class="bar"><i id="detailBar"></i></div>
        ${t.note ? `<p class="task-note">${esc(t.note)}</p>` : ''}
        ${t.type === 'list' ? `
        <button class="base-toggle" id="baseToggle" type="button" aria-expanded="false">
          <span>Done before tracking: <b id="baseInline"></b></span><span class="chev">▾</span></button>
        <div class="base-row" id="baseRow" hidden>
          <div class="lbl"><b>Done before tracking</b>Already done${bySections(t) ? ` (${unitWord(t)})` : ''}, not checked below</div>
          <div class="stepper"><button id="baseMinus" aria-label="minus">−</button><span id="baseVal"></span><button id="basePlus" aria-label="plus">+</button></div>
        </div>` : ''}
      </section>
      ${body}`;

    updateHead(t);

    if (t.type === 'single') {
      $('#singleBtn').onclick = () => { state.single[t.id] = !state.single[t.id]; save(); renderTask(t); };
    } else if (t.type === 'money') {
      $('#moneySet').onclick = () => { const v = parseInt($('#moneyIn').value, 10); if (!isNaN(v)) { state.money[t.id] = Math.max(0, v); save(); renderTask(t); toast('Saved'); } };
      view.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { state.money[t.id] = Math.max(0, count(t) + parseInt(b.dataset.add, 10)); save(); renderTask(t); });
    } else {
      renderItems(t);
      bindList(t);
    }
  }

  function updateHead(t) {
    const n = count(t), r = req(t), met = isMet(t);
    let meta = '';
    if (t.type === 'list') {
      const parts = [`<span>Required: <b>${r}</b></span>`];
      if (bySections(t)) parts.push(`<span>${t.id === 'card-sets' ? 'Sets' : 'Playlists'}: <b>${t.secs.length}</b> · items: <b>${nItems(t)}</b></span>`);
      else if (t.loc) parts.push(`<span>In game: <b>${t.total}</b>${t.total !== nItems(t) ? ` · listed: <b>${nItems(t)}</b>` : ''}</span>`);
      else parts.push(`<span>In game: <b>${nItems(t)}</b>${t.totalKnown ? '' : ' (unverified)'} <button class="linkish" id="editTotal">edit</button></span>`);
      parts.push(`<span>Checked below: <b>${checked(t)}</b></span>`);
      parts.push(`<button class="linkish" id="setCount">Set in-game count</button>`);
      meta = `<div class="detail-meta">${parts.join('')}</div>`;
    }
    const big = t.type === 'single' ? (met ? '✔' : '—') : `${fmt(t, n)} <span class="req">/ ${fmt(t, r)}</span>`;
    $('#detailCounts').innerHTML = `<div class="bignum ${met ? 'met' : ''}">${big}</div>${meta}`;
    const bar = $('#detailBar');
    bar.style.width = (ratio(t) * 100).toFixed(1) + '%';
    bar.style.background = met ? 'var(--teal)' : '';
    if (t.type !== 'list') return;
    $('#baseVal').textContent = state.base[t.id] || 0;
    $('#baseInline').textContent = state.base[t.id] || 0;
    const et = $('#editTotal');
    if (et) et.onclick = () => {
      const v = prompt(`How many "${t.name}" exist in the game?`, nItems(t));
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
      const u = progressUnits(t);
      state.base[t.id] = Math.max(0, k - u); save(); updateHead(t);
      if (k < u) toast('More are checked below than this count — uncheck some.');
    };
    // section counters
    if (t.secs) t.secs.forEach((s, si) => {
      const el = view.querySelector(`[data-sec-count="${si}"]`);
      if (el) { const d = secDone(t, s); el.textContent = `${d}/${s.items.length}`; el.classList.toggle('full', d === s.items.length); }
    });
  }

  function listShell(t) {
    let regionSel = '';
    if (t.loc) {
      const present = new Set();
      for (let n = 1; n <= nItems(t); n++) { const r = info(t, n).region; if (r >= 0) present.add(r); }
      if (present.size > 1) regionSel = `<select class="search region-sel" id="regionFilter" aria-label="Region">
        <option value="">All regions</option>${[...present].sort().map(i => `<option value="${i}" ${String(dRegion) === String(i) ? 'selected' : ''}>${esc(REGIONS[i])}</option>`).join('')}</select>`;
    }
    const searchBox = nItems(t) > 12 ? `<input class="search" id="dq" type="search" placeholder="Search ${t.loc ? 'by name' : '#'}…" value="${esc(dQuery)}">` : '';
    return `
      <div class="toolbar">
        <div class="chips">
          <button class="chip-btn ${dFilter === 'all' ? 'active' : ''}" data-df="all">All</button>
          <button class="chip-btn ${dFilter === 'todo' ? 'active' : ''}" data-df="todo">To do</button>
          <button class="chip-btn ${dFilter === 'done' ? 'active' : ''}" data-df="done">Checked</button>
        </div>
        ${searchBox}${regionSel}
      </div>
      <div id="itemsWrap"></div>
      <p class="hint">${t.loc ? 'Tap a row to check it. Tap <b>ⓘ</b> (or long-press) for details, the guide link, a custom name or a note.' : 'Tap to check / uncheck. <b>Long-press</b> to rename, set a region or add a note.'}</p>`;
  }

  function isCollapsed(t, si) {
    const c = state.ui.col[t.id];
    if (c && si in c) return c[si];
    return t.secs.length > 1 && nItems(t) > 60; // big lists start folded
  }

  function renderItems(t) {
    const d = doneMap(t);
    const q = dQuery.trim().toLowerCase();
    const filtering = !!q || dRegion !== '' || dFilter !== 'all';
    const pass = n => {
      const isDone = !!d[n];
      if (dFilter === 'todo' && isDone) return false;
      if (dFilter === 'done' && !isDone) return false;
      const i = info(t, n);
      if (dRegion !== '' && String(i.region) !== String(dRegion)) return false;
      if (q && !(i.name.toLowerCase().includes(q) || i.origName.toLowerCase().includes(q) || ('#' + n) === q || i.note.toLowerCase().includes(q))) return false;
      return true;
    };
    let html = '';
    if (t.secs) {
      t.secs.forEach((s, si) => {
        const shown = s.items.filter(pass);
        if (t.sortAlpha !== false) shown.sort((x, y) => collator.compare(info(t, x).name, info(t, y).name));
        if (!shown.length) return;
        const folded = !filtering && isCollapsed(t, si);
        const sd = secDone(t, s);
        html += `<button class="sec-head ${folded ? 'folded' : ''}" data-sec="${si}" type="button">
            <span class="chev">▾</span><span class="sec-name">${esc(s.name)}</span>
            <span class="sec-count ${sd === s.items.length ? 'full' : ''}" data-sec-count="${si}">${sd}/${s.items.length}</span></button>`;
        if (!folded) html += `<div class="rows">${shown.map(n => rowHtml(t, n, !!d[n])).join('')}</div>`;
      });
    } else {
      const shown = [];
      for (let n = 1; n <= nItems(t); n++) if (pass(n)) shown.push(n);
      if (shown.length) html = `<div class="grid">${shown.map(n => chipHtml(t, n, !!d[n])).join('')}</div>`;
    }
    if (!html) html = `<div class="empty">${dFilter === 'todo' ? 'All checked here. 🌴' : 'Nothing here.'}</div>`;
    $('#itemsWrap').innerHTML = html;
  }

  function regionDot(r) {
    return r >= 0 ? `<span class="rdot" style="background:${REGION_COLORS[r % REGION_COLORS.length]}"></span>` : '';
  }
  function rowHtml(t, n, isDone) {
    const i = info(t, n);
    const sub = [];
    if (i.region >= 0) sub.push(regionDot(i.region) + esc(REGIONS[i.region]));
    if (i.marker) sub.push('Map #' + i.marker);
    if (i.custom) sub.push(esc(i.origName));
    if (i.note) sub.push('✎ ' + esc(i.note.length > 40 ? i.note.slice(0, 40) + '…' : i.note));
    return `<div class="row ${isDone ? 'done' : ''}" data-n="${n}" role="checkbox" aria-checked="${isDone}">
      <span class="cb">${isDone ? '✔' : ''}</span>
      <span class="rtext"><span class="rname">${esc(i.name)}</span>${sub.length ? `<span class="rsub">${sub.join(' · ')}</span>` : ''}</span>
      <button class="info-btn" data-info="${n}" type="button" aria-label="Details">ⓘ</button></div>`;
  }
  function chipHtml(t, n, isDone) {
    const i = info(t, n);
    return `<div class="item ${isDone ? 'done' : ''} ${i.custom ? 'named' : ''}" data-n="${n}" role="checkbox" aria-checked="${isDone}">
      ${i.region >= 0 ? `<span class="dot" style="background:${REGION_COLORS[i.region % REGION_COLORS.length]}"></span>` : ''}
      ${i.note ? '<span class="note-mark">✎</span>' : ''}<span class="main">${esc(i.name)}</span></div>`;
  }

  function bindList(t) {
    view.querySelectorAll('[data-df]').forEach(b => b.onclick = () => { dFilter = b.dataset.df; renderTask(t); });
    const rf = $('#regionFilter');
    if (rf) rf.onchange = () => { dRegion = rf.value; renderItems(t); };
    const dq = $('#dq');
    if (dq) dq.oninput = () => { dQuery = dq.value; renderItems(t); };
    $('#baseToggle').onclick = () => {
      const row = $('#baseRow'), open = row.hidden;
      row.hidden = !open;
      $('#baseToggle').setAttribute('aria-expanded', String(open));
      $('#baseToggle').classList.toggle('open', open);
    };
    $('#baseMinus').onclick = () => { state.base[t.id] = Math.max(0, (state.base[t.id] || 0) - 1); save(); updateHead(t); };
    $('#basePlus').onclick = () => { state.base[t.id] = (state.base[t.id] || 0) + 1; save(); updateHead(t); };

    const wrap = $('#itemsWrap');
    let timer = null, sx = 0, sy = 0, target = null, longFired = false;
    const cancel = () => { clearTimeout(timer); timer = null; if (target) target.classList.remove('pressing'); };
    wrap.addEventListener('click', e => {
      const ib = e.target.closest('[data-info]');
      if (ib) { e.stopPropagation(); openItemDialog(t, +ib.dataset.info); return; }
      const sh = e.target.closest('[data-sec]');
      if (sh) {
        const si = +sh.dataset.sec;
        state.ui.col[t.id] = state.ui.col[t.id] || {};
        state.ui.col[t.id][si] = !sh.classList.contains('folded');
        save(); renderItems(t);
      }
    });
    wrap.addEventListener('pointerdown', e => {
      if (e.target.closest('[data-info]')) return;
      const el = e.target.closest('.item, .row'); if (!el) return;
      target = el; longFired = false; sx = e.clientX; sy = e.clientY;
      el.classList.add('pressing');
      timer = setTimeout(() => { longFired = true; el.classList.remove('pressing'); if (navigator.vibrate) navigator.vibrate(20); openItemDialog(t, +el.dataset.n); }, 480);
    });
    wrap.addEventListener('pointermove', e => { if (timer && (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10)) { cancel(); target = null; } });
    wrap.addEventListener('pointercancel', () => { cancel(); target = null; });
    wrap.addEventListener('pointerup', () => {
      const el = target; const wasTimer = !!timer; cancel(); target = null;
      if (!el || longFired || !wasTimer) return;
      toggleItem(t, +el.dataset.n);
    });
    wrap.addEventListener('contextmenu', e => e.preventDefault());
  }

  function paintItem(t, n) {
    const el = view.querySelector(`#itemsWrap [data-n="${n}"]`);
    if (!el) return;
    const isDone = !!doneMap(t)[n];
    el.classList.toggle('done', isDone);
    el.setAttribute('aria-checked', String(isDone));
    const cb = el.querySelector('.cb'); if (cb) cb.textContent = isDone ? '✔' : '';
  }

  function toggleItem(t, n) {
    const d = state.done[t.id] = state.done[t.id] || {};
    const wasMet = isMet(t);
    const i = info(t, n);
    const sec = t.secs ? t.secs[i.sec] : null;
    const wasFull = sec && secDone(t, sec) === sec.items.length;
    if (d[n]) {
      delete d[n]; save(); paintItem(t, n); updateHead(t);
      toast(`${i.name} unchecked`, 'Undo', () => { d[n] = Date.now(); save(); paintItem(t, n); updateHead(t); });
    } else {
      d[n] = Date.now(); save(); paintItem(t, n); updateHead(t);
      if (navigator.vibrate) navigator.vibrate(12);
      const nowFull = sec && secDone(t, sec) === sec.items.length;
      const base = state.base[t.id] || 0;
      if (!wasMet && isMet(t)) toast(`🎉 ${t.name}: requirement met!`, '', null, 4000);
      else if (bySections(t)) {
        if (nowFull && !wasFull) toast(`🎉 ${sec.name} complete · ${count(t)}/${req(t)} ${unitWord(t)}`, base > 0 ? 'Was already counted' : '', () => { state.base[t.id] = Math.max(0, base - 1); save(); updateHead(t); }, 5000);
        else toast(`${i.name} ✔ · ${secDone(t, sec)}/${sec.items.length} in ${sec.name}`);
      } else if (base > 0) {
        toast(`${i.name} ✔ · ${count(t)}/${req(t)}`, 'Was already counted', () => {
          state.base[t.id] = Math.max(0, (state.base[t.id] || 0) - 1); save(); updateHead(t);
          toast(`Moved from "done before tracking": ${count(t)}/${req(t)}`);
        }, 5000);
      } else toast(`${i.name} ✔ · ${count(t)}/${req(t)}`);
    }
    if (dFilter !== 'all') setTimeout(() => renderItems(t), 250);
  }

  // ---------- item dialog ----------
  const dlg = $('#itemDialog');
  let dlgCtx = null;
  $('#itemRegion').innerHTML = '<option value="">— default —</option>' + REGIONS.map(r => `<option>${esc(r)}</option>`).join('');
  function openItemDialog(t, n) {
    const key = `${t.id}:${n}`;
    const m = state.meta[key] || {};
    const i = info(t, n);
    dlgCtx = { t, n, key };
    $('#itemDialogTitle').textContent = i.origName;
    const facts = [];
    if (t.secs) facts.push(esc(t.secs[i.sec].name));
    const baseRegion = t.loc && t.loc.items[n - 1] ? t.loc.items[n - 1][2] : -1;
    if (baseRegion >= 0) facts.push(regionDot(baseRegion) + esc(REGIONS[baseRegion]));
    if (i.marker) facts.push('Map marker #' + i.marker);
    $('#itemFacts').innerHTML = facts.length ? facts.join(' · ') : '';
    const gl = $('#itemGuide');
    if (i.link) { gl.href = i.link; gl.hidden = false; } else gl.hidden = true;
    const isDone = !!doneMap(t)[n];
    const tb = $('#itemToggle');
    tb.textContent = isDone ? '✔ Checked — uncheck' : 'Mark as done';
    tb.className = 'btn wide ' + (isDone ? 'teal' : 'primary');
    tb.onclick = () => { dlg.close('toggle'); };
    $('#itemName').value = m.name || '';
    $('#itemName').placeholder = t.loc ? 'Optional' : 'e.g. Fleeca – Ocean Drive';
    $('#itemRegion').value = m.region || '';
    $('#itemNote').value = m.note || '';
    dlg.showModal();
  }
  dlg.addEventListener('close', () => {
    const ctx = dlgCtx; dlgCtx = null;
    if (!ctx) return;
    if (dlg.returnValue === 'save') {
      const name = $('#itemName').value.trim(), region = $('#itemRegion').value, note = $('#itemNote').value.trim();
      if (name || region || note) state.meta[ctx.key] = { name, region, note };
      else delete state.meta[ctx.key];
      save(); renderItems(ctx.t); updateHead(ctx.t);
    } else if (dlg.returnValue === 'toggle') {
      toggleItem(ctx.t, ctx.n);
    }
    dlg.returnValue = '';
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
          <input id="syncIngame" type="number" step="0.1" inputmode="decimal" value="${state.ingame ?? ''}" class="sync-ingame"></div>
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
        else { const u = progressUnits(t); state.base[t.id] = Math.max(0, v - u); if (v < u) warn.push(t.name); }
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
    const editable = TASKS.filter(t => t.type === 'list' && !t.loc);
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
      ${editable.length ? `<section class="panel">
        <h2>Totals</h2>
        <p>Tasks without a location list: how many exist in the game.</p>
        ${editable.map(t => `<div class="sync-row totals-row"><span class="n">${esc(t.name)}</span>
          <input type="number" inputmode="numeric" min="1" data-tot="${t.id}" value="${nItems(t)}"><span class="r">${t.totalKnown ? '' : '?'}</span></div>`).join('')}
        <div class="save-bar"><button class="btn primary wide" id="totSave">Save totals</button></div>
      </section>` : ''}
      <section class="panel">
        <h2>Sources</h2>
        <p>Location names, sections, regions and map marker numbers come from the free checklists at <a href="${GUIDE}" target="_blank" rel="noopener" style="color:var(--teal)">game-checklists.com</a>. The ⓘ button of each location opens its entry there (description and map).</p>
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
    const ts = $('#totSave');
    if (ts) ts.onclick = () => {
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
      s.ui = s.ui || { filter: 'all' }; s.ui.col = s.ui.col || {};
      for (const k of ['money', 'single', 'totals', 'meta']) s[k] = s[k] || {};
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
