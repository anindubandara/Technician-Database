/**
 * Technician Database: Google Apps Script backend
 * ---------------------------------------------------------------
 * Paste this whole file into Extensions → Apps Script of the
 * "Technician Database" Google Sheet, run setup() once, then deploy
 * as a Web app (see README).
 *
 * Tabs it uses:
 *   Technicians: one row per technician (the master list)
 *   Trainings:   one row per person per training
 *   Users:       who can open the app (you and your colleagues)
 */

// ===================== SETTINGS =====================
const SETTINGS = {
  // ID of the Piano Service Reports Google Sheet: the long code in its URL,
  // between /d/ and /edit. Leave empty until you are ready to connect the two apps.
  REPAIR_SHEET_ID: '',
  TRAINING_DUE_MONTHS: 24,   // flag anyone whose last training is older than this
  REPAIR_IDLE_DAYS: 120,     // flag repair-app users with no report for this many days
  SESSION_DAYS: 30,          // how long a login stays signed in on a device
  MAX_FAILED_LOGINS: 8,      // wrong passwords allowed before a 15-minute lockout
  BRIEF_KEY: '',             // optional secret for the daily brief link (see README)
  // Google Drive file ID of the official certificate PDF (the fillable one). Kept in your Drive,
  // not on GitHub, so only people who can log in can make certificates. See README.
  CERT_TEMPLATE_FILE_ID: '',
};
// ====================================================

const SKILLS = ['Machine Tuning', 'Aural Tuning', 'Upright Regulation', 'Grand Regulation', 'Voicing', 'Repair', 'Disklavier'];
const TECH_HEADERS = ['ID', 'Name', 'Status', 'Employment', 'Company', 'Position', 'Country', 'City', 'Phone', 'WhatsApp', 'Email',
  'Languages', 'Experience (years)', 'Service From', 'Age', 'Age Year'].concat(SKILLS).concat(['Notes', 'Repair App ID', 'Photo', 'Source Report', 'Updated At', 'Updated By']);
const TRAIN_HEADERS = ['Training ID', 'Technician ID', 'Technician Name', 'Date', 'Date Approximate', 'Course', 'Type', 'Level', 'Location',
  'Trainer', 'Result', 'Aural Score', 'Graph Score', 'Total Score', 'Piano Model', 'PT-A1 Readings', 'Notes', 'Report Link', 'Recorded By', 'Recorded At',
  'End Date', 'Certificate No', 'Report Data', 'Report File', 'Graph File'];
const USER_HEADERS = ['Username', 'Password', 'Name', 'Role', 'Active'];
const TECH_KEYS = {
  'ID': 'id', 'Name': 'name', 'Status': 'status', 'Employment': 'employment', 'Company': 'company', 'Position': 'position',
  'Country': 'country', 'City': 'city', 'Phone': 'phone', 'WhatsApp': 'whatsapp', 'Email': 'email', 'Languages': 'languages',
  'Experience (years)': 'experience', 'Service From': 'serviceFrom', 'Age': 'age', 'Age Year': 'ageYear', 'Notes': 'notes', 'Repair App ID': 'repairId', 'Photo': 'photo',
  'Source Report': 'source', 'Updated At': 'updatedAt', 'Updated By': 'updatedBy',
};
const TRAIN_KEYS = {
  'Training ID': 'id', 'Technician ID': 'techId', 'Technician Name': 'techName', 'Date': 'date', 'Date Approximate': 'approx',
  'Course': 'course', 'Type': 'type', 'Level': 'level', 'Location': 'location', 'Trainer': 'trainer', 'Result': 'result',
  'Aural Score': 'aural', 'Graph Score': 'graph', 'Total Score': 'total', 'Piano Model': 'model', 'PT-A1 Readings': 'readings',
  'Notes': 'notes', 'Report Link': 'link', 'Recorded By': 'recordedBy', 'Recorded At': 'recordedAt',
  'End Date': 'endDate', 'Certificate No': 'certNo', 'Report Data': 'report', 'Report File': 'reportFile', 'Graph File': 'graphFile',
};
const FILE_COLS = { report: 'Report File', graph: 'Graph File' };
const FILE_TYPES = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' };
const MAX_FILE_MB = 15;
const STATUSES = ['Active', 'Candidate', 'Check', 'Inactive', 'Archived'];
const LEVELS = ['Basic', 'Capable', 'Expert'];
const COUNTRY_CODES = {
  'UAE': 'AE', 'Saudi Arabia': 'SA', 'Qatar': 'QA', 'Bahrain': 'BH', 'Oman': 'OM', 'Kuwait': 'KW', 'Lebanon': 'LB', 'Syria': 'SY',
  'Jordan': 'JO', 'Iraq': 'IQ', 'Iran': 'IR', 'Egypt': 'EG', 'Morocco': 'MA', 'Algeria': 'DZ', 'Tunisia': 'TN', 'Libya': 'LY',
  'South Africa': 'ZA', 'Kenya': 'KE', 'Nigeria': 'NG', 'Mauritius': 'MU', 'Ghana': 'GH', 'Uzbekistan': 'UZ', 'Kyrgyzstan': 'KG',
  'Kazakhstan': 'KZ', 'Tajikistan': 'TJ', 'Turkmenistan': 'TM', 'Azerbaijan': 'AZ', 'Georgia': 'GE', 'Armenia': 'AM', 'Ukraine': 'UA',
};

