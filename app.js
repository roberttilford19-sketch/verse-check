'use strict';
var APP_VERSION = '1.5.1';
/* VerseCheck v1 — wholly offline. No network requests, no analytics, no cookies.
   Data: window.VC_DATA (bundled WLC + OSHB morphology, and WEB text). */

var BOOKS = [
  { id: 'Gen', name: 'Genesis', file: 'data-gen.js' },
  { id: 'Deut', name: 'Deuteronomy', file: 'data-deut.js' },
  { id: 'Isa', name: 'Isaiah', file: 'data-isa.js' }
];
var state = { book: 'Isa', ch: '9', vs: '5' };
var loading = {};

function $(id) { return document.getElementById(id); }
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
var saveFailed = false;
function store(key, val) {
  try {
    if (val === null) { localStorage.removeItem(key); }
    else { localStorage.setItem(key, JSON.stringify(val)); }
    if (saveFailed) { saveFailed = false; showSaveWarning(false); }
    return true;
  } catch (e) {
    saveFailed = true; showSaveWarning(true);
    return false;
  }
}
function showSaveWarning(on) {
  var el = $('save-warning');
  if (el) { el.hidden = !on; }
}
function read(key, fallback) {
  try {
    var v = localStorage.getItem(key);
    return v === null ? fallback : JSON.parse(v);
  } catch (e) { return fallback; }
}
function refKey() { return state.book + '_' + state.ch + '_' + state.vs; }
function bookData() { return window.VC_DATA[state.book]; }
function verseData() {
  var b = bookData();
  return b && b.chapters[state.ch] ? b.chapters[state.ch][state.vs] : null;
}
function bookName() {
  for (var i = 0; i < BOOKS.length; i++) { if (BOOKS[i].id === state.book) { return BOOKS[i].name; } }
  return state.book;
}

/* ---------- data loading (bundled script files only; no fetch, no XHR) ---------- */
function ensureBook(id, done, fail) {
  if (window.VC_DATA && window.VC_DATA[id]) { done(); return; }
  if (loading[id]) { loading[id].push({ done: done, fail: fail }); return; }
  loading[id] = [{ done: done, fail: fail }];
  var file = null;
  for (var i = 0; i < BOOKS.length; i++) { if (BOOKS[i].id === id) { file = BOOKS[i].file; } }
  var s = document.createElement('script');
  s.src = file;
  s.onload = function () {
    var cbs = loading[id]; delete loading[id];
    cbs.forEach(function (c) { c.done(); });
  };
  s.onerror = function () {
    var cbs = loading[id]; delete loading[id];
    if (s.parentNode) { s.parentNode.removeChild(s); }
    cbs.forEach(function (c) { if (c.fail) { c.fail(); } });
  };
  document.head.appendChild(s);
}

/* ---------- picker ---------- */
function fillSelect(sel, values, current) {
  sel.innerHTML = '';
  values.forEach(function (v) {
    var o = document.createElement('option');
    o.value = v; o.textContent = v;
    if (String(v) === String(current)) { o.selected = true; }
    sel.appendChild(o);
  });
}
function sortedKeys(obj) {
  return Object.keys(obj).sort(function (a, b) { return Number(a) - Number(b); });
}
function renderPicker() {
  var bookSel = $('sel-book');
  bookSel.innerHTML = '';
  BOOKS.forEach(function (b) {
    var o = document.createElement('option');
    o.value = b.id; o.textContent = b.name;
    if (b.id === state.book) { o.selected = true; }
    bookSel.appendChild(o);
  });
  var data = bookData();
  if (!data) { return; }
  fillSelect($('sel-chapter'), sortedKeys(data.chapters), state.ch);
  fillSelect($('sel-verse'), sortedKeys(data.chapters[state.ch]), state.vs);
}

