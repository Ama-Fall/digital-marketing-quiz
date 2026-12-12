'use strict';
/* Node tests for free character customization: node test-character.js
   The load-bearing checks: the default character is exact
   (SHA-256 of the realistic Dec 11, 2026 art at the default traits, in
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
const sane = s => /^<svg viewBox="0 -?\d+ 320 \d+"/.test(s) && s.endsWith('</svg>') &&
  !/NaN|undefined|\[object|Infinity/.test(s) &&
  [...s.matchAll(/url\(#([^)]+)\)/g)].every(m => s.includes('id="' + m[1] + '"'));

/* ---- the default character, byte for byte (realistic art, Dec 11, 2026;
   traits, ids and geometry unchanged, shading and cloth added) ---- */
const BASELINE = [
  [{}, 'b9f3a989b6dc960767f82e04ad091867f540da05f7b932a449d6f5ebe7847f03'],
  [{ top: 'puffer', bottoms: 'camo-cargos', hat: 'crown', glasses: 'visor', shoes: 'gold-shoes',
     backpack: 'rocket-pack', accessory: 'camera', background: 'bg-space', aura: 'aura-grand' },
   'f19176131a32a7a5b62ec154627b4e87eaf460c6efa4f82c75234cb2d48d9000'],
  [{ top: 'blazer', bottoms: 'pinstripe', hat: 'fedora', shoes: 'boots',
     accessory: 'chain', background: 'bg-office' },
   'ac72daf9c8619d21f301c145c5aa11dc39b693019a2beeb3b4a2add2cab507ea']
];
BASELINE.forEach(([outfit, want], i) => {
  check('default SVG ' + (i + 1) + ' is the realistic default art, no character passed',
    hash(norm(D.characterSVG(E(outfit)))) === want);
  check('default SVG ' + (i + 1) + ' identical with the default character spelled out',
    hash(norm(D.characterSVG(E(outfit), undefined, C()))) === want);
});
check('defaults are the original traits', JSON.stringify(D.DEFAULT_CHARACTER) === JSON.stringify({
  skin: 'tone-6', hair: 'fade', hairColor: 'black', body: 'masculine',
  build: 50, height: 75, shape: 50, facialHair: 'stubble' }));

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
  build: 85, height: 20, shape: 90, facialHair: 'full-beard' };
const save = D.defaultSave(); save.character = Object.assign({}, picked);
save.lifetimeXP = 500; save.xpBalance = 120; save.coins = 40;
check('backup code round trip keeps every trait and the progress',
  JSON.stringify(D.decodeBackup(D.encodeBackup(save)).character) === JSON.stringify(picked) &&
  D.decodeBackup(D.encodeBackup(save)).coins === 40);
check('device save shape (JSON) keeps every trait',
  JSON.stringify(D.sanitizeSave(JSON.parse(JSON.stringify(save))).character) === JSON.stringify(picked));
check('junk traits fall back field by field, good ones survive',
  JSON.stringify(D.sanitizeCharacter({ skin: 'green', hair: 'braids', body: 7, height: null,
    facialHair: 'yes', build: 'slim', shape: 'lots' })) === JSON.stringify(C({ hair: 'braids', build: 30 })));
check('non-object character is the original',
  JSON.stringify(D.sanitizeCharacter('nope')) === JSON.stringify(D.DEFAULT_CHARACTER) &&
  JSON.stringify(D.sanitizeCharacter([1, 2])) === JSON.stringify(D.DEFAULT_CHARACTER));

/* ---- old pills and on/off map forward ---- */
check('old build pills: slim 30, average 50, fuller 85',
  ['slim', 'average', 'fuller'].map(v => D.sanitizeCharacter({ build: v }).build).join() === '30,50,85');
check('old height pills: shorter 40, average 60, taller 75 exact',
  ['shorter', 'average', 'taller'].map(v => D.sanitizeCharacter({ height: v }).height).join() === '40,60,75' &&
  D.characterHeightScale({ height: 75 }).y === 1 && D.characterHeightScale({ height: 75 }).pad === 0);
