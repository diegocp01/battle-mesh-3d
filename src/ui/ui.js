import { FACTION_MAX, T, TEAMS, UNITS, UNIT_COUNT, factionInfo } from '../shared/units.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const LAND = [
  ['raise', 'Raise', 'M4 30 L14 14 L20 21 L26 10 L36 30 Z M26 10 V3 M23 6 L26 3 L29 6', 'Pull hills up out of the valley.'], ['lower', 'Lower', 'M4 14 H11 C15 14 14 28 20 28 C26 28 25 14 29 14 H36 M20 4 V18 M17 15 L20 18 L23 15', 'Dig pits and ravines. Below the waterline they flood.'], ['level', 'Level', 'M4 22 H36 M8 15 H32 M20 29 V23 M4 29 H36', 'Flatten to the height where the stroke began.'],
  ['river', 'River', 'M12 4 C4 14 28 18 18 36 M22 4 C16 14 38 18 28 36', 'Carve a riverbed. Swimmers are slow and easy targets.'], ['forest', 'Forest', 'M14 5 L6 18 H10 L4 28 H24 L18 18 H22 Z M14 28 V36 M29 16 L24 26 H35 Z M29 26 V34', 'Plant trees. They slow armies down and burn well.'], ['rocks', 'Rocks', 'M4 30 L9 17 L18 13 L26 20 L29 30 Z M26 20 L32 18 L37 30 H29', 'Scatter boulders for cover.'],
  ['lava', 'Lava', 'M20 4 C22 12 31 16 31 26 C31 33 26 37 20 37 C14 37 9 33 9 26 C9 19 16 18 16 11 M20 37 C16 33 18 28 21 25 C22 29 26 31 24 36', 'Pour lava. Everyone routes around it, if they can.'], ['snow', 'Snow', 'M20 5 V35 M7 12 L33 28 M33 12 L7 28 M16 8 L20 12 L24 8 M16 32 L20 28 L24 32', 'Lay snow. Troops tire in it.'], ['clear', 'Clear', 'M8 30 L22 16 L30 24 L22 32 H10 Z M15 23 L23 31 M26 8 L34 16', 'Remove trees, rocks, lava, snow and scorch marks.'],
  ['meteor', 'Meteor', 'M25 24 A8 8 0 1 1 12 20 A8 8 0 0 1 25 24 M22 16 L36 3 M27 19 L37 11 M15 14 L25 4', 'Click to drop a meteor on both armies.'], ['bolt', 'Lightning', 'M23 3 L10 22 H19 L15 37 L31 16 H21 Z', 'Click to strike a point with lightning.'],
];
const LABELS = { elephant: 'Elephant', ant: 'Ants', spider: 'Spider', legion: 'Legionary', catapult: 'Catapult', ballista: 'Ballista', banner: 'Standard' };
const SPEEDS = [[0.1, '⅒×', 'Tenth speed'], [0.4, '⅖×', 'Slow motion'], [1, '1×', 'Normal speed'], [2, '2×', 'Double speed'], [4, '4×', 'Fast forward']];

