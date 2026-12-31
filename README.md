# my-tarbiyah-exam/**
 * Tarbiyah Exam, Grade 4: Google Apps Script backend.
 * Paste this whole file into Extensions > Apps Script of a NEW Google Sheet.
 * The correct answers live only in this file. Never upload it to your website.
 */

/* ---------- settings you may change ---------- */
var SECTIONS = ['A', 'B', 'C', 'D'];     // keep the same as the list in index.html
var CLASS_NAME = 'Grade 4';
var TIME_ZONE = 'Asia/Karachi';          // used for the date and time in the sheet
// false = one attempt for each roll number in the whole class (roll 5 can be used once).
// true  = every section has its own roll numbers (5 in section A and 5 in section B).
var ROLLS_REPEAT_IN_SECTIONS = false;

/* ---------- the question paper (10 marks) ----------
   "marks" is the marks for EACH question in that part.
   choice: "answer" is the position of the correct option, counting from 0.
   order:  "accept" lists the correct sentences.
   short:  "model" is the marking guide shown only to the teacher.            */
var PAPER = [
  {
    title: 'حصہ الف: درست جواب چنیں', help: 'ہر سوال کا ایک درست جواب ہے۔', type: 'choice', marks: 1,
    questions: [
      { id: 'q1', text: 'پہلی وحی کے وقت ہمارے پیارے نبی ﷺ کی عمر مبارک کتنی تھی؟',
        options: ['پچیس سال', 'تیس سال', 'چالیس سال', 'پچاس سال'], answer: 2 },
      { id: 'q2', text: 'پہلی وحی کس غار میں نازل ہوئی؟',
        options: ['غارِ حرا', 'غارِ ثور', 'غارِ کہف', 'ان میں سے کوئی نہیں'], answer: 0 },
      { id: 'q3', text: 'کون سا فرشتہ وحی لے کر آیا؟',
        options: ['حضرت میکائیل علیہ السلام', 'حضرت جبرائیل علیہ السلام', 'حضرت اسرافیل علیہ السلام', 'حضرت عزرائیل علیہ السلام'], answer: 1 },
      { id: 'q4', text: 'پہلی وحی میں کس سورت کی ابتدائی پانچ آیات نازل ہوئیں؟',
        options: ['سورۃ الفاتحہ', 'سورۃ الاخلاص', 'سورۃ الناس', 'سورۃ العلق'], answer: 3 }
    ]
  },
  {
    title: 'حصہ ب: خالی جگہ پر کریں', help: 'خالی جگہ کے لیے درست لفظ چنیں۔', type: 'choice', marks: 1,
    questions: [
      { id: 'q5', text: 'پہلی وحی کا پہلا لفظ ___ تھا۔',
        options: ['قُل', 'اِقْرَأْ', 'الحمد'], answer: 1 },
      { id: 'q6', text: 'پہلی وحی ___ کے مہینے میں نازل ہوئی۔',
        options: ['رمضان', 'محرم', 'شوال'], answer: 0 }
    ]
  },
  {
    title: 'حصہ ج: جملہ بنائیں', help: 'لفظوں کو صحیح ترتیب سے دبائیں۔', type: 'order', marks: 2,
    questions: [
      { id: 'q7', text: 'ان لفظوں سے درست جملہ بنائیں۔',
        tiles: ['تسلی دی۔', 'آپ ﷺ کو', 'حضرت خدیجہ', 'نے', 'رضی اللہ عنہا'],
        accept: ['حضرت خدیجہ رضی اللہ عنہا نے آپ ﷺ کو تسلی دی۔', 'آپ ﷺ کو حضرت خدیجہ رضی اللہ عنہا نے تسلی دی۔'] }
    ]
  },
  {
    title: 'حصہ د: مختصر جواب', help: 'ایک یا دو جملوں میں جواب لکھیں۔', type: 'short', marks: 2,
    questions: [
      { id: 'q8', text: 'پہلی وحی سے ہمیں علم حاصل کرنے کے بارے میں کیا سبق ملتا ہے؟',
        model: 'علم حاصل کرنا اور پڑھنا بہت اہم ہے (۱ نمبر)۔ اللہ کے نام سے پڑھنا، قلم اور علم کی اہمیت، یا اس پر عمل کی کوئی مثال (۱ نمبر)۔' }
    ]
  }
];