/* ---------- verse view ---------- */
function voiceText(vc) {
  if (vc === 'passive') { return 'passive voice'; }
  if (vc === 'nifal') { return 'Nifal stem — passive or middle voice'; }
  if (vc === 'reflexive') { return 'reflexive voice'; }
  return 'active voice';
}
function renderVerse() {
  var v = verseData();
  if (!v) { return; }
  var name = bookName();
  $('ref-title').textContent = name + ' ' + state.ch + ':' + state.vs + ' (Hebrew numbering)';
  var note = $('numbering-note');
  if (v.n) { note.textContent = v.n; note.hidden = false; } else { note.hidden = true; }
  $('hebrew-text').textContent = v.h;
  var tbody = document.querySelector('#word-table tbody');
  tbody.innerHTML = '';
  v.w.forEach(function (w, i) {
    var tr = document.createElement('tr');
    if (w.vb) { tr.className = 'verb-row'; }
    var formHtml = esc(w.d);
    if (w.vb) {
      formHtml += '<br><span class="tense-chip">' + esc(w.fm) + (w.tl ? ' \u2014 ' + esc(w.tl) : '') + '</span>' +
                  '<br><span class="voice-line">' + esc(voiceText(w.vc)) + '</span>';
    }
    if (w.px) { formHtml += '<br><span class="extra-line">' + esc(w.px) + '</span>'; }
    if (w.sx) { formHtml += '<br><span class="extra-line">' + esc(w.sx) + '</span>'; }
    if (w.kq) { formHtml += '<br><span class="extra-line">' + esc(w.kq) + '</span>'; }
    tr.innerHTML =
      '<td>' + (i + 1) + '</td>' +
      '<td class="hebrew-cell" dir="rtl" lang="he">' + esc(w.s) + '</td>' +
      '<td>' + esc(w.l) + '</td>' +
      '<td>' + esc(w.st || '—') + '</td>' +
      '<td>' + formHtml + '</td>';
    tbody.appendChild(tr);
  });
  $('web-title').textContent = 'Reference — World English Bible (' + name + ' ' + v.e + ', English numbering)';
  $('web-text').textContent = v.web || 'No reference text is bundled for this verse.';
  renderOwnText();
  renderVerbCheck();
  renderWorksheet();
  updateNav();
}

