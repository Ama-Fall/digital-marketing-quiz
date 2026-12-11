'use strict';
/* Digital Marketing Quiz — plain JS, no framework.
   Part 1 is pure logic (save shape, XP/coin economy, shop, backup codes,
   term matching) with no DOM access, so it can be unit tested in Node:
     const DMQ = require('./app.js');
   Part 2 is the browser UI and only runs when a document exists.
   Quiz content comes from data.js:
     window.QUIZ_MODULES   [{id, name}]
     window.QUIZ_QUESTIONS [{id, module, adsManager, q, choices[4], answer, why}]
     window.QUIZ_TERMS     {"lowercase term": {title, def, example}} */
(function () {
  var root = typeof window !== 'undefined' ? window : globalThis;

  /* ================= economy constants =================
     Correct +10 XP, wrong +2 XP. Streak bonus on a correct answer:
     3+ in a row +3, 5+ in a row +5, 10+ in a row +10.
     So a perfect Quick 10 earns 141 XP and a solid 8/10 about 95-115 XP.
     Exchange is 10 XP = 5 coins, so one good Quick 10 is roughly 50-70
     coins: enough for a 40-60 coin starter item. Top items cost 340-420
     coins, which is several sessions of play. Coins only ever come from
     XP you earned. No real money, no random boxes. */
  var XP_CORRECT = 10;
  var XP_WRONG = 2;
  var EXCHANGE_XP = 10;    // 10 spendable XP ...
  var EXCHANGE_COINS = 5;  // ... buys 5 coins
  var SAVE_KEY = 'dmq-save-v1';

  function streakBonus(streak) {
    if (streak >= 10) return 10;
    if (streak >= 5) return 5;
    if (streak >= 3) return 3;
    return 0;
  }

  /* Level curve: going from level n to n+1 takes 100 + (n-1)*50 lifetime XP.
     Level 2 at 100, 3 at 250, 4 at 450, 5 at 700, 6 at 1000, and so on.
     Lifetime XP never decreases, so your level never drops when you spend. */
  function xpForNextLevel(level) { return 100 + (level - 1) * 50; }
  function levelInfo(lifetimeXP) {
    var xp = Math.max(0, Math.floor(lifetimeXP) || 0);
    var level = 1, floor = 0;
    while (xp >= floor + xpForNextLevel(level)) { floor += xpForNextLevel(level); level++; }
    var need = xpForNextLevel(level);
    return {
      level: level, intoLevel: xp - floor, needForNext: need,
      remaining: floor + need - xp, fraction: need ? (xp - floor) / need : 0
    };
  }

  /* ================= shop catalog ================= */
  var SLOTS = [
    { id: 'theme', label: 'Themes' },
    { id: 'effect', label: 'Effects' },
    { id: 'flame', label: 'Streak flame' },
    { id: 'top', label: 'Tops' },
    { id: 'hat', label: 'Hats' },
    { id: 'glasses', label: 'Glasses' },
    { id: 'shoes', label: 'Shoes' },
    { id: 'backpack', label: 'Backpacks' },
    { id: 'background', label: 'Backgrounds' }
  ];

  /* swatches: theme preview colours. flame: [outer, inner]. */
  var CATALOG = [
    // themes (recolour the whole site)
    { id: 'studio', slot: 'theme', name: 'Studio', price: 0, desc: 'Warm paper, ink navy and teal. The original look.', swatches: ['#182230', '#f6f1e7', '#0c6b5f', '#e9b44c'] },
    { id: 'mint', slot: 'theme', name: 'Mint Desk', price: 60, desc: 'A fresh green desk setup.', swatches: ['#0f3d33', '#e6f2ea', '#0a6650', '#f0c35c'] },
    { id: 'night', slot: 'theme', name: 'Night Shift', price: 90, desc: 'Dark navy with teal and amber, easy on the eyes.', swatches: ['#0a101c', '#182335', '#2dd4bf', '#ffb86b'] },
    { id: 'desert', slot: 'theme', name: 'Desert Dusk', price: 130, desc: 'Sand, clay and deep teal.', swatches: ['#4a2a18', '#f3e3cf', '#96400f', '#14635a'] },
    { id: 'forest', slot: 'theme', name: 'Forest', price: 190, desc: 'Deep green with soft gold light.', swatches: ['#0b1711', '#1a2c22', '#7fd08c', '#f2c078'] },
    { id: 'blueprint', slot: 'theme', name: 'Blueprint', price: 270, desc: 'Campaign planning on blueprint blue.', swatches: ['#0c2442', '#1a4472', '#ffd166', '#8fd8ff'] },
    { id: 'champion', slot: 'theme', name: 'Champion', price: 420, desc: 'Charcoal and gold for a finished course.', swatches: ['#100e09', '#24211a', '#e9b44c', '#7fd0c0'] },
    // confetti / victory effects
    { id: 'classic', slot: 'effect', name: 'Classic Confetti', price: 0, desc: 'Paper confetti on every correct answer.' },
    { id: 'stars', slot: 'effect', name: 'Star Burst', price: 70, desc: 'Gold and teal stars instead of paper.' },
    { id: 'coins', slot: 'effect', name: 'Coin Shower', price: 130, desc: 'A shower of spinning coins. Decorative only.', },
    { id: 'ribbons', slot: 'effect', name: 'Ribbons', price: 190, desc: 'Long curling streamers.' },
    { id: 'fireworks', slot: 'effect', name: 'Fireworks', price: 320, desc: 'Proper bursts when you get it right.' },
    // streak flame styles (header + quiz)
    { id: 'flame-classic', slot: 'flame', name: 'Classic Flame', price: 0, desc: 'The everyday orange streak flame.', flame: ['#e4572e', '#f6b73c'] },
    { id: 'flame-blue', slot: 'flame', name: 'Blue Flame', price: 90, desc: 'A hotter blue streak.', flame: ['#2470c8', '#7fd0ff'] },
    { id: 'flame-emerald', slot: 'flame', name: 'Emerald Flame', price: 160, desc: 'Green fire for a long run.', flame: ['#0e7a52', '#6fe3ae'] },
    { id: 'flame-golden', slot: 'flame', name: 'Golden Flame', price: 300, desc: 'A gold flame for serious streaks.', flame: ['#c98a12', '#ffe08a'] },
    // tops
    { id: 'tee', slot: 'top', name: 'Teal Tee', price: 0, desc: 'A plain tee with a cursor logo.' },
    { id: 'hoodie', slot: 'top', name: 'Coral Hoodie', price: 50, desc: 'Hood, drawstrings and a kangaroo pocket.' },
    { id: 'sweater', slot: 'top', name: 'Striped Sweater', price: 90, desc: 'Cream knit with teal and clay stripes.' },
    { id: 'denim', slot: 'top', name: 'Denim Jacket', price: 120, desc: 'Denim over a white tee.' },
    { id: 'varsity', slot: 'top', name: 'Varsity Jacket', price: 180, desc: 'Navy body, cream sleeves, big D.' },
    { id: 'jersey', slot: 'top', name: 'Champion Jersey', price: 260, desc: 'Dark jersey with gold trim, number 10.' },
    { id: 'blazer', slot: 'top', name: 'Client Meeting Blazer', price: 340, desc: 'Charcoal blazer, shirt and teal tie.' },
    // hats
    { id: 'hat-none', slot: 'hat', name: 'No Hat', price: 0, desc: 'Just hair.' },
    { id: 'cap', slot: 'hat', name: 'Cap', price: 40, desc: 'A navy cap with a coral brim.' },
    { id: 'beanie', slot: 'hat', name: 'Beanie', price: 70, desc: 'Ribbed teal beanie with a pom.' },
    { id: 'bucket', slot: 'hat', name: 'Bucket Hat', price: 110, desc: 'Sand bucket hat for shoot days.' },
    { id: 'grad', slot: 'hat', name: 'Graduation Cap', price: 200, desc: 'Board and tassel. Course finished energy.' },
    { id: 'crown', slot: 'hat', name: 'Gold Crown', price: 400, desc: 'For the top of the leaderboard of one.' },
    // glasses
    { id: 'glasses-none', slot: 'glasses', name: 'No Glasses', price: 0, desc: 'Clear eyes.' },
    { id: 'round', slot: 'glasses', name: 'Round Glasses', price: 45, desc: 'Thin round frames.' },
    { id: 'shades', slot: 'glasses', name: 'Sunglasses', price: 90, desc: 'Dark shades.' },
    { id: 'star-shades', slot: 'glasses', name: 'Star Shades', price: 170, desc: 'Gold star frames.' },
    { id: 'visor', slot: 'glasses', name: 'Data Visor', price: 280, desc: 'A glowing analytics visor.' },
    // shoes
    { id: 'sneakers', slot: 'shoes', name: 'White Sneakers', price: 0, desc: 'Clean everyday sneakers.' },
    { id: 'runners', slot: 'shoes', name: 'Red Runners', price: 50, desc: 'Built for long streaks.' },
    { id: 'boots', slot: 'shoes', name: 'Work Boots', price: 100, desc: 'Tan boots with laces.' },
    { id: 'hightops', slot: 'shoes', name: 'High Tops', price: 140, desc: 'Navy high tops with cream collars.' },
    { id: 'gold-shoes', slot: 'shoes', name: 'Gold Sneakers', price: 300, desc: 'They shine because you earned them.' },
    // backpacks
    { id: 'backpack-none', slot: 'backpack', name: 'No Backpack', price: 0, desc: 'Travel light.' },
    { id: 'canvas-pack', slot: 'backpack', name: 'Canvas Backpack', price: 60, desc: 'Mustard canvas with brown straps.' },
    { id: 'tech-pack', slot: 'backpack', name: 'Tech Backpack', price: 140, desc: 'Dark pack with glowing seams.' },
    { id: 'explorer-pack', slot: 'backpack', name: 'Explorer Pack', price: 200, desc: 'Green pack with a rolled mat on top.' },
    { id: 'rocket-pack', slot: 'backpack', name: 'Rocket Pack', price: 360, desc: 'Twin tanks. Campaigns take off.' },
    // character backgrounds
    { id: 'bg-studio', slot: 'background', name: 'Studio Wall', price: 0, desc: 'Arch, chart poster and a plant.' },
    { id: 'bg-city', slot: 'background', name: 'City Skyline', price: 80, desc: 'Downtown at golden hour.' },
    { id: 'bg-park', slot: 'background', name: 'Park', price: 110, desc: 'Trees, grass and a path.' },
    { id: 'bg-office', slot: 'background', name: 'Office', price: 160, desc: 'Whiteboard funnel and a big window.' },
    { id: 'bg-mountains', slot: 'background', name: 'Mountains', price: 220, desc: 'Snow peaks over a lake.' },
    { id: 'bg-space', slot: 'background', name: 'Space', price: 380, desc: 'Stars, a planet and moon ground.' }
  ];
  var ITEMS = {};
  CATALOG.forEach(function (it) { ITEMS[it.id] = it; });

  var DEFAULT_EQUIPPED = {
    theme: 'studio', effect: 'classic', flame: 'flame-classic', top: 'tee',
    hat: 'hat-none', glasses: 'glasses-none', shoes: 'sneakers',
    backpack: 'backpack-none', background: 'bg-studio'
  };

  /* ================= save shape ================= */
  function defaultSave() {
    return {
      version: 1,
      lifetimeXP: 0,      // controls level, never decreases
      xpBalance: 0,       // spendable XP, exchanged for coins
      coins: 0,
      currentStreak: 0, bestStreak: 0,
      dailyStreak: 0, lastPlayDate: null,   // local YYYY-MM-DD
      history: [],        // {date, mode, score, total}, newest first
      missedIds: [],
      owned: Object.keys(DEFAULT_EQUIPPED).map(function (s) { return DEFAULT_EQUIPPED[s]; }),
      equipped: Object.assign({}, DEFAULT_EQUIPPED),
      totalAnswered: 0, totalCorrect: 0
    };
  }

  function int(v, fallback) {
    var n = Math.floor(Number(v));
    return isFinite(n) && n >= 0 ? n : (fallback || 0);
  }

  /* Coerce anything (old save, imported code, hand edited JSON) into a
     valid save. Unknown item ids are dropped, numbers are clamped. */
  function sanitizeSave(raw) {
    var s = defaultSave();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return s;
    ['lifetimeXP', 'xpBalance', 'coins', 'currentStreak', 'bestStreak',
     'dailyStreak', 'totalAnswered', 'totalCorrect'].forEach(function (k) { s[k] = int(raw[k]); });
    if (s.xpBalance > s.lifetimeXP) s.xpBalance = s.lifetimeXP;
    if (s.totalCorrect > s.totalAnswered) s.totalCorrect = s.totalAnswered;
    if (s.bestStreak < s.currentStreak) s.bestStreak = s.currentStreak;
    s.lastPlayDate = /^\d{4}-\d{2}-\d{2}$/.test(raw.lastPlayDate || '') ? raw.lastPlayDate : null;
    if (!s.lastPlayDate) s.dailyStreak = 0;
    if (Array.isArray(raw.history)) {
      s.history = raw.history.filter(function (h) { return h && typeof h === 'object'; })
        .slice(0, 60).map(function (h) {
          return {
            date: /^\d{4}-\d{2}-\d{2}$/.test(h.date || '') ? h.date : '',
            mode: String(h.mode || 'Quiz').slice(0, 40),
            score: int(h.score), total: int(h.total)
          };
        }).filter(function (h) { return h.total > 0; });
    }
    if (Array.isArray(raw.missedIds)) {
      s.missedIds = Array.from(new Set(raw.missedIds.filter(function (x) {
        return typeof x === 'string' || typeof x === 'number';
      })));
    }
    if (Array.isArray(raw.owned)) {
      raw.owned.forEach(function (id) { if (ITEMS[id] && s.owned.indexOf(id) < 0) s.owned.push(id); });
    }
    if (raw.equipped && typeof raw.equipped === 'object') {
      Object.keys(DEFAULT_EQUIPPED).forEach(function (slot) {
        var id = raw.equipped[slot];
        if (ITEMS[id] && ITEMS[id].slot === slot && s.owned.indexOf(id) >= 0) s.equipped[slot] = id;
      });
    }
    return s;
  }

  /* ================= dates ================= */
  function localDateStr(d) {
    d = d || new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }
  function previousDateStr(dateStr) {
    var p = dateStr.split('-').map(Number);
    return localDateStr(new Date(p[0], p[1] - 1, p[2] - 1));
  }
  function updateDailyStreak(save, today) {
    today = today || localDateStr();
    if (save.lastPlayDate === today) return save;
    save.dailyStreak = save.lastPlayDate === previousDateStr(today) ? save.dailyStreak + 1 : 1;
    save.lastPlayDate = today;
    return save;
  }

  /* ================= earning and spending ================= */
  function applyAnswer(save, correct, questionId, today) {
    updateDailyStreak(save, today);
    var bonus = 0, xp;
    if (correct) {
      save.currentStreak += 1;
      save.bestStreak = Math.max(save.bestStreak, save.currentStreak);
      bonus = streakBonus(save.currentStreak);
      xp = XP_CORRECT + bonus;
      save.totalCorrect += 1;
      save.missedIds = save.missedIds.filter(function (id) { return id !== questionId; });
    } else {
      save.currentStreak = 0;
      xp = XP_WRONG;
      if (questionId != null && save.missedIds.indexOf(questionId) < 0) save.missedIds.push(questionId);
    }
    save.totalAnswered += 1;
    save.lifetimeXP += xp;
    save.xpBalance += xp;
    return { xp: xp, bonus: bonus, streak: save.currentStreak };
  }

  function recordHistory(save, mode, score, total, today) {
    save.history.unshift({ date: today || localDateStr(), mode: mode, score: score, total: total });
    save.history = save.history.slice(0, 60);
    return save;
  }

  /* amount is XP to exchange, or 'all'. Only whole 10 XP blocks move,
     so coins stay integers and leftover XP stays in the balance. */
  function exchangeXP(save, amount) {
    var want = amount === 'all' ? save.xpBalance : int(amount);
    var blocks = Math.floor(Math.min(want, save.xpBalance) / EXCHANGE_XP);
    if (blocks <= 0) return { ok: false, xp: 0, coins: 0 };
    save.xpBalance -= blocks * EXCHANGE_XP;
    save.coins += blocks * EXCHANGE_COINS;
    return { ok: true, xp: blocks * EXCHANGE_XP, coins: blocks * EXCHANGE_COINS };
  }

  function buyItem(save, id) {
    var item = ITEMS[id];
    if (!item) return { ok: false, reason: 'unknown' };
    if (save.owned.indexOf(id) >= 0) return { ok: false, reason: 'owned' };
    if (save.coins < item.price) return { ok: false, reason: 'coins', need: item.price - save.coins };
    save.coins -= item.price;
    save.owned.push(id);
    save.equipped[item.slot] = id;   // wear it straight away
    return { ok: true, item: item };
  }

  /* Equip an owned item, or unequip back to that slot's default. */
  function equipItem(save, id) {
    var item = ITEMS[id];
    if (!item || save.owned.indexOf(id) < 0) return { ok: false };
    if (save.equipped[item.slot] === id && DEFAULT_EQUIPPED[item.slot] !== id) {
      save.equipped[item.slot] = DEFAULT_EQUIPPED[item.slot];
      return { ok: true, equipped: false };
    }
    save.equipped[item.slot] = id;
    return { ok: true, equipped: true };
  }

  /* ================= backup codes ================= */
  function encodeBackup(save) {
    var bytes = new TextEncoder().encode(JSON.stringify(save));
    var bin = '';
    bytes.forEach(function (b) { bin += String.fromCharCode(b); });
    return btoa(bin);
  }
  function decodeBackup(code) {
    if (typeof code !== 'string') throw new Error('That backup code is empty.');
    var clean = code.replace(/\s+/g, '');
    if (!clean || !/^[A-Za-z0-9+/=_-]+$/.test(clean)) throw new Error('That does not look like a backup code.');
    var bin;
    try { bin = atob(clean.replace(/-/g, '+').replace(/_/g, '/')); }
    catch (e) { throw new Error('That backup code could not be read. Check you copied all of it.'); }
    var bytes = Uint8Array.from(bin, function (c) { return c.charCodeAt(0); });
    var raw;
    try { raw = JSON.parse(new TextDecoder().decode(bytes)); }
    catch (e) { throw new Error('That backup code is damaged. Check you copied all of it.'); }
    if (!raw || typeof raw !== 'object' || typeof raw.lifetimeXP !== 'number' || !Array.isArray(raw.owned)) {
      throw new Error('That code is not a Digital Marketing Quiz backup.');
    }
    return sanitizeSave(raw);
  }

  /* ================= text and terminology ================= */
  function escapeHtml(text) {
    return String(text == null ? '' : text)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function escapeRegExp(text) { return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  /* One regex for every term, longest first so "cost per click" wins over
     "cost". Boundaries are "not a letter or digit" on both sides, checked
     with a captured prefix instead of lookbehind for older Safari. */
  function termMatcher(terms) {
    var keys = Object.keys(terms || {}).filter(Boolean)
      .sort(function (a, b) { return b.length - a.length; });
    if (!keys.length) return null;
    var pattern = keys.map(function (k) {
      return escapeRegExp(k).replace(/\s+/g, '\\s+');
    }).join('|');
    return new RegExp('(^|[^A-Za-z0-9])(' + pattern + ')(?![A-Za-z0-9])', 'gi');
  }

  /* Escape the text, then wrap known terms in real buttons. The match runs
     on the plain text and each piece is escaped on the way out, so question
     text can never inject markup and terms containing & still match. */
  function linkTerms(text, terms, matcher) {
    var plain = String(text == null ? '' : text);
    var re = matcher || termMatcher(terms);
    if (!re) return escapeHtml(plain);
    re.lastIndex = 0;
    var out = '', last = 0, m;
    while ((m = re.exec(plain)) !== null) {
      var prefix = m[1] || '', hit = m[2];
      var start = m.index + prefix.length;
      var key = hit.toLowerCase().replace(/\s+/g, ' ');
      out += escapeHtml(plain.slice(last, start));
      if (terms[key]) {
        out += '<button type="button" class="term" data-action="term" data-term="' +
          escapeHtml(key) + '" aria-label="What does ' + escapeHtml(terms[key].title || key) +
          ' mean?">' + escapeHtml(hit) + '</button>';
      } else {
        out += escapeHtml(hit);
      }
      last = start + hit.length;
      re.lastIndex = last;   // the boundary char after a hit can start the next one
      if (hit.length === 0) re.lastIndex++;
    }
    return out + escapeHtml(plain.slice(last));
  }

  function shuffle(list, rng) {
    var a = list.slice(), r = rng || Math.random;
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  var DMQ = {
    SAVE_KEY: SAVE_KEY, XP_CORRECT: XP_CORRECT, XP_WRONG: XP_WRONG,
    EXCHANGE_XP: EXCHANGE_XP, EXCHANGE_COINS: EXCHANGE_COINS,
    CATALOG: CATALOG, ITEMS: ITEMS, SLOTS: SLOTS, DEFAULT_EQUIPPED: DEFAULT_EQUIPPED,
    streakBonus: streakBonus, levelInfo: levelInfo, xpForNextLevel: xpForNextLevel,
    defaultSave: defaultSave, sanitizeSave: sanitizeSave,
    localDateStr: localDateStr, previousDateStr: previousDateStr,
    updateDailyStreak: updateDailyStreak, applyAnswer: applyAnswer,
    recordHistory: recordHistory, exchangeXP: exchangeXP,
    buyItem: buyItem, equipItem: equipItem,
    encodeBackup: encodeBackup, decodeBackup: decodeBackup,
    escapeHtml: escapeHtml, termMatcher: termMatcher, linkTerms: linkTerms,
    shuffle: shuffle
  };
  root.DMQ = DMQ;
  if (typeof module !== 'undefined' && module.exports) module.exports = DMQ;
  if (typeof document === 'undefined') return;   // Node tests stop here

  /* ================= icons and character art ================= */
  function coinIcon() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#e9b44c" stroke="#b9821a" stroke-width="2"/>' +
      '<circle cx="12" cy="12" r="5.2" fill="none" stroke="#b9821a" stroke-width="1.8"/></svg>';
  }
  function xpIcon() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4.5 13.5H11L9.5 22 19 9.5h-6.5z" fill="#2dd4bf"/></svg>';
  }
  function levelIcon() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 20 7v6c0 4.6-3.3 7.4-8 8.5C7.3 20.4 4 17.6 4 13V7z" fill="#7fd0c0"/><path d="M12 6.2 14 10l4.2.5-3 3 .8 4.2-4-2-4 2 .8-4.2-3-3L10 10z" fill="#182230"/></svg>';
  }
  function flameIcon(flameId) {
    var c = (ITEMS[flameId] && ITEMS[flameId].flame) || ['#e4572e', '#f6b73c'];
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M12 2c1 4-1 6-3 8.2C7.2 12.2 6 13.8 6 16a6 6 0 0 0 12 0c0-2.4-1.2-4-2.4-5.8-.4 1.2-1.1 2-2.1 2.6C14 9 13.6 5 12 2z" fill="' + c[0] + '"/>' +
      '<path d="M12 21.5a3.4 3.4 0 0 1-3.4-3.4c0-1.5.8-2.5 1.7-3.6.7-.9 1.4-1.8 1.7-3.2 1.6 1.4 3.4 3.7 3.4 6.8A3.4 3.4 0 0 1 12 21.5z" fill="' + c[1] + '"/></svg>';
  }
  var CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12.5 9.5 17.5 19.5 6.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';

  function starPoints(cx, cy, r, inner) {
    var pts = [];
    for (var i = 0; i < 10; i++) {
      var rad = i % 2 ? inner : r;
      var a = -Math.PI / 2 + i * Math.PI / 5;
      pts.push((cx + rad * Math.cos(a)).toFixed(1) + ',' + (cy + rad * Math.sin(a)).toFixed(1));
    }
    return pts.join(' ');
  }

  function backgroundArt(id) {
    switch (id) {
      case 'bg-city': return '' +
        '<rect width="320" height="360" fill="#f2c48d"/><circle cx="258" cy="70" r="30" fill="#f6e0ae"/>' +
        '<rect y="292" width="320" height="68" fill="#5b4a52"/>' +
        '<g fill="#3c3a55"><rect x="6" y="120" width="52" height="180"/><rect x="66" y="82" width="44" height="218"/>' +
        '<rect x="216" y="104" width="48" height="196"/><rect x="272" y="140" width="46" height="160"/></g>' +
        '<g fill="#f6d488">' +
        [18, 38, 78, 94, 228, 246, 284, 300].map(function (x, i) {
          return [140, 176, 212, 248].map(function (y, j) {
            return (i + j) % 3 ? '<rect x="' + x + '" y="' + (y + (i % 2) * 12) + '" width="8" height="11"/>' : '';
          }).join('');
        }).join('') + '</g>' +
        '<rect y="292" width="320" height="7" fill="#77626b"/>';
      case 'bg-park': return '' +
        '<rect width="320" height="360" fill="#bfe0ea"/><circle cx="52" cy="54" r="24" fill="#f7e3a1"/>' +
        '<g fill="#eef7f9"><ellipse cx="238" cy="56" rx="42" ry="15"/><ellipse cx="120" cy="38" rx="30" ry="11"/></g>' +
        '<rect y="256" width="320" height="104" fill="#5f9a63"/>' +
        '<path d="M132 360 152 262h20l22 98z" fill="#d9c39a"/>' +
        '<g><rect x="38" y="196" width="11" height="70" fill="#6d4c33"/><circle cx="44" cy="168" r="46" fill="#3f7d4e"/><circle cx="14" cy="196" r="28" fill="#4c8d5a"/><circle cx="76" cy="196" r="27" fill="#4c8d5a"/>' +
        '<rect x="272" y="206" width="10" height="60" fill="#6d4c33"/><circle cx="277" cy="182" r="38" fill="#3f7d4e"/><circle cx="306" cy="206" r="23" fill="#4c8d5a"/></g>' +
        '<g fill="#487f50"><ellipse cx="70" cy="286" rx="34" ry="12"/><ellipse cx="262" cy="296" rx="38" ry="12"/></g>';
      case 'bg-office': return '' +
        '<rect width="320" height="360" fill="#dfe6ea"/><rect y="298" width="320" height="62" fill="#b9a58c"/>' +
        '<g><rect x="196" y="34" width="104" height="150" rx="6" fill="#a9cddd" stroke="#7d8b96" stroke-width="6"/>' +
        '<path d="M248 34v150M196 109h104" stroke="#7d8b96" stroke-width="6"/>' +
        '<circle cx="276" cy="66" r="15" fill="#f7e3a1"/><g fill="#6d8296"><rect x="204" y="132" width="24" height="52"/><rect x="256" y="118" width="20" height="66"/></g></g>' +
        '<g><rect x="18" y="46" width="112" height="92" rx="6" fill="#ffffff" stroke="#7d8b96" stroke-width="5"/>' +
        '<path d="M34 62h80l-14 20H48z" fill="#2a9d8f"/><path d="M52 88h44l-10 17H62z" fill="#e9b44c"/><path d="M66 111h16l-4 14h-8z" fill="#d9481f"/></g>' +
        '<g><rect x="16" y="262" width="86" height="9" rx="4" fill="#6d4c33"/><rect x="24" y="271" width="8" height="34" fill="#54391f"/><rect x="86" y="271" width="8" height="34" fill="#54391f"/>' +
        '<rect x="38" y="226" width="44" height="30" rx="3" fill="#22303f"/><rect x="42" y="230" width="36" height="22" fill="#7fd0c0"/><path d="M46 248l9-7 7 4 11-10" fill="none" stroke="#182230" stroke-width="3" stroke-linecap="round"/></g>';
      case 'bg-mountains': return '' +
        '<rect width="320" height="360" fill="#c3dcee"/><circle cx="266" cy="52" r="22" fill="#f7e3a1"/>' +
        '<path d="M-10 262 78 96l52 74 40-58 74 96 30-40 58 94z" fill="#5b7186"/>' +
        '<path d="M78 96l24 34-14 8-12-10-11 9-12-7z" fill="#f2f7fa"/><path d="M170 112l20 26-12 7-10-8-9 8-10-6z" fill="#f2f7fa"/>' +
        '<rect y="262" width="320" height="98" fill="#7fb2c9"/>' +
        '<g stroke="#cfe7f2" stroke-width="4" stroke-linecap="round"><path d="M26 292h44M238 306h56M44 326h30M252 336h36"/></g>' +
        '<g fill="#2f5b45"><path d="M18 276l14-40 14 40z"/><path d="M284 280l13-36 13 36z"/></g>';
      case 'bg-space': return '' +
        '<rect width="320" height="360" fill="#141a2e"/>' +
        '<g fill="#eef2f7">' +
        [[24, 40], [70, 22], [118, 52], [196, 28], [300, 130], [36, 130], [286, 44], [16, 210], [306, 216], [150, 18], [240, 170], [58, 86]]
          .map(function (p, i) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (i % 3 + 1.4) + '"/>'; }).join('') + '</g>' +
        '<circle cx="262" cy="84" r="34" fill="#2a9d8f"/><path d="M232 68a34 34 0 0 1 52-8 40 14 0 0 1-52 8z" fill="#57c2b2"/>' +
        '<ellipse cx="262" cy="92" rx="58" ry="12" fill="none" stroke="#e9b44c" stroke-width="6" transform="rotate(-14 262 92)"/>' +
        '<circle cx="52" cy="176" r="17" fill="#c9ced9"/><circle cx="46" cy="170" r="5" fill="#a8afbd"/><circle cx="60" cy="184" r="4" fill="#a8afbd"/>' +
        '<path d="M0 306q80-24 160-8t160 4v58H0z" fill="#8d94a6"/>' +
        '<g fill="#767e92"><ellipse cx="58" cy="332" rx="26" ry="7"/><ellipse cx="268" cy="322" rx="20" ry="6"/></g>';
      default: return '' +  // studio wall
        '<rect width="320" height="360" fill="#efe3cd"/><rect y="300" width="320" height="60" fill="#d8c3a0"/>' +
        '<path d="M92 300V130a68 68 0 0 1 136 0v170z" fill="#e2cdaa"/>' +
        '<g><rect x="22" y="58" width="66" height="86" rx="5" fill="#182230"/>' +
        '<rect x="33" y="108" width="11" height="24" fill="#f6f1e7"/><rect x="50" y="96" width="11" height="36" fill="#2a9d8f"/><rect x="67" y="80" width="11" height="52" fill="#e9b44c"/>' +
        '<path d="M32 100l20-12 18 5 10-14" fill="none" stroke="#f6f1e7" stroke-width="4" stroke-linecap="round"/></g>' +
        '<g><path d="M272 300l6-42h34l6 42z" fill="#bc5a35"/>' +
        '<g stroke="#2f6b4f" stroke-width="6" stroke-linecap="round" fill="none"><path d="M295 258q-4-40-26-58"/><path d="M295 258q2-46 6-72"/><path d="M295 258q12-36 28-50"/></g>' +
        '<g fill="#3c8461"><ellipse cx="264" cy="196" rx="17" ry="9" transform="rotate(-38 264 196)"/><ellipse cx="302" cy="180" rx="18" ry="9" transform="rotate(-78 302 180)"/><ellipse cx="326" cy="204" rx="16" ry="9" transform="rotate(-30 326 204)"/></g></g>';
    }
  }

  var TOP_STYLE = {
    'tee':     { body: '#0f766e', sleeve: '#0f766e', short: true },
    'hoodie':  { body: '#d95d39', sleeve: '#d95d39' },
    'sweater': { body: '#f0e2c8', sleeve: '#f0e2c8' },
    'denim':   { body: '#3d6390', sleeve: '#3d6390' },
    'varsity': { body: '#22365c', sleeve: '#efe3cd' },
    'jersey':  { body: '#1c2431', sleeve: '#1c2431', short: true },
    'blazer':  { body: '#33373f', sleeve: '#33373f' }
  };
  var TORSO = 'M119 151q41-13 82 0l8 94q-49 12-98 0z';

  function topDetails(id, clip) {
    switch (id) {
      case 'hoodie': return '<g clip-path="url(#' + clip + ')">' +
        '<path d="M132 226l10-26h36l10 26z" fill="#c44e2e"/>' +
        '<rect x="108" y="238" width="104" height="12" fill="#c44e2e"/></g>' +
        '<path d="M150 156v22M170 156v22" stroke="#f6e3d3" stroke-width="4.5" stroke-linecap="round"/>' +
        '<circle cx="150" cy="181" r="3.6" fill="#f6e3d3"/><circle cx="170" cy="181" r="3.6" fill="#f6e3d3"/>' +
        '<path d="M138 146q22 14 44 0l-6 14q-16 9-32 0z" fill="#c44e2e"/>';
      case 'sweater': return '<g clip-path="url(#' + clip + ')">' +
        '<rect x="104" y="176" width="112" height="13" fill="#0f766e"/>' +
        '<rect x="104" y="196" width="112" height="7" fill="#c4552e"/>' +
        '<rect x="104" y="210" width="112" height="13" fill="#0f766e"/>' +
        '<rect x="104" y="238" width="112" height="12" fill="#dcc7a2"/></g>' +
        '<path d="M140 144q20 10 40 0l-3 10q-17 8-34 0z" fill="#dcc7a2"/>';
      case 'denim': return '<g clip-path="url(#' + clip + ')">' +
        '<path d="M141 142h38l6 112h-50z" fill="#f7f3ea"/>' +
        '<path d="M141 142l-4 112h-30V142zM179 142l6 112h28V142z" fill="#3d6390"/>' +
        '<g fill="#d9b96a"><circle cx="134" cy="186" r="3.4"/><circle cx="133" cy="212" r="3.4"/><circle cx="132" cy="238" r="3.4"/></g>' +
        '<rect x="186" y="182" width="18" height="16" rx="2" fill="#35587f"/></g>' +
        '<path d="M141 142l19 16-16 10-12-18zM179 142l-19 16 16 10 12-18z" fill="#2f5077"/>';
      case 'varsity': return '<g clip-path="url(#' + clip + ')">' +
        '<rect x="104" y="236" width="112" height="14" fill="#efe3cd"/>' +
        '<rect x="104" y="240" width="112" height="4" fill="#c4552e"/></g>' +
        '<path d="M160 152v88" stroke="#efe3cd" stroke-width="5"/>' +
        '<g fill="#efe3cd"><circle cx="160" cy="176" r="3.6"/><circle cx="160" cy="200" r="3.6"/><circle cx="160" cy="224" r="3.6"/></g>' +
        '<text x="186" y="205" font-family="Georgia,serif" font-size="34" font-weight="bold" fill="#e9b44c" text-anchor="middle">D</text>' +
        '<path d="M138 144q22 12 44 0l-4 11q-18 9-36 0z" fill="#efe3cd"/>';
      case 'jersey': return '<g clip-path="url(#' + clip + ')">' +
        '<rect x="104" y="232" width="112" height="7" fill="#e9b44c"/>' +
        '<path d="M112 150l14 100h-12zM208 150l-14 100h12z" fill="#0f766e"/></g>' +
        '<path d="M140 144l20 18 20-18-6-4-14 12-14-12z" fill="#e9b44c"/>' +
        '<text x="160" y="218" font-family="Arial,Helvetica,sans-serif" font-size="46" font-weight="bold" fill="#e9b44c" text-anchor="middle">10</text>';
      case 'blazer': return '<g clip-path="url(#' + clip + ')">' +
        '<path d="M140 142h40l-8 112h-24z" fill="#f7f3ea"/>' +
        '<path d="M140 142l20 34-6 78h-48V142zM180 142l-20 34 6 78h48V142z" fill="#33373f"/></g>' +
        '<path d="M140 142l20 34-18 4-12-28zM180 142l-20 34 18 4 12-28z" fill="#24272e"/>' +
        '<path d="M160 150l-6 9 4 44 2 8 2-8 4-44z" fill="#0f766e"/>' +
        '<rect x="188" y="192" width="14" height="5" fill="#e9b44c"/>';
      default: return '<path d="M140 144q20 11 40 0l-3 9q-17 9-34 0z" fill="#0b5c55"/>' +
        '<circle cx="160" cy="198" r="19" fill="#f6f1e7"/>' +
        '<path d="M152 186v24l7-6 4 9 6-3-4-8h9z" fill="#d9481f"/>';
    }
  }

  function backpackArt(id) {
    switch (id) {
      case 'canvas-pack': return '<rect x="94" y="152" width="132" height="106" rx="26" fill="#d9a441"/>' +
        '<path d="M94 192h132v-14a26 26 0 0 0-26-26h-80a26 26 0 0 0-26 26z" fill="#c08d2f"/>' +
        '<rect x="86" y="204" width="20" height="34" rx="8" fill="#b9832a"/><rect x="214" y="204" width="20" height="34" rx="8" fill="#b9832a"/>';
      case 'tech-pack': return '<rect x="94" y="152" width="132" height="106" rx="24" fill="#22303f"/>' +
        '<g stroke="#2dd4bf" stroke-width="4" fill="none" stroke-linecap="round"><path d="M104 176v62M216 176v62"/></g>' +
        '<rect x="86" y="200" width="20" height="40" rx="8" fill="#182230"/><rect x="214" y="200" width="20" height="40" rx="8" fill="#182230"/>' +
        '<circle cx="96" cy="220" r="4.5" fill="#2dd4bf"/><circle cx="224" cy="220" r="4.5" fill="#2dd4bf"/>';
      case 'explorer-pack': return '<rect x="92" y="158" width="136" height="104" rx="22" fill="#3c6b4f"/>' +
        '<rect x="100" y="132" width="120" height="26" rx="13" fill="#c4552e"/>' +
        '<path d="M126 132v26M194 132v26" stroke="#6d4c33" stroke-width="7"/>' +
        '<rect x="84" y="206" width="22" height="38" rx="8" fill="#2f5740"/><rect x="214" y="206" width="22" height="38" rx="8" fill="#2f5740"/>';
      case 'rocket-pack': return '<g>' +
        '<rect x="82" y="148" width="34" height="104" rx="17" fill="#c9ced9"/><rect x="204" y="148" width="34" height="104" rx="17" fill="#c9ced9"/>' +
        '<path d="M82 172a17 17 0 0 1 34 0zM204 172a17 17 0 0 1 34 0z" fill="#d9481f"/>' +
        '<rect x="82" y="206" width="34" height="10" fill="#2a9d8f"/><rect x="204" y="206" width="34" height="10" fill="#2a9d8f"/>' +
        '<path d="M88 252h22l-5 16H93zM210 252h22l-5 16h-12z" fill="#5b6675"/>' +
        '<path d="M99 268q-9 16 0 30 9-14 0-30zM221 268q-9 16 0 30 9-14 0-30z" fill="#f6b73c"/>' +
        '<path d="M99 276q-5 9 0 17 5-8 0-17zM221 276q-5 9 0 17 5-8 0-17z" fill="#e4572e"/></g>';
      default: return '';
    }
  }
  function strapArt(id) {
    if (!id || id === 'backpack-none') return '';
    var c = { 'canvas-pack': '#6d4c33', 'tech-pack': '#182230', 'explorer-pack': '#54391f', 'rocket-pack': '#5b6675' }[id] || '#333';
    return '<g fill="' + c + '"><path d="M126 148l13-3 5 102-14 2z"/><path d="M194 148l-13-3-5 102 14 2z"/></g>' +
      '<g fill="#c9ced9"><rect x="128" y="206" width="14" height="10" rx="2"/><rect x="178" y="206" width="14" height="10" rx="2"/></g>';
  }

  function shoeArt(id) {
    /* Feet point slightly out: left shoe 106-158, right 162-214, ground 332. */
    var pair = function (body, sole, extra) {
      return '<g><path d="M124 306h30v14q4 2 4 7v5h-52q-2-14 8-18z" fill="' + body + '"/>' +
        '<path d="M196 306h-30v14q-4 2-4 7v5h52q2-14-8-18z" fill="' + body + '"/>' +
        '<rect x="105" y="328" width="54" height="7" rx="3.5" fill="' + sole + '"/>' +
        '<rect x="161" y="328" width="54" height="7" rx="3.5" fill="' + sole + '"/>' + (extra || '') + '</g>';
    };
    switch (id) {
      case 'runners': return pair('#c93b2a', '#f6f1e7',
        '<path d="M112 322l40-9v8l-38 8zM208 322l-40-9v8l38 8z" fill="#f6f1e7"/>' +
        '<g stroke="#f6d9d2" stroke-width="3.4" stroke-linecap="round"><path d="M128 312h20M172 312h20"/></g>');
      case 'boots': return '<g><rect x="122" y="282" width="34" height="34" rx="6" fill="#a06a38"/><rect x="164" y="282" width="34" height="34" rx="6" fill="#a06a38"/></g>' +
        pair('#8a5a2e', '#4d3520',
        '<g stroke="#5d3d1e" stroke-width="3.4" stroke-linecap="round"><path d="M130 292h18M130 302h18M172 292h18M172 302h18"/></g>' +
        '<rect x="122" y="282" width="34" height="9" fill="#6d4c33"/><rect x="164" y="282" width="34" height="9" fill="#6d4c33"/>');
      case 'hightops': return '<g><rect x="122" y="288" width="34" height="28" rx="7" fill="#22365c"/><rect x="164" y="288" width="34" height="28" rx="7" fill="#22365c"/>' +
        '<rect x="122" y="288" width="34" height="10" rx="5" fill="#efe3cd"/><rect x="164" y="288" width="34" height="10" rx="5" fill="#efe3cd"/></g>' +
        pair('#22365c', '#f6f1e7',
        '<g stroke="#efe3cd" stroke-width="3.4" stroke-linecap="round"><path d="M130 306h18M130 315h18M172 306h18M172 315h18"/></g>');
      case 'gold-shoes': return pair('#e0a92e', '#fff3d0',
        '<path d="M114 326l18-18 8 3-16 17zM206 326l-18-18-8 3 16 17z" fill="#ffe08a"/>' +
        '<polygon points="' + starPoints(104, 300, 9, 3.6) + '" fill="#f6c453"/>' +
        '<polygon points="' + starPoints(220, 292, 7, 2.8) + '" fill="#f6c453"/>');
      default: return pair('#f2eee4', '#c9bfa8',
        '<path d="M106 320h52v8h-52zM162 320h52v8h-52z" fill="#dcd2bd"/>' +
        '<g stroke="#b7ab92" stroke-width="3.4" stroke-linecap="round"><path d="M128 312h20M172 312h20"/></g>');
    }
  }

  function hatArt(id) {
    switch (id) {
      case 'cap': return '<path d="M121 79a39 35 0 0 1 78 0z" fill="#22365c"/>' +
        '<path d="M160 44v35M134 52q6 12 6 27M186 52q-6 12-6 27" stroke="#182a47" stroke-width="3.5" fill="none"/>' +
        '<circle cx="160" cy="43" r="6" fill="#d9481f"/>' +
        '<path d="M112 77h96q10 0 8 7-2 8-16 9H120q-14-1-16-9-2-7 8-7z" fill="#d9481f"/>';
      case 'beanie': return '<path d="M120 78a40 37 0 0 1 80 0z" fill="#0f766e"/>' +
        '<g stroke="#0b5c55" stroke-width="4"><path d="M136 52v26M160 44v34M184 52v26"/></g>' +
        '<rect x="117" y="70" width="86" height="19" rx="9" fill="#0b5c55"/>' +
        '<g stroke="#084741" stroke-width="3.4"><path d="M132 73v13M148 73v13M164 73v13M180 73v13M194 73v13"/></g>' +
        '<circle cx="160" cy="36" r="13" fill="#f0e2c8"/>';
      case 'bucket': return '<path d="M128 80l7-36q25-9 50 0l7 36z" fill="#d9bd8f"/>' +
        '<rect x="126" y="68" width="68" height="12" fill="#0f766e"/>' +
        '<path d="M100 82q60-13 120 0 6 11-8 14-52 9-104 0-14-3-8-14z" fill="#c9a972"/>';
      case 'grad': return '<path d="M126 80a34 28 0 0 1 68 0v8q-34 9-68 0z" fill="#24272e"/>' +
        '<polygon points="160,28 228,54 160,80 92,54" fill="#33373f"/>' +
        '<polygon points="160,28 228,54 160,80 92,54" fill="none" stroke="#1d2026" stroke-width="3"/>' +
        '<path d="M160 54q44 2 58 7v32" fill="none" stroke="#e9b44c" stroke-width="4.5" stroke-linecap="round"/>' +
        '<circle cx="160" cy="54" r="6" fill="#e9b44c"/>' +
        '<path d="M218 90l-7 26h14z" fill="#e9b44c"/>';
      case 'crown': return '<path d="M118 86l-4-44 26 18 20-30 20 30 26-18-4 44z" fill="#e9b44c"/>' +
        '<rect x="116" y="79" width="88" height="14" rx="5" fill="#c98a12"/>' +
        '<g><circle cx="114" cy="38" r="7" fill="#f6d488"/><circle cx="160" cy="26" r="8" fill="#f6d488"/><circle cx="206" cy="38" r="7" fill="#f6d488"/></g>' +
        '<circle cx="160" cy="66" r="8" fill="#0f766e"/><circle cx="132" cy="72" r="6" fill="#c93b2a"/><circle cx="188" cy="72" r="6" fill="#3d6390"/>';
      default: return '';
    }
  }

  function glassesArt(id) {
    switch (id) {
      case 'round': return '<g fill="rgba(255,255,255,.16)" stroke="#33373f" stroke-width="4">' +
        '<circle cx="144" cy="101" r="16"/><circle cx="176" cy="101" r="16"/></g>' +
        '<path d="M128 98l-8-4M192 98l8-4" stroke="#33373f" stroke-width="4" stroke-linecap="round"/>' +
        '<path d="M158 97h4" stroke="#33373f" stroke-width="4" stroke-linecap="round"/>';
      case 'shades': return '<path d="M118 90h84l-4 24q-2 10-13 10h-8q-10 0-13-9l-4-10-4 10q-3 9-13 9h-8q-11 0-13-10z" fill="#182230"/>' +
        '<path d="M128 96l14 0-10 20h-8zM172 96h12l-10 20h-8z" fill="#3d5069"/>';
      case 'star-shades': return '<polygon points="' + starPoints(144, 101, 24, 13) + '" fill="#e9b44c"/>' +
        '<polygon points="' + starPoints(176, 101, 24, 13) + '" fill="#e9b44c"/>' +
        '<circle cx="144" cy="101" r="10" fill="#182230"/><circle cx="176" cy="101" r="10" fill="#182230"/>' +
        '<path d="M154 98h12" stroke="#c98a12" stroke-width="5" stroke-linecap="round"/>';
      case 'visor': return '<path d="M116 88q44-10 88 0l-3 26q-41 12-82 0z" fill="#12303a"/>' +
        '<path d="M122 94q38-8 76 0l-2 14q-36 9-72 0z" fill="#2dd4bf"/>' +
        '<path d="M132 108l10-9 8 5 12-11 9 6 12-8" fill="none" stroke="#052019" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<circle cx="204" cy="92" r="5" fill="#2dd4bf"/>';
      default: return '';
    }
  }

  var SKIN = '#9a6544', SKIN_SHADE = '#84552f', HAIR = '#241a14';
  var svgSeq = 0;

  function characterSVG(equipped, label) {
    var eq = Object.assign({}, DEFAULT_EQUIPPED, equipped || {});
    var top = TOP_STYLE[eq.top] || TOP_STYLE.tee;
    var clip = 'torso-' + (++svgSeq);
    /* Arms: skin strokes, sleeve stroked over the top part. Short sleeves
       stop above the elbow, long sleeves run to the wrist. */
    var sleeveEnd = top.short ? 196 : 232;
    var arms =
      '<g stroke="' + SKIN + '" stroke-width="17" stroke-linecap="round" fill="none">' +
      '<path d="M124 162 104 240"/><path d="M196 162 216 240"/></g>' +
      '<g stroke="' + top.sleeve + '" stroke-width="25" stroke-linecap="round" fill="none">' +
      '<path d="M124 160 ' + (top.short ? '114 196' : '106 232') + '"/>' +
      '<path d="M196 160 ' + (top.short ? '206 196' : '214 232') + '"/></g>' +
      (eq.top === 'varsity'
        ? '<g stroke="#c4552e" stroke-width="26" stroke-linecap="butt"><path d="M108 218l-2 8M212 218l2 8"/></g>' : '') +
      (eq.top === 'jersey'
        ? '<g stroke="#e9b44c" stroke-width="26" stroke-linecap="butt"><path d="M116 188l-2 8M204 188l2 8"/></g>' : '') +
      '<circle cx="103" cy="246" r="10.5" fill="' + SKIN + '"/><circle cx="217" cy="246" r="10.5" fill="' + SKIN + '"/>';
    void sleeveEnd;

    return '<svg viewBox="0 0 320 360" role="img" aria-label="' + escapeHtml(label || 'Your character') + '">' +
      '<defs><clipPath id="' + clip + '"><path d="' + TORSO + '"/></clipPath></defs>' +
      backgroundArt(eq.background) +
      '<ellipse cx="160" cy="336" rx="76" ry="9" fill="rgba(20,20,25,.18)"/>' +
      backpackArt(eq.backpack) +
      // jeans
      '<g fill="#2e3a52"><path d="M120 238h38l-2 76h-32z"/><path d="M162 238h38l-4 76h-32z"/></g>' +
      '<g fill="#253048"><rect x="123" y="300" width="34" height="14"/><rect x="163" y="300" width="34" height="14"/></g>' +
      '<path d="M160 244v22" stroke="#253048" stroke-width="4"/>' +
      shoeArt(eq.shoes) +
      arms +
      (eq.top === 'hoodie' ? '<path d="M126 158a36 30 0 0 1 68 0l-8 12h-52z" fill="#c44e2e"/>' : '') +
      '<path d="' + TORSO + '" fill="' + top.body + '"/>' +
      topDetails(eq.top, clip) +
      strapArt(eq.backpack) +
      // neck and head
      '<rect x="149" y="124" width="22" height="26" rx="8" fill="' + SKIN_SHADE + '"/>' +
      '<circle cx="121" cy="100" r="8" fill="' + SKIN + '"/><circle cx="199" cy="100" r="8" fill="' + SKIN + '"/>' +
      '<ellipse cx="160" cy="96" rx="39" ry="43" fill="' + SKIN + '"/>' +
      '<path d="M121 96q-3-46 39-48 42 2 39 48-2-24-16-29-8 7-23 6t-23-6q-14 5-16 29z" fill="' + HAIR + '"/>' +
      '<g stroke="' + HAIR + '" stroke-width="4" stroke-linecap="round" fill="none">' +
      '<path d="M134 90q10-5 20-1M166 89q10-4 20 1"/></g>' +
      '<ellipse cx="144" cy="101" rx="4.6" ry="6" fill="#1d1410"/><ellipse cx="176" cy="101" rx="4.6" ry="6" fill="#1d1410"/>' +
      '<circle cx="146" cy="99" r="1.7" fill="#fff"/><circle cx="178" cy="99" r="1.7" fill="#fff"/>' +
      '<path d="M160 104q4 8 0 12" fill="none" stroke="' + SKIN_SHADE + '" stroke-width="3.4" stroke-linecap="round"/>' +
      '<path d="M146 122q14 11 28 0" fill="none" stroke="#4a2c1a" stroke-width="4.4" stroke-linecap="round"/>' +
      glassesArt(eq.glasses) +
      hatArt(eq.hat) +
      '</svg>';
  }

  /* ================= browser UI ================= */
  var MODULES = Array.isArray(root.QUIZ_MODULES) ? root.QUIZ_MODULES : [];
  var QUESTIONS = Array.isArray(root.QUIZ_QUESTIONS) ? root.QUIZ_QUESTIONS : [];
  var TERMS = root.QUIZ_TERMS && typeof root.QUIZ_TERMS === 'object' ? root.QUIZ_TERMS : {};
  var MATCHER = termMatcher(TERMS);
  var MODULE_NAME = {};
  MODULES.forEach(function (m) { MODULE_NAME[String(m.id)] = m.name; });

  var app = document.getElementById('app');
  var save = loadSave();
  var screen = 'home';
  var quiz = null;          // active session
  var lastResult = null;
  var shopFilter = 'all';
  var confirmingReset = false;
  var profileMsg = null;    // {kind:'good'|'bad', text}
  var lastTermButton = null;

  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      return raw ? sanitizeSave(JSON.parse(raw)) : defaultSave();
    } catch (e) { return defaultSave(); }
  }
  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* private mode */ }
  }
  function terms(text) { return linkTerms(text, TERMS, MATCHER); }
  function moduleName(q) { return MODULE_NAME[String(q.module)] || 'Course'; }
  function effectiveDailyStreak() {
    var today = localDateStr();
    return (save.lastPlayDate === today || save.lastPlayDate === previousDateStr(today))
      ? save.dailyStreak : 0;
  }

  var toastTimer = null;
  function toast(text) {
    var el = document.getElementById('toast');
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
  }

  function renderHeader() {
    var li = levelInfo(save.lifetimeXP);
    document.getElementById('stats').innerHTML =
      '<span class="stat" title="Level ' + li.level + ', ' + li.remaining + ' XP to the next level">' +
        levelIcon() + '<span class="stat-label">Lv</span>' + li.level + '</span>' +
      '<span class="stat" title="Spendable XP. Exchange it for coins in the shop.">' +
        xpIcon() + save.xpBalance + '<span class="stat-label">XP</span></span>' +
      '<span class="stat" title="Coins">' + coinIcon() + save.coins + '</span>' +
      '<span class="stat" title="Correct answers in a row">' +
        flameIcon(save.equipped.flame) + save.currentStreak + '</span>';
    document.getElementById('level-fill').style.width = Math.round(li.fraction * 100) + '%';
    document.documentElement.setAttribute('data-theme', save.equipped.theme);
    ['home', 'shop', 'profile'].forEach(function (s) {
      var tab = document.getElementById('tab-' + s);
      var active = screen === s || (s === 'home' && (screen === 'quiz' || screen === 'results'));
      if (active) tab.setAttribute('aria-current', 'page'); else tab.removeAttribute('aria-current');
    });
  }

  function levelBar() {
    var li = levelInfo(save.lifetimeXP);
    return '<div class="level-line"><strong>Level ' + li.level + '</strong>' +
      '<span class="muted">' + li.intoLevel + ' / ' + li.needForNext + ' XP &middot; ' +
      li.remaining + ' XP to level ' + (li.level + 1) + '</span></div>' +
      '<div class="progress" role="progressbar" aria-label="Progress to level ' + (li.level + 1) +
      '" aria-valuemin="0" aria-valuemax="' + li.needForNext + '" aria-valuenow="' + li.intoLevel + '">' +
      '<div style="width:' + Math.round(li.fraction * 100) + '%"></div></div>' +
      '<p class="small muted" style="margin-top:8px">Levels run on lifetime XP (' + save.lifetimeXP +
      ' so far), which never goes down. Spending XP in the shop never costs you a level. ' +
      'Each level takes 50 XP more than the one before it.</p>';
  }

  function modes() {
    return [
      { id: 'full', name: 'Full Course', desc: 'Every question, in course order, across all ' + MODULES.length + ' modules.',
        questions: QUESTIONS.slice() },
      { id: 'quick', name: 'Quick 10', desc: 'Ten questions picked at random. A good daily run.',
        questions: QUESTIONS.slice(0, 10), random: 10 },
      { id: 'ads', name: 'Ads Manager', desc: 'Only the hands on Ads Manager questions.',
        questions: QUESTIONS.filter(function (q) { return q.adsManager; }) }
    ];
  }

  function renderHome() {
    if (!QUESTIONS.length) {
      app.innerHTML = '<div class="card"><h1 tabindex="-1">Digital Marketing Quiz</h1>' +
        '<p>The questions could not be loaded. Check your connection and refresh the page.</p></div>';
      return;
    }
    var missed = QUESTIONS.filter(function (q) { return save.missedIds.indexOf(q.id) >= 0; });
    var accuracy = save.totalAnswered ? Math.round(save.totalCorrect / save.totalAnswered * 100) : 0;
    app.innerHTML =
      '<section class="hero"><div>' +
        '<h1 tabindex="-1">Test what the course taught you</h1>' +
        '<p class="muted">' + QUESTIONS.length + ' questions across ' + MODULES.length +
        ' modules. Tap any highlighted term for a plain English definition, earn XP, ' +
        'exchange it for coins, and dress up your character.</p>' +
        '<div class="card">' + levelBar() + '</div>' +
      '</div>' +
      '<div class="hero-character">' + characterSVG(save.equipped) + '</div></section>' +

      '<section class="section"><h2>Pick a quiz</h2><div class="mode-grid">' +
        modes().map(function (m) {
          var count = m.random ? Math.min(m.random, QUESTIONS.length) : m.questions.length;
          return '<button type="button" class="mode-card" data-action="start" data-mode="' + m.id + '"' +
            (count ? '' : ' disabled') + '><span class="mode-name">' + m.name +
            '<span class="mode-count">' + count + ' questions</span></span><p>' + m.desc + '</p></button>';
        }).join('') +
        (missed.length
          ? '<button type="button" class="mode-card retry" data-action="start" data-mode="retry">' +
            '<span class="mode-name">Retry Missed<span class="mode-count">' + missed.length +
            ' question' + (missed.length === 1 ? '' : 's') + '</span></span>' +
            '<p>The ones you got wrong last time. Get one right and it leaves the list.</p></button>'
          : '') +
      '</div></section>' +

      '<section class="section"><h2>Your run so far</h2><div class="kv-grid">' +
        kv(effectiveDailyStreak(), 'day streak') +
        kv(save.bestStreak, 'best answer streak') +
        kv(save.totalAnswered, 'questions answered') +
        kv(save.totalAnswered ? accuracy + '%' : '—', 'accuracy') +
      '</div></section>' +

      '<section class="section card"><h2>How XP and coins work</h2>' +
        '<p>Correct answer: <strong>+10 XP</strong>. Wrong answer: <strong>+2 XP</strong>, because you still read the explanation. ' +
        'Streaks pay extra on every correct answer: <strong>+3</strong> at 3 in a row, <strong>+5</strong> at 5, <strong>+10</strong> at 10 or more.</p>' +
        '<p style="margin:0">In the shop, <strong>10 XP exchanges for 5 coins</strong>. One good Quick 10 covers a starter item. ' +
        'Coins only come from XP you earned. There is nothing to buy with real money and nothing random.</p></section>' +

      (save.history.length
        ? '<section class="section card"><h2>Recent quizzes</h2><ul class="history-list">' +
          save.history.slice(0, 6).map(historyRow).join('') + '</ul></section>'
        : '');
  }
  function kv(num, label) {
    return '<div class="kv"><div class="kv-num">' + num + '</div><div class="kv-label">' + label + '</div></div>';
  }
  function historyRow(h) {
    return '<li><span><strong>' + escapeHtml(h.mode) + '</strong> <span class="muted">' +
      escapeHtml(h.date) + '</span></span><span>' + h.score + ' / ' + h.total +
      ' &middot; ' + Math.round(h.score / h.total * 100) + '%</span></li>';
  }

  /* ---------- quiz ---------- */
  function startQuiz(modeId, retryQuestions) {
    var label, questions;
    if (modeId === 'retry') {
      label = 'Retry Missed';
      questions = retryQuestions || QUESTIONS.filter(function (q) { return save.missedIds.indexOf(q.id) >= 0; });
    } else {
      var m = modes().filter(function (x) { return x.id === modeId; })[0];
      if (!m) return;
      label = m.name;
      questions = m.random ? shuffle(QUESTIONS).slice(0, m.random) : m.questions;
    }
    if (!questions.length) { toast('No questions in that set yet.'); return; }
    quiz = { mode: modeId, label: label, questions: questions, index: 0,
             answers: [], chosen: null, xpEarned: 0, finished: false };
    screen = 'quiz';
    render();
  }

  function renderQuiz() {
    var q = quiz.questions[quiz.index];
    var answered = quiz.chosen !== null;
    var record = quiz.answers[quiz.index];
    var letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    app.innerHTML = '<div class="quiz-wrap">' +
      '<div class="quiz-top"><span class="quiz-count">' + (quiz.index + 1) + ' / ' + quiz.questions.length + '</span>' +
      '<div class="progress" role="progressbar" aria-label="Quiz progress" aria-valuemin="0" aria-valuemax="' +
      quiz.questions.length + '" aria-valuenow="' + quiz.answers.length + '"><div style="width:' +
      Math.round(quiz.answers.length / quiz.questions.length * 100) + '%"></div></div>' +
      '<span class="quiz-count" title="Correct answers in a row">' + flameIcon(save.equipped.flame)
        .replace('<svg', '<svg width="18" height="18" style="vertical-align:-3px"') + ' ' + save.currentStreak + '</span></div>' +
      '<span class="module-tag">' + escapeHtml(moduleName(q)) + (q.adsManager ? ' &middot; Ads Manager' : '') + '</span>' +
      '<h1 class="question-text" tabindex="-1">' + terms(q.q) + '</h1>' +
      '<div class="choices">' + q.choices.map(function (choice, i) {
        var cls = 'choice', note = '', mark = letters[i];
        if (answered && i === q.answer) { cls += ' correct locked'; mark = CHECK; note = '<span class="choice-note">Correct answer</span>'; }
        else if (answered && i === quiz.chosen) { cls += ' wrong locked'; mark = CROSS; note = '<span class="choice-note">Your answer</span>'; }
        else if (answered) cls += ' locked';
        return '<div class="' + cls + '" data-choice="' + i + '">' +
          '<button type="button" class="choice-letter" data-action="choice" data-index="' + i + '"' +
          (answered ? ' disabled' : '') + ' aria-label="Choose ' + letters[i] + ': ' + escapeHtml(choice) + '">' +
          mark + '</button><div class="choice-body">' + terms(choice) + note + '</div></div>';
      }).join('') + '</div>' +
      (answered
        ? '<div class="feedback ' + (record.correct ? 'good' : 'bad') + '" role="status">' +
          '<div class="feedback-head">' +
          (record.correct ? CHECK.replace('<svg', '<svg width="22" height="22"') + ' Correct'
                          : CROSS.replace('<svg', '<svg width="22" height="22"') + ' Not quite') +
          '<span class="xp-chip">+' + record.xp + ' XP' +
          (record.bonus ? ' (includes +' + record.bonus + ' streak bonus)' : '') + '</span></div>' +
          '<p style="margin:0">' + terms(q.why) + '</p></div>' +
          '<div class="quiz-actions"><button type="button" class="quit-btn" data-action="nav" data-screen="home">Quit quiz</button>' +
          '<button type="button" class="btn" id="next-btn" data-action="next">' +
          (quiz.index + 1 >= quiz.questions.length ? 'See results' : 'Next question') + '</button></div>'
        : '<div class="quiz-actions"><button type="button" class="quit-btn" data-action="nav" data-screen="home">Quit quiz</button>' +
          '<span class="small muted">Tap a highlighted term for its definition.</span></div>') +
      '</div>';
  }

  function answerChoice(i) {
    if (!quiz || quiz.chosen !== null) return;
    var q = quiz.questions[quiz.index];
    if (i < 0 || i >= q.choices.length) return;
    var before = levelInfo(save.lifetimeXP).level;
    var correct = i === q.answer;
    var result = applyAnswer(save, correct, q.id);
    quiz.chosen = i;
    quiz.answers[quiz.index] = { id: q.id, chosen: i, correct: correct, xp: result.xp, bonus: result.bonus };
    quiz.xpEarned += result.xp;
    persist();
    render();
    if (correct) celebrate(38);
    var after = levelInfo(save.lifetimeXP).level;
    if (after > before) toast('Level ' + after + '. Nice work.');
    var next = document.getElementById('next-btn');
    if (next) next.focus();
  }

  function nextQuestion() {
    if (quiz.index + 1 < quiz.questions.length) {
      quiz.index++; quiz.chosen = null;
      render();
      var h = app.querySelector('h1'); if (h) h.focus();
      window.scrollTo(0, 0);
      return;
    }
    if (!quiz.finished) {
      quiz.finished = true;
      var score = quiz.answers.filter(function (a) { return a.correct; }).length;
      recordHistory(save, quiz.label, score, quiz.questions.length);
      persist();
      lastResult = quiz;
    }
    screen = 'results';
    render();
    window.scrollTo(0, 0);
    var pct = quiz.answers.filter(function (a) { return a.correct; }).length / quiz.questions.length;
    celebrate(pct >= 0.7 ? 160 : 60);
  }

  function renderResults() {
    var r = lastResult;
    if (!r) { screen = 'home'; renderHome(); return; }
    var score = r.answers.filter(function (a) { return a.correct; }).length;
    var pct = Math.round(score / r.questions.length * 100);
    var byModule = {};
    r.questions.forEach(function (q, i) {
      var key = String(q.module);
      byModule[key] = byModule[key] || { name: moduleName(q), right: 0, total: 0 };
      byModule[key].total++;
      if (r.answers[i] && r.answers[i].correct) byModule[key].right++;
    });
    var missed = r.questions.filter(function (q, i) { return r.answers[i] && !r.answers[i].correct; });
    app.innerHTML = '<div class="quiz-wrap">' +
      '<section class="card score-hero"><p class="muted" style="margin:0">' + escapeHtml(r.label) + '</p>' +
      '<h1 tabindex="-1" class="score-big">' + score + ' / ' + r.questions.length + '</h1>' +
      '<p><strong>' + pct + '%</strong> &middot; <span class="xp-chip">+' + r.xpEarned + ' XP earned</span></p>' +
      '<p class="muted">' + (pct === 100 ? 'A clean sweep.' : pct >= 80 ? 'Strong run.' :
        pct >= 60 ? 'Solid. The review below is where the rest lives.' :
        'Good first pass. Read the review, then retry the missed ones.') + '</p>' +
      '<div style="text-align:left;max-width:440px;margin:16px auto 0">' + levelBar() + '</div>' +
      '<div class="btn-row" style="justify-content:center">' +
      (missed.length ? '<button type="button" class="btn" data-action="retry-result">Retry ' + missed.length + ' missed</button>' : '') +
      '<button type="button" class="btn secondary" data-action="start" data-mode="' + (r.mode === 'retry' ? 'quick' : r.mode) + '">Play again</button>' +
      '<button type="button" class="btn secondary" data-action="nav" data-screen="shop">Spend XP in the shop</button>' +
      '</div></section>' +

      '<section class="section card"><h2>Module by module</h2>' +
      Object.keys(byModule).map(function (k) {
        var m = byModule[k];
        return '<div class="module-row"><span>' + escapeHtml(m.name) + '</span>' +
          '<span class="module-score">' + m.right + ' / ' + m.total + '</span>' +
          '<div class="progress" role="progressbar" aria-label="' + escapeHtml(m.name) +
          '" aria-valuemin="0" aria-valuemax="' + m.total + '" aria-valuenow="' + m.right + '">' +
          '<div style="width:' + Math.round(m.right / m.total * 100) + '%"></div></div></div>';
      }).join('') + '</section>' +

      (missed.length
        ? '<section class="section"><h2>Review what you missed</h2>' + missed.map(function (q) {
            var i = r.questions.indexOf(q);
            return '<article class="missed-item"><span class="module-tag">' + escapeHtml(moduleName(q)) + '</span>' +
              '<h3>' + terms(q.q) + '</h3>' +
              '<p class="your-answer">&#10007; You picked: ' + terms(q.choices[r.answers[i].chosen]) + '</p>' +
              '<p class="right-answer">&#10003; Correct: ' + terms(q.choices[q.answer]) + '</p>' +
              '<p style="margin:0">' + terms(q.why) + '</p></article>';
          }).join('') + '</section>'
        : '<section class="section card"><h2>Nothing missed</h2><p style="margin:0">Every question right. Try the Full Course or raise the stakes with a longer streak.</p></section>') +
      '</div>';
  }

  /* ---------- shop ---------- */
  function effectPreview(id) {
    var pieces = {
      'classic': '<g><rect x="30" y="34" width="14" height="8" fill="#0f766e" transform="rotate(24 37 38)"/><rect x="78" y="22" width="14" height="8" fill="#d9481f" transform="rotate(-18 85 26)"/><rect x="126" y="40" width="14" height="8" fill="#e9b44c" transform="rotate(40 133 44)"/><rect x="52" y="76" width="14" height="8" fill="#3d6390" transform="rotate(-32 59 80)"/><rect x="104" y="82" width="14" height="8" fill="#0f766e" transform="rotate(14 111 86)"/><rect x="146" y="84" width="14" height="8" fill="#d9481f" transform="rotate(-8 153 88)"/></g>',
      'stars': [[40, 40, '#e9b44c'], [92, 28, '#0f766e'], [142, 46, '#e9b44c'], [62, 86, '#d9481f'], [122, 90, '#e9b44c']]
        .map(function (p) { return '<polygon points="' + starPoints(p[0], p[1], 15, 6.4) + '" fill="' + p[2] + '"/>'; }).join(''),
      'coins': [[40, 42], [92, 30], [142, 48], [64, 88], [124, 92]].map(function (p) {
        return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="14" fill="#e9b44c" stroke="#b9821a" stroke-width="3"/><circle cx="' + p[0] + '" cy="' + p[1] + '" r="8" fill="none" stroke="#b9821a" stroke-width="2.5"/>';
      }).join(''),
      'ribbons': '<g fill="none" stroke-width="6" stroke-linecap="round"><path d="M36 16q18 18 0 36t0 40" stroke="#0f766e"/><path d="M88 12q-18 20 0 38t0 42" stroke="#d9481f"/><path d="M140 16q18 18 0 36t0 40" stroke="#e9b44c"/></g>',
      'fireworks': [[52, 58, '#d9481f'], [128, 50, '#0f766e']].map(function (c) {
        var lines = '';
        for (var i = 0; i < 12; i++) {
          var a = i * Math.PI / 6;
          lines += '<line x1="' + (c[0] + 10 * Math.cos(a)).toFixed(1) + '" y1="' + (c[1] + 10 * Math.sin(a)).toFixed(1) +
            '" x2="' + (c[0] + 34 * Math.cos(a)).toFixed(1) + '" y2="' + (c[1] + 34 * Math.sin(a)).toFixed(1) + '"/>';
        }
        return '<g stroke="' + c[2] + '" stroke-width="4" stroke-linecap="round">' + lines + '</g>' +
          '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="5" fill="#e9b44c"/>';
      }).join('')
    };
    return '<svg viewBox="0 0 180 116" role="img" aria-label="Effect preview">' + (pieces[id] || pieces.classic) + '</svg>';
  }

  function itemPreview(item) {
    if (item.slot === 'theme') {
      return '<div class="item-preview plain"><div class="swatches" role="img" aria-label="' +
        escapeHtml(item.name) + ' colours">' + item.swatches.map(function (c) {
          return '<span style="background:' + c + '"></span>';
        }).join('') + '</div></div>';
    }
    if (item.slot === 'effect') return '<div class="item-preview plain">' + effectPreview(item.id) + '</div>';
    if (item.slot === 'flame') {
      return '<div class="item-preview plain">' +
        flameIcon(item.id).replace('<svg', '<svg width="64" height="64"') + '</div>';
    }
    var preview = Object.assign({}, save.equipped);
    preview[item.slot] = item.id;
    return '<div class="item-preview">' + characterSVG(preview, 'Character wearing ' + item.name) + '</div>';
  }

  function itemCard(item) {
    var owned = save.owned.indexOf(item.id) >= 0;
    var equipped = save.equipped[item.slot] === item.id;
    var afford = save.coins >= item.price;
    var slotLabel = SLOTS.filter(function (s) { return s.id === item.slot; })[0].label;
    var action;
    if (equipped && DEFAULT_EQUIPPED[item.slot] === item.id) {
      action = '<button type="button" class="btn small-btn secondary" disabled>Equipped</button>';
    } else if (equipped) {
      action = '<button type="button" class="btn small-btn secondary" data-action="equip" data-id="' + item.id + '">Unequip</button>';
    } else if (owned) {
      action = '<button type="button" class="btn small-btn" data-action="equip" data-id="' + item.id + '">Equip</button>';
    } else if (afford) {
      action = '<button type="button" class="btn small-btn" data-action="buy" data-id="' + item.id + '">Buy for ' + item.price + ' coins</button>';
    } else {
      action = '<button type="button" class="btn small-btn secondary" disabled>Need ' + (item.price - save.coins) + ' more coins</button>';
    }
    return '<article class="item-card' + (equipped ? ' equipped' : '') + '">' + itemPreview(item) +
      '<div><div class="item-slot">' + slotLabel + '</div><div class="item-name">' + escapeHtml(item.name) + '</div></div>' +
      '<p class="item-desc">' + escapeHtml(item.desc) + '</p>' +
      (equipped ? '<span class="equipped-tag">&#10003; Equipped</span>'
        : owned ? '<span class="small muted">Owned</span>'
        : '<span class="price">' + coinIcon() + item.price + ' coins</span>') +
      action + '</article>';
  }

  function renderShop() {
    var blocks = Math.floor(save.xpBalance / EXCHANGE_XP);
    var items = CATALOG.filter(function (it) { return shopFilter === 'all' || it.slot === shopFilter; });
    app.innerHTML =
      '<h1 tabindex="-1">Shop</h1>' +
      '<p class="muted">Everything here is cosmetic and everything is earned. No real money, nothing random.</p>' +
      '<section class="shop-top"><div class="hero-character">' + characterSVG(save.equipped) + '</div>' +
      '<div class="card exchange-card"><h2>Exchange XP for coins</h2>' +
      '<p><strong>10 XP = 5 coins.</strong> You have <strong>' + save.xpBalance + ' spendable XP</strong> and <strong>' +
      save.coins + ' coins</strong>. Your level runs on lifetime XP, so exchanging never lowers it.</p>' +
      '<div class="btn-row">' +
        [10, 50, 100].map(function (n) {
          return '<button type="button" class="btn secondary small-btn" data-action="exchange" data-amount="' + n + '"' +
            (save.xpBalance >= n ? '' : ' disabled') + '>' + n + ' XP &rarr; ' + (n / EXCHANGE_XP * EXCHANGE_COINS) + ' coins</button>';
        }).join('') +
        '<button type="button" class="btn small-btn" data-action="exchange" data-amount="all"' +
        (blocks ? '' : ' disabled') + '>Exchange all' +
        (blocks ? ' (' + blocks * EXCHANGE_XP + ' XP &rarr; ' + blocks * EXCHANGE_COINS + ' coins)' : '') + '</button>' +
      '</div>' +
      (blocks ? '' : '<p class="small muted" style="margin:12px 0 0">Answer a few questions first. A correct answer is 10 XP before streak bonuses.</p>') +
      '</div></section>' +

      '<div class="filter-row" role="group" aria-label="Shop categories">' +
        [{ id: 'all', label: 'Everything' }].concat(SLOTS).map(function (s) {
          return '<button type="button" class="filter-btn" data-action="filter" data-slot="' + s.id +
            '" aria-pressed="' + (shopFilter === s.id) + '">' + s.label + '</button>';
        }).join('') + '</div>' +
      '<section class="item-grid">' + items.map(itemCard).join('') + '</section>';
  }

  /* ---------- profile and settings ---------- */
  function renderProfile() {
    var accuracy = save.totalAnswered ? Math.round(save.totalCorrect / save.totalAnswered * 100) + '%' : '—';
    app.innerHTML =
      '<h1 tabindex="-1">Profile</h1>' +
      '<section class="profile-grid"><div class="profile-character">' + characterSVG(save.equipped) + '</div>' +
      '<div><div class="card">' + levelBar() + '</div>' +
      '<div class="kv-grid" style="margin-top:14px">' +
        kv(save.lifetimeXP, 'lifetime XP') + kv(save.xpBalance, 'spendable XP') +
        kv(save.coins, 'coins') + kv(effectiveDailyStreak(), 'day streak') +
        kv(save.currentStreak, 'current streak') + kv(save.bestStreak, 'best streak') +
        kv(save.totalAnswered, 'questions answered') + kv(accuracy, 'accuracy') +
      '</div>' +
      '<div class="card" style="margin-top:14px"><h2>Wearing now</h2><ul class="history-list">' +
        SLOTS.map(function (s) {
          return '<li><span class="muted">' + s.label + '</span><strong>' +
            escapeHtml((ITEMS[save.equipped[s.id]] || {}).name || 'Default') + '</strong></li>';
        }).join('') + '</ul>' +
      '<div class="btn-row"><button type="button" class="btn secondary small-btn" data-action="nav" data-screen="shop">Change the look</button></div></div>' +
      '</div></section>' +

      (save.history.length
        ? '<section class="section card"><h2>Quiz history</h2><ul class="history-list">' +
          save.history.slice(0, 12).map(historyRow).join('') + '</ul></section>'
        : '') +

      '<section class="section card"><h2>Backup</h2>' +
      '<p class="muted">Progress lives on this device only. Copy this code somewhere safe, then paste it on another device to bring your XP, coins and items with you.</p>' +
      '<label class="field-label" for="backup-out">Your backup code</label>' +
      '<textarea class="code-box" id="backup-out" readonly>' + escapeHtml(encodeBackup(save)) + '</textarea>' +
      '<div class="btn-row"><button type="button" class="btn secondary small-btn" data-action="copy-backup">Copy backup code</button></div>' +
      '<label class="field-label" for="backup-in">Import a backup code</label>' +
      '<textarea class="code-box" id="backup-in" placeholder="Paste a backup code here" autocomplete="off" spellcheck="false"></textarea>' +
      '<div class="btn-row"><button type="button" class="btn small-btn" data-action="import-backup">Import and replace progress</button></div>' +
      (profileMsg ? '<p class="form-msg ' + profileMsg.kind + '" role="status">' + escapeHtml(profileMsg.text) + '</p>' : '') +
      '</section>' +

      '<section class="section card"><h2>Reset</h2>' +
      (confirmingReset
        ? '<p><strong>Reset everything?</strong> Level, XP, coins, streaks, history and every item you bought will be gone. ' +
          'Copy a backup code above first if you might want it back.</p>' +
          '<div class="btn-row"><button type="button" class="btn danger small-btn" data-action="reset-confirm">Yes, reset everything</button>' +
          '<button type="button" class="btn secondary small-btn" data-action="reset-cancel">Keep my progress</button></div>'
        : '<p class="muted">Start over from level 1 with the default character.</p>' +
          '<div class="btn-row"><button type="button" class="btn danger small-btn" data-action="reset-ask">Reset progress</button></div>') +
      '</section>';
  }

  /* ---------- term panel ---------- */
  function openTerm(key, button) {
    var t = TERMS[key];
    if (!t) return;
    lastTermButton = button || null;
    document.getElementById('term-title').textContent = t.title || key;
    document.getElementById('term-def').textContent = t.def || '';
    document.getElementById('term-example').textContent = t.example || '';
    document.getElementById('term-example-wrap').hidden = !t.example;
    document.getElementById('term-panel').hidden = false;
    document.getElementById('term-scrim').hidden = false;
    document.getElementById('term-close').focus();
  }
  function closeTerm() {
    document.getElementById('term-panel').hidden = true;
    document.getElementById('term-scrim').hidden = true;
    if (lastTermButton && document.contains(lastTermButton)) lastTermButton.focus();
    lastTermButton = null;
  }

  /* ---------- confetti ---------- */
  var EFFECT_COLOURS = ['#0f766e', '#d9481f', '#e9b44c', '#3d6390', '#f6f1e7'];
  var particles = [], confettiRunning = false;

  function celebrate(count) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var canvas = document.getElementById('confetti');
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    var kind = save.equipped.effect;
    var W = window.innerWidth;
    if (kind === 'fireworks') {
      var bursts = count > 80 ? 5 : 2;
      for (var b = 0; b < bursts; b++) {
        var cx = W * (0.2 + 0.6 * Math.random()), cy = window.innerHeight * (0.18 + 0.3 * Math.random());
        var colour = EFFECT_COLOURS[b % 4];
        for (var i = 0; i < 34; i++) {
          var a = (i / 34) * Math.PI * 2, speed = 2.4 + Math.random() * 3.4;
          particles.push({ kind: kind, x: cx, y: cy, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
            g: 0.055, life: 62 + Math.random() * 26, colour: colour, size: 3, rot: 0, vr: 0, delay: b * 9 });
        }
      }
    } else {
      for (var n = 0; n < count; n++) {
        particles.push({
          kind: kind, x: W / 2 + (Math.random() - 0.5) * W * 0.75,
          y: window.innerHeight * 0.32 + (Math.random() - 0.5) * 60,
          vx: (Math.random() - 0.5) * 7, vy: -(4 + Math.random() * 6), g: 0.22,
          life: 80 + Math.random() * 50, delay: 0,
          colour: kind === 'coins' ? '#e9b44c' : EFFECT_COLOURS[Math.floor(Math.random() * 4)],
          size: kind === 'coins' ? 7 + Math.random() * 4 : 6 + Math.random() * 6,
          rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.32
        });
      }
    }
    if (!confettiRunning) { confettiRunning = true; requestAnimationFrame(confettiFrame); }
  }

  function confettiFrame() {
    var canvas = document.getElementById('confetti');
    var ctx = canvas.getContext('2d');
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    particles = particles.filter(function (p) { return p.life > 0 && p.y < window.innerHeight + 40; });
    particles.forEach(function (p) {
      if (p.delay > 0) { p.delay--; return; }
      p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= 0.992; p.rot += p.vr; p.life--;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.globalAlpha = Math.min(1, p.life / 26);
      ctx.fillStyle = p.colour; ctx.strokeStyle = p.colour;
      if (p.kind === 'stars') {
        ctx.rotate(p.rot); ctx.beginPath();
        for (var i = 0; i < 10; i++) {
          var rad = i % 2 ? p.size * 0.45 : p.size, a = -Math.PI / 2 + i * Math.PI / 5;
          ctx[i ? 'lineTo' : 'moveTo'](rad * Math.cos(a), rad * Math.sin(a));
        }
        ctx.closePath(); ctx.fill();
      } else if (p.kind === 'coins') {
        var squish = Math.abs(Math.cos(p.rot * 2.4)) * 0.85 + 0.15;
        ctx.scale(squish, 1); ctx.beginPath(); ctx.arc(0, 0, p.size, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#b9821a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, p.size * 0.62, 0, Math.PI * 2); ctx.stroke();
      } else if (p.kind === 'ribbons') {
        ctx.rotate(p.rot); ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath();
        ctx.moveTo(0, -20);
        ctx.bezierCurveTo(12, -8, -12, 4, 0, 20);
        ctx.stroke();
      } else if (p.kind === 'fireworks') {
        ctx.beginPath(); ctx.arc(0, 0, p.size, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha *= 0.45; ctx.lineWidth = 2; ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(-p.vx * 3.4, -p.vy * 3.4); ctx.stroke();
      } else {
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2 + 3);
      }
      ctx.restore();
    });
    if (particles.length) requestAnimationFrame(confettiFrame);
    else { confettiRunning = false; ctx.clearRect(0, 0, window.innerWidth, window.innerHeight); }
  }

  /* ---------- routing and events ---------- */
  function render() {
    renderHeader();
    if (screen === 'quiz' && quiz) renderQuiz();
    else if (screen === 'results') renderResults();
    else if (screen === 'shop') renderShop();
    else if (screen === 'profile') renderProfile();
    else { screen = 'home'; renderHome(); }
    renderHeader();   // tab state can change if a screen fell back to home
  }
  function go(next) {
    screen = next;
    if (next !== 'profile') { confirmingReset = false; profileMsg = null; }
    closeTerm();
    render();
    window.scrollTo(0, 0);
    var h = app.querySelector('h1'); if (h) h.focus();
  }

  document.addEventListener('click', function (event) {
    var el = event.target.closest('[data-action]');
    if (!el) {
      /* Whole choice row is tappable, except the term buttons inside it,
         which carry their own data-action and are handled below. */
      var row = event.target.closest('.choice[data-choice]');
      if (row && screen === 'quiz') answerChoice(Number(row.getAttribute('data-choice')));
      return;
    }
    var action = el.getAttribute('data-action');
    if (action === 'term') { openTerm(el.getAttribute('data-term'), el); return; }
    if (action === 'close-term') { closeTerm(); return; }
    if (action === 'nav') { go(el.getAttribute('data-screen')); return; }
    if (action === 'start') { closeTerm(); startQuiz(el.getAttribute('data-mode')); window.scrollTo(0, 0); return; }
    if (action === 'retry-result') {
      var missed = lastResult.questions.filter(function (q, i) {
        return lastResult.answers[i] && !lastResult.answers[i].correct;
      });
      closeTerm(); startQuiz('retry', missed); window.scrollTo(0, 0); return;
    }
    if (action === 'choice') { answerChoice(Number(el.getAttribute('data-index'))); return; }
    if (action === 'next') { closeTerm(); nextQuestion(); return; }
    if (action === 'filter') { shopFilter = el.getAttribute('data-slot'); render(); return; }

    if (action === 'exchange') {
      var amount = el.getAttribute('data-amount');
      var done = exchangeXP(save, amount === 'all' ? 'all' : Number(amount));
      if (done.ok) { persist(); toast(done.xp + ' XP exchanged for ' + done.coins + ' coins.'); }
      render(); return;
    }
    if (action === 'buy') {
      var bought = buyItem(save, el.getAttribute('data-id'));
      if (bought.ok) {
        persist(); toast(bought.item.name + ' is yours, and it is on.');
        if (bought.item.slot === 'effect') { render(); celebrate(90); return; }
      } else if (bought.reason === 'coins') {
        toast('You need ' + bought.need + ' more coins for that one.');
      }
      render(); return;
    }
    if (action === 'equip') {
      var changed = equipItem(save, el.getAttribute('data-id'));
      if (changed.ok) persist();
      render();
      if (changed.ok && changed.equipped && ITEMS[el.getAttribute('data-id')].slot === 'effect') celebrate(70);
      return;
    }
    if (action === 'copy-backup') {
      var box = document.getElementById('backup-out');
      box.select(); box.setSelectionRange(0, box.value.length);
      var copied = function () { toast('Backup code copied.'); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(box.value).then(copied, function () {
          toast('Code selected. Copy it with your keyboard.');
        });
      } else {
        try { document.execCommand('copy'); copied(); }
        catch (e) { toast('Code selected. Copy it with your keyboard.'); }
      }
      return;
    }
    if (action === 'import-backup') {
      try {
        save = decodeBackup(document.getElementById('backup-in').value);
        quiz = null; lastResult = null; confirmingReset = false;
        persist();
        profileMsg = { kind: 'good', text: 'Backup imported. Level ' + levelInfo(save.lifetimeXP).level +
          ', ' + save.coins + ' coins, ' + save.owned.length + ' items.' };
      } catch (e) {
        profileMsg = { kind: 'bad', text: e.message };
      }
      render(); return;
    }
    if (action === 'reset-ask') { confirmingReset = true; render(); return; }
    if (action === 'reset-cancel') { confirmingReset = false; render(); return; }
    if (action === 'reset-confirm') {
      save = defaultSave(); quiz = null; lastResult = null;
      confirmingReset = false; profileMsg = null;
      persist(); render(); toast('Progress reset. Fresh start.'); return;
    }
  });

  document.getElementById('term-scrim').addEventListener('click', closeTerm);
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !document.getElementById('term-panel').hidden) closeTerm();
  });

  render();

  /* Offline support. Relative path, and only where service workers are
     allowed, so opening the file directly still works. */
  if ('serviceWorker' in navigator &&
      (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline is a bonus */ });
    });
  }
})();