/* ---------- sheets ---------- */
var RESULTS = 'Results';
var RESET_LOG = 'Reset Log';
var HEADERS = ['Attempt ID', 'Student Name', 'Roll Number', 'Class', 'Section', 'Obtained Marks', 'Total Marks',
  'Percentage', 'Correct', 'Incorrect', 'Examination Date', 'Examination Time', 'Examination Status',
  'Started At', 'Request ID', 'Answers', 'Short Marks'];
var NUMBER_COLUMNS = ['Obtained Marks', 'Total Marks', 'Percentage', 'Correct', 'Incorrect'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Tarbiyah Exam')
    .addItem('1. Create the sheets', 'createSheets')
    .addItem('2. Set teacher password', 'setTeacherPassword')
    .addToUi();
}

function createSheets() {
  getSheet_(RESULTS, HEADERS);
  getSheet_(RESET_LOG, HEADERS.concat('Reset At'));
  SpreadsheetApp.getUi().alert('The sheets "' + RESULTS + '" and "' + RESET_LOG + '" are ready.');
}

function setTeacherPassword() {
  var ui = SpreadsheetApp.getUi();
  var reply = ui.prompt('Set teacher password', 'Type a new password (at least 6 characters):', ui.ButtonSet.OK_CANCEL);
  if (reply.getSelectedButton() !== ui.Button.OK) return;
  var password = reply.getResponseText();
  if (password.length < 6) {
    ui.alert('Too short. The password was NOT changed.');
    return;
  }
  var salt = Utilities.getUuid();
  PropertiesService.getScriptProperties().setProperties({ salt: salt, hash: hash_(salt, password) });
  CacheService.getScriptCache().remove('fails');
  ui.alert('Teacher password saved.');
}

function getSheet_(name, headers) {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName(name) || book.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

// Every saved attempt as an object keyed by the column names; "row" is its row number.
function readRows_() {
  var values = getSheet_(RESULTS, HEADERS).getDataRange().getDisplayValues();
  return values.slice(1).map(function (cells, i) {
    var item = { row: i + 2 };
    HEADERS.forEach(function (h, c) { item[h] = cells[c]; });
    return item;
  }).filter(function (item) { return item['Attempt ID']; });
}

// Text columns are formatted as plain text so Sheets does not turn them into dates or numbers.
function writeRow_(sheet, row, headers, item) {
  var formats = headers.map(function (h) { return NUMBER_COLUMNS.indexOf(h) > -1 ? 'General' : '@'; });
  var values = headers.map(function (h) { return item[h] === undefined ? '' : item[h]; });
  sheet.getRange(row, 1, 1, headers.length).setNumberFormats([formats]).setValues([values]);
}

function findAttempt_(attemptId) {
  return readRows_().filter(function (r) { return r['Attempt ID'] === String(attemptId); })[0] || null;
}

/* ---------- web app ---------- */
function doGet() {
  return json_({ ok: true, message: 'Tarbiyah exam backend is running.' });
}

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var handlers = {
      start: start_, submit: submit_, login: login_, logout: logout_,
      list: list_, detail: detail_, mark: mark_, reset: reset_
    };
    if (!handlers.hasOwnProperty(data.action)) return json_(fail_('INVALID'));
    if (['list', 'detail', 'mark', 'reset'].indexOf(data.action) > -1 && !signedIn_(data.token)) {
      return json_(fail_('UNAUTHORISED'));
    }
    if (['start', 'submit', 'mark', 'reset', 'login'].indexOf(data.action) === -1) {
      return json_(handlers[data.action](data));
    }
    // Only one request at a time may change the sheet.
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(25000)) return json_(fail_('BUSY'));
    try {
      var reply = handlers[data.action](data);
      SpreadsheetApp.flush();
      return json_(reply);
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    console.error(err && err.stack || err);
    return json_(fail_('SERVER_ERROR'));
  }
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
function fail_(code) { return { ok: false, code: code }; }