/* ---------- your translation + candidate highlighting ---------- */
function renderOwnText() {
  var saved = read('vc_own_' + refKey(), '');
  var ta = $('own-text');
  if (ta.value !== saved) { ta.value = saved; }
  paintHighlight(saved);
}
var CANDIDATE_RE = /\b(will|shall|wilt|shalt|shan['\u2019]t|won['\u2019]t)\b|\b(I|you|he|she|it|we|they|who|that|there)['\u2019]ll\b/gi;
var NOUN_BEFORE = /\b(?:free|the|a|an|his|her|my|your|our|their|its|thy|own|good|ill|last|\w+['\u2019]s)\s+$/i;
function paintHighlight(text) {
  var safe = esc(text);
  var html = safe.replace(CANDIDATE_RE, function (m, g1, g2, off) {
    var nounish = /^will$/i.test(m) && NOUN_BEFORE.test(safe.slice(Math.max(0, off - 20), off));
    return '<mark' + (nounish ? ' class="likely-noun" title="Possibly the noun \u2018will\u2019"' : '') + '>' + m + '</mark>';
  });
  $('own-highlight').innerHTML = html ? html.replace(/\n/g, '<br>') :
    '<span class="muted">Your text, with candidate words highlighted, appears here as you type.</span>';
}

/* ---------- the verb check ---------- */
var TENSE_OPTS = [['past', 'Completed / past'], ['future', 'Future'], ['other', 'Present / other']];
var VOICE_OPTS = [['active', 'Active'], ['passive', 'Passive'], ['noun', 'Noun or adjective use']];
var WHY = {
  perfectFuture: 'A Hebrew perfect can be read as future in prophecy (a \u201cprophetic perfect\u201d), and some verbs of state are rendered as present. Context decides.',
  wayyiqtolFuture: 'A wayyiqtol normally continues a narrative, but in a prophetic passage it can continue a chain of future-referring verbs. Context decides.',
  imperfectPast: 'The imperfect can describe repeated or habitual action in the past, so a past rendering is sometimes right.',
  impersonal: 'An active verb with no stated subject is sometimes rendered passively in English (for example \u201cit was called\u201d). Check whether the Hebrew states a subject.',
  participleNoun: 'A participle often does the work of a noun or adjective (for example \u201ccounsellor\u201d). If the translation renders it that way, mark \u201cNoun or adjective use\u201d instead.'
};
function normaliseMark(x) {
  var m = { t: '', v: '' };
  if (typeof x === 'string') {
    if (x === 'past' || x === 'future') { m.t = x; }
    else if (x === 'passive') { m.v = 'passive'; }
  } else if (x && typeof x === 'object') {
    if (x.t === 'past' || x.t === 'future' || x.t === 'other') { m.t = x.t; }
    if (x.v === 'active' || x.v === 'passive' || x.v === 'noun') { m.v = x.v; }
  }
  return m;
}
function getMarks() {
  var raw = read('vc_marks_' + refKey(), {});
  var out = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    Object.keys(raw).forEach(function (k) { out[k] = normaliseMark(raw[k]); });
  }
  return out;
}
function formClass(w) {
  var f = String(w.fm || '');
  if (f.indexOf('participle') !== -1) { return 'participle'; }
  if (f.indexOf('wayyiqtol') !== -1) { return 'wayyiqtol'; }
  if (f.indexOf('weqatal') !== -1) { return 'weqatal'; }
  if (f.indexOf('imperfect') !== -1) { return 'imperfect'; }
  if (f.indexOf('perfect') !== -1) { return 'perfect'; }
  if (f.indexOf('jussive') !== -1) { return 'jussive'; }
  if (f.indexOf('cohortative') !== -1) { return 'cohortative'; }
  if (f.indexOf('imperative') !== -1) { return 'imperative'; }
  if (f.indexOf('infinitive') !== -1) { return 'infinitive'; }
  return 'other';
}
function badgesFor(w, m) {
  var out = [];
  if (!m || (!m.t && !m.v)) { return out; }
  var fc = formClass(w);
  var ptc = fc === 'participle';
  var pastForm = fc === 'perfect' || fc === 'wayyiqtol';
  var noTense = fc === 'weqatal' || fc === 'infinitive' || fc === 'jussive' || fc === 'cohortative';
  if (m.t === 'future' && pastForm) {
    out.push({ kind: 'mismatch', text: 'Candidate mismatch (tense): the Hebrew form is ' + w.tl +
      ' (' + w.fm + '), but the translation is marked as future. Check this word.',
      why: fc === 'wayyiqtol' ? WHY.wayyiqtolFuture : WHY.perfectFuture });
  } else if (m.t === 'past' && fc === 'imperfect') {
    out.push({ kind: 'mismatch', text: 'Candidate mismatch (tense): the Hebrew form is ' + w.tl +
      ' (' + w.fm + '), but the translation is marked as completed / past. Check this word.',
      why: WHY.imperfectPast });
  } else if ((m.t === 'past' || m.t === 'future') && noTense) {
    out.push({ kind: 'note', text: 'Note: this form (' + w.fm + ') carries no tense of its own here \u2014 its force depends on context, so VerseCheck raises no tense flag.' });
  } else if ((m.t === 'past' || m.t === 'future') && !m.v && (w.vc === 'passive' || w.vc === 'nifal')) {
    out.push({ kind: 'note', text: 'Note: the Hebrew form is also ' + voiceText(w.vc) + ' (' + w.fm + '). You have not marked the voice of the translation.' });
  }
  if (m.v === 'passive' && w.vc === 'active') {
    out.push({ kind: 'mismatch', text: 'Candidate mismatch (voice): the Hebrew form is active in voice (' + w.fm +
      '), but the translation is marked as passive. Check this word.',
      why: ptc ? WHY.participleNoun : WHY.impersonal });
  } else if (m.v === 'passive' && w.vc === 'reflexive') {
    out.push({ kind: 'note', text: 'Note: the Hebrew form is reflexive in voice (' + w.fm + '); whether the rendering matches is for your judgement.' });
  } else if (m.v === 'active' && (w.vc === 'passive' || w.vc === 'nifal' || w.vc === 'reflexive')) {
    out.push({ kind: 'note', text: 'Note: the Hebrew form is ' + voiceText(w.vc) + ' (' + w.fm + '); the translation is marked active. VerseCheck raises no flag, so judge it yourself.' });
  } else if (m.v === 'noun') {
    out.push({ kind: 'note', text: ptc
      ? 'Note: a participle used as a noun or adjective is common in Hebrew; VerseCheck raises no voice flag.'
      : 'Note: this is a finite verb form (' + w.fm + '), and a noun or adjective rendering is not what the form itself suggests. Check this word.' });
  }
  if (!out.length) {
    out.push({ kind: 'ok', text: 'No flag raised. This is not a confirmation that the rendering is right; it only means VerseCheck\u2019s plain-conflict rules were not triggered.' });
  }
  return out;
}
function radioGroup(name, legend, opts, current) {
  return '<fieldset class="verb-radios"><legend>' + esc(legend) + '</legend>' + opts.map(function (o) {
    return '<label class="radio-label"><input type="radio" name="' + name + '" value="' + o[0] + '"' +
      (current === o[0] ? ' checked' : '') + '> ' + esc(o[1]) + '</label>';
  }).join('') + '</fieldset>';
}
function renderVerbCheck() {
  var v = verseData();
  var wrap = $('verb-rows');
  wrap.innerHTML = '';
  var marks = getMarks();
  var verbs = [];
  v.w.forEach(function (w, i) { if (w.vb) { verbs.push({ w: w, idx: i }); } });
  if (!verbs.length) {
    wrap.innerHTML = '<p class="muted">This verse has no verbs in the data.</p>';
    return;
  }
  verbs.forEach(function (entry) {
    var w = entry.w;
    var idx = entry.idx;
    var cur = marks[idx] || { t: '', v: '' };
    var row = document.createElement('div');
    row.className = 'verb-check-row';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Verb ' + (idx + 1) + ': ' + w.s);
    row.innerHTML =
      '<div class="verb-head"><span class="hebrew-inline" dir="rtl" lang="he">' + esc(w.s) + '</span> ' +
      '<span class="verb-form">' + esc(w.fm) + (w.tl ? ' \u2014 ' + esc(w.tl) : '') + ' \u00b7 ' + esc(voiceText(w.vc)) + '</span></div>' +
      '<div class="verb-groups">' +
      radioGroup('vt_' + idx, 'How the translation renders the tense', TENSE_OPTS, cur.t) +
      radioGroup('vv_' + idx, 'How the translation renders the voice', VOICE_OPTS, cur.v) +
      '</div><div class="verb-badges" role="status" aria-live="polite"></div>';
    var box = row.querySelector('.verb-badges');
    function paint() {
      box.innerHTML = '';
      badgesFor(w, marks[idx]).forEach(function (b) {
        var el = document.createElement('div');
        el.className = 'verb-badge badge-' + b.kind;
        var p = document.createElement('p');
        p.textContent = b.text;
        el.appendChild(p);
        if (b.why) {
          var q = document.createElement('p');
          q.className = 'badge-why';
          q.textContent = 'Why this may still be fine: ' + b.why;
          el.appendChild(q);
        }
        box.appendChild(el);
      });
    }
    row.querySelectorAll('input[type="radio"]').forEach(function (r) {
      r.addEventListener('change', function () {
        var m = marks[idx] || { t: '', v: '' };
        if (r.name.indexOf('vt_') === 0) { m.t = r.value; } else { m.v = r.value; }
        marks[idx] = m;
        store('vc_marks_' + refKey(), marks);
        paint();
      });
    });
    paint();
    wrap.appendChild(row);
  });
}

/* ---------- worksheet ---------- */
var DEMO_POINTS = [
  'The verse is 9:5 in Hebrew numbering, 9:6 in English numbering.',
  'The verbs are completed tense, not future.',
  'The word “name” (shemo) stands in the Hebrew and must not be dropped.',
  'The titles are God’s names; God does the calling; the child’s name is Prince of Peace.',
  'The setting is Hezekiah and the deliverance from Sennacherib (Isaiah 36–37).',
  'The verse is not quoted in the New Testament.',
  'Vayikra is active, not passive — the one who calls follows the verb (Genesis 1:5).',
  'Biblical names are theophoric — they carry God’s name without making the bearer God.',
  'Chabad (Judaica Press) and Artscroll render it with God as the subject of “called”.',
  '“Everlasting Father” speaks of the God who keeps His promise to David (2 Samuel 7).',
  'Vayikra’s count and tense: claimed 209 occurrences, past tense throughout.'
];
function getPoints() {
  var p = read('vc_ws_' + refKey(), []);
  return Array.isArray(p) ? p.filter(function (x) { return x && typeof x === 'object'; }) : [];
}
function setPoints(p) { store('vc_ws_' + refKey(), p); }
function renderWorksheet() {
  var wrap = $('points');
  wrap.innerHTML = '';
  var points = getPoints();
  $('load-demo').hidden = !(state.book === 'Isa' && state.ch === '9' && state.vs === '5' && points.length === 0);
  if (!points.length) {
    wrap.innerHTML = '<p class="muted">No points yet for this verse. Add the first one below.</p>';
    return;
  }
  points.forEach(function (p, i) {
    var div = document.createElement('div');
    div.className = 'point-row';
    div.innerHTML =
      '<div class="point-top"><span class="point-num">Point ' + (i + 1) + '</span>' +
      '<select class="point-status" aria-label="Point ' + (i + 1) + ' status">' +
      '<option value="unmarked">Unmarked</option>' +
      '<option value="verified">Verified</option>' +
      '<option value="supported">Supported</option>' +
      '<option value="not sustained">Not sustained</option>' +
      '</select>' +
      '<button type="button" class="point-delete" aria-label="Remove point ' + (i + 1) + '">Remove</button></div>' +
      '<textarea class="point-text" rows="2" aria-label="Point ' + (i + 1) + ' text"></textarea>' +
      '<textarea class="point-notes" rows="2" aria-label="Point ' + (i + 1) + ' notes" placeholder="Notes — the evidence, the ground, the dissent&hellip;"></textarea>';
    div.querySelector('.point-status').value = p.status || 'unmarked';
    div.querySelector('.point-text').value = p.text || '';
    div.querySelector('.point-notes').value = p.notes || '';
    function save() {
      var pts = getPoints();
      while (pts.length <= i) { pts.push({ text: '', status: 'unmarked', notes: '' }); }
      pts[i] = {
        text: div.querySelector('.point-text').value,
        status: div.querySelector('.point-status').value,
        notes: div.querySelector('.point-notes').value
      };
      setPoints(pts);
    }
    div.querySelector('.point-text').addEventListener('input', save);
    div.querySelector('.point-notes').addEventListener('input', save);
    div.querySelector('.point-status').addEventListener('change', save);
    div.querySelector('.point-delete').addEventListener('click', function () {
      if (!window.confirm('Remove point ' + (i + 1) + '? This cannot be undone.')) { return; }
      var pts = getPoints();
      pts.splice(i, 1);
      setPoints(pts);
      renderWorksheet();
    });
    wrap.appendChild(div);
  });
}
function exportWorksheet() {
  var v = verseData();
  var name = bookName();
  var lines = [];
  lines.push('# VerseCheck worksheet — ' + name + ' ' + state.ch + ':' + state.vs + ' (Hebrew numbering)');
  lines.push('');
  lines.push('English numbering: ' + name + ' ' + v.e + (v.n ? '. ' + v.n : ''));
  lines.push('');
  lines.push('## Hebrew verb forms (Open Scriptures Hebrew Bible)');
  lines.push('');
  v.w.forEach(function (w) {
    if (w.vb) {
      lines.push('- ' + w.s + ' — ' + w.fm + ' — ' + w.tl + ' · ' + voiceText(w.vc) + ' (' + w.d + ')');
    }
  });
  lines.push('');
  lines.push('## Markings (how the translation you checked renders each verb)');
  lines.push('');
  var marks = getMarks();
  var tl = { past: 'completed / past', future: 'future', other: 'present / other' };
  var vl = { active: 'active', passive: 'passive', noun: 'noun or adjective use' };
  var anyMark = false;
  v.w.forEach(function (w, i) {
    var m = marks[i];
    if (w.vb && m && (m.t || m.v)) {
      anyMark = true;
      lines.push('- ' + w.s + ' (' + w.fm + ') \u2014 tense marked: ' + (tl[m.t] || 'not marked') +
        '; voice marked: ' + (vl[m.v] || 'not marked'));
      badgesFor(w, m).forEach(function (b) {
        lines.push('  - ' + b.text + (b.why ? ' (Why this may still be fine: ' + b.why + ')' : ''));
      });
    }
  });
  if (!anyMark) { lines.push('(No verbs marked.)'); }
  lines.push('');
  lines.push('## Translation text checked');
  lines.push('');
  var own = read('vc_own_' + refKey(), '');
  lines.push(typeof own === 'string' && own ? own : '(None pasted.)');
  lines.push('');
  lines.push('## Points');
  lines.push('');
  var points = getPoints();
  if (!points.length) { lines.push('(No points recorded.)'); }
  points.forEach(function (p, i) {
    lines.push((i + 1) + '. [' + (p.status || 'unmarked').toUpperCase() + '] ' + (p.text || ''));
    if (p.notes) { lines.push('   Notes: ' + p.notes); }
  });
  lines.push('');
  lines.push('Exported from VerseCheck. The Hebrew forms are sourced from the Westminster Leningrad Codex via the Open Scriptures Hebrew Bible; the markings and notes are the user’s own.');
  var blob = new Blob([lines.join('\n')], { type: 'text/markdown' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'versecheck-' + name.toLowerCase() + '-' + state.ch + '-' + state.vs + '.md';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
}

/* ---------- previous / next verse (within the book on screen) ---------- */
function neighbour(dir) {
  var data = bookData();
  if (!data || !data.chapters[state.ch]) { return null; }
  var chs = sortedKeys(data.chapters);
  var ci = chs.indexOf(String(state.ch));
  var vss = sortedKeys(data.chapters[state.ch]);
  var vi = vss.indexOf(String(state.vs));
  if (ci < 0 || vi < 0) { return null; }
  if (dir > 0) {
    if (vi < vss.length - 1) { return { ch: state.ch, vs: vss[vi + 1] }; }
    if (ci < chs.length - 1) { return { ch: chs[ci + 1], vs: sortedKeys(data.chapters[chs[ci + 1]])[0] }; }
    return null;
  }
  if (vi > 0) { return { ch: state.ch, vs: vss[vi - 1] }; }
  if (ci > 0) {
    var prev = sortedKeys(data.chapters[chs[ci - 1]]);
    return { ch: chs[ci - 1], vs: prev[prev.length - 1] };
  }
  return null;
}
function updateNav() {
  var p = neighbour(-1), n = neighbour(1);
  document.querySelectorAll('.prev-verse').forEach(function (b) { b.disabled = !p; });
  document.querySelectorAll('.next-verse').forEach(function (b) { b.disabled = !n; });
}
var toastTimer = null;
function showToast(msg) {
  var el = $('toast');
  if (!el) { return; }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2200);
}
function stepVerse(dir, keepScroll) {
  var t = neighbour(dir);
  if (!t) { return false; }
  state.ch = t.ch; state.vs = t.vs;
  renderPicker();
  renderVerse();
  var h = $('ref-title');
  h.setAttribute('tabindex', '-1');
  h.focus({ preventScroll: true });
  var view = $('verse-view');
  if (!keepScroll && view && view.scrollIntoView) { view.scrollIntoView(); }
  return true;
}

/* ---------- swipe left / right to change verse (touch screens) ---------- */
var SWIPE = { x: 0, y: 0, t: 0, ok: false };
var SWIPE_MAX_MS = 800;
/* dx = least sideways distance in px; ratio = how much more sideways than vertical */
var SWIPE_LEVELS = { low: { dx: 110, ratio: 3 }, medium: { dx: 70, ratio: 2 }, high: { dx: 50, ratio: 1.5 } };
function swipeLevelName() {
  var l = read('vc_swipe_level', 'medium');
  return Object.prototype.hasOwnProperty.call(SWIPE_LEVELS, l) ? l : 'medium';
}
function swipeEnabled() { return read('vc_swipe', true) !== false; }
function swipeStart(e) {
  SWIPE.ok = false;
  if (!swipeEnabled() || !e.touches || e.touches.length !== 1) { return; }
  if (e.target && e.target.closest &&
      e.target.closest('textarea, select, input, button, a, label, .table-wrap, [contenteditable]')) { return; }
  if (window.visualViewport && window.visualViewport.scale > 1.05) { return; }
  SWIPE.x = e.touches[0].clientX;
  SWIPE.y = e.touches[0].clientY;
  SWIPE.t = Date.now();
  SWIPE.ok = true;
}
function swipeEnd(e) {
  if (!SWIPE.ok) { return; }
  SWIPE.ok = false;
  var c = e.changedTouches && e.changedTouches[0];
  if (!c) { return; }
  var lv = SWIPE_LEVELS[swipeLevelName()];
  var dx = c.clientX - SWIPE.x, dy = c.clientY - SWIPE.y;
  if (Date.now() - SWIPE.t > SWIPE_MAX_MS) { return; }
  if (Math.abs(dx) < lv.dx || Math.abs(dx) < lv.ratio * Math.abs(dy)) { return; }
  var sel = window.getSelection && window.getSelection().toString();
  if (sel) { return; }
  var dir = dx < 0 ? 1 : -1;
  if (stepVerse(dir, true)) {
    showToast(bookName() + ' ' + state.ch + ':' + state.vs + ' (Hebrew numbering)');
  } else {
    showToast((dir > 0 ? 'Last' : 'First') + ' verse of ' + bookName());
  }
}

/* ---------- wiring ---------- */
function go() {
  renderPicker();
  $('ref-title').textContent = 'Loading ' + bookName() + '\u2026';
  ensureBook(state.book, function () {
    var data = bookData();
    if (!data.chapters[state.ch]) { state.ch = sortedKeys(data.chapters)[0]; }
    if (!data.chapters[state.ch][state.vs]) { state.vs = sortedKeys(data.chapters[state.ch])[0]; }
    renderPicker();
    renderVerse();
  }, function () {
    $('ref-title').textContent = bookName() + ' could not be loaded. Reload the page to try again.';
  });
}
$('sel-book').addEventListener('change', function () {
  var want = this.value;
  var sel = this;
  sel.disabled = true;
  ensureBook(want, function () {
    sel.disabled = false;
    if (sel.value !== want) { return; }
    state.book = want;
    var data = bookData();
    state.ch = sortedKeys(data.chapters)[0];
    state.vs = sortedKeys(data.chapters[state.ch])[0];
    renderPicker();
    renderVerse();
  }, function () {
    sel.disabled = false;
    sel.value = state.book;
    window.alert('That book could not be loaded. Check your connection and try again.');
  });
});
$('sel-chapter').addEventListener('change', function () {
  state.ch = this.value;
  state.vs = sortedKeys(bookData().chapters[state.ch])[0];
  renderPicker();
  renderVerse();
});
$('sel-verse').addEventListener('change', function () {
  state.vs = this.value;
  renderVerse();
});
$('own-text').addEventListener('input', function () {
  store('vc_own_' + refKey(), this.value);
  paintHighlight(this.value);
});
$('add-point').addEventListener('click', function () {
  var pts = getPoints();
  pts.push({ text: '', status: 'unmarked', notes: '' });
  setPoints(pts);
  renderWorksheet();
});
$('load-demo').addEventListener('click', function () {
  if (getPoints().length) { renderWorksheet(); return; }
  setPoints(DEMO_POINTS.map(function (t) { return { text: t, status: 'unmarked', notes: '' }; }));
  renderWorksheet();
});
$('export-worksheet').addEventListener('click', exportWorksheet);
document.querySelectorAll('.prev-verse').forEach(function (b) { b.addEventListener('click', function () { stepVerse(-1); }); });
document.querySelectorAll('.next-verse').forEach(function (b) { b.addEventListener('click', function () { stepVerse(1); }); });
var swipeBox = document.querySelector('main');
swipeBox.addEventListener('touchstart', swipeStart, { passive: true });
swipeBox.addEventListener('touchend', swipeEnd, { passive: true });
swipeBox.addEventListener('touchcancel', function () { SWIPE.ok = false; }, { passive: true });
var swipeToggle = $('swipe-toggle');
if (swipeToggle) {
  swipeToggle.checked = swipeEnabled();
  swipeToggle.addEventListener('change', function () { store('vc_swipe', this.checked); });
}
var swipeLevel = $('swipe-level');
if (swipeLevel) {
  swipeLevel.value = swipeLevelName();
  swipeLevel.addEventListener('change', function () { store('vc_swipe_level', this.value); });
}
var versionEl = $('app-version');
if (versionEl) { versionEl.textContent = 'VerseCheck version ' + APP_VERSION; }

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', function (e) {
    if (e.data === 'offline-ready') { showToast('Offline copies of all three books are ready.'); }
  });
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').then(function () {
      if (navigator.connection && navigator.connection.saveData) { return null; }
      return navigator.serviceWorker.ready.then(function (r) { if (r.active) { r.active.postMessage('cacheRest'); } });
    }).catch(function () { /* offline support only; the app still runs */ });
  });
}
window.VC_DATA = window.VC_DATA || {};
go();
