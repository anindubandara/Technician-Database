/* Technician Database: app */
(function () {
'use strict';
const CFG = window.APP_CONFIG || {};
const DEMO = !CFG.API_URL;
const SKILLS = ['Machine Tuning', 'Aural Tuning', 'Upright Regulation', 'Grand Regulation', 'Voicing', 'Repair', 'Disklavier'];
const SHORT = { 'Machine Tuning': 'Machine', 'Aural Tuning': 'Aural', 'Upright Regulation': 'Upright reg.', 'Grand Regulation': 'Grand reg.', 'Voicing': 'Voicing', 'Repair': 'Repair', 'Disklavier': 'Disklavier' };
const LEVELS = ['Basic', 'Capable', 'Expert'];
const RANK = { '': 0, Basic: 1, Capable: 2, Expert: 3 };
const STATUSES = ['Active', 'Candidate', 'Check', 'Inactive', 'Archived'];
const TYPES = ['Course', 'Webinar', 'Seminar', 'Workshop', 'On-the-job', 'Exam'];
const RESULTS = ['Attended', 'Pass', 'Fail', 'In progress'];
const REGIONS = [
  ['GCC', ['UAE', 'Saudi Arabia', 'Qatar', 'Bahrain', 'Oman', 'Kuwait']],
  ['Levant & Iraq', ['Lebanon', 'Syria', 'Jordan', 'Iraq']],
  ['Iran', ['Iran']],
  ['North Africa', ['Egypt', 'Morocco', 'Algeria', 'Tunisia', 'Libya']],
  ['Sub-Saharan Africa', ['South Africa', 'Kenya', 'Nigeria', 'Mauritius', 'Ghana', 'Tanzania', 'Uganda', 'Ethiopia']],
  ['CIS & Caucasus', ['Uzbekistan', 'Kyrgyzstan', 'Kazakhstan', 'Tajikistan', 'Turkmenistan', 'Azerbaijan', 'Georgia', 'Armenia', 'Ukraine']],
];
const regionOf = c => (REGIONS.find(r => r[1].indexOf(c) >= 0) || ['Other'])[0];
const COLORS = ['#d4202c', '#1f6fb2', '#1f8a5b', '#b26b00', '#7b3fa0', '#00838f'];
const yearsSince = y => { const n = new Date().getFullYear() - Number(y); return n < 1 ? 'less than a year' : n + (n === 1 ? ' year' : ' years'); };
// Age is saved with the year it was true for (ages without a year are treated as 2026), and goes up by itself each year
function ageNow(t) {
  if (!t.age || !isFinite(Number(t.age))) return '';
  return String(Number(t.age) + Math.max(0, new Date().getFullYear() - (Number(t.ageYear) || 2026)));
}
function experienceYears(t) {
  if (t.serviceFrom) return String(Math.max(0, new Date().getFullYear() - Number(t.serviceFrom)));
  return t.experience || '';
}
function experienceText(t) {
  if (t.serviceFrom) return yearsSince(t.serviceFrom) + ' (since ' + t.serviceFrom + ')';
  if (t.experience) return t.experience + ' years (old record, add "Service from" to keep it current)';
  return '';
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// ------------------------------------------------------------------ state
const S = {
  token: null, user: null, data: null, d: null, loading: false, offline: false,
  find: { q: '', country: '', skill: '', min: 'Capable', status: 'Active', flag: '' },
  matrixMin: 'Capable', tripCountry: '', tripCity: '', dueCountry: '', trainQ: '',
};
try { const a = JSON.parse(localStorage.getItem('techdb-auth') || 'null'); if (a) { S.token = a.token; S.user = a.user; } } catch (e) {}
try { const f = JSON.parse(localStorage.getItem('techdb-find') || 'null'); if (f) Object.assign(S.find, f); } catch (e) {}

// ------------------------------------------------------------------ helpers
const $ = (sel, el) => (el || document).querySelector(sel);
const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const attr = esc;
const today = () => new Date().toISOString().slice(0, 10);
const can = role => ({ Viewer: 1, Editor: 2, Owner: 3 }[S.user && S.user.role] || 0) >= ({ Viewer: 1, Editor: 2, Owner: 3 }[role]);
function fmtDate(d, approx) {
  if (!d) return '';
  const [y, m, day] = d.split('-').map(Number);
  if (approx === 'Year only') return String(y);
  if (approx === 'Month only') return MONTHS[m - 1] + ' ' + y;
  return day + ' ' + MONTHS[m - 1] + ' ' + y;
}
function monthsSince(d) {
  if (!d) return null;
  const [y, m] = d.split('-').map(Number), n = new Date();
  return (n.getFullYear() - y) * 12 + (n.getMonth() + 1 - m);
}
function ago(d) {
  const m = monthsSince(d);
  if (m == null) return '';
  if (m < 1) return 'this month';
  if (m < 24) return m + (m === 1 ? ' month' : ' months') + ' ago';
  return Math.floor(m / 12) + ' years ago';
}
function daysSince(d) { return d ? Math.floor((Date.now() - new Date(d + 'T00:00:00').getTime()) / 864e5) : null; }
const initials = n => String(n || '?').replace(/^(mr|ms|mrs|dr)\.?\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const digits = s => String(s || '').replace(/[^\d]/g, '');
function toast(msg, kind) {
  const t = $('#toast'); t.textContent = msg; t.className = 'show ' + (kind || '');
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.className = ''; }, kind === 'err' ? 6000 : 3200);
}
async function copyText(s) {
  try { await navigator.clipboard.writeText(s); toast('Copied'); }
  catch (e) { const ta = document.createElement('textarea'); ta.value = s; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('Copied'); }
}
function avatar(t, cls) {
  return t.photo ? `<img class="av ${cls || ''}" src="${attr(t.photo)}" alt="">` : `<span class="av ini ${cls || ''}">${esc(initials(t.name))}</span>`;
}
const opt = (v, cur, label) => `<option value="${attr(v)}"${v === cur ? ' selected' : ''}>${esc(label == null ? v : label)}</option>`;

// ------------------------------------------------------------------ server
async function api(action, body) {
  if (DEMO) return Demo.api(action, body || {});
  let res;
  try {
    res = await fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({}, body, { action, token: S.token })) });
  } catch (e) { throw new Error('No connection to the server. Check your internet and try again.'); }
  let j;
  try { j = await res.json(); } catch (e) { throw new Error('The server sent an unexpected reply. Check the Web app URL in config.js.'); }
  if (!j.ok) {
    if (j.code === 'AUTH' && action !== 'login') { signOut(true); }
    throw new Error(j.error || 'Something went wrong.');
  }
  return j;
}

async function load(quiet) {
  S.loading = true; if (!quiet) render();
  try {
    const j = await api('load');
    S.data = { technicians: j.technicians, trainings: j.trainings, repair: j.repair || { connected: false }, settings: j.settings, sheetUrl: j.sheetUrl, at: j.generatedAt };
    if (j.me) { S.user = j.me; saveAuth(); }
    const upd = j.repair && j.repair.updatedByTechs;
    if (upd && upd.length) setTimeout(() => toast(upd.length === 1 ? upd[0] + ' updated their contact details' : upd.length + ' technicians updated their contact details: ' + upd.slice(0, 4).join(', ') + (upd.length > 4 ? '…' : '')), 600);
    S.offline = false;
    try {
      const lite = Object.assign({}, S.data, { technicians: S.data.technicians.map(t => Object.assign({}, t, { photo: '' })) });
      localStorage.setItem('techdb-cache', JSON.stringify(lite));
    } catch (e) {}
  } catch (e) {
    if (!S.data) { try { S.data = JSON.parse(localStorage.getItem('techdb-cache') || 'null'); } catch (x) {} }
    if (S.data) { S.offline = true; toast('Offline: showing data from ' + new Date(S.data.at).toLocaleString(), 'err'); }
    else if (S.token) toast(e.message, 'err');
  }
  S.loading = false; derive(); render();
}
function saveAuth() { try { localStorage.setItem('techdb-auth', JSON.stringify({ token: S.token, user: S.user })); } catch (e) {} }
function signOut(expired) {
  if (!expired && S.token && !DEMO) api('logout').catch(() => {});
  S.token = null; S.user = null; S.data = null; S.d = null;
  try { localStorage.removeItem('techdb-auth'); localStorage.removeItem('techdb-cache'); } catch (e) {}
  if (expired) toast('Please log in again.', 'err');
  location.hash = '#/'; render();
}

// ------------------------------------------------------------------ derived data
function derive() {
  if (!S.data) { S.d = null; return; }
  const due = (S.data.settings && S.data.settings.dueMonths) || 24, idle = (S.data.settings && S.data.settings.idleDays) || 120;
  const rep = S.data.repair || {};
  const byTech = {};
  S.data.trainings.forEach(t => { (byTech[t.techId] = byTech[t.techId] || []).push(t); });
  Object.values(byTech).forEach(l => l.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.id || '').localeCompare(a.id || '')));
  const techs = S.data.technicians.map(t => {
    const tr = byTech[t.id] || [];
    const last = tr[0] || null;
    const stats = t.repairId && rep.connected ? (rep.stats || {})[t.repairId.toUpperCase()] || { reports: 0 } : null;
    const flags = [];
    const live = t.status === 'Active' || t.status === 'Candidate';
    if (live && !last) flags.push({ k: 'never', label: 'Never trained', cls: 'red' });
    else if (live && monthsSince(last.date) > due) flags.push({ k: 'overdue', label: 'Due: last trained ' + fmtDate(last.date, last.approx), cls: 'amber' });
    if (t.status === 'Check') flags.push({ k: 'check', label: 'Details need checking', cls: 'grey' });
    if (last && last.result === 'Fail') flags.push({ k: 'failed', label: 'Failed last training', cls: 'red' });
    if (stats && live) {
      if (!stats.reports) flags.push({ k: 'idle', label: 'No service reports yet', cls: 'grey' });
      else if (daysSince(stats.last) > idle) flags.push({ k: 'idle', label: 'No service report since ' + fmtDate(stats.last), cls: 'grey' });
      if (stats.reports >= 5 && stats.reRepairs / stats.reports >= 0.15) flags.push({ k: 'rerepair', label: stats.reRepairs + ' re-repairs in ' + stats.reports + ' reports', cls: 'red' });
    }
    const lv = s => RANK[t.skills[s] || ''];
    // tuning (machine or aural) → upright regulation → aural tuning → grand regulation → voicing → repair
    const next = lv('Machine Tuning') < 2 && lv('Aural Tuning') < 2 ? 'Machine Tuning'
      : ['Upright Regulation', 'Aural Tuning', 'Grand Regulation', 'Voicing', 'Repair'].find(s => lv(s) < 2) || '';
    return Object.assign({}, t, { trainings: tr, last, flags, next, stats, region: regionOf(t.country) });
  });
  const map = {}; techs.forEach(t => { map[t.id] = t; });
  const countries = Array.from(new Set(techs.map(t => t.country).filter(Boolean))).sort();
  const courses = Array.from(new Set(S.data.trainings.map(t => t.course).filter(Boolean))).sort();
  S.d = { techs, map, countries, courses, due };
}