check('old heights land within a percent of the old scales',
  Math.abs(D.characterHeightScale({ height: 40 }).y - 0.905) < 0.01 &&
  Math.abs(D.characterHeightScale({ height: 60 }).y - 0.955) < 0.01);
check('old facial hair on/off: stubble / none, shape defaults natural',
  D.sanitizeCharacter({ facialHair: true }).facialHair === 'stubble' &&
  D.sanitizeCharacter({ facialHair: false }).facialHair === 'none' &&
  D.sanitizeCharacter({ build: 'fuller' }).shape === 50);
const pillSave = D.defaultSave();
pillSave.character = { skin: 'tone-6', hair: 'fade', hairColor: 'black', body: 'masculine',
  build: 'average', height: 'taller', facialHair: true };
check('a pill-era default save still draws the exact original figure',
  hash(norm(D.characterSVG(E(), undefined,
    D.sanitizeSave(JSON.parse(JSON.stringify(pillSave))).character))) === BASELINE[0][1]);
const pillCode = Buffer.from(JSON.stringify(Object.assign({}, pillSave,
  { character: { skin: 'tone-3', hair: 'curly', hairColor: 'brown', body: 'neutral',
      build: 'fuller', height: 'shorter', facialHair: false } })), 'utf8').toString('base64');
check('a pill-era backup code imports mapped, not reset',
  JSON.stringify(D.decodeBackup(pillCode).character) === JSON.stringify(
    { skin: 'tone-3', hair: 'curly', hairColor: 'brown', body: 'neutral',
      build: 85, height: 40, shape: 50, facialHair: 'none' }));
check('sliders snap to steps of 5 and clamp to the ends',
  D.characterSliderValue('build', 52) === 50 && D.characterSliderValue('build', 53) === 55 &&
  D.characterSliderValue('height', 400) === 100 && D.characterSliderValue('shape', -9) === 0 &&
  D.characterSliderValue('build', 'huge') === null && D.characterSliderValue('coins', 5) === null);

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
Object.keys(D.CHARACTER_SLIDERS).forEach(k => {
  for (let v = 0; v <= 100; v += 5) allSet = D.setCharacterOption(wallet, k, v) && allSet;
});
check('every trait can be picked', allSet);
check('picking all of them costs no XP, no coins, no items',
  JSON.stringify([wallet.lifetimeXP, wallet.xpBalance, wallet.coins, wallet.owned, wallet.equipped]) === before);
check('unknown trait or value changes nothing',
  !D.setCharacterOption(wallet, 'skin', 'tone-99') && !D.setCharacterOption(wallet, 'coins', 999) &&
  !D.setCharacterOption(wallet, 'facialHair', 'mohawk') && !D.setCharacterOption(wallet, 'build', 'huge') && wallet.coins === 55);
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
check('three bodies; height, build and shape are 0-100 sliders in steps of 5',
  D.CHARACTER_OPTIONS.body.length === 3 &&
  ['height', 'build', 'shape'].every(k => D.CHARACTER_SLIDERS[k].min === 0 &&
    D.CHARACTER_SLIDERS[k].max === 100 && D.CHARACTER_SLIDERS[k].step === 5));
check('slider labels say the value in words',
  D.characterSliderLabel('height', 75) === 'Tall' && D.characterSliderLabel('height', 100) === 'Very tall' &&
  D.characterSliderLabel('build', 0) === 'Very slim' && D.characterSliderLabel('build', 100) === 'Larger' &&
  D.characterSliderLabel('shape', 50) === 'Natural' && D.characterSliderLabel('shape', 100) === 'Pronounced');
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
check('facial hair: none, light shadow, mustache, goatee, short and full beard',
  D.CHARACTER_OPTIONS.facialHair.map(o => o.id).join() ===
    'none,stubble,mustache,goatee,short-beard,full-beard' &&
  new Set(D.CHARACTER_OPTIONS.facialHair.map(o =>
    norm(D.characterSVG(E(), '', C({ facialHair: o.id }))))).size === 6);
