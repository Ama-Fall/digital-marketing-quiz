'use strict';
/* Node tests for the bottom action bar and flashcards:
   node test-flashcards.js
   The load-bearing checks: cards are derived from the 47 questions and
   63 glossary terms already in data.js (nothing invented, ids stable),
   a front never carries its answer, a labelled diagram or a definition
   that gives the back away, Know it pays 2 XP once ever and no coins,
   markings survive the device save, a backup code and a reload, old
   saves load untouched, and the bar is fixed to the bottom with the
   safe area at every width. The real UI runs against a DOM stub. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const D = require('./app.js');
const V = require('./visuals.js');
const win = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'data.js'), 'utf8'), { window: win });
const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
let failures = 0;
function check(name, ok, extra) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
  if (!ok) failures++;
}
const MODULES = win.QUIZ_MODULES, Q = win.QUIZ_QUESTIONS, TERMS = win.QUIZ_TERMS;
const cards = D.buildFlashcards(MODULES, Q, TERMS);
const matcher = D.termMatcher(TERMS);

/* ---- the deck, derived and only derived ---- */
check('110 cards: 47 questions + 63 glossary terms',
  cards.length === 110 && cards.filter(c => c.kind === 'question').length === 47 &&
  cards.filter(c => c.kind === 'term').length === 63 &&
  Q.length === 47 && Object.keys(TERMS).length === 63);
check('card ids are unique and built from stable ids',
  new Set(cards.map(c => c.id)).size === 110 &&
  cards[0].id === 'fc-q-q1' && cards.some(c => c.id === 'fc-term-meta-pixel'));
check('every question card is its own question, answer and explanation, in its module',
  Q.every(q => {
    const c = cards.find(x => x.questionId === q.id);
    return c && c.front === q.q && c.back === q.choices[q.answer] && c.extra === q.why &&
      c.category === String(q.module) &&
      c.categoryLabel === MODULES.find(m => String(m.id) === String(q.module)).name;
  }));
check('every term card is its own term, definition and example',
  Object.keys(TERMS).every(k => {
    const c = cards.find(x => x.termKey === k);
    return c && c.front === TERMS[k].title && c.back === TERMS[k].def &&
      c.extra === TERMS[k].example && c.category === 'glossary';
  }));
check('question ids, answers and modules untouched',
  Q.map(q => q.id).join(',') === Array.from({ length: 47 }, (_, i) => 'q' + (i + 1)).join(',') &&
  MODULES.length === 14);
check('filters: a module, the glossary, review only',
  D.filterFlashcards(cards, {}, { category: 'm1' }).length ===
    Q.filter(q => q.module === 'm1').length &&
  D.filterFlashcards(cards, {}, { category: 'glossary' }).length === 63 &&
  D.filterFlashcards(cards, { 'fc-q-q1': 'review', 'fc-q-q2': 'known' },
    { onlyReview: true }).map(c => c.id).join() === 'fc-q-q1');

/* ---- no leak on any front ---- */
let safeLinks = 0, frontsWithLinks = 0;
const frontHtml = cards.map(c =>
  D.linkTerms(c.front, TERMS, matcher, D.flashcardFrontGuard(c, TERMS, matcher)));
frontHtml.forEach(h => {
  const n = (h.match(/data-term=/g) || []).length;
  safeLinks += n; if (n) frontsWithLinks++;
});
check('no front contains its answer or explanation',
  cards.every((c, i) => !frontHtml[i].includes(D.escapeHtml(c.back)) &&
    (!c.extra || !frontHtml[i].includes(D.escapeHtml(c.extra)))));
check('no definition a front can open gives the back away',
  cards.every((c, i) => [...frontHtml[i].matchAll(/data-term="([^"]+)"/g)].every(m =>
    m[1] !== c.termKey && !D.definitionLeaks(TERMS[m[1]].def, c.back + ' ' + c.extra) &&
    !(c.back + ' ' + c.extra).toLowerCase().includes(m[1]))));
check('term cards never link themselves; safe terms stay tappable elsewhere',
  cards.filter(c => c.kind === 'term').every(c =>
    !frontHtml[cards.indexOf(c)].includes('data-term=')) && frontsWithLinks > 10,
  frontsWithLinks + ' fronts with ' + safeLinks + ' safe definition links');
