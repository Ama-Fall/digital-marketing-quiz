'use strict';
/* Node tests for the light diagrams: node test-visuals.js
   Covers the leak rule, the id mapping, unchanged question ids, the
   answer-length audit, syntax, and local HTTP 200s. No browser needed;
   visualHtml is extracted from app.js and run for real with stubs. */
const fs = require('fs'), path = require('path'), vm = require('vm'), http = require('http');
const dir = __dirname;
let failures = 0;
function check(name, ok, extra) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
  if (!ok) failures++;
}

const win = {};
vm.runInNewContext(fs.readFileSync(path.join(dir, 'data.js'), 'utf8'), { window: win });
const V = require('./visuals.js');
const app = fs.readFileSync(path.join(dir, 'app.js'), 'utf8');
const Q = win.QUIZ_QUESTIONS, ids = Q.map(q => q.id);
const diagrams = Object.keys(V.diagrams), mapped = Object.keys(V.questions);

/* Syntax of every script, including the service worker. */
['data.js', 'visuals.js', 'app.js', 'sw.js'].forEach(f => {
  let ok = true; try { new vm.Script(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { ok = false; }
  check('syntax ' + f, ok);
});

/* Question ids unchanged: q1..q47, in order, 47 questions, 4 choices each. */
check('47 questions, ids q1..q47 in order',
  Q.length === 47 && ids.join(',') === Array.from({ length: 47 }, (_, i) => 'q' + (i + 1)).join(','));
check('every question keeps 4 choices and a valid answer',
  Q.every(q => q.choices.length === 4 && q.answer >= 0 && q.answer < 4));
check('save key untouched', app.includes("var SAVE_KEY = 'dmq-save-v1';"));

/* Diagrams and mapping. */
check('9 diagrams', diagrams.length === 9, diagrams.join(', '));
check('18 of 47 questions mapped', mapped.length === 18, mapped.join(' '));
check('every mapped id exists in data.js', mapped.every(id => ids.includes(id)));
check('every mapped diagram exists, none unused',
  mapped.every(id => V.diagrams[V.questions[id]]) &&
  diagrams.every(d => mapped.some(id => V.questions[id] === d)));

/* Leak rule: blank = zero text elements and none of the labelled words. */
diagrams.forEach(d => {
  const blank = V.diagrams[d].svg(false), labeled = V.diagrams[d].svg(true);
  const words = [...labeled.matchAll(/<text[^>]*>([^<]+)<\/text>/g)].map(m => m[1]);
  check(d + ': blank has zero <text>/<title>, labelled has labels',
    !/<text|<title/.test(blank) && words.length >= 2, words.length + ' labels');
  /* 1-2 letter labels (A, B, Ad) skipped: "B" alone matches viewBox. */
  check(d + ': no labelled word appears in blank SVG',
    words.filter(w => w.length > 2).every(w => !blank.includes(w)));
  check(d + ': caption and alt present, viewBox scales',
    !!V.diagrams[d].caption && !!V.diagrams[d].alt && blank.includes('viewBox="0 0 460'));
});

/* Run the real visualHtml from app.js with stubs. */
const src = app.match(/function visualHtml\(q, labeled, hiddenNote\) \{[\s\S]*?\n  \}/)[0];
const visualHtml = new Function('VISUALS', 'escapeHtml', 'terms',
  src + '; return visualHtml;')(V, s => String(s).replace(/"/g, '&quot;'), s => s);
mapped.forEach(id => {
  const pre = visualHtml({ id }, false), post = visualHtml({ id }, true);
  const d = V.diagrams[V.questions[id]];
  if (!(!/<text/.test(pre) && pre.includes('Labels hidden until you answer.') &&
        pre.includes('Unlabelled diagram') && !pre.includes(d.caption) && !pre.includes(d.alt) &&
        /<text/.test(post) && post.includes(d.caption))) check('render ' + id, false);
});
check('visualHtml: blank before, labelled after, for all 18', true);
check('visualHtml: unmapped question renders nothing', visualHtml({ id: 'q1' }, false) === '');

/* Gating in app.js: blank only while unanswered, labelled only in the
   explanation, and Second Chance returns before quiz.chosen is set. */
check('blank gated on !answered', app.includes("(answered ? '' : visualHtml(q, false))"));
check('flashcards label only when flipped',
  app.includes("visualHtml({ id: card.questionId }, fc.flipped"));
check('labelled only via explanationHtml',
  (app.match(/visualHtml\(q, true\)/g) || []).length === 1 &&
  app.indexOf('visualHtml(q, true)') > app.indexOf('function explanationHtml') &&
  app.indexOf('visualHtml(q, true)') < app.indexOf('function renderQuiz'));
const sc = app.indexOf('consumeSecondChance(save,q.id,i)');
check('Second Chance first try returns before chosen is set',
  sc > 0 && app.slice(sc, app.indexOf('quiz.chosen = i;', sc)).includes('return;'));

/* Index / service worker. */
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');
check('visuals.js loads after data.js, before app.js',
  html.indexOf('data.js') < html.indexOf('visuals.js') && html.indexOf('visuals.js') < html.indexOf('app.js'));
check('sw precaches visuals.js at dmq-v12', sw.includes("'visuals.js'") && sw.includes("'dmq-v12'"));

/* Answer-length audit (content untouched, reported as found). */
let strict = 0, tied = 0, shortest = 0; const pos = [0, 0, 0, 0];
Q.forEach(q => {
  const lens = q.choices.map(c => c.length), max = Math.max(...lens), min = Math.min(...lens);
  if (lens[q.answer] === max) (lens.filter(l => l === max).length === 1 ? strict++ : tied++);
  if (lens[q.answer] === min) shortest++;
  pos[q.answer]++;
});
console.log('\nAnswer-length audit, 47 questions: correct strictly longest ' + strict +
  ' (' + (strict / 47 * 100).toFixed(1) + '%, chance 25%), tied longest ' + tied +
  ', shortest ' + shortest + '; positions A/B/C/D = ' + pos.join('/'));

/* Local HTTP 200 for the shipped files. */
const files = ['index.html', 'styles.css', 'data.js', 'visuals.js', 'app.js', 'sw.js', 'manifest.webmanifest'];
const server = http.createServer((req, res) => {
  const f = path.join(dir, decodeURIComponent(req.url.slice(1)));
  if (!f.startsWith(dir) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200); res.end(fs.readFileSync(f));
});
server.listen(0, '127.0.0.1', async () => {
  const port = server.address().port;
  for (const f of files) {
    const r = await fetch('http://127.0.0.1:' + port + '/' + f);
    check('HTTP 200 ' + f, r.status === 200 && (await r.text()).length > 0);
  }
  server.close();
  console.log(failures ? '\n' + failures + ' FAILURES' : '\nAll checks passed.');
  process.exit(failures ? 1 : 0);
});