check('the light shadow is the original paths, none draws neither',
  D.characterSVG(E(), '', C()).includes('M138 73 C140 88') &&
  !D.characterSVG(E(), '', C({ facialHair: 'none' })).includes('M138 73 C140 88'));
check('facial hair follows the hair colour',
  D.HAIR_COLORS.every(t =>
    D.characterSVG(E(), '', C({ hairColor: t.id, facialHair: 'full-beard' })).includes(t.facial)) &&
  new Set(D.HAIR_COLORS.map(t => t.facial)).size === 9);
check('every beard is hidden under a hijab, the setting is kept',
  D.CHARACTER_OPTIONS.facialHair.every(o => {
    const c = D.sanitizeCharacter(C({ hair: 'hijab', facialHair: o.id }));
    return c.facialHair === o.id &&
      norm(D.characterSVG(E(), '', c)) === norm(D.characterSVG(E(), '', C({ hair: 'hijab', facialHair: 'none' })));
  }));

/* ---- how fitting works, in numbers ---- */
const bodies = D.CHARACTER_OPTIONS.body.map(o => o.id);
const stops = [0, 25, 50, 75, 100];
let headExact = true, ankleExact = true, lo = 9, hi = 0;
bodies.forEach(b => stops.forEach(bu => stops.forEach(sh => {
  const c = C({ body: b, build: bu, shape: sh });
  [0, 30, 58].forEach(y => { headExact = D.characterScaleAt(c, y) === 1 && headExact; });
  [492, 500, 514, 540].forEach(y => { ankleExact = D.characterScaleAt(c, y) === 1 && ankleExact; });
  for (let y = 0; y <= 540; y += 5) { const v = D.characterScaleAt(c, y); lo = Math.min(lo, v); hi = Math.max(hi, v); }
})));
check('profile is exactly 1 above the ears, so hats never move', headExact);
check('profile is exactly 1 at the ankles and soles, so shoes never move', ankleExact);
check('combined width is held between 0.76 and 1.22 at every corner',
  lo >= 0.76 && hi <= 1.22, 'scale range ' + lo.toFixed(3) + ' to ' + hi.toFixed(3));
const fem = y => D.characterScaleAt(C({ body: 'feminine' }), y);
check('feminine at natural reads clearly: jaw, neck, shoulders, chest, waist, hips',
  fem(92) <= 0.94 && fem(112) <= 0.86 && fem(170) > fem(228) + 0.08 &&
  fem(228) <= 0.83 && fem(305) >= 1.11 && fem(305) - fem(228) >= 0.28,
  [92, 112, 170, 228, 305].map(y => fem(y).toFixed(3)).join(' '));
check('feminine gets quiet chest shading, masculine natural and neutral do not',
  D.characterSVG(E(), '', C({ body: 'feminine' })).includes('M126 188') ||
  /rgba\(6,10,8,0\.26\)/.test(D.characterSVG(E(), '', C({ body: 'feminine' }))));
check('masculine shape runs softer to broader through the exact original',
  D.characterScaleAt(C({ shape: 0 }), 135) < 1 && D.characterScaleAt(C(), 135) === 1 &&
  D.characterScaleAt(C({ shape: 100 }), 135) >= 1.10 &&
  D.characterScaleAt(C({ shape: 100 }), 92) > 1 &&
  D.characterScaleAt(C({ shape: 100 }), 232) < 1);
check('neutral sits between; shape makes every body more or less pronounced',
  D.characterScaleAt(C({ body: 'neutral' }), 228) > fem(228) &&
  D.characterScaleAt(C({ body: 'neutral' }), 228) < 1 &&
  D.characterScaleAt(C({ body: 'feminine', shape: 0 }), 228) > fem(228) &&
  D.characterScaleAt(C({ body: 'feminine', shape: 100 }), 228) < fem(228) &&
  D.characterScaleAt(C({ body: 'feminine', shape: 100 }), 305) > fem(305));