const pictured = cards.filter(c => c.kind === 'question' && V.questions[c.questionId]);
check('pictures: 18 question cards, 9 diagrams, blank front and labelled back',
  pictured.length === 18 && Object.keys(V.diagrams).length === 9 &&
  pictured.every(c => {
    const d = V.diagrams[V.questions[c.questionId]];
    return !/<text/.test(d.svg(false)) && /<text/.test(d.svg(true));
  }));
check('only the showing face is rendered, picture included',
  app.includes("visualHtml({ id: card.questionId }, fc.flipped") &&
  app.includes('var face = fc.flipped') && !app.includes('flashcard-back'));

/* ---- marks, XP and persistence ---- */
const save = D.defaultSave();
Object.assign(save, { lifetimeXP: 500, xpBalance: 120, coins: 40 });
check('first Know it pays 2 XP and no coins',
  D.markCard(save, 'fc-q-q1', 'known', '2026-12-11').xp === 2 &&
  save.lifetimeXP === 502 && save.xpBalance === 122 && save.coins === 40);
check('Review again pays nothing',
  D.markCard(save, 'fc-q-q2', 'review', '2026-12-11').xp === 0 && save.lifetimeXP === 502);
D.markCard(save, 'fc-q-q1', 'review', '2026-12-11');
check('marking known again pays nothing a second time',
  D.markCard(save, 'fc-q-q1', 'known', '2026-12-11').xp === 0 && save.lifetimeXP === 502);
save.cardMarks = {};   // a markings reset
check('a reset cannot farm XP: the rewarded list survives it',
  D.markCard(save, 'fc-q-q1', 'known', '2026-12-11').xp === 0 && save.lifetimeXP === 502 &&
  app.includes('the rewarded list stays, so XP cannot be farmed'));
check('junk marks change nothing',
  !D.markCard(save, 'fc-q-q3', 'mastered').ok && !D.markCard(save, '', 'known').ok);
D.markCard(save, 'fc-term-reach', 'review', '2026-12-11');
const stats = D.cardStats(cards, save.cardMarks);
check('stats count only cards that exist',
  stats.total === 110 && stats.known === 1 && stats.review === 1 && stats.unmarked === 108 &&
  D.cardStats(cards, { 'fc-gone': 'known' }).known === 0);
check('backup code round trip keeps markings, rewarded list and progress',
  JSON.stringify(D.decodeBackup(D.encodeBackup(save)).cardMarks) === JSON.stringify(save.cardMarks) &&
  JSON.stringify(D.decodeBackup(D.encodeBackup(save)).cardRewarded) === JSON.stringify(['fc-q-q1']) &&
  D.decodeBackup(D.encodeBackup(save)).coins === 40 &&
  D.decodeBackup(D.encodeBackup(save)).lifetimeXP === 502);
check('device save shape (JSON) keeps markings',
  JSON.stringify(D.sanitizeSave(JSON.parse(JSON.stringify(save))).cardMarks) ===
    JSON.stringify(save.cardMarks));

const old = D.defaultSave();
delete old.cardMarks; delete old.cardRewarded; delete old.character;
Object.assign(old, { lifetimeXP: 1234, xpBalance: 300, coins: 87, totalAnswered: 90,
  totalCorrect: 71, missedIds: ['q3'] });
old.owned.push('puffer'); old.equipped.top = 'puffer';
const loaded = D.sanitizeSave(JSON.parse(JSON.stringify(old)));
check('an old save gains empty markings and nothing else changes',
  JSON.stringify(loaded.cardMarks) === '{}' && loaded.cardRewarded.length === 0 &&
  loaded.lifetimeXP === 1234 && loaded.xpBalance === 300 && loaded.coins === 87 &&
  loaded.totalAnswered === 90 && loaded.missedIds.join() === 'q3' &&
  loaded.equipped.top === 'puffer' &&
  JSON.stringify(loaded.character) === JSON.stringify(D.DEFAULT_CHARACTER));
