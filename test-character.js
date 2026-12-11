'use strict';
/* Node tests for free character customization: node test-character.js
   The load-bearing checks: the pre-customization character is the exact
   default (SHA-256 of the SVG this site drew before the feature, in
   three outfits, with only the per-render id counter normalized), old
   saves and old backup codes load unchanged, new choices survive a
   backup round trip, no trait costs anything, and clothes fit because
   the garment, its clip and its sheen warp to the identical path.
   Every body x build x height x hairstyle is rendered, and every
   wearable catalog item is rendered on four unlike bodies. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const D = require('./app.js');
const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
const sw = fs.readFileSync(path.join(__dirname, 'sw.js'), 'utf8');
let failures = 0;
function check(name, ok, extra) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
  if (!ok) failures++;
}
const C = o => Object.assign({}, D.DEFAULT_CHARACTER, o || {});
const E = o => Object.assign({}, D.DEFAULT_EQUIPPED, o || {});
const norm = s => s.replace(/(sheen|torso|sl|sr|ll|lr|bg|shoea|shoeb)(\d+)/g, '$1#');
const hash = s => crypto.createHash('sha256').update(s).digest('hex');
const sane = s => /^<svg viewBox="0 0 320 540"/.test(s) && s.endsWith('</svg>') &&
  !/NaN|undefined|\[object|Infinity/.test(s) &&
  [...s.matchAll(/url\(#([^)]+)\)/g)].every(m => s.includes('id="' + m[1] + '"'));

/* ---- the original character, byte for byte ---- */
const BASELINE = [
  [{}, '657355461f6410aa5f03e786033d40516382864ab23786731c7c4dba998bb6e3'],
  [{ top: 'puffer', bottoms: 'camo-cargos', hat: 'crown', glasses: 'visor', shoes: 'gold-shoes',
     backpack: 'rocket-pack', accessory: 'camera', background: 'bg-space', aura: 'aura-grand' },
   'bd782b4dbc1f0f3edc9ec0f4ea3b368e2fb3cbd99b62edc02ee0ee72b01133c9'],
  [{ top: 'blazer', bottoms: 'pinstripe', hat: 'fedora', shoes: 'boots',
     accessory: 'chain', background: 'bg-office' },
   '452a2f7c6721638d5f1ae01a962151bbfd7298cc023d7f2c8e642eb05b6b5764']
];
BASELINE.forEach(([outfit, want], i) => {
  check('default SVG ' + (i + 1) + ' is the pre-customization art, no character passed',
    hash(norm(D.characterSVG(E(outfit)))) === want);
  check('default SVG ' + (i + 1) + ' identical with the default character spelled out',
    hash(norm(D.characterSVG(E(outfit), undefined, C()))) === want);
});
check('defaults are the original traits', JSON.stringify(D.DEFAULT_CHARACTER) === JSON.stringify({
  skin: 'tone-6', hair: 'fade', hairColor: 'black', body: 'masculine',
  build: 'average', height: 'taller', facialHair: true }));

/* ---- old saves and old backup codes ---- */
const old = D.defaultSave();
delete old.character;
Object.assign(old, { lifetimeXP: 1234, xpBalance: 300, coins: 87, currentStreak: 4,
  bestStreak: 11, totalAnswered: 90, totalCorrect: 71, missedIds: ['q3', 'q17'] });
old.owned.push('puffer', 'crown'); old.equipped.top = 'puffer'; old.equipped.hat = 'crown';
const loaded = D.sanitizeSave(JSON.parse(JSON.stringify(old)));
check('old save gains the original character and nothing else changes',
  JSON.stringify(loaded.character) === JSON.stringify(D.DEFAULT_CHARACTER) &&
  loaded.lifetimeXP === 1234 && loaded.xpBalance === 300 && loaded.coins === 87 &&
  loaded.currentStreak === 4 && loaded.bestStreak === 11 && loaded.totalAnswered === 90 &&
  loaded.totalCorrect === 71 && loaded.missedIds.join() === 'q3,q17' &&
  loaded.equipped.top === 'puffer' && loaded.equipped.hat === 'crown' &&
  loaded.owned.includes('puffer') && loaded.owned.includes('crown'));