// ---------------------------------------------------------------
// One-time setup
// ---------------------------------------------------------------
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tech = ensureSheet_(ss, 'Technicians', TECH_HEADERS);
  const train = ensureSheet_(ss, 'Trainings', TRAIN_HEADERS);
  const users = ss.getSheetByName('Users') || ss.insertSheet('Users');
  let msg = 'Setup complete.';
  if (users.getLastRow() === 0) {
    users.getRange(1, 1, 1, USER_HEADERS.length).setValues([USER_HEADERS]);
    const pass = randomPassword_();
    users.getRange(2, 1, 1, USER_HEADERS.length).setValues([['anindu', pass, 'Anindu Bandara', 'Owner', true]]);
    msg += '\n\nYour login:\n  Username: anindu\n  Password: ' + pass + '\n(Change it on the Users tab whenever you like.)';
  }
  users.getRange('A:B').setNumberFormat('@');
  users.getRange('D2:D200').setDataValidation(listRule_(['Owner', 'Editor', 'Viewer']));
  users.getRange('E2:E200').insertCheckboxes();
  styleHeader_(users, USER_HEADERS.length);

  [tech, train].forEach(sh => sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).setNumberFormat('@'));
  const th = headerMap_(tech);
  tech.getRange(2, th['Status'] + 1, 999, 1).setDataValidation(listRule_(STATUSES));
  SKILLS.forEach(s => tech.getRange(2, th[s] + 1, 999, 1).setDataValidation(listRule_(LEVELS)));
  tech.setColumnWidth(th['Photo'] + 1, 80);
  const rh = headerMap_(train);
  train.getRange(2, rh['Result'] + 1, 999, 1).setDataValidation(listRule_(['Attended', 'Pass', 'Fail', 'In progress'], true));

  const sheet1 = ss.getSheetByName('Sheet1');
  if (sheet1 && sheet1.getLastRow() === 0 && ss.getSheets().length > 3) ss.deleteSheet(sheet1);

  if (SETTINGS.REPAIR_SHEET_ID) {
    try { msg += '\n\nConnected to "' + SpreadsheetApp.openById(SETTINGS.REPAIR_SHEET_ID).getName() + '".'; }
    catch (e) { msg += '\n\nCould not open the service reports sheet. Check REPAIR_SHEET_ID and that this Google account can edit it.'; }
  }
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { console.log(msg); }
}

function ensureSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  // add any missing columns at the end (never removes or reorders yours)
  const have = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getDisplayValues()[0].map(String);
  headers.filter(h => have.indexOf(h) < 0).forEach(h => {
    const col = sh.getLastColumn() + 1;
    if (col > sh.getMaxColumns()) sh.insertColumnAfter(sh.getMaxColumns());
    sh.getRange(1, col).setValue(h);
  });
  styleHeader_(sh, sh.getLastColumn());
  sh.setFrozenColumns(2);
  return sh;
}
function styleHeader_(sh, n) {
  sh.getRange(1, 1, 1, n).setFontWeight('bold').setBackground('#0f3d5c').setFontColor('#ffffff');
  sh.setFrozenRows(1);
}
function listRule_(vals, allowOther) {
  return SpreadsheetApp.newDataValidation().requireValueInList(vals, true).setAllowInvalid(!!allowOther).build();
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Technician Database')
    .addItem('Run setup', 'setup')
    .addItem('Test the service reports connection', 'testRepairConnection')
    .addToUi();
}
function testRepairConnection() {
  let msg;
  try {
    const r = repairSheets_();
    msg = r ? 'Connected to "' + r.ss.getName() + '". It has ' + Math.max(0, r.tech.getLastRow() - 1) + ' technician logins.' : 'REPAIR_SHEET_ID is empty.';
  } catch (e) { msg = 'Not connected: ' + e.message; }
  SpreadsheetApp.getUi().alert(msg);
}

// ---------------------------------------------------------------
// Web app entry points
// ---------------------------------------------------------------
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.brief) {
    if (!SETTINGS.BRIEF_KEY || p.brief !== SETTINGS.BRIEF_KEY) return text_('Wrong key.');
    return p.format === 'json' ? json_(briefData_()) : text_(briefText_());
  }
  return json_({ ok: true, app: 'Technician Database', message: 'The server is running.' });
}