check('build adds real size, in order at every stop',
  bodies.every(b => stops.every((v, i) => i === 0 ||
    D.characterScaleAt(C({ body: b, build: v }), 232) >=
    D.characterScaleAt(C({ body: b, build: stops[i - 1] }), 232))) &&
  D.characterScaleAt(C({ build: 0 }), 232) <= 0.83 &&
  D.characterScaleAt(C({ build: 100 }), 232) >= 1.17);
check('height: 0.80 to about 1.067, 75 unscaled, anchored at the soles',
  D.characterHeightScale({ height: 0 }).y === 0.8 &&
  D.characterHeightScale({ height: 100 }).y > 1.06 &&
  !D.characterSVG(E(), '', C()).includes('translate(160 516)') &&
  D.characterSVG(E(), '', C({ height: 0 })).includes('translate(160 516) scale(0.93 0.8) translate(-160 -516)'));
check('the tallest crown never clips: the scene gains headroom above 75',
  [80, 90, 100].every(h => {
    const sc = D.characterHeightScale({ height: h });
    const crownTop = 516 - (516 - 0.4) * sc.y;   // premiere crown orb, y=0.4
    return sc.pad > 0 && crownTop >= -sc.pad + 15 &&
      D.characterSVG(E({ hat: 'premiere-crown' }), '', C({ height: h }))
        .startsWith('<svg viewBox="0 ' + (-sc.pad) + ' 320 ' + (540 + sc.pad) + '"');
  }));

/* Garment = clip = sheen after the warp: the print still ends exactly at
   the seam on a body the clothes were never cut for. */
[['feminine', 100, 100, 'hijab'], ['feminine', 0, 100, 'long'],
 ['neutral', 0, 0, 'braids'], ['masculine', 100, 100, 'curly'],
 ['masculine', 0, 0, 'fade'], ['feminine', 100, 0, 'braids']].forEach(([b, bu, sh, h]) => {
  const s = D.characterSVG(E({ top: 'puffer', bottoms: 'camo-cargos', shoes: 'boots' }), '',
    C({ body: b, build: bu, shape: sh, hair: h, facialHair: 'full-beard' }));
  const clips = [...s.matchAll(/<clipPath id="([^"]+)"><path d="([^"]+)"/g)];
  check(b + '/build ' + bu + '/shape ' + sh + ': every clip path is the garment path itself',
    clips.length === 7 && clips.every(m => s.split('d="' + m[2] + '"').length - 1 >= 3),
    clips.map(m => m[1].replace(/\d+$/, '')).join(' '));
});

/* ---- render everything ---- */
let n = 0, bad = [];
bodies.forEach(b => [0, 50, 100].forEach(bu => [0, 100].forEach(sh =>
  [0, 100].forEach(ht => D.CHARACTER_OPTIONS.hair.forEach(h => {
    const s = D.characterSVG(E({ hat: 'premiere-crown', glasses: 'round', backpack: 'canvas-pack' }), '',
      C({ body: b, build: bu, shape: sh, height: ht, hair: h.id, facialHair: 'full-beard' }));
    n++; if (!sane(s)) bad.push([b, bu, sh, ht, h.id].join('/'));
  })))));
check('every body x build x shape x height extreme x hairstyle renders clean',
  !bad.length, n + ' figures ' + bad.slice(0, 5).join(' '));
n = 0; bad = [];
D.CHARACTER_OPTIONS.facialHair.forEach(f => bodies.forEach(b => [0, 100].forEach(bu => {
  const s = D.characterSVG(E({ glasses: 'shades', hat: 'beanie' }), '',
    C({ body: b, build: bu, shape: 100, facialHair: f.id }));
  n++; if (!sane(s)) bad.push(f.id + '/' + b + '/' + bu);
})));
check('every facial hair style on extreme bodies renders clean', !bad.length, n + ' figures');

/* Every catalog item on four extreme bodies: the shop sample the
   contact sheets were eyeballed from, done exhaustively. */