const oldCode = Buffer.from(JSON.stringify(old), 'utf8').toString('base64');
const imported = D.decodeBackup(oldCode);
check('old backup code imports unchanged, original character',
  imported.lifetimeXP === 1234 && imported.coins === 87 && imported.equipped.top === 'puffer' &&
  JSON.stringify(imported.character) === JSON.stringify(D.DEFAULT_CHARACTER));
check('that old save still draws the exact original figure',
  hash(norm(D.characterSVG(E(), undefined, imported.character))) === BASELINE[0][1]);

/* ---- new choices persist ---- */
const picked = { skin: 'tone-2', hair: 'hijab', hairColor: 'teal', body: 'feminine',
  build: 'fuller', height: 'shorter', facialHair: false };
const save = D.defaultSave(); save.character = Object.assign({}, picked);
save.lifetimeXP = 500; save.xpBalance = 120; save.coins = 40;
check('backup code round trip keeps every trait and the progress',
  JSON.stringify(D.decodeBackup(D.encodeBackup(save)).character) === JSON.stringify(picked) &&
  D.decodeBackup(D.encodeBackup(save)).coins === 40);
check('device save shape (JSON) keeps every trait',
  JSON.stringify(D.sanitizeSave(JSON.parse(JSON.stringify(save))).character) === JSON.stringify(picked));
check('junk traits fall back field by field, good ones survive',
  JSON.stringify(D.sanitizeCharacter({ skin: 'green', hair: 'braids', body: 7, height: null,
    facialHair: 'yes', build: 'slim' })) === JSON.stringify(C({ hair: 'braids', build: 'slim' })));
check('non-object character is the original',
  JSON.stringify(D.sanitizeCharacter('nope')) === JSON.stringify(D.DEFAULT_CHARACTER) &&
  JSON.stringify(D.sanitizeCharacter([1, 2])) === JSON.stringify(D.DEFAULT_CHARACTER));

/* ---- free, and traits rather than labels for people ---- */
const wallet = D.defaultSave();
Object.assign(wallet, { lifetimeXP: 800, xpBalance: 200, coins: 55 });
const before = JSON.stringify([wallet.lifetimeXP, wallet.xpBalance, wallet.coins, wallet.owned, wallet.equipped]);
let allSet = true;
D.SKIN_TONES.forEach(t => { allSet = D.setCharacterOption(wallet, 'skin', t.id) && allSet; });
D.HAIR_COLORS.forEach(t => { allSet = D.setCharacterOption(wallet, 'hairColor', t.id) && allSet; });
Object.keys(D.CHARACTER_OPTIONS).forEach(k =>
  D.CHARACTER_OPTIONS[k].forEach(o => { allSet = D.setCharacterOption(wallet, k, o.id) && allSet; }));
allSet = D.setCharacterOption(wallet, 'facialHair', false) && allSet;
check('every trait can be picked', allSet);
check('picking all of them costs no XP, no coins, no items',
  JSON.stringify([wallet.lifetimeXP, wallet.xpBalance, wallet.coins, wallet.owned, wallet.equipped]) === before);
check('unknown trait or value changes nothing',
  !D.setCharacterOption(wallet, 'skin', 'tone-99') && !D.setCharacterOption(wallet, 'coins', 999) &&
  !D.setCharacterOption(wallet, 'facialHair', 'on') && wallet.coins === 55);
const labels = D.SKIN_TONES.concat(D.HAIR_COLORS,
  ...Object.values(D.CHARACTER_OPTIONS)).map(o => o.id + ' ' + o.label).join(' ').toLowerCase();
check('no race or ethnicity option anywhere in the choices',
  !/race|ethnic|african|asian|caucasian|hispanic|latino|white skin|black skin/.test(labels), labels.slice(0, 60) + '...');
check('catalog and power-up prices untouched (172 items)',
  D.CATALOG.length === 172 &&
  hash(D.CATALOG.map(i => i.id + ':' + i.slot + ':' + i.price).join(',')) ===
    'e6f48ba665c566afbb5c4c6cb3240ce8d5b8f1b3ba1d51a95b445e060d331b2e' &&
  hash(D.POWERUPS.map(i => i.id + ':' + i.price).join(',')) ===
    '584111a1b650984866f0a1e2f29f7d990756f36b168b46d6a67b2869ebec7497' &&
  D.EXCHANGE_XP === 10 && D.EXCHANGE_COINS === 5);

