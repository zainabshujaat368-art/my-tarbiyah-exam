/* Student side of the exam. The paper arrives from the server without answers;
   marking and the one-attempt rule happen on the server (Code.gs). */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const urduNumber = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]).replace('.', '٫');
  const ALREADY = 'آپ یہ امتحان پہلے ہی دے چکے ہیں۔ دوبارہ امتحان دینے کی اجازت نہیں ہے۔';
  const MESSAGES = {
    ALREADY_SUBMITTED: ALREADY,
    IN_PROGRESS: 'یہ رول نمبر کسی اور کمپیوٹر پر امتحان دے رہا ہے۔ اپنے استاد کو بتائیں۔',
    NOT_ON_ROSTER: 'یہ رول نمبر یا سیکشن فہرست میں نہیں ہے۔ دوبارہ دیکھیں یا اپنے استاد کو بتائیں۔',
    INVALID: 'اپنا نام اور رول نمبر دوبارہ دیکھیں۔',
    NOT_FOUND: 'آپ کا پرچہ نہیں ملا۔ اپنے استاد کو بتائیں۔',
    NOT_CONFIGURED: 'امتحان ابھی تیار نہیں ہے۔ استاد کے لیے: config.js میں Apps Script کا پتا لکھیں۔',
    NETWORK: 'انٹرنیٹ سے رابطہ نہیں ہو سکا۔ دوبارہ کوشش کریں۔',
    OTHER: 'کچھ مسئلہ ہو گیا ہے۔ تھوڑی دیر بعد دوبارہ کوشش کریں۔'
  };
  const messageFor = code => MESSAGES[code] || MESSAGES.OTHER;

  /* ---------- storage: may be blocked by the browser, so never trust it ---------- */
  function load(store, key, fallback) {
    try { return JSON.parse(window[store].getItem(key)) || fallback; } catch (e) { return fallback; }
  }
  function save(store, key, value) {
    try { value === null ? window[store].removeItem(key) : window[store].setItem(key, JSON.stringify(value)); } catch (e) { /* storage off */ }
  }
  const DONE = 'tarbiyahExam4.done';
  const ACTIVE = 'tarbiyahExam4.active';
  const draftKey = id => 'tarbiyahExam4.draft.' + id;

  // Same rule as normaliseRoll_ in Code.gs
  function normaliseRoll(value) {
    return value.replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x06F0).replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x0660)
      .replace(/\s+/g, '').toUpperCase().replace(/(^|\D)0+(?=\d)/g, '$1');
  }

  /* ---------- state ---------- */
  let exam = null;       // { id, attemptId, student, paper, answers, index }
  let questions = [];    // flat list: { ...question, section, number }
  let submitting = false;

  function el(tag, props, ...children) {
    const node = Object.assign(document.createElement(tag), props || {});
    node.append(...children.filter(c => c !== null && c !== undefined));
    return node;
  }
  function show(screen) {
    ['register', 'exam', 'result'].forEach(id => { $(id).hidden = id !== screen; });
    window.scrollTo(0, 0);
  }
  function setMessage(node, text) { node.textContent = text || ''; node.hidden = !text; }

  /* ---------- registration ---------- */
  const FIELDS = [
    ['name', 'nameErr', v => /^\p{L}[\p{L}\p{M}\s.'’\-]+$/u.test(v) ? '' : 'اپنا پورا نام لکھیں۔'],
    ['roll', 'rollErr', v => /^[A-Z0-9][A-Z0-9\-\/]*$/.test(normaliseRoll(v)) && /[1-9]/.test(normaliseRoll(v)) ? '' : 'اپنا رول نمبر لکھیں۔'],
    ['className', 'classErr', v => v ? '' : 'جماعت چنیں۔'],
    ['section', 'sectionErr', v => v ? '' : 'سیکشن چنیں۔']
  ];
  function checkField([id, errId, test]) {
    const problem = test($(id).value.trim());
    $(errId).textContent = problem;
    $(id).setAttribute('aria-invalid', String(!!problem));
    return !problem;
  }
  FIELDS.forEach(f => $(f[0]).addEventListener('input', () => { if ($(f[0]).getAttribute('aria-invalid') === 'true') checkField(f); }));

  $('registerForm').addEventListener('submit', async e => {
    e.preventDefault();
    if ($('startBtn').disabled) return;
    setMessage($('registerMsg'), '');
    const bad = FIELDS.filter(f => !checkField(f));
    if (bad.length) { $(bad[0][0]).focus(); return; }

    const data = {
      name: $('name').value.trim(), roll: normaliseRoll($('roll').value),
      className: $('className').value, section: $('section').value
    };
    const id = data.section + '|' + data.roll;
    const draft = load('localStorage', draftKey(id), null);
    if (draft) data.attemptId = draft.attemptId;
    // If the reply to "start" is lost on slow internet, this lets the same computer try again.
    const requestKey = 'tarbiyahExam4.request.' + id;
    data.requestId = load('sessionStorage', requestKey, null) || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
    save('sessionStorage', requestKey, data.requestId);

    $('startBtn').disabled = true;
    setMessage($('registerMsg'), '');
    const reply = await window.callServer('start', data);
    $('startBtn').disabled = false;

    const done = load('localStorage', DONE, []);
    if (!reply.ok) {
      // The server decides. This browser's own list is only the backup when it can't be reached.
      const blocked = reply.code === 'ALREADY_SUBMITTED' || (reply.code === 'NETWORK' && done.includes(id));
      setMessage($('registerMsg'), blocked ? ALREADY : messageFor(reply.code));
      return;
    }
    // The teacher allowed this child a new attempt, so forget the old mark.
    if (done.includes(id)) save('localStorage', DONE, done.filter(x => x !== id));
    const same = draft && draft.attemptId === reply.attemptId;
    begin({
      id, attemptId: reply.attemptId, student: reply.student, paper: reply.paper,
      answers: same ? draft.answers : {}, index: same ? draft.index : 0
    });
  });

  /* ---------- exam ---------- */
  function begin(state) {
    exam = state;
    questions = [];
    exam.paper.forEach(section => section.questions.forEach(q => questions.push(Object.assign({}, q, { section, number: questions.length + 1 }))));
    exam.index = Math.min(exam.index || 0, questions.length - 1);
    save('sessionStorage', ACTIVE, exam.id);
    $('whoName').textContent = exam.student.name;
    $('whoRoll').textContent = exam.student.roll;
    $('totalMarks').textContent = urduNumber(questions.reduce((t, q) => t + q.section.marks, 0));
    buildAbacus();
    show('exam');
    goTo(exam.index);
  }

  function keep() { save('localStorage', draftKey(exam.id), exam); }

  function isAnswered(q) {
    const a = exam.answers[q.id];
    if (q.section.type === 'order') return !!a && a.length === q.tiles.length;
    if (q.section.type === 'short') return !!a && a.trim() !== '';
    return a !== undefined;
  }

  function setAnswer(q, value) {
    exam.answers[q.id] = value;
    keep();
    updateProgress();
  }

  function buildAbacus() {
    $('rods').replaceChildren(...exam.paper.map(section => el('div', {},
      el('p', { className: 'rod-name', textContent: section.title }),
      el('div', { className: 'rod' }, ...questions.filter(q => q.section === section).map(q => {
        const bead = el('button', { type: 'button', className: 'bead', id: 'bead-' + q.id, textContent: urduNumber(q.number) });
        bead.addEventListener('click', () => { closeAbacus(); goTo(q.number - 1, true); });
        return bead;
      }))
    )));
  }
  function closeAbacus() { $('abacusBody').classList.remove('open'); $('abacusToggle').setAttribute('aria-expanded', 'false'); }
  $('abacusToggle').addEventListener('click', () => {
    $('abacusToggle').setAttribute('aria-expanded', String($('abacusBody').classList.toggle('open')));
  });

  function updateProgress() {
    const count = questions.filter(isAnswered).length;
    $('progressText').textContent = urduNumber(questions.length) + ' میں سے ' + urduNumber(count) + ' جواب دیے';
    $('progressBar').max = questions.length;
    $('progressBar').value = count;
    questions.forEach((q, i) => {
      const bead = $('bead-' + q.id), answered = isAnswered(q);
      bead.classList.toggle('done', answered);
      bead.setAttribute('aria-current', String(i === exam.index));
      bead.setAttribute('aria-label', 'سوال ' + q.number + (answered ? '، جواب دیا' : '، خالی'));
    });
  }

  function goTo(index, focus) {
    exam.index = index;
    keep();
    const q = questions[index], section = q.section;
    const card = $('questionCard');
    card.replaceChildren(...[
      el('div', { className: 'q-head' },
        el('h2', { textContent: section.title }),
        el('span', { className: 'q-marks', textContent: 'نمبر: ' + urduNumber(section.marks) })),
      el('p', { className: 'q-help', textContent: section.help }),
      section.passage ? el('section', { className: 'passage' }, el('h3', { textContent: section.passageTitle }), el('p', { textContent: section.passage })) : null,
      questionText(q),
      { choice: renderChoice, order: renderOrder, short: renderShort }[section.type](q)
    ].filter(Boolean));
    $('prevBtn').disabled = index === 0;
    $('nextBtn').textContent = index === questions.length - 1 ? 'پرچہ مکمل کریں' : 'اگلا سوال';
    updateProgress();
    if (focus) { card.focus({ preventScroll: true }); window.scrollTo(0, 0); }
  }
  $('prevBtn').addEventListener('click', () => goTo(exam.index - 1, true));
  $('nextBtn').addEventListener('click', () => exam.index === questions.length - 1 ? openConfirm() : goTo(exam.index + 1, true));

  function questionText(q) {
    const p = el('p', { className: 'q-text', id: 'qText' }, 'سوال ' + urduNumber(q.number) + '۔ ');
    const parts = q.text.split('___');
    p.append(parts[0]);
    if (parts.length > 1) {
      const a = exam.answers[q.id];
      p.append(el('span', { className: 'blank', id: 'blank', textContent: a === undefined ? '\u00a0' : q.options[a] }), parts[1]);
    }
    return p;
  }

  function renderChoice(q) {
    const box = el('div', { className: 'options' });
    box.setAttribute('role', 'radiogroup');
    box.setAttribute('aria-labelledby', 'qText');
    q.options.forEach((text, i) => {
      const input = el('input', { type: 'radio', name: q.id, value: i, checked: exam.answers[q.id] === i });
      input.addEventListener('change', () => {
        setAnswer(q, i);
        if ($('blank')) $('blank').textContent = text;
      });
      box.append(el('label', { className: 'option' }, input, el('span', { textContent: text })));
    });
    return box;
  }

  function renderOrder(q) {
    const line = el('div', { className: 'line' }), tiles = el('div', { className: 'tiles' });
    line.setAttribute('aria-label', 'آپ کا جملہ');
    line.setAttribute('role', 'group');
    const clear = el('button', { type: 'button', className: 'btn plain', textContent: 'دوبارہ بنائیں' });
    function change(next) { setAnswer(q, next); draw(); }
    function draw() {
      const chosen = exam.answers[q.id] || [];
      const tile = (n, next) => {
        const b = el('button', { type: 'button', className: 'tile', textContent: q.tiles[n] });
        b.addEventListener('click', () => { change(next); const f = tiles.querySelector('button') || clear; f.focus({ preventScroll: true }); });
        return b;
      };
      line.replaceChildren(...(chosen.length ? chosen.map(n => tile(n, chosen.filter(x => x !== n)))
        : [el('span', { className: 'hint', textContent: 'آپ کا جملہ یہاں بنے گا' })]));
      tiles.replaceChildren(...q.tiles.map((_, n) => n).filter(n => !chosen.includes(n)).map(n => tile(n, chosen.concat(n))));
      clear.disabled = !chosen.length;
    }
    clear.addEventListener('click', () => change([]));
    draw();
    return el('div', {}, line, tiles, clear);
  }

  // On-screen letters, because most school computers have no Urdu keyboard.
  const LETTERS = 'ا آ ب پ ت ٹ ث ج چ ح خ د ڈ ذ ر ڑ ز ژ س ش ص ض ط ظ ع غ ف ق ک گ ل م ن ں و ؤ ہ ھ ء ئ ی ے ۔ ، ؟'.split(' ');
  function renderShort(q) {
    const area = el('textarea', { value: exam.answers[q.id] || '', maxLength: 500, dir: 'rtl', lang: 'ur', placeholder: 'اپنا جواب یہاں لکھیں' });
    area.setAttribute('aria-labelledby', 'qText');
    area.addEventListener('input', () => setAnswer(q, area.value));
    const keys = el('div', { className: 'keys' });
    keys.setAttribute('aria-label', 'اردو حروف');
    keys.setAttribute('role', 'group');
    const key = (label, extra, action) => {
      const b = el('button', { type: 'button', className: 'key ' + extra, textContent: label });
      b.addEventListener('click', () => { action(); setAnswer(q, area.value); });
      keys.append(b);
    };
    const insert = text => { if (area.value.length < 500) area.setRangeText(text, area.selectionStart, area.selectionEnd, 'end'); };
    area.setSelectionRange(area.value.length, area.value.length);
    LETTERS.forEach(l => key(l, '', () => insert(l)));
    key('خالی جگہ', 'space', () => insert(' '));
    key('مٹائیں', 'del', () => {
      const s = area.selectionStart, t = area.selectionEnd;
      area.setRangeText('', s === t ? Math.max(0, s - 1) : s, t, 'end');
    });
    return el('div', {}, area, keys);
  }

  /* ---------- submitting ---------- */
  function openConfirm() {
    const blank = questions.filter(q => !isAnswered(q)).length;
    $('confirmBlank').textContent = blank ? 'ابھی ' + urduNumber(blank) + ' سوال خالی یا نامکمل ہیں۔' : 'آپ نے سب سوالوں کے جواب دے دیے ہیں۔';
    $('confirmTick').checked = false;
    $('submitBtn').disabled = true;
    setMessage($('submitMsg'), '');
    $('confirmBox').showModal();
  }
  $('finishBtn').addEventListener('click', openConfirm);
  $('backBtn').addEventListener('click', () => $('confirmBox').close());
  $('confirmBox').addEventListener('cancel', e => { if (submitting) e.preventDefault(); });
  $('confirmTick').addEventListener('change', () => { $('submitBtn').disabled = submitting || !$('confirmTick').checked; });

  $('submitBtn').addEventListener('click', async () => {
    if (submitting || !$('confirmTick').checked) return;
    submitting = true;
    const label = $('submitBtn').textContent;
    $('submitBtn').textContent = 'جمع ہو رہا ہے…';
    $('submitBtn').disabled = $('backBtn').disabled = $('confirmTick').disabled = true;
    setMessage($('submitMsg'), '');
    const reply = await window.callServer('submit', { attemptId: exam.attemptId, answers: exam.answers }, 5);
    submitting = false;
    $('submitBtn').textContent = label;
    $('submitBtn').disabled = $('backBtn').disabled = $('confirmTick').disabled = false;
    if (!reply.ok) {
      setMessage($('submitMsg'), reply.code === 'NOT_FOUND' ? messageFor(reply.code)
        : 'پرچہ ابھی جمع نہیں ہوا۔ آپ کے جواب اِس کمپیوٹر پر محفوظ ہیں۔ دوبارہ بٹن دبائیں یا استاد کو بتائیں۔');
      return;
    }
    const done = load('localStorage', DONE, []);
    if (!done.includes(exam.id)) save('localStorage', DONE, done.concat(exam.id));
    save('localStorage', draftKey(exam.id), null);
    save('sessionStorage', ACTIVE, null);
    exam = null;
    $('confirmBox').close();
    showResult(reply.result);
  });

  function showResult(r) {
    $('resName').textContent = r.name;
    $('resRoll').textContent = r.roll;
    $('resObtained').textContent = urduNumber(r.obtained);
    $('resTotal').textContent = urduNumber(r.total);
    $('resPercent').textContent = urduNumber(r.percentage) + '٪';
    $('resCorrect').textContent = urduNumber(r.correct);
    $('resIncorrect').textContent = urduNumber(r.incorrect);
    setMessage($('resPending'), r.pendingMarks ? 'مختصر سوالات کے ' + urduNumber(r.pendingMarks) + ' نمبر استاد چیک کریں گے۔ پھر آپ کا نتیجہ کل ' + urduNumber(r.fullMarks) + ' نمبروں میں سے بنے گا۔' : '');
    show('result');
    $('resultTitle').focus();
  }
  $('closeResult').addEventListener('click', () => { $('registerForm').reset(); show('register'); });

  window.addEventListener('beforeunload', e => { if (exam) e.preventDefault(); });

  /* ---------- start-up ---------- */
  const school = (window.EXAM_CONFIG.schoolName || '').trim();
  if (school) document.querySelectorAll('[data-school]').forEach(n => { n.textContent = school; n.hidden = false; });
  if (!window.EXAM_CONFIG.apiUrl) setMessage($('registerMsg'), MESSAGES.NOT_CONFIGURED);

  // After an accidental refresh in the same tab, carry straight on.
  const active = load('sessionStorage', ACTIVE, null);
  const unfinished = active && load('localStorage', draftKey(active), null);
  if (unfinished) begin(unfinished);
})();