check('an old backup code imports the same way',
  D.decodeBackup(Buffer.from(JSON.stringify(old), 'utf8').toString('base64')).coins === 87);
check('junk markings are dropped field by field',
  JSON.stringify(D.sanitizeSave(Object.assign({}, old,
    { cardMarks: { 'fc-q-q1': 'known', 'fc-q-q2': 'mastered', x: 7 }, cardRewarded: 'no' })).cardMarks) ===
    JSON.stringify({ 'fc-q-q1': 'known' }));
check('economy untouched: catalog, exchange and quiz XP',
  D.CATALOG.length === 172 && D.EXCHANGE_XP === 10 && D.EXCHANGE_COINS === 5 &&
  D.XP_CORRECT === 10 && D.CARD_XP === 2);

/* ---- the bottom action bar ---- */
check('bar holds Practice, Cards, Shop, Profile in that order, labelled',
  [...html.matchAll(/id="tab-(\w+)"/g)].map(m => m[1]).join() === 'home,cards,shop,profile' &&
  html.includes('aria-label="Flashcards"') && html.includes('<nav class="tab-bar" aria-label="Main">') &&
  ['Practice', 'Cards', 'Shop', 'Profile'].every(t => html.includes('<span>' + t + '</span>')));
check('fixed to the bottom with the safe area, at every width',
  /\.tab-bar \{\s*position: fixed; left: 0; right: 0; bottom: 0;/.test(css) &&
  css.includes('padding: 8px 12px calc(8px + env(safe-area-inset-bottom))') &&
  !/\.tab-bar \{\s*position: static/.test(css) && !css.includes('body { padding-bottom: 0; }'));
check('content clears the bar, toast sits above it, buttons are capped and centred',
  css.includes('padding-bottom: calc(94px + env(safe-area-inset-bottom))') &&
  css.includes('bottom: calc(100px + env(safe-area-inset-bottom))') &&
  css.includes('justify-content: center') && css.includes('max-width: 220px'));
check('active tab is filled and ringed, not colour alone; phone width tightens',
  css.includes('.tab-bar button[aria-current="page"]') && css.includes('background: var(--tab-active)') &&
  css.includes('.tab-bar button { font-size: .76rem;'));
check('studio colours, not the healthcare plum',
  css.includes('--bg: #0c1512') && css.includes('--accent: #38e1c6') &&
  !css.includes('#180b24') && !css.includes('#ff9eb5'));
check('cards screen is routed and the tab state knows it',
  app.includes("screen === 'cards') renderCards()") &&
  app.includes("['home', 'cards', 'shop', 'profile']"));

/* ---- the real UI, run against a small DOM stub ---- */
(function () {
  const store = {};
  function boot() {
    const els = {}, handlers = {};
    const el = () => ({ innerHTML: '', textContent: '', hidden: true, style: {}, value: '',
      attrs: {}, setAttribute(k, v) { this.attrs[k] = v; },
      removeAttribute(k) { delete this.attrs[k]; },
      addEventListener() {}, focus() {}, querySelector: () => null,
      select() {}, setSelectionRange() {} });
    const ctx = { console, setTimeout, clearTimeout, TextEncoder, TextDecoder,
      btoa: s => Buffer.from(s, 'binary').toString('base64'),
      atob: s => Buffer.from(s, 'base64').toString('binary'),
      localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } },
      location: { protocol: 'file:', hostname: '' }, navigator: {},
      document: { getElementById: id => els[id] || (els[id] = el()),
        documentElement: el(),
        addEventListener: (type, fn) => { handlers[type] = fn; } },
      scrollTo() {}, addEventListener() {} };
    ctx.window = ctx; ctx.globalThis = ctx;
    vm.createContext(ctx);
    ['data.js', 'visuals.js', 'app.js'].forEach(f =>
      vm.runInContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), ctx));
    const tap = attrs => handlers.click({ target: { closest: () =>
      ({ getAttribute: k => attrs[k] || null }) } });
    return { els, tap, handlers };
  }
  let ui = boot();
  check('UI: home offers flashcards and the Practice tab is current',
    ui.els.app.innerHTML.includes('110 cards') &&
    ui.els['tab-home'].attrs['aria-current'] === 'page');
  ui.tap({ 'data-action': 'nav', 'data-screen': 'cards' });
  let page = ui.els.app.innerHTML;
  check('UI: cards screen, first front, Cards tab current',
    page.includes('<h1 tabindex="-1">Flashcards</h1>') && page.includes('Card 1 of 110') &&
    page.includes('Know it') && page.includes('Review again') && page.includes('Shuffle') &&
    page.includes('id="fc-category"') &&
    ui.els['tab-cards'].attrs['aria-current'] === 'page' &&
    !ui.els['tab-home'].attrs['aria-current']);
  check('UI: the front page carries no answer, explanation or labelled diagram',
    !page.includes(D.escapeHtml(cards[0].back)) && !page.includes(D.escapeHtml(cards[0].extra)));
  ui.tap({ 'data-action': 'fc-flip' });
  page = ui.els.app.innerHTML;
  check('UI: flipping shows the answer and its explanation',
    page.includes('discovery, visual browsing') && page.includes('No platform guarantees'));
  ui.tap({ 'data-action': 'fc-mark', 'data-mark': 'known' });
  let saved = JSON.parse(store['dmq-save-v1']);
  page = ui.els.app.innerHTML;
  check('UI: Know it saves, pays 2 XP once, and moves to the pictured second card',
    saved.cardMarks['fc-q-q1'] === 'known' && saved.lifetimeXP === 2 && saved.coins === 0 &&
    page.includes('Card 2 of 110') && page.includes('quiz-visual') &&
    page.includes('Labels hidden until you flip the card.') &&
    !page.includes(D.escapeHtml(cards[1].back)));
  ui.tap({ 'data-action': 'fc-flip' });
  check('UI: the back labels the diagram',
    ui.els.app.innerHTML.includes('>funnel</button>:') &&
    ui.els.app.innerHTML.includes('<text'));
  ui.tap({ 'data-action': 'fc-mark', 'data-mark': 'review' });
  saved = JSON.parse(store['dmq-save-v1']);
  check('UI: Review again saves and pays nothing',
    saved.cardMarks['fc-q-q2'] === 'review' && saved.lifetimeXP === 2);
  ui.tap({ 'data-action': 'fc-review' });
  check('UI: review only holds just the marked card',
    ui.els.app.innerHTML.includes('Card 1 of 1') &&
    ui.els.app.innerHTML.includes('Review again</span>'));
  ui.tap({ 'data-action': 'fc-review' });
  ui.handlers.change({ target: { id: 'fc-category', value: 'glossary', getAttribute: () => null } });
  check('UI: the glossary filter holds 63 term cards',
    ui.els.app.innerHTML.includes('Card 1 of 63') &&
    ui.els.app.innerHTML.includes('What does this mean?'));
  ui.tap({ 'data-action': 'fc-shuffle' });
  check('UI: shuffle offers the way back to order',
    ui.els.app.innerHTML.includes('Back in order'));
  ui.tap({ 'data-action': 'fc-unshuffle' });
  ui.handlers.change({ target: { id: 'fc-category', value: 'all', getAttribute: () => null } });
  ui = boot();   // reload on the same device storage
  ui.tap({ 'data-action': 'nav', 'data-screen': 'cards' });
  check('UI: markings and XP survive a reload',
    ui.els.app.innerHTML.includes('<strong>1 known</strong>') &&
    ui.els.app.innerHTML.includes('1 to review again') &&
    JSON.parse(store['dmq-save-v1']).lifetimeXP === 2);
  ui.tap({ 'data-action': 'fc-reset' });
  ui.tap({ 'data-action': 'fc-reset-confirm' });
  saved = JSON.parse(store['dmq-save-v1']);
  check('UI: resetting markings keeps the rewarded list and the XP',
    JSON.stringify(saved.cardMarks) === '{}' &&
    JSON.stringify(saved.cardRewarded) === JSON.stringify(['fc-q-q1']) &&
    saved.lifetimeXP === 2);
})();

console.log(failures ? '\n' + failures + ' FAILURES' : '\nAll checks passed.');
process.exit(failures ? 1 : 0);