// ------------------------------------------------------------------ routing + render
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
function route() { return (location.hash.replace(/^#\/?/, '') || '').split('/').map(decodeURIComponent); }

function render() {
  const app = $('#app');
  if (!S.token) { app.innerHTML = loginView(); return; }
  if (!S.d) { app.innerHTML = shell('', `<div class="empty">${S.loading ? '<div class="spin"></div>Loading the database…' : 'Could not load the data. <button class="btn" data-act="reload">Try again</button>'}</div>`); return; }
  const [page, arg] = route();
  let body = '', tab = page || 'find';
  if (!page || page === 'find') body = findView();
  else if (page === 'tech') { body = techView(arg); tab = 'find'; }
  else if (page === 'matrix') body = matrixView();
  else if (page === 'trip') body = tripView(arg);
  else if (page === 'due') body = dueView();
  else if (page === 'trainings') body = trainingsView();
  else if (page === 'links') { body = linksView(); tab = ''; }
  else body = findView();
  const keepFocus = document.activeElement && document.activeElement.id;
  const caret = document.activeElement && document.activeElement.selectionStart;
  app.innerHTML = shell(tab, body);
  if (keepFocus) { const el = document.getElementById(keepFocus); if (el) { el.focus(); try { el.setSelectionRange(caret, caret); } catch (e) {} } }
}

function shell(tab, body) {
  const nav = [['find', 'Find', '⌕'], ['matrix', 'Skills map', '▦'], ['trip', 'Trip plan', '✈'], ['due', 'Due', '⚑'], ['trainings', 'Trainings', '✎']];
  const dueN = S.d ? S.d.techs.filter(t => t.flags.some(f => f.k === 'overdue' || f.k === 'never')).length : 0;
  return `<header class="top">
    <a class="brand" href="#/"><img src="icons/icon-192.png" alt=""><span>${esc(CFG.APP_NAME || 'Technician Database')}</span>${DEMO ? '<em class="demo">Demo</em>' : ''}</a>
    <nav class="tabs">${nav.map(n => `<a href="#/${n[0]}" class="${tab === n[0] ? 'on' : ''}"><i>${n[2]}</i>${n[1]}${n[0] === 'due' && dueN ? `<b class="cnt">${dueN}</b>` : ''}</a>`).join('')}</nav>
    <div class="menu">
      <button class="iconbtn" data-act="menu" aria-label="Menu">☰</button>
      <div class="drop" id="drop" hidden>
        <div class="who">${esc(S.user ? S.user.name : '')}<small>${esc(S.user ? S.user.role : '')}${S.offline ? ' · offline' : ''}</small></div>
        <button data-act="reload">↻ Refresh data</button>
        <button data-act="export">⤓ Download database</button>
        ${can('Owner') ? '<a href="#/links">⇄ Service reports link</a>' : ''}
        ${S.data && S.data.sheetUrl ? `<a href="${attr(S.data.sheetUrl)}" target="_blank" rel="noopener">▤ Open Google Sheet</a>` : ''}
        <button data-act="logout">⎋ Log out</button>
      </div>
    </div>
  </header>
  ${S.loading ? '<div class="bar"></div>' : ''}
  <main>${body}</main>`;
}

// ------------------------------------------------------------------ login
function loginView() {
  return `<div class="login"><form id="loginForm" class="card">
    <img src="icons/icon-192.png" alt="" class="logo">
    <h1>${esc(CFG.APP_NAME || 'Technician Database')}</h1>
    <p class="muted">Yamaha Music Gulf · piano technician network</p>
    ${DEMO ? '<p class="note">Demo mode: made-up data. Username <b>demo</b>, password <b>demo</b>.</p>' : ''}
    <label class="f">Username<input id="lu" autocomplete="username" autocapitalize="none" required></label>
    <label class="f">Password<input id="lp" type="password" autocomplete="current-password" required></label>
    <button class="btn primary wide" type="submit">Log in</button>
    <p class="err" id="lerr"></p>
  </form></div>`;
}

// ------------------------------------------------------------------ find
function filtered() {
  const f = S.find, q = f.q.trim().toLowerCase();
  let list = S.d.techs.filter(t => {
    if (f.status === 'Active' && !(t.status === 'Active' || t.status === 'Candidate')) return false;
    if (f.status && f.status !== 'Active' && f.status !== 'all' && t.status !== f.status) return false;
    if (!f.status && t.status === 'Archived') return false;
    if (f.country && t.country !== f.country) return false;
    if (f.skill && RANK[t.skills[f.skill] || ''] < RANK[f.min || 'Basic']) return false;
    if (f.flag && !t.flags.some(x => x.k === f.flag || (f.flag === 'due' && (x.k === 'overdue' || x.k === 'never')))) return false;
    if (q) {
      const hay = [t.name, t.company, t.city, t.country, t.position, t.notes, t.repairId, t.languages, t.id].join(' ').toLowerCase();
      if (!q.split(/\s+/).every(w => hay.indexOf(w) >= 0)) return false;
    }
    return true;
  });
  list.sort((a, b) => {
    if (f.skill) { const d = RANK[b.skills[f.skill] || ''] - RANK[a.skills[f.skill] || '']; if (d) return d; }
    if (f.skill || f.country) { const d = ((b.last && b.last.date) || '').localeCompare((a.last && a.last.date) || ''); if (d) return d; }
    return (a.country || '~').localeCompare(b.country || '~') || a.name.localeCompare(b.name);
  });
  return list;
}

function findView() {
  const f = S.find, list = filtered();
  const counts = {}; S.d.techs.filter(t => t.status !== 'Archived').forEach(t => { counts[t.country] = (counts[t.country] || 0) + 1; });
  return `<section class="find">
    <div class="filters card ${S.showFilters ? 'open' : ''}">
      <div class="search"><input id="fq" type="search" placeholder="Search name, company, city…" value="${attr(f.q)}" autocomplete="off">
        <button class="btn ftoggle" data-act="togglefilters" aria-expanded="${S.showFilters ? 'true' : 'false'}">Filters${(() => { const n = ['country', 'skill', 'flag'].filter(k => f[k]).length + (f.status !== 'Active' ? 1 : 0); return n ? ` <b class="cnt">${n}</b>` : ''; })()}</button></div>
      <div class="frow">
        <label>Country<select data-f="country"><option value="">All countries</option>${S.d.countries.map(c => opt(c, f.country, c + ' (' + (counts[c] || 0) + ')')).join('')}</select></label>
        <label>Can do<select data-f="skill"><option value="">Any skill</option>${SKILLS.map(s => opt(s, f.skill)).join('')}</select></label>
        <label>Level<select data-f="min">${opt('Basic', f.min, 'Basic or better')}${opt('Capable', f.min, 'Capable or better')}${opt('Expert', f.min, 'Expert')}</select></label>
        <label>Status<select data-f="status">${opt('Active', f.status, 'Active & candidates')}${opt('', f.status, 'All except archived')}${STATUSES.filter(s => s !== 'Active').map(s => opt(s, f.status)).join('')}${opt('all', f.status, 'Everything')}</select></label>
        <label>Flag<select data-f="flag">${opt('', f.flag, 'Any')}${opt('due', f.flag, 'Due for training')}${opt('check', f.flag, 'Needs checking')}${opt('idle', f.flag, 'No recent reports')}${opt('failed', f.flag, 'Failed last training')}</select></label>
      </div>
    </div>
    <div class="listhead"><span>${list.length} technician${list.length === 1 ? '' : 's'}</span>
      <span><button class="btn" data-act="export">⤓ Download</button>${(f.q || f.country || f.skill || f.flag || f.status !== 'Active') ? '<button class="link" data-act="clearfind">Clear filters</button>' : ''}
      ${can('Editor') ? '<button class="btn primary" data-act="newtech">+ Add technician</button>' : ''}</span></div>
    <div class="list">${list.map(card).join('') || '<div class="empty">No one matches. Try fewer filters.</div>'}</div>
  </section>`;
}

function skillChips(t, only) {
  return SKILLS.filter(s => t.skills[s] && (!only || s === only)).map(s => `<span class="chip lv${RANK[t.skills[s]]}" title="${attr(s + ': ' + t.skills[s])}">${esc(SHORT[s])}<small>${esc(t.skills[s][0])}</small></span>`).join('');
}
function contactBtns(t) {
  const wa = digits(t.whatsapp || t.phone);
  return (t.phone ? `<a class="cbtn" href="tel:${attr(t.phone.replace(/[^\d+]/g, ''))}" title="Call ${attr(t.phone)}">☏</a>` : '') +
    (wa ? `<a class="cbtn wa" href="https://wa.me/${wa}" target="_blank" rel="noopener" title="WhatsApp">✆</a>` : '') +
    (t.email ? `<a class="cbtn" href="mailto:${attr(t.email)}" title="${attr(t.email)}">✉</a>` : '');
}
function card(t) {
  return `<div class="tcard" data-go="#/tech/${attr(t.id)}" tabindex="0" role="link">
    ${avatar(t)}
    <div class="tmain">
      <div class="tname">${esc(t.name)} ${t.status !== 'Active' ? `<span class="st st-${attr(t.status)}">${esc(t.status)}</span>` : ''}</div>
      <div class="tsub">${esc([t.company, t.city, t.country].filter(Boolean).join(' · ') || '—')}</div>
      <div class="chips">${skillChips(t) || '<span class="muted small">No skills recorded</span>'}</div>
    </div>
    <div class="tside">
      <div class="small muted">${t.last ? 'Trained ' + esc(fmtDate(t.last.date, t.last.approx)) : 'No training'}</div>
      <div class="flags">${t.flags.slice(0, 2).map(x => `<span class="flag ${x.cls}">${esc(x.label)}</span>`).join('')}</div>
      <div class="contacts">${contactBtns(t)}</div>
    </div>
  </div>`;
}

// ------------------------------------------------------------------ technician profile
function techView(id) {
  const t = S.d.map[id];
  if (!t) return `<div class="empty">Technician not found. <a href="#/">Back</a></div>`;
  const rep = S.data.repair || {};
  const facts = [['Company', t.company], ['Position', t.position], ['Employment', t.employment], ['City', t.city], ['Country', t.country],
    ['Experience', experienceText(t)], ['Age', ageNow(t)], ['Languages', t.languages], ['Phone', t.phone], ['WhatsApp', t.whatsapp], ['Email', t.email]]
    .filter(x => x[1]);
  const withReadings = t.trainings.filter(x => x.readings);
  return `<section class="profile">
    <a class="back" href="#/">← All technicians</a>
    <div class="card phead">
      ${avatar(t, 'big')}
      <div class="pinfo">
        <h1>${esc(t.name)} <span class="st st-${attr(t.status)}">${esc(t.status)}</span></h1>
        <div class="tsub">${esc([t.position, t.company].filter(Boolean).join(', '))}</div>
        <div class="tsub">${esc([t.city, t.country].filter(Boolean).join(', '))}${t.country ? ` · <span class="muted">${esc(t.region)}</span>` : ''}</div>
        <div class="contacts big">${contactBtns(t) || '<span class="muted small">No contact details yet</span>'}</div>
      </div>
      <div class="pact">
        ${can('Editor') ? `<button class="btn" data-act="edittech" data-id="${attr(t.id)}">Edit</button><button class="btn primary" data-act="newtraining" data-id="${attr(t.id)}">+ Training</button>` : ''}
      </div>
    </div>
    ${t.flags.length || t.next ? `<div class="card flagbox">${t.flags.map(x => `<span class="flag ${x.cls}">${esc(x.label)}</span>`).join('')}
      ${t.next && t.status !== 'Inactive' && t.status !== 'Archived' ? `<div class="next">Suggested next training: <b>${esc(t.next)}</b></div>` : ''}</div>` : ''}
    <div class="grid2">
      <div class="card"><h2>Skills</h2>
        <div class="skillgrid">${SKILLS.map(s => `<div class="sk"><span>${esc(s)}</span><span class="lvl lv${RANK[t.skills[s] || '']}">${esc(t.skills[s] || '—')}</span></div>`).join('')}</div>
      </div>
      <div class="card"><h2>Details</h2>
        <dl class="facts">${facts.map(f => `<dt>${esc(f[0])}</dt><dd>${esc(f[1])}</dd>`).join('') || '<p class="muted">No details yet.</p>'}</dl>
      </div>
    </div>
    ${t.notes ? `<div class="card"><h2>Notes</h2><p class="pre">${esc(t.notes)}</p>${t.source ? `<p class="small muted">Old report: ${esc(t.source)}</p>` : ''}</div>` : ''}
    ${repairBlock(t, rep)}
    <div class="card"><div class="h2row"><h2>Training history</h2>${can('Editor') ? `<button class="btn small" data-act="newtraining" data-id="${attr(t.id)}">+ Add</button>` : ''}</div>
      ${t.trainings.length ? `<ol class="timeline">${t.trainings.map(tr => trainingItem(tr)).join('')}</ol>` : '<p class="muted">No trainings recorded.</p>'}
    </div>
    ${withReadings.length ? compareBlock(t, withReadings) : ''}
    <p class="small muted center">ID ${esc(t.id)}${t.updatedAt ? ' · updated ' + esc(t.updatedAt) + (t.updatedBy ? ' by ' + esc(t.updatedBy) : '') : ''}</p>
  </section>`;
}

function trainingItem(tr) {
  const scores = [tr.aural && 'Aural ' + tr.aural + '/85', tr.graph && 'Graph ' + tr.graph + '/15', tr.total && 'Total ' + tr.total + '/100'].filter(Boolean).join(' · ');
  return `<li class="tl ${tr.result === 'Fail' ? 'fail' : tr.result === 'Pass' ? 'pass' : ''}">
    <div class="tldate">${esc(fmtDate(tr.date, tr.approx))}${tr.endDate && tr.endDate !== tr.date ? `<small>to ${esc(fmtDate(tr.endDate))}</small>` : ''}</div>
    <div class="tlbody">
      <div class="tlhead"><b>${esc(tr.course)}</b>${tr.level ? ` <span class="pill">${esc(tr.level)}</span>` : ''} <span class="pill ghost">${esc(tr.type || '')}</span>
        ${tr.result ? `<span class="res r-${attr(tr.result.replace(/\s/g, ''))}">${esc(tr.result)}</span>` : ''}</div>
      <div class="small muted">${esc([tr.location, tr.trainer && 'Trainer: ' + tr.trainer, tr.model && 'Piano: ' + tr.model].filter(Boolean).join(' · '))}</div>
      ${scores ? `<div class="scores">${esc(scores)}</div>` : ''}
      ${tr.notes ? `<div class="small pre">${esc(tr.notes)}</div>` : ''}
      <div class="tlact">
        ${tr.reportFile ? `<button class="link" data-act="viewfile" data-id="${attr(tr.id)}" data-kind="report">📄 Report file</button>` : ''}
        ${tr.graphFile ? `<button class="link" data-act="viewfile" data-id="${attr(tr.id)}" data-kind="graph">📈 Graph file</button>` : ''}
        ${tr.link ? `<a class="link" href="${attr(tr.link)}" target="_blank" rel="noopener">Report link</a>` : ''}
        <button class="link" data-act="cert" data-id="${attr(tr.id)}">Certificate${tr.certNo ? ' (' + esc(tr.certNo) + ')' : ''}</button>
        ${can('Editor') ? `<button class="link" data-act="report" data-id="${attr(tr.id)}">Training report${tr.report ? ' ✓' : ''}</button>` : ''}
        ${can('Editor') ? `<button class="link" data-act="edittraining" data-id="${attr(tr.id)}">Edit</button>` : ''}
      </div>
    </div>
  </li>`;
}

function compareBlock(t, list) {
  const sel = S.compare && S.compare.techId === t.id ? S.compare.ids : list.slice(0, 2).map(x => x.id);
  const chosen = list.filter(x => sel.indexOf(x.id) >= 0).slice(0, COLORS.length);
  const series = chosen.map((x, i) => ({ raw: PTA1.unpack(x.readings), label: fmtDate(x.date, x.approx) + ' ' + x.course, color: COLORS[i] })).filter(s => s.raw);
  const rows = list.slice().reverse().map(x => { const c = PTA1.compute(PTA1.unpack(x.readings) || []); return { x, c }; });
  return `<div class="card"><h2>PT-A1 tuning graphs</h2>
    <p class="small muted">Readings shifted so A37 = −1, compared with the reference curve (dashed). Tick sessions to compare them.</p>
    <div class="cmpsel">${list.map(x => { const i = chosen.indexOf(x); return `<label class="cmp"><input type="checkbox" data-cmp="${attr(x.id)}" data-tech="${attr(t.id)}"${i >= 0 ? ' checked' : ''}><span class="sw" style="background:${i >= 0 ? COLORS[i] : '#ccd'}"></span>${esc(fmtDate(x.date, x.approx))} · ${esc(x.course)}</label>`; }).join('')}</div>
    ${series.length ? PTA1.svg(series) : '<p class="muted">Tick a session to show its graph.</p>'}
    <table class="tbl small"><thead><tr><th>Date</th><th>Course</th><th>Avg. deviation</th><th>Worst key</th><th>Keys off &gt;3¢</th><th>Graph score</th><th>Total</th></tr></thead>
    <tbody>${rows.map(r => `<tr><td>${esc(fmtDate(r.x.date, r.x.approx))}</td><td>${esc(r.x.course)}</td><td>${r.c.avg == null ? '—' : r.c.avg.toFixed(2) + '¢'}</td><td>${esc(r.c.maxK)} ${r.c.maxK ? '(' + r.c.max.toFixed(1) + '¢)' : ''}</td><td>${r.c.bad}</td><td>${esc(r.x.graph || (r.c.score != null ? r.c.score : '—'))}/15</td><td>${esc(r.x.total || '—')}</td></tr>`).join('')}</tbody></table>
  </div>`;
}

function repairBlock(t, rep) {
  const owner = can('Owner');
  if (!t.repairId) {
    if (!rep.connected) return '';
    return `<div class="card"><h2>Piano Service Reports app</h2>
      <p class="muted">Not linked to a login in the service reports app.</p>
      ${owner ? `<div class="btnrow"><button class="btn primary" data-act="giveaccess" data-id="${attr(t.id)}">Create a service reports login</button><button class="btn" data-act="edittech" data-id="${attr(t.id)}">Link an existing login</button></div>` : ''}
    </div>`;
  }
  const s = t.stats;
  let body = '';
  if (!rep.connected) body = '<p class="muted small">The service reports sheet is not connected, so activity cannot be shown.</p>';
  else if (!s || !s.reports) body = '<p class="muted">No service reports from this technician yet.</p>';
  else {
    const months = []; const n = new Date();
    for (let i = 11; i >= 0; i--) { const d = new Date(n.getFullYear(), n.getMonth() - i, 1); months.push(d.toISOString().slice(0, 7)); }
    const mx = Math.max(1, ...months.map(m => (s.months || {})[m] || 0));
    const services = Object.entries(s.services || {}).sort((a, b) => b[1] - a[1]);
    const models = Object.entries(s.models || {}).sort((a, b) => b[1] - a[1]).slice(0, 4);
    body = `<div class="stats">
        <div><b>${s.reports}</b><span>reports</span></div>
        <div><b>${esc(fmtDate(s.last))}</b><span>last report</span></div>
        <div><b>${s.reRepairs || 0}</b><span>re-repairs</span></div>
        <div><b>${esc(fmtDate(s.first))}</b><span>first report</span></div>
      </div>
      <div class="spark" title="Reports per month, last 12 months">${months.map(m => `<i style="height:${Math.round(((s.months || {})[m] || 0) / mx * 100)}%" title="${m}: ${(s.months || {})[m] || 0}"></i>`).join('')}</div>
      <div class="small muted">Reports per month, last 12 months</div>
      <div class="grid2 tight">
        <div><h3>Work done</h3>${services.map(x => `<div class="kv"><span>${esc(x[0])}</span><b>${x[1]}</b></div>`).join('')}</div>
        <div><h3>Most serviced models</h3>${models.map(x => `<div class="kv"><span>${esc(x[0])}</span><b>${x[1]}</b></div>`).join('')}</div>
      </div>
      <h3>Latest reports</h3>
      <ul class="recent">${(s.recent || []).map(r => `<li><b>${esc(fmtDate(r.date))}</b> ${esc(r.model)} · ${esc(r.services)}${r.re ? ' <span class="flag red">re-repair</span>' : ''}${r.comments ? `<div class="small muted">${esc(r.comments)}</div>` : ''}</li>`).join('')}</ul>`;
  }
  return `<div class="card"><div class="h2row"><h2>Piano Service Reports app</h2><span class="pill">Login ID ${esc(t.repairId)}</span></div>
    ${owner && rep.connected ? `<div class="btnrow"><button class="btn small" data-act="showpin" data-id="${attr(t.id)}">Show PIN &amp; login message</button></div>` : ''}
    ${body}</div>`;
}

// ------------------------------------------------------------------ skills map
function matrixView() {
  const min = S.matrixMin, live = S.d.techs.filter(t => t.status === 'Active' || t.status === 'Candidate');
  const byC = {}; live.forEach(t => { (byC[t.country || 'Unknown'] = byC[t.country || 'Unknown'] || []).push(t); });
  const regions = {}; Object.keys(byC).forEach(c => { const r = c === 'Unknown' ? 'Other' : regionOf(c); (regions[r] = regions[r] || []).push(c); });
  const order = REGIONS.map(r => r[0]).concat(['Other']).filter(r => regions[r]);
  const cell = (list, s, c) => {
    const good = list.filter(t => RANK[t.skills[s] || ''] >= RANK[min]).length, basic = min !== 'Basic' ? list.filter(t => RANK[t.skills[s] || ''] === 1).length : 0;
    return `<td class="mc ${good ? (good >= 3 ? 'g3' : good === 2 ? 'g2' : 'g1') : 'g0'}"><a href="#/" data-act="gofind" data-country="${attr(c)}" data-skill="${attr(s)}">${good || '0'}${basic ? `<small>+${basic}</small>` : ''}</a></td>`;
  };
  const gaps = [];
  Object.keys(byC).forEach(c => SKILLS.slice(0, 5).forEach(s => { if (!byC[c].some(t => RANK[t.skills[s] || ''] >= 2)) gaps.push([c, s]); }));
  return `<section>
    <div class="h2row"><h1>Skills map</h1>
      <label class="inline">Count technicians at <select id="mmin">${opt('Basic', min, 'any level')}${opt('Capable', min, 'Capable or better')}${opt('Expert', min, 'Expert')}</select></label></div>
    <p class="muted small">Active technicians and candidates per country. Red means nobody${min !== 'Basic' ? ' at that level' : ''}. <small>+n</small> = more at Basic level. Tap a number to see who.</p>
    <div class="card scroll"><table class="matrix">
      <thead><tr><th>Country</th><th>Techs</th><th>Due</th>${SKILLS.map(s => `<th><span>${esc(SHORT[s])}</span></th>`).join('')}</tr></thead>
      <tbody>${order.map(r => `<tr class="reg"><th colspan="${SKILLS.length + 3}">${esc(r)}</th></tr>` + regions[r].sort().map(c => {
        const list = byC[c], due = list.filter(t => t.flags.some(f => f.k === 'overdue' || f.k === 'never')).length;
        return `<tr><th><a href="#/trip/${encodeURIComponent(c)}">${esc(c)}</a></th><td>${list.length}</td><td class="${due ? 'duec' : ''}">${due || ''}</td>${SKILLS.map(s => cell(list, s, c)).join('')}</tr>`;
      }).join('')).join('')}</tbody></table></div>
    <div class="card"><h2>Biggest gaps (nobody Capable)</h2>
      <p class="small muted">Core skills only (tuning, regulation, voicing). Use this to pick where the next training trip should go.</p>
      ${(() => { const by = {}; gaps.forEach(([c, s]) => { (by[c] = by[c] || []).push(s); });
        return Object.keys(by).sort((a, b) => by[b].length - by[a].length).map(c => `<div class="gap"><a href="#/trip/${encodeURIComponent(c)}"><b>${esc(c)}</b></a> <span class="muted">(${byC[c].length} tech${byC[c].length > 1 ? 's' : ''})</span>: ${by[c].map(s => `<span class="chip lv0">${esc(SHORT[s])}</span>`).join('')}</div>`).join('') || '<p>No gaps. Every country has someone Capable in every core skill.</p>'; })()}
    </div>
  </section>`;
}

// ------------------------------------------------------------------ trip planner
function tripView(arg) {
  if (arg) S.tripCountry = arg;
  const c = S.tripCountry;
  const counts = {}; S.d.techs.filter(t => t.status !== 'Archived').forEach(t => { counts[t.country] = (counts[t.country] || 0) + 1; });
  const head = `<div class="h2row noprint"><h1>Trip plan</h1>
    <label class="inline">Country <select id="tripc"><option value="">Choose…</option>${S.d.countries.map(x => opt(x, c, x + ' (' + (counts[x] || 0) + ')')).join('')}</select></label></div>`;
  if (!c) return `<section>${head}<p class="muted">Pick the country you are visiting to see everyone there, when they were last trained and what to cover.</p></section>`;
  const all = S.d.techs.filter(t => t.country === c && t.status !== 'Archived');
  const cities = Array.from(new Set(all.map(t => t.city).filter(Boolean))).sort();
  const list = all.filter(t => !S.tripCity || t.city === S.tripCity).sort((a, b) => (a.company || '~').localeCompare(b.company || '~') || a.name.localeCompare(b.name));
  const live = list.filter(t => t.status === 'Active' || t.status === 'Candidate');
  const topics = {}; live.forEach(t => { if (t.next) topics[t.next] = (topics[t.next] || []).concat(t.name); });
  const due = live.filter(t => t.flags.some(f => f.k === 'overdue' || f.k === 'never'));
  const companies = Array.from(new Set(list.map(t => t.company).filter(Boolean)));
  return `<section class="trip">${head}
    <div class="printhead"><h1>Trip plan: ${esc(c)}${S.tripCity ? ', ' + esc(S.tripCity) : ''}</h1><p>${esc(new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }))}</p></div>
    <div class="frow noprint">
      ${cities.length > 1 ? `<label>City<select id="tripcity"><option value="">All cities</option>${cities.map(x => opt(x, S.tripCity)).join('')}</select></label>` : ''}
      <div class="btnrow"><button class="btn" data-act="print">Print / save PDF</button><button class="btn" data-act="copycontacts">Copy contact list</button>
      ${can('Editor') && live.length ? `<button class="btn primary" data-act="newtraining" data-ids="${attr(live.map(t => t.id).join(','))}">+ Record a training for this group</button>` : ''}</div>
    </div>
    <div class="stats card">
      <div><b>${live.length}</b><span>active technicians</span></div>
      <div><b>${due.length}</b><span>due for training</span></div>
      <div><b>${companies.length}</b><span>companies</span></div>
      <div><b>${live.filter(t => t.repairId).length}</b><span>use the service reports app</span></div>
    </div>
    <div class="card"><h2>What to cover</h2>
      ${Object.keys(topics).length ? Object.entries(topics).sort((a, b) => b[1].length - a[1].length).map(([k, v]) => `<div class="topic"><b>${esc(k)}</b> <span class="muted">for ${v.length}:</span> ${esc(v.join(', '))}</div>`).join('') : '<p class="muted">Everyone is Capable in all core skills.</p>'}
      <p class="small muted">Based on each person's first skill below Capable, in this order: tuning (machine or aural) → upright regulation → aural tuning → grand regulation → voicing → repair.</p>
    </div>
    <div class="card scroll"><table class="tbl trip">
      <thead><tr><th>Technician</th><th>Contact</th><th>Skills</th><th>Last training</th><th>Service reports</th><th>Suggested</th></tr></thead>
      <tbody>${list.map(t => `<tr class="${t.status === 'Inactive' ? 'dim' : ''}">
        <td><a href="#/tech/${attr(t.id)}"><b>${esc(t.name)}</b></a>${t.status !== 'Active' ? ` <span class="st st-${attr(t.status)}">${esc(t.status)}</span>` : ''}<div class="small muted">${esc([t.company, t.city].filter(Boolean).join(' · '))}</div></td>
        <td class="small" data-label="Contact">${esc(t.phone || '')}${t.email ? '<br>' + esc(t.email) : ''}${!t.phone && !t.email ? '<span class="muted">—</span>' : ''}</td>
        <td data-label="Skills"><div class="chips">${skillChips(t)}</div></td>
        <td class="small" data-label="Last training">${t.last ? `${esc(fmtDate(t.last.date, t.last.approx))}<div class="muted">${esc(t.last.course)}</div>` : '<span class="flag red">Never</span>'}${t.flags.some(f => f.k === 'overdue') ? ' <span class="flag amber">Due</span>' : ''}</td>
        <td class="small" data-label="Service reports">${t.stats ? (t.stats.reports ? `${t.stats.reports} reports<div class="muted">last ${esc(fmtDate(t.stats.last))}</div>` : 'None yet') : '<span class="muted">—</span>'}</td>
        <td class="small" data-label="Suggested">${esc(t.next || '—')}</td></tr>`).join('')}</tbody></table></div>
    <div class="printonly card notes"><h2>Notes</h2><div class="lines"></div></div>
  </section>`;
}

// ------------------------------------------------------------------ due list
function dueView() {
  const c = S.dueCountry;
  const pool = S.d.techs.filter(t => !c || t.country === c);
  const groups = [
    ['never', 'Never trained', 'Active technicians with no training on record.'],
    ['overdue', 'Due for training', `Last training more than ${S.d.due} months ago.`],
    ['failed', 'Failed their last training', ''],
    ['rerepair', 'High re-repair rate', '15% or more of their service reports are re-repairs.'],
    ['idle', 'Quiet in the service reports app', `No report in the last ${(S.data.settings && S.data.settings.idleDays) || 120} days.`],
    ['check', 'Details need checking', 'Imported entries marked "no longer with…" and similar.'],
  ];
  return `<section><div class="h2row"><h1>Due &amp; flags</h1>
    <label class="inline">Country <select id="duec"><option value="">All</option>${S.d.countries.map(x => opt(x, c)).join('')}</select></label></div>
    ${groups.map(([k, title, hint]) => {
      let list = pool.filter(t => t.flags.some(f => f.k === k));
      if (k === 'overdue') list.sort((a, b) => a.last.date.localeCompare(b.last.date));
      if (!list.length) return '';
      return `<div class="card"><div class="h2row"><h2>${esc(title)} <span class="cnt">${list.length}</span></h2></div>${hint ? `<p class="small muted">${esc(hint)}</p>` : ''}
        <table class="tbl small duet"><tbody>${list.map(t => `<tr><td><a href="#/tech/${attr(t.id)}"><b>${esc(t.name)}</b></a><div class="muted">${esc([t.company, t.city].filter(Boolean).join(' · '))}</div></td><td>${esc(t.country)}</td>
          <td>${t.last ? esc(fmtDate(t.last.date, t.last.approx)) + '<div class="muted">' + esc(ago(t.last.date)) + '</div>' : ''}</td><td>${esc(t.flags.find(f => f.k === k).label)}</td></tr>`).join('')}</tbody></table></div>`;
    }).join('') || '<div class="empty">Nothing flagged. 🎉</div>'}
  </section>`;
}

// ------------------------------------------------------------------ trainings list
function trainingsView() {
  const q = S.trainQ.trim().toLowerCase();
  const sessions = {};
  S.data.trainings.forEach(t => {
    const k = t.date + '|' + t.course;
    (sessions[k] = sessions[k] || { date: t.date, approx: t.approx, course: t.course, type: t.type, location: t.location, list: [] }).list.push(t);
  });
  let list = Object.values(sessions).sort((a, b) => b.date.localeCompare(a.date));
  if (q) list = list.filter(s => (s.course + ' ' + s.location + ' ' + s.date + ' ' + s.list.map(x => { const t = S.d.map[x.techId]; return t ? t.name + ' ' + t.country : ''; }).join(' ')).toLowerCase().indexOf(q) >= 0);
  return `<section><div class="h2row"><h1>Trainings</h1>${can('Editor') ? '<button class="btn primary" data-act="newtraining">+ Record a training</button>' : ''}</div>
    <div class="search card"><input id="trq" type="search" placeholder="Search course, place, year or technician…" value="${attr(S.trainQ)}"></div>
    <div class="sessions">${list.map(s => {
      const cs = Array.from(new Set(s.list.map(x => (S.d.map[x.techId] || {}).country).filter(Boolean)));
      return `<details class="card sess"><summary><span class="sdate">${esc(fmtDate(s.date, s.approx))}</span><span class="sc"><b>${esc(s.course)}</b><span class="small muted">${esc([s.type, s.location, cs.join(', ')].filter(Boolean).join(' · '))}</span></span><span class="cnt">${s.list.length}</span></summary>
        <table class="tbl small"><tbody>${s.list.map(x => { const t = S.d.map[x.techId] || { name: x.techName }; return `<tr><td><a href="#/tech/${attr(x.techId)}">${esc(t.name)}</a></td><td>${esc(t.country || '')}</td><td>${esc(x.result || '')}</td><td>${esc(x.total ? x.total + '/100' : '')}${x.reportFile || x.graphFile ? ' 📎' : ''}</td><td class="r"><button class="link" data-act="cert" data-id="${attr(x.id)}">Certificate</button>${can('Editor') ? ` <button class="link" data-act="edittraining" data-id="${attr(x.id)}">Edit</button>` : ''}</td></tr>`; }).join('')}</tbody></table>
      </details>`; }).join('') || '<div class="empty">No trainings found.</div>'}</div>
  </section>`;
}

// ------------------------------------------------------------------ service reports link page
function linksView() {
  const rep = S.data.repair || {};
  if (!rep.connected) return `<section><h1>Service reports link</h1><div class="card"><p>The Piano Service Reports sheet is not connected yet.${rep.error ? ' <span class="err">(' + esc(rep.error) + ')</span>' : ''}</p>
    <p class="small">To connect it, put the service reports sheet ID in <code>REPAIR_SHEET_ID</code> at the top of the database's Apps Script, then deploy a new version (README, "Connecting the service reports app").</p></div></section>`;
  const linked = {}; S.d.techs.forEach(t => { if (t.repairId) linked[t.repairId.toUpperCase()] = t; });
  const unlinked = (rep.technicians || []).filter(r => !linked[r.repairId]);
  const missing = S.d.techs.filter(t => t.repairId && !(rep.technicians || []).some(r => r.repairId === t.repairId.toUpperCase()));
  return `<section><h1>Service reports link</h1>
    <p class="muted small">Connected to “${esc(rep.sheetName || '')}”. ${(rep.technicians || []).length} technician logins there, ${Object.keys(linked).length} linked to this database.</p>
    <div class="card"><h2>Logins not linked to anyone here <span class="cnt">${unlinked.length}</span></h2>
      ${unlinked.length ? `<table class="tbl small"><thead><tr><th>Login ID</th><th>Name</th><th>Country</th><th>Company</th><th></th></tr></thead><tbody>${unlinked.map(r => {
        const guess = S.d.techs.find(t => !t.repairId && t.name.toLowerCase().split(/\s+/)[0] === String(r.name).toLowerCase().split(/\s+/)[0] && (!t.country || t.country === r.country));
        return `<tr><td>${esc(r.repairId)}</td><td>${esc(r.name)}</td><td>${esc(r.country)}</td><td>${esc(r.company)}</td><td class="r">
          <select data-linksel="${attr(r.repairId)}"><option value="">Link to…</option>${S.d.techs.filter(t => !t.repairId && t.status !== 'Archived').sort((a, b) => a.name.localeCompare(b.name)).map(t => opt(t.id, guess && guess.id, t.name + (t.country ? ' (' + t.country + ')' : ''))).join('')}</select>
          <button class="btn small" data-act="linkrepair" data-rid="${attr(r.repairId)}">Link</button>
          <button class="btn small" data-act="addfromrepair" data-rid="${attr(r.repairId)}">Add as new</button></td></tr>`; }).join('')}</tbody></table>` : '<p class="muted">Every login is linked.</p>'}
    </div>
    ${missing.length ? `<div class="card"><h2>Linked IDs not found in the service reports sheet</h2>${missing.map(t => `<div><a href="#/tech/${attr(t.id)}">${esc(t.name)}</a>: ${esc(t.repairId)}</div>`).join('')}</div>` : ''}
  </section>`;
}

// ------------------------------------------------------------------ modals
function modal(html, onReady) {
  closeModal();
  const m = document.createElement('div');
  m.className = 'modal'; m.id = 'modal';
  m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  m.addEventListener('mousedown', e => { if (e.target === m) closeModal(); });
  document.body.appendChild(m); document.body.classList.add('noscroll');
  if (onReady) onReady(m);
  const first = m.querySelector('input:not([type=hidden]),select,textarea'); if (first && window.innerWidth > 700) first.focus();
}
function closeModal() { const m = $('#modal'); if (m) m.remove(); document.body.classList.remove('noscroll'); }
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeModal();
  if (e.key === 'Enter' && e.target.dataset && e.target.dataset.go) location.hash = e.target.dataset.go;
});

function techForm(t, prefill) {
  t = t || Object.assign({ status: 'Active', skills: {} }, prefill || {});
  const rep = S.data.repair || {};
  const usedIds = {}; S.d.techs.forEach(x => { if (x.repairId && x.id !== t.id) usedIds[x.repairId.toUpperCase()] = 1; });
  const repOpts = (rep.technicians || []).filter(r => !usedIds[r.repairId]);
  const f = (k, label, type, extra) => `<label class="f">${label}<input name="${k}" type="${type || 'text'}" value="${attr(t[k] || '')}" ${extra || ''}></label>`;
  modal(`<form id="techForm"><h2>${t.id ? 'Edit ' + esc(t.name) : 'Add technician'}</h2>
    <div class="photoedit"><span id="pv">${avatar(t, 'big')}</span>
      <div><label class="btn small">Choose photo<input type="file" accept="image/*" id="photoIn" hidden></label>
      ${t.photo ? '<button type="button" class="link" id="photoDel">Remove photo</button>' : ''}<div class="small muted">Cropped to a square, kept small.</div></div></div>
    <div class="fgrid">
      ${f('name', 'Name *', 'text', 'required')}
      <label class="f">Status<select name="status">${STATUSES.map(s => opt(s, t.status)).join('')}</select></label>
      ${f('company', 'Company')}${f('position', 'Position')}
      <label class="f">Employment<select name="employment">${['', 'Full-time', 'Freelance', 'Part-time', 'Candidate', 'Student'].map(s => opt(s, t.employment || '', s || '—')).join('')}</select></label>
      <label class="f">Country<input name="country" list="countryList" value="${attr(t.country || '')}"></label>
      ${f('city', 'City')}${f('phone', 'Phone', 'tel', 'placeholder="+971 50 123 4567"')}${f('whatsapp', 'WhatsApp (if different)', 'tel')}
      ${f('email', 'Email', 'email')}${f('languages', 'Languages')}<label class="f">Service from (year they started)<input name="serviceFrom" type="number" inputmode="numeric" min="1950" max="${new Date().getFullYear()}" placeholder="e.g. 2017" value="${attr(t.serviceFrom || '')}"><span class="small muted" id="expHint">${t.serviceFrom ? 'Experience: ' + yearsSince(t.serviceFrom) : t.experience ? 'Old record says ' + esc(t.experience) + ' years' : 'Experience is worked out from this every year'}</span></label><input type="hidden" name="experience" value="${attr(t.experience || '')}"><label class="f">Age now<input name="age" type="number" inputmode="numeric" min="14" max="99" value="${attr(ageNow(t))}"><span class="small muted">Goes up by one every year by itself</span></label>
    </div>
    <datalist id="countryList">${Array.from(new Set(S.d.countries.concat(...REGIONS.map(r => r[1])))).sort().map(c => `<option value="${attr(c)}">`).join('')}</datalist>
    <h3>Skills</h3>
    <div class="fgrid skills">${SKILLS.map(s => `<label class="f">${esc(s)}<select name="sk_${attr(s)}">${opt('', t.skills[s] || '', '—')}${LEVELS.map(l => opt(l, t.skills[s] || '')).join('')}</select></label>`).join('')}</div>
    <label class="f">Notes<textarea name="notes" rows="4">${esc(t.notes || '')}</textarea></label>
    <h3>Piano Service Reports login</h3>
    ${rep.connected ? `<label class="f">Linked login<select name="repairId">${opt('', t.repairId || '', 'Not linked')}${t.repairId && !repOpts.some(r => r.repairId === t.repairId.toUpperCase()) ? opt(t.repairId, t.repairId, t.repairId + ' (not found)') : ''}${repOpts.map(r => opt(r.repairId, (t.repairId || '').toUpperCase(), r.repairId + ' · ' + r.name + (r.country ? ' (' + r.country + ')' : ''))).join('')}</select></label>
      <p class="small muted">To make a brand-new login, save first, then use “Create a service reports login” on the profile.</p>`
      : `${f('repairId', 'Login ID in the service reports app')}<p class="small muted">The service reports sheet isn't connected, so this is just stored for now.</p>`}
    <p class="err" id="ferr"></p>
    <div class="mact"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" type="submit">Save</button></div>
  </form>`, m => {
    let photo; // undefined = unchanged
    const sf = m.querySelector('[name=serviceFrom]');
    sf.addEventListener('input', () => { const y = Number(sf.value); $('#expHint', m).textContent = y >= 1950 && y <= new Date().getFullYear() ? 'Experience: ' + yearsSince(y) : 'Enter a year, e.g. 2017'; });
    $('#photoIn', m).addEventListener('change', async e => {
      const file = e.target.files[0]; if (!file) return;
      try { photo = await squarePhoto(file); $('#pv', m).innerHTML = `<img class="av big" src="${photo}" alt="">`; } catch (err) { toast(err.message, 'err'); }
    });
    const del = $('#photoDel', m); if (del) del.addEventListener('click', () => { photo = ''; $('#pv', m).innerHTML = `<span class="av ini big">${esc(initials(t.name))}</span>`; });
    $('#techForm', m).addEventListener('submit', async e => {
      e.preventDefault();
      const fd = new FormData(e.target), o = { id: t.id || '', skills: {} };
      for (const [k, v] of fd.entries()) { if (k.indexOf('sk_') === 0) o.skills[k.slice(3)] = v; else o[k] = String(v).trim(); }
      o.source = t.source || '';
      if (photo !== undefined) o.photo = photo;
      const btn = e.target.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = 'Saving…';
      try {
        const j = await api('save_tech', { tech: o });
        upsert('technicians', j.tech);
        closeModal(); derive();
        toast(j.sync && j.sync.message ? j.sync.message : 'Saved', j.sync && j.sync.ok === false ? 'err' : '');
        if (!t.id) location.hash = '#/tech/' + j.tech.id; else render();
      } catch (err) { $('#ferr', m).textContent = err.message; btn.disabled = false; btn.textContent = 'Save'; }
    });
  });
}

function squarePhoto(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const s = Math.min(img.width, img.height), cv = document.createElement('canvas'); cv.width = cv.height = 240;
      const sx = (img.width - s) / 2, sy = img.height > img.width ? (img.height - s) * 0.2 : 0;
      cv.getContext('2d').drawImage(img, sx, sy, s, s, 0, 0, 240, 240);
      URL.revokeObjectURL(url); res(cv.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Could not open that image.')); };
    img.src = url;
  });
}

function trainingForm(tr, techIds) {
  const isNew = !tr;
  tr = tr || { date: today(), approx: '', type: 'Course', result: 'Attended', trainer: S.user ? S.user.name : '' };
  let people = isNew ? (techIds || []).slice() : [tr.techId];
  let raw = PTA1.unpack(tr.readings);
  const techOpts = () => S.d.techs.filter(t => t.status !== 'Archived' && people.indexOf(t.id) < 0).sort((a, b) => (a.country || '').localeCompare(b.country || '') || a.name.localeCompare(b.name));
  modal(`<form id="trForm"><h2>${isNew ? 'Record a training' : 'Edit training'}</h2>
    <div class="f"><span>${isNew ? 'Technicians *' : 'Technician'}</span><div id="people" class="people"></div>
      ${isNew ? `<input id="addPerson" list="techList" placeholder="Type a name to add…" autocomplete="off"><datalist id="techList"></datalist>` : ''}</div>
    <div class="fgrid">
      <label class="f">Date *<input name="date" type="date" value="${attr(tr.date)}" required></label>
      <label class="f">Until <span class="muted">(optional)</span><input name="endDate" type="date" value="${attr(tr.endDate || '')}"></label>
      <label class="f">Date is<select name="approx">${opt('', tr.approx || '', 'Exact')}${opt('Month only', tr.approx)}${opt('Year only', tr.approx)}</select></label>
      <label class="f wide">Course *<input name="course" list="courseList" value="${attr(tr.course || '')}" required placeholder="e.g. Machine Tuning Course Level 1"></label>
      <datalist id="courseList">${S.d.courses.map(c => `<option value="${attr(c)}">`).join('')}</datalist>
      <label class="f">Type<select name="type">${TYPES.map(x => opt(x, tr.type)).join('')}</select></label>
      <label class="f">Level<input name="level" value="${attr(tr.level || '')}" placeholder="e.g. Level 1"></label>
      <label class="f">Location<input name="location" value="${attr(tr.location || '')}" placeholder="e.g. Thomsun, Dubai"></label>
      <label class="f">Trainer<input name="trainer" value="${attr(tr.trainer || '')}"></label>
      <label class="f">Result<select name="result">${RESULTS.map(x => opt(x, tr.result)).join('')}</select></label>
    </div>
    <div id="perPerson">
      <h3>Tuning exam <span class="small muted">(optional)</span></h3>
      <div class="fgrid">
        <label class="f">Aural score /85<input name="aural" inputmode="decimal" value="${attr(tr.aural || '')}"></label>
        <label class="f">Graph score /15<input name="graph" inputmode="decimal" value="${attr(tr.graph || '')}" placeholder="from PT-A1"></label>
        <label class="f">Total /100<input name="total" inputmode="decimal" value="${attr(tr.total || '')}" placeholder="auto"></label>
        <label class="f">Piano model<input name="model" value="${attr(tr.model || '')}"></label>
      </div>
      <div class="pta">
        <div class="btnrow"><label class="btn small">Scan PT-A1 QR (photo)<input type="file" accept="image/*" capture="environment" id="qrIn" hidden></label>
          <button type="button" class="btn small" id="pasteToggle">Paste QR / CSV text</button>
          ${raw ? '<button type="button" class="link" id="clearRd">Remove readings</button>' : ''}</div>
        <div id="pasteBox" hidden><textarea id="pasteText" rows="3" placeholder="-12.0,-10.0,-9.6,N,…"></textarea><button type="button" class="btn small" id="pasteLoad">Load readings</button></div>
        <div id="ptaPrev"></div>
      </div>
      <h3>Files <span class="small muted">(PDF, JPG or PNG)</span></h3>
      <div class="files">${['report', 'graph'].map(k => `<div class="filerow" data-kind="${k}"><span class="fl">${k === 'report' ? 'Training report' : 'Tuning graph'}</span><span class="fn" id="fn_${k}"></span>
        <label class="btn small">Choose<input type="file" accept="application/pdf,image/jpeg,image/png" data-upfile="${k}" hidden></label><button type="button" class="link" data-rmfile="${k}" hidden>Remove</button></div>`).join('')}</div>
    </div>
    <p class="small muted" id="bulkNote" hidden>Recording for several people: add each person's exam scores and PT-A1 readings afterwards from their profile (Edit on the training).</p>
    <label class="f">Notes<textarea name="notes" rows="3">${esc(tr.notes || '')}</textarea></label>
    <label class="f">Report link<input name="link" type="url" value="${attr(tr.link || '')}" placeholder="https://…"></label>
    <p class="err" id="ferr"></p>
    <div class="mact">${!isNew && can('Editor') ? '<button type="button" class="btn danger" id="trDel">Delete</button>' : ''}<span class="sp"></span><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" type="submit">Save</button></div>
  </form>`, m => {
    const drawPeople = () => {
      $('#people', m).innerHTML = people.map(id => { const t = S.d.map[id]; return `<span class="pchip">${esc(t ? t.name : id)}${isNew ? `<button type="button" data-rm="${attr(id)}" aria-label="Remove">×</button>` : ''}</span>`; }).join('') || '<span class="muted small">Nobody added yet</span>';
      const dl = $('#techList', m); if (dl) dl.innerHTML = techOpts().map(t => `<option value="${attr(t.name + ' · ' + (t.country || '') + ' · ' + t.id)}">`).join('');
      const many = people.length > 1; $('#perPerson', m).hidden = many; $('#bulkNote', m).hidden = !many;
    };
    drawPeople();
    $('#people', m).addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (b) { people = people.filter(x => x !== b.dataset.rm); drawPeople(); } });
    const add = $('#addPerson', m);
    if (add) add.addEventListener('input', () => {
      const id = (add.value.match(/· (T\w+)$/) || [])[1];
      if (id && S.d.map[id]) { people.push(id); add.value = ''; drawPeople(); }
    });
    const form = $('#trForm', m);
    const preview = () => {
      const box = $('#ptaPrev', m);
      if (!raw) { box.innerHTML = ''; return; }
      const c = PTA1.compute(raw);
      box.innerHTML = `<div class="small">${c.measured} of 88 keys · avg. deviation ${c.avg == null ? '—' : c.avg.toFixed(2) + '¢'} · worst ${esc(c.maxK)} · graph score <b>${c.score}</b>/15</div>${PTA1.svg([{ raw, color: COLORS[0] }], { height: 260 })}`;
      if (!form.graph.value && c.score != null) form.graph.value = c.score;
      autoTotal();
    };
    const autoTotal = () => { const a = parseFloat(form.aural.value), g = parseFloat(form.graph.value); if (isFinite(a) && isFinite(g) && !form.total.dataset.manual) form.total.value = Math.round((a + g) * 10) / 10; };
    form.aural.addEventListener('input', autoTotal); form.graph.addEventListener('input', autoTotal);
    form.total.addEventListener('input', () => { form.total.dataset.manual = '1'; });
    const loadText = (txt, src) => {
      try {
        const p = PTA1.parse(txt); raw = p.raw;
        if (p.stamp && isNew) { const d = p.stamp.split(/\s+/)[0].replace(/\//g, '-').replace(/-(\d)(?=-|$)/g, '-0$1'); if (/^\d{4}-\d{2}-\d{2}$/.test(d)) form.date.value = d; }
        form.graph.value = ''; preview();
        toast(`Loaded ${p.measured} of 88 keys from ${src}.` + (p.count !== 88 ? ` Expected 88 values but found ${p.count}.` : ''), p.count === 88 ? '' : 'err');
      } catch (err) { toast(err.message, 'err'); }
    };
    $('#qrIn', m).addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return; e.target.value = '';
      if (!window.decodeQRImage) { toast('The QR reader has not loaded yet. Try again in a moment.', 'err'); return; }
      toast('Reading QR code…');
      try { loadText(await window.decodeQRImage(f), 'the QR code'); } catch (err) { toast(err.message, 'err'); }
    });
    $('#pasteToggle', m).addEventListener('click', () => { $('#pasteBox', m).hidden = !$('#pasteBox', m).hidden; });
    $('#pasteLoad', m).addEventListener('click', () => loadText($('#pasteText', m).value, 'the pasted text'));
    const clr = $('#clearRd', m); if (clr) clr.addEventListener('click', () => { raw = null; preview(); clr.remove(); });
    preview();
    // attached files: chosen ones upload after the training is saved
    const pending = {}, removing = {};
    let savedId = '';
    const fname = c => String(c || '').split('|')[1] || '';
    const drawFiles = () => ['report', 'graph'].forEach(k => {
      const cur = pending[k] ? pending[k].name + ' (new)' : removing[k] ? '' : fname(tr[k + 'File']);
      $('#fn_' + k, m).textContent = cur || '—';
      m.querySelector(`[data-rmfile="${k}"]`).hidden = !cur;
    });
    drawFiles();
    m.addEventListener('change', async e => {
      const k = e.target.dataset && e.target.dataset.upfile; if (!k) return;
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try { pending[k] = await prepareFile(f); delete removing[k]; drawFiles(); } catch (err) { toast(err.message, 'err'); }
    });
    m.addEventListener('click', e => {
      const k = e.target.dataset && e.target.dataset.rmfile; if (!k) return;
      if (pending[k]) delete pending[k]; else removing[k] = true;
      drawFiles();
    });
    const del = $('#trDel', m);
    if (del) del.addEventListener('click', async () => {
      if (!confirm('Delete this training record? This cannot be undone.')) return;
      try { await api('delete_training', { id: tr.id }); S.data.trainings = S.data.trainings.filter(x => x.id !== tr.id); closeModal(); derive(); render(); toast('Deleted'); }
      catch (err) { $('#ferr', m).textContent = err.message; }
    });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (!people.length) { $('#ferr', m).textContent = 'Add at least one technician.'; return; }
      const fd = new FormData(form), base = {};
      for (const [k, v] of fd.entries()) base[k] = String(v).trim();
      const many = people.length > 1;
      const list = people.map(id => Object.assign({}, base, { id: savedId || (isNew ? '' : tr.id), techId: id },
        many ? { aural: '', graph: '', total: '', model: '', readings: '' } : { readings: raw ? PTA1.pack(raw) : '' }));
      const btn = form.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = 'Saving…';
      try {
        const j = await api('save_trainings', { trainings: list });
        j.trainings.forEach(x => upsert('trainings', x));
        if (!many) {
          const id = savedId = j.trainings[0].id; // if an upload fails, saving again updates this training instead of adding another
          for (const k of Object.keys(removing)) { btn.textContent = 'Removing file…'; const r = await api('delete_file', { trainingId: id, kind: k }); upsert('trainings', r.training); }
          for (const k of Object.keys(pending)) {
            btn.textContent = 'Uploading ' + (k === 'report' ? 'report' : 'graph') + '…';
            const r = await api('upload_file', { trainingId: id, kind: k, name: pending[k].name, mime: pending[k].mime, data: pending[k].data });
            upsert('trainings', r.training);
          }
        }
        closeModal(); derive(); render(); toast(list.length > 1 ? `Saved for ${list.length} technicians` : 'Saved');
      } catch (err) { $('#ferr', m).textContent = err.message; btn.disabled = false; btn.textContent = 'Save'; }
    });
  });
}

function upsert(kind, obj) {
  const arr = S.data[kind], i = arr.findIndex(x => x.id === obj.id);
  if (i >= 0) arr[i] = obj; else arr.push(obj);
}

async function showPin(t) {
  try {
    const j = await api('repair_pin', { repairId: t.repairId });
    loginModal(t, t.repairId, j.pin, false);
  } catch (e) { toast(e.message, 'err'); }
}
function loginModal(t, id, pin, created) {
  const msg = `Hi ${t.name.split(' ')[0]}, here is your login for the Yamaha Piano Service Reports app:\n${CFG.REPAIR_APP_URL || ''}\n\nTechnician ID: ${id}\nPIN: ${pin}\n\nOpen the link on your phone and add it to your home screen. Please keep the PIN to yourself.`;
  const wa = digits(t.whatsapp || t.phone);
  modal(`<h2>${created ? 'Login created' : 'Service reports login'}</h2>
    <div class="loginbox"><div><span>Technician ID</span><b>${esc(id)}</b></div><div><span>PIN</span><b>${esc(pin)}</b></div></div>
    ${created ? '<p class="small">Added to the Technicians tab of the service reports sheet. If you use the work-system download, add their <b>Service Center Name</b> and <b>Distributor Code</b> there.</p>' : ''}
    <label class="f">Message to send<textarea rows="7" id="lmsg">${esc(msg)}</textarea></label>
    <div class="mact"><button class="btn" data-act="close">Close</button><button class="btn" id="cpy">Copy message</button>
    ${wa ? `<a class="btn primary" target="_blank" rel="noopener" href="https://wa.me/${wa}?text=${encodeURIComponent(msg)}">Send on WhatsApp</a>` : ''}</div>`,
  m => { $('#cpy', m).addEventListener('click', () => copyText($('#lmsg', m).value)); });
}

// ------------------------------------------------------------------ certificate (PDF)
async function certificate(trId) {
  const tr = S.data.trainings.find(x => x.id === trId); if (!tr) return;
  const t = S.d.map[tr.techId] || { name: tr.techName, company: '' };
  if (!window.PDFLib) { toast('The PDF maker is still loading. Try again in a moment.', 'err'); return; }
  const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
  const doc = await PDFDocument.create();
  const page = doc.addPage([841.89, 595.28]);
  const W = 841.89, H = 595.28;
  const serif = await doc.embedFont(StandardFonts.TimesRoman), serifB = await doc.embedFont(StandardFonts.TimesRomanBold), serifI = await doc.embedFont(StandardFonts.TimesRomanItalic);
  const sans = await doc.embedFont(StandardFonts.Helvetica), sansB = await doc.embedFont(StandardFonts.HelveticaBold);
  const navy = rgb(0.06, 0.24, 0.36), gold = rgb(0.76, 0.6, 0.27), ink = rgb(0.12, 0.13, 0.15), grey = rgb(0.42, 0.45, 0.5);
  page.drawRectangle({ x: 22, y: 22, width: W - 44, height: H - 44, borderColor: navy, borderWidth: 2.5 });
  page.drawRectangle({ x: 32, y: 32, width: W - 64, height: H - 64, borderColor: gold, borderWidth: 0.8 });
  const center = (text, y, font, size, color) => {
    let s = size; while (font.widthOfTextAtSize(text, s) > W - 140 && s > 9) s -= 0.5;
    page.drawText(text, { x: (W - font.widthOfTextAtSize(text, s)) / 2, y, size: s, font, color });
  };
  const ascii = s => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/[^\x20-\x7E]/g, '');
  center(ascii((CFG.CERT_ORG || 'Yamaha Music Gulf FZE').toUpperCase()), H - 92, sansB, 13, navy);
  page.drawLine({ start: { x: W / 2 - 60, y: H - 104 }, end: { x: W / 2 + 60, y: H - 104 }, thickness: 1, color: gold });
  const title = tr.result === 'Pass' ? 'Certificate of Achievement' : tr.type === 'Webinar' || tr.type === 'Seminar' ? 'Certificate of Attendance' : 'Certificate of Training';
  center(title, H - 158, serifB, 38, navy);
  center('This is to certify that', H - 205, serifI, 16, grey);
  center(ascii(t.name), H - 255, serifB, 34, ink);
  page.drawLine({ start: { x: W / 2 - 190, y: H - 268 }, end: { x: W / 2 + 190, y: H - 268 }, thickness: 0.6, color: grey });
  const verb = tr.result === 'Pass' ? 'has successfully completed' : tr.result === 'In progress' ? 'is taking part in' : tr.type === 'Webinar' || tr.type === 'Seminar' ? 'attended' : 'has completed';
  center(verb, H - 300, serifI, 16, grey);
  center(ascii(tr.course + (tr.level ? ' (' + tr.level + ')' : '')), H - 336, serifB, 24, navy);
  const line = [tr.location, fmtDate(tr.date, tr.approx)].filter(Boolean).join('  |  ');
  center(ascii(line), H - 366, sans, 12, grey);
  if (tr.result === 'Pass' && tr.total) center('Final score: ' + tr.total + ' / 100', H - 390, sansB, 12, ink);
  const sy = 112;
  page.drawLine({ start: { x: 110, y: sy }, end: { x: 330, y: sy }, thickness: 0.8, color: ink });
  page.drawText(ascii(tr.trainer || CFG.CERT_SIGNER_NAME || ''), { x: 110, y: sy - 16, size: 11, font: sansB, color: ink });
  page.drawText(ascii(tr.trainer && tr.trainer !== CFG.CERT_SIGNER_NAME ? 'Trainer' : (CFG.CERT_SIGNER_TITLE || 'Trainer')), { x: 110, y: sy - 30, size: 9.5, font: sans, color: grey });
  page.drawText(ascii(CFG.CERT_ORG || ''), { x: 110, y: sy - 43, size: 9.5, font: sans, color: grey });
  page.drawLine({ start: { x: W - 330, y: sy }, end: { x: W - 110, y: sy }, thickness: 0.8, color: ink });
  page.drawText('Date', { x: W - 330, y: sy - 16, size: 11, font: sansB, color: ink });
  page.drawText(ascii(fmtDate(tr.date, tr.approx)), { x: W - 330, y: sy - 30, size: 9.5, font: sans, color: grey });
  page.drawText('Certificate no. ' + tr.id, { x: W - 330, y: sy - 43, size: 8.5, font: sans, color: grey });
  const bytes = await doc.save();
  const blob = new Blob([bytes], { type: 'application/pdf' }), url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = ('Certificate ' + t.name + ' ' + tr.course + ' ' + tr.date).replace(/[^\w\s.-]+/g, '').replace(/\s+/g, '_') + '.pdf';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// ------------------------------------------------------------------ download database (Excel / PDF)
function exportModal() {
  const f = S.find;
  const ex = S.exportF = S.exportF || { region: '', countries: f.country ? [f.country] : [], company: '', skill: f.skill || '', min: f.min || 'Capable', status: f.status === 'all' ? '' : (f.status || 'Active'), contact: true, photos: true, trainings: true };
  const regions = REGIONS.map(r => r[0]).concat(['Other']).filter(r => S.d.techs.some(t => (t.country ? t.region : 'Other') === r));
  modal(`<form id="exForm"><h2>Download database</h2>
    <p class="small muted">Choose who to include, then download the raw data for Excel or a designed PDF for presentations.</p>
    <div class="fgrid">
      <label class="f">Region<select name="region"><option value="">All regions</option>${regions.map(r => opt(r, ex.region)).join('')}</select></label>
      <label class="f">Company / distributor<select name="company" id="exCompany"></select></label>
      <label class="f">Can do<select name="skill"><option value="">Any skill</option>${SKILLS.map(x => opt(x, ex.skill)).join('')}</select></label>
      <label class="f">Level<select name="min">${opt('Basic', ex.min, 'Basic or better')}${opt('Capable', ex.min, 'Capable or better')}${opt('Expert', ex.min, 'Expert')}</select></label>
      <label class="f">Status<select name="status">${opt('Active', ex.status, 'Active & candidates')}${opt('', ex.status, 'All except archived')}${STATUSES.filter(x => x !== 'Active').map(x => opt(x, ex.status)).join('')}</select></label>
    </div>
    <div class="f"><span>Countries <button type="button" class="link small" id="exAll">all</button> · <button type="button" class="link small" id="exNone">none</button></span><div class="cbox" id="exCountries"></div></div>
    <div class="checks">
      <label><input type="checkbox" name="contact" ${ex.contact ? 'checked' : ''}> Include phone &amp; email</label>
      <label><input type="checkbox" name="photos" ${ex.photos ? 'checked' : ''}> Photos in the PDF</label>
      <label><input type="checkbox" name="trainings" ${ex.trainings ? 'checked' : ''}> Training history (Excel sheet / last training in PDF)</label>
    </div>
    <p class="excount" id="exCount"></p>
    <p class="err" id="ferr"></p>
    <div class="mact"><button type="button" class="btn" data-act="close">Cancel</button><button type="button" class="btn" id="exXlsx">⤓ Excel</button><button type="button" class="btn primary" id="exPdf">⤓ PDF</button></div>
  </form>`, m => {
    const form = $('#exForm', m);
    const read = () => {
      ex.region = form.region.value; ex.company = form.company.value; ex.skill = form.skill.value; ex.min = form.min.value; ex.status = form.status.value;
      ex.contact = form.contact.checked; ex.photos = form.photos.checked; ex.trainings = form.trainings.checked;
      ex.countries = $$('[data-exc]', m).filter(x => x.checked).map(x => x.value);
    };
    const inStatus = t => ex.status === 'Active' ? (t.status === 'Active' || t.status === 'Candidate') : ex.status ? t.status === ex.status : t.status !== 'Archived';
    const pickList = () => S.d.techs.filter(t => inStatus(t) && (!ex.region || (t.country ? t.region : 'Other') === ex.region));
    const drawCountries = () => {
      const counts = {}; pickList().forEach(t => { const c = t.country || 'Unknown'; counts[c] = (counts[c] || 0) + 1; });
      const cs = Object.keys(counts).sort();
      ex.countries = ex.countries.filter(c => cs.indexOf(c) >= 0);
      $('#exCountries', m).innerHTML = cs.map(c => `<label><input type="checkbox" data-exc value="${attr(c)}" ${!ex.countries.length || ex.countries.indexOf(c) >= 0 ? 'checked' : ''}> ${esc(c)} <span class="muted">${counts[c]}</span></label>`).join('') || '<span class="muted small">Nobody in this region.</span>';
    };
    const drawCompanies = () => {
      const sel = $$('[data-exc]', m).filter(x => x.checked).map(x => x.value);
      const comps = Array.from(new Set(pickList().filter(t => sel.indexOf(t.country || 'Unknown') >= 0).map(t => t.company).filter(Boolean))).sort((a, b) => a.localeCompare(b));
      if (ex.company && comps.indexOf(ex.company) < 0) ex.company = '';
      $('#exCompany', m).innerHTML = '<option value="">All companies</option>' + comps.map(c => opt(c, ex.company)).join('');
    };
    const count = () => { read(); const n = exportList(ex).length; $('#exCount', m).textContent = n + ' technician' + (n === 1 ? '' : 's') + ' will be included'; $('#exXlsx', m).disabled = $('#exPdf', m).disabled = !n; };
    drawCountries(); drawCompanies(); count();
    form.addEventListener('change', e => {
      if (e.target.name === 'region' || e.target.name === 'status') { read(); ex.countries = []; drawCountries(); drawCompanies(); }
      else if (e.target.dataset.exc !== undefined) { read(); drawCompanies(); }
      count();
    });
    $('#exAll', m).addEventListener('click', () => { $$('[data-exc]', m).forEach(x => { x.checked = true; }); read(); drawCompanies(); count(); });
    $('#exNone', m).addEventListener('click', () => { $$('[data-exc]', m).forEach(x => { x.checked = false; }); read(); drawCompanies(); count(); });
    const go = async (kind, btn) => {
      read();
      const list = exportList(ex); if (!list.length) return;
      const label = btn.textContent; btn.disabled = true; btn.textContent = 'Making…';
      try {
        await loadScript('export.js');
        if (kind === 'xlsx') { await loadScript('vendor/jszip.min.js'); await Exporter.xlsx(list, exportOptions(ex)); }
        else { if (!window.PDFLib) await loadScript('vendor/pdf-lib.min.js'); await Exporter.pdf(list, exportOptions(ex)); }
        closeModal(); toast('Downloaded');
      } catch (err) { $('#ferr', m).textContent = err.message; btn.disabled = false; btn.textContent = label; }
    };
    $('#exXlsx', m).addEventListener('click', e => go('xlsx', e.target));
    $('#exPdf', m).addEventListener('click', e => go('pdf', e.target));
  });
}
function exportList(ex) {
  const inStatus = t => ex.status === 'Active' ? (t.status === 'Active' || t.status === 'Candidate') : ex.status ? t.status === ex.status : t.status !== 'Archived';
  return S.d.techs.filter(t => inStatus(t)
    && (!ex.region || (t.country ? t.region : 'Other') === ex.region)
    && (!ex.countries.length || ex.countries.indexOf(t.country || 'Unknown') >= 0)
    && (!ex.company || t.company === ex.company)
    && (!ex.skill || RANK[t.skills[ex.skill] || ''] >= RANK[ex.min || 'Basic']))
    .sort((a, b) => (a.country || '~').localeCompare(b.country || '~') || (a.company || '~').localeCompare(b.company || '~') || a.name.localeCompare(b.name));
}
function exportOptions(ex) {
  const parts = [];
  if (ex.region) parts.push(ex.region);
  if (ex.countries.length && ex.countries.length < 6) parts.push(ex.countries.join(', ')); else if (ex.countries.length) parts.push(ex.countries.length + ' countries');
  if (ex.company) parts.push(ex.company);
  if (ex.skill) parts.push(ex.skill + ': ' + (ex.min === 'Expert' ? 'Expert' : ex.min + ' or better'));
  parts.push(ex.status === 'Active' ? 'Active technicians & candidates' : ex.status ? ex.status : 'All except archived');
  return Object.assign({}, ex, { filterText: parts.join(' · '), skills: SKILLS, rank: RANK, regionOf, ageNow, experienceYears, fmtDate, org: CFG.CERT_ORG || 'Yamaha Music Gulf FZE', trainingsOf: t => t.trainings, dueMonths: S.d.due });
}

// ------------------------------------------------------------------ training files (report / graph)
const MAX_FILE_MB = 15;
function readAsBase64(blob) {
  return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = () => rej(new Error('Could not read the file.')); fr.readAsDataURL(blob); });
}
async function prepareFile(f) {
  const type = f.type || (/\.pdf$/i.test(f.name) ? 'application/pdf' : /\.png$/i.test(f.name) ? 'image/png' : /\.jpe?g$/i.test(f.name) ? 'image/jpeg' : '');
  if (type === 'application/pdf') {
    if (f.size > MAX_FILE_MB * 1048576) throw new Error('That PDF is larger than ' + MAX_FILE_MB + ' MB.');
    return { name: f.name, mime: type, data: await readAsBase64(f) };
  }
  if (/^image\//.test(type) || /\.(heic|heif)$/i.test(f.name)) {
    // phone photos are made smaller (max 2400 px) so they upload quickly
    const data = await shrinkPhoto(f, 2400);
    return { name: f.name.replace(/\.\w+$/, '') + '.jpg', mime: 'image/jpeg', data: data.split(',')[1] };
  }
  throw new Error('Please choose a PDF, JPG or PNG file.');
}
const fileCache = {};
async function viewFile(trId, kind) {
  const key = trId + '|' + kind;
  // open the tab straight away (browsers block pop-ups opened after waiting), then fill it
  const w = window.open('', '_blank');
  if (w) w.document.write('<p style="font-family:sans-serif;padding:20px">Opening…</p>');
  try {
    if (!fileCache[key]) {
      const j = await api('get_file', { trainingId: trId, kind });
      const bin = atob(j.data), buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      fileCache[key] = { url: URL.createObjectURL(new Blob([buf], { type: j.mime })), name: j.name };
    }
    const f = fileCache[key];
    if (w) w.location.href = f.url;
    else { const a = document.createElement('a'); a.href = f.url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); }
  } catch (err) { if (w) w.close(); toast(err.message, 'err'); }
}

// ------------------------------------------------------------------ official certificate + training report
const scripts = {};
function loadScript(src) {
  if (!scripts[src]) scripts[src] = new Promise((res, rej) => { const el = document.createElement('script'); el.src = src; el.onload = res; el.onerror = () => { delete scripts[src]; rej(new Error('Could not load ' + src + '. Check your connection.')); }; document.head.appendChild(el); });
  return scripts[src];
}
function download(bytes, name, type) {
  const url = URL.createObjectURL(new Blob([bytes], { type })), a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const ORD = n => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');
function certDates(tr) {
  const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const p = s => s.split('-').map(Number);
  const [y1, m1, d1] = p(tr.date);
  if (!tr.endDate || tr.endDate === tr.date) return ORD(d1) + ' ' + M[m1 - 1] + ' ' + y1;
  const [y2, m2, d2] = p(tr.endDate);
  if (y1 === y2 && m1 === m2) return ORD(d1) + ' to ' + ORD(d2) + ' ' + M[m2 - 1] + ' ' + y2;
  if (y1 === y2) return ORD(d1) + ' ' + M[m1 - 1] + ' to ' + ORD(d2) + ' ' + M[m2 - 1] + ' ' + y2;
  return ORD(d1) + ' ' + M[m1 - 1] + ' ' + y1 + ' to ' + ORD(d2) + ' ' + M[m2 - 1] + ' ' + y2;
}
function nextCertNo() {
  let best = null;
  S.data.trainings.forEach(t => {
    const m = /^(.*?)(\d+)$/.exec(String(t.certNo || '').trim());
    if (m && (!best || Number(m[2]) > Number(best[2]) || (Number(m[2]) === Number(best[2]) && m[1] > best[1]))) best = m;
  });
  if (!best) return '';
  return best[1] + String(Number(best[2]) + 1).padStart(best[2].length, '0');
}
let certTemplateBytes = null;
function certModal(trId) {
  const tr = S.data.trainings.find(x => x.id === trId); if (!tr) return;
  const t = S.d.map[tr.techId] || { name: tr.techName };
  const official = S.data.settings && S.data.settings.certTemplate || DEMO;
  const course = /^yamaha\b/i.test(tr.course) ? tr.course : 'Yamaha ' + tr.course;
  modal(`<form id="certForm"><h2>Certificate</h2>
    ${official ? `<div class="seg"><label><input type="radio" name="kind" value="official" ${tr.result === 'Pass' || !['Webinar', 'Seminar'].includes(tr.type) ? 'checked' : ''}> Official certificate of achievement</label>
      <label><input type="radio" name="kind" value="simple" ${tr.result !== 'Pass' && ['Webinar', 'Seminar'].includes(tr.type) ? 'checked' : ''}> Simple certificate${tr.type === 'Webinar' || tr.type === 'Seminar' ? ' of attendance' : ''}</label></div>`
      : '<p class="small muted">The official certificate is not set up yet (see README, "Official certificate"). You can make a simple one.</p><input type="hidden" name="kind" value="simple">'}
    <div id="offFields">
      <label class="f">Name on the certificate<input name="name" value="${attr(t.name.replace(/^(mr|ms|mrs|dr)\.?\s+/i, '').toUpperCase())}"></label>
      <label class="f">Course line<input name="course" value="${attr(course.toUpperCase())}"></label>
      <label class="f">Dates<input name="dates" value="${attr(certDates(tr))}"></label>
      <label class="f">Certificate number<input name="certNo" value="${attr(tr.certNo || nextCertNo())}" placeholder="e.g. PTYMGF262011"><span class="small muted">${tr.certNo ? 'Already issued with this number.' : nextCertNo() ? 'The next number after the last one used. Saved with the training.' : 'Saved with the training, so the next one is suggested automatically.'}</span></label>
    </div>
    <p class="err" id="ferr"></p>
    <div class="mact"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" type="submit">Make PDF</button></div>
  </form>`, m => {
    const form = $('#certForm', m), off = $('#offFields', m);
    const sync = () => { const k = (form.querySelector('[name=kind]:checked') || form.kind).value; off.hidden = k !== 'official'; };
    form.addEventListener('change', sync); sync();
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const k = (form.querySelector('[name=kind]:checked') || form.kind).value;
      const btn = form.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = 'Making…';
      try {
        if (k === 'simple') { await certificate(trId); closeModal(); return; }
        const certNo = form.certNo.value.trim();
        if (!certNo) throw new Error('Enter the certificate number.');
        if (S.data.trainings.some(x => x.id !== tr.id && x.certNo === certNo)) throw new Error('Certificate ' + certNo + ' was already given to someone else.');
        await loadScript('certfill.js');
        if (!window.PDFLib) await loadScript('vendor/pdf-lib.min.js');
        if (!certTemplateBytes) {
          const j = await api('cert_template');
          certTemplateBytes = Uint8Array.from(atob(j.pdf), c => c.charCodeAt(0));
        }
        const bytes = await window.fillCertificate(certTemplateBytes, { 'Name': form.name.value.trim(), 'Yamaha': form.course.value.trim() + '\nfrom', 'Date': form.dates.value.trim(), 'S.No': certNo });
        if (tr.certNo !== certNo && can('Editor')) {
          const j = await api('save_trainings', { trainings: [Object.assign({}, tr, { certNo })] });
          j.trainings.forEach(x => upsert('trainings', x)); derive();
        }
        download(bytes, ('Certificate of Achievement - ' + form.name.value.trim()).replace(/[^\w\s.-]+/g, '') + '.pdf', 'application/pdf');
        closeModal(); render(); toast('Certificate ' + certNo + ' made');
      } catch (err) { $('#ferr', m).textContent = err.message; btn.disabled = false; btn.textContent = 'Make PDF'; }
    });
  });
}

function reportDefaults(tr, t) {
  const sk = t.skills || {};
  const tech = [RANK[sk['Machine Tuning'] || ''] ? 'Machine tuning (PT-A1)' : '', RANK[sk['Aural Tuning'] || ''] ? 'Aural tuning' : ''].filter(Boolean).join(', ');
  const other = ['Upright Regulation', 'Grand Regulation', 'Voicing', 'Repair', 'Disklavier'].filter(x => RANK[sk[x] || '']).map(x => x.replace(' Regulation', ' regulation')).join(', ');
  return { subtitle: tr.course.replace(/^(piano|yamaha)\s+/i, '').replace(/\s+course$/i, ''), department: 'CS', salutation: 'Mr.', serviceFrom: t.serviceFrom || '', technique: tech, otherTech: other,
    venue: tr.location || '', initialPiano: '', initialDate: tr.date, finalPiano: tr.model ? 'Yamaha ' + tr.model : '', finalDate: tr.endDate || tr.date, pitch: '440 Hz',
    dayOne: { hammer: '', listening: '', time: '' }, final: { hammer: '', listening: '', time: '' }, assessment: '', hammerNote: '', listeningNote: '', mainGoal: '',
    covered: '', result: '', processCaption: '', auralLabel: 'Unison tuning', examComment: '', overallHeadline: '', overall: '', tips: '', readyFor: '', beforeNext: '', nextTraining: '', certificate: '' };
}
function reportModal(trId) {
  const tr = S.data.trainings.find(x => x.id === trId); if (!tr) return;
  const t = S.d.map[tr.techId] || { name: tr.techName, skills: {} };
  let saved = {}; try { saved = tr.report ? JSON.parse(tr.report) : {}; } catch (e) {}
  const R = Object.assign(reportDefaults(tr, t), saved);
  R.dayOne = Object.assign({ hammer: '', listening: '', time: '' }, saved.dayOne); R.final = Object.assign({ hammer: '', listening: '', time: '' }, saved.final);
  const photos = {};
  const inp = (k, label, ph, val) => `<label class="f">${label}<input name="${k}" value="${attr(val != null ? val : R[k] || '')}" placeholder="${attr(ph || '')}"${k.indexOf('.') > 0 ? ' list="lvList"' : ''}></label>`;
  const area = (k, label, ph, rows) => `<label class="f">${label}<textarea name="${k}" rows="${rows || 3}" placeholder="${attr(ph || '')}">${esc(R[k] || '')}</textarea></label>`;
  const pick = (k, label) => `<div class="pick"><span class="pv" id="pv_${k}">${k === 'trainee' && t.photo ? `<img src="${attr(t.photo)}" alt="">` : '<i>No photo</i>'}</span><label class="btn small">${label}<input type="file" accept="image/*" data-photo="${k}" hidden></label></div>`;
  modal(`<form id="repForm"><h2>Training report</h2>
    <p class="small muted">${esc(t.name)} · ${esc(tr.course)} · ${esc(certDates(tr))}. Write in plain language for managers. Everything is saved with the training except photos. Anything left empty shows as [brackets] in the PowerPoint so you can fill it there.</p>
    <datalist id="lvList"><option value="Good"><option value="Acceptable"><option value="Improved"><option value="Very good"><option value="Needs work"></datalist>
    <details open><summary>Cover &amp; profile</summary><div class="fgrid">
      ${inp('subtitle', 'Report subtitle', 'e.g. Machine Tuning')}${inp('department', 'Department', 'CS')}${inp('salutation', 'Mr. / Ms.', 'Mr.')}
      ${inp('serviceFrom', 'Service from (year)', 'e.g. 2021')}${inp('technique', 'Tuning technique', 'e.g. Machine tuning (PT-A1)')}${inp('otherTech', 'Other techniques', 'e.g. Unison tuning')}
      ${inp('venue', 'Venue', 'e.g. YMGF Training Center, Dubai')}${inp('initialPiano', 'Initial assessment piano', 'e.g. Yamaha MPX100')}<label class="f">Initial assessment date<input type="date" name="initialDate" value="${attr(R.initialDate)}"></label>
      ${inp('finalPiano', 'Final exam piano', 'e.g. Yamaha GB1K')}<label class="f">Final exam date<input type="date" name="finalDate" value="${attr(R.finalDate)}"></label>${inp('pitch', 'Pitch', '440 Hz')}
    </div></details>
    <details><summary>Day one</summary>
      ${area('assessment', 'How did they do on day one?', 'e.g. He tuned a Yamaha MPX100 upright. His tuning quality was already acceptable, but he took around 4 hours, which is too long for day-to-day work.', 4)}
      <div class="fgrid">${inp('dayOne.hammer', 'Hammer control', 'Good', R.dayOne.hammer)}${inp('hammerNote', 'Hammer control note', 'e.g. Already following the "Yamaha Way"')}
      ${inp('dayOne.listening', 'Listening to waves', 'Acceptable', R.dayOne.listening)}${inp('listeningNote', 'Listening note', 'e.g. Improved steadily during the week')}
      ${inp('dayOne.time', 'Tuning time', 'e.g. 4 hours', R.dayOne.time)}${inp('mainGoal', 'Main goal for the week', 'e.g. bring the tuning time down while keeping the same quality')}</div>
      <div class="pickrow">${pick('assessment', 'Day-one photo')}</div>
    </details>
    <details><summary>Training process</summary>
      ${area('covered', 'Training covered (one per line, "Title: description")', 'Machine tuning: using the Yamaha PT-A1 app to set and check each note\nUnison tuning: daily practice on grand and upright pianos', 4)}
      <div class="fgrid">${inp('result', 'Result', 'e.g. tuning time came down from 4 hours to 2 hours 45 minutes.')}${inp('processCaption', 'Photo caption', 'e.g. Practical tuning on grand and upright pianos')}</div>
      <div class="pickrow">${pick('process1', 'Photo 1 (wide)')}${pick('process2', 'Photo 2 (tall)')}</div>
    </details>
    <details><summary>Final exam</summary>
      <p class="small muted">Scores come from the training (aural ${esc(tr.aural || '—')}/85, graph ${esc(tr.graph || '—')}/15, total ${esc(tr.total || '—')}/100).${tr.readings ? ' The tuning graph is drawn from the PT-A1 readings.' : ' Add PT-A1 readings to the training to include the graph.'}</p>
      <div class="fgrid">${inp('auralLabel', 'Aural score label', 'Unison tuning')}${inp('final.time', 'Time taken in the exam', 'e.g. 2 h 45 min', R.final.time)}</div>
      ${area('examComment', 'What does the graph show?', 'e.g. The red line (his tuning) follows the black line (target) closely across most of the piano. The only weak area is the last octave.', 3)}
    </details>
    <details><summary>Progress &amp; tips</summary>
      <div class="fgrid">${inp('final.hammer', 'Hammer control at the end', 'Good', R.final.hammer)}${inp('final.listening', 'Listening at the end', 'Improved', R.final.listening)}</div>
      ${inp('overallHeadline', 'Overall, in one line', 'e.g. Mr. Ayyappan did very well for his first level exam.')}
      ${area('overall', 'Overall comments', 'e.g. He came with a good base and worked hard during the week…', 3)}
      ${area('tips', 'Practice tips (one per line, "Title: description")', 'Last octave: practise tuning the last octave and check it with the PT-A1 app.', 3)}
    </details>
    <details><summary>Follow-up</summary>
      ${area('readyFor', 'Ready for', 'e.g. tuning showroom and music school pianos', 2)}${area('beforeNext', 'Before the next training', 'e.g. improve the last octave and bring tuning time close to 2 hours', 2)}
      ${inp('nextTraining', 'Next training', 'e.g. Q3 of FY27-28 (tentative)')}${inp('certificate', 'Certificate line', tr.result === 'Pass' ? 'awarded for completing the ' + tr.course + ' (' + certDates(tr) + ')' : 'leave empty if none')}
      <div class="pickrow">${pick('followup', 'Follow-up photo (e.g. certificate handover)')}${pick('trainee', 'Trainee photo')}</div>
    </details>
    <p class="err" id="ferr"></p>
    <div class="mact"><button type="button" class="btn" data-act="close">Close</button><button type="button" class="btn" id="repSave">Save</button><button class="btn primary" type="submit">Save &amp; make PowerPoint</button></div>
  </form>`, m => {
    const form = $('#repForm', m);
    m.addEventListener('change', async e => {
      const k = e.target.dataset && e.target.dataset.photo; if (!k || !e.target.files[0]) return;
      try { photos[k] = await shrinkPhoto(e.target.files[0], 1600); $('#pv_' + k, m).innerHTML = `<img src="${photos[k]}" alt="">`; } catch (err) { toast(err.message, 'err'); }
    });
    const collect = () => {
      const out = { dayOne: {}, final: {} };
      for (const [k, v] of new FormData(form).entries()) {
        const val = String(v).trim();
        if (k.indexOf('.') > 0) { const [a, b] = k.split('.'); out[a][b] = val; } else out[k] = val;
      }
      return out;
    };
    const save = async () => {
      const rep = collect();
      const j = await api('save_trainings', { trainings: [Object.assign({}, tr, { report: JSON.stringify(rep) })] });
      j.trainings.forEach(x => upsert('trainings', x)); derive();
      return rep;
    };
    $('#repSave', m).addEventListener('click', async e => {
      e.target.disabled = true;
      try { await save(); toast('Saved'); render(); } catch (err) { $('#ferr', m).textContent = err.message; }
      e.target.disabled = false;
    });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = form.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = 'Making the PowerPoint…';
      try {
        const rep = await save();
        await Promise.all([loadScript('vendor/pptxgen.bundle.js'), loadScript('report.js')]);
        const raw = PTA1.unpack(tr.readings);
        const graphPng = raw ? await TrainingReport.graphImage(raw, { name: t.name, model: rep.finalPiano || tr.model, pitch: rep.pitch, date: tr.endDate || tr.date, aural: tr.aural, graph: tr.graph, total: tr.total }) : null;
        const file = await TrainingReport.build({ tech: S.d.map[tr.techId] || t, training: S.data.trainings.find(x => x.id === tr.id), report: rep, photos, graphPng, org: CFG.CERT_ORG,
          fonts: { title: CFG.REPORT_TITLE_FONT, body: CFG.REPORT_BODY_FONT } });
        closeModal(); render(); toast('Downloaded ' + file);
      } catch (err) { $('#ferr', m).textContent = err.message; btn.disabled = false; btn.textContent = 'Save & make PowerPoint'; }
    });
  });
}
function shrinkPhoto(file, max) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), cv = document.createElement('canvas');
      cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url); res(cv.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Could not open that image.')); };
    img.src = url;
  });
}

// ------------------------------------------------------------------ events
document.addEventListener('submit', async e => {
  if (e.target.id !== 'loginForm') return;
  e.preventDefault();
  const btn = e.target.querySelector('button'); btn.disabled = true; btn.textContent = 'Logging in…';
  try {
    const j = await api('login', { username: $('#lu').value, password: $('#lp').value });
    S.token = j.token; S.user = j.user; saveAuth(); load();
  } catch (err) { $('#lerr').textContent = err.message; btn.disabled = false; btn.textContent = 'Log in'; }
});

document.addEventListener('click', async e => {
  if (e.target.closest('a.cbtn')) return;
  const go = e.target.closest('[data-go]');
  if (go) { location.hash = go.dataset.go; return; }
  const drop = $('#drop');
  if (drop && !e.target.closest('.menu')) drop.hidden = true;
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, id = el.dataset.id;
  if (el.tagName === 'A' && act !== 'gofind') return;
  e.preventDefault();
  switch (act) {
    case 'menu': drop.hidden = !drop.hidden; break;
    case 'reload': if (drop) drop.hidden = true; load(true); break;
    case 'logout': signOut(); break;
    case 'close': closeModal(); break;
    case 'clearfind': S.find = { q: '', country: '', skill: '', min: 'Capable', status: 'Active', flag: '' }; saveFind(); render(); break;
    case 'gofind': S.find = Object.assign(S.find, { country: el.dataset.country, skill: el.dataset.skill, min: S.matrixMin, status: 'Active', q: '', flag: '' }); saveFind(); location.hash = '#/find'; render(); break;
    case 'newtech': techForm(); break;
    case 'edittech': techForm(S.data.technicians.find(t => t.id === id)); break;
    case 'newtraining': trainingForm(null, el.dataset.ids ? el.dataset.ids.split(',') : id ? [id] : []); break;
    case 'edittraining': trainingForm(S.data.trainings.find(t => t.id === id)); break;
    case 'cert': certModal(id); break;
    case 'report': reportModal(id); break;
    case 'viewfile': viewFile(id, el.dataset.kind); break;
    case 'export': if (drop) drop.hidden = true; exportModal(); break;
    case 'togglefilters': S.showFilters = !S.showFilters; render(); break;
    case 'print': window.print(); break;
    case 'copycontacts': {
      const list = S.d.techs.filter(t => t.country === S.tripCountry && (!S.tripCity || t.city === S.tripCity) && (t.status === 'Active' || t.status === 'Candidate'));
      copyText(list.map(t => [t.name, t.company, t.city, t.phone, t.email].filter(Boolean).join(' | ')).join('\n')); break;
    }
    case 'showpin': showPin(S.d.map[id]); break;
    case 'giveaccess': {
      const t = S.d.map[id];
      if (!confirm(`Create a Piano Service Reports login for ${t.name}? A new ID and PIN will be added to the service reports sheet.`)) return;
      el.disabled = true;
      try {
        const j = await api('repair_access', { id });
        const raw = S.data.technicians.find(x => x.id === id); raw.repairId = j.repairId;
        if (S.data.repair && S.data.repair.technicians && !S.data.repair.technicians.some(r => r.repairId === j.repairId)) S.data.repair.technicians.push({ repairId: j.repairId, name: t.name, country: t.country, company: t.company, active: true });
        derive(); render(); loginModal(S.d.map[id], j.repairId, j.pin, !!j.created);
      } catch (err) { toast(err.message, 'err'); el.disabled = false; }
      break;
    }
    case 'linkrepair': {
      const rid = el.dataset.rid, sel = $(`[data-linksel="${CSS.escape(rid)}"]`);
      if (!sel || !sel.value) { toast('Choose who to link it to first.', 'err'); return; }
      const t = Object.assign({}, S.data.technicians.find(x => x.id === sel.value), { repairId: rid });
      delete t.photo;
      el.disabled = true;
      try { const j = await api('save_tech', { tech: t }); upsert('technicians', j.tech); derive(); render(); toast('Linked ' + rid + ' to ' + j.tech.name); }
      catch (err) { toast(err.message, 'err'); el.disabled = false; }
      break;
    }
    case 'addfromrepair': {
      const r = S.data.repair.technicians.find(x => x.repairId === el.dataset.rid);
      techForm(null, { name: r.name, country: r.country, company: r.company, repairId: r.repairId, phone: r.phone || '', email: r.email || '' });
      break;
    }
  }
});

document.addEventListener('input', e => {
  if (e.target.id === 'fq') { S.find.q = e.target.value; saveFind(); renderList(); }
  if (e.target.id === 'trq') { S.trainQ = e.target.value; render(); }
});
document.addEventListener('change', e => {
  const f = e.target.dataset.f;
  if (f) { S.find[f] = e.target.value; saveFind(); render(); }
  if (e.target.id === 'mmin') { S.matrixMin = e.target.value; render(); }
  if (e.target.id === 'tripc') { S.tripCity = ''; location.hash = '#/trip/' + encodeURIComponent(e.target.value); }
  if (e.target.id === 'tripcity') { S.tripCity = e.target.value; render(); }
  if (e.target.id === 'duec') { S.dueCountry = e.target.value; render(); }
  if (e.target.dataset.cmp) {
    const tid = e.target.dataset.tech;
    const ids = $$('[data-cmp]').filter(x => x.checked).map(x => x.dataset.cmp);
    S.compare = { techId: tid, ids }; render();
  }
});
function renderList() {
  // update only the results while typing, so the search box keeps focus
  const list = filtered(), box = $('.list'), head = $('.listhead span');
  if (!box) return render();
  box.innerHTML = list.map(card).join('') || '<div class="empty">No one matches. Try fewer filters.</div>';
  if (head) head.textContent = list.length + ' technician' + (list.length === 1 ? '' : 's');
}
function saveFind() { try { localStorage.setItem('techdb-find', JSON.stringify(S.find)); } catch (e) {} }

// ------------------------------------------------------------------ demo mode (made-up data, stays on this device)
const Demo = {
  key: 'techdb-demo-v1',
  db() {
    let d; try { d = JSON.parse(localStorage.getItem(this.key) || 'null'); } catch (e) {}
    if (!d) d = this.seed();
    return d;
  },
  put(d) { try { localStorage.setItem(this.key, JSON.stringify(d)); } catch (e) {} },
  seed() {
    const sk = o => Object.assign(Object.fromEntries(SKILLS.map(s => [s, ''])), o);
    const T = (id, name, country, city, company, status, emp, skills, extra) => Object.assign({ id, name, country, city, company, status, employment: emp, position: 'Piano Technician', phone: '', whatsapp: '', email: '', languages: '', experience: '', age: '', notes: '', repairId: '', photo: '', source: '', updatedAt: '', updatedBy: '', skills: sk(skills) }, extra || {});
    const technicians = [
      T('T0001', 'Omar Haddad', 'UAE', 'Dubai', 'Harmony Music LLC', 'Active', 'Full-time', { 'Machine Tuning': 'Expert', 'Aural Tuning': 'Capable', 'Upright Regulation': 'Capable', 'Repair': 'Capable' }, { phone: '+971 50 000 0001', email: 'omar@example.com', serviceFrom: '2017', repairId: 'AE-001', languages: 'Arabic, English' }),
      T('T0002', 'Ravi Menon', 'UAE', 'Abu Dhabi', 'Harmony Music LLC', 'Active', 'Full-time', { 'Machine Tuning': 'Capable', 'Upright Regulation': 'Basic' }, { phone: '+971 50 000 0002', experience: '3', repairId: 'AE-002' }),
      T('T0003', 'Dilnoza Karimova', 'Uzbekistan', 'Tashkent', 'Silk Road Pianos', 'Active', 'Freelance', { 'Aural Tuning': 'Capable', 'Upright Regulation': 'Capable', 'Grand Regulation': 'Basic', 'Voicing': 'Basic' }, { phone: '+998 90 000 0003', serviceFrom: '2014' }),
      T('T0004', 'Timur Abdullaev', 'Uzbekistan', 'Tashkent', 'State Conservatory', 'Active', 'Full-time', { 'Machine Tuning': 'Basic' }, { experience: '2' }),
      T('T0005', 'Pieter van Wyk', 'South Africa', 'Cape Town', 'Cape Keys', 'Active', 'Full-time', { 'Aural Tuning': 'Expert', 'Upright Regulation': 'Expert', 'Grand Regulation': 'Capable', 'Voicing': 'Capable', 'Repair': 'Expert' }, { email: 'pieter@example.com', experience: '30' }),
      T('T0006', 'Sipho Dlamini', 'South Africa', 'Johannesburg', 'Gauteng Piano Care', 'Check', 'Freelance', { 'Machine Tuning': 'Capable' }, { notes: 'No longer with Gauteng Piano Care?' }),
      T('T0007', 'Aibek Toktogulov', 'Kyrgyzstan', 'Bishkek', 'Ala-Too Music', 'Candidate', 'Candidate', {}, { notes: 'New candidate, very keen.' }),
      T('T0008', 'Layla Nasser', 'Oman', 'Muscat', 'Gulf Melody', 'Inactive', 'Full-time', { 'Aural Tuning': 'Capable' }, { notes: 'Moved to sales.' }),
    ];
    const base = PTA1.REF.map((v, i) => v + (Math.sin(i * 1.7) * 2.2) + (i > 70 ? 3 : 0));
    const better = PTA1.REF.map((v, i) => v + (Math.sin(i * 1.3) * 0.9));
    const rd = a => PTA1.pack(a.map(v => Math.round((v - 1.5) * 10) / 10));
    const R = (id, techId, date, approx, course, type, result, extra) => Object.assign({ id, techId, techName: technicians.find(t => t.id === techId).name, date, approx, course, type, level: '', location: '', trainer: 'Anindu Bandara', result, aural: '', graph: '', total: '', model: '', readings: '', notes: '', link: '', recordedBy: 'Demo', recordedAt: '' }, extra || {});
    const trainings = [
      R('TR0001', 'T0001', '2025-03-10', '', 'Machine Tuning Course', 'Course', 'Pass', { level: 'Level 1', location: 'Dubai', aural: '62', graph: '9', total: '71', model: 'U1', readings: rd(base) }),
      R('TR0002', 'T0001', '2026-11-23', '', 'Machine Tuning Course', 'Course', 'Pass', { level: 'Level 2', location: 'Dubai', aural: '74', graph: '13.5', total: '87.5', model: 'U1', readings: rd(better) }),
      R('TR0003', 'T0002', '2026-11-23', '', 'Machine Tuning Course', 'Course', 'In progress', { level: 'Level 1', location: 'Dubai' }),
      R('TR0004', 'T0003', '2022-05-01', 'Month only', 'Grand Piano Regulation Workshop', 'Workshop', 'Attended', { location: 'Tashkent' }),
      R('TR0005', 'T0004', '2022-05-01', 'Month only', 'Grand Piano Regulation Workshop', 'Workshop', 'Attended', { location: 'Tashkent' }),
      R('TR0006', 'T0005', '2021-08-01', 'Month only', 'Upright Piano Regulation Webinar', 'Webinar', 'Attended'),
      R('TR0007', 'T0006', '2015-01-01', 'Year only', 'YMGF Seminar', 'Seminar', 'Attended'),
    ];
    const d = { technicians, trainings, logins: { 'AE-001': '4821', 'AE-002': '7310', 'UZ-001': '5566' } };
    this.put(d); return d;
  },
  repair(d) {
    const ago = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
    const techs = [{ repairId: 'AE-001', name: 'Omar Haddad', country: 'UAE', company: 'Harmony Music LLC', active: true },
      { repairId: 'AE-002', name: 'Ravi Menon', country: 'UAE', company: 'Harmony Music LLC', active: true },
      { repairId: 'UZ-001', name: 'Dilnoza Karimova', country: 'Uzbekistan', company: 'Silk Road Pianos', active: true }];
    d.technicians.forEach(t => { if (t.repairId && !techs.some(r => r.repairId === t.repairId)) techs.push({ repairId: t.repairId, name: t.name, country: t.country, company: t.company, active: true }); });
    const months = {}; for (let i = 0; i < 10; i++) { const m = new Date(Date.now() - i * 30 * 864e5).toISOString().slice(0, 7); months[m] = 2 + (i * 7) % 5; }
    return { connected: true, sheetName: 'Piano Service Reports (demo)', technicians: techs, stats: {
      'AE-001': { reports: 38, last: ago(6), first: ago(320), reRepairs: 2, services: { Tuning: 31, Regulation: 9, Repair: 7, Voicing: 2 }, models: { U1J: 12, B1: 9, C3X: 5, GB1K: 4 }, months,
        recent: [{ date: ago(6), model: 'U1J', services: 'Tuning', comments: 'Routine tuning at a music school.' }, { date: ago(13), model: 'C3X', services: 'Tuning, Regulation', comments: 'Concert prep, let-off adjusted.' }, { date: ago(20), model: 'B1', services: 'Repair', comments: 'Sticky key fixed (swollen bushing).', re: true }] },
      'AE-002': { reports: 4, last: ago(170), first: ago(260), reRepairs: 0, services: { Tuning: 4 }, models: { B1: 3, U1J: 1 }, months: {}, recent: [{ date: ago(170), model: 'B1', services: 'Tuning', comments: '' }] },
    } };
  },
  async api(action, b) {
    await new Promise(r => setTimeout(r, 250));
    const d = this.db();
    const ok = o => Object.assign({ ok: true }, o);
    switch (action) {
      case 'login':
        if (String(b.username).trim().toLowerCase() === 'demo' && b.password === 'demo') return ok({ token: 'demo', user: { username: 'demo', name: 'Demo User', role: 'Owner' } });
        throw new Error('Wrong username or password. (Demo: demo / demo)');
      case 'logout': return ok();
      case 'load': return ok({ me: { username: 'demo', name: 'Demo User', role: 'Owner' }, technicians: d.technicians, trainings: d.trainings, repair: this.repair(d), settings: { dueMonths: 24, idleDays: 120, certTemplate: true }, sheetUrl: '', generatedAt: new Date().toISOString() });
      case 'save_tech': {
        const t = Object.assign({}, b.tech);
        if (!t.name) throw new Error('Name is required.');
        const i = d.technicians.findIndex(x => x.id === t.id);
        if (i < 0) t.id = 'T' + String(Math.max(0, ...d.technicians.map(x => +x.id.slice(1))) + 1).padStart(4, '0');
        const old = i >= 0 ? d.technicians[i] : {};
        if (t.photo === undefined) t.photo = old.photo || '';
        t.updatedAt = new Date().toISOString().slice(0, 16).replace('T', ' '); t.updatedBy = 'Demo User';
        t.ageYear = t.age ? String(new Date().getFullYear()) : '';
        if (i >= 0) d.technicians[i] = Object.assign({}, old, t); else d.technicians.push(t);
        d.trainings.forEach(x => { if (x.techId === t.id) x.techName = t.name; });
        this.put(d);
        return ok({ tech: d.technicians.find(x => x.id === t.id), sync: t.repairId ? { ok: true, message: 'Saved. Service reports app updated too (demo).' } : null });
      }
      case 'save_trainings': {
        const out = b.trainings.map(t => {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(t.date)) throw new Error('Please pick the training date.');
          if (!t.course) throw new Error('Please enter the course name.');
          const i = d.trainings.findIndex(x => x.id === t.id);
          if (i < 0) t.id = 'TR' + String(Math.max(0, ...d.trainings.map(x => +x.id.slice(2))) + 1).padStart(4, '0');
          t.techName = (d.technicians.find(x => x.id === t.techId) || {}).name || '';
          if (i >= 0) d.trainings[i] = Object.assign({}, d.trainings[i], t); else d.trainings.push(Object.assign({ recordedBy: 'Demo User', recordedAt: '' }, t));
          return d.trainings.find(x => x.id === t.id);
        });
        this.put(d); return ok({ trainings: out });
      }
      case 'delete_training': d.trainings = d.trainings.filter(x => x.id !== b.id); this.put(d); return ok();
      case 'upload_file': {
        const t = d.trainings.find(x => x.id === b.trainingId); if (!t) throw new Error('Training not found.');
        const fid = 'demo_' + Date.now();
        try { sessionStorage.setItem('techdb-file-' + fid, b.data); } catch (e) { throw new Error('Demo mode can only keep small files.'); }
        t[b.kind + 'File'] = [fid, b.name, b.mime].join('|'); this.put(d); return ok({ training: t });
      }
      case 'get_file': {
        const t = d.trainings.find(x => x.id === b.trainingId); const p = String((t || {})[b.kind + 'File'] || '').split('|');
        const data = p[0] && sessionStorage.getItem('techdb-file-' + p[0]);
        if (!data) throw new Error('No file attached (demo files last until the tab is closed).');
        return ok({ name: p[1], mime: p[2], data });
      }
      case 'delete_file': { const t = d.trainings.find(x => x.id === b.trainingId); t[b.kind + 'File'] = ''; this.put(d); return ok({ training: t }); }
      case 'repair_access': {
        const t = d.technicians.find(x => x.id === b.id);
        if (t.repairId) return ok({ repairId: t.repairId, pin: d.logins[t.repairId] || '0000', existed: true });
        if (!t.country) throw new Error('Add the country first.');
        const code = { UAE: 'AE', Uzbekistan: 'UZ', 'South Africa': 'ZA', Kyrgyzstan: 'KG', Oman: 'OM' }[t.country] || t.country.slice(0, 2).toUpperCase();
        let n = 1, id; do { id = code + '-' + String(n++).padStart(3, '0'); } while (d.logins[id]);
        d.logins[id] = String(1000 + Math.floor(Math.random() * 9000)); t.repairId = id; this.put(d);
        return ok({ repairId: id, pin: d.logins[id], created: true });
      }
      case 'repair_pin': return ok({ pin: d.logins[b.repairId] || '0000' });
      case 'cert_template': {
        const r = await fetch('demo-certificate-template.pdf').catch(() => null);
        if (!r || !r.ok) throw new Error('Demo mode has no official certificate. Set it up as in the README, or choose the simple certificate.');
        const buf = new Uint8Array(await r.arrayBuffer()); let bin = ''; for (let i = 0; i < buf.length; i += 32768) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 32768));
        return ok({ pdf: btoa(bin) });
      }
    }
    throw new Error('Unknown action');
  },
};

// ------------------------------------------------------------------ start
if (S.token) load(); else render();
})();