/* ---- options on offer ---- */
check('8 skin tones, each with its own shading and lips',
  D.SKIN_TONES.length === 8 && D.SKIN_TONES.every(t =>
    ['base', 'light', 'hi', 'shade', 'deep', 'lip', 'lipLine', 'lipHi']
      .every(k => /^#[0-9a-f]{6}$/.test(t[k]))) &&
  new Set(D.SKIN_TONES.map(t => t.base + t.shade + t.lip)).size === 8);
check('tone 6 is the original palette exactly',
  D.SKIN_TONES[5].base === '#6f452a' && D.SKIN_TONES[5].light === '#855630' &&
  D.SKIN_TONES[5].hi === '#96683d' && D.SKIN_TONES[5].shade === '#57331e' &&
  D.SKIN_TONES[5].deep === '#3f2413' && D.SKIN_TONES[5].lip === '#5d3628');
check('hair: fade, curly, long, braids, bald, hijab; 9 colours',
  D.CHARACTER_OPTIONS.hair.map(o => o.id).join() === 'fade,curly,long,braids,bald,hijab' &&
  D.HAIR_COLORS.length === 9);
check('body, build and height each offer three',
  ['body', 'build', 'height'].every(k => D.CHARACTER_OPTIONS[k].length === 3));
D.SKIN_TONES.forEach(t => check('skin ' + t.id + ' is drawn in its own tones',
  [t.base, t.light, t.shade, t.lip].every(hex =>
    D.characterSVG(E(), '', C({ skin: t.id })).includes(hex))));
D.HAIR_COLORS.forEach(t => check('hair colour ' + t.id + ' is drawn',
  D.characterSVG(E(), '', C({ hairColor: t.id, hair: 'long' })).includes(t.base) &&
  D.characterSVG(E(), '', C({ hairColor: t.id, hair: 'hijab' })).includes(t.base)));
const hairArt = D.CHARACTER_OPTIONS.hair.map(o => norm(D.characterSVG(E(), '', C({ hair: o.id }))));
check('all six hairstyles draw differently', new Set(hairArt).size === 6);
check('hijab is a wrap with the face cut out, no facial hair under it',
  hairArt[5].includes('fill-rule="evenodd"') && !hairArt[5].includes('M138 73 C140 88'));
check('facial hair on and off both draw, on is the original',
  D.characterSVG(E(), '', C()).includes('M138 73 C140 88') &&
  !D.characterSVG(E(), '', C({ facialHair: false })).includes('M138 73 C140 88'));

/* ---- how fitting works, in numbers ---- */
const bodies = D.CHARACTER_OPTIONS.body.map(o => o.id);
const builds = D.CHARACTER_OPTIONS.build.map(o => o.id);
let headExact = true, ankleExact = true, lo = 9, hi = 0;
bodies.forEach(b => builds.forEach(bu => {
  const c = C({ body: b, build: bu });
  [0, 30, 70, 88].forEach(y => { headExact = D.characterScaleAt(c, y) === 1 && headExact; });
  [485, 500, 514, 540].forEach(y => { ankleExact = D.characterScaleAt(c, y) === 1 && ankleExact; });
  for (let y = 0; y <= 540; y += 5) { const s = D.characterScaleAt(c, y); lo = Math.min(lo, s); hi = Math.max(hi, s); }
}));
check('profile is exactly 1 at the head, so hats and glasses never move', headExact);
check('profile is exactly 1 at the ankles and soles, so shoes never move', ankleExact);
check('width never strays past about a fifth either way (no stretched prints)',
  lo > 0.79 && hi < 1.19, 'scale range ' + lo.toFixed(3) + ' to ' + hi.toFixed(3));
check('feminine: narrower shoulders and waist, wider hips than masculine',
  D.characterScaleAt(C({ body: 'feminine' }), 110) < 1 &&
  D.characterScaleAt(C({ body: 'feminine' }), 220) < D.characterScaleAt(C({ body: 'feminine' }), 110) &&
  D.characterScaleAt(C({ body: 'feminine' }), 300) > 1);
check('neutral sits between, build orders slim < average < fuller',
  D.characterScaleAt(C({ body: 'neutral' }), 220) > D.characterScaleAt(C({ body: 'feminine' }), 220) &&
  D.characterScaleAt(C({ body: 'neutral' }), 220) < 1 &&
  bodies.every(b => D.characterScaleAt(C({ body: b, build: 'slim' }), 230) <
    D.characterScaleAt(C({ body: b }), 230) &&
    D.characterScaleAt(C({ body: b }), 230) < D.characterScaleAt(C({ body: b, build: 'fuller' }), 230)));
check('height scales the person from the soles, taller is unscaled',
  D.characterSVG(E(), '', C({ height: 'shorter' })).includes('translate(160 516) scale(0.965 0.905) translate(-160 -516)') &&
  D.characterSVG(E(), '', C({ height: 'average' })).includes('scale(0.985 0.955)') &&
  !D.characterSVG(E(), '', C()).includes('translate(160 516)'));

/* Garment = clip = sheen after the warp: the print still ends exactly at
   the seam on a body the clothes were never cut for. */
[['feminine', 'fuller', 'hijab'], ['feminine', 'slim', 'long'],
 ['neutral', 'slim', 'braids'], ['masculine', 'fuller', 'curly']].forEach(([b, bu, h]) => {
  const s = D.characterSVG(E({ top: 'puffer', bottoms: 'camo-cargos', shoes: 'boots' }), '',
    C({ body: b, build: bu, hair: h }));
  const clips = [...s.matchAll(/<clipPath id="([^"]+)"><path d="([^"]+)"/g)];
  check(b + '/' + bu + ': every clip path is the garment path itself',
    clips.length === 7 && clips.every(m => s.split('d="' + m[2] + '"').length - 1 >= 3),
    clips.map(m => m[1].replace(/\d+$/, '')).join(' '));
});

/* ---- render everything ---- */
let n = 0, bad = [];
bodies.forEach(b => builds.forEach(bu =>
  D.CHARACTER_OPTIONS.height.forEach(ht => D.CHARACTER_OPTIONS.hair.forEach(h => {
    const s = D.characterSVG(E({ hat: 'cap', glasses: 'round', backpack: 'canvas-pack' }), '',
      C({ body: b, build: bu, height: ht.id, hair: h.id, facialHair: h.id !== 'hijab' }));
    n++; if (!sane(s)) bad.push([b, bu, ht.id, h.id].join('/'));
  }))));
check('every body x build x height x hairstyle renders clean', !bad.length, n + ' figures ' + bad.join(' '));

const looks = [
  C({ body: 'feminine', build: 'fuller', hair: 'hijab', skin: 'tone-8', hairColor: 'coral' }),
  C({ body: 'feminine', build: 'slim', hair: 'long', skin: 'tone-1', hairColor: 'blonde', facialHair: false }),
  C({ body: 'neutral', build: 'slim', hair: 'braids', height: 'shorter', skin: 'tone-7', facialHair: false }),
  C({ build: 'fuller', hair: 'curly', skin: 'tone-3', hairColor: 'auburn', height: 'average' })
];
n = 0; bad = []; let rectOut = [];
D.CATALOG.forEach(it => looks.forEach((look, li) => {
  const e = E(); e[it.slot] = it.id;
  const s = D.characterSVG(e, '', look); n++;
  if (!sane(s)) bad.push(it.id + '@' + li);
  if (!['background', 'aura'].includes(it.slot)) {
    [...s.matchAll(/<rect [^>]*\/>/g)].forEach(m => {
      const x = +((m[0].match(/ x="(-?[\d.]+)"/) || [])[1] || 0);
      const w = +((m[0].match(/ width="(-?[\d.]+)"/) || [])[1] || 0);
      if (x < 0 || x + w > 320) rectOut.push(it.id + '@' + li);
    });
  }
}));
check('every catalog item on four unlike bodies renders clean', !bad.length, n + ' figures ' + bad.slice(0, 5).join(' '));
check('nothing rectangular is pushed out of the 320 wide scene', !rectOut.length, rectOut.slice(0, 5).join(' '));

/* ---- wiring ---- */
check('customizer is on the profile and says it is free',
  app.includes('renderCustomizer() +') && app.includes('<strong>Always free.</strong>') &&
  app.indexOf('renderCustomizer() +') > app.indexOf('function renderProfile'));
check('shop points at the free profile controls instead of selling traits',
  app.includes('Customize your character') && app.includes('not in the shop'));
const ui = app.slice(app.indexOf('/* ================= browser UI'));
check('every figure the UI draws passes the saved character',
  [...ui.matchAll(/characterSVG\(([^)]*)\)/g)].every(m => /save\.character|, c\)$/.test(m[1] + ')')),
  [...ui.matchAll(/characterSVG\(([^)]*)\)/g)].length + ' call sites');