/* ---------- student ---------- */

// Same rule as normaliseRoll in script.js
function normaliseRoll_(value) {
  return String(value || '')
    .replace(/[۰-۹]/g, function (d) { return d.charCodeAt(0) - 0x06F0; })
    .replace(/[٠-٩]/g, function (d) { return d.charCodeAt(0) - 0x0660; })
    .replace(/\s+/g, '').toUpperCase().replace(/(^|\D)0+(?=\d)/g, '$1');
}

// The paper without any answers.
function publicPaper_() {
  return PAPER.map(function (part) {
    return {
      title: part.title, help: part.help, type: part.type, marks: part.marks,
      questions: part.questions.map(function (q) {
        var out = { id: q.id, text: q.text };
        if (q.options) out.options = q.options;
        if (q.tiles) out.tiles = q.tiles;
        return out;
      })
    };
  });
}

function start_(data) {
  var name = String(data.name || '').trim().replace(/\s+/g, ' ');
  var roll = normaliseRoll_(data.roll);
  var section = String(data.section || '');
  // A name must begin with a letter, so it can never be read as a sheet formula.
  if (!/^\p{L}[\p{L}\p{M}\s.'’\-]*$/u.test(name) || name.length < 2 || name.length > 60 ||
      !/^[A-Z0-9][A-Z0-9\-\/]*$/.test(roll) || !/[1-9]/.test(roll) || roll.length > 20 ||
      data.className !== CLASS_NAME || SECTIONS.indexOf(section) === -1) {
    return fail_('INVALID');
  }
  var requestId = String(data.requestId || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 60);

  var old = readRows_().filter(function (r) {
    return r['Roll Number'] === roll && (!ROLLS_REPEAT_IN_SECTIONS || r['Section'] === section);
  })[0];

  if (old) {
    if (old['Examination Status'] !== 'In Progress') return fail_('ALREADY_SUBMITTED');
    // Only the computer that started this attempt may continue it.
    var sameComputer = (data.attemptId && data.attemptId === old['Attempt ID']) ||
                       (requestId && requestId === old['Request ID']);
    if (!sameComputer || old['Section'] !== section) return fail_('IN_PROGRESS');
    return { ok: true, attemptId: old['Attempt ID'], student: { name: old['Student Name'], roll: roll }, paper: publicPaper_() };
  }

  var item = {
    'Attempt ID': Utilities.getUuid(), 'Student Name': name, 'Roll Number': roll, 'Class': CLASS_NAME,
    'Section': section, 'Examination Status': 'In Progress', 'Started At': now_('yyyy-MM-dd HH:mm'),
    'Request ID': requestId
  };
  var sheet = getSheet_(RESULTS, HEADERS);
  writeRow_(sheet, sheet.getLastRow() + 1, HEADERS, item);
  return { ok: true, attemptId: item['Attempt ID'], student: { name: name, roll: roll }, paper: publicPaper_() };
}

function now_(pattern) { return Utilities.formatDate(new Date(), TIME_ZONE, pattern); }

function allQuestions_() {
  var list = [];
  PAPER.forEach(function (part) {
    part.questions.forEach(function (q) { list.push({ part: part, q: q }); });
  });
  return list;
}

// Keeps only answers that have the right shape for their question.
function cleanAnswers_(answers) {
  var clean = {};
  answers = answers || {};
  allQuestions_().forEach(function (entry) {
    var q = entry.q, a = answers[q.id];
    if (entry.part.type === 'choice') {
      if (typeof a === 'number' && a % 1 === 0 && a >= 0 && a < q.options.length) clean[q.id] = a;
    } else if (entry.part.type === 'order') {
      if (Array.isArray(a)) {
        clean[q.id] = a.filter(function (n, i) {
          return typeof n === 'number' && n % 1 === 0 && n >= 0 && n < q.tiles.length && a.indexOf(n) === i;
        });
      }
    } else if (typeof a === 'string') {
      clean[q.id] = a.trim().slice(0, 500);
    }
  });
  return clean;
}

function sentence_(q, chosen) {
  return (chosen || []).map(function (n) { return q.tiles[n]; }).join(' ');
}

function isCorrect_(entry, a) {
  if (entry.part.type === 'choice') return a === entry.q.answer;
  return entry.q.accept.indexOf(sentence_(entry.q, a)) > -1;
}

// Adds up the marks. Short answers count only after they have a mark.
function score_(answers, shortMarks) {
  var s = { obtained: 0, autoTotal: 0, fullMarks: 0, correct: 0, incorrect: 0, waiting: 0 };
  allQuestions_().forEach(function (entry) {
    var marks = entry.part.marks, id = entry.q.id;
    s.fullMarks += marks;
    if (entry.part.type === 'short') {
      if (shortMarks[id] === undefined) s.waiting += marks;
      else s.obtained += shortMarks[id];
      return;
    }
    s.autoTotal += marks;
    if (isCorrect_(entry, answers[id])) { s.obtained += marks; s.correct++; }
    else s.incorrect++;
  });
  s.total = s.fullMarks - s.waiting;
  s.percentage = s.total ? Math.round(s.obtained / s.total * 1000) / 10 : 0;
  return s;
}

function applyScore_(item, s) {
  item['Obtained Marks'] = s.obtained;
  item['Total Marks'] = s.total;
  item['Percentage'] = s.percentage;
  item['Correct'] = s.correct;
  item['Incorrect'] = s.incorrect;
  item['Examination Status'] = s.waiting ? 'Needs Marking' : 'Completed';
}

function studentResult_(item) {
  var s = score_(JSON.parse(item['Answers'] || '{}'), JSON.parse(item['Short Marks'] || '{}'));
  return {
    ok: true,
    result: {
      name: item['Student Name'], roll: item['Roll Number'], obtained: s.obtained, total: s.total,
      percentage: s.percentage, correct: s.correct, incorrect: s.incorrect,
      pendingMarks: s.waiting, fullMarks: s.fullMarks
    }
  };
}

function submit_(data) {
  var item = findAttempt_(data.attemptId);
  if (!item) return fail_('NOT_FOUND');
  // A repeated send (slow internet) gets the saved result; nothing is saved twice.
  if (item['Examination Status'] !== 'In Progress') return studentResult_(item);

  var answers = cleanAnswers_(data.answers);
  var shortMarks = {};
  allQuestions_().forEach(function (entry) {
    // An empty short answer gets 0 at once.
    if (entry.part.type === 'short' && !answers[entry.q.id]) shortMarks[entry.q.id] = 0;
  });
  item['Answers'] = JSON.stringify(answers);
  item['Short Marks'] = JSON.stringify(shortMarks);
  item['Examination Date'] = now_('yyyy-MM-dd');
  item['Examination Time'] = now_('HH:mm:ss');
  applyScore_(item, score_(answers, shortMarks));
  writeRow_(getSheet_(RESULTS, HEADERS), item.row, HEADERS, item);
  return studentResult_(item);
}

/* ---------- teacher ---------- */
function hash_(salt, password) {
  return Utilities.base64Encode(Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256, salt + password, Utilities.Charset.UTF_8));
}