export function buildUI({ S, A, battle, portraits, SCENARIOS, QUALITY }) {
  const ui = $('#ui'), hintEl = $('#hint'); let hintUntil = 0; const press = (b, on) => b.setAttribute('aria-pressed', on);
  $('#score').innerHTML = `<div id="bar">${Array.from({ length: FACTION_MAX }, () => '<i></i>').join('')}</div><div id="facs">${Array.from({ length: FACTION_MAX }, () => '<div class="fac" hidden><b>0</b><span></span><ul></ul></div>').join('')}</div>`;
  $('#palette').innerHTML = `<div class="row"><div class="tabs"><button data-tab="unit">Armies</button><button data-tab="land">Land</button></div><div class="tabs mode-tabs"><button data-mode="ffa" title="Free-for-All: each troop type acts as its own faction">Free-for-All</button><button data-mode="teams" title="Teams: group different troops under colored alliances (keys 1–4)">Teams</button></div><div class="teams" hidden>${TEAMS.map((t, i) => `<button data-team="${i}" style="--c:${t.color}" aria-label="${t.name} faction" title="${t.name} (${i + 1})"></button>`).join('')}</div><label class="sl">Spread<input id="size" type="range" min="2" max="30" step="0.5"></label><label class="sl" id="densL">Density<input id="dens" type="range" min="1" max="5" step="1"></label><button data-tool="line" title="Drag to deploy a battle line (L)">Line</button><button data-tool="rally" title="Click to place a faction rally flag (R)">Rally</button><button data-tool="erase" title="Erase units (X)">Erase</button><button id="undo" title="Undo last drop (Ctrl+Z)">Undo</button></div>
  <div class="cards" id="units">${UNITS.map((u, i) => `<button class="card" data-unit="${i}" aria-label="${u.name}"><span>${LABELS[u.key] || u.name}</span></button>`).join('')}</div><div class="cards t" id="land" hidden>${LAND.map(([k, n, p]) => `<button class="card" data-land="${k}"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="${p}"/></svg><span>${n}</span></button>`).join('')}</div>`;
  $$('#units .card').forEach((b, i) => portraits[i] && b.prepend(portraits[i]));
  $('#transport').innerHTML = `<button id="pause">Pause</button><div class="speeds">${SPEEDS.map(([v, l, n]) => `<button data-speed="${v}" aria-label="${n}" title="${n}">${l}</button>`).join('')}</div><div class="mini"><button id="reset" title="Put every army back where you placed it (Backspace)">Reset</button><button id="clear" title="Remove all units">Clear</button></div>`;
  $('#tools').innerHTML = `<button id="snd" title="Sound">Sound</button><button id="helpBtn" title="Controls" aria-expanded="false">Help</button>`;
  $('#menu').innerHTML = SCENARIOS.map((s, i) => `<button data-sc="${i}"><strong>${s.name}</strong><small>${s.text}</small></button>`).join('') + `<hr><button id="newWorld"><strong>New valley</strong><small>Generate fresh terrain and start from an empty field.</small></button><hr><div id="savedBox"><div class="saved-head"><strong>Saved battles</strong><div class="saved-acts"><button id="saveBattle" type="button" title="Save current battlefield to this browser">Save current</button><button id="shareBattle" type="button" title="Copy a shareable URL for this battlefield">Copy link</button></div></div><div id="savedList"></div></div>`;
  $('#help').innerHTML = `<dl><dt>Click</dt><dd>Drop 1 troop at the pointer</dd><dt>Hold click</dt><dd>Stream troops continuously from that spot</dd><dt>Free-for-All</dt><dd>Default: each troop type fights every other type</dd><dt>Teams (1–4)</dt><dd>Optional colored alliances for mixed-unit armies</dd><dt>L (Line)</dt><dd>Drag to deploy a battle rank (Spread sets depth)</dd><dt>R (Rally)</dt><dd>Plant or remove a rally banner for the active faction</dd><dt>Minimap</dt><dd>Click or drag to focus the battlefield view</dd><dt>Wheel / Pinch</dt><dd>Zoom in and out</dd><dt>Space</dt><dd>Pause or resume</dd><dt>, and .</dt><dd>Slower, faster</dd><dt>[ and ]</dt><dd>Spread / brush size</dd><dt>X</dt><dd>Erase units</dd><dt>Ctrl+Z</dt><dd>Undo last drop</dd><dt>Backspace</dt><dd>Reset armies</dd><dt>U</dt><dd>Hide interface</dd></dl><p id="qual"></p>`;
  const API = {
    hint(t, secs = 3) { if (!t) { hintEl.classList.add('quiet'); hintUntil = 0; return; } hintEl.textContent = t; hintEl.classList.remove('quiet'); hintUntil = performance.now() + secs * 1000; },
    banner(t, sub = '', summaryHtml = '') {
      const b = $('#banner');
      clearTimeout(API.bt);
      if (!t) { b.classList.remove('on', 'has-summary'); return; }
      b.textContent = t;
      const s = document.createElement('small');
      s.textContent = sub;
      b.append(s);
      if (summaryHtml) {
        const card = document.createElement('div');
        card.className = 'summary-card';
        card.innerHTML = summaryHtml + '<div class="sum-actions"><button id="dismissBanner">Dismiss</button><button id="rematch">Rematch</button></div>';
        b.append(card);
        b.classList.add('has-summary');
      } else {
        b.classList.remove('has-summary');
        API.bt = setTimeout(() => b.classList.remove('on'), 6500);
      }
      b.classList.add('on');
    },
    closeMenus() { $('#menu').hidden = $('#help').hidden = true; $('#menuBtn').setAttribute('aria-expanded', false); $('#helpBtn').setAttribute('aria-expanded', false); },
    pick(tool) { S.tool = S.tool === tool ? 'unit' : tool; API.sync(); API.hint(API.describe(), 5); },
    brush(d) { S.r = Math.min(30, Math.max(2, S.r + d * Math.max(1, S.r * 0.12))); API.sync(); },
    describe() {
      if (S.tool === 'land') return LAND.find((l) => l[0] === S.edit)[3];
      if (S.tool === 'erase') return 'Click or hold to remove units.';
      if (S.tool === 'line') return `Drag across the valley to deploy a battle line of ${UNITS[S.type].plural.toLowerCase()}. Spread sets row depth.`;
      if (S.tool === 'rally') return `Click to plant the ${factionInfo(S.ffa ? S.type : S.team, S.ffa).name} rally banner. Click near it again to remove.`;
      const u = UNITS[S.type]; return `${u.plural}, ${u.size}. ${u.tip}`;
    },
    sync() {
      const accent = S.ffa ? UNITS[S.type].color : TEAMS[S.team].color;
      document.documentElement.style.setProperty('--team', accent);
      $$('[data-tab]').forEach((b) => press(b, b.dataset.tab === (S.tool === 'land' ? 'land' : 'unit')));
      $$('[data-mode]').forEach((b) => press(b, b.dataset.mode === (S.ffa ? 'ffa' : 'teams')));
      $$('[data-team]').forEach((b) => press(b, +b.dataset.team === S.team));
      $$('[data-unit]').forEach((b) => press(b, (S.tool === 'unit' || S.tool === 'line') && +b.dataset.unit === S.type));
      $$('[data-land]').forEach((b) => press(b, S.tool === 'land' && b.dataset.land === S.edit));
      $$('[data-tool]').forEach((b) => press(b, b.dataset.tool === S.tool));
      $$('[data-speed]').forEach((b) => press(b, +b.dataset.speed === S.speed));
      $('#units').hidden = S.tool === 'land'; $('#land').hidden = S.tool !== 'land';
      $('.mode-tabs').hidden = S.tool === 'land';
      $('.teams').hidden = S.ffa || S.tool === 'land';
      $('#densL').style.visibility = S.tool === 'land' ? 'hidden' : '';
      $('#size').value = S.r; $('#dens').value = S.density;
      const p = $('#pause'); p.textContent = battle.paused ? 'Resume' : 'Pause'; p.classList.toggle('paused', !!battle.paused);
      const st = A.stats?.();
      if (st) $('#qual').innerHTML = `Renderer: ${st.backend}. Detail: ${['Auto', ...QUALITY.map((x) => x.name)].map((n, i) => `<button data-q="${i - 1}" aria-pressed="${st.auto ? i === 0 : i - 1 === st.level_i}">${n}</button>`).join('')}`;
    },
    renderSaves() {
      const list = $('#savedList');
      if (!list) return;
      const items = A.listSaves?.() || [];
      if (!items.length) {
        list.innerHTML = '<p class="saved-empty">No saved battles yet.</p>';
        return;
      }
      const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      list.innerHTML = items.map((s) => {
        const id = esc(s.id);
        const label = esc(s.name || s.label || 'Saved battle');
        const n = s.count ?? s.unitCount ?? s.units?.length;
        const ts = s.at ?? s.savedAt ?? s.ts ?? s.date;
        const meta = [
          n !== undefined ? `${Number(n).toLocaleString()} units` : '',
          ts ? new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '',
        ].filter(Boolean).join(' · ');
        return `<div class="saved-row"><button class="saved-load" type="button" data-load-save="${id}"><b>${label}</b>${meta ? `<small>${esc(meta)}</small>` : ''}</button><button class="saved-del" type="button" data-del-save="${id}" aria-label="Delete ${label}" title="Delete save">×</button></div>`;
      }).join('');
    },
    tick() {
      const st = battle.stats, c = st.count, ffa = !!battle.ffa, nFac = ffa ? FACTION_MAX : TEAMS.length;
      let sum = 0; for (let i = 0; i < nFac; i++) sum += c[i] || 0;
      const tot = Math.max(1, sum);
      const facs = $$('.fac'), bars = $$('#bar i');
      API.seen ||= [];
      for (let i = 0; i < FACTION_MAX; i++) {
        const f = facs[i], b = bars[i];
        const ci = i < nFac ? (c[i] || 0) : 0;
        const info = factionInfo(i, ffa);
        b.style.background = info.color;
        b.style.flexGrow = ci / tot;
        const vis = i < nFac && (ci > 0 || (A.live && API.seen[i]));
        if (ci > 0) API.seen[i] = true;
        const key = `${ffa ? 1 : 0}|${vis ? 1 : 0}|${ci}|${st.undead[i] || 0}|${st.kills?.[i] || 0}`;
        if (f.dataset.k === key) continue;
        f.dataset.k = key;
        f.hidden = !vis;
        if (!vis) continue;
        f.style.setProperty('--c', info.color);
        f.classList.toggle('dead', !ci);
        $('b', f).textContent = ci.toLocaleString();
        const turned = (st.undead[i] || 0) - (st.byType[i * UNIT_COUNT + T.ZOMBIE] || 0);
        const undTag = turned > 0 ? (ffa && i === T.ZOMBIE ? ` (+${turned.toLocaleString()} turned)` : `, ${st.undead[i].toLocaleString()} undead`) : '';
        $('span', f).textContent = info.name + undTag;
        $('ul', f).innerHTML = UNITS.map((u, t) => [u, st.byType[i * UNIT_COUNT + t] || 0]).filter((q) => q[1]).map(([u, n]) => `<li>${u.plural}<span style="color:inherit">${n.toLocaleString()}</span></li>`).join('') + (st.kills[i] ? `<li>Kills<span style="color:inherit">${st.kills[i].toLocaleString()}</span></li>` : '');
      }
      if (!A.engaged && sum === 0) API.seen = [];
      if (hintUntil && performance.now() > hintUntil) { hintUntil = 0; hintEl.classList.add('quiet'); }
    },
  };
  const s0 = A.scenario; A.scenario = (s, snap) => { s0(s, snap); API.hint(s.name + '. ' + s.text + ' Battle is live — click to drop 1 unit, hold to stream more.', 6); };
  ui.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.tab) S.tool = d.tab; else if (d.mode) { A.setMode(d.mode === 'ffa'); return; } else if (d.team) { S.team = +d.team; if (S.tool !== 'unit' && S.tool !== 'line' && S.tool !== 'rally') S.tool = 'unit'; } else if (d.unit) { if (S.tool !== 'line') S.tool = 'unit'; S.type = +d.unit; const u = UNITS[S.type]; if (S.r < u.r * 1.2) S.r = Math.ceil(u.r * 1.5); } else if (d.land) { S.tool = 'land'; S.edit = d.land; } else if (d.tool) { return API.pick(d.tool); } else if (d.speed) return A.speed(+d.speed); else if (d.sc) { API.closeMenus(); return A.scenario(SCENARIOS[+d.sc]); } else if (d.q !== undefined) return A.quality(+d.q);
    else if (b.id === 'pause') return A.pause(); else if (b.id === 'reset' || b.id === 'rematch') return A.reset(); else if (b.id === 'dismissBanner') return API.banner(''); else if (b.id === 'clear') { A.clear(); API.hint('Empty field. Click or hold to drop opposing armies — they fight immediately!', 5); return; } else if (b.id === 'undo') return A.undo(); else if (b.id === 'newWorld') { API.closeMenus(); return A.newWorld(); }
    else if (b.id === 'saveBattle') { A.saveBattle?.(); return; }
    else if (b.id === 'shareBattle') { A.shareBattle?.(); return; }
    else if (d.loadSave !== undefined) { API.closeMenus(); A.loadSaved?.(d.loadSave); return; }
    else if (d.delSave !== undefined) { A.deleteSaved?.(d.delSave); return; }
    else if (b.id === 'snd') return press(b, A.sound()); else if (b.id === 'menuBtn' || b.id === 'helpBtn') { const m = $(b.id === 'menuBtn' ? '#menu' : '#help'), h = m.hidden; API.closeMenus(); m.hidden = !h; b.setAttribute('aria-expanded', h); if (b.id === 'menuBtn' && h) API.renderSaves(); return; }
    API.sync(); API.hint(API.describe(), 6);
  });
  $('#size').addEventListener('input', (e) => { S.r = +e.target.value; }); $('#dens').addEventListener('input', (e) => { S.density = +e.target.value; }); $$('input[type=range]').forEach((i) => i.addEventListener('change', () => i.blur()));
  press($('#snd'), true);
  $$('[data-unit]').forEach((b) => { b.addEventListener('pointerenter', () => { const u = UNITS[+b.dataset.unit]; API.hint(`${u.plural}, ${u.size}. ${u.tip}`, 1e6); }); b.addEventListener('pointerleave', () => { hintUntil = 1; }); });
  API.sync(); API.renderSaves(); return API;
}