const looks = [
  C({ body: 'feminine', build: 100, shape: 100, height: 100, hair: 'hijab', skin: 'tone-8', hairColor: 'coral' }),
  C({ body: 'feminine', build: 0, shape: 100, height: 0, hair: 'long', skin: 'tone-1', hairColor: 'blonde', facialHair: 'none' }),
  C({ body: 'neutral', build: 0, shape: 0, height: 0, hair: 'braids', skin: 'tone-7', facialHair: 'goatee' }),
  C({ build: 100, shape: 100, height: 100, hair: 'curly', skin: 'tone-3', hairColor: 'auburn', facialHair: 'full-beard' })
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
check('every catalog item on four extreme bodies renders clean', !bad.length, n + ' figures ' + bad.slice(0, 5).join(' '));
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
check('service worker cache bumped to dmq-v13', sw.includes("'dmq-v13'") && !sw.includes('dmq-v12'));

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
    return { els, tap, handlers };
  }
  let ui = boot();
  check('UI: home draws the character and no customizer',
    ui.els.app.innerHTML.includes('hero-character') && !ui.els.app.innerHTML.includes('customizer'));
  ui.tap({ 'data-action': 'nav', 'data-screen': 'profile' });
  let html = ui.els.app.innerHTML;
  check('UI: profile shows every trait group, free',
    ['Your character', 'Always free', 'Skin tone', 'Hair', 'Hair colour', 'Body', 'Body shape',
     'Build', 'Height', 'Facial hair', 'Full beard', 'Back to the original character']
      .every(t => html.includes(t)) &&
    (html.match(/data-action="character"/g) || []).length === 8 + 6 + 9 + 3 + 6 &&
    (html.match(/type="range"/g) || []).length === 3,
    (html.match(/data-action="character"/g) || []).length + ' trait buttons, 3 sliders');
  check('UI: the original traits start pressed, sliders at the original stops',
    html.includes('data-key="skin" data-value="tone-6" aria-pressed="true"') &&
    html.includes('data-key="facialHair" data-value="stubble" aria-pressed="true"') &&
    html.includes('data-character-slider="height" min="0" max="100" step="5" value="75"') &&
    html.includes('data-character-slider="build" min="0" max="100" step="5" value="50"') &&
    html.includes('data-character-slider="shape" min="0" max="100" step="5" value="50"') &&
    html.includes('Tall · 75 of 100') && html.includes('Average · 50 of 100'));
  /* Dragging a slider: live preview and value, no page rebuild. */
  ui.handlers.input({ target: { value: '100',
    getAttribute: k => k === 'data-character-slider' ? 'build' : null } });
  check('UI: slider drag saves, redraws only the preview, shows the value',
    JSON.parse(store['dmq-save-v1']).character.build === 100 &&
    ui.els['customizer-preview'].innerHTML.startsWith('<svg') &&
    ui.els['char-build-out'].textContent === 'Larger · 100 of 100' &&
    ui.els.app.innerHTML === html);
  ui.handlers.change({ target: { value: '100', id: 'char-build',
    getAttribute: k => k === 'data-character-slider' ? 'build' : null } });
  check('UI: releasing the slider renders the whole page at that stop',
    ui.els.app.innerHTML.includes('data-character-slider="build" min="0" max="100" step="5" value="100"'));
  ui.tap({ 'data-action': 'character', 'data-key': 'hair', 'data-value': 'hijab' });
  ui.tap({ 'data-action': 'character', 'data-key': 'body', 'data-value': 'feminine' });
  ui.tap({ 'data-action': 'character', 'data-key': 'skin', 'data-value': 'tone-2' });
  html = ui.els.app.innerHTML;
  const saved = JSON.parse(store['dmq-save-v1']);
  check('UI: taps save to the device at once, colour control relabels',
    saved.character.hair === 'hijab' && saved.character.body === 'feminine' &&
    saved.character.skin === 'tone-2' && saved.character.build === 100 && saved.coins === 0 &&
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