function login_(data) {
  var saved = PropertiesService.getScriptProperties().getProperties();
  if (!saved.hash) return fail_('NO_PASSWORD');
  var cache = CacheService.getScriptCache();
  var fails = Number(cache.get('fails') || 0);
  if (fails >= 5) return fail_('LOCKED');
  if (hash_(saved.salt, String(data.password || '')) !== saved.hash) {
    cache.put('fails', String(fails + 1), 600);
    return fail_(fails + 1 >= 5 ? 'LOCKED' : 'BAD_PASSWORD');
  }
  cache.remove('fails');
  var token = Utilities.getUuid() + Utilities.getUuid();
  cache.put('token.' + token, saved.hash, 21600);   // stays signed in for up to 6 hours
  return { ok: true, token: token };
}

function signedIn_(token) {
  if (!token) return false;
  var stored = CacheService.getScriptCache().get('token.' + token);
  // Changing the password signs everybody out.
  return !!stored && stored === PropertiesService.getScriptProperties().getProperty('hash');
}

function logout_(data) {
  if (data.token) CacheService.getScriptCache().remove('token.' + data.token);
  return { ok: true };
}

function summary_(item) {
  var out = { attemptId: item['Attempt ID'], startedAt: item['Started At'] };
  ['Student Name', 'Roll Number', 'Class', 'Section', 'Obtained Marks', 'Total Marks', 'Percentage',
    'Examination Date', 'Examination Time', 'Examination Status'].forEach(function (h) { out[h] = item[h]; });
  return out;
}