function doPost(e) {
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (req.action === 'login') return json_(login_(req.username, req.password));
    const user = session_(req.token);
    switch (req.action) {
      case 'logout': PropertiesService.getScriptProperties().deleteProperty('sess_' + req.token); return json_({ ok: true });
      case 'load': return json_(Object.assign({ ok: true }, loadAll_(user)));
      case 'save_tech': need_(user, 'Editor'); return json_(withLock_(() => saveTech_(user, req.tech)));
      case 'save_trainings': need_(user, 'Editor'); return json_(withLock_(() => saveTrainings_(user, req.trainings)));
      case 'delete_training': need_(user, 'Editor'); return json_(withLock_(() => deleteTraining_(req.id)));
      case 'repair_access': need_(user, 'Owner'); return json_(withLock_(() => repairAccess_(user, req.id)));
      case 'repair_pin': need_(user, 'Owner'); return json_(repairPin_(req.repairId));
      case 'cert_template': need_(user, 'Editor'); return json_(certTemplate_());
      case 'upload_file': need_(user, 'Editor'); return json_(withLock_(() => uploadFile_(user, req)));
      case 'get_file': return json_(getFile_(req.trainingId, req.kind));
      case 'delete_file': need_(user, 'Editor'); return json_(withLock_(() => deleteFile_(req.trainingId, req.kind)));
      default: throw appError_('Unknown action', 'BAD_REQUEST');
    }
  } catch (err) {
    if (err && err.appCode) return json_({ ok: false, error: err.message, code: err.appCode });
    console.error(err && err.stack || err);
    return json_({ ok: false, error: 'Server error: ' + (err && err.message || err), code: 'SERVER' });
  }
}

// ---------------------------------------------------------------
// Logins (Users tab)
// ---------------------------------------------------------------
function login_(username, password) {
  username = String(username || '').trim().toLowerCase();
  password = String(password || '');
  if (!username || !password) throw appError_('Enter your username and password.', 'AUTH');
  const cache = CacheService.getScriptCache();
  const failKey = 'fail_' + username;
  const fails = Number(cache.get(failKey) || 0);
  if (fails >= SETTINGS.MAX_FAILED_LOGINS) throw appError_('Too many wrong passwords. Try again in 15 minutes.', 'LOCKED');
  const rows = sheet_('Users').getDataRange().getDisplayValues();
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (String(r[0]).trim().toLowerCase() !== username) continue;
    if (!r[1] || r[1] !== password) break;
    if (String(r[4]).toUpperCase() !== 'TRUE') throw appError_('This login is switched off.', 'INACTIVE');
    cache.remove(failKey);
    const user = { username: username, name: String(r[2] || username), role: normRole_(r[3]) };
    const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    const props = PropertiesService.getScriptProperties();
    cleanSessions_(props);
    props.setProperty('sess_' + token, JSON.stringify({ u: username, exp: Date.now() + SETTINGS.SESSION_DAYS * 864e5 }));
    return { ok: true, token: token, user: user };
  }
  cache.put(failKey, String(fails + 1), 15 * 60);
  throw appError_('Wrong username or password.', 'AUTH');
}
function session_(token) {
  if (!token) throw appError_('Please log in.', 'AUTH');
  const raw = PropertiesService.getScriptProperties().getProperty('sess_' + token);
  if (!raw) throw appError_('Please log in again.', 'AUTH');
  const s = JSON.parse(raw);
  if (s.exp < Date.now()) throw appError_('Your login has expired. Please log in again.', 'AUTH');
  // re-check the Users tab every time, so switching someone off works immediately
  const rows = sheet_('Users').getDataRange().getDisplayValues();
  const r = rows.find((x, i) => i > 0 && String(x[0]).trim().toLowerCase() === s.u);
  if (!r || String(r[4]).toUpperCase() !== 'TRUE') throw appError_('This login is switched off.', 'AUTH');
  return { username: s.u, name: String(r[2] || s.u), role: normRole_(r[3]) };
}
function cleanSessions_(props) {
  const all = props.getProperties();
  Object.keys(all).forEach(k => {
    if (k.indexOf('sess_') !== 0) return;
    try { if (JSON.parse(all[k]).exp < Date.now()) props.deleteProperty(k); } catch (e) { props.deleteProperty(k); }
  });
}
function normRole_(r) { r = String(r || '').trim().toLowerCase(); return r === 'owner' ? 'Owner' : r === 'editor' ? 'Editor' : 'Viewer'; }
function need_(user, role) {
  const rank = { Viewer: 1, Editor: 2, Owner: 3 };
  if (rank[user.role] < rank[role]) throw appError_(role === 'Owner' ? 'Only the owner can do this.' : 'Your login can only view.', 'FORBIDDEN');
}

// ---------------------------------------------------------------
// Load everything the app needs in one call
// ---------------------------------------------------------------
function loadAll_(user) {
  const trainings = readObjects_(sheet_('Trainings'), TRAIN_KEYS);
  let repair = { connected: false };
  let technicians;
  if (SETTINGS.REPAIR_SHEET_ID) {
    try {
      repair = repairData_();
      repair.updatedByTechs = withLock_(() => pullFromRepair_(repair.technicians));
    } catch (e) { repair = { connected: false, error: e.message }; }
  }
  technicians = readObjects_(sheet_('Technicians'), TECH_KEYS, SKILLS);
  return {
    me: user, technicians: technicians, trainings: trainings, repair: repair,
    settings: { dueMonths: SETTINGS.TRAINING_DUE_MONTHS, idleDays: SETTINGS.REPAIR_IDLE_DAYS, certTemplate: !!SETTINGS.CERT_TEMPLATE_FILE_ID },
    sheetUrl: user.role === 'Owner' ? SpreadsheetApp.getActiveSpreadsheet().getUrl() : '',
    generatedAt: new Date().toISOString(),
  };
}

