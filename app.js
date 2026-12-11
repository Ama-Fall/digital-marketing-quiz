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
    { id: 'studio', slot: 'theme', name: 'Studio', price: 0, desc: 'Charcoal, cream, chartreuse and vermilion. The original look.', swatches: ['#16130f', '#f8f1e3', '#c9f16f', '#ff9678'] },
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
    shuffle: shuffle, characterSVG: characterSVG
  };
  root.DMQ = DMQ;
  if (typeof module !== 'undefined' && module.exports) module.exports = DMQ;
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

  /* Character canvas is 320 x 540. The figure is drawn to ordinary human
     proportions rather than mascot proportions: crown at y=34, chin at
     y=100, soles at y=512, so the head is about 1/7.3 of the full height.
     Shoulders sit at y=124, elbows near the waist, wrists near the hips,
     fingertips at mid thigh, crotch at y=290, knees at y=394 and ankles
     at y=488. The stance is relaxed: weight on the straight left leg, the
     right knee soft and that foot turned out a little, arms hanging with
     a slight bend. Every clothing layer is cut to these landmarks, so a
     hat, glasses, shoes or a backpack land on the body part they belong
     to. It is a vector illustration, not a portrait. */
  function backgroundArt(id) {
    switch (id) {
      case 'bg-city': return '' +
        '<rect width="320" height="540" fill="#f0bd84"/>' +
        '<rect width="320" height="190" fill="#e8a06e" opacity=".45"/>' +
        '<circle cx="262" cy="86" r="30" fill="#f7dfa8"/>' +
        '<g fill="#4a4260"><rect x="2" y="170" width="50" height="310"/><rect x="60" y="118" width="42" height="362"/>' +
        '<rect x="222" y="142" width="46" height="338"/><rect x="274" y="196" width="46" height="284"/></g>' +
        '<g fill="#39354f"><rect x="102" y="232" width="34" height="248"/><rect x="190" y="252" width="32" height="228"/></g>' +
        '<g fill="#f6d488">' +
        [14, 32, 72, 86, 234, 250, 286, 302].map(function (x, i) {
          return [170, 212, 254, 296, 338, 380, 422].map(function (y, j) {
            return (i + j) % 3 ? '<rect x="' + x + '" y="' + (y + (i % 2) * 14) + '" width="7" height="10"/>' : '';
          }).join('');
        }).join('') + '</g>' +
        '<rect y="478" width="320" height="62" fill="#5b4a52"/>' +
        '<rect y="478" width="320" height="7" fill="#7a656d"/>' +
        '<g stroke="#e8d9a8" stroke-width="4" stroke-dasharray="22 18"><path d="M0 528h320"/></g>';
      case 'bg-park': return '' +
        '<rect width="320" height="540" fill="#b8dcea"/><circle cx="50" cy="58" r="23" fill="#f7e3a1"/>' +
        '<g fill="#eef7f9"><ellipse cx="242" cy="62" rx="42" ry="14"/><ellipse cx="128" cy="40" rx="30" ry="10"/>' +
        '<ellipse cx="286" cy="128" rx="28" ry="9"/></g>' +
        '<rect y="402" width="320" height="138" fill="#5f9a63"/>' +
        '<path d="M0 402q90-18 170-8t150 2v20H0z" fill="#6fa870"/>' +
        '<path d="M128 540 150 408h22l24 132z" fill="#d9c39a"/>' +
        '<g><path d="M40 420l4-128h9l5 128z" fill="#6d4c33"/><path d="M48 330q-24-18-30-42M50 318q20-22 24-46" stroke="#6d4c33" stroke-width="6" fill="none" stroke-linecap="round"/>' +
        '<circle cx="46" cy="246" r="52" fill="#3f7d4e"/><circle cx="8" cy="286" r="32" fill="#4c8d5a"/><circle cx="86" cy="282" r="30" fill="#356e43"/><circle cx="50" cy="206" r="34" fill="#4c8d5a"/>' +
        '<path d="M276 424l4-104h8l4 104z" fill="#6d4c33"/><circle cx="282" cy="276" r="42" fill="#3f7d4e"/><circle cx="312" cy="308" r="26" fill="#4c8d5a"/><circle cx="252" cy="310" r="24" fill="#356e43"/></g>' +
        '<g fill="#487f50"><ellipse cx="62" cy="452" rx="38" ry="13"/><ellipse cx="268" cy="466" rx="40" ry="13"/></g>' +
        '<g fill="#f2e3b0"><circle cx="36" cy="492" r="3"/><circle cx="84" cy="516" r="3"/><circle cx="252" cy="506" r="3"/><circle cx="298" cy="524" r="3"/></g>';
      case 'bg-office': return '' +
        '<rect width="320" height="540" fill="#dde5ea"/><rect y="470" width="320" height="70" fill="#b3a087"/>' +
        '<g stroke="#a08c71" stroke-width="3"><path d="M0 494h320M0 518h320"/></g>' +
        '<g><rect x="206" y="42" width="100" height="208" rx="6" fill="#a9cddd" stroke="#7d8b96" stroke-width="6"/>' +
        '<path d="M256 42v208M206 146h100" stroke="#7d8b96" stroke-width="6"/>' +
        '<circle cx="282" cy="78" r="15" fill="#f7e3a1"/><g fill="#6d8296"><rect x="214" y="176" width="26" height="74"/><rect x="266" y="156" width="22" height="94"/></g></g>' +
        '<g><rect x="14" y="58" width="108" height="128" rx="6" fill="#ffffff" stroke="#7d8b96" stroke-width="5"/>' +
        '<path d="M30 78h76l-13 24H43z" fill="#2a9d8f"/><path d="M47 110h42l-9 20H56z" fill="#e9b44c"/><path d="M60 138h16l-4 18h-8z" fill="#d9481f"/>' +
        '<g stroke="#c3ccd4" stroke-width="4" stroke-linecap="round"><path d="M30 168h34M76 168h30"/></g></g>' +
        '<g><rect x="8" y="408" width="92" height="9" rx="4" fill="#6d4c33"/><rect x="17" y="417" width="8" height="58" fill="#54391f"/><rect x="83" y="417" width="8" height="58" fill="#54391f"/>' +
        '<rect x="30" y="362" width="50" height="36" rx="3" fill="#22303f"/><rect x="35" y="367" width="40" height="26" fill="#7fd0c0"/>' +
        '<path d="M39 388l10-8 8 5 13-12" fill="none" stroke="#182230" stroke-width="3" stroke-linecap="round"/>' +
        '<path d="M55 398v10M42 408h26" stroke="#22303f" stroke-width="5" stroke-linecap="round"/></g>' +
        '<g><path d="M282 470l5-34h26l5 34z" fill="#8a5a3c"/>' +
        '<g stroke="#2f6b4f" stroke-width="5" stroke-linecap="round" fill="none"><path d="M300 436q-3-34-20-50"/><path d="M300 436q1-38 5-60"/><path d="M300 436q10-30 22-42"/></g></g>';
      case 'bg-mountains': return '' +
        '<rect width="320" height="540" fill="#bfd9ec"/><circle cx="268" cy="58" r="22" fill="#f7e3a1"/>' +
        '<g fill="#e8f1f7"><ellipse cx="66" cy="70" rx="38" ry="11"/><ellipse cx="196" cy="38" rx="28" ry="8"/></g>' +
        '<path d="M-12 424 74 176l50 86 42-72 72 110 32-48 62 172z" fill="#5b7186"/>' +
        '<path d="M74 176l30 52-18 6-14-14-13 12-14-8z" fill="#f2f7fa"/>' +
        '<path d="M166 190l26 40-15 6-12-12-11 10-12-7z" fill="#f2f7fa"/>' +
        '<path d="M-12 424 74 176l24 42-40 206zM166 190l24 36-16 198h-58z" fill="#4d6379" opacity=".55"/>' +
        '<rect y="424" width="320" height="116" fill="#7fb2c9"/>' +
        '<g stroke="#cfe7f2" stroke-width="4" stroke-linecap="round"><path d="M22 458h46M240 472h58M38 498h32M252 510h38M18 522h24"/></g>' +
        '<g fill="#2f5b45"><path d="M10 448l16-58 16 58z"/><path d="M34 456l12-42 12 42z"/><path d="M282 452l15-52 15 52z"/></g>' +
        '<path d="M58 540q10-34 52-40 50-7 102 0 42 6 52 40z" fill="#8a7a63"/>' +
        '<path d="M78 516q40-12 82-10 44 2 76 12" stroke="#74634e" stroke-width="4" fill="none" stroke-linecap="round"/>';
      case 'bg-space': return '' +
        '<rect width="320" height="540" fill="#141a2e"/>' +
        '<g fill="#eef2f7">' +
        [[24, 44], [70, 24], [118, 56], [196, 30], [302, 150], [34, 150], [288, 48], [16, 252], [306, 272],
         [150, 18], [244, 210], [58, 96], [28, 348], [300, 372], [84, 196], [268, 318], [48, 420], [296, 440]]
          .map(function (p, i) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (i % 3 * 0.7 + 1.3) + '"/>'; }).join('') + '</g>' +
        '<circle cx="264" cy="102" r="33" fill="#2a9d8f"/><path d="M234 86a33 33 0 0 1 52-8 40 14 0 0 1-52 8z" fill="#57c2b2"/>' +
        '<path d="M264 69a33 33 0 0 1 0 66 26 33 0 0 0 0-66z" fill="#1d6f66" opacity=".65"/>' +
        '<ellipse cx="264" cy="110" rx="57" ry="11" fill="none" stroke="#e9b44c" stroke-width="5" transform="rotate(-14 264 110)"/>' +
        '<circle cx="50" cy="212" r="17" fill="#c9ced9"/><circle cx="44" cy="206" r="5" fill="#a8afbd"/><circle cx="58" cy="220" r="4" fill="#a8afbd"/>' +
        '<path d="M0 482q80-26 160-10t160 4v64H0z" fill="#8d94a6"/>' +
        '<g fill="#767e92"><ellipse cx="54" cy="516" rx="27" ry="7"/><ellipse cx="272" cy="502" rx="21" ry="6"/><ellipse cx="238" cy="528" rx="15" ry="5"/></g>';
      default: return '' +  // studio wall
        '<rect width="320" height="540" fill="#efe3cd"/><rect y="474" width="320" height="66" fill="#d3bb96"/>' +
        '<g stroke="#c2a67e" stroke-width="3"><path d="M0 498h320M0 522h320"/></g>' +
        '<path d="M88 474V150a72 72 0 0 1 144 0v324z" fill="#e0c9a4"/>' +
        '<path d="M100 474V158a60 60 0 0 1 120 0v316z" fill="#e7d3b0"/>' +
        '<g><rect x="16" y="72" width="62" height="84" rx="5" fill="#182230"/>' +
        '<rect x="27" y="120" width="10" height="24" fill="#f6f1e7"/><rect x="43" y="108" width="10" height="36" fill="#2a9d8f"/><rect x="59" y="92" width="10" height="52" fill="#e9b44c"/>' +
        '<path d="M26 112l18-12 17 5 10-14" fill="none" stroke="#f6f1e7" stroke-width="4" stroke-linecap="round"/></g>' +
        '<g><rect x="18" y="196" width="46" height="6" rx="3" fill="#a9875e"/>' +
        '<rect x="24" y="168" width="8" height="28" fill="#0f766e"/><rect x="34" y="164" width="8" height="32" fill="#c4552e"/><rect x="44" y="172" width="7" height="24" fill="#22365c"/></g>' +
        '<g><path d="M268 474l7-52h32l7 52z" fill="#bc5a35"/><rect x="272" y="416" width="38" height="10" rx="4" fill="#a34c2b"/>' +
        '<g stroke="#2f6b4f" stroke-width="5" stroke-linecap="round" fill="none"><path d="M291 416q-4-58-28-88"/><path d="M291 416q1-66 7-104"/><path d="M291 416q12-52 30-76"/></g>' +
        '<g fill="#3c8461"><ellipse cx="258" cy="322" rx="18" ry="9" transform="rotate(-40 258 322)"/>' +
        '<ellipse cx="300" cy="304" rx="19" ry="9" transform="rotate(-80 300 304)"/>' +
        '<ellipse cx="324" cy="334" rx="17" ry="9" transform="rotate(-28 324 334)"/>' +
        '<ellipse cx="272" cy="362" rx="15" ry="8" transform="rotate(-18 272 362)"/></g></g>';
    }
  }

  var TOP_STYLE = {
    'tee':     { body: '#0f766e', sleeve: '#0f766e', dark: '#0a554f', short: true },
    'hoodie':  { body: '#cf5633', sleeve: '#cf5633', dark: '#a93f21' },
    'sweater': { body: '#eee0c4', sleeve: '#eee0c4', dark: '#d3bd94' },
    'denim':   { body: '#3d6390', sleeve: '#3d6390', dark: '#2e4e73' },
    'varsity': { body: '#22365c', sleeve: '#ece0c8', dark: '#182a47', sleeveDark: '#cfbd97' },
    'jersey':  { body: '#1c2431', sleeve: '#1c2431', dark: '#121821', short: true },
    'blazer':  { body: '#34383f', sleeve: '#34383f', dark: '#24272e' }
  };
  /* Neck opening at y=110, shoulder tips y=126, chest about 98 wide,
     waist about 80, hem at the hips y=272. */
  var TORSO = 'M145 114C131 115 115 119 107 128c2 28 6 57 11 84 3 18 3 38 1 58' +
    'q41 9 82 0c-2-20-2-40 1-58 5-27 9-56 11-84-8-9-24-13-38-14q-15 10-30 0z';

  function topDetails(id, clip) {
    var folds = '<g clip-path="url(#' + clip + ')" fill="none" stroke="rgba(15,15,20,.10)" stroke-width="3" stroke-linecap="round">' +
      '<path d="M126 210q4 20 3 38M194 210q-4 20-3 38M136 254q9 4 19 3"/></g>' +
      '<path d="M198 140q8 56 3 130h-10q6-72 2-134z" fill="rgba(15,15,20,.13)" clip-path="url(#' + clip + ')"/>';
    switch (id) {
      case 'hoodie': return folds + '<g clip-path="url(#' + clip + ')">' +
        '<path d="M132 268l8-38h40l8 38z" fill="#c04c2b"/>' +
        '<path d="M140 230l-8 38M180 230l8 38" stroke="#9c3a1f" stroke-width="3"/>' +
        '<rect x="112" y="262" width="96" height="13" fill="#b84627"/>' +
        '<g stroke="#9c3a1f" stroke-width="2.4"><path d="M132 263v11M148 264v11M164 264v11M180 264v11M194 263v11"/></g></g>' +
        '<path d="M141 111q19 14 38 0l-5 16q-14 9-28 0z" fill="#a93f21"/>' +
        '<path d="M152 122q-2 18 1 32M168 122q3 17 0 30" stroke="#f3dfc9" stroke-width="3.4" fill="none" stroke-linecap="round"/>' +
        '<circle cx="153" cy="157" r="3" fill="#f3dfc9"/><circle cx="168" cy="155" r="3" fill="#f3dfc9"/>';
      case 'sweater': return '<g clip-path="url(#' + clip + ')">' +
        '<rect x="102" y="168" width="116" height="14" fill="#0f766e"/>' +
        '<rect x="102" y="190" width="116" height="7" fill="#c4552e"/>' +
        '<rect x="102" y="205" width="116" height="14" fill="#0f766e"/>' +
        '<g stroke="rgba(120,95,55,.14)" stroke-width="2"><path d="M128 124v140M144 120v148M160 118v152M176 120v148M192 124v140"/></g>' +
        '<rect x="112" y="258" width="96" height="16" fill="#dcc7a2"/></g>' + folds +
        '<path d="M145 113q15 10 30 0l-2 8q-13 8-26 0z" fill="#dcc7a2"/>';
      case 'denim': return '<g clip-path="url(#' + clip + ')">' +
        '<path d="M143 108h34l5 166h-44z" fill="#f5f0e4"/>' +
        '<path d="M143 108l-5 166h-36V108zM177 108l5 166h36V108z" fill="#3d6390"/>' +
        '<g stroke="#d9a95c" stroke-width="2" stroke-dasharray="5 4" fill="none">' +
        '<path d="M140 122l-4 148M180 122l4 148M114 168h22M184 168h22"/></g>' +
        '<g fill="#c8a45c"><circle cx="136" cy="190" r="3"/><circle cx="135" cy="220" r="3"/><circle cx="134" cy="250" r="3"/></g>' +
        '<path d="M186 172h18v20h-18zM116 172h18v20h-18z" fill="#35587f"/>' +
        '<rect x="102" y="260" width="116" height="14" fill="#35587f"/></g>' + folds +
        '<path d="M148 113q12 8 24 0l-2 7q-10 6-20 0z" fill="#ddd2ba"/>' +
        '<path d="M146 111l-13 5 7 26 9-13zM174 111l13 5-7 26-9-13z" fill="#2e4e73"/>';
      case 'varsity': return folds + '<g clip-path="url(#' + clip + ')">' +
        '<rect x="110" y="256" width="100" height="18" fill="#ece0c8"/>' +
        '<rect x="110" y="262" width="100" height="4" fill="#c4552e"/></g>' +
        '<path d="M160 124v136" stroke="#ece0c8" stroke-width="4"/>' +
        '<g fill="#d8c9a8"><circle cx="160" cy="150" r="3.2"/><circle cx="160" cy="182" r="3.2"/><circle cx="160" cy="214" r="3.2"/><circle cx="160" cy="244" r="3.2"/></g>' +
        '<path d="M126 222l18-6 2 8-18 6zM194 222l-18-6-2 8 18 6z" fill="#182a47"/>' +
        '<text x="184" y="196" font-family="Georgia,serif" font-size="36" font-weight="bold" fill="#e9b44c" text-anchor="middle">D</text>' +
        '<path d="M144 112q16 11 32 0l-3 11q-13 8-26 0z" fill="#ece0c8"/>' +
        '<path d="M146 118q14 8 28 0" fill="none" stroke="#c4552e" stroke-width="3"/>';
      case 'jersey': return '<g clip-path="url(#' + clip + ')">' +
        '<path d="M108 130l12 142h-12zM212 130l-12 142h12z" fill="#0f766e"/>' +
        '<rect x="110" y="256" width="100" height="7" fill="#e9b44c"/>' +
        '<g fill="rgba(255,255,255,.10)"><circle cx="132" cy="150" r="1.6"/><circle cx="146" cy="150" r="1.6"/><circle cx="174" cy="150" r="1.6"/><circle cx="188" cy="150" r="1.6"/></g></g>' + folds +
        '<path d="M145 112l15 19 15-19-6-3-9 12-9-12z" fill="#e9b44c"/>' +
        '<text x="160" y="222" font-family="Arial,Helvetica,sans-serif" font-size="54" font-weight="bold" fill="#e9b44c" text-anchor="middle">10</text>' +
        '<text x="160" y="158" font-family="Arial,Helvetica,sans-serif" font-size="10" font-weight="bold" letter-spacing="3" fill="#d8dee8" text-anchor="middle">CHAMPION</text>';
      case 'blazer': return '<g clip-path="url(#' + clip + ')">' +
        '<path d="M142 108h36l-6 166h-24z" fill="#f5f0e4"/>' +
        '<path d="M142 108l18 42-5 124h-53V108zM178 108l-18 42 5 124h53V108z" fill="#34383f"/>' +
        '<path d="M122 232h20M178 232h20" stroke="#24272e" stroke-width="4"/>' +
        '<circle cx="158" cy="216" r="3.2" fill="#171a1f"/></g>' + folds +
        '<path d="M146 111l14 42-16 4-12-35zM174 111l-14 42 16 4 12-35z" fill="#24272e"/>' +
        '<path d="M160 116l-5 8 3 58 2 9 2-9 3-58z" fill="#0f766e"/>' +
        '<path d="M154 110h12l-2 10h-8z" fill="#0a554f"/>' +
        '<path d="M186 178h13l-3 7h-10z" fill="#e9b44c"/>';
      default: return folds +
        '<path d="M145 113q15 10 30 0l-2 7q-13 8-26 0z" fill="#0a554f"/>' +
        '<circle cx="160" cy="186" r="17" fill="#f6f1e7"/>' +
        '<path d="M153 175v22l6-5 4 8 5-3-4-7h8z" fill="#d9481f"/>' +
        '<path d="M120 262q40 8 80 0" fill="none" stroke="rgba(10,60,55,.55)" stroke-width="3"/>';
    }
  }

  /* Packs sit behind the shoulders and show at the sides; the straps are
     drawn later, over the chest. */
  function backpackArt(id) {
    switch (id) {
      case 'canvas-pack': return '<rect x="88" y="122" width="144" height="158" rx="28" fill="#d9a441"/>' +
        '<path d="M88 178h144v-28a28 28 0 0 0-28-28h-88a28 28 0 0 0-28 28z" fill="#bf8c2e"/>' +
        '<rect x="78" y="206" width="24" height="52" rx="9" fill="#b07e26"/><rect x="218" y="206" width="24" height="52" rx="9" fill="#b07e26"/>' +
        '<path d="M78 224h24M218 224h24" stroke="#8f6519" stroke-width="4"/>';
      case 'tech-pack': return '<rect x="88" y="122" width="144" height="158" rx="26" fill="#22303f"/>' +
        '<g stroke="#2dd4bf" stroke-width="3.6" fill="none" stroke-linecap="round"><path d="M98 150v104M222 150v104"/></g>' +
        '<rect x="78" y="202" width="24" height="58" rx="9" fill="#182230"/><rect x="218" y="202" width="24" height="58" rx="9" fill="#182230"/>' +
        '<circle cx="90" cy="232" r="4.5" fill="#2dd4bf"/><circle cx="230" cy="232" r="4.5" fill="#2dd4bf"/>';
      case 'explorer-pack': return '<rect x="86" y="130" width="148" height="156" rx="24" fill="#3c6b4f"/>' +
        '<rect x="96" y="102" width="128" height="30" rx="15" fill="#c4552e"/>' +
        '<ellipse cx="100" cy="117" rx="7" ry="13" fill="#a8431f"/><ellipse cx="220" cy="117" rx="7" ry="13" fill="#a8431f"/>' +
        '<path d="M124 102v30M196 102v30" stroke="#6d4c33" stroke-width="7"/>' +
        '<rect x="76" y="212" width="26" height="56" rx="9" fill="#2f5740"/><rect x="218" y="212" width="26" height="56" rx="9" fill="#2f5740"/>' +
        '<rect x="82" y="188" width="12" height="30" rx="5" fill="#7fb2c9"/>';
      case 'rocket-pack': return '<g>' +
        '<rect x="72" y="118" width="36" height="158" rx="18" fill="#c3c9d4"/><rect x="212" y="118" width="36" height="158" rx="18" fill="#c3c9d4"/>' +
        '<path d="M96 118h-6a18 18 0 0 1 18 18v140h-12zM236 118h-6a18 18 0 0 1 18 18v140h-12z" fill="rgba(70,80,95,.28)"/>' +
        '<path d="M72 150a18 18 0 0 1 36 0zM212 150a18 18 0 0 1 36 0z" fill="#d9481f"/>' +
        '<rect x="72" y="216" width="36" height="11" fill="#2a9d8f"/><rect x="212" y="216" width="36" height="11" fill="#2a9d8f"/>' +
        '<path d="M78 276h24l-5 18H83zM218 276h24l-5 18h-14z" fill="#5b6675"/>' +
        '<path d="M90 294q-10 22 0 42 10-20 0-42zM230 294q-10 22 0 42 10-20 0-42z" fill="#f6b73c"/>' +
        '<path d="M90 304q-5 13 0 24 5-11 0-24zM230 304q-5 13 0 24 5-11 0-24z" fill="#e4572e"/></g>';
      default: return '';
    }
  }
  function strapArt(id) {
    if (!id || id === 'backpack-none') return '';
    var c = { 'canvas-pack': '#6d4c33', 'tech-pack': '#141d29', 'explorer-pack': '#54391f', 'rocket-pack': '#4c5766' }[id] || '#333';
    return '<g fill="' + c + '">' +
      '<path d="M126 114l11-3q5 76 3 157l-11 2q-4-78-3-156z"/>' +
      '<path d="M194 114l-11-3q-5 76-3 157l11 2q4-78 3-156z"/></g>' +
      '<path d="M131 122q3 70 2 142M189 122q-3 70-2 142" stroke="rgba(255,255,255,.20)" stroke-width="2" fill="none"/>' +
      '<g fill="#c9ced9"><rect x="127" y="214" width="13" height="10" rx="2"/><rect x="180" y="214" width="13" height="10" rx="2"/></g>';
  }

  function shoeArt(id) {
    /* Left foot planted under the straight leg (ankle x=133-156), right
       foot turned out (ankle x=186-209). Soles rest on y=512. */
    var pair = function (body, sole, extra) {
      return '<g>' +
        '<path d="M132 484h25q3 8 3 14 9 2 8 9H120q-7 0-6-7 1-8 11-10 5-1 7-6z" fill="' + body + '"/>' +
        '<path d="M186 482h24q4 5 10 8 10 4 10 12 0 6-8 6h-42q-5-8 1-13 4-5 5-13z" fill="' + body + '"/>' +
        '<path d="M113 505h56q3 7-4 7h-47q-7 0-5-7zM179 505h52q4 7-3 7h-44q-7 0-5-7z" fill="' + sole + '"/>' +
        (extra || '') + '</g>';
    };
    switch (id) {
      case 'runners': return pair('#c23a28', '#f2ead9',
        '<path d="M116 502q20-14 44-12l1 7q-24 0-43 8zM228 500q-18-13-42-12l-1 7q22 1 41 8z" fill="#f6f1e7"/>' +
        '<g stroke="#f3d3c8" stroke-width="2.8" stroke-linecap="round"><path d="M134 490h18M135 496h18M190 488h17M191 494h17"/></g>');
      case 'boots': return '<g><path d="M131 456h27l1 34h-29zM184 454l27-2 2 36h-30z" fill="#96622f"/>' +
        '<rect x="130" y="452" width="29" height="10" rx="4" fill="#6d4c33"/><rect x="183" y="450" width="29" height="10" rx="4" fill="#6d4c33"/></g>' +
        pair('#855626', '#42301c',
        '<g stroke="#573b1a" stroke-width="2.8" stroke-linecap="round"><path d="M136 470h17M136 480h17M189 468h17M189 478h17"/></g>');
      case 'hightops': return '<g><path d="M131 464h27l1 28h-29zM184 462l27-2 2 30h-30z" fill="#22365c"/>' +
        '<rect x="130" y="462" width="29" height="11" rx="5" fill="#ece0c8"/><rect x="183" y="460" width="29" height="11" rx="5" fill="#ece0c8"/></g>' +
        pair('#22365c', '#f2ead9',
        '<g stroke="#ece0c8" stroke-width="2.8" stroke-linecap="round"><path d="M136 482h17M136 491h17M189 480h17M189 489h17"/></g>' +
        '<path d="M114 498q8-6 16-7l2 12h-16zM230 497q-8-6-15-7l-1 12h15z" fill="#ece0c8"/>');
      case 'gold-shoes': return pair('#dda028', '#fff0c8',
        '<path d="M120 504l16-17 8 3-14 15zM224 502l-15-16-8 3 13 14z" fill="#ffe08a"/>' +
        '<g stroke="#b9821a" stroke-width="2.6" stroke-linecap="round"><path d="M135 491h17M191 489h16"/></g>' +
        '<polygon points="' + starPoints(104, 472, 8, 3.2) + '" fill="#f6c453"/>' +
        '<polygon points="' + starPoints(240, 464, 6.5, 2.6) + '" fill="#f6c453"/>');
      default: return pair('#efe9db', '#c6b99e',
        '<path d="M114 498h54v7h-55zM180 498h50v7h-51z" fill="#d9cdb2"/>' +
        '<g stroke="#b3a488" stroke-width="2.8" stroke-linecap="round"><path d="M134 490h18M135 496h18M190 488h17M191 494h17"/></g>' +
        '<path d="M158 486q4 6 4 12M186 484q-4 6-4 12" stroke="#c9bda0" stroke-width="3" fill="none"/>');
    }
  }

  /* Head is x=138-182, crown y=34, brow y=64. Hats are cut to that. */
  function hatArt(id) {
    switch (id) {
      case 'cap': return '<path d="M137 60q1-28 23-29 22 1 23 29z" fill="#22365c"/>' +
        '<path d="M160 31v29M147 35q4 11 4 25M173 35q-4 11-4 25" stroke="#182a47" stroke-width="2.4" fill="none"/>' +
        '<circle cx="160" cy="30" r="4" fill="#d9481f"/>' +
        '<ellipse cx="160" cy="63" rx="27" ry="7.5" fill="#d9481f"/>' +
        '<path d="M138 65q22 6 44 0" stroke="#b23a17" stroke-width="2.2" fill="none"/>';
      case 'beanie': return '<path d="M136 58q0-30 24-31 24 1 24 31z" fill="#0f766e"/>' +
        '<g stroke="#0b5c55" stroke-width="2.8"><path d="M148 32v26M160 28v30M172 32v26"/></g>' +
        '<rect x="134" y="52" width="52" height="13" rx="6" fill="#0b5c55"/>' +
        '<g stroke="#084741" stroke-width="2.4"><path d="M143 54v9M152 54v9M161 54v9M170 54v9M179 54v9"/></g>' +
        '<circle cx="160" cy="21" r="8.5" fill="#f0e2c8"/>';
      case 'bucket': return '<path d="M141 60l4-27q15-6 30 0l4 27z" fill="#d9bd8f"/>' +
        '<rect x="140" y="50" width="40" height="9" fill="#0f766e"/>' +
        '<path d="M124 62q36-8 72 0 5 9-6 11-30 6-60 0-11-2-6-11z" fill="#c9a972"/>' +
        '<path d="M128 68q32 6 64 0" stroke="#a98a55" stroke-width="2.4" fill="none"/>';
      case 'grad': return '<path d="M140 62q2-20 20-21 18 1 20 21l-2 6q-18 6-36 0z" fill="#24272e"/>' +
        '<polygon points="160,16 214,36 160,56 106,36" fill="#34383f"/>' +
        '<polygon points="160,16 214,36 160,56 106,36" fill="none" stroke="#1d2026" stroke-width="2.4"/>' +
        '<path d="M160 36q30 1 40 5v26" fill="none" stroke="#e9b44c" stroke-width="3.2" stroke-linecap="round"/>' +
        '<circle cx="160" cy="36" r="4.5" fill="#e9b44c"/>' +
        '<path d="M200 64l-5 20h10z" fill="#e9b44c"/>';
      case 'crown': return '<path d="M136 62l-3-34 16 12 11-20 11 20 16-12-3 34z" fill="#e9b44c"/>' +
        '<path d="M160 20l11 20 16-12-3 34h-24z" fill="rgba(150,100,10,.28)"/>' +
        '<rect x="134" y="56" width="52" height="10" rx="4" fill="#c98a12"/>' +
        '<g fill="#f6d488"><circle cx="133" cy="25" r="4.5"/><circle cx="160" cy="16" r="5"/><circle cx="187" cy="25" r="4.5"/></g>' +
        '<circle cx="160" cy="48" r="5" fill="#0f766e"/><circle cx="145" cy="52" r="4" fill="#c93b2a"/><circle cx="175" cy="52" r="4" fill="#3d6390"/>';
      default: return '';
    }
  }

  /* Eyes are centred on x=151 and x=169, y=71. */
  function glassesArt(id) {
    switch (id) {
      case 'round': return '<g fill="rgba(210,230,240,.18)" stroke="#2c2f36" stroke-width="2.4">' +
        '<circle cx="151" cy="72" r="9.5"/><circle cx="169" cy="72" r="9.5"/></g>' +
        '<path d="M159 69q1-2 2 0M142 69l-6-3M178 69l6-3" stroke="#2c2f36" stroke-width="2.4" fill="none" stroke-linecap="round"/>';
      case 'shades': return '<path d="M138 65h44l-2 13q-1 6-8 6h-3q-6 0-8-6l-1-4-1 4q-2 6-8 6h-3q-7 0-8-6z" fill="#141c28"/>' +
        '<path d="M143 68h7l-5 12h-4zM166 68h6l-5 12h-4z" fill="#3d5069"/>' +
        '<path d="M138 67l-5-3M182 67l5-3" stroke="#141c28" stroke-width="2.6" stroke-linecap="round"/>';
      case 'star-shades': return '<polygon points="' + starPoints(151, 72, 15, 8.5) + '" fill="#e9b44c"/>' +
        '<polygon points="' + starPoints(169, 72, 15, 8.5) + '" fill="#e9b44c"/>' +
        '<circle cx="151" cy="72" r="6.5" fill="#141c28"/><circle cx="169" cy="72" r="6.5" fill="#141c28"/>' +
        '<path d="M157 70h6" stroke="#c98a12" stroke-width="3" stroke-linecap="round"/>';
      case 'visor': return '<path d="M136 62q24-7 48 0l-2 17q-22 8-44 0z" fill="#12303a"/>' +
        '<path d="M140 66q20-5 40 0l-1 10q-19 6-38 0z" fill="#2dd4bf"/>' +
        '<path d="M145 75l6-6 5 3 7-7 5 4 7-5" fill="none" stroke="#052019" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<circle cx="186" cy="64" r="3.4" fill="#2dd4bf"/>';
      default: return '';
    }
  }

  var SKIN = '#6f452a', SKIN_SHADE = '#57331e', SKIN_LIGHT = '#86582f', HAIR = '#17110d';
  var svgSeq = 0;

  /* Slim dark jeans. Left leg straight and weight bearing, right knee
     soft with the ankle a little wider. Knees at y=394, ankles y=488. */
  function legArt() {
    return '<path d="M121 256h78q2 44 0 86-1 30 1 56 3 46 9 90l-24 2q-7-44-12-90-5-52-12-104' +
      '-1 52-2 98-1 46-2 96l-24 0q-3-48-7-94-4-48-5-96 0-24 0-44z" fill="#2c3850"/>' +
      '<path d="M160 256h39q2 44 0 86-1 30 1 56 3 46 9 90l-13 1q-8-88-14-168-4-40-10-76z" fill="rgba(10,14,24,.28)"/>' +
      '<path d="M161 296q-2 50-3 100-1 46-2 92" stroke="rgba(10,14,24,.5)" stroke-width="3" fill="none"/>' +
      '<path d="M173 400q6 44 12 88" stroke="rgba(10,14,24,.35)" stroke-width="3" fill="none"/>' +
      /* waistband, fly, pockets, stitching */
      '<rect x="121" y="256" width="78" height="12" fill="#24304a"/>' +
      '<path d="M160 268v26q0 6-6 7" stroke="#1c2639" stroke-width="3" fill="none"/>' +
      '<circle cx="160" cy="262" r="3" fill="#c8a45c"/>' +
      '<g fill="none" stroke="rgba(201,141,78,.55)" stroke-width="1.8" stroke-dasharray="4 3.4">' +
      '<path d="M124 270q14 2 18 16M196 270q-14 2-18 16M127 300q2 90 7 182M197 306q0 86 8 176"/></g>' +
      /* creases at the hips and behind the knees */
      '<g fill="none" stroke="rgba(180,195,220,.28)" stroke-width="2.6" stroke-linecap="round">' +
      '<path d="M132 300q10 8 22 9M188 302q-9 7-20 8M134 398q10 5 20 4M178 396q9 5 18 3M136 470q9 4 18 3"/></g>' +
      '<path d="M132 476h25l0 14h-24zM184 476l25-2 2 14-25 2z" fill="#24304a"/>';
  }

  /* Hands: wrist, palm and fingers, thumb on the inner side. Left wrist
     y=284, fingertips y=322; right wrist y=278, fingertips y=315. */
  function handArt() {
    return '<path d="M100 282q-2 14-1 26 0 9 4 13 3 3 6 0 2 2 4 0 3-2 3-9l1-13q5 2 6-3 1-7-6-12l-3-2z" fill="' + SKIN + '"/>' +
      '<path d="M222 276q3 13 2 25 0 9-4 13-3 3-6 0-2 2-4 0-3-2-3-9l-1-12q-5 2-6-3-1-7 6-12l3-2z" fill="' + SKIN + '"/>' +
      '<g stroke="' + SKIN_SHADE + '" stroke-width="1.7" stroke-linecap="round" fill="none" opacity=".8">' +
      '<path d="M105 302v16M110 302v15M218 296v15M213 296v14"/></g>';
  }

  /* Arms hang from the shoulder tips. Elbows at y=214, level with the
     waist. Short sleeves end mid upper arm; long sleeves follow the bend
     to the wrist. Sleeves are shapes, not thick strokes, so they taper. */
  function armArt(top, id) {
    var skin =
      '<path d="M97 176q-5 20-5 40 1 26 7 68l15 2q-4-38-4-72 0-20 5-36z" fill="' + SKIN + '"/>' +
      '<path d="M224 176q6 18 7 38 0 24-8 64l-15-2q6-34 6-66 0-18-6-32z" fill="' + SKIN + '"/>' +
      '<path d="M110 214q1 36 4 70l-7-1q-3-36-3-69zM214 210q0 34-6 66l7 1q5-32 5-67z" fill="rgba(60,32,14,.20)"/>' +
      '<path d="M93 212q8 5 17 4M214 208q8 3 17 1" stroke="' + SKIN_SHADE + '" stroke-width="2.4" fill="none" opacity=".7"/>';
    var sleeve;
    if (top.short) {
      sleeve =
        '<path d="M131 124q-21-2-29 10-6 12-7 28-1 12 0 24l26 6q2-22 6-42 2-12 6-22z" fill="' + top.sleeve + '"/>' +
        '<path d="M189 124q21-2 29 10 6 12 7 28 1 12 0 24l-26 6q-2-22-6-42-2-12-6-22z" fill="' + top.sleeve + '"/>' +
        '<path d="M93 176l26 6-1 7-26-6zM227 176l-26 6 1 7 26-6z" fill="' + top.dark + '"/>';
      if (id === 'jersey') {
        sleeve += '<path d="M93 168l26 6 0 6-26-6zM227 168l-26 6 0 6 26-6z" fill="#e9b44c"/>';
      }
    } else {
      var sd = top.sleeveDark || top.dark;
      sleeve =
        '<path d="M127 128q-20-4-27 9-7 16-8 40-1 30 2 58 2 28 6 54l17 2q-5-38-6-74 0-26 5-48 4-20 12-36z" fill="' + top.sleeve + '"/>' +
        '<path d="M193 128q20-4 27 9 7 16 8 38 1 28-1 54-2 26-6 52l-17-2q7-36 7-70 0-24-6-44-4-18-13-32z" fill="' + top.sleeve + '"/>' +
        /* inner shading and the crease inside each elbow */
        '<path d="M110 212q1 38 6 74l-8-1q-4-38-4-73zM212 204q0 36-7 70l8 1q6-36 6-71z" fill="rgba(15,15,20,.18)"/>' +
        '<g stroke="rgba(15,15,20,.24)" stroke-width="2.8" fill="none" stroke-linecap="round">' +
        '<path d="M94 208q9 6 17 5M96 222q8 5 15 4M211 202q9 4 17 2M212 216q8 4 15 2M112 122q-9 28-10 62M208 122q9 28 10 60"/></g>' +
        '<path d="M98 270l17 2 1 14-17-2zM224 262l-17-2-2 14 17 2z" fill="' + sd + '"/>';
      if (id === 'varsity') {
        sleeve += '<path d="M98 262l17 2 1 6-17-2zM225 254l-17-2-1 6 17 2z" fill="#c4552e"/>';
      }
      if (id === 'sweater') {
        sleeve += '<path d="M92 176l20 4-1 12-20-4zM228 174l-20 2 2 12 19-2z" fill="#0f766e"/>' +
          '<path d="M91 196l20 3 0 6-20-3zM229 192l-19 2 0 6 19-2z" fill="#c4552e"/>';
      }
      if (id === 'denim') {
        sleeve += '<g fill="#c8a45c"><circle cx="108" cy="276" r="2.6"/><circle cx="214" cy="268" r="2.6"/></g>';
      }
    }
    return (top.short ? skin : '') + sleeve + handArt();
  }

  /* Neck, then a head with a jaw rather than a circle: crown y=34, brow
     y=64, eyes y=71, nose y=84, mouth y=91, chin y=100. Short cropped
     hair, a light shadow of facial hair, small natural features. */
  function neckArt() {
    return '<path d="M149 92h22l1 24q14 2 22 8l-6 8q-28-10-56 0l-6-8q8-6 22-8z" fill="' + SKIN + '"/>' +
      '<path d="M149 94h22l0 9q-11 6-22 0z" fill="' + SKIN_SHADE + '"/>' +
      '<path d="M166 100l6 2 1 16q-4 2-8 2z" fill="rgba(60,32,14,.28)"/>';
  }
  function headArt() {
    return '<ellipse cx="138" cy="74" rx="3.4" ry="6" fill="' + SKIN + '"/>' +
      '<ellipse cx="182" cy="74" rx="3.4" ry="6" fill="' + SKIN + '"/>' +
      '<path d="M139 58q0-24 21-25 21 1 21 25 0 16-4 27-4 10-10 12-4 3-7 3t-7-3q-6-2-10-12-4-11-4-27z" fill="' + SKIN + '"/>' +
      '<path d="M168 36q13 5 13 22 0 16-4 27-3 9-8 13 4-20 4-38 0-14-5-24z" fill="rgba(60,32,14,.22)"/>' +
      '<ellipse cx="150" cy="78" rx="6" ry="9" fill="' + SKIN_LIGHT + '" opacity=".35"/>' +
      /* light facial hair along the jaw and upper lip */
      '<path d="M143 80q2 11 8 16 4 3 9 3t9-3q6-5 8-16-3 10-8 14-4 3-9 3t-9-3q-5-4-8-14z" fill="rgba(23,17,13,.34)"/>' +
      '<path d="M153 87q7-3 14 0-3 3-7 3t-7-3z" fill="rgba(23,17,13,.20)"/>' +
      /* short cropped hair with a natural hairline */
      '<path d="M139 62q-1-28 21-29 22 1 21 29l-3 2q0-11-3-16-15-6-30 0-3 5-3 16z" fill="' + HAIR + '"/>' +
      '<path d="M146 40q12-6 26-2" stroke="rgba(255,235,210,.16)" stroke-width="4" fill="none" stroke-linecap="round"/>' +
      /* brows, eyes, nose, mouth */
      '<g stroke="' + HAIR + '" stroke-width="2.8" stroke-linecap="round" fill="none">' +
      '<path d="M145 65q6-3 12-1M163 64q6-2 12 1"/></g>' +
      '<g><path d="M146 71q5-3.4 10 0-5 3.2-10 0z" fill="#f1e7da"/>' +
      '<path d="M164 71q5-3.4 10 0-5 3.2-10 0z" fill="#f1e7da"/>' +
      '<circle cx="151" cy="71" r="2.6" fill="#1d130c"/><circle cx="169" cy="71" r="2.6" fill="#1d130c"/>' +
      '<circle cx="152" cy="70" r=".8" fill="#fff"/><circle cx="170" cy="70" r=".8" fill="#fff"/>' +
      '<path d="M146 71q5-3.6 10 0M164 71q5-3.6 10 0" stroke="#2a1a10" stroke-width="1.7" fill="none"/></g>' +
      '<path d="M161 72q2 7 1 11" stroke="rgba(60,32,14,.45)" stroke-width="2" fill="none" stroke-linecap="round"/>' +
      '<path d="M155 84q5 3 10 0" stroke="' + SKIN_SHADE + '" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
      '<g fill="#3d2413"><ellipse cx="157" cy="83.5" rx="1.5" ry="1.1"/><ellipse cx="163" cy="83.5" rx="1.5" ry="1.1"/></g>' +
      '<path d="M152 91q8 4 16 0-3 5-8 5t-8-5z" fill="#5a3423"/>' +
      '<path d="M152 91q8 3.4 16 0" stroke="#38200f" stroke-width="1.8" fill="none" stroke-linecap="round"/>';
  }

  function characterSVG(equipped, label) {
    var eq = Object.assign({}, DEFAULT_EQUIPPED, equipped || {});
    var top = TOP_STYLE[eq.top] || TOP_STYLE.tee;
    var clip = 'torso-' + (++svgSeq);
    return '<svg viewBox="0 0 320 540" role="img" aria-label="' + escapeHtml(label || 'Your character') + '">' +
      '<defs><clipPath id="' + clip + '"><path d="' + TORSO + '"/></clipPath></defs>' +
      backgroundArt(eq.background) +
      '<ellipse cx="162" cy="514" rx="74" ry="9" fill="rgba(20,20,25,.20)"/>' +
      '<ellipse cx="162" cy="513" rx="46" ry="6" fill="rgba(20,20,25,.16)"/>' +
      backpackArt(eq.backpack) +
      legArt() +
      shoeArt(eq.shoes) +
      neckArt() +
      (eq.top === 'hoodie'
        ? '<path d="M132 126q-4-24 12-32 8-4 16-4t16 4q16 8 12 32l-10 8h-36z" fill="#b84627"/>' +
          '<path d="M140 122q-2-16 8-22 6-3 12-3t12 3q10 6 8 22l-6 5h-28z" fill="#9c3a1f"/>'
        : '') +
      armArt(top, eq.top) +
      '<path d="' + TORSO + '" fill="' + top.body + '"/>' +
      topDetails(eq.top, clip) +
      strapArt(eq.backpack) +
      headArt() +
      glassesArt(eq.glasses) +
      hatArt(eq.hat) +
      '</svg>';
  }


  if (typeof document === 'undefined') return;   // Node tests stop here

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