function list_() {
  return { ok: true, results: readRows_().map(summary_) };
}

function detail_(data) {
  var item = findAttempt_(data.attemptId);
  if (!item) return fail_('NOT_FOUND');
  var answers = JSON.parse(item['Answers'] || '{}');
  var shortMarks = JSON.parse(item['Short Marks'] || '{}');
  var items = allQuestions_().map(function (entry, n) {
    var q = entry.q, type = entry.part.type, a = answers[q.id];
    var out = { id: q.id, type: type, max: entry.part.marks, text: (n + 1) + '۔ ' + q.text };
    if (type === 'short') {
      out.answer = a || '';
      out.model = q.model;
      out.marks = shortMarks[q.id] === undefined ? null : shortMarks[q.id];
      return out;
    }
    out.answer = type === 'choice' ? (a === undefined ? '' : q.options[a]) : sentence_(q, a);
    out.model = type === 'choice' ? q.options[q.answer] : q.accept[0];
    out.correct = isCorrect_(entry, a);
    out.marks = out.correct ? entry.part.marks : 0;
    return out;
  });
  return { ok: true, summary: summary_(item), items: items };
}

function mark_(data) {
  var item = findAttempt_(data.attemptId);
  if (!item) return fail_('NOT_FOUND');
  if (item['Examination Status'] === 'In Progress') return fail_('INVALID');
  var shortMarks = {}, valid = true;
  allQuestions_().forEach(function (entry) {
    if (entry.part.type !== 'short') return;
    var m = (data.marks || {})[entry.q.id];
    if (typeof m !== 'number' || m < 0 || m > entry.part.marks || (m * 2) % 1 !== 0) valid = false;
    else shortMarks[entry.q.id] = m;
  });
  if (!valid) return fail_('INVALID');
  item['Short Marks'] = JSON.stringify(shortMarks);
  applyScore_(item, score_(JSON.parse(item['Answers'] || '{}'), shortMarks));
  writeRow_(getSheet_(RESULTS, HEADERS), item.row, HEADERS, item);
  return { ok: true };
}

function reset_(data) {
  var item = findAttempt_(data.attemptId);
  if (!item) return fail_('NOT_FOUND');
  var headers = HEADERS.concat('Reset At');
  var log = getSheet_(RESET_LOG, headers);
  item['Reset At'] = now_('yyyy-MM-dd HH:mm');
  writeRow_(log, log.getLastRow() + 1, headers, item);
  getSheet_(RESULTS, HEADERS).deleteRow(item.row);
  return { ok: true };
}