function readObjects_(sh, keys, skills) {
  if (sh.getLastRow() < 2) return [];
  const vals = sh.getDataRange().getDisplayValues();
  const head = vals[0];
  return vals.slice(1).filter(r => r[0]).map(r => {
    const o = {};
    head.forEach((h, i) => { if (keys[h]) o[keys[h]] = r[i]; });
    if (skills) { o.skills = {}; skills.forEach(s => { const i = head.indexOf(s); o.skills[s] = i >= 0 ? r[i] : ''; }); }
    return o;
  });
}

// ---------------------------------------------------------------
// Technicians
// ---------------------------------------------------------------
function saveTech_(user, t) {
  if (!t || typeof t !== 'object') throw appError_('Missing technician data.', 'BAD_REQUEST');
  const name = clean_(t.name, 120);
  if (!name) throw appError_('Name is required.', 'INVALID');
  const sh = sheet_('Technicians');
  const h = headerMap_(sh);
  let rowNum = t.id ? findRow_(sh, h['ID'], t.id) : -1;
  let id = t.id;
  if (rowNum < 0) { id = nextId_(sh, h['ID'], 'T', 4); rowNum = sh.getLastRow() + 1; }
  const row = rowNum <= sh.getLastRow() ? sh.getRange(rowNum, 1, 1, sh.getLastColumn()).getValues()[0] : new Array(sh.getLastColumn()).fill('');
  const set = (header, v) => { if (h[header] != null) row[h[header]] = safe_(v); };
  set('ID', id);
  set('Name', name);
  set('Status', STATUSES.indexOf(t.status) >= 0 ? t.status : 'Active');
  ['employment', 'company', 'position', 'country', 'city', 'phone', 'whatsapp', 'email', 'languages', 'notes', 'source'].forEach(k => {
    const header = Object.keys(TECH_KEYS).find(x => TECH_KEYS[x] === k);
    set(header, clean_(t[k], k === 'notes' ? 5000 : 300));
  });
  set('Experience (years)', clean_(t.experience, 10));
  const since = clean_(t.serviceFrom, 4);
  if (since && (!/^\d{4}$/.test(since) || Number(since) < 1950 || Number(since) > new Date().getFullYear())) throw appError_('"Service from" should be a year, e.g. 2017.', 'INVALID');
  set('Service From', since);
  // Age is stored with the year it was true for, so the app can add a year every year by itself
  const age = clean_(t.age, 3);
  if (age && (!/^\d{1,2}$/.test(age) || Number(age) < 14)) throw appError_('Age should be a number, e.g. 34.', 'INVALID');
  set('Age', age);
  set('Age Year', age ? String(new Date().getFullYear()) : '');
  SKILLS.forEach(s => set(s, LEVELS.indexOf((t.skills || {})[s]) >= 0 ? t.skills[s] : ''));
  set('Repair App ID', clean_(t.repairId, 40).toUpperCase());
  if (t.photo !== undefined) {
    const p = String(t.photo || '');
    if (p && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p)) throw appError_('The photo is not a valid image.', 'INVALID');
    if (p.length > 48000) throw appError_('The photo is too large.', 'INVALID');
    row[h['Photo']] = p;
  }
  set('Updated At', Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm'));
  set('Updated By', user.name);
  sh.getRange(rowNum, 1, 1, row.length).setNumberFormat('@').setValues([row.map(v => v == null ? '' : String(v))]);

  // keep the service reports app in step (name, country, company, active)
  let sync = null;
  const repairId = row[h['Repair App ID']];
  if (repairId && SETTINGS.REPAIR_SHEET_ID) {
    try {
      const contact = {}; ['Phone', 'WhatsApp', 'Email', 'City'].forEach(k => { contact[k] = String(row[h[k]] || '').replace(/^'/, ''); });
      sync = pushToRepair_(repairId, row[h['Name']], row[h['Country']], row[h['Company']], ['Inactive', 'Archived'].indexOf(row[h['Status']]) < 0, contact);
    }
    catch (e) { sync = { ok: false, message: 'Saved, but the service reports app was not updated: ' + e.message }; }
  }
  const saved = readObjects_(sh, TECH_KEYS, SKILLS).find(x => x.id === id);
  return { ok: true, tech: saved, sync: sync };
}

// ---------------------------------------------------------------
// Trainings
// ---------------------------------------------------------------
function saveTrainings_(user, list) {
  if (!Array.isArray(list) || !list.length) throw appError_('Nothing to save.', 'BAD_REQUEST');
  if (list.length > 200) throw appError_('Too many at once.', 'BAD_REQUEST');
  const sh = sheet_('Trainings');
  const h = headerMap_(sh);
  const techs = readObjects_(sheet_('Technicians'), TECH_KEYS);
  const names = {}; techs.forEach(t => { names[t.id] = t.name; });
  const now = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
  const ids = [];
  list.forEach(t => {
    if (!names[t.techId]) throw appError_('Unknown technician ' + t.techId + '.', 'INVALID');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(t.date || ''))) throw appError_('Please pick the training date.', 'INVALID');
    if (!clean_(t.course, 200)) throw appError_('Please enter the course name.', 'INVALID');
    const readings = clean_(t.readings, 1200);
    if (readings && !/^[-0-9.,N ]+$/i.test(readings)) throw appError_('The PT-A1 readings look wrong.', 'INVALID');
    let rowNum = t.id ? findRow_(sh, h['Training ID'], t.id) : -1;
    let id = t.id;
    if (rowNum < 0) { id = nextId_(sh, h['Training ID'], 'TR', 4); rowNum = sh.getLastRow() + 1; }
    const row = rowNum <= sh.getLastRow() ? sh.getRange(rowNum, 1, 1, sh.getLastColumn()).getValues()[0] : new Array(sh.getLastColumn()).fill('');
    const set = (header, v) => { if (h[header] != null) row[h[header]] = safe_(v); };
    set('Training ID', id);
    set('Technician ID', t.techId);
    set('Technician Name', names[t.techId]);
    set('Date', t.date);
    set('Date Approximate', ['', 'Month only', 'Year only'].indexOf(t.approx) >= 0 ? t.approx : '');
    if (t.endDate && !/^\d{4}-\d{2}-\d{2}$/.test(String(t.endDate))) throw appError_('The end date looks wrong.', 'INVALID');
    if (t.endDate && t.endDate < t.date) throw appError_('The end date is before the start date.', 'INVALID');
    set('End Date', t.endDate || '');
    if (t.certNo !== undefined) set('Certificate No', clean_(t.certNo, 40));
    if (t.report !== undefined) {
      const rep = clean_(t.report, 45000);
      if (rep) { try { JSON.parse(rep); } catch (e) { throw appError_('The training report details could not be saved.', 'INVALID'); } }
      row[h['Report Data']] = rep;
    }
    ['course', 'type', 'level', 'location', 'trainer', 'result', 'model', 'notes', 'link'].forEach(k => {
      const header = Object.keys(TRAIN_KEYS).find(x => TRAIN_KEYS[x] === k);
      set(header, clean_(t[k], k === 'notes' ? 5000 : 300));
    });
    ['aural', 'graph', 'total'].forEach(k => {
      const header = Object.keys(TRAIN_KEYS).find(x => TRAIN_KEYS[x] === k);
      const v = clean_(t[k], 10);
      if (v && !isFinite(Number(v))) throw appError_('Scores must be numbers.', 'INVALID');
      set(header, v);
    });
    row[h['PT-A1 Readings']] = readings;
    if (!row[h['Recorded By']]) { set('Recorded By', user.name); set('Recorded At', now); }
    sh.getRange(rowNum, 1, 1, row.length).setNumberFormat('@').setValues([row.map(v => v == null ? '' : String(v))]);
    ids.push(id);
  });
  const all = readObjects_(sh, TRAIN_KEYS);
  return { ok: true, trainings: all.filter(x => ids.indexOf(x.id) >= 0) };
}

function deleteTraining_(id) {
  const sh = sheet_('Trainings');
  const h = headerMap_(sh);
  const rowNum = findRow_(sh, h['Training ID'], id);
  if (rowNum > 0) {
    Object.keys(FILE_COLS).forEach(k => { if (h[FILE_COLS[k]] != null) trashFile_(sh.getRange(rowNum, h[FILE_COLS[k]] + 1).getDisplayValue()); });
    sh.deleteRow(rowNum);
  }
  return { ok: true };
}

// ---------------------------------------------------------------
// Training files (report and tuning graph, PDF or picture), kept in a private Drive folder.
// The sheet stores "fileId|name|type"; the app fetches files through the script, so nothing is shared publicly.
// ---------------------------------------------------------------
function filesFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('FILES_FOLDER_ID');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* make a new one */ } }
  const folder = DriveApp.createFolder('Technician Database Files');
  props.setProperty('FILES_FOLDER_ID', folder.getId());
  return folder;
}
function trashFile_(cell) {
  const id = String(cell || '').split('|')[0];
  if (id) { try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { /* already gone */ } }
}
function trainingRow_(trainingId) {
  const sh = sheet_('Trainings');
  const h = headerMap_(sh);
  const rowNum = findRow_(sh, h['Training ID'], trainingId);
  if (rowNum < 0) throw appError_('Training not found.', 'NOT_FOUND');
  return { sh: sh, h: h, rowNum: rowNum };
}
function uploadFile_(user, req) {
  const col = FILE_COLS[req.kind];
  if (!col) throw appError_('Unknown file kind.', 'BAD_REQUEST');
  const ext = FILE_TYPES[req.mime];
  if (!ext) throw appError_('Please choose a PDF, JPG or PNG file.', 'INVALID');
  const bytes = Utilities.base64Decode(String(req.data || ''));
  if (!bytes.length) throw appError_('The file is empty.', 'INVALID');
  if (bytes.length > MAX_FILE_MB * 1024 * 1024) throw appError_('The file is larger than ' + MAX_FILE_MB + ' MB.', 'INVALID');
  const t = trainingRow_(req.trainingId);
  const row = t.sh.getRange(t.rowNum, 1, 1, t.sh.getLastColumn()).getDisplayValues()[0];
  const label = req.kind === 'report' ? 'Training report' : 'Tuning graph';
  const name = [row[t.h['Date']], row[t.h['Technician Name']], row[t.h['Course']], label].filter(Boolean).join(' - ').replace(/[\\/:*?"<>|]+/g, ' ') + '.' + ext;
  const file = filesFolder_().createFile(Utilities.newBlob(bytes, req.mime, name));
  file.setDescription('Uploaded to the Technician Database by ' + user.name + ' (' + req.trainingId + ')');
  trashFile_(row[t.h[col]]);
  t.sh.getRange(t.rowNum, t.h[col] + 1).setNumberFormat('@').setValue([file.getId(), name, req.mime].join('|'));
  return { ok: true, training: readObjects_(t.sh, TRAIN_KEYS).find(x => x.id === req.trainingId) };
}
function getFile_(trainingId, kind) {
  const col = FILE_COLS[kind];
  if (!col) throw appError_('Unknown file kind.', 'BAD_REQUEST');
  const t = trainingRow_(trainingId);
  const parts = String(t.sh.getRange(t.rowNum, t.h[col] + 1).getDisplayValue() || '').split('|');
  if (!parts[0]) throw appError_('No file attached.', 'NOT_FOUND');
  let blob;
  try { blob = DriveApp.getFileById(parts[0]).getBlob(); } catch (e) { throw appError_('The file was not found in Google Drive. It may have been deleted.', 'NOT_FOUND'); }
  return { ok: true, name: parts[1] || blob.getName(), mime: parts[2] || blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) };
}
function deleteFile_(trainingId, kind) {
  const col = FILE_COLS[kind];
  if (!col) throw appError_('Unknown file kind.', 'BAD_REQUEST');
  const t = trainingRow_(trainingId);
  const cell = t.sh.getRange(t.rowNum, t.h[col] + 1);
  trashFile_(cell.getDisplayValue());
  cell.setValue('');
  return { ok: true, training: readObjects_(t.sh, TRAIN_KEYS).find(x => x.id === trainingId) };
}

// ---------------------------------------------------------------
// Piano Service Reports connection
// ---------------------------------------------------------------
function repairSheets_() {
  if (!SETTINGS.REPAIR_SHEET_ID) return null;
  const ss = SpreadsheetApp.openById(SETTINGS.REPAIR_SHEET_ID);
  const tech = ss.getSheetByName('Technicians');
  const rep = ss.getSheetByName('Reports');
  if (!tech || !rep) throw new Error('The service reports sheet has no Technicians or Reports tab.');
  return { ss: ss, tech: tech, rep: rep };
}

// Activity per repair-app technician, worked out from the Reports tab
function repairData_() {
  const r = repairSheets_();
  const tv = r.tech.getDataRange().getDisplayValues();
  const th = tv[0].map(String);
  const ti = n => th.indexOf(n);
  const techs = tv.slice(1).filter(x => x[0]).map(x => ({
    repairId: String(x[0]).trim().toUpperCase(), name: x[ti('Name')] || '', country: x[ti('Country')] || '',
    company: x[ti('Company / Distributor')] || '', active: String(x[ti('Active')]).toUpperCase() === 'TRUE',
    role: x[ti('Role')] || 'Technician',
    phone: ti('Phone') >= 0 ? x[ti('Phone')] : '', email: ti('Email') >= 0 ? x[ti('Email')] : '',
    whatsapp: ti('WhatsApp') >= 0 ? x[ti('WhatsApp')] : '', city: ti('City') >= 0 ? x[ti('City')] : '',
    detailsUpdated: ti('Details Updated') >= 0 ? String(x[ti('Details Updated')] || '').trim() : '',
  })).filter(x => String(x.role).toLowerCase() !== 'admin');

  const rv = r.rep.getDataRange().getDisplayValues();
  const rh = rv[0].map(String);
  const col = name => rh.findIndex(h => h.trim().toLowerCase() === name.toLowerCase());
  const cId = col('Technician ID'), cDate = col('Service Date'), cModel = col('Piano Model'), cStatus = col('Status'),
    cComments = col('Comments'), cServices = col('Services'), cRe = rh.findIndex(h => /re-?repair/i.test(h));
  const stats = {};
  rv.slice(1).forEach(x => {
    const id = String(x[cId] || '').trim().toUpperCase();
    if (!id || String(x[cStatus]) === 'Deleted') return;
    const s = stats[id] || (stats[id] = { reports: 0, last: '', first: '', services: {}, models: {}, reRepairs: 0, months: {}, recent: [] });
    const d = normDate_(x[cDate]);
    s.reports++;
    if (d && (!s.last || d > s.last)) s.last = d;
    if (d && (!s.first || d < s.first)) s.first = d;
    String(x[cServices] || '').split(',').map(v => v.trim()).filter(Boolean).forEach(v => { s.services[v] = (s.services[v] || 0) + 1; });
    const m = String(x[cModel] || '').trim().toUpperCase();
    if (m) s.models[m] = (s.models[m] || 0) + 1;
    if (cRe >= 0 && /^y/i.test(String(x[cRe]))) s.reRepairs++;
    if (d) s.months[d.slice(0, 7)] = (s.months[d.slice(0, 7)] || 0) + 1;
    s.recent.push({ date: d, model: x[cModel], services: x[cServices], comments: String(x[cComments] || '').slice(0, 240), re: cRe >= 0 && /^y/i.test(String(x[cRe])) });
  });
  Object.keys(stats).forEach(k => {
    stats[k].recent.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    stats[k].recent = stats[k].recent.slice(0, 6);
  });
  return { connected: true, sheetName: r.ss.getName(), technicians: techs, stats: stats };
}

function normDate_(v) {
  v = String(v || '').trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(v); // the sheet's own display format, d/m/yyyy or m/d/yyyy
  if (m) {
    const dmy = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetLocale().indexOf('US') < 0;
    const d = dmy ? m[1] : m[2], mo = dmy ? m[2] : m[1];
    return m[3] + '-' + ('0' + mo).slice(-2) + '-' + ('0' + d).slice(-2);
  }
  const t = new Date(v);
  return isNaN(t) ? '' : Utilities.formatDate(t, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

// Update name, country, company and active on the repair app's Technicians tab
function pushToRepair_(repairId, name, country, company, active, contact) {
  const r = repairSheets_();
  const vals = r.tech.getDataRange().getValues();
  const h = vals[0].map(String);
  const i = vals.findIndex((x, n) => n > 0 && String(x[0]).trim().toUpperCase() === String(repairId).toUpperCase());
  if (i < 0) return { ok: false, message: 'Saved. Repair app ID ' + repairId + ' was not found in the service reports sheet, so nothing was updated there.' };
  const row = vals[i];
  if (String(row[h.indexOf('Role')] || '').toLowerCase() === 'admin') return { ok: false, message: 'Saved. ' + repairId + ' is an admin login in the service reports app, so it was left alone.' };
  const put = (header, v) => { const c = h.indexOf(header); if (c >= 0) row[c] = v; };
  put('Name', name); put('Country', country); put('Company / Distributor', company); put('Active', !!active);
  if (contact) ['Phone', 'WhatsApp', 'Email', 'City'].forEach(k => { if (h.indexOf(k) >= 0) row[h.indexOf(k)] = contact[k] ? safe_(contact[k]) : ''; });
  r.tech.getRange(i + 1, 1, 1, row.length).setValues([row]);
  return { ok: true, message: 'Service reports app updated too.' };
}

// Create a login in the service reports app for this technician
function repairAccess_(user, id) {
  const r = repairSheets_();
  if (!r) throw appError_('Add REPAIR_SHEET_ID in the database script first (see README).', 'SETUP');
  const sh = sheet_('Technicians');
  const h = headerMap_(sh);
  const rowNum = findRow_(sh, h['ID'], id);
  if (rowNum < 0) throw appError_('Technician not found.', 'NOT_FOUND');
  const row = sh.getRange(rowNum, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  if (row[h['Repair App ID']]) {
    const pin = repairPin_(row[h['Repair App ID']]);
    return { ok: true, existed: true, repairId: row[h['Repair App ID']], pin: pin.pin };
  }
  if (!row[h['Country']]) throw appError_('Add the country first. It is used for the login ID and the work-system file.', 'INVALID');
  const vals = r.tech.getDataRange().getDisplayValues();
  const rhead = vals[0].map(String);
  const used = {}; vals.slice(1).forEach(x => { used[String(x[0]).toUpperCase()] = true; });
  const prefix = (COUNTRY_CODES[row[h['Country']]] || row[h['Country']].replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase()) + '-';
  let n = 1, repairId;
  do { repairId = prefix + ('00' + n).slice(-3); n++; } while (used[repairId]);
  const pin = String(1000 + Math.floor(Math.random() * 9000));
  const out = new Array(rhead.length).fill('');
  const put = (header, v) => { const c = rhead.indexOf(header); if (c >= 0) out[c] = v; };
  put('Technician ID', repairId); put('PIN', pin); put('Name', row[h['Name']]); put('Country', row[h['Country']]);
  put('Company / Distributor', row[h['Company']]); put('Active', true); put('Role', 'Technician');
  put('Notes', 'Created from the Technician Database (' + row[h['ID']] + ') by ' + user.name);
  const at = r.tech.getLastRow() + 1;
  r.tech.getRange(at, 1, 1, rhead.length).setNumberFormat('@').setValues([out]);
  const ac = rhead.indexOf('Active');
  if (ac >= 0) r.tech.getRange(at, ac + 1).setNumberFormat('General').insertCheckboxes().setValue(true);
  sh.getRange(rowNum, h['Repair App ID'] + 1).setNumberFormat('@').setValue(repairId);
  return { ok: true, repairId: repairId, pin: pin, created: true };
}

function repairPin_(repairId) {
  const r = repairSheets_();
  if (!r) throw appError_('The service reports app is not connected.', 'SETUP');
  const vals = r.tech.getDataRange().getDisplayValues();
  const x = vals.find((v, i) => i > 0 && String(v[0]).trim().toUpperCase() === String(repairId).toUpperCase());
  if (!x) throw appError_('Login ' + repairId + ' was not found in the service reports sheet.', 'NOT_FOUND');
  if (String(x[vals[0].indexOf('Role')] || '').toLowerCase() === 'admin') throw appError_('That is an admin login.', 'FORBIDDEN');
  return { ok: true, pin: x[1] };
}

// Technicians can update their own phone, WhatsApp, email and city in the service reports app
// ("My details"). Copy those changes in here when they are newer than this database's last edit.
function pullFromRepair_(repairTechs) {
  const sh = sheet_('Technicians');
  const h = headerMap_(sh);
  if (sh.getLastRow() < 2) return [];
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getDisplayValues();
  const byId = {}; (repairTechs || []).forEach(r => { byId[r.repairId] = r; });
  const updated = [];
  vals.forEach((row, i) => {
    const rid = String(row[h['Repair App ID']] || '').trim().toUpperCase();
    const r = rid && byId[rid];
    if (!r || !r.detailsUpdated) return;
    if (String(row[h['Updated At']] || '') >= r.detailsUpdated) return;
    const map = { 'Phone': r.phone, 'WhatsApp': r.whatsapp, 'Email': r.email, 'City': r.city };
    let changed = false;
    Object.keys(map).forEach(k => { if (h[k] != null && String(map[k] || '') !== String(row[h[k]] || '')) { row[h[k]] = safe_(map[k] || ''); changed = true; } });
    row[h['Updated At']] = r.detailsUpdated;
    if (changed) { row[h['Updated By']] = 'Technician (service reports app)'; updated.push(row[h['Name']]); }
    sh.getRange(i + 2, 1, 1, row.length).setNumberFormat('@').setValues([row]);
  });
  return updated;
}

// The official certificate PDF, read from your Google Drive
function certTemplate_() {
  if (!SETTINGS.CERT_TEMPLATE_FILE_ID) throw appError_('The official certificate is not set up yet (CERT_TEMPLATE_FILE_ID in the script).', 'SETUP');
  let blob;
  try { blob = DriveApp.getFileById(SETTINGS.CERT_TEMPLATE_FILE_ID).getBlob(); }
  catch (e) { throw appError_('Could not open the certificate file in Google Drive. Check CERT_TEMPLATE_FILE_ID.', 'SETUP'); }
  return { ok: true, pdf: Utilities.base64Encode(blob.getBytes()) };
}

// ---------------------------------------------------------------
// Daily brief (for Alfred or a bookmark): who is due for training
// ---------------------------------------------------------------
function briefData_() {
  const techs = readObjects_(sheet_('Technicians'), TECH_KEYS).filter(t => t.status === 'Active');
  const trains = readObjects_(sheet_('Trainings'), TRAIN_KEYS);
  const last = {};
  trains.forEach(t => { if (!last[t.techId] || t.date > last[t.techId]) last[t.techId] = t.date; });
  const cutoff = new Date(); cutoff.setMonth(cutoff.getMonth() - SETTINGS.TRAINING_DUE_MONTHS);
  const cut = Utilities.formatDate(cutoff, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const due = techs.filter(t => !last[t.id] || last[t.id] < cut).map(t => ({ id: t.id, name: t.name, country: t.country, company: t.company, lastTraining: last[t.id] || '' }));
  const byCountry = {};
  due.forEach(d => { byCountry[d.country || 'Unknown'] = (byCountry[d.country || 'Unknown'] || 0) + 1; });
  return { ok: true, activeTechnicians: techs.length, dueForTraining: due.length, byCountry: byCountry, due: due };
}
function briefText_() {
  const b = briefData_();
  const lines = ['Technicians due for training: ' + b.dueForTraining + ' of ' + b.activeTechnicians + ' active (none in ' + SETTINGS.TRAINING_DUE_MONTHS + ' months).'];
  Object.keys(b.byCountry).sort((a, c) => b.byCountry[c] - b.byCountry[a]).forEach(c => lines.push('  ' + c + ': ' + b.byCountry[c]));
  return lines.join('\n');
}

// ---------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------
function sheet_(name) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sh) throw appError_('The "' + name + '" tab is missing. Run setup in the script editor.', 'SETUP');
  return sh;
}
function headerMap_(sh) {
  const m = {};
  sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0].forEach((h, i) => { m[String(h).trim()] = i; });
  return m;
}
function findRow_(sh, col, id) {
  if (sh.getLastRow() < 2) return -1;
  const ids = sh.getRange(2, col + 1, sh.getLastRow() - 1, 1).getDisplayValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]).trim() === String(id).trim()) return i + 2;
  return -1;
}
function nextId_(sh, col, prefix, width) {
  let max = 0;
  if (sh.getLastRow() >= 2) sh.getRange(2, col + 1, sh.getLastRow() - 1, 1).getDisplayValues().forEach(r => {
    const m = new RegExp('^' + prefix + '(\\d+)$').exec(String(r[0]).trim());
    if (m) max = Math.max(max, Number(m[1]));
  });
  return prefix + String(max + 1).padStart(width, '0');
}
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw appError_('The server is busy. Please try again.', 'BUSY');
  try { return fn(); } finally { lock.releaseLock(); }
}
function randomPassword_() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 12; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
  return out;
}
function appError_(msg, code) { const e = new Error(msg); e.appCode = code; return e; }
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
function text_(s) { return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.TEXT); }
function clean_(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max); }
// Stop text starting with = + - @ from being treated as a spreadsheet formula (but keep negative numbers)
function safe_(v) { v = String(v == null ? '' : v); return /^[=+@]/.test(v) || (/^-/.test(v) && !/^-?\d/.test(v)) ? "'" + v : v; }