check('trait clicks persist and restore focus',
  app.includes("action === 'character'") && app.includes('persist(); render();') &&
  app.includes('preventScroll'));
check('save key and question data version untouched',
  app.includes("var SAVE_KEY = 'dmq-save-v1';") && app.includes('var QUESTION_DATA_VERSION = 2;'));
check('service worker cache bumped to dmq-v11', sw.includes("'dmq-v11'") && !sw.includes('dmq-v10'));

/* ---- the real UI, run against a small DOM stub ----
   Home, profile, a trait tap, the shop and a reload, so the controls
   are exercised rather than only read. */
(function () {
  const vm = require('vm');
  const store = {};
  function boot() {
    const els = {}, handlers = {};
    const el = () => ({ innerHTML: '', textContent: '', hidden: true, style: {}, value: '',
      setAttribute() {}, removeAttribute() {}, addEventListener() {}, focus() {},
      querySelector: () => null, select() {}, setSelectionRange() {} });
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
    return { els, tap };
  }
  let ui = boot();
  check('UI: home draws the character and no customizer',
    ui.els.app.innerHTML.includes('hero-character') && !ui.els.app.innerHTML.includes('customizer'));
  ui.tap({ 'data-action': 'nav', 'data-screen': 'profile' });
  let html = ui.els.app.innerHTML;
  check('UI: profile shows every trait group, free',
    ['Your character', 'Always free', 'Skin tone', 'Hair', 'Hair colour', 'Body', 'Build',
     'Height', 'Facial hair', 'Back to the original character'].every(t => html.includes(t)) &&
    (html.match(/data-action="character"/g) || []).length === 8 + 6 + 9 + 3 + 3 + 3 + 2,
    (html.match(/data-action="character"/g) || []).length + ' trait buttons');
  check('UI: the original traits start pressed',
    html.includes('data-key="skin" data-value="tone-6" aria-pressed="true"') &&
    html.includes('data-key="height" data-value="taller" aria-pressed="true"'));
  ui.tap({ 'data-action': 'character', 'data-key': 'hair', 'data-value': 'hijab' });
  ui.tap({ 'data-action': 'character', 'data-key': 'body', 'data-value': 'feminine' });
  ui.tap({ 'data-action': 'character', 'data-key': 'skin', 'data-value': 'tone-2' });
  html = ui.els.app.innerHTML;
  const saved = JSON.parse(store['dmq-save-v1']);
  check('UI: taps save to the device at once, colour control relabels',
    saved.character.hair === 'hijab' && saved.character.body === 'feminine' &&
    saved.character.skin === 'tone-2' && saved.coins === 0 &&
    html.includes('Hijab colour') && html.includes('Not shown with a hijab'));
  ui.tap({ 'data-action': 'nav', 'data-screen': 'shop' });
  check('UI: shop previews wear the customized figure and sells no traits',
    ui.els.app.innerHTML.includes('Customize your character') &&
    ui.els.app.innerHTML.includes('fill-rule="evenodd"') &&
    !ui.els.app.innerHTML.includes('data-action="character"'));
  ui = boot();   // reload on the same device storage
  ui.tap({ 'data-action': 'nav', 'data-screen': 'profile' });
  check('UI: choices survive a reload',
    ui.els.app.innerHTML.includes('data-key="hair" data-value="hijab" aria-pressed="true"') &&
    ui.els.app.innerHTML.includes('data-key="skin" data-value="tone-2" aria-pressed="true"'));
  ui.tap({ 'data-action': 'character-reset' });
  check('UI: back to the original character in one tap',
    JSON.stringify(JSON.parse(store['dmq-save-v1']).character) === JSON.stringify(D.DEFAULT_CHARACTER));
})();


console.log(failures ? '\n' + failures + ' FAILURES' : '\nAll checks passed.');
process.exit(failures ? 1 : 0);
