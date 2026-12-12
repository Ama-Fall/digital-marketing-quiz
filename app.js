'use strict';
/* Digital Marketing Study Guide — plain JS, no framework.
   Part 1 is pure logic (save shape, XP/coin economy, shop, backup codes,
   term matching) with no DOM access, so it can be unit tested in Node:
     const DMQ = require('./app.js');
   Part 2 is the browser UI and only runs when a document exists.
   Quiz content comes from data.js:
     window.QUIZ_MODULES   [{id, name}]
     window.QUIZ_QUESTIONS [{id, module, adsManager, q, choices[4], answer, why}]
     window.QUIZ_TERMS     {"lowercase term": {title, def, example}}
     window.QUIZ_WHY_WRONG {questionId: [reason or null, ...]} aligned to
                           choices, null at the correct index */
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
  /* Bump when question choices change order or wording. Saved per-question
     power-up aids store choice indexes, so old aids must not be applied to
     new choices (see sanitizeSave). */
  var QUESTION_DATA_VERSION = 2;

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
    { id: 'bottoms', label: 'Bottoms' },
    { id: 'hat', label: 'Hats' },
    { id: 'glasses', label: 'Glasses' },
    { id: 'shoes', label: 'Shoes' },
    { id: 'backpack', label: 'Bags' },
    { id: 'accessory', label: 'Accessories' },
    { id: 'background', label: 'Backgrounds' },
    { id: 'aura', label: 'Auras and frames' }
  ];

  /* swatches: theme preview colours. flame: [outer, inner]. */
  var CATALOG = [
    // themes (recolour the whole site)
    { id: 'studio', slot: 'theme', name: 'Studio', price: 0, desc: 'The after-hours creator studio. Deep green-black with aqua, coral and marigold.', swatches: ['#0c1512', '#38e1c6', '#ff6a59', '#ffc24b'] },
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
  /* Expansion catalog (Dec 10). Structure informed by game cosmetic
     shops (clear rarity tiers, separate outfit slots, filterable
     catalogs), learning app feedback (instant, readable celebration),
     and streetwear/creator fashion (oversized layers, cargos, statement
     sneakers, utility bags). All names and art are original: no brands,
     logos, loot boxes or real money.
     Economy, from the constants above: a perfect Quick 10 is 141 XP
     (70 coins after exchange), a perfect 47 question Full Course is
     881 XP (440 coins). Common 35-70 coins lands in a session or two,
     Rare 80-160, Epic 170-280, Legendary 290-460 takes repeated study
     but never more than about one perfect full run plus change.
     art: k = template, c = main colour, d = shade, a/b = accents. */
  var MORE_ITEMS = [
    // themes
    { id:'coral-night', slot:'theme', name:'Coral Night', price:85, desc:'Warm near black with coral and cream.', swatches:['#1d1210','#f9e8dd','#ff9a7a','#8fe3d0'] },
    { id:'olive-campaign', slot:'theme', name:'Olive Campaign', price:120, desc:'Olive drafting table, chartreuse and clay.', swatches:['#171a10','#f2eed8','#cde86b','#ff9a7a'] },
    { id:'newsprint', slot:'theme', name:'Cream Newsprint', price:150, desc:'A bright printed poster in daylight.', swatches:['#f4ead6','#fffaf0','#8f2f12','#145c4d'] },
    { id:'cobalt-poster', slot:'theme', name:'Cobalt Poster', price:185, desc:'Deep campaign blue with coral proof marks.', swatches:['#0d1830','#eaf0ff','#8fbcff','#ff9a7a'] },
    { id:'burgundy-press', slot:'theme', name:'Burgundy Press', price:220, desc:'Wine dark press room, cream and mint.', swatches:['#211014','#f9e9e4','#ff9d8a','#8fe3d0'] },
    { id:'neon-billboard', slot:'theme', name:'Neon Billboard', price:330, desc:'Midnight street, electric mint and coral.', swatches:['#0c1414','#eafff6','#4ff0c0','#ff8f70'] },
    // answer effects (fire on a correct answer, previewable in the shop)
    { id:'pixel-rain', slot:'effect', name:'Pixel Rain', price:60, desc:'Campaign pixels tumble down the screen.', art:{k:'pixel',c:'#c9f16f',a:'#ff7a52',b:'#86bdff'} },
    { id:'poster-pop', slot:'effect', name:'Poster Pop', price:70, desc:'Big poster colour blocks burst outward.', art:{k:'poster',c:'#ff7a52',a:'#c9f16f',b:'#f8f1e3'} },
    { id:'xp-fountain', slot:'effect', name:'XP Fountain', price:95, desc:'Your XP pops up and floats away.', art:{k:'xp',c:'#c9f16f',a:'#f4c95d',b:'#86bdff'} },
    { id:'chart-climb', slot:'effect', name:'Chart Climb', price:115, desc:'Results bars climb with a trend line.', art:{k:'chart',c:'#c9f16f',a:'#86bdff',b:'#ff7a52'} },
    { id:'click-burst', slot:'effect', name:'Click Burst', price:135, desc:'A burst of little click cursors.', art:{k:'click',c:'#f8f1e3',a:'#ff7a52',b:'#c9f16f'} },
    { id:'ringwave', slot:'effect', name:'Ringwave', price:155, desc:'Clean shockwave rings from the answer.', art:{k:'ring',c:'#86bdff',a:'#c9f16f',b:'#f8f1e3'} },
    { id:'comet-trails', slot:'effect', name:'Comet Trails', price:185, desc:'Fast comets streak across the top.', art:{k:'comet',c:'#8fd8ff',a:'#f8f1e3',b:'#c9f16f'} },
    { id:'neon-trails', slot:'effect', name:'Neon Light Trails', price:205, desc:'Mint and coral light ribbons sweep by.', art:{k:'neon',c:'#4ff0c0',a:'#ff7a52',b:'#86bdff'} },
    { id:'streak-blaze', slot:'effect', name:'Streak Blaze', price:225, desc:'Flames rise higher the longer your streak.', art:{k:'blaze',c:'#ff7a52',a:'#f4c95d',b:'#d9481f'} },
    { id:'camera-flash', slot:'effect', name:'Camera Flash', price:245, desc:'A soft studio flash and shutter sparks.', art:{k:'flash',c:'#f8f1e3',a:'#86bdff',b:'#f4c95d'} },
    { id:'lightning-launch', slot:'effect', name:'Lightning Launch', price:270, desc:'Launch day bolts crackle around the answer.', art:{k:'bolt',c:'#f4c95d',a:'#c9f16f',b:'#86bdff'} },
    { id:'spotlight-pulse', slot:'effect', name:'Spotlight Pulse', price:310, desc:'A premiere spotlight pulses, then fades.', art:{k:'spot',c:'#f4c95d',a:'#f8f1e3',b:'#ff7a52'} },
    { id:'grand-premiere', slot:'effect', name:'Grand Premiere', price:430, desc:'Stars, ribbons, rings and coins all at once.', art:{k:'grand',c:'#f4c95d',a:'#ff7a52',b:'#4ff0c0'} },
    // streak flames
    { id:'flame-lime', slot:'flame', name:'Chartreuse Flame', price:55, desc:'Poster green fire.', flame:['#6f9c12','#c9f16f'] },
    { id:'flame-crimson', slot:'flame', name:'Crimson Flame', price:85, desc:'Deep red, all business.', flame:['#9c1c2e','#ff8f70'] },
    { id:'flame-teal', slot:'flame', name:'Teal Flame', price:120, desc:'Cool studio teal.', flame:['#0b6b66','#4ff0c0'] },
    { id:'flame-magenta', slot:'flame', name:'Magenta Flame', price:175, desc:'Billboard pink heat.', flame:['#a1165e','#ff8fc7'] },
    { id:'flame-sunset', slot:'flame', name:'Sunset Flame', price:230, desc:'Coral outside, gold at the core.', flame:['#d9481f','#ffd166','#ff8fc7'] },
    { id:'flame-whitehot', slot:'flame', name:'White Hot Flame', price:320, desc:'Almost too bright to look at.', flame:['#d8b46a','#fff6da'] },
    { id:'flame-prism', slot:'flame', name:'Prism Flame', price:390, desc:'Blue, mint and coral in one flame.', flame:['#2470c8','#4ff0c0','#ff7a52'] },
    // tops
    { id:'headline-tee', slot:'top', name:'Headline Tee', price:40, desc:'Cream tee with rising bars.', art:{k:'tee',c:'#efe3cd',d:'#d3bd94',a:'#d9481f',b:'#145c4d',short:1,emblem:'bars'} },
    { id:'olive-crew', slot:'top', name:'Olive Crewneck', price:55, desc:'Heavy olive fleece, small chart stitch.', art:{k:'crew',c:'#5c6636',d:'#454e27',a:'#c9f16f'} },
    { id:'rugby', slot:'top', name:'Striped Rugby', price:70, desc:'Cream and cobalt rugby stripes.', art:{k:'rugby',c:'#efe3cd',d:'#d3bd94',a:'#24508c'} },
    { id:'flannel', slot:'top', name:'Checker Flannel', price:95, desc:'Rust plaid overshirt with buttons.', art:{k:'flannel',c:'#9c4a2a',d:'#78371d',a:'#3a2a22',b:'#e8c9a0'} },
    { id:'track-jacket', slot:'top', name:'Track Jacket', price:115, desc:'Cobalt track top with cream stripes.', art:{k:'track',c:'#24508c',d:'#183863',a:'#f0e2c8'} },
    { id:'windbreaker', slot:'top', name:'Colourblock Windbreaker', price:135, desc:'Teal, coral and cream panels.', art:{k:'wind',c:'#0f766e',d:'#0a554f',a:'#ff7a52',b:'#efe3cd'} },
    { id:'bomber', slot:'top', name:'Midnight Bomber', price:155, desc:'Dark bomber, ribbed hem, brass zip.', art:{k:'bomber',c:'#262a33',d:'#191c22',a:'#d9a441'} },
    { id:'utility-overshirt', slot:'top', name:'Utility Overshirt', price:160, desc:'Sand overshirt with four patch pockets.', art:{k:'utility',c:'#c2a273',d:'#a08152',a:'#6d4c33'} },
    { id:'black-denim', slot:'top', name:'Midnight Denim', price:175, desc:'Black denim over a chartreuse tee.', art:{k:'denim2',c:'#2b2f38',d:'#1d2027',a:'#c9f16f'} },
    { id:'colour-hoodie', slot:'top', name:'Split Hoodie', price:185, desc:'Half cobalt, half cream, coral hood.', art:{k:'hoodie2',c:'#24508c',d:'#183863',a:'#efe3cd',b:'#ff7a52'} },
    { id:'puffer', slot:'top', name:'Coral Puffer', price:200, desc:'Big quilted puffer for cold shoot days.', art:{k:'puffer',c:'#d95d38',d:'#b2431f',a:'#2b211c'} },
    { id:'cable-knit', slot:'top', name:'Cable Knit', price:215, desc:'Burgundy cable knit with a roll neck.', art:{k:'knit',c:'#6e2430',d:'#541a24',a:'#e8c9a0'} },
    { id:'bowling', slot:'top', name:'Studio Bowling Shirt', price:230, desc:'Mint and charcoal studio panels.', art:{k:'bowling',c:'#7fc9b4',d:'#5da58f',a:'#262a33',short:1} },
    { id:'long-coat', slot:'top', name:'Long Campaign Coat', price:265, desc:'Charcoal coat that falls past the hips.', art:{k:'coat',c:'#33302b',d:'#23211d',a:'#c9f16f'} },
    { id:'reflective-jacket', slot:'top', name:'Reflective Night Jacket', price:280, desc:'Black shell, silver bands that catch light.', art:{k:'reflect',c:'#20242c',d:'#15181e',a:'#dfe8f2',b:'#4ff0c0'} },
    { id:'poster-jacket', slot:'top', name:'Poster Jacket', price:350, desc:'Chartreuse, coral and blue, like the site.', art:{k:'poster',c:'#2b2822',d:'#1d1a16',a:'#c9f16f',b:'#ff7a52'} },
    { id:'launch-jacket', slot:'top', name:'Launch Night Jacket', price:430, desc:'Cream sleeves, star chest, number 47.', art:{k:'launch',c:'#1d2c4e',s:'#efe3cd',d:'#14203a',sleeveDark:'#cfbd97',a:'#f4c95d',b:'#ff7a52'} },
    // bottoms (new slot; the original jeans are the free default)
    { id:'indigo-jeans', slot:'bottoms', name:'Indigo Jeans', price:0, desc:'The original slim dark jeans.', art:{k:'jeans',c:'#2c3850',d:'#24304a'} },
    { id:'khaki-chinos', slot:'bottoms', name:'Khaki Chinos', price:45, desc:'Clean chinos for client days.', art:{k:'chinos',c:'#c2a273',d:'#a08152'} },
    { id:'black-jeans', slot:'bottoms', name:'Black Jeans', price:60, desc:'Washed black denim.', art:{k:'jeans',c:'#2b2f38',d:'#1f222a',a:'#8b93a3'} },
    { id:'olive-cargos', slot:'bottoms', name:'Olive Cargos', price:70, desc:'Six pockets, shoot day ready.', art:{k:'cargo',c:'#5c6636',d:'#454e27'} },
    { id:'track-pants', slot:'bottoms', name:'Track Pants', price:90, desc:'Cobalt with cream side stripes.', art:{k:'track',c:'#24508c',d:'#183863',a:'#f0e2c8'} },
    { id:'wide-denim', slot:'bottoms', name:'Wide Denim', price:115, desc:'Relaxed wide leg denim.', art:{k:'jeans',c:'#3d6390',d:'#2e4e73',wide:1} },
    { id:'cream-trousers', slot:'bottoms', name:'Cream Trousers', price:125, desc:'Pressed cream trousers with a crease.', art:{k:'chinos',c:'#e6d7ba',d:'#c9b48d',crease:1} },
    { id:'camo-cargos', slot:'bottoms', name:'Camo Cargos', price:155, desc:'Olive camo, big bellows pockets.', art:{k:'camo',c:'#5c6636',d:'#454e27',a:'#33401f',b:'#8a945f'} },
    { id:'checker-trousers', slot:'bottoms', name:'Checker Trousers', price:185, desc:'Charcoal and cream checks.', art:{k:'checker',c:'#33302b',d:'#23211d',a:'#e6d7ba'} },
    { id:'pinstripe', slot:'bottoms', name:'Pinstripe Trousers', price:200, desc:'Boardroom pinstripes, street fit.', art:{k:'pinstripe',c:'#262a33',d:'#191c22',a:'#aeb9cc'} },
    { id:'patchwork', slot:'bottoms', name:'Patchwork Denim', price:230, desc:'Three denims stitched into one pair.', art:{k:'patch',c:'#3d6390',d:'#2e4e73',a:'#7fa3c9',b:'#24365c'} },
    { id:'reflective-joggers', slot:'bottoms', name:'Reflective Joggers', price:260, desc:'Black joggers, silver night bands.', art:{k:'reflect',c:'#20242c',d:'#15181e',a:'#dfe8f2',jogger:1} },
    { id:'poster-pants', slot:'bottoms', name:'Poster Panel Pants', price:320, desc:'One coral leg panel, one chartreuse.', art:{k:'poster',c:'#2b2822',d:'#1d1a16',a:'#ff7a52',b:'#c9f16f'} },
    { id:'launch-cargos', slot:'bottoms', name:'Launch Cargos', price:380, desc:'Navy cargos with gold hardware and stars.', art:{k:'cargo',c:'#1d2c4e',d:'#14203a',a:'#f4c95d',stars:1} },
    // hats
    { id:'headband', slot:'hat', name:'Headband', price:35, desc:'Chartreuse band, tied at the side.', art:{k:'band',c:'#a8d63f',d:'#7fa324'} },
    { id:'flat-cap', slot:'hat', name:'Flat Cap', price:55, desc:'Tweed flat cap, short brim.', art:{k:'flat',c:'#6d5a43',d:'#52432f'} },
    { id:'coral-cap', slot:'hat', name:'Coral Cap', price:60, desc:'Coral cap with a cream cursor.', art:{k:'cap2',c:'#d95d38',d:'#b2431f',a:'#efe3cd'} },
    { id:'striped-beanie', slot:'hat', name:'Striped Beanie', price:85, desc:'Cobalt and cream stripes.', art:{k:'beanie2',c:'#24508c',d:'#183863',a:'#efe3cd'} },
    { id:'beret', slot:'hat', name:'Beret', price:125, desc:'Burgundy beret, slight tilt.', art:{k:'beret',c:'#6e2430',d:'#541a24'} },
    { id:'fedora', slot:'hat', name:'Fedora', price:150, desc:'Charcoal fedora, coral band.', art:{k:'fedora',c:'#33302b',d:'#23211d',a:'#ff7a52'} },
    { id:'utility-bucket', slot:'hat', name:'Utility Bucket', price:180, desc:'Olive bucket with a chin cord.', art:{k:'bucket2',c:'#5c6636',d:'#454e27',a:'#2b211c'} },
    { id:'reflective-cap', slot:'hat', name:'Reflective Cap', price:250, desc:'Black cap, silver reflective panels.', art:{k:'cap2',c:'#20242c',d:'#15181e',a:'#dfe8f2'} },
    { id:'premiere-crown', slot:'hat', name:'Premiere Crown', price:400, desc:'Tall crown with mint and coral stones.', art:{k:'crown2',c:'#e9b44c',d:'#c98a12',a:'#4ff0c0',b:'#ff7a52'} },
    // glasses
    { id:'square-frames', slot:'glasses', name:'Square Frames', price:50, desc:'Bold charcoal squares.', art:{k:'square',c:'#262a33'} },
    { id:'tortoise', slot:'glasses', name:'Tortoise Frames', price:90, desc:'Warm tortoise rounds.', art:{k:'round2',c:'#8a5a2b',a:'#5a3a17'} },
    { id:'bluelight', slot:'glasses', name:'Screen Glasses', price:110, desc:'Clear frames with a blue sheen.', art:{k:'square',c:'#9db8cc',a:'rgba(134,189,255,.35)'} },
    { id:'aviators', slot:'glasses', name:'Aviators', price:150, desc:'Gold wire, green lenses.', art:{k:'aviator',c:'#d9a441',a:'#1d4a3a'} },
    { id:'geometric', slot:'glasses', name:'Geometric Frames', price:195, desc:'Hexagon frames in coral wire.', art:{k:'hex',c:'#d95d38'} },
    { id:'shields', slot:'glasses', name:'Reflective Shields', price:240, desc:'One piece mirror shield.', art:{k:'shield',c:'#86bdff',a:'#4ff0c0'} },
    { id:'poster-frames', slot:'glasses', name:'Poster Frames', price:320, desc:'Chartreuse one side, coral the other.', art:{k:'poster',c:'#a8d63f',a:'#ff7a52'} },
    // shoes
    { id:'canvas-shoes', slot:'shoes', name:'Canvas Shoes', price:40, desc:'Olive canvas, cream sole.', art:{k:'canvas',c:'#5c6636',a:'#f0e2c8'} },
    { id:'teal-runners', slot:'shoes', name:'Teal Runners', price:65, desc:'Teal knit with a coral flash.', art:{k:'runner',c:'#0f766e',a:'#ff7a52'} },
    { id:'chunky', slot:'shoes', name:'Chunky Sneakers', price:95, desc:'Cream and grey, serious sole.', art:{k:'chunky',c:'#e6d7ba',a:'#8b93a3',b:'#33302b'} },
    { id:'retro-runners', slot:'shoes', name:'Retro Runners', price:120, desc:'Suede cobalt, gum sole.', art:{k:'runner',c:'#24508c',a:'#efe3cd',sole:'#b07e4a'} },
    { id:'skate', slot:'shoes', name:'Skate Shoes', price:135, desc:'Padded black skate shoes.', art:{k:'skate',c:'#262a33',a:'#f0e2c8'} },
    { id:'suede-boots', slot:'shoes', name:'Suede Boots', price:160, desc:'Burgundy suede, crepe sole.', art:{k:'boot',c:'#6e2430',a:'#e6d7ba'} },
    { id:'colour-kicks', slot:'shoes', name:'Colourblock Kicks', price:185, desc:'Coral, cobalt and cream panels.', art:{k:'colour',c:'#d95d38',a:'#24508c',b:'#efe3cd'} },
    { id:'reflective-kicks', slot:'shoes', name:'Reflective Kicks', price:220, desc:'Black with silver night flashes.', art:{k:'runner',c:'#20242c',a:'#dfe8f2'} },
    { id:'high-shine', slot:'shoes', name:'High Shine High Tops', price:260, desc:'Patent burgundy high tops.', art:{k:'high',c:'#6e2430',a:'#f4c95d'} },
    { id:'lightning-kicks', slot:'shoes', name:'Lightning Kicks', price:330, desc:'Midnight shoes, gold bolts.', art:{k:'bolt',c:'#1d2c4e',a:'#f4c95d'} },
    { id:'premiere-kicks', slot:'shoes', name:'Premiere Kicks', price:410, desc:'Cream, coral and mint, star studded.', art:{k:'star',c:'#efe3cd',a:'#ff7a52',b:'#0f766e'} },
    // bags
    { id:'tote', slot:'backpack', name:'Canvas Tote', price:45, desc:'Cream tote with rising bars.', art:{k:'tote',c:'#e6d7ba',d:'#c9b48d',a:'#d9481f'} },
    { id:'crossbody', slot:'backpack', name:'Crossbody Bag', price:80, desc:'Small olive crossbody for shoot days.', art:{k:'cross',c:'#5c6636',d:'#454e27',a:'#2b211c'} },
    { id:'camera-bag', slot:'backpack', name:'Camera Bag', price:120, desc:'Padded charcoal bag, coral flap.', art:{k:'camera',c:'#33302b',d:'#23211d',a:'#ff7a52'} },
    { id:'duffel', slot:'backpack', name:'Gym Duffel', price:140, desc:'Cobalt duffel at your side.', art:{k:'duffel',c:'#24508c',d:'#183863',a:'#f0e2c8'} },
    { id:'denim-pack', slot:'backpack', name:'Denim Pack', price:160, desc:'Denim pack with tan straps.', art:{k:'pack',c:'#3d6390',d:'#2e4e73',a:'#c8a45c'} },
    { id:'reflective-pack', slot:'backpack', name:'Reflective Pack', price:200, desc:'Black pack, silver bands.', art:{k:'pack',c:'#20242c',d:'#15181e',a:'#dfe8f2'} },
    { id:'poster-pack', slot:'backpack', name:'Poster Pack', price:240, desc:'Split coral and chartreuse panels.', art:{k:'posterpack',c:'#ff7a52',d:'#2b2822',a:'#c9f16f'} },
    { id:'hard-case', slot:'backpack', name:'Creator Hard Case', price:280, desc:'Ribbed case for camera gear.', art:{k:'case',c:'#262a33',d:'#191c22',a:'#4ff0c0'} },
    { id:'launch-pack', slot:'backpack', name:'Launch Pack', price:370, desc:'Navy pack, gold stars, coral roll top.', art:{k:'pack',c:'#1d2c4e',d:'#14203a',a:'#f4c95d',stars:1} },
    // accessories (new slot)
    { id:'accessory-none', slot:'accessory', name:'No Accessory', price:0, desc:'Keep it clean.' },
    { id:'watch', slot:'accessory', name:'Studio Watch', price:50, desc:'Dark watch, chartreuse hands.', art:{k:'watch',c:'#262a33',a:'#c9f16f'} },
    { id:'bracelets', slot:'accessory', name:'Bracelet Set', price:60, desc:'Coral, cream and teal bands.', art:{k:'brace',c:'#ff7a52',a:'#efe3cd',b:'#0f766e'} },
    { id:'lanyard', slot:'accessory', name:'Crew Lanyard', price:70, desc:'Event crew badge on a cobalt strap.', art:{k:'lanyard',c:'#24508c',a:'#efe3cd',b:'#d9481f'} },
    { id:'scarf', slot:'accessory', name:'Striped Scarf', price:90, desc:'Cream scarf, coral ends.', art:{k:'scarf',c:'#e6d7ba',a:'#d95d38'} },
    { id:'pin-set', slot:'accessory', name:'Pin Set', price:105, desc:'Bars, cursor and star enamel pins.', art:{k:'pins',c:'#c9f16f',a:'#ff7a52',b:'#86bdff'} },
    { id:'chain', slot:'accessory', name:'Gold Chain', price:130, desc:'A clean gold chain.', art:{k:'chain',c:'#e9b44c'} },
    { id:'belt-bag', slot:'accessory', name:'Belt Bag', price:150, desc:'Black belt bag, mint zip.', art:{k:'beltbag',c:'#20242c',a:'#4ff0c0'} },
    { id:'camera', slot:'accessory', name:'Creator Camera', price:190, desc:'Camera on a strap, ready to film.', art:{k:'camera',c:'#262a33',a:'#86bdff',b:'#ff7a52'} },
    { id:'headphones', slot:'accessory', name:'Headphones', price:215, desc:'Around the neck between takes.', art:{k:'phones',c:'#262a33',a:'#ff7a52'} },
    { id:'cursor-pendant', slot:'accessory', name:'Cursor Pendant', price:270, desc:'Gold click cursor on a chain.', art:{k:'pendant',c:'#e9b44c',a:'#ff7a52'} },
    { id:'medallion', slot:'accessory', name:'Spotlight Medallion', price:360, desc:'Big star medallion for launch night.', art:{k:'medal',c:'#e9b44c',a:'#0f766e'} },
    // backgrounds
    { id:'bg-billboard', slot:'background', name:'Billboard Street', price:95, desc:'Your campaign, twenty feet tall.', art:{k:'billboard'} },
    { id:'bg-rooftop', slot:'background', name:'Rooftop Dusk', price:135, desc:'Water tower, string lights, skyline.', art:{k:'rooftop'} },
    { id:'bg-library', slot:'background', name:'Library', price:160, desc:'Tall shelves and a warm lamp.', art:{k:'library'} },
    { id:'bg-beach', slot:'background', name:'Beach Shoot', price:180, desc:'Sea, sand and a striped umbrella.', art:{k:'beach'} },
    { id:'bg-subway', slot:'background', name:'Subway Platform', price:205, desc:'Tiles, poster frames and a train.', art:{k:'subway'} },
    { id:'bg-stadium', slot:'background', name:'Stadium Lights', price:240, desc:'Floodlights over a green pitch.', art:{k:'stadium'} },
    { id:'bg-neon', slot:'background', name:'Neon Studio', price:275, desc:'Dark studio, mint and coral tubes.', art:{k:'neon'} },
    { id:'bg-gallery', slot:'background', name:'Poster Gallery', price:320, desc:'Framed campaign posters on cream.', art:{k:'gallery'} },
    { id:'bg-premiere', slot:'background', name:'Premiere Marquee', price:440, desc:'Marquee bulbs and a coral carpet.', art:{k:'premiere'} },
    // auras and frames (new slot)
    { id:'aura-none', slot:'aura', name:'No Aura', price:0, desc:'Just the scene.' },
    { id:'aura-frame', slot:'aura', name:'Poster Frame', price:70, desc:'Chartreuse, coral and blue proof strip.', art:{k:'frame'} },
    { id:'aura-halftone', slot:'aura', name:'Halftone Halo', price:120, desc:'Printed dots fading behind you.', art:{k:'halftone'} },
    { id:'aura-sunburst', slot:'aura', name:'Sunburst', price:175, desc:'Warm rays from behind the shoulders.', art:{k:'sunburst'} },
    { id:'aura-film', slot:'aura', name:'Film Strip', price:210, desc:'Film sprockets down both sides.', art:{k:'film'} },
    { id:'aura-ring', slot:'aura', name:'Neon Ring', price:255, desc:'A mint ring light, creator style.', art:{k:'ring'} },
    { id:'aura-spotlight', slot:'aura', name:'Spotlight', price:300, desc:'One beam, centre stage.', art:{k:'spot'} },
    { id:'aura-grand', slot:'aura', name:'Grand Halo', price:410, desc:'Gold rings, stars and poster sparks.', art:{k:'grand'} }
  ];
  CATALOG = CATALOG.concat(MORE_ITEMS);
  /* Rarity is a label, never colour alone. Bands match the prices above
     and the original catalog, whose ids and prices are untouched. */
  function rarityOf(item) {
    if (item.price >= 290) return 'Legendary';
    if (item.price >= 170) return 'Epic';
    if (item.price >= 80) return 'Rare';
    return 'Common';
  }
  CATALOG.forEach(function (it) { it.rarity = rarityOf(it); });
  CATALOG.sort(function (x, y) {
    var sx = SLOTS.map(function (s) { return s.id; }).indexOf(x.slot);
    var sy = SLOTS.map(function (s) { return s.id; }).indexOf(y.slot);
    return sx - sy || x.price - y.price || x.name.localeCompare(y.name);
  });
  var ITEMS = {};
  CATALOG.forEach(function (it) { ITEMS[it.id] = it; });

  var DEFAULT_EQUIPPED = {
    theme: 'studio', effect: 'classic', flame: 'flame-classic', top: 'tee',
    hat: 'hat-none', glasses: 'glasses-none', shoes: 'sneakers',
    backpack: 'backpack-none', background: 'bg-studio',
    bottoms: 'indigo-jeans', accessory: 'accessory-none', aura: 'aura-none'
  };


  /* ================= power-ups =================
     Mechanics adapted from classroom quiz power-up ideas (double points,
     answer elimination, streak protection, second chances and optional
     risk/reward), with original names, text and art. No timers or
     multiplayer effects: this quiz has neither. Power-ups are earned
     deterministically or bought cheaply with study coins. There are no
     random packs, loot boxes or real-money purchases. */
  var POWERUPS = [
    { id:'double-xp', name:'Double XP', short:'2x XP', price:25, desc:'Double XP for your next 3 answered questions.' },
    { id:'round-boost', name:'Campaign Boost', short:'+50% XP', price:35, desc:'50% more XP until you finish a round.' },
    { id:'coin-rush', name:'Coin Rush', short:'+3 coins', price:30, desc:'3 extra coins for every correct answer until you finish a round.' },
    { id:'double-jeopardy', name:'Double Jeopardy', short:'Risk 10', price:15, desc:'Optional: stake 10 coins on one question. Right returns the stake, pays 10 bonus coins and doubles that question XP. Wrong loses only the 10-coin stake.' },
    { id:'fifty-fifty', name:'50/50', short:'50/50', price:18, desc:'Remove exactly two wrong answers from this question.' },
    { id:'eraser', name:'Eraser', short:'Erase 1', price:12, desc:'Remove one wrong answer from this question.' },
    { id:'streak-shield', name:'Streak Shield', short:'Shield', price:20, desc:'Stay armed until a wrong answer. That answer does not break your streak.' },
    { id:'second-chance', name:'Second Chance', short:'Retry', price:22, desc:'Stay armed until a wrong first try, then answer that question again.' },
    { id:'hint', name:'Course Hint', short:'Hint', price:10, desc:'Show the module focus and a relevant course-term definition.' }
  ];
  var POWERUP_ITEMS = {};
  POWERUPS.forEach(function(x){ POWERUP_ITEMS[x.id]=x; });
  var STARTER_POWERUPS = { 'double-xp':2, 'round-boost':1, 'coin-rush':1,
    'double-jeopardy':2, 'fifty-fifty':2, 'eraser':2, 'streak-shield':1,
    'second-chance':1, 'hint':2 };
  function defaultActivePowerups() {
    return { doubleXP:0, roundBoost:false, coinRush:false, shield:false,
      secondChance:false, jeopardyStake:0, aids:{} };
  }
  function grantPowerup(save,id,count) {
    if (!POWERUP_ITEMS[id]) return;
    save.powerups[id] = Math.min(99,(save.powerups[id]||0)+(count||1));
  }

  /* ================= character customization =================
     Who the character is, never something to buy: every option here is
     free, none of it is in the shop catalog, and nothing costs XP or
     coins. These are traits a person picks for themselves (a skin tone,
     a hairstyle, a body, a height), so there is deliberately no race or
     ethnicity button and no trait is locked to any other. The defaults
     are the character this site has always drawn, palette for palette
     and path for path, so a save from before customization existed loads
     looking exactly as it did: tone 6 is the original skin, the fade is
     the original hair, facial hair was the light shadow, and the
     original figure is the tall one (crown near the top of the scene),
     so height defaults to 75 of 100 and the scene gains headroom
     above that rather than pushing hats out of the frame.
     Skin palettes carry their own light, highlight, shade, deep and lip
     tones, picked per tone instead of one colour darkened eight ways, so
     light skin keeps warm shadows and deep skin keeps visible modelling
     instead of flattening to near black. */
  var SKIN_TONES = [
    { id: 'tone-1', label: 'Tone 1', base: '#f3d0b3', light: '#f8ddc4', hi: '#fbe9d6', shade: '#e0b28d', deep: '#c08d63', lip: '#b96a5e', lipLine: '#7e4038', lipHi: '#d18a7c' },
    { id: 'tone-2', label: 'Tone 2', base: '#e8b98f', light: '#f0c9a3', hi: '#f6d9ba', shade: '#d19c6e', deep: '#ab7a4e', lip: '#a85a4d', lipLine: '#71362e', lipHi: '#c47a6a' },
    { id: 'tone-3', label: 'Tone 3', base: '#d2945f', light: '#dea878', hi: '#eabd90', shade: '#b97a45', deep: '#91602f', lip: '#9a5040', lipLine: '#63302a', lipHi: '#b06e5a' },
    { id: 'tone-4', label: 'Tone 4', base: '#b0753f', light: '#bc874e', hi: '#ca9a63', shade: '#94602f', deep: '#74481f', lip: '#8a4636', lipLine: '#562a20', lipHi: '#9e6050' },
    { id: 'tone-5', label: 'Tone 5', base: '#8a5830', light: '#98683c', hi: '#a87a4c', shade: '#714521', deep: '#553112', lip: '#74402f', lipLine: '#47241a', lipHi: '#875244' },
    { id: 'tone-6', label: 'Tone 6', base: '#6f452a', light: '#855630', hi: '#96683d', shade: '#57331e', deep: '#3f2413', lip: '#5d3628', lipLine: '#33190e', lipHi: '#7d4d39' },
    { id: 'tone-7', label: 'Tone 7', base: '#54311b', light: '#653e23', hi: '#75502f', shade: '#422410', deep: '#2d1709', lip: '#4f2d20', lipLine: '#271408', lipHi: '#68402e' },
    { id: 'tone-8', label: 'Tone 8', base: '#3b2111', light: '#4a2c17', hi: '#5a3820', shade: '#2e1a0d', deep: '#1d0f06', lip: '#422619', lipLine: '#1c0f08', lipHi: '#573423' }
  ];
  /* One colour list does hair and the hijab, so the control a person
     already picked keeps working when they switch styles. Dyed colours
     keep natural brows; facial hair follows the hair colour. */
  var HAIR_COLORS = [
    { id: 'black', label: 'Black', base: '#17110d', side: '#241a12', hi: '#3a2c1f', strand: '#2e2318', brow: '#1a130d', facial: '#1c130c' },
    { id: 'dark-brown', label: 'Dark brown', base: '#2e1d12', side: '#3d2817', hi: '#54371f', strand: '#472f1b', brow: '#24160c', facial: '#2a1a0f' },
    { id: 'brown', label: 'Brown', base: '#5a3a20', side: '#6d4827', hi: '#845a33', strand: '#75502c', brow: '#3a2513', facial: '#4a2e18' },
    { id: 'auburn', label: 'Auburn', base: '#7a3517', side: '#8f451f', hi: '#a85a2c', strand: '#9c5026', brow: '#4a2410', facial: '#652c13' },
    { id: 'blonde', label: 'Blonde', base: '#c79a4e', side: '#d8ae63', hi: '#e8c67e', strand: '#dcb26a', brow: '#6e5226', facial: '#a87e3e' },
    { id: 'platinum', label: 'Platinum', base: '#d9cdb4', side: '#e6dcc4', hi: '#f2ead6', strand: '#e2d6ba', brow: '#7a6a4e', facial: '#b8a888' },
    { id: 'grey', label: 'Grey', base: '#8b8f92', side: '#9da1a4', hi: '#b8bcbe', strand: '#a6aaad', brow: '#55585a', facial: '#777c7f' },
    { id: 'teal', label: 'Teal', base: '#0f6b63', side: '#14857a', hi: '#1da392', strand: '#189081', brow: '#241a12', facial: '#0d5a52' },
    { id: 'coral', label: 'Coral', base: '#c94a32', side: '#db5c40', hi: '#ee7355', strand: '#e1664a', brow: '#241a12', facial: '#a83c27' }
  ];
  var CHARACTER_OPTIONS = {
    hair: [
      { id: 'fade', label: 'Short fade' }, { id: 'curly', label: 'Curly' },
      { id: 'long', label: 'Long' }, { id: 'braids', label: 'Braids' },
      { id: 'bald', label: 'Bald' }, { id: 'hijab', label: 'Hijab' }
    ],
    body: [
      { id: 'masculine', label: 'Masculine' }, { id: 'feminine', label: 'Feminine' },
      { id: 'neutral', label: 'Neutral' }
    ],
    facialHair: [
      { id: 'none', label: 'None' }, { id: 'stubble', label: 'Light shadow' },
      { id: 'mustache', label: 'Mustache' }, { id: 'goatee', label: 'Goatee' },
      { id: 'short-beard', label: 'Short beard' }, { id: 'full-beard', label: 'Full beard' }
    ]
  };
  /* Height, build and body shape are sliders, 0 to 100 in steps of 5
     (21 stops each), because three pills could not add size. The
     defaults are chosen so the original character is still exact:
     build 50 and shape 50 are the unwarped masculine figure, and
     height 75 is scale 1, the old "taller" (see characterHeightScale),
     with real room above it as well as far more below. Old pill and
     on/off values map to the stop that drew closest to them:
       build  slim 30, average 50, fuller 85
       height shorter 40, average 60, taller 75 (exact)
       facial hair  on/true -> stubble (the original light shadow,
                    path for path), off/false -> none
     Shape did not exist before, so an old save gets 50, natural. */
  var CHARACTER_SLIDERS = {
    height: { min: 0, max: 100, step: 5, label: 'Height', low: 'Shorter', high: 'Taller' },
    build: { min: 0, max: 100, step: 5, label: 'Build', low: 'Slimmer', high: 'Larger' },
    shape: { min: 0, max: 100, step: 5, label: 'Body shape', low: 'Subtle', high: 'Pronounced' }
  };
  var LEGACY_CHARACTER = {
    build: { slim: 30, average: 50, fuller: 85 },
    height: { shorter: 40, average: 60, taller: 75 }
  };
  var DEFAULT_CHARACTER = {
    skin: 'tone-6', hair: 'fade', hairColor: 'black', body: 'masculine',
    build: 50, height: 75, shape: 50, facialHair: 'stubble'
  };
  function characterChoices(key) {
    if (key === 'skin') return SKIN_TONES;
    if (key === 'hairColor') return HAIR_COLORS;
    return CHARACTER_OPTIONS[key] || [];
  }
  /* One slider stop, or null for anything that is not a number, a
     numeric string, or a known old pill. Values snap to the step and
     clamp to the ends, so a hand edited backup cannot draw a giant. */
  function characterSliderValue(key, value) {
    var spec = CHARACTER_SLIDERS[key];
    if (!spec) return null;
    if (typeof value === 'string' && LEGACY_CHARACTER[key] &&
        Object.prototype.hasOwnProperty.call(LEGACY_CHARACTER[key], value))
      value = LEGACY_CHARACTER[key][value];
    if (typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value.trim())) value = Number(value);
    if (typeof value !== 'number' || !isFinite(value)) return null;
    return Math.max(spec.min, Math.min(spec.max, Math.round(value / spec.step) * spec.step));
  }
  function characterSliderLabel(key, value) {
    var v = characterSliderValue(key, value);
    if (v === null) v = DEFAULT_CHARACTER[key];
    if (key === 'height')
      return v <= 20 ? 'Short' : v <= 45 ? 'Shorter' : v <= 65 ? 'Average' :
        v <= 85 ? 'Tall' : 'Very tall';
    if (key === 'build')
      return v <= 20 ? 'Very slim' : v <= 40 ? 'Slim' : v <= 60 ? 'Average' :
        v <= 85 ? 'Fuller' : 'Larger';
    return v <= 20 ? 'Subtle' : v <= 40 ? 'Gentle' : v <= 60 ? 'Natural' :
      v <= 85 ? 'Defined' : 'Pronounced';
  }
  /* Anything unknown (an old save with no character at all, a hand edited
     backup code, a future option this build does not know) falls back
     field by field to the original character, never to a broken one.
     Known old values map forward instead of falling back. */
  function sanitizeCharacter(raw) {
    var c = Object.assign({}, DEFAULT_CHARACTER);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return c;
    ['skin', 'hair', 'hairColor', 'body'].forEach(function (key) {
      if (characterChoices(key).some(function (o) { return o.id === raw[key]; })) c[key] = raw[key];
    });
    Object.keys(CHARACTER_SLIDERS).forEach(function (key) {
      var v = characterSliderValue(key, raw[key]);
      if (v !== null) c[key] = v;
    });
    if (raw.facialHair === true || raw.facialHair === 'on') c.facialHair = 'stubble';
    else if (raw.facialHair === false || raw.facialHair === 'off') c.facialHair = 'none';
    else if (CHARACTER_OPTIONS.facialHair.some(function (o) { return o.id === raw.facialHair; }))
      c.facialHair = raw.facialHair;
    return c;
  }
  /* The only way the UI changes a trait. Free by construction: it touches
     no coins, XP, owned items or progress, and an unknown key or value
     changes nothing. Sliders accept their number (or an old pill name);
     facial hair accepts a style, and the old true/false still works. */
  function setCharacterOption(save, key, value) {
    if (!save || typeof save !== 'object') return false;
    save.character = sanitizeCharacter(save.character);
    if (CHARACTER_SLIDERS[key]) {
      var v = characterSliderValue(key, value);
      if (v === null) return false;
      save.character[key] = v;
      return true;
    }
    if (key === 'facialHair' && (value === true || value === false))
      value = value ? 'stubble' : 'none';
    if (!characterChoices(key).some(function (o) { return o.id === value; })) return false;
    save.character[key] = value;
    return true;
  }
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
      character: Object.assign({}, DEFAULT_CHARACTER),  // free traits, see above
      cardMarks: {},      // flashcard id -> 'known' | 'review'
      cardRewarded: [],   // cards that already paid their one-time XP
      totalAnswered: 0, totalCorrect: 0,
      powerups: Object.assign({}, STARTER_POWERUPS), powerupStarter: true,
      activePowerups: defaultActivePowerups(), roundsCompleted: 0,
      lastDailyRewardDate: null, rewardedRounds: [],
      questionDataVersion: QUESTION_DATA_VERSION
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
    /* Old saves have no inventory: grant the starter set once. A save
       that already has an inventory is preserved exactly, even if empty. */
    if (raw.powerups && typeof raw.powerups === 'object' && !Array.isArray(raw.powerups)) {
      s.powerups = {};
      POWERUPS.forEach(function(x){ s.powerups[x.id]=Math.min(99,int(raw.powerups[x.id])); });
      s.powerupStarter = raw.powerupStarter !== false;
    }
    if (raw.activePowerups && typeof raw.activePowerups === 'object') {
      var a=raw.activePowerups, out=defaultActivePowerups();
      out.doubleXP=Math.min(3,int(a.doubleXP));
      ['roundBoost','coinRush','shield','secondChance'].forEach(function(k){out[k]=a[k]===true;});
      out.jeopardyStake=a.jeopardyStake===10?10:0;
      if (a.aids && typeof a.aids==='object' && !Array.isArray(a.aids)) {
        Object.keys(a.aids).slice(0,60).forEach(function(qid){
          var aid=a.aids[qid]; if(!aid||typeof aid!=='object')return;
          out.aids[String(qid).slice(0,40)]={
            eliminated:Array.isArray(aid.eliminated)?Array.from(new Set(aid.eliminated.map(function(n){return int(n);}))).filter(function(n){return n<8;}).slice(0,3):[],
            hint:aid.hint===true,
            retryChoice:(typeof aid.retryChoice==='number'&&aid.retryChoice>=0&&aid.retryChoice<8)?Math.floor(aid.retryChoice):null
          };
        });
      }
      s.activePowerups=out;
    }
    s.roundsCompleted=int(raw.roundsCompleted);
    s.lastDailyRewardDate=/^\d{4}-\d{2}-\d{2}$/.test(raw.lastDailyRewardDate||'')?raw.lastDailyRewardDate:null;
    s.rewardedRounds=Array.isArray(raw.rewardedRounds)?raw.rewardedRounds.filter(function(x){return typeof x==='string';}).slice(-30):[];
    /* Question choices were rewritten in data version 2. Per-question aids
       (eliminated choices, a Second Chance first try, a shown hint) store
       choice indexes from the old wording, and the quiz session itself is
       never saved, so drop only those in-progress aids. The power-ups they
       spent are refunded; totals, coins, streaks, history, missed ids,
       items, inventory and armed effects (including a Jeopardy stake,
       which simply applies to the next answered question) are untouched. */
    if (int(raw.questionDataVersion) < QUESTION_DATA_VERSION) {
      Object.keys(s.activePowerups.aids).forEach(function (qid) {
        var aid = s.activePowerups.aids[qid];
        if (aid.hint) grantPowerup(s, 'hint', 1);
        if (aid.eliminated.length >= 2) grantPowerup(s, 'fifty-fifty', 1);
        if (aid.eliminated.length === 1 || aid.eliminated.length > 2) grantPowerup(s, 'eraser', 1);
        if (aid.retryChoice !== null) grantPowerup(s, 'second-chance', 1);
      });
      s.activePowerups.aids = {};
    }
    s.questionDataVersion = QUESTION_DATA_VERSION;
    /* Missing on every save from before customization: the original character. */
    s.character = sanitizeCharacter(raw.character);
    /* Missing on every save from before flashcards: no markings yet.
       Unknown card ids are kept (stats only count cards that exist),
       so a card that comes back keeps its marking. */
    s.cardMarks = {};
    if (raw.cardMarks && typeof raw.cardMarks === 'object' && !Array.isArray(raw.cardMarks)) {
      Object.keys(raw.cardMarks).slice(0, 600).forEach(function (id) {
        if (raw.cardMarks[id] === 'known' || raw.cardMarks[id] === 'review')
          s.cardMarks[String(id).slice(0, 80)] = raw.cardMarks[id];
      });
    }
    s.cardRewarded = Array.isArray(raw.cardRewarded)
      ? Array.from(new Set(raw.cardRewarded.filter(function (x) {
          return typeof x === 'string' && x;
        }).map(function (x) { return x.slice(0, 80); }))).slice(0, 600) : [];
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
  function aidFor(save, questionId, create) {
    var key=String(questionId);
    if (!save.activePowerups.aids[key] && create)
      save.activePowerups.aids[key]={eliminated:[],hint:false,retryChoice:null};
    return save.activePowerups.aids[key] || {eliminated:[],hint:false,retryChoice:null};
  }
  function activatePowerup(save, id, question) {
    var item=POWERUP_ITEMS[id], a=save.activePowerups;
    if (!item) return {ok:false,reason:'Unknown power-up.'};
    if (!(save.powerups[id]>0)) return {ok:false,reason:'You do not have one yet.'};
    if (id==='double-xp' && a.doubleXP) return {ok:false,reason:'Already active.'};
    if (id==='round-boost' && a.roundBoost) return {ok:false,reason:'Already active.'};
    if (id==='coin-rush' && a.coinRush) return {ok:false,reason:'Already active.'};
    if (id==='streak-shield' && a.shield) return {ok:false,reason:'Already armed.'};
    if (id==='second-chance' && a.secondChance) return {ok:false,reason:'Already armed.'};
    if (id==='double-jeopardy') {
      if (a.jeopardyStake) return {ok:false,reason:'A stake is already active.'};
      if (save.coins<10) return {ok:false,reason:'Needs 10 coins for the stake.'};
    }
    var aid=question?aidFor(save,question.id,true):null;
    if ((id==='fifty-fifty'||id==='eraser'||id==='hint') && !question)
      return {ok:false,reason:'Use it during a question.'};
    if (id==='hint' && aid.hint) return {ok:false,reason:'Hint already shown.'};
    if (id==='fifty-fifty' && aid.eliminated.length>=2) return {ok:false,reason:'Two wrong answers are already removed.'};
    if (id==='eraser' && aid.eliminated.length>=3) return {ok:false,reason:'No wrong answers left to erase.'};
    save.powerups[id]--;
    if (id==='double-xp') a.doubleXP=3;
    else if (id==='round-boost') a.roundBoost=true;
    else if (id==='coin-rush') a.coinRush=true;
    else if (id==='streak-shield') a.shield=true;
    else if (id==='second-chance') a.secondChance=true;
    else if (id==='double-jeopardy') { save.coins-=10; a.jeopardyStake=10; }
    else if (id==='hint') aid.hint=true;
    else if (id==='fifty-fifty' || id==='eraser') {
      var target=id==='fifty-fifty'?2:aid.eliminated.length+1;
      question.choices.forEach(function(_,i){
        if (aid.eliminated.length<target && i!==question.answer &&
            aid.eliminated.indexOf(i)<0 && aid.retryChoice!==i) aid.eliminated.push(i);
      });
    }
    return {ok:true,item:item,aid:aid};
  }
  function buyPowerup(save,id) {
    var item=POWERUP_ITEMS[id];
    if(!item)return{ok:false,reason:'unknown'};
    if(save.coins<item.price)return{ok:false,reason:'coins',need:item.price-save.coins};
    save.coins-=item.price; grantPowerup(save,id,1);
    return{ok:true,item:item};
  }
  function consumeSecondChance(save,questionId,choice) {
    if(!save.activePowerups.secondChance)return false;
    save.activePowerups.secondChance=false;
    aidFor(save,questionId,true).retryChoice=choice;
    return true;
  }
  function applyAnswer(save, correct, questionId, today) {
    updateDailyStreak(save, today);
    var a=save.activePowerups, bonus=0, base, coins=correct?3:1, drops=[], notes=[];
    if (correct) {
      save.currentStreak += 1;
      save.bestStreak = Math.max(save.bestStreak, save.currentStreak);
      bonus = streakBonus(save.currentStreak);
      base = XP_CORRECT + bonus;
      var milestone={3:5,5:5,10:10,20:10,30:10,40:10}[save.currentStreak]||0;
      coins += milestone;
      if (milestone) notes.push(save.currentStreak+' streak +'+milestone+' coins');
      var drop={5:'fifty-fifty',10:'double-xp',15:'streak-shield',20:'coin-rush',30:'round-boost',40:'second-chance'}[save.currentStreak];
      if (drop) { grantPowerup(save,drop,1); drops.push(drop); }
      if (a.coinRush) { coins+=3; notes.push('Coin Rush +3'); }
      save.totalCorrect += 1;
      save.missedIds = save.missedIds.filter(function (id) { return id !== questionId; });
    } else {
      if (a.shield) { a.shield=false; notes.push('Streak Shield used'); }
      else save.currentStreak = 0;
      base = XP_WRONG;
      if (questionId != null && save.missedIds.indexOf(questionId) < 0) save.missedIds.push(questionId);
    }
    var multiplier=1;
    if (a.roundBoost) multiplier=1.5;
    if (a.doubleXP) multiplier=2;
    if (a.jeopardyStake && correct) multiplier=2;
    var xp=Math.ceil(base*multiplier);
    if (a.doubleXP) a.doubleXP--;
    if (a.jeopardyStake) {
      if (correct) { coins+=20; notes.push('Double Jeopardy won: stake back +10'); }
      else notes.push('Double Jeopardy stake lost');
      a.jeopardyStake=0;
    }
    delete a.aids[String(questionId)];
    save.totalAnswered += 1;
    save.lifetimeXP += xp;
    save.xpBalance += xp;
    save.coins=Math.max(0,save.coins+coins);
    return { xp:xp, baseXP:base, bonus:bonus, streak:save.currentStreak,
      coins:coins, drops:drops, notes:notes, multiplier:multiplier };
  }
  function completeRound(save, opts) {
    opts=opts||{};
    var total=int(opts.total), score=Math.min(total,int(opts.score));
    var today=opts.today||localDateStr(), roundId=String(opts.roundId||'');
    if (!total) return {coins:0,drops:[],already:true};
    if (roundId && save.rewardedRounds.indexOf(roundId)>=0)
      return {coins:0,completion:0,perfect:0,daily:0,drops:[],already:true};
    var completion=Math.min(30,2*total);
    var perfect=(score===total && total>=5)?Math.min(60,3*total):0;
    var daily=save.lastDailyRewardDate===today?0:20;
    var rotation=['hint','eraser','fifty-fifty','double-xp','streak-shield','second-chance','double-jeopardy','coin-rush','round-boost'];
    var drops=[rotation[save.roundsCompleted%rotation.length]];
    if (score/total>=.8) drops.push('eraser');
    if (perfect) { drops.push('double-xp'); drops.push('fifty-fifty'); }
    drops.forEach(function(id){grantPowerup(save,id,1);});
    save.coins+=completion+perfect+daily;
    save.roundsCompleted++;
    if (daily) save.lastDailyRewardDate=today;
    save.activePowerups.roundBoost=false;
    save.activePowerups.coinRush=false;
    if (roundId) { save.rewardedRounds.push(roundId); save.rewardedRounds=save.rewardedRounds.slice(-30); }
    return {coins:completion+perfect+daily,completion:completion,perfect:perfect,
      daily:daily,drops:drops,already:false};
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
      throw new Error('That code is not a Digital Marketing Study Guide backup.');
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
  /* suppressed is an optional set of term keys to leave as plain text,
     for a flashcard front whose answer a definition would give away. */
  function linkTerms(text, terms, matcher, suppressed) {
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
      if (terms[key] && !(suppressed && suppressed[key])) {
        /* Aria label is just the term itself, so screen readers and other
           tools read the sentence normally instead of splicing a question
           into the middle of it. The visible text is the term either way. */
        out += '<button type="button" class="term" data-action="term" data-term="' +
          escapeHtml(key) + '" aria-label="' + escapeHtml(hit) + '">' + escapeHtml(hit) + '</button>';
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

  /* ================= flashcards (pure logic) =================
     Derived at runtime from the course data already on the site, so
     there is no second copy of the content to drift and nothing new is
     invented: one card per question (the question on the front, its
     correct answer and its own explanation on the back, in its module)
     and one per glossary term (the term, then its definition and
     example). Card ids are built from the stable question id or term
     key, so markings survive reordering and future cards. Reward,
     following the Healthcare Core Facts approach: the first time a
     card is ever marked "Know it" it pays 2 XP and no coins, and the
     rewarded list survives a markings reset, so cards cannot be
     farmed and the quiz stays the way to earn the shop. */
  var CARD_XP = 2;
  function buildFlashcards(modules, questions, terms) {
    var names = {};
    (modules || []).forEach(function (m) { names[String(m.id)] = m.name; });
    var cards = (questions || []).filter(function (q) {
      return q && q.id && Array.isArray(q.choices) && q.choices[q.answer];
    }).map(function (q) {
      return { id: 'fc-q-' + q.id, kind: 'question', questionId: q.id,
        category: String(q.module), categoryLabel: names[String(q.module)] || 'Course',
        front: q.q, back: q.choices[q.answer], extra: q.why || '' };
    });
    Object.keys(terms || {}).forEach(function (key) {
      var t = terms[key];
      if (!t || !t.def) return;
      cards.push({ id: 'fc-term-' + key.replace(/[^a-z0-9]+/gi, '-').toLowerCase(),
        kind: 'term', termKey: key, category: 'glossary', categoryLabel: 'Glossary',
        front: t.title || key, back: t.def, extra: t.example || '' });
    });
    return cards;
  }
  function filterFlashcards(cards, marks, opts) {
    opts = opts || {}; marks = marks || {};
    return (cards || []).filter(function (c) {
      if (opts.category && opts.category !== 'all' && c.category !== opts.category) return false;
      if (opts.onlyReview && marks[c.id] !== 'review') return false;
      return true;
    });
  }
  function cardStats(cards, marks) {
    marks = marks || {};
    var out = { total: (cards || []).length, known: 0, review: 0, unmarked: 0 };
    (cards || []).forEach(function (c) {
      if (marks[c.id] === 'known') out.known++;
      else if (marks[c.id] === 'review') out.review++;
      else out.unmarked++;
    });
    return out;
  }
  function markCard(save, id, mark, today) {
    if (!save || !id || (mark !== 'known' && mark !== 'review')) return { ok: false, xp: 0 };
    if (!save.cardMarks || typeof save.cardMarks !== 'object') save.cardMarks = {};
    if (!Array.isArray(save.cardRewarded)) save.cardRewarded = [];
    updateDailyStreak(save, today || localDateStr());
    save.cardMarks[id] = mark;
    var xp = 0;
    if (mark === 'known' && save.cardRewarded.indexOf(id) < 0) {
      save.cardRewarded.push(id);
      xp = CARD_XP;
      save.lifetimeXP = int(save.lifetimeXP) + xp;
      save.xpBalance = int(save.xpBalance) + xp;
    }
    return { ok: true, xp: xp };
  }
  /* Which definitions a card front may not open. A term is suppressed
     when it is the card's own term, when it also appears on the back,
     when the front is only a few words (a term card), or when its
     definition shares a number or two or more content words with the
     back, because then the definition could hand over the answer.
     Everything else on the front stays tappable, and the back links
     fully. */
  var CARD_STOP_WORDS = {};
  ('the and for with that this from into are was were has have had not but or an of to in on at by is it as be ' +
   'a ad ads people person business when which than more less over under per can may also one two its their they you your')
    .split(' ').forEach(function (w) { CARD_STOP_WORDS[w] = 1; });
  function contentTokens(text) {
    var out = {};
    (String(text == null ? '' : text).toLowerCase().match(/[a-z][a-z-]{2,}|\d+(?:\.\d+)?/g) || [])
      .forEach(function (w) { if (!CARD_STOP_WORDS[w]) out[w] = 1; });
    return out;
  }
  function definitionLeaks(def, text) {
    var a = contentTokens(def), b = contentTokens(text), shared = 0;
    return Object.keys(b).some(function (w) {
      if (!a[w]) return false;
      if (/^\d/.test(w)) return true;
      return ++shared >= 2;
    });
  }
  function termKeysIn(text, terms, matcher) {
    var found = {}, re = matcher || termMatcher(terms), plain = String(text == null ? '' : text), m;
    if (!re) return found;
    re.lastIndex = 0;
    while ((m = re.exec(plain)) !== null) {
      var key = m[2].toLowerCase().replace(/\s+/g, ' ');
      if (terms[key]) found[key] = 1;
      re.lastIndex = m.index + (m[1] || '').length + m[2].length;
      if (!m[2].length) re.lastIndex++;
    }
    return found;
  }
  function flashcardFrontGuard(card, terms, matcher) {
    var suppressed = {}, backText = card.back + ' ' + (card.extra || '');
    var onBack = termKeysIn(backText, terms, matcher);
    var short = String(card.front).trim().split(/\s+/).length <= 4;
    Object.keys(termKeysIn(card.front, terms, matcher)).forEach(function (key) {
      /* onBack alone misses "audience" inside the back's "core
         audience", because the longest term wins the match there. */
      if (short || key === card.termKey || onBack[key] ||
          backText.toLowerCase().indexOf(key) >= 0 ||
          definitionLeaks(terms[key].def, backText)) suppressed[key] = 1;
    });
    if (card.termKey) suppressed[card.termKey] = 1;
    return suppressed;
  }

  var DMQ = {
    SAVE_KEY: SAVE_KEY, QUESTION_DATA_VERSION: QUESTION_DATA_VERSION,
    XP_CORRECT: XP_CORRECT, XP_WRONG: XP_WRONG,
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
    shuffle: shuffle, characterSVG: characterSVG, rarityOf: rarityOf,
    SKIN_TONES: SKIN_TONES, HAIR_COLORS: HAIR_COLORS, CHARACTER_OPTIONS: CHARACTER_OPTIONS,
    DEFAULT_CHARACTER: DEFAULT_CHARACTER, sanitizeCharacter: sanitizeCharacter,
    setCharacterOption: setCharacterOption, characterScaleAt: characterScaleAt,
    CHARACTER_SLIDERS: CHARACTER_SLIDERS, characterSliderValue: characterSliderValue,
    characterSliderLabel: characterSliderLabel, characterHeightScale: characterHeightScale,
    CARD_XP: CARD_XP, buildFlashcards: buildFlashcards,
    filterFlashcards: filterFlashcards, cardStats: cardStats, markCard: markCard,
    flashcardFrontGuard: flashcardFrontGuard, definitionLeaks: definitionLeaks,
    POWERUPS:POWERUPS, POWERUP_ITEMS:POWERUP_ITEMS, STARTER_POWERUPS:STARTER_POWERUPS,
    activatePowerup:activatePowerup, buyPowerup:buyPowerup, grantPowerup:grantPowerup,
    consumeSecondChance:consumeSecondChance, completeRound:completeRound, aidFor:aidFor
  };
  root.DMQ = DMQ;
  if (typeof module !== 'undefined' && module.exports) module.exports = DMQ;
  /* ================= icons and character art ================= */
  function coinIcon() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#e9b44c" stroke="#b9821a" stroke-width="2"/>' +
      '<circle cx="12" cy="12" r="5.2" fill="none" stroke="#b9821a" stroke-width="1.8"/></svg>';
  }
  function xpIcon() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4.5 13.5H11L9.5 22 19 9.5h-6.5z" fill="#38e1c6"/></svg>';
  }
  function levelIcon() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 20 7v6c0 4.6-3.3 7.4-8 8.5C7.3 20.4 4 17.6 4 13V7z" fill="#38e1c6"/><path d="M12 6.2 14 10l4.2.5-3 3 .8 4.2-4-2-4 2 .8-4.2-3-3L10 10z" fill="#14201b"/></svg>';
  }
  function flameIcon(flameId) {
    var c = (ITEMS[flameId] && ITEMS[flameId].flame) || ['#e4572e', '#f6b73c'];
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M12 2c1 4-1 6-3 8.2C7.2 12.2 6 13.8 6 16a6 6 0 0 0 12 0c0-2.4-1.2-4-2.4-5.8-.4 1.2-1.1 2-2.1 2.6C14 9 13.6 5 12 2z" fill="' + c[0] + '"/>' +
      '<path d="M12 21.5a3.4 3.4 0 0 1-3.4-3.4c0-1.5.8-2.5 1.7-3.6.7-.9 1.4-1.8 1.7-3.2 1.6 1.4 3.4 3.7 3.4 6.8A3.4 3.4 0 0 1 12 21.5z" fill="' + c[1] + '"/>' +
      (c[2] ? '<circle cx="12" cy="17.5" r="2.2" fill="' + c[2] + '"/>' : '') + '</svg>';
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

  /* ================= character and clothing art =================
     After-hours creator studio. A tall young creator drawn as a refined
     flat vector to ordinary human proportions, not mascot proportions:
     crown y=29, chin y=98, soles y=514 in a 320x540 box, so the head is
     about 1/7 of the figure. There is a visible neck, sloped shoulders,
     elbows level with the waist, wrists at the hips, fingertips at mid
     thigh, knees, ankles and shoes grounded on a shadow. The left arm
     hangs relaxed and the right bends in a little at the elbow.
     Every garment is cut from the same body landmarks and its print is
     drawn inside a clip of the garment itself, so patterns continue onto
     the sleeves, never spill past a seam, and every combination fits.
     A shared sheen gradient (light from the left, shade at the far side)
     plus folds, stitching and hardware give the clothes their volume.
     All geometry is original: no brands, logos or lettering beyond the
     catalog's own numbers. Pure string building, so Node can render and
     test every item. */
  function artOf(id) { return (ITEMS[id] && ITEMS[id].art) || null; }
  /* Skin and hair colours live in SKIN_TONES and HAIR_COLORS above. */
  var CREAM = '#f4f0e4', CORAL = '#ff6a59', AQUA = '#38e1c6', MARIGOLD = '#ffc24b';
  var svgSeq = 0;

  /* Lighten (f > 0) or darken (f < 0) a hex colour, so one catalog colour
     yields a whole family of cloth tones. */
  function tone(hex, f) {
    if (!hex || hex.charAt(0) !== '#' || hex.length < 7) return hex;
    var out = '#';
    for (var i = 1; i < 7; i += 2) {
      var v = parseInt(hex.substr(i, 2), 16);
      v = Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f));
      out += ('0' + Math.max(0, Math.min(255, v)).toString(16)).slice(-2);
    }
    return out;
  }
  function clipG(id, inner) { return '<g clip-path="url(#' + id + ')">' + inner + '</g>'; }
  function star(cx, cy, r, fill) {
    return '<polygon points="' + starPoints(cx, cy, r, r * 0.45) + '" fill="' + fill + '"/>';
  }
  /* Click cursor, the quiz's own little motif. */
  function cursorArt(x, y, s, fill, edge) {
    return '<path d="M' + x + ' ' + y + ' v' + (26 * s) + ' l' + (7 * s) + ' ' + (-6 * s) +
      ' l' + (4.5 * s) + ' ' + (9.5 * s) + ' l' + (6 * s) + ' ' + (-3 * s) + ' l' + (-4.5 * s) + ' ' + (-9 * s) +
      ' h' + (10 * s) + ' Z" fill="' + fill + '"' +
      (edge ? ' stroke="' + edge + '" stroke-width="' + (2.2 * s) + '" stroke-linejoin="round"' : '') + '/>';
  }
  function barsArt(x, y, s, cols) {
    var h = [14, 22, 32];
    return h.map(function (v, i) {
      return '<rect x="' + (x + i * 11 * s) + '" y="' + (y - v * s) + '" width="' + (7.5 * s) +
        '" height="' + (v * s) + '" rx="' + (1.6 * s) + '" fill="' + cols[i % cols.length] + '"/>';
    }).join('') + '<path d="M' + (x + 3 * s) + ' ' + (y - 19 * s) + ' L' + (x + 14 * s) + ' ' + (y - 27 * s) +
      ' L' + (x + 26 * s) + ' ' + (y - 37 * s) + '" fill="none" stroke="' + CREAM +
      '" stroke-width="' + (2.6 * s) + '" stroke-linecap="round" stroke-linejoin="round"/>';
  }
  function zipArt(x, y1, y2, metal, dark) {
    var teeth = '';
    for (var y = y1 + 8; y < y2 - 4; y += 9) teeth += '<path d="M' + (x - 3.4) + ' ' + y + ' H' + (x + 3.4) + '"/>';
    return '<path d="M' + x + ' ' + y1 + ' V' + y2 + '" stroke="' + dark + '" stroke-width="6"/>' +
      '<path d="M' + x + ' ' + y1 + ' V' + y2 + '" stroke="' + metal + '" stroke-width="2.6"/>' +
      '<g stroke="' + dark + '" stroke-width="1.3" opacity=".85">' + teeth + '</g>' +
      '<rect x="' + (x - 4) + '" y="' + (y1 + 4) + '" width="8" height="14" rx="3" fill="' + metal + '"/>' +
      '<rect x="' + (x - 1.6) + '" y="' + (y1 + 8) + '" width="3.2" height="6" rx="1.6" fill="' + dark + '"/>';
  }
  function buttonsArt(x, ys, fill) {
    return ys.map(function (y) {
      return '<circle cx="' + x + '" cy="' + y + '" r="3.2" fill="' + fill + '"/>' +
        '<circle cx="' + (x - 1) + '" cy="' + (y - 1) + '" r="1.1" fill="rgba(255,255,255,.55)"/>';
    }).join('');
  }
  function stitchArt(d, colour) {
    return '<path d="' + d + '" fill="none" stroke="' + colour + '" stroke-width="1.9" ' +
      'stroke-dasharray="4.5 3.6" stroke-linecap="round"/>';
  }
  /* Ribbed band: base plus fine vertical ribs. */
  function ribArt(x, y, w, h, base, rib) {
    var s = '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + base + '"/><g stroke="' +
      rib + '" stroke-width="1.6" opacity=".75">';
    for (var i = x + 6; i < x + w - 3; i += 7) s += '<path d="M' + i + ' ' + (y + 1) + ' V' + (y + h - 1) + '"/>';
    return s + '</g>';
  }
  function pocketArt(x, y, w, h, base, dark, flap) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="4" fill="' + base +
      '" stroke="' + dark + '" stroke-width="2.2"/>' +
      (flap ? '<path d="M' + x + ' ' + y + ' H' + (x + w) + ' V' + (y + 11) + ' L' + (x + w / 2) + ' ' + (y + 16) +
        ' L' + x + ' ' + (y + 11) + ' Z" fill="' + tone(base, 0.08) + '" stroke="' + dark + '" stroke-width="2.2"/>' +
        '<circle cx="' + (x + w / 2) + '" cy="' + (y + 9) + '" r="2.6" fill="' + dark + '"/>'
        : stitchArt('M' + (x + 4) + ' ' + (y + 4) + ' H' + (x + w - 4) + ' V' + (y + h - 4) + ' H' + (x + 4) + ' Z', dark));
  }

  /* ---------- body landmarks ---------- */
  function torsoPath(short, hem) {
    return short
      ? 'M144 103 C130 106 116 111 106 120 C94 127 86 140 84 156 C83 165 84 173 86 181 ' +
        'L115 189 C117 177 119 167 122 158 C120 192 120 226 119 ' + hem +
        ' L201 ' + hem + ' C200 226 200 192 198 158 C201 167 203 177 206 190 L235 182 ' +
        'C237 174 238 164 237 154 C234 138 226 127 214 120 C204 111 190 106 176 103 ' +
        'C170 112 150 112 144 103 Z'
      : 'M144 103 C128 106 112 112 102 124 C110 146 116 172 119 202 C121 222 120 240 119 ' + hem +
        ' L201 ' + hem + ' C200 240 199 222 201 202 C204 172 210 146 218 124 ' +
        'C208 112 192 106 176 103 C170 112 150 112 144 103 Z';
  }
  function sleevePath(side, bulk) {
    var b = bulk || 0;
    return side === 'L'
      ? 'M124 110 C104 111 ' + (89 - b) + ' 124 ' + (84 - b) + ' 146 C' + (80 - b) + ' 170 ' + (80 - b) +
        ' 194 ' + (83 - b) + ' 214 C' + (85 - b) + ' 238 ' + (88 - b) + ' 258 ' + (91 - b) + ' 274 L111 276 ' +
        'C108 252 107 232 108 212 C111 186 117 160 124 142 C128 130 129 118 124 110 Z'
      : 'M196 110 C216 111 ' + (231 + b) + ' 124 ' + (236 + b) + ' 146 C' + (240 + b) + ' 170 ' + (240 + b) +
        ' 192 ' + (237 + b) + ' 210 C' + (233 + b) + ' 234 ' + (228 + b) + ' 254 ' + (223 + b) + ' 270 L203 267 ' +
        'C208 244 211 226 212 209 C209 184 203 159 196 142 C192 130 191 118 196 110 Z';
  }
  function legPathSide(side, w) {
    w = w || 0;
    return side === 'L'
      ? 'M' + (119 - w) + ' 238 C' + (115 - w) + ' 290 ' + (111 - w) + ' 334 ' + (110 - w) + ' 374 ' +
        'C' + (109 - w) + ' 412 ' + (110 - w) + ' 448 ' + (111 - w) + ' 484 L' + (138 + (w > 6 ? 4 : 0)) +
        ' 484 C139 446 141 408 144 374 C147 332 153 292 159 266 L159 238 Z'
      : 'M' + (201 + w) + ' 238 C' + (205 + w) + ' 290 ' + (209 + w) + ' 334 ' + (210 + w) + ' 374 ' +
        'C' + (211 + w) + ' 412 ' + (210 + w) + ' 448 ' + (209 + w) + ' 484 L' + (182 - (w > 6 ? 4 : 0)) +
        ' 484 C181 446 179 408 176 374 C173 332 167 292 161 266 L161 238 Z';
  }

  /* A resolved look: the sanitized choices plus their palettes. The
     defaults resolve to the exact colours the figure was first drawn
     in, so the default head, neck, arms and hands are byte for byte the
     original art. */
  function lookOf(character) {
    var c = sanitizeCharacter(character);
    return {
      c: c,
      skin: SKIN_TONES.filter(function (t) { return t.id === c.skin; })[0],
      hair: HAIR_COLORS.filter(function (t) { return t.id === c.hairColor; })[0]
    };
  }

  function neckArt(look) {
    var p = look.skin;
    return '<path d="M148 86 H172 L174 108 C182 112 189 117 193 124 L127 124 C131 117 138 112 146 108 Z" fill="' + p.shade + '"/>' +
      '<path d="M150 86 H162 L161 118 L147 118 C148 107 149 96 150 86 Z" fill="' + p.base + '"/>' +
      '<path d="M148 90 C154 98 166 98 172 90 L173 102 C166 108 154 108 147 102 Z" fill="' + p.deep + '" opacity=".75"/>' +
      '<path d="M150 104 C148 110 144 114 139 117" fill="none" stroke="' + p.deep + '" stroke-width="1.8" opacity=".5"/>';
  }

  /* One braid: a tapered plait with chevron segments and a gold bead. */
  function braidArt(cx, y1, y2, h) {
    var s = '<path d="M' + (cx - 5.5) + ' ' + y1 + ' C' + (cx - 7) + ' ' + (y1 + 44) + ' ' + (cx - 6) + ' ' +
      (y2 - 30) + ' ' + (cx - 4) + ' ' + y2 + ' C' + (cx - 1) + ' ' + (y2 + 5) + ' ' + (cx + 1) + ' ' + (y2 + 5) +
      ' ' + (cx + 4) + ' ' + y2 + ' C' + (cx + 6) + ' ' + (y2 - 30) + ' ' + (cx + 7) + ' ' + (y1 + 44) + ' ' +
      (cx + 5.5) + ' ' + y1 + ' Z" fill="' + h.base + '"/>' +
      '<g fill="none" stroke="' + h.strand + '" stroke-width="2.2" stroke-linecap="round">';
    for (var y = y1 + 8; y < y2 - 4; y += 13) {
      s += '<path d="M' + (cx - 5) + ' ' + y + ' L' + cx + ' ' + (y + 7) + ' L' + (cx + 5) + ' ' + y + '"/>';
    }
    return s + '</g><circle cx="' + cx + '" cy="' + (y2 + 9) + '" r="4.2" fill="' + MARIGOLD + '"/>' +
      '<circle cx="' + (cx - 1.4) + '" cy="' + (y2 + 7.6) + '" r="1.4" fill="rgba(255,255,255,.75)"/>';
  }

  /* Hair that falls behind the body, drawn before the neck and torso so
     the clothes sit over it. The fade, curls and bald styles have no
     back layer, which keeps the original figure untouched. */
  function hairBackArt(look) {
    var h = look.hair;
    if (look.c.hair === 'long') {
      return '<path d="M160 24 C132 24 120 46 121 82 C122 120 117 170 121 216 C129 228 139 222 145 234 ' +
        'C151 224 158 230 164 221 C172 232 180 224 187 234 C193 223 200 228 199 212 C203 168 198 120 199 82 ' +
        'C200 46 188 24 160 24 Z" fill="' + h.base + '"/>' +
        '<path d="M199 82 C198 120 203 168 199 212 C200 228 193 223 187 234 C192 168 192 96 186 40 ' +
        'C195 50 200 64 199 82 Z" fill="' + tone(h.base, -0.22) + '"/>';
    }
    if (look.c.hair === 'braids') {
      return braidArt(121, 58, 198, h) + braidArt(199, 58, 198, h);
    }
    if (look.c.hair === 'hijab') {
      return '<path d="M160 22 C130 22 118 44 119 78 C120 104 112 128 108 156 C105 180 112 198 128 206 ' +
        'L192 206 C208 198 215 180 212 156 C208 128 200 104 201 78 C202 44 190 22 160 22 Z" fill="' +
        tone(h.base, -0.16) + '"/>';
    }
    return '';
  }

  /* The part of a hairstyle seen from the front. Cut to the same head as
     the hats (hairline y=45, ears x=135/185, eyes y=70), so every hat
     and pair of glasses still sits where it always did: a cap over long
     hair or a hijab, a beanie with curls at the sides. Long panels and
     braids fall in front of the shoulders the way hair does, and the
     hijab wraps the head, neck and chest with the face left open. */
  function hairFrontArt(look) {
    var h = look.hair, s = '';
    if (look.c.hair === 'fade') {
      /* short hair, a little fuller on top with a clean fade at the sides */
      s += '<path d="M134 66 C131 42 143 28 160 28 C177 28 189 42 186 66 C185 60 184 56 182 52 ' +
        'C178 47 170 45 160 45 C150 45 142 47 138 52 C136 56 135 60 134 66 Z" fill="' + h.base + '"/>';
      s += '<path d="M134 66 C135 58 137 52 140 49 C138 56 138 62 139 68 Z M186 66 C185 58 183 52 180 49 ' +
        'C182 56 182 62 181 68 Z" fill="' + h.side + '"/>';
      s += '<path d="M140 43 C146 34 155 31 164 31 C153 34 146 39 142 47 Z" fill="' + h.hi + '"/>';
      s += '<g fill="none" stroke="' + h.strand + '" stroke-width="1.4" opacity=".9">' +
        '<path d="M147 37 C153 33 161 32 169 33"/><path d="M143 43 C151 38 163 37 173 39"/>' +
        '<path d="M152 31.5 C158 29.5 166 29.5 172 31"/></g>';
      return s;
    }
    if (look.c.hair === 'bald') {
      return '<ellipse cx="149" cy="43" rx="10.5" ry="6" fill="' + look.skin.hi +
        '" opacity=".55" transform="rotate(-18 149 43)"/>';
    }
    if (look.c.hair === 'curly') {
      s += '<path d="M130 70 C123 36 139 17 160 17 C181 17 197 36 190 70 C188 59 183 52 175 49 ' +
        'C165 45 155 45 145 49 C137 52 132 59 130 70 Z" fill="' + h.base + '"/>';
      /* curls around the edge, then the little coils inside them */
      [[134, 36, 11], [147, 24, 11.5], [162, 20, 12], [177, 25, 11.5], [188, 38, 11],
       [192, 55, 9.5], [128, 55, 9.5], [139, 52, 7.5], [152, 47, 7.5], [167, 47, 7.5],
       [180, 52, 7.5], [130, 72, 7], [190, 72, 7]].forEach(function (q) {
        s += '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="' + q[2] + '" fill="' + h.base + '"/>';
      });
      s += '<g fill="none" stroke="' + h.strand + '" stroke-width="2.2" stroke-linecap="round">';
      [[140, 34], [154, 26], [169, 27], [182, 38], [146, 44], [161, 38], [176, 48], [133, 54], [188, 58]]
        .forEach(function (q) {
          s += '<path d="M' + (q[0] - 5) + ' ' + q[1] + ' C' + (q[0] - 5) + ' ' + (q[1] - 6) + ' ' +
            (q[0] + 5) + ' ' + (q[1] - 6) + ' ' + (q[0] + 5) + ' ' + q[1] + ' C' + (q[0] + 5) + ' ' +
            (q[1] + 5) + ' ' + (q[0] - 2) + ' ' + (q[1] + 6) + ' ' + (q[0] - 3) + ' ' + (q[1] + 1) + '"/>';
        });
      return s + '</g><path d="M138 30 C144 21 154 17 164 17 C154 20 146 26 142 35 Z" fill="' + h.hi + '" opacity=".8"/>';
    }
    if (look.c.hair === 'long') {
      /* panels over the shoulders first, then the crown and centre part */
      s += '<path d="M133 50 C126 84 124 132 126 178 C127 198 130 212 136 220 C142 210 144 196 145 178 ' +
        'C147 134 146 90 141 56 C138 49 136 47 133 50 Z" fill="' + h.base + '"/>';
      s += '<path d="M187 50 C194 84 196 132 194 178 C193 198 190 212 184 220 C178 210 176 196 175 178 ' +
        'C173 134 174 90 179 56 C182 49 184 47 187 50 Z" fill="' + h.base + '"/>';
      s += '<path d="M187 50 C194 84 196 132 194 178 C193 198 190 212 184 220 C189 160 189 100 184 54 Z" fill="' +
        tone(h.base, -0.2) + '"/>';
      s += '<path d="M131 80 C125 44 140 23 160 23 C180 23 195 44 189 80 C187 62 182 50 172 44 ' +
        'C167 41 163 39 160 39 C157 39 153 41 148 44 C138 50 133 62 131 80 Z" fill="' + h.base + '"/>';
      s += '<path d="M160 24 C160 30 160 35 160 40" stroke="' + tone(h.base, -0.35) + '" stroke-width="2.6"/>';
      s += '<path d="M140 36 C146 28 154 25 162 24 C152 28 146 34 143 43 Z" fill="' + h.hi + '"/>';
      s += '<g fill="none" stroke="' + h.strand + '" stroke-width="2" stroke-linecap="round" opacity=".95">' +
        '<path d="M134 70 C131 116 131 168 135 212"/><path d="M141 66 C140 112 140 162 142 200"/>' +
        '<path d="M186 70 C189 116 189 168 185 212"/><path d="M179 66 C180 112 180 162 178 200"/>' +
        '<path d="M146 42 C140 48 136 58 134 70"/><path d="M174 42 C180 48 184 58 186 70"/></g>';
      return s;
    }
    if (look.c.hair === 'braids') {
      /* braided crown with its rows, then plaits in front of the shoulders */
      s += '<path d="M132 70 C128 40 142 24 160 24 C178 24 192 40 188 70 C186 58 182 50 174 46 ' +
        'C165 42 155 42 146 46 C138 50 134 58 132 70 Z" fill="' + h.base + '"/>';
      s += '<g fill="none" stroke="' + h.strand + '" stroke-width="2.6" stroke-linecap="round">' +
        '<path d="M160 25 C160 32 160 38 160 43"/>' +
        '<path d="M148 28 C146 34 145 40 145 46"/><path d="M172 28 C174 34 175 40 175 46"/>' +
        '<path d="M137 36 C135 43 134 50 135 58"/><path d="M183 36 C185 43 186 50 185 58"/></g>';
      s += '<g fill="none" stroke="' + h.hi + '" stroke-width="1.8" stroke-linecap="round" opacity=".9">' +
        '<path d="M154 26 C153 32 153 38 153 43"/><path d="M166 26 C167 32 167 38 167 43"/></g>';
      return s + braidArt(129, 62, 206, h) + braidArt(141, 72, 188, h) +
        braidArt(191, 62, 206, h) + braidArt(179, 72, 188, h);
    }
    /* Hijab: one wrap with the face cut out of it (even-odd), so no skin
       tone or feature has to be repainted, a shaded far side like the
       clothes, fold lines, and a small studio pin. It covers the hair,
       ears, neck and chest; whatever top is worn stays as modest as it
       was underneath. */
    s += '<path fill-rule="evenodd" d="M160 21 C186 21 197 41 196 69 C195 88 200 104 207 122 ' +
      'C213 140 214 162 206 178 C194 192 178 198 160 198 C142 198 126 192 114 178 C106 162 107 140 113 122 ' +
      'C120 104 125 88 124 69 C123 41 134 21 160 21 Z ' +
      'M160 40 C173 40 182 52 182 70 C182 89 173 102 160 102 C147 102 138 89 138 70 C138 52 147 40 160 40 Z" fill="' + h.base + '"/>';
    s += '<path d="M196 69 C195 88 200 104 207 122 C213 140 214 162 206 178 C198 188 188 194 178 197 ' +
      'C191 168 191 128 187 94 C185 72 184 46 177 29 C190 35 197 50 196 69 Z" fill="' + tone(h.base, -0.2) + '"/>';
    s += '<path d="M138 30 C131 40 127 56 128 78 C129 104 122 132 120 160 C114 140 118 112 123 88 ' +
      'C121 58 127 38 138 30 Z" fill="' + h.hi + '" opacity=".65"/>';
    s += '<path d="M160 40 C173 40 182 52 182 70 C182 89 173 102 160 102 C147 102 138 89 138 70 ' +
      'C138 52 147 40 160 40 Z" fill="none" stroke="' + h.strand + '" stroke-width="3"/>';
    s += '<g fill="none" stroke="' + h.strand + '" stroke-width="2.4" stroke-linecap="round" opacity=".9">' +
      '<path d="M135 54 C140 37 149 29 160 29 C171 29 180 37 185 54"/>' +
      '<path d="M140 108 C150 116 170 116 180 108"/>' +
      '<path d="M136 122 C132 144 132 168 138 188"/><path d="M184 122 C188 144 188 168 182 188"/>' +
      '<path d="M160 118 C160 144 160 170 160 194"/></g>';
    s += '<circle cx="189" cy="100" r="5" fill="' + MARIGOLD + '"/><circle cx="187.4" cy="98.4" r="1.7" fill="rgba(255,255,255,.8)"/>';
    return s;
  }

  /* Facial hair, in the hair colour's own facial tone. The light
     shadow is the original two paths, byte for byte, which is what an
     old "on" maps to. The rest are cut to the same jaw (ears x=135/185,
     mouth y=88 to 95, chin y=100) and drawn before the mouth, so the
     lips stay visible inside a beard. The width warp moves a beard
     with the jaw it sits on. A hijab hides every style; the setting
     itself is kept. */
  function facialHairArt(look) {
    var h = look.hair, f = h.facial, style = look.c.facialHair;
    if (style === 'none' || look.c.hair === 'hijab') return '';
    if (style === 'stubble') {
      /* light facial hair along the jaw and upper lip */
      return '<path d="M138 73 C140 88 145 96 152 99 C157 101 163 101 168 99 C175 96 180 88 182 73 ' +
        'C180 86 175 92 168 94 C163 96 157 96 152 94 C145 92 140 86 138 73 Z" fill="' + f + '" opacity=".30"/>' +
        '<path d="M150 85 C155 83 165 83 170 85 C165 88 155 88 150 85 Z" fill="' + f + '" opacity=".18"/>';
    }
    var mustache = '<path d="M145 88 C148 84 155 83 160 86 C165 83 172 84 175 88 ' +
      'C172 91 166 90.5 160 89.5 C154 90.5 148 91 145 88 Z" fill="' + f + '"/>';
    if (style === 'mustache') return mustache;
    var strands = function (paths) {
      return '<g fill="none" stroke="' + h.strand + '" stroke-width="1.7" stroke-linecap="round" opacity=".85">' +
        paths.map(function (d) { return '<path d="' + d + '"/>'; }).join('') + '</g>';
    };
    if (style === 'goatee') {
      return '<path d="M148 90 C147 99 150 107 155 110 C158 112 162 112 165 110 ' +
        'C170 107 173 99 172 90 C168 95 164 97 160 97 C156 97 152 95 148 90 Z" fill="' + f + '"/>' +
        strands(['M154 99 C154 103 155 106 156 109', 'M160 100 V110', 'M166 99 C166 103 165 106 164 109']) +
        mustache;
    }
    if (style === 'short-beard') {
      return '<path d="M137 67 C138 89 144 102 153 106 C158 108 162 108 167 106 ' +
        'C176 102 182 89 183 67 C181 78 178 85 173 88 C170 93 166 96 160 96 ' +
        'C154 96 150 93 147 88 C142 85 139 78 137 67 Z" fill="' + f + '"/>' +
        strands(['M144 84 C146 93 149 99 153 103', 'M154 98 C155 101 156 104 157 106',
                 'M166 98 C165 101 164 104 163 106', 'M176 84 C174 93 171 99 167 103']) +
        mustache;
    }
    /* Full beard: wider than the jaw, over the collar, a wavy bottom
       edge instead of a bib. */
    return '<path d="M135 66 C135 92 139 108 146 118 C150 124 154 121 157 126 ' +
      'C160 129 163 126 166 122 C170 127 174 123 177 116 C182 106 185 90 185 66 ' +
      'C182 78 178 85 173 88 C170 93 166 96 160 96 C154 96 150 93 147 88 ' +
      'C142 85 138 78 135 66 Z" fill="' + f + '"/>' +
      strands(['M143 86 C144 99 147 110 151 118', 'M152 100 C152 108 153 116 155 122',
               'M160 101 V124', 'M168 100 C168 108 167 116 165 121',
               'M177 86 C176 99 173 109 170 116']) +
      mustache;
  }

  function headArt(look) {
    var p = look.skin, s = '';
    s += '<ellipse cx="135.5" cy="72" rx="4.4" ry="7.6" fill="' + p.shade + '"/>' +
      '<ellipse cx="184.5" cy="72" rx="4.4" ry="7.6" fill="' + p.shade + '"/>' +
      '<ellipse cx="135.5" cy="72" rx="2.2" ry="4.6" fill="' + p.deep + '" opacity=".7"/>' +
      '<ellipse cx="184.5" cy="72" rx="2.2" ry="4.6" fill="' + p.deep + '" opacity=".7"/>';
    /* face with a jaw, lit from the left like the clothes */
    s += '<path d="M160 33 C177 33 186 46 185 63 C184 79 180 91 171 97 C166 100 154 100 149 97 ' +
      'C140 91 136 79 135 63 C134 46 143 33 160 33 Z" fill="' + p.base + '"/>';
    s += '<path d="M160 33 C146 33 137 43 136 60 C135 77 139 91 148 98 C142 78 142 53 150 37 Z" fill="' + p.light + '" opacity=".85"/>';
    s += '<path d="M185 63 C184 79 180 91 171 97 C177 78 178 55 173 39 C181 44 185 52 185 63 Z" fill="' + p.shade + '" opacity=".85"/>';
    s += '<ellipse cx="148" cy="79" rx="5.5" ry="3.4" fill="' + p.hi + '" opacity=".45"/>';
    /* Realistic modelling (Dec 11, 2026): brow ridge, eye sockets,
       cheekbones, nasolabial shadow and jaw shade, all in the sitter's
       own skin tones and quiet enough to sit under every beard. */
    s += '<ellipse cx="160" cy="49" rx="15" ry="7" fill="' + p.hi + '" opacity=".34"/>' +
      '<ellipse cx="149.5" cy="68" rx="7.4" ry="4.6" fill="' + p.shade + '" opacity=".22"/>' +
      '<ellipse cx="170.5" cy="68" rx="7.4" ry="4.6" fill="' + p.deep + '" opacity=".20"/>' +
      '<ellipse cx="144" cy="76" rx="5" ry="8" fill="' + p.hi + '" opacity=".30" transform="rotate(14 144 76)"/>' +
      '<ellipse cx="178" cy="79" rx="4.4" ry="9" fill="' + p.deep + '" opacity=".30" transform="rotate(-12 178 79)"/>' +
      '<path d="M152 82 C150 86 150 89 152 92 M168 82 C170 86 170 89 168 92" fill="none" stroke="' + p.deep + '" stroke-width="1.1" opacity=".16" stroke-linecap="round"/>' +
      '<path d="M146 95 C152 100 168 100 174 95 C170 102 150 102 146 95 Z" fill="' + p.shade + '" opacity=".20"/>' +
      '<ellipse cx="160" cy="97.5" rx="5.4" ry="2.2" fill="' + p.hi + '" opacity=".28"/>';
    s += facialHairArt(look);
    s += hairFrontArt(look);
    s += '<g fill="none" stroke="' + look.hair.brow + '" stroke-width="2.8" stroke-linecap="round">' +
      '<path d="M141 63 C146 60 153 60 157 62"/><path d="M163 62 C167 60 174 60 179 63"/></g>';
    [149.5, 170.5].forEach(function (x) {
      s += '<path d="M' + (x - 5.8) + ' 70 C' + (x - 3) + ' 67.4 ' + (x + 3) + ' 67.4 ' + (x + 5.8) + ' 70 ' +
        'C' + (x + 3) + ' 72.4 ' + (x - 3) + ' 72.4 ' + (x - 5.8) + ' 70 Z" fill="#ece4d8"/>' +
        '<circle cx="' + x + '" cy="69.8" r="2.6" fill="#241408"/><circle cx="' + x + '" cy="69.8" r="1.3" fill="#0d0703"/>' +
        '<circle cx="' + (x + 1.1) + '" cy="68.7" r=".95" fill="#fff"/>' +
        '<path d="M' + (x - 5.8) + ' 70 C' + (x - 3) + ' 67.4 ' + (x + 3) + ' 67.4 ' + (x + 5.8) + ' 70" fill="none" stroke="#241408" stroke-width="1.8"/>';
    });
    s += '<path d="M160 69 C159 75 158 79 156 82 C158 85 162 85 164 82 C162 79 161 75 160 69 Z" fill="' + p.shade + '" opacity=".65"/>';
    s += '<path d="M158 70 C157 75 157 79 158 82" fill="none" stroke="' + p.hi + '" stroke-width="1.8"/>';
    s += '<g fill="' + p.deep + '"><ellipse cx="155.5" cy="83.5" rx="2" ry="1.3"/><ellipse cx="164.5" cy="83.5" rx="2" ry="1.3"/></g>';
    s += '<path d="M151 90 C155 87.8 158 88 160 89 C162 88 165 87.8 169 90 C166 94.6 154 94.6 151 90 Z" fill="' + p.lip + '"/>';
    s += '<path d="M151 89.6 C156 92 164 92 169 89.6" fill="none" stroke="' + p.lipLine + '" stroke-width="1.6"/>';
    s += '<path d="M155 93 C158 94.2 162 94.2 165 93" fill="none" stroke="' + p.lipHi + '" stroke-width="1.6"/>';
    return s;
  }

  /* Bare arms and hands. Left wrist y=272, fingertips y=308; the right
     elbow bends in, so that wrist sits higher at y=265. */
  function armSkinArt(look) {
    var p = look.skin;
    return '<path d="M112 118 C98 120 88 132 85 150 C82 174 82 196 85 214 C87 238 90 256 93 272 ' +
      'L107 274 C105 250 104 230 105 213 C108 190 113 166 120 148 C124 135 123 121 112 118 Z" fill="' + p.base + '"/>' +
      '<path d="M112 118 C98 120 88 132 85 150 C82 174 82 196 85 214 C87 238 90 256 93 272 L99 273 ' +
      'C94 220 94 158 104 121 Z" fill="' + p.light + '" opacity=".8"/>' +
      '<path d="M120 148 C113 166 108 190 105 213 C104 230 105 250 107 274 L102 274 C100 224 105 172 114 136 Z" fill="' + p.shade + '" opacity=".8"/>' +
      '<path d="M208 118 C222 120 232 132 235 150 C238 174 238 194 235 210 C231 232 226 252 221 268 ' +
      'L207 265 C211 242 214 226 215 210 C212 188 207 165 200 148 C196 135 197 121 208 118 Z" fill="' + p.base + '"/>' +
      '<path d="M208 118 C222 120 232 132 235 150 C238 174 238 194 235 210 C231 232 226 252 221 268 L215 267 ' +
      'C222 218 222 156 214 121 Z" fill="' + p.shade + '" opacity=".8"/>' +
      '<path d="M200 148 C207 165 212 188 215 210 C214 226 211 242 207 265 L203 264 C208 218 204 172 195 140 Z" fill="' + p.light + '" opacity=".55"/>' +
      '<g fill="none" stroke="' + p.deep + '" stroke-width="1.7" opacity=".55" stroke-linecap="round">' +
      '<path d="M85 210 C92 214 99 215 105 213"/><path d="M216 207 C223 210 230 209 235 205"/></g>';
  }
  function handArt(look) {
    var p = look.skin;
    return '<path d="M93 270 C91 283 91 295 93 302 C95 308 100 310 104 308 C108 306 109 301 109 294 ' +
      'L110 286 C113 291 116 292 117 289 C118 283 114 274 108 269 C103 266 97 266 93 270 Z" fill="' + p.base + '"/>' +
      '<path d="M93 270 C91 283 91 295 93 302 C94 306 96 308 99 309 C96 296 96 281 98 268 Z" fill="' + p.light + '" opacity=".75"/>' +
      '<path d="M221 263 C224 276 224 288 222 295 C220 301 215 303 211 301 C207 299 206 294 206 287 ' +
      'L205 280 C202 285 199 286 198 283 C197 277 201 268 207 263 C212 260 217 260 221 263 Z" fill="' + p.base + '"/>' +
      '<path d="M221 263 C224 276 224 288 222 295 C221 299 219 301 216 302 C219 289 219 275 217 262 Z" fill="' + p.shade + '" opacity=".7"/>' +
      '<g stroke="' + p.deep + '" stroke-width="1.2" opacity=".6" fill="none" stroke-linecap="round">' +
      '<path d="M98 290 V304"/><path d="M103 291 V306"/><path d="M107 290 V302"/>' +
      '<path d="M211 284 V298"/><path d="M216 285 V300"/><path d="M220 284 V296"/></g>';
  }

  /* ---------- tops ----------
     The seven original tops carry no catalog art descriptor, so theirs
     live here; expansion tops keep the descriptor in the catalog. */
  var ORIGINAL_TOPS = {
    'tee': { k: 'tee0', c: '#14706a', d: '#0d4f4b', a: '#ff6a59', short: 1 },
    'hoodie': { k: 'hoodie', c: '#e05a3e', d: '#b2431f', a: '#f4f0e4' },
    'sweater': { k: 'sweater', c: '#ece0c8', d: '#cbb691', a: '#14706a', b: '#d95d38' },
    'denim': { k: 'denim', c: '#3d6390', d: '#2c4a6e', a: '#f4f0e4' },
    'varsity': { k: 'varsity', c: '#24365c', d: '#182544', s: '#efe3cd', sleeveDark: '#cfbd97', a: '#ffc24b', b: '#d95d38' },
    'jersey': { k: 'jersey', c: '#1b2a23', d: '#101a15', a: '#ffc24b', b: '#38e1c6', short: 1 },
    'blazer': { k: 'blazer', c: '#34383f', d: '#23262c', a: '#14706a' }
  };
  function topArtOf(id) {
    var a = artOf(id) || ORIGINAL_TOPS[id] || ORIGINAL_TOPS.tee;
    return Object.assign({ id: id }, a);
  }
  function topHem(a) {
    if (a.k === 'hoodie' || a.k === 'hoodie2' || a.k === 'puffer') return 266;
    if (a.k === 'blazer' || a.k === 'utility' || a.k === 'flannel') return 272;
    if (a.k === 'coat') return 262;
    return 258;
  }
  function sleeveColour(a, side) {
    if (a.k === 'hoodie2') return side === 'L' ? a.c : a.a;
    if (a.k === 'bowling') return a.a;
    return a.s || a.c;
  }
  /* Print that runs across the whole garment in absolute coordinates, so
     the same bands land on the torso and both sleeves under their clips. */
  function fabricArt(a) {
    var s = '', y, x;
    if (a.k === 'rugby') {
      [146, 194, 242].forEach(function (v) {
        s += '<rect x="60" y="' + v + '" width="200" height="25" fill="' + a.a + '"/>' +
          '<rect x="60" y="' + (v + 25) + '" width="200" height="3" fill="' + tone(a.a, -0.25) + '"/>';
      });
    } else if (a.k === 'sweater') {
      s += '<rect x="60" y="150" width="200" height="15" fill="' + a.a + '"/>' +
        '<rect x="60" y="170" width="200" height="6" fill="' + a.b + '"/>' +
        '<rect x="60" y="181" width="200" height="15" fill="' + a.a + '"/>';
      for (x = 66; x < 260; x += 6) s += '<path d="M' + x + ' 100 V280" stroke="rgba(120,95,60,.16)" stroke-width="2"/>';
    } else if (a.k === 'flannel') {
      s += '<g opacity=".55">';
      [92, 128, 164, 200, 236].forEach(function (v) { s += '<rect x="' + v + '" y="96" width="15" height="190" fill="' + a.a + '"/>'; });
      [132, 176, 220, 264].forEach(function (v) { s += '<rect x="60" y="' + v + '" width="200" height="15" fill="' + a.a + '"/>'; });
      s += '</g><g stroke="' + a.b + '" stroke-width="2" opacity=".8">';
      [118, 154, 190, 226].forEach(function (v) { s += '<path d="M' + v + ' 96 V286"/>'; });
      [166, 210, 254].forEach(function (v) { s += '<path d="M60 ' + v + ' H260"/>'; });
      s += '</g>';
    } else if (a.k === 'puffer') {
      [142, 176, 210, 244].forEach(function (v) {
        s += '<path d="M58 ' + v + ' C110 ' + (v + 11) + ' 210 ' + (v + 11) + ' 262 ' + v + '" fill="none" stroke="' + a.d + '" stroke-width="6"/>' +
          '<path d="M58 ' + (v - 13) + ' C110 ' + (v - 4) + ' 210 ' + (v - 4) + ' 262 ' + (v - 13) + '" fill="none" stroke="rgba(255,255,255,.34)" stroke-width="6"/>';
      });
    } else if (a.k === 'reflect') {
      s += '<rect x="60" y="172" width="200" height="13" fill="' + a.a + '"/>' +
        '<rect x="60" y="187" width="200" height="5" fill="' + a.b + '"/>' +
        '<rect x="60" y="232" width="200" height="13" fill="' + a.a + '"/>' +
        '<g fill="rgba(255,255,255,.85)"><rect x="60" y="175" width="200" height="3"/><rect x="60" y="235" width="200" height="3"/></g>';
    } else if (a.k === 'knit') {
      for (x = 66; x < 260; x += 7) s += '<path d="M' + x + ' 98 V282" stroke="rgba(0,0,0,.18)" stroke-width="2.4"/>';
      [134, 160, 186].forEach(function (v) {
        s += '<path d="M' + v + ' 124 q13 17 0 34 t0 34 t0 34 t0 32" fill="none" stroke="' + tone(a.c, 0.22) + '" stroke-width="6"/>' +
          '<path d="M' + v + ' 124 q13 17 0 34 t0 34 t0 34 t0 32" fill="none" stroke="' + a.d + '" stroke-width="2.2"/>';
      });
    } else if (a.k === 'wind') {
      s += '<path d="M60 186 L260 138 V196 L60 238 Z" fill="' + a.a + '"/>' +
        '<path d="M60 238 L260 196 V286 H60 Z" fill="' + a.b + '"/>' +
        '<path d="M60 186 L260 138" stroke="' + a.d + '" stroke-width="3"/>' +
        '<path d="M60 238 L260 196" stroke="' + tone(a.b, -0.25) + '" stroke-width="3"/>';
    } else if (a.k === 'poster') {
      s += '<rect x="60" y="96" width="80" height="190" fill="' + a.a + '"/>' +
        '<rect x="182" y="96" width="80" height="190" fill="#4d7fa8"/>' +
        '<rect x="60" y="198" width="200" height="24" fill="' + a.b + '"/>' +
        '<circle cx="160" cy="158" r="21" fill="' + CREAM + '"/>' + cursorArt(152, 143, 1.05, '#1b2a23') +
        '<g fill="' + CREAM + '" opacity=".9"><rect x="132" y="236" width="56" height="6" rx="3"/><rect x="142" y="247" width="36" height="6" rx="3"/></g>';
    } else if (a.k === 'hoodie2') {
      s += '<rect x="160" y="96" width="100" height="190" fill="' + a.a + '"/>';
    } else if (a.k === 'bowling') {
      s += '<rect x="60" y="96" width="72" height="190" fill="' + a.a + '"/>' +
        '<rect x="188" y="96" width="72" height="190" fill="' + a.a + '"/>' +
        '<path d="M132 96 V286 M188 96 V286" stroke="' + CREAM + '" stroke-width="3"/>';
    } else if (a.k === 'jersey') {
      s += '<path d="M60 196 C120 184 200 184 260 196 V210 C200 198 120 198 60 210 Z" fill="' + a.b + '" opacity=".9"/>';
    } else if (a.k === 'denim' || a.k === 'denim2') {
      for (y = 104; y < 282; y += 7) s += '<path d="M60 ' + y + ' H260" stroke="rgba(255,255,255,.05)" stroke-width="2.4"/>';
    }
    return s;
  }
  function foldsArt(dark) {
    return '<g fill="none" stroke="' + dark + '" stroke-width="2.1" opacity=".5" stroke-linecap="round">' +
      '<path d="M128 178 C133 200 134 222 132 242"/><path d="M194 176 C190 198 189 220 191 240"/>' +
      '<path d="M140 238 C152 242 170 242 182 238" opacity=".6"/>' +
      '<path d="M124 150 C129 162 131 172 132 182" opacity=".7"/><path d="M198 150 C193 162 191 172 190 182" opacity=".7"/></g>' +
      '<path d="M129 160 C143 168 177 168 193 160 C185 174 137 174 129 160 Z" fill="' + dark + '" opacity=".20"/>';
  }
  function collarCrew(dark, trim) {
    return '<path d="M142 101 C148 115 172 115 178 101 C177 122 143 122 142 101 Z" fill="' + dark + '"/>' +
      (trim ? '<path d="M145 105 C151 114 169 114 175 105" fill="none" stroke="' + trim + '" stroke-width="2.4"/>' : '');
  }
  function collarStand(dark, trim) {
    return '<path d="M141 98 H179 L177 122 H143 Z" fill="' + dark + '"/>' +
      '<path d="M141 98 H160 L160 122 H143 Z" fill="' + tone(dark, 0.16) + '"/>' +
      (trim ? '<path d="M142 108 H178" stroke="' + trim + '" stroke-width="3.4"/>' : '');
  }
  function collarShirt(dark, inner) {
    return (inner ? '<path d="M146 104 L160 134 L174 104 C168 110 152 110 146 104 Z" fill="' + inner + '"/>' : '') +
      '<path d="M144 102 L160 130 L149 138 L135 110 Z" fill="' + dark + '"/>' +
      '<path d="M176 102 L160 130 L171 138 L185 110 Z" fill="' + tone(dark, -0.12) + '"/>';
  }
  function hemBand(a, hem, h, base, stripe) {
    return ribArt(112, hem - h, 96, h, base, tone(base, -0.22)) +
      (stripe ? '<rect x="112" y="' + (hem - h + 5) + '" width="96" height="5" fill="' + stripe + '"/>' : '');
  }

  function topDetails(a, ctx) {
    var hem = topHem(a), C = function (i) { return clipG(ctx.torso, i); };
    var s = foldsArt(a.d || tone(a.c, -0.3));
    switch (a.k) {
      case 'tee0':
        return s + collarCrew(a.d, AQUA) +
          '<circle cx="160" cy="182" r="24" fill="' + CREAM + '"/>' +
          '<circle cx="160" cy="182" r="24" fill="none" stroke="' + a.d + '" stroke-width="2.4"/>' +
          cursorArt(151, 165, 1.25, a.a, '#1b2a23') +
          '<g fill="' + AQUA + '"><rect x="138" y="222" width="44" height="5" rx="2.5"/><rect x="147" y="232" width="26" height="5" rx="2.5" opacity=".7"/></g>' +
          '<path d="M119 ' + (hem - 8) + ' H201" stroke="' + a.d + '" stroke-width="2.6"/>';
      case 'tee':
        return s + collarCrew(a.d, a.a) +
          '<rect x="128" y="142" width="64" height="66" rx="7" fill="#14201b"/>' +
          barsArt(140, 196, 1.15, [AQUA, '#4d7fa8', CORAL]) +
          '<g fill="' + CREAM + '"><rect x="136" y="150" width="30" height="5" rx="2.5"/><circle cx="183" cy="152" r="3.4" fill="' + CORAL + '"/></g>' +
          '<path d="M119 ' + (hem - 8) + ' H201" stroke="' + a.d + '" stroke-width="2.6"/>';
      case 'hoodie': case 'hoodie2': {
        var hood = a.k === 'hoodie2' ? a.b : a.d;
        return s + '<path d="M139 103 C145 121 175 121 181 103 C180 130 140 130 139 103 Z" fill="' + hood + '"/>' +
          '<path d="M146 108 C151 117 169 117 174 108 C172 122 148 122 146 108 Z" fill="' + tone(hood, -0.28) + '"/>' +
          '<g fill="none" stroke="' + CREAM + '" stroke-width="2.8" stroke-linecap="round">' +
          '<path d="M151 120 C149 134 149 145 151 156"/><path d="M169 120 C171 134 171 145 169 156"/></g>' +
          '<g fill="' + (a.k === 'hoodie2' ? '#262a33' : MARIGOLD) + '"><rect x="147.5" y="154" width="7" height="10" rx="3.5"/><rect x="165.5" y="154" width="7" height="10" rx="3.5"/></g>' +
          (a.k === 'hoodie' ? '<circle cx="160" cy="188" r="15" fill="none" stroke="' + CREAM + '" stroke-width="3.4"/>' + cursorArt(154, 177, 0.8, CREAM) : barsArt(146, 200, 0.85, [a.b, '#24508c', a.b])) +
          '<path d="M131 ' + hem + ' L140 214 H180 L189 ' + hem + ' Z" fill="' + (a.k === 'hoodie2' ? a.b : tone(a.c, 0.05)) + '"/>' +
          '<path d="M131 ' + hem + ' L140 214 H180 L189 ' + hem + '" fill="none" stroke="' + a.d + '" stroke-width="2.8"/>' +
          '<path d="M140 214 L153 232 M180 214 L167 232" stroke="' + a.d + '" stroke-width="2.8" fill="none"/>' +
          stitchArt('M136 ' + (hem - 4) + ' L143 219 H177 L184 ' + (hem - 4), tone(a.d, 0.25)) +
          C(hemBand(a, hem, 13, a.d));
      }
      case 'crew':
        return s + collarCrew(a.d, a.a) +
          '<path d="M150 120 L160 136 L170 120" fill="none" stroke="' + a.d + '" stroke-width="2.6"/>' +
          barsArt(176, 182, 0.62, [a.a, a.a, a.a]) + C(hemBand(a, hem, 17, a.d));
      case 'sweater':
        return s + collarCrew(a.d, a.b) + C(hemBand(a, hem, 16, a.d));
      case 'knit':
        return s + '<rect x="143" y="96" width="34" height="26" rx="9" fill="' + a.d + '"/>' +
          '<g stroke="' + tone(a.d, 0.3) + '" stroke-width="2">' +
          [150, 157, 164, 171].map(function (x) { return '<path d="M' + x + ' 99 V119"/>'; }).join('') + '</g>' +
          C(hemBand(a, hem, 16, a.d));
      case 'rugby':
        return s + collarShirt(CREAM, tone(a.a, -0.1)) +
          '<rect x="154" y="126" width="12" height="40" fill="' + CREAM + '"/>' +
          buttonsArt(160, [136, 150, 164], '#262a33') +
          '<path d="M119 ' + (hem - 8) + ' H201" stroke="' + a.d + '" stroke-width="2.6"/>';
      case 'flannel':
        return s + collarShirt(a.d, '#262a33') +
          '<path d="M160 128 V' + hem + '" stroke="' + a.d + '" stroke-width="5"/>' +
          buttonsArt(160, [150, 180, 210, 240, 264], '#2b211c') +
          pocketArt(128, 158, 24, 28, tone(a.c, -0.06), a.d, 1) + pocketArt(170, 158, 24, 28, tone(a.c, -0.06), a.d, 1);
      case 'utility':
        return s + collarShirt(a.d, '#3a3a32') +
          '<path d="M160 128 V' + hem + '" stroke="' + a.d + '" stroke-width="5"/>' +
          buttonsArt(160, [148, 196, 244], a.a) +
          pocketArt(124, 150, 27, 32, tone(a.c, 0.05), a.d, 1) + pocketArt(170, 150, 27, 32, tone(a.c, 0.05), a.d, 1) +
          pocketArt(122, 214, 29, 38, tone(a.c, 0.05), a.d, 1) + pocketArt(170, 214, 29, 38, tone(a.c, 0.05), a.d, 1) +
          '<rect x="112" y="196" width="96" height="7" fill="' + a.d + '" opacity=".55"/>';
      case 'track':
        return s + collarStand(a.d, a.a) + zipArt(160, 118, hem - 14, '#dfe6ea', a.d) +
          '<g fill="none" stroke="' + a.a + '" stroke-width="4"><path d="M108 136 C126 126 142 122 156 122"/><path d="M212 136 C194 126 178 122 164 122"/></g>' +
          '<g fill="none" stroke="' + a.d + '" stroke-width="3"><path d="M126 218 L143 209"/><path d="M194 218 L177 209"/></g>' +
          barsArt(178, 168, 0.55, [a.a, a.a, a.a]) + C(hemBand(a, hem, 15, a.d, a.a));
      case 'wind': case 'reflect':
        return s + collarStand(a.d, a.k === 'reflect' ? a.b : null) +
          zipArt(160, 118, hem - 12, '#dfe6ea', a.d) +
          '<g fill="none" stroke="' + a.d + '" stroke-width="3.2"><path d="M125 222 L143 212"/><path d="M195 222 L177 212"/></g>' +
          C(hemBand(a, hem, 13, a.d));
      case 'bomber':
        return s + '<path d="M141 102 C147 117 173 117 179 102 L176 124 C168 130 152 130 144 124 Z" fill="' + a.d + '"/>' +
          '<path d="M144 112 C151 119 169 119 176 112" fill="none" stroke="' + a.a + '" stroke-width="3"/>' +
          zipArt(160, 122, hem - 18, a.a, a.d) +
          '<path d="M122 216 L145 206 L148 216 L125 227 Z M198 216 L175 206 L172 216 L195 227 Z" fill="' + a.d + '"/>' +
          '<rect x="126" y="152" width="20" height="7" rx="3.5" fill="' + a.a + '" transform="rotate(-18 136 155)"/>' +
          C(hemBand(a, hem, 20, a.d, a.a));
      case 'puffer':
        return s + '<path d="M138 96 H182 L179 128 H141 Z" fill="' + a.d + '"/>' +
          '<path d="M138 96 H160 L160 128 H141 Z" fill="' + tone(a.d, 0.18) + '"/>' +
          '<path d="M140 112 H180" stroke="' + tone(a.d, -0.2) + '" stroke-width="4"/>' +
          zipArt(160, 122, hem - 6, '#2b211c', a.d) +
          '<g fill="none" stroke="' + a.d + '" stroke-width="4"><path d="M124 228 L142 218"/><path d="M196 228 L178 218"/></g>' +
          '<circle cx="184" cy="152" r="7" fill="#1b2a23"/>' + cursorArt(180.5, 146.5, 0.42, CREAM);
      case 'denim': case 'denim2': {
        var tee = a.k === 'denim' ? CREAM : a.a, st = '#d9a45c';
        return C('<path d="M141 100 H179 L184 ' + hem + ' H136 Z" fill="' + tee + '"/>' +
          '<path d="M141 100 L136 ' + hem + ' H104 V100 Z M179 100 L184 ' + hem + ' H216 V100 Z" fill="' + a.c + '"/>' +
          fabricArt(a) +
          '<path d="M160 100 C154 112 166 112 160 100" fill="' + tone(tee, -0.15) + '"/>' +
          '<path d="M146 104 C151 114 169 114 174 104 C172 120 148 120 146 104 Z" fill="' + tone(tee, -0.18) + '"/>') + s +
          (a.k === 'denim' ? barsArt(148, 206, 0.8, [AQUA, '#4d7fa8', CORAL]) : cursorArt(153, 172, 1, '#1b2a23')) +
          '<path d="M144 102 L128 112 L138 146 L149 128 Z" fill="' + a.d + '"/>' +
          '<path d="M176 102 L192 112 L182 146 L171 128 Z" fill="' + tone(a.d, -0.12) + '"/>' +
          stitchArt('M139 128 L135 ' + (hem - 6) + ' M181 128 L185 ' + (hem - 6), st) +
          stitchArt('M112 150 C130 142 140 142 142 144 M208 150 C190 142 180 142 178 144', st) +
          pocketArt(118, 162, 22, 26, tone(a.c, -0.05), a.d, 1) + pocketArt(181, 162, 22, 26, tone(a.c, -0.05), a.d, 1) +
          buttonsArt(137, [168, 198, 228, 252], '#c8a45c') +
          C('<rect x="112" y="' + (hem - 13) + '" width="24" height="13" fill="' + a.d + '"/><rect x="184" y="' + (hem - 13) + '" width="24" height="13" fill="' + a.d + '"/>');
      }
      case 'varsity': case 'launch': {
        var trim = a.k === 'varsity' ? a.b : a.b;
        return s + '<path d="M141 101 C147 116 173 116 179 101 L176 123 C168 129 152 129 144 123 Z" fill="' + CREAM + '"/>' +
          '<path d="M143 111 C150 118 170 118 177 111" fill="none" stroke="' + trim + '" stroke-width="4"/>' +
          '<path d="M160 122 V' + (hem - 16) + '" stroke="' + CREAM + '" stroke-width="4.4"/>' +
          buttonsArt(160, [142, 172, 202, 230], '#d8d2c2') +
          (a.k === 'varsity'
            ? '<text x="185" y="196" font-family="Georgia,serif" font-size="46" font-weight="bold" fill="' + a.a + '" stroke="' + CREAM + '" stroke-width="1.4" text-anchor="middle">D</text>' +
              '<g fill="none" stroke="' + CREAM + '" stroke-width="3"><path d="M124 220 L142 211"/><path d="M196 220 L178 211"/></g>'
            : star(186, 170, 18, a.a) + star(186, 170, 18, 'none') +
              '<text x="138" y="228" font-family="Arial,sans-serif" font-size="32" font-weight="bold" fill="' + a.a + '" text-anchor="middle">47</text>' +
              '<g fill="' + AQUA + '"><circle cx="132" cy="152" r="3"/><circle cx="144" cy="140" r="2.4"/><circle cx="188" cy="212" r="2.6"/></g>') +
          C(hemBand(a, hem, 18, CREAM, trim));
      }
      case 'jersey':
        return s + '<path d="M143 101 L160 128 L177 101 L183 108 L160 142 L137 108 Z" fill="' + a.a + '"/>' +
          '<text x="160" y="196" font-family="Arial,sans-serif" font-size="52" font-weight="bold" fill="' + CREAM + '" stroke="' + a.a + '" stroke-width="1.6" text-anchor="middle">10</text>' +
          '<g fill="' + a.a + '"><rect x="136" y="226" width="48" height="5" rx="2.5"/></g>' +
          star(188, 152, 8, a.a) + '<path d="M119 ' + (hem - 8) + ' H201" stroke="' + a.a + '" stroke-width="3.4"/>';
      case 'bowling':
        return s + collarShirt(a.a, CREAM) +
          '<path d="M160 130 V' + hem + '" stroke="' + a.d + '" stroke-width="4.4"/>' +
          buttonsArt(160, [156, 186, 216, 246], '#1b2a23') +
          pocketArt(170, 158, 20, 22, tone(a.c, -0.08), a.d) +
          '<circle cx="145" cy="176" r="11" fill="' + CORAL + '"/>' + cursorArt(140.5, 167, 0.62, CREAM);
      case 'blazer':
        return C('<path d="M140 100 H180 L176 ' + hem + ' H144 Z" fill="' + CREAM + '"/>' +
          '<path d="M140 100 L160 156 L146 ' + hem + ' H104 V100 Z M180 100 L160 156 L174 ' + hem + ' H216 V100 Z" fill="' + a.c + '"/>') + s +
          '<path d="M145 102 L160 122 L175 102 L168 100 L160 108 L152 100 Z" fill="#ffffff"/>' +
          '<path d="M155 108 H165 L163 122 L167 176 L160 188 L153 176 L157 122 Z" fill="' + a.a + '"/>' +
          '<path d="M156 132 L164 126 M155 152 L165 146" stroke="' + AQUA + '" stroke-width="3"/>' +
          '<path d="M144 102 L160 158 L141 166 L128 114 Z" fill="' + a.d + '"/>' +
          '<path d="M176 102 L160 158 L179 166 L192 114 Z" fill="' + tone(a.d, -0.14) + '"/>' +
          buttonsArt(160, [212], '#14161a') +
          '<path d="M120 226 H146 M174 226 H200" stroke="' + a.d + '" stroke-width="5"/>' +
          '<path d="M180 176 L198 172 L196 184 L182 186 Z" fill="' + CORAL + '"/>';
      case 'coat':
        return C('<path d="M140 100 H180 L176 ' + hem + ' H144 Z" fill="#e6d7ba"/>' +
          '<path d="M140 100 L160 150 L148 ' + hem + ' H104 V100 Z M180 100 L160 150 L172 ' + hem + ' H216 V100 Z" fill="' + a.c + '"/>') + s +
          collarCrew('#c9b48d', null) +
          '<path d="M143 102 L160 152 L140 162 L126 112 Z" fill="' + a.d + '"/>' +
          '<path d="M177 102 L160 152 L180 162 L194 112 Z" fill="' + tone(a.d, -0.14) + '"/>' +
          barsArt(148, 216, 0.8, [AQUA, '#4d7fa8', CORAL]) +
          '<rect x="182" y="182" width="15" height="6" fill="' + a.a + '"/>';
      case 'poster':
        return s + collarStand(a.d, CORAL) + zipArt(160, 120, hem - 10, CREAM, a.d);
      default:
        return s + collarCrew(a.d, a.a);
    }
  }

  function sleeveArt(a, side, ctx) {
    var bulk = a.k === 'puffer' ? 7 : a.k === 'coat' || a.k === 'blazer' ? 2 : 0;
    var path = sleevePath(side, bulk), col = sleeveColour(a, side);
    var dark = (a.s && col === a.s && a.sleeveDark) ? a.sleeveDark : tone(col, -0.24);
    var clip = side === 'L' ? ctx.sleeveL : ctx.sleeveR;
    var s = '<path d="' + path + '" fill="' + col + '"/>';
    /* Prints follow the garment; split and panel tops keep clean sleeves */
    if (['rugby', 'sweater', 'flannel', 'puffer', 'reflect', 'knit', 'wind', 'denim', 'denim2'].indexOf(a.k) >= 0) {
      s += clipG(clip, fabricArt(a));
    }
    if (a.k === 'track' || a.k === 'poster') {
      var stripe = a.k === 'track' ? a.a : CORAL;
      s += clipG(clip, side === 'L'
        ? '<path d="M92 118 C83 170 83 228 89 278" fill="none" stroke="' + stripe + '" stroke-width="7"/>' +
          '<path d="M101 116 C92 170 92 228 98 278" fill="none" stroke="' + CREAM + '" stroke-width="3"/>'
        : '<path d="M228 118 C237 168 237 224 229 272" fill="none" stroke="' + stripe + '" stroke-width="7"/>' +
          '<path d="M219 116 C228 168 228 224 220 270" fill="none" stroke="' + CREAM + '" stroke-width="3"/>');
    }
    if (a.k === 'launch' && side === 'L') s += star(96, 176, 10, a.a);
    if (a.k === 'varsity' && side === 'R') s += '<text x="224" y="188" font-family="Arial,sans-serif" font-size="19" font-weight="bold" fill="' + a.b + '" text-anchor="middle">10</text>';
    if (a.k === 'bomber' && side === 'L') {
      s += '<rect x="82" y="168" width="17" height="34" rx="5" fill="' + a.d + '" transform="rotate(4 90 185)"/>' +
        '<path d="M90 172 V198" stroke="' + a.a + '" stroke-width="2.6" stroke-dasharray="3 3"/>';
    }
    s += '<path d="' + path + '" fill="url(#' + ctx.sheen + ')"/>';
    s += '<g fill="none" stroke="' + dark + '" stroke-width="2" opacity=".75" stroke-linecap="round">' + (side === 'L'
      ? '<path d="M83 206 C92 211 101 212 108 210"/><path d="M85 222 C93 226 101 227 108 225"/><path d="M112 118 C105 138 102 158 103 178"/>'
      : '<path d="M213 202 C222 206 231 206 237 202"/><path d="M211 218 C220 222 228 222 235 218"/><path d="M208 118 C215 138 218 158 217 178"/>') + '</g>';
    /* cuff, cut to the wrist it ends at */
    var cuff = (a.k === 'varsity' || a.k === 'launch') ? CREAM : a.k === 'puffer' ? a.d : dark;
    var cuffStripe = (a.k === 'varsity' || a.k === 'launch') ? a.b : a.k === 'track' ? a.a : null;
    s += clipG(clip, side === 'L'
      ? ribArt(78, 256, 42, 22, cuff, tone(cuff, -0.2)) + (cuffStripe ? '<rect x="78" y="261" width="42" height="5" fill="' + cuffStripe + '"/>' : '')
      : ribArt(200, 250, 42, 22, cuff, tone(cuff, -0.2)) + (cuffStripe ? '<rect x="200" y="255" width="42" height="5" fill="' + cuffStripe + '"/>' : ''));
    if (a.k === 'denim' || a.k === 'denim2' || a.k === 'blazer' || a.k === 'coat') {
      s += buttonsArt(side === 'L' ? 104 : 212, [side === 'L' ? 266 : 260], a.k === 'blazer' || a.k === 'coat' ? '#14161a' : '#c8a45c');
    }
    return s;
  }

  function topArt(a, ctx) {
    var hem = topHem(a), path = torsoPath(!!a.short, hem), s = '';
    if (a.k === 'hoodie' || a.k === 'hoodie2' || a.k === 'wind') {
      var hood = a.k === 'hoodie2' ? a.b : a.d;
      s += '<path d="M124 132 C115 102 131 82 160 82 C189 82 205 102 196 132 C188 118 175 111 160 111 ' +
        'C145 111 132 118 124 132 Z" fill="' + hood + '"/>' +
        '<path d="M131 126 C126 104 139 89 160 89 C181 89 194 104 189 126 C181 114 171 109 160 109 ' +
        'C149 109 139 114 131 126 Z" fill="' + tone(hood, 0.14) + '"/>' +
        '<path d="M160 84 C158 94 158 102 160 110" stroke="' + tone(hood, -0.25) + '" stroke-width="2.6" fill="none"/>';
    }
    if (a.k === 'coat') {
      /* skirt of the coat, behind the hands and over the thighs */
      s += '<path d="M117 240 H203 C207 282 210 318 212 352 C194 360 176 358 162 352 L160 300 L158 352 ' +
        'C144 358 126 360 108 352 C110 318 113 282 117 240 Z" fill="' + a.c + '"/>' +
        '<path d="M117 240 H203 C207 282 210 318 212 352 C194 360 176 358 162 352 L160 300 L158 352 ' +
        'C144 358 126 360 108 352 C110 318 113 282 117 240 Z" fill="url(#' + ctx.sheen + ')"/>' +
        '<path d="M160 252 V352" stroke="' + a.d + '" stroke-width="4.4"/>' +
        buttonsArt(150, [272, 302], '#14161a') + buttonsArt(170, [272, 302], '#14161a') +
        '<path d="M118 292 L140 284 M202 292 L180 284" stroke="' + a.d + '" stroke-width="5" fill="none"/>' +
        '<g fill="none" stroke="' + a.d + '" stroke-width="2.2" opacity=".6"><path d="M130 262 C128 296 127 324 129 350"/><path d="M190 262 C192 296 193 324 191 350"/></g>';
    }
    s += '<path d="' + path + '" fill="' + a.c + '"/>';
    if (a.k !== 'denim' && a.k !== 'denim2' && a.k !== 'blazer' && a.k !== 'coat') s += clipG(ctx.torso, fabricArt(a));
    s += '<path d="' + path + '" fill="url(#' + ctx.sheen + ')"/>';
    if (a.short) {
      /* sleeve hems and shoulder seams on the short-sleeve silhouette */
      var sd = a.k === 'bowling' ? tone(a.a, -0.2) : a.d;
      s += '<path d="M86 176 L115 184 L114 193 L87 185 Z" fill="' + sd + '"/>' +
        '<path d="M235 177 L206 185 L207 194 L234 186 Z" fill="' + sd + '"/>' +
        (a.k === 'jersey' ? '<path d="M85 166 L116 174 L115 180 L86 172 Z M236 167 L205 175 L206 181 L235 173 Z" fill="' + a.a + '"/>' : '') +
        '<g fill="none" stroke="' + sd + '" stroke-width="2.4" opacity=".85">' +
        '<path d="M110 116 C104 132 102 148 104 164"/><path d="M210 116 C216 132 218 148 216 164"/></g>';
    }
    s += topDetails(a, ctx);
    if (a.k === 'denim' || a.k === 'denim2' || a.k === 'blazer' || a.k === 'coat') {
      s += '<path d="' + path + '" fill="url(#' + ctx.sheen + ')" opacity=".65"/>';
    }
    return s;
  }

  /* ---------- bottoms ---------- */
  function bottomsWidth(a) {
    if (a.wide) return 11;
    if (a.k === 'cargo' || a.k === 'camo' || a.k === 'poster') return 5;
    if (a.k === 'track' || a.jogger) return 3;
    return 0;
  }
  function legPrint(a) {
    var s = '', r, c, x;
    if (a.k === 'camo') {
      [[126, 292, 26, 13, -18], [188, 282, 24, 12, 22], [140, 356, 28, 14, 14], [196, 368, 25, 13, -24],
       [122, 428, 24, 12, 26], [182, 446, 27, 13, -12], [152, 312, 18, 9, 40], [170, 410, 19, 10, 30],
       [128, 474, 20, 10, -30], [202, 316, 18, 9, 12]].forEach(function (p, i) {
        s += '<ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="' + p[2] + '" ry="' + p[3] + '" fill="' +
          [a.a, a.b, tone(a.a, -0.2)][i % 3] + '" transform="rotate(' + p[4] + ' ' + p[0] + ' ' + p[1] + ')"/>';
      });
    } else if (a.k === 'checker') {
      for (r = 0; r < 13; r++) for (c = 0; c < 7; c++) if ((r + c) % 2) {
        s += '<rect x="' + (102 + c * 18) + '" y="' + (240 + r * 20) + '" width="18" height="20" fill="' + a.a + '"/>';
      }
    } else if (a.k === 'pinstripe') {
      s += '<g stroke="' + a.a + '" stroke-width="2" opacity=".8">';
      for (x = 112; x < 218; x += 11) s += '<path d="M' + x + ' 238 L' + (x + (x < 160 ? -3 : 3)) + ' 490"/>';
      s += '</g>';
    } else if (a.k === 'patch') {
      s += '<rect x="100" y="306" width="62" height="82" fill="' + a.a + '"/>' +
        '<rect x="162" y="282" width="60" height="74" fill="' + a.b + '"/>' +
        '<rect x="100" y="430" width="60" height="62" fill="' + a.b + '"/>' +
        '<rect x="164" y="404" width="58" height="58" fill="' + a.a + '"/>' +
        stitchArt('M100 306 H162 V388 M162 282 H222 M162 356 H222 M100 430 H160 M164 404 H222 M164 462 H222', '#e8c9a0');
    } else if (a.k === 'reflect') {
      s += '<rect x="96" y="398" width="128" height="13" fill="' + a.a + '"/>' +
        '<rect x="96" y="414" width="128" height="5" fill="' + AQUA + '"/>' +
        '<rect x="96" y="452" width="128" height="10" fill="' + a.a + '"/>';
    } else if (a.k === 'poster') {
      s += '<rect x="96" y="236" width="34" height="256" fill="' + a.a + '"/>' +
        '<rect x="192" y="236" width="34" height="256" fill="' + a.b + '"/>' +
        '<circle cx="144" cy="360" r="14" fill="' + CREAM + '"/>' + cursorArt(138.5, 350, 0.72, '#1b2a23');
    } else if (a.k === 'jeans') {
      /* worn fade down the front of each thigh */
      s += '<ellipse cx="132" cy="340" rx="15" ry="66" fill="rgba(215,228,245,.09)"/>' +
        '<ellipse cx="190" cy="340" rx="15" ry="66" fill="rgba(215,228,245,.07)"/>';
    }
    return s;
  }
  function legArt(id, ctx) {
    var a = artOf(id) || { k: 'jeans', c: '#2c3850', d: '#24304a' };
    var w = bottomsWidth(a), s = '';
    s += '<path d="M' + (118 - w) + ' 230 H' + (202 + w) + ' C' + (204 + w) + ' 250 ' + (202 + w) +
      ' 266 196 278 L124 278 C' + (118 - w) + ' 266 ' + (116 - w) + ' 250 ' + (118 - w) + ' 230 Z" fill="' + a.c + '"/>';
    ['L', 'R'].forEach(function (side) {
      var path = legPathSide(side, w), clip = side === 'L' ? ctx.legL : ctx.legR;
      var L = side === 'L';
      s += '<path d="' + path + '" fill="' + a.c + '"/>' + clipG(clip, legPrint(a));
      if (a.k === 'track') {
        s += clipG(clip, L
          ? '<path d="M114 238 C108 320 106 404 108 486" fill="none" stroke="' + a.a + '" stroke-width="8"/>' +
            '<path d="M123 238 C117 320 115 404 117 486" fill="none" stroke="' + a.a + '" stroke-width="3.4"/>'
          : '<path d="M206 238 C212 320 214 404 212 486" fill="none" stroke="' + a.a + '" stroke-width="8"/>' +
            '<path d="M197 238 C203 320 205 404 203 486" fill="none" stroke="' + a.a + '" stroke-width="3.4"/>');
      }
      s += '<path d="' + path + '" fill="url(#' + ctx.sheen + ')"/>';
      /* knee, crease and fabric folds */
      s += '<g fill="none" stroke="' + a.d + '" stroke-width="2.1" opacity=".75" stroke-linecap="round">' + (L
        ? '<path d="M112 368 C121 374 134 374 142 369"/><path d="M115 304 C124 310 136 310 146 305" opacity=".55"/><path d="M111 428 C119 433 130 433 137 429" opacity=".55"/>'
        : '<path d="M178 369 C186 374 199 374 208 368"/><path d="M174 305 C184 310 196 310 205 304" opacity=".55"/><path d="M183 429 C190 433 201 433 209 428" opacity=".55"/>') + '</g>';
      if (a.crease || a.k === 'pinstripe' || a.k === 'checker') {
        s += '<path d="' + (L ? 'M128 282 L126 478' : 'M192 282 L194 478') + '" stroke="' + a.d + '" stroke-width="2.6" opacity=".8"/>' +
          '<path d="' + (L ? 'M131 282 L129 478' : 'M195 282 L197 478') + '" stroke="rgba(255,255,255,.35)" stroke-width="1.6"/>';
      }
      if (a.k === 'cargo' || a.k === 'camo') {
        s += pocketArt(L ? 104 : 182, 330, 36, 46, tone(a.c, 0.05), a.d, 1) +
          '<path d="M' + (L ? 122 : 200) + ' 346 V372" stroke="' + a.d + '" stroke-width="2.2"/>';
        if (a.stars) s += star(L ? 122 : 200, 398, 10, a.a);
      }
      /* hem: cuffed denim, ribbed jogger, or a clean turn-up */
      if (a.jogger || a.k === 'track') {
        s += clipG(clip, ribArt(L ? 100 : 176, 458, 46, 28, a.d, tone(a.d, 0.25)));
      } else if (a.k === 'jeans' || a.k === 'patch') {
        s += clipG(clip, '<rect x="' + (L ? 96 : 172) + '" y="464" width="52" height="22" fill="' + tone(a.c, 0.20) + '"/>' +
          '<rect x="' + (L ? 96 : 172) + '" y="464" width="52" height="4" fill="' + a.d + '"/>') +
          stitchArt(L ? 'M104 478 H144' : 'M178 478 H218', '#d9a45c');
      } else {
        s += clipG(clip, '<rect x="' + (L ? 96 : 172) + '" y="468" width="52" height="18" fill="' + a.d + '"/>');
      }
    });
    /* waistband, fly, pockets, belt loops (the top hem covers the top) */
    var st = a.k === 'jeans' || a.k === 'patch' ? '#d9a45c' : tone(a.d, 0.3);
    s += '<rect x="' + (117 - w) + '" y="244" width="' + (86 + w * 2) + '" height="15" fill="' + a.d + '"/>' +
      stitchArt('M' + (119 - w) + ' 257 H' + (201 + w), st) +
      '<g fill="' + tone(a.d, 0.18) + '">' + [128, 146, 170, 188].map(function (x) {
        return '<rect x="' + x + '" y="243" width="6" height="18" rx="2"/>';
      }).join('') + '</g>' +
      '<circle cx="160" cy="251" r="3.6" fill="' + (a.a && a.stars ? a.a : '#c8a45c') + '"/>' +
      '<path d="M160 259 V288 C160 294 154 296 150 295" fill="none" stroke="' + a.d + '" stroke-width="2.8"/>' +
      stitchArt('M164 260 V286', st) +
      '<g fill="none" stroke="' + a.d + '" stroke-width="3">' +
      '<path d="M' + (121 - w) + ' 262 C134 264 141 270 143 282"/><path d="M' + (199 + w) + ' 262 C186 264 179 270 177 282"/></g>' +
      stitchArt('M' + (122 - w) + ' 267 C133 269 139 274 141 284 M' + (198 + w) + ' 267 C187 269 181 274 179 284', st) +
      '<g fill="#c8a45c"><circle cx="142" cy="281" r="2.2"/><circle cx="178" cy="281" r="2.2"/></g>';
    if (a.jogger || a.k === 'track') {
      s += '<g fill="none" stroke="' + CREAM + '" stroke-width="2.8" stroke-linecap="round">' +
        '<path d="M153 258 C151 268 151 276 153 284"/><path d="M167 258 C169 268 169 276 167 284"/></g>' +
        '<circle cx="153" cy="287" r="3" fill="' + (a.a || CREAM) + '"/><circle cx="167" cy="287" r="3" fill="' + (a.a || CREAM) + '"/>';
    }
    return s;
  }

  /* ---------- shoes ----------
     Front three-quarter shoes with a real upper, toe box, laces and a
     layered sole, grounded at y=514 under each ankle. */
  var ORIGINAL_SHOES = {
    'sneakers': { k: 'court', c: '#f2eee2', a: '#38e1c6', b: '#1b2a23' },
    'runners': { k: 'runner', c: '#c63a2a', a: '#f4f0e4' },
    'boots': { k: 'boot', c: '#a9763f', a: '#5d3f1e', sole: '#4a3520' },
    'hightops': { k: 'high', c: '#24365c', a: '#efe3cd' },
    'gold-shoes': { k: 'gold', c: '#e3ac3c', a: '#fff0c0', b: '#a8741a' }
  };
  function shoeArt(id, ctx) {
    var a = artOf(id) || ORIGINAL_SHOES[id] || ORIGINAL_SHOES.sneakers;
    return shoeOne(a, 124, -1, ctx, 'a') + shoeOne(a, 196, 1, ctx, 'b');
  }
  function shoeOne(a, cx, dir, ctx, tag) {
    var k = a.k, tall = k === 'boot' || k === 'high';
    var top = k === 'boot' ? 456 : k === 'high' ? 450 : k === 'skate' ? 466 : k === 'chunky' ? 468 : 472;
    var soleY = k === 'chunky' || k === 'star' || k === 'skate' ? 496 : 500;
    var w = k === 'chunky' || k === 'skate' ? 26 : k === 'boot' ? 21 : 23;
    var clip = 'shoe' + tag + ctx.u;
    var upper = 'M' + (cx - w) + ' ' + (soleY + 4) + ' C' + (cx - w - 2) + ' ' + (top + 22) + ' ' + (cx - 17) + ' ' + (top + 6) +
      ' ' + (cx - 12) + ' ' + top + ' L' + (cx + 12) + ' ' + top + ' C' + (cx + 17) + ' ' + (top + 6) + ' ' +
      (cx + w + 2) + ' ' + (top + 22) + ' ' + (cx + w) + ' ' + (soleY + 4) + ' Z';
    var s = '<clipPath id="' + clip + '"><path d="' + upper + '"/></clipPath>' +
      '<path d="' + upper + '" fill="' + a.c + '"/>';
    var inner = '';
    if (k === 'runner' || k === 'colour' || k === 'bolt' || k === 'gold') {
      inner += '<path d="M' + (cx - w - 4) + ' ' + soleY + ' C' + (cx - 8) + ' ' + (soleY - 20) + ' ' + (cx + 12) + ' ' +
        (soleY - 24) + ' ' + (cx + w + 4) + ' ' + (soleY - 18) + ' L' + (cx + w + 4) + ' ' + (soleY - 6) +
        ' C' + (cx + 8) + ' ' + (soleY - 12) + ' ' + (cx - 10) + ' ' + (soleY - 8) + ' ' + (cx - w - 4) + ' ' + (soleY + 4) + ' Z" fill="' + a.a + '"/>';
      for (var y = top + 6; y < soleY; y += 6) {
        inner += '<path d="M' + (cx - w - 4) + ' ' + y + ' C' + (cx - 8) + ' ' + (y - 4) + ' ' + (cx + 8) + ' ' + (y + 4) + ' ' + (cx + w + 4) + ' ' + y + '" fill="none" stroke="rgba(0,0,0,.16)" stroke-width="2"/>';
      }
    }
    if (k === 'colour') {
      inner += '<rect x="' + cx + '" y="' + (top - 4) + '" width="' + (w + 6) + '" height="70" fill="' + a.a + '"/>' +
        '<path d="M' + (cx - w - 4) + ' ' + (soleY - 16) + ' H' + (cx + w + 4) + ' V' + (soleY + 6) + ' H' + (cx - w - 4) + ' Z" fill="' + a.b + '"/>';
    }
    if (k === 'chunky') {
      inner += '<path d="M' + (cx - w - 4) + ' ' + (top + 16) + ' H' + (cx + w + 4) + ' V' + (top + 28) + ' H' + (cx - w - 4) + ' Z" fill="' + a.a + '"/>' +
        '<circle cx="' + (cx + dir * 14) + '" cy="' + (soleY - 10) + '" r="7" fill="' + a.b + '"/>';
    }
    if (k === 'court' || k === 'canvas' || k === 'skate' || k === 'star') {
      inner += '<path d="M' + (cx - w - 4) + ' ' + (soleY - 13) + ' C' + (cx - 10) + ' ' + (soleY - 20) + ' ' + (cx + 10) + ' ' +
        (soleY - 20) + ' ' + (cx + w + 4) + ' ' + (soleY - 13) + ' L' + (cx + w + 4) + ' ' + (soleY + 6) + ' H' + (cx - w - 4) + ' Z" fill="' +
        (k === 'court' ? '#e2dcc9' : CREAM) + '"/>' +
        '<path d="M' + (cx - w - 4) + ' ' + (soleY - 13) + ' C' + (cx - 10) + ' ' + (soleY - 20) + ' ' + (cx + 10) + ' ' +
        (soleY - 20) + ' ' + (cx + w + 4) + ' ' + (soleY - 13) + '" fill="none" stroke="' + tone(a.c, -0.3) + '" stroke-width="2.4"/>';
    }
    if (k === 'court') inner += '<path d="M' + (cx + dir * 8) + ' ' + top + ' L' + (cx + dir * (w + 4)) + ' ' + (soleY - 14) + ' L' + (cx + dir * 16) + ' ' + (soleY - 12) + ' L' + (cx + dir * 2) + ' ' + top + ' Z" fill="' + a.a + '"/>';
    if (k === 'star') inner += star(cx + dir * 13, soleY - 26, 9, a.a) + '<rect x="' + (cx - w - 4) + '" y="' + (soleY - 8) + '" width="' + (w * 2 + 8) + '" height="7" fill="' + a.b + '"/>';
    if (k === 'bolt') inner += '<path d="M' + (cx + 6) + ' ' + (top + 2) + ' l-13 20 h9 l-5 14 l20 -24 h-10 l7 -10 Z" fill="' + a.a + '"/>';
    if (k === 'gold') inner += '<path d="M' + (cx - 14) + ' ' + (soleY + 4) + ' L' + (cx + 2) + ' ' + top + ' L' + (cx + 10) + ' ' + top + ' L' + (cx - 2) + ' ' + (soleY + 4) + ' Z" fill="rgba(255,246,210,.75)"/>';
    s += clipG(clip, inner) + '<path d="' + upper + '" fill="url(#' + ctx.sheen + ')"/>';
    /* collar opening, tongue and laces */
    s += '<ellipse cx="' + cx + '" cy="' + (top + 1) + '" rx="12" ry="5" fill="' + tone(a.c, -0.42) + '"/>';
    if (tall) {
      s += '<path d="M' + (cx - 16) + ' ' + (top + 14) + ' C' + (cx - 6) + ' ' + (top + 9) + ' ' + (cx + 6) + ' ' + (top + 9) + ' ' +
        (cx + 16) + ' ' + (top + 14) + ' L' + (cx + 16) + ' ' + (top + 26) + ' C' + (cx + 6) + ' ' + (top + 21) + ' ' + (cx - 6) + ' ' +
        (top + 21) + ' ' + (cx - 16) + ' ' + (top + 26) + ' Z" fill="' + (k === 'high' ? a.a : tone(a.c, -0.2)) + '"/>' +
        (k === 'high' ? '<rect x="' + (cx - 7) + '" y="' + (top + 11) + '" width="14" height="13" rx="3" fill="#1b2a23"/><rect x="' + (cx - 2.5) + '" y="' + (top + 14) + '" width="5" height="7" fill="' + AQUA + '"/>' : '');
    }
    var ly = tall ? top + 30 : top + 7, rows = tall ? 4 : 3, laces = '';
    for (var i = 0; i < rows; i++) {
      var yy = ly + i * 7, half = 9 - i * 0.7;
      laces += '<path d="M' + (cx - half) + ' ' + yy + ' H' + (cx + half) + '"/>' +
        '<circle cx="' + (cx - half - 3) + '" cy="' + yy + '" r="1.7" fill="' + tone(a.c, -0.45) + '" stroke="none"/>' +
        '<circle cx="' + (cx + half + 3) + '" cy="' + yy + '" r="1.7" fill="' + tone(a.c, -0.45) + '" stroke="none"/>';
    }
    s += '<path d="M' + (cx - 10) + ' ' + (ly - 5) + ' H' + (cx + 10) + ' L' + (cx + 7) + ' ' + (ly + rows * 7) + ' H' + (cx - 7) + ' Z" fill="' + tone(a.c, -0.28) + '" opacity=".65"/>' +
      '<g stroke="' + (k === 'boot' ? a.a : k === 'canvas' || k === 'skate' ? a.a : k === 'court' || k === 'chunky' || k === 'star' ? '#5b6a62' : CREAM) + '" stroke-width="2.9" stroke-linecap="round">' + laces + '</g>';
    /* layered sole */
    var sole = a.sole || (k === 'boot' ? '#c9a972' : k === 'high' && a.c === '#6e2430' ? '#262a33' : '#f6f2e6');
    s += '<path d="M' + (cx - w - 3) + ' ' + soleY + ' H' + (cx + w + 3) + ' C' + (cx + w + 6) + ' ' + soleY + ' ' + (cx + w + 6) + ' ' +
      (soleY + 8) + ' ' + (cx + w + 2) + ' ' + (soleY + 12) + ' C' + (cx + 12) + ' ' + (soleY + 16) + ' ' + (cx - 12) + ' ' + (soleY + 16) + ' ' +
      (cx - w - 2) + ' ' + (soleY + 12) + ' C' + (cx - w - 6) + ' ' + (soleY + 8) + ' ' + (cx - w - 6) + ' ' + soleY + ' ' + (cx - w - 3) + ' ' + soleY + ' Z" fill="' + sole + '"/>' +
      '<path d="M' + (cx - w - 4) + ' ' + (soleY + 7) + ' C' + (cx - 10) + ' ' + (soleY + 3) + ' ' + (cx + 10) + ' ' + (soleY + 11) + ' ' +
      (cx + w + 4) + ' ' + (soleY + 6) + '" fill="none" stroke="' + (k === 'boot' ? tone(sole, -0.3) : a.a || CORAL) + '" stroke-width="3.6"/>' +
      '<path d="M' + (cx - w) + ' ' + (soleY + 13) + ' H' + (cx + w) + '" stroke="rgba(20,24,20,.28)" stroke-width="2.4"/>';
    if (k === 'boot') {
      s += '<g fill="' + tone(sole, -0.35) + '">' + [-18, -6, 6, 16].map(function (o) {
        return '<rect x="' + (cx + o) + '" y="' + (soleY + 12) + '" width="7" height="6" rx="2"/>';
      }).join('') + '</g>';
    }
    if (k === 'chunky') s += '<circle cx="' + (cx + dir * 15) + '" cy="' + (soleY + 7) + '" r="5.5" fill="' + a.b + '"/>';
    return s;
  }

  /* ---------- hats and glasses ----------
     Cut to the head: hairline y=45, ears x=135/185, eyes y=70. */
  var ORIGINAL_HATS = {
    'cap': { k: 'cap2', c: '#24365c', d: '#182544', a: '#ff6a59', brim: '#e05a3e' },
    'beanie': { k: 'beanie', c: '#14706a', d: '#0d4f4b', a: '#38e1c6' },
    'bucket': { k: 'bucket', c: '#d8c096', d: '#b3986c', a: '#14706a' },
    'grad': { k: 'grad', c: '#1d2126', d: '#12151a', a: '#ffc24b' },
    'crown': { k: 'crown', c: '#e9b44c', d: '#c98a12', a: '#38e1c6', b: '#ff6a59' }
  };
  function hatArt(id) {
    var a = artOf(id) || ORIGINAL_HATS[id];
    if (!a) return '';
    var sheenL = '<path d="M138 58 C136 38 146 28 156 26 C147 34 143 45 143 58 Z" fill="rgba(255,255,255,.22)"/>';
    switch (a.k) {
      case 'band':
        return '<path d="M133 50 C148 42 172 42 187 50 L188 65 C172 57 148 57 132 65 Z" fill="' + a.c + '"/>' +
          '<path d="M133 58 C148 51 172 51 187 58" fill="none" stroke="' + a.d + '" stroke-width="3"/>' +
          '<circle cx="187" cy="57" r="6" fill="' + a.d + '"/>' +
          '<path d="M190 52 L208 44 L203 60 L214 66 L194 72 Z" fill="' + a.c + '"/>' +
          '<path d="M194 66 L186 92 L196 94 L200 72 Z" fill="' + a.d + '"/>';
      case 'flat':
        return '<path d="M132 60 C134 38 148 28 166 29 C184 30 194 40 192 54 L184 60 Z" fill="' + a.c + '"/>' +
          '<g stroke="' + a.d + '" stroke-width="2" opacity=".7"><path d="M142 34 C140 44 140 52 142 60"/><path d="M162 30 C160 40 160 50 162 60"/><path d="M182 36 C184 44 184 52 182 58"/></g>' +
          sheenL + '<ellipse cx="168" cy="60" rx="34" ry="6.5" fill="' + a.d + '"/>' +
          '<circle cx="166" cy="33" r="4" fill="' + a.d + '"/>';
      case 'cap2':
        return '<path d="M133 58 C132 34 144 22 160 22 C176 22 188 34 187 58 Z" fill="' + a.c + '"/>' +
          '<path d="M160 22 C146 22 136 34 134 58 L146 58 C145 40 150 28 160 22 Z" fill="' + tone(a.c, 0.14) + '"/>' +
          '<path d="M174 58 C175 40 170 28 160 22 C174 22 186 34 187 58 Z" fill="' + tone(a.c, -0.16) + '"/>' +
          '<g fill="none" stroke="' + a.d + '" stroke-width="2.2"><path d="M160 24 V58"/><path d="M146 28 C143 38 142 48 143 58"/><path d="M174 28 C177 38 178 48 177 58"/></g>' +
          '<g fill="' + a.d + '"><circle cx="152" cy="36" r="1.8"/><circle cx="168" cy="36" r="1.8"/></g>' +
          '<circle cx="160" cy="23" r="4.4" fill="' + a.d + '"/>' + cursorArt(155, 36, 0.62, a.a) +
          '<path d="M128 57 C146 52 174 52 192 57 C196 64 188 68 160 68 C132 68 124 64 128 57 Z" fill="' + (a.brim || a.d) + '"/>' +
          '<path d="M134 60 C150 56 170 56 186 60" fill="none" stroke="rgba(0,0,0,.28)" stroke-width="2.2"/>';
      case 'beanie': case 'beanie2': {
        var ribs = '';
        for (var x = 140; x < 186; x += 6) ribs += '<path d="M' + x + ' 51 V64"/>';
        return (a.k === 'beanie' ? '<circle cx="160" cy="18" r="10" fill="' + a.a + '"/><g stroke="' + tone(a.a, -0.25) + '" stroke-width="2"><path d="M153 12 L160 24 M167 12 L160 24 M150 19 H170"/></g>' : '') +
          '<path d="M132 60 C130 34 143 21 160 21 C177 21 190 34 188 60 Z" fill="' + a.c + '"/>' +
          (a.k === 'beanie2' ? '<path d="M132 42 C148 36 172 36 188 42 L188 52 C172 46 148 46 132 52 Z" fill="' + a.a + '"/>' +
            '<path d="M137 29 C152 24 168 24 183 29 L185 35 C169 30 151 30 135 35 Z" fill="' + a.a + '"/>' : '') +
          '<g stroke="rgba(0,0,0,.20)" stroke-width="2.4" fill="none"><path d="M146 26 C143 37 142 48 143 58"/><path d="M160 23 V58"/><path d="M174 26 C177 37 178 48 177 58"/></g>' +
          sheenL + '<rect x="130" y="50" width="60" height="15" rx="7" fill="' + a.d + '"/>' +
          '<g stroke="' + tone(a.d, 0.3) + '" stroke-width="2">' + ribs + '</g>' +
          (a.k === 'beanie' ? '<rect x="172" y="53" width="13" height="9" rx="2" fill="' + CREAM + '"/>' + cursorArt(176.5, 54.5, 0.3, '#14706a') : '');
      }
      case 'beret':
        return '<ellipse cx="168" cy="40" rx="38" ry="16" fill="' + a.c + '" transform="rotate(-8 168 40)"/>' +
          '<ellipse cx="156" cy="33" rx="22" ry="8" fill="' + tone(a.c, 0.16) + '" transform="rotate(-8 156 33)"/>' +
          '<path d="M136 54 C152 47 172 47 186 54 L184 63 C170 57 152 57 138 63 Z" fill="' + a.d + '"/>' +
          '<path d="M162 26 C162 20 164 16 167 13" stroke="' + a.d + '" stroke-width="4" fill="none" stroke-linecap="round"/>';
      case 'fedora':
        return '<path d="M139 56 L143 24 C153 18 167 18 177 24 L181 56 Z" fill="' + a.c + '"/>' +
          '<path d="M139 56 L143 24 C148 21 153 19 158 19 L156 56 Z" fill="' + tone(a.c, 0.15) + '"/>' +
          '<path d="M150 24 C156 30 164 30 170 24 C166 34 154 34 150 24 Z" fill="' + a.d + '"/>' +
          '<rect x="138" y="44" width="44" height="11" fill="' + a.a + '"/>' +
          '<rect x="172" y="44" width="8" height="11" fill="' + tone(a.a, -0.25) + '"/>' +
          '<ellipse cx="160" cy="60" rx="47" ry="7.5" fill="' + a.d + '"/>' +
          '<ellipse cx="160" cy="57" rx="47" ry="7" fill="' + a.c + '"/>';
      case 'bucket': case 'bucket2':
        return '<path d="M139 58 L144 28 C154 22 166 22 176 28 L181 58 Z" fill="' + a.c + '"/>' +
          '<path d="M139 58 L144 28 C149 25 154 23 159 23 L157 58 Z" fill="' + tone(a.c, 0.13) + '"/>' +
          (a.k === 'bucket2' ? pocketArt(149, 38, 22, 17, a.d, tone(a.d, -0.2), 1)
            : '<rect x="141" y="48" width="38" height="8" fill="' + a.a + '"/>') +
          '<g fill="' + a.d + '"><circle cx="148" cy="36" r="2"/><circle cx="172" cy="36" r="2"/></g>' +
          '<path d="M118 53 C142 46 178 46 202 53 C208 62 196 67 160 67 C124 67 112 62 118 53 Z" fill="' + a.d + '"/>' +
          '<path d="M126 57 C148 52 172 52 194 57 M122 63 C146 58 174 58 198 63" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="2"/>' +
          (a.k === 'bucket2' ? '<path d="M130 68 C131 92 138 108 148 114 M190 68 C189 92 182 108 172 114" fill="none" stroke="' + a.a + '" stroke-width="2.8"/><circle cx="160" cy="116" r="4.4" fill="' + a.a + '"/>' : '');
      case 'grad':
        return '<path d="M136 62 C136 44 146 36 160 36 C174 36 184 44 184 62 L178 66 C168 60 152 60 142 66 Z" fill="' + a.d + '"/>' +
          '<polygon points="160,18 214,40 160,62 106,40" fill="' + a.c + '"/>' +
          '<polygon points="160,18 214,40 160,62 160,40" fill="' + tone(a.c, -0.25) + '"/>' +
          '<circle cx="160" cy="40" r="5" fill="' + a.d + '"/>' +
          '<path d="M160 40 C186 44 200 52 204 66" fill="none" stroke="' + a.a + '" stroke-width="3.4"/>' +
          '<path d="M198 64 h12 l-2 26 h-8 Z" fill="' + a.a + '"/><g stroke="' + tone(a.a, -0.3) + '" stroke-width="2"><path d="M202 68 V88 M206 68 V88"/></g>';
      case 'crown': case 'crown2': {
        var tall = a.k === 'crown2';
        return '<path d="M132 66 L127 ' + (tall ? 16 : 26) + ' L148 40 L160 ' + (tall ? 8 : 18) + ' L172 40 L193 ' +
          (tall ? 16 : 26) + ' L188 66 Z" fill="' + a.c + '"/>' +
          '<path d="M160 ' + (tall ? 8 : 18) + ' L172 40 L193 ' + (tall ? 16 : 26) + ' L188 66 H160 Z" fill="' + tone(a.c, -0.14) + '"/>' +
          '<g fill="' + tone(a.c, 0.25) + '"><circle cx="127" cy="' + (tall ? 14 : 24) + '" r="5"/><circle cx="160" cy="' + (tall ? 6 : 16) + '" r="5.6"/><circle cx="193" cy="' + (tall ? 14 : 24) + '" r="5"/></g>' +
          '<rect x="130" y="58" width="60" height="13" rx="5" fill="' + a.d + '"/>' +
          '<g><circle cx="160" cy="46" r="6.4" fill="' + a.a + '"/><circle cx="142" cy="53" r="5" fill="' + a.b + '"/>' +
          '<circle cx="178" cy="53" r="5" fill="#4d7fa8"/><circle cx="158" cy="44" r="2" fill="rgba(255,255,255,.8)"/></g>' +
          '<g fill="' + CREAM + '">' + [140, 160, 180].map(function (x) { return '<circle cx="' + x + '" cy="64.5" r="2.6"/>'; }).join('') + '</g>' +
          (tall ? star(160, 30, 8, CREAM) : '');
      }
      default: return '';
    }
  }

  var ORIGINAL_GLASSES = {
    'round': { k: 'round', c: '#2b2f38' },
    'shades': { k: 'shades', c: '#1d2126', a: '#38e1c6' },
    'star-shades': { k: 'starshades', c: '#e9b44c', a: '#2b211c' },
    'visor': { k: 'visor', c: '#123a36', a: '#38e1c6', b: '#ffc24b' }
  };
  function glassesArt(id) {
    var a = artOf(id) || ORIGINAL_GLASSES[id];
    if (!a) return '';
    var arms = '<g stroke="' + a.c + '" stroke-width="3.2" fill="none" stroke-linecap="round">' +
      '<path d="M138 68 L133 64"/><path d="M182 68 L187 64"/></g>';
    var glint = '<path d="M143 82 L152 63 L157 63 L148 82 Z M166 82 L175 63 L179 63 L171 82 Z" fill="rgba(255,255,255,.30)"/>';
    switch (a.k) {
      case 'round': case 'round2':
        return arms + '<g fill="rgba(200,230,225,.16)" stroke="' + a.c + '" stroke-width="' + (a.k === 'round2' ? 4.2 : 3) + '">' +
          '<circle cx="149.5" cy="72" r="11.5"/><circle cx="170.5" cy="72" r="11.5"/></g>' +
          '<path d="M161 68 C158 65 162 65 159 68" stroke="' + a.c + '" stroke-width="3" fill="none"/>' +
          '<path d="M159 67 H161" stroke="' + a.c + '" stroke-width="3.4"/>' +
          (a.k === 'round2' ? '<g stroke="' + a.a + '" stroke-width="3.4"><path d="M141 65 h8 M168 63 h8 M146 83 h7"/></g>' : glint);
      case 'square':
        return arms + '<g fill="' + (a.a || 'rgba(200,230,225,.15)') + '" stroke="' + a.c + '" stroke-width="3.8">' +
          '<rect x="138" y="62" width="21" height="19" rx="5"/><rect x="161" y="62" width="21" height="19" rx="5"/></g>' +
          '<path d="M159 67 H161" stroke="' + a.c + '" stroke-width="4"/>' + glint;
      case 'shades':
        return arms + '<g fill="' + a.c + '"><path d="M137 63 H159 L156 82 C150 86 142 85 139 80 Z"/>' +
          '<path d="M161 63 H183 L181 80 C178 85 170 86 164 82 Z"/></g>' +
          '<path d="M137 63 H183" stroke="' + a.c + '" stroke-width="4.4"/>' + glint +
          '<path d="M140 80 C146 83 152 83 156 80" stroke="' + a.a + '" stroke-width="2.4" fill="none"/>';
      case 'aviator':
        return '<path d="M136 62 H184 M138 67 H182" stroke="' + a.c + '" stroke-width="2.6"/>' +
          '<g fill="' + a.a + '" stroke="' + a.c + '" stroke-width="2.6">' +
          '<path d="M138 66 H158 L155 86 C149 90 142 88 140 82 Z"/><path d="M162 66 H182 L180 82 C178 88 171 90 165 86 Z"/></g>' + glint;
      case 'hex':
        return arms + '<g fill="rgba(255,220,205,.16)" stroke="' + a.c + '" stroke-width="3.2">' +
          '<polygon points="141,65 149.5,60 158,65 158,78 149.5,84 141,78"/>' +
          '<polygon points="162,65 170.5,60 179,65 179,78 170.5,84 162,78"/></g>' +
          '<path d="M158 68 H162" stroke="' + a.c + '" stroke-width="3.4"/>';
      case 'shield':
        return '<path d="M133 62 C150 56 170 56 187 62 L183 84 C168 90 152 90 137 84 Z" fill="' + a.c + '"/>' +
          '<path d="M140 66 L158 61 L146 86 L138 83 Z M168 60 L178 62 L166 87 L159 87 Z" fill="' + a.a + '" opacity=".9"/>' +
          '<path d="M133 62 C150 56 170 56 187 62" fill="none" stroke="#1b2a23" stroke-width="4"/>';
      case 'poster':
        return arms + '<rect x="137" y="61" width="22" height="21" rx="7" fill="rgba(220,240,210,.18)" stroke="' + a.c + '" stroke-width="4.4"/>' +
          '<rect x="161" y="61" width="22" height="21" rx="7" fill="rgba(255,220,205,.18)" stroke="' + a.a + '" stroke-width="4.4"/>' +
          '<path d="M159 68 H161" stroke="#1b2a23" stroke-width="4.4"/>';
      case 'starshades':
        return arms + '<polygon points="' + starPoints(149.5, 72, 17, 8) + '" fill="' + a.c + '"/>' +
          '<polygon points="' + starPoints(170.5, 72, 17, 8) + '" fill="' + a.c + '"/>' +
          '<circle cx="149.5" cy="72" r="7.6" fill="' + a.a + '"/><circle cx="170.5" cy="72" r="7.6" fill="' + a.a + '"/>' + glint;
      case 'visor':
        return '<path d="M132 60 C148 53 172 53 188 60 L185 86 C169 93 151 93 135 86 Z" fill="' + a.c + '" opacity=".94"/>' +
          '<path d="M132 60 C148 53 172 53 188 60" fill="none" stroke="' + a.a + '" stroke-width="4.4"/>' +
          barsArt(140, 84, 0.52, [a.a, a.a, a.b]) +
          '<g fill="' + a.a + '"><circle cx="178" cy="68" r="3"/><rect x="168" y="78" width="14" height="3.4" rx="1.7"/></g>' +
          '<path d="M188 66 L196 60" stroke="' + a.c + '" stroke-width="5"/>';
      default: return '';
    }
  }

  /* ---------- bags ----------
     Packs sit behind the torso with their sides, pockets and top handle
     showing; straps come over the shoulders in front. Totes hang from
     the right hand, duffels and cases stand on the floor. */
  var ORIGINAL_BAGS = {
    'canvas-pack': { k: 'pack', c: '#c99a3f', d: '#9c7427', a: '#6d4c33', flap: 1 },
    'tech-pack': { k: 'pack', c: '#22282e', d: '#151a1f', a: '#38e1c6', glow: 1 },
    'explorer-pack': { k: 'pack', c: '#3f5c40', d: '#2c4230', a: '#c8a45c', roll: 1 },
    'rocket-pack': { k: 'rocket', c: '#d8dde2', d: '#9aa4ae', a: '#ff6a59', b: '#38e1c6' }
  };
  function bagArtOf(id) { return artOf(id) || ORIGINAL_BAGS[id] || null; }
  function backpackArt(id, ctx) {
    var a = bagArtOf(id); if (!a) return '';
    if (a.k === 'tote') {
      return '<g><path d="M222 300 H288 L281 398 H229 Z" fill="' + a.c + '"/>' +
        '<path d="M222 300 H288 L281 398 H229 Z" fill="url(#' + ctx.sheen + ')"/>' +
        '<rect x="222" y="300" width="66" height="10" fill="' + a.d + '"/>' +
        '<rect x="238" y="326" width="36" height="42" rx="4" fill="#14201b"/>' + barsArt(244, 360, 0.72, [AQUA, '#4d7fa8', CORAL]) +
        stitchArt('M230 316 V390 M280 316 V390', a.d) + '</g>';
    }
    if (a.k === 'duffel') {
      return '<g><rect x="220" y="452" width="92" height="60" rx="28" fill="' + a.c + '"/>' +
        '<rect x="220" y="452" width="92" height="60" rx="28" fill="url(#' + ctx.sheen + ')"/>' +
        '<ellipse cx="228" cy="482" rx="10" ry="28" fill="' + a.d + '"/>' +
        '<path d="M246 452 V512 M288 452 V512" stroke="' + a.a + '" stroke-width="8"/>' +
        '<path d="M238 470 H300" stroke="' + a.d + '" stroke-width="4" stroke-dasharray="5 4"/>' +
        '<path d="M248 454 C256 434 278 434 286 454" fill="none" stroke="' + a.d + '" stroke-width="6.4"/>' +
        '<rect x="258" y="482" width="20" height="14" rx="3" fill="' + a.d + '"/>' + cursorArt(264, 484, 0.42, CREAM) + '</g>';
    }
    if (a.k === 'case') {
      var ribs = '';
      [424, 448, 472].forEach(function (y) { ribs += '<path d="M234 ' + y + ' H302"/>'; });
      return '<g><rect x="230" y="398" width="76" height="114" rx="12" fill="' + a.c + '"/>' +
        '<rect x="230" y="398" width="76" height="114" rx="12" fill="url(#' + ctx.sheen + ')"/>' +
        '<g stroke="' + a.d + '" stroke-width="7">' + ribs + '</g>' +
        '<rect x="250" y="378" width="36" height="24" rx="9" fill="none" stroke="' + a.c + '" stroke-width="7"/>' +
        '<g fill="' + a.d + '"><rect x="226" y="408" width="12" height="20" rx="3"/><rect x="298" y="408" width="12" height="20" rx="3"/></g>' +
        '<circle cx="268" cy="460" r="13" fill="' + a.d + '"/><circle cx="268" cy="460" r="8" fill="' + a.a + '"/>' +
        '<g fill="' + a.d + '"><circle cx="246" cy="518" r="6"/><circle cx="290" cy="518" r="6"/></g></g>';
    }
    if (a.k === 'rocket') {
      var tank = function (x) {
        return '<path d="M' + x + ' 300 C' + (x - 4) + ' 220 ' + (x - 2) + ' 150 ' + (x + 8) + ' 122 C' + (x + 16) + ' 104 ' +
          (x + 34) + ' 104 ' + (x + 42) + ' 122 C' + (x + 52) + ' 150 ' + (x + 54) + ' 220 ' + (x + 50) + ' 300 Z" fill="' + a.c + '"/>' +
          '<path d="M' + (x + 8) + ' 122 C' + (x + 16) + ' 104 ' + (x + 34) + ' 104 ' + (x + 42) + ' 122 L' + (x + 44) + ' 146 H' + (x + 6) + ' Z" fill="' + a.a + '"/>' +
          '<rect x="' + (x + 2) + '" y="206" width="46" height="12" fill="' + a.d + '"/>' +
          '<rect x="' + (x + 4) + '" y="262" width="42" height="9" fill="' + a.b + '"/>' +
          '<circle cx="' + (x + 25) + '" cy="180" r="10" fill="#14201b"/><circle cx="' + (x + 25) + '" cy="180" r="6" fill="' + a.b + '"/>' +
          '<path d="M' + (x + 8) + ' 300 H' + (x + 42) + ' L' + (x + 48) + ' 326 H' + (x + 2) + ' Z" fill="' + a.d + '"/>' +
          '<path d="M' + (x + 25) + ' 326 C' + (x + 12) + ' 348 ' + (x + 16) + ' 368 ' + (x + 25) + ' 384 C' + (x + 34) + ' 368 ' + (x + 38) + ' 348 ' + (x + 25) + ' 326 Z" fill="' + MARIGOLD + '" opacity=".92"/>' +
          '<path d="M' + (x + 25) + ' 330 C' + (x + 18) + ' 346 ' + (x + 20) + ' 358 ' + (x + 25) + ' 368 C' + (x + 30) + ' 358 ' + (x + 32) + ' 346 ' + (x + 25) + ' 330 Z" fill="' + CORAL + '"/>';
      };
      return tank(58) + tank(212) + '<rect x="104" y="150" width="112" height="130" rx="18" fill="#2b333b"/>';
    }
    if (a.k === 'cross' || a.k === 'camera') return '';   /* worn in front */
    var s = '';
    if (a.roll) {
      s += '<rect x="104" y="86" width="112" height="30" rx="15" fill="#c8a45c"/>' +
        '<ellipse cx="110" cy="101" rx="9" ry="15" fill="#a37f3e"/><ellipse cx="110" cy="101" rx="4.6" ry="8" fill="#7d612c"/>' +
        '<path d="M138 86 V116 M182 86 V116" stroke="#5d3f1e" stroke-width="6"/>';
    }
    s += '<path d="M138 118 C138 100 182 100 182 118" fill="none" stroke="' + a.d + '" stroke-width="7"/>';
    if (a.k === 'posterpack') {
      s += '<path d="M70 150 C70 120 100 108 160 110 L160 292 C108 294 70 284 70 252 Z" fill="' + a.c + '"/>' +
        '<path d="M250 150 C250 120 220 108 160 110 L160 292 C212 294 250 284 250 252 Z" fill="' + a.a + '"/>';
    } else {
      s += '<path d="M70 152 C70 118 108 106 160 106 C212 106 250 118 250 152 L250 252 C250 286 208 296 160 296 ' +
        'C112 296 70 286 70 252 Z" fill="' + a.c + '"/>';
    }
    s += '<path d="M70 152 C70 118 108 106 160 106 C212 106 250 118 250 152 L250 252 C250 286 208 296 160 296 ' +
      'C112 296 70 286 70 252 Z" fill="url(#' + ctx.sheen + ')"/>';
    if (a.flap) {
      s += '<path d="M84 152 C84 120 112 108 160 108 C208 108 236 120 236 152 L250 178 C198 192 122 192 70 178 Z" fill="' + tone(a.c, -0.14) + '"/>' +
        '<g fill="' + a.a + '"><rect x="82" y="170" width="10" height="34" rx="3"/><rect x="228" y="170" width="10" height="34" rx="3"/></g>' +
        '<g fill="#c8a45c"><rect x="80" y="190" width="14" height="10" rx="2"/><rect x="226" y="190" width="14" height="10" rx="2"/></g>';
    } else if (a.glow) {
      s += '<g fill="none" stroke="' + a.a + '" stroke-width="3.4"><path d="M80 140 C78 190 78 240 82 284"/><path d="M240 140 C242 190 242 240 238 284"/></g>' +
        '<circle cx="80" cy="196" r="4.4" fill="' + a.a + '"/><circle cx="240" cy="196" r="4.4" fill="' + a.a + '"/>';
    } else if (a.stars) {
      s += star(84, 158, 12, a.a) + star(236, 158, 12, a.a) +
        '<path d="M70 132 C116 116 204 116 250 132 L250 148 C204 132 116 132 70 148 Z" fill="' + CORAL + '"/>';
    } else {
      s += '<path d="M72 170 C120 156 200 156 248 170" fill="none" stroke="' + a.a + '" stroke-width="6"/>' +
        stitchArt('M84 130 C80 180 80 240 84 284 M236 130 C240 180 240 240 236 284', a.a);
    }
    /* side pockets and a bottle, the parts that read past the arms */
    s += pocketArt(56, 216, 30, 60, a.d, tone(a.d, -0.2), 1) + pocketArt(234, 216, 30, 60, a.d, tone(a.d, -0.2), 1) +
      '<rect x="63" y="192" width="15" height="34" rx="6" fill="' + (a.glow ? a.a : '#4d7fa8') + '"/>' +
      '<rect x="67" y="184" width="7" height="10" rx="2" fill="#1b2a23"/>';
    return s;
  }
  function strapArt(id, ctx) {
    var a = bagArtOf(id); if (!a) return '';
    if (a.k === 'tote') {
      return '<path d="M214 282 C222 292 228 298 234 304 M214 282 C236 288 258 296 276 304" fill="none" stroke="' + a.d + '" stroke-width="6.4"/>';
    }
    if (a.k === 'cross') {
      return '<path d="M128 108 L206 252" stroke="' + a.a + '" stroke-width="11"/>' +
        '<path d="M128 108 L206 252" stroke="rgba(255,255,255,.22)" stroke-width="3.4"/>' +
        '<rect x="158" y="168" width="17" height="13" rx="3" fill="#c9ced9" transform="rotate(62 166 174)"/>' +
        '<g><rect x="176" y="246" width="68" height="54" rx="13" fill="' + a.c + '"/>' +
        '<rect x="176" y="246" width="68" height="54" rx="13" fill="url(#' + ctx.sheen + ')"/>' +
        '<path d="M176 268 H244" stroke="' + a.d + '" stroke-width="5"/>' +
        '<path d="M184 268 H236" stroke="#d9a441" stroke-width="2.6" stroke-dasharray="4 3.4"/>' +
        pocketArt(192, 276, 34, 20, tone(a.c, -0.1), a.d) + '</g>';
    }
    if (a.k === 'camera') {
      return '<path d="M192 108 L112 262" stroke="#2b211c" stroke-width="11"/>' +
        '<rect x="146" y="172" width="17" height="13" rx="3" fill="#c9ced9" transform="rotate(-63 154 178)"/>' +
        '<g><rect x="66" y="258" width="80" height="62" rx="11" fill="' + a.c + '"/>' +
        '<rect x="66" y="258" width="80" height="62" rx="11" fill="url(#' + ctx.sheen + ')"/>' +
        '<path d="M66 286 H146 L138 304 H74 Z" fill="' + a.a + '"/>' +
        '<rect x="98" y="298" width="17" height="12" rx="2" fill="#c9ced9"/>' +
        '<circle cx="132" cy="272" r="6" fill="' + a.a + '"/>' +
        stitchArt('M74 266 V312 M138 266 V312', tone(a.c, 0.35)) + '</g>';
    }
    if (a.k === 'duffel' || a.k === 'case') return '';
    var strap = a.k === 'rocket' ? '#2b333b' : a.d;
    return '<g fill="' + strap + '">' +
      '<path d="M122 108 C116 150 115 206 119 262 L134 264 C129 208 130 152 137 112 Z"/>' +
      '<path d="M198 108 C204 150 205 206 201 262 L186 264 C191 208 190 152 183 112 Z"/></g>' +
      '<g fill="none" stroke="' + (a.a || CREAM) + '" stroke-width="2.6" opacity=".9">' +
      '<path d="M127 116 C122 156 121 208 124 258"/><path d="M193 116 C198 156 199 208 196 258"/></g>' +
      '<g fill="#c9ced9"><rect x="117" y="216" width="17" height="13" rx="3"/><rect x="186" y="216" width="17" height="13" rx="3"/></g>' +
      (a.k === 'rocket' ? '<rect x="134" y="186" width="52" height="12" rx="5" fill="#2b333b"/><circle cx="160" cy="192" r="8" fill="' + a.a + '"/><circle cx="160" cy="192" r="4" fill="' + CREAM + '"/>' : '');
  }

  /* ---------- accessories ---------- */
  function accessoryArt(id, ctx) {
    var a = artOf(id); if (!a) return '';
    switch (a.k) {
      case 'watch':
        return '<g transform="rotate(6 100 262)"><rect x="88" y="254" width="24" height="16" rx="6" fill="' + a.c + '"/>' +
          '<circle cx="100" cy="262" r="11" fill="#12181c" stroke="#c9ced9" stroke-width="3.4"/>' +
          '<path d="M100 262 V255 M100 262 L106 266" stroke="' + a.a + '" stroke-width="2.6" stroke-linecap="round"/>' +
          '<circle cx="100" cy="262" r="1.8" fill="' + CREAM + '"/></g>';
      case 'brace':
        return '<g fill="none" stroke-width="5.4" stroke-linecap="round">' +
          '<path d="M204 246 L226 250" stroke="' + a.c + '"/><path d="M203 256 L225 260" stroke="' + a.a + '"/>' +
          '<path d="M202 266 L223 270" stroke="' + a.b + '"/></g>' +
          '<circle cx="214" cy="276" r="4.4" fill="' + MARIGOLD + '"/>';
      case 'lanyard':
        return '<path d="M146 108 L160 188 L174 108" fill="none" stroke="' + a.c + '" stroke-width="7"/>' +
          '<path d="M146 108 L160 188 L174 108" fill="none" stroke="rgba(255,255,255,.3)" stroke-width="2.2"/>' +
          '<rect x="153" y="182" width="14" height="10" rx="3" fill="#c9ced9"/>' +
          '<g><rect x="139" y="192" width="42" height="58" rx="6" fill="' + a.a + '"/>' +
          '<rect x="139" y="192" width="42" height="13" fill="' + a.b + '"/>' +
          '<circle cx="160" cy="220" r="9" fill="#8b93a3"/><path d="M149 238 C153 230 167 230 171 238 Z" fill="#5b6672"/>' +
          '<g fill="#33302b"><rect x="148" y="242" width="24" height="4" rx="2"/><rect x="152" y="249" width="16" height="4" rx="2" opacity=".6"/></g></g>';
      case 'scarf':
        return '<path d="M132 104 C150 94 170 94 188 104 L192 130 C172 142 148 142 128 130 Z" fill="' + a.c + '"/>' +
          '<path d="M132 104 C150 94 170 94 188 104 L190 116 C170 106 150 106 130 116 Z" fill="' + tone(a.c, 0.12) + '"/>' +
          '<g stroke="' + tone(a.c, -0.22) + '" stroke-width="2.6" fill="none"><path d="M146 102 C144 114 144 124 146 134"/><path d="M174 102 C176 114 176 124 174 134"/></g>' +
          '<path d="M172 128 L194 136 L186 224 L162 218 Z" fill="' + a.c + '"/>' +
          '<path d="M165 192 L189 198 L186 224 L162 218 Z" fill="' + a.a + '"/>' +
          '<path d="M167 178 L191 184" stroke="' + a.a + '" stroke-width="5"/>' +
          '<g stroke="' + a.a + '" stroke-width="3.2" stroke-linecap="round"><path d="M166 220 V236 M174 222 V238 M182 224 V238"/></g>';
      case 'pins':
        return '<g><circle cx="132" cy="160" r="12" fill="' + a.c + '" stroke="#1b2a23" stroke-width="2.4"/>' +
          barsArt(124, 168, 0.5, ['#1b2a23', '#1b2a23', '#1b2a23']) +
          '<circle cx="158" cy="178" r="12" fill="' + a.a + '" stroke="#1b2a23" stroke-width="2.4"/>' + cursorArt(152.5, 168.5, 0.66, CREAM) +
          '<circle cx="186" cy="158" r="12" fill="#14201b" stroke="' + a.b + '" stroke-width="2.6"/>' + star(186, 158, 8, a.b) + '</g>';
      case 'chain':
        return '<path d="M140 108 C148 148 172 148 180 108" fill="none" stroke="' + a.c + '" stroke-width="6" stroke-dasharray="7 3.6"/>' +
          '<path d="M140 108 C148 148 172 148 180 108" fill="none" stroke="rgba(255,246,210,.75)" stroke-width="2" stroke-dasharray="7 3.6"/>';
      case 'beltbag':
        return '<path d="M112 256 H208" stroke="#12161a" stroke-width="10"/>' +
          '<rect x="128" y="248" width="66" height="40" rx="17" fill="' + a.c + '"/>' +
          '<rect x="128" y="248" width="66" height="40" rx="17" fill="url(#' + ctx.sheen + ')"/>' +
          '<path d="M138 264 H184" stroke="' + a.a + '" stroke-width="4.4" stroke-dasharray="5 3.6"/>' +
          '<rect x="182" y="260" width="7" height="12" rx="3" fill="#c9ced9"/>' + cursorArt(154, 270, 0.5, a.a);
      case 'camera':
        /* A mirrorless body at real scale against the torso: leatherette
           grip, mode and shutter dials, hot shoe, lens barrel with focus
           ribs and coated glass, tally light. */
        return '<path d="M144 106 L132 206 M176 106 L190 206" stroke="#2b211c" stroke-width="5.4"/>' +
          '<path d="M144 106 L132 206 M176 106 L190 206" stroke="rgba(255,230,200,.22)" stroke-width="1.6"/>' +
          '<g><rect x="128" y="204" width="66" height="44" rx="7" fill="' + a.c + '"/>' +
          '<rect x="128" y="204" width="66" height="44" rx="7" fill="url(#' + ctx.sheen + ')"/>' +
          '<path d="M128 211 C128 206 131 204 136 204 L140 204 C137 218 137 234 140 248 L136 248 C131 248 128 245 128 240 Z" fill="#14181c"/>' +
          '<g stroke="rgba(220,230,225,.16)" stroke-width="1.2"><path d="M131 212 V240 M134.5 210 V242"/></g>' +
          '<path d="M150 204 L155 193 H169 L174 204 Z" fill="' + tone(a.c, -0.12) + '"/>' +
          '<rect x="157" y="190" width="10" height="4" rx="1.4" fill="#39424a"/>' +
          '<ellipse cx="139" cy="203" rx="7" ry="3.4" fill="#39424a"/><ellipse cx="139" cy="201.8" rx="7" ry="3" fill="#525d66"/>' +
          '<g stroke="rgba(0,0,0,.55)" stroke-width="1.1"><path d="M133 200 V204 M137 199.4 V204 M141 199.4 V204 M145 200 V204"/></g>' +
          '<ellipse cx="186" cy="203" rx="5.4" ry="2.8" fill="#39424a"/><circle cx="186" cy="201.6" r="2.4" fill="#c9ced9"/>' +
          '<rect x="128" y="213" width="66" height="3.4" fill="' + tone(a.c, -0.34) + '"/>' +
          '<circle cx="163" cy="228" r="17.5" fill="#0c0f12"/><circle cx="163" cy="228" r="17.5" fill="none" stroke="rgba(220,230,225,.30)" stroke-width="1.2"/>' +
          '<circle cx="163" cy="228" r="14" fill="#1b2229"/>' +
          '<g stroke="rgba(220,230,225,.20)" stroke-width="1.4">' +
          '<path d="M150 219 L153 222 M149 228 H153 M150 237 L153 234 M176 219 L173 222 M177 228 H173 M176 237 L173 234"/></g>' +
          '<circle cx="163" cy="228" r="10" fill="#0a1622"/><circle cx="163" cy="228" r="7.4" fill="#173650"/>' +
          '<circle cx="163" cy="228" r="4" fill="#071018"/>' +
          '<ellipse cx="159" cy="223.4" rx="3.6" ry="2.2" fill="rgba(190,228,255,.92)" transform="rotate(-32 159 223.4)"/>' +
          '<circle cx="168" cy="233" r="1.7" fill="rgba(56,225,198,.75)"/>' +
          '<rect x="143" y="207.5" width="11" height="4.6" rx="2" fill="#0e1a22"/>' +
          '<circle cx="189" cy="210" r="2.6" fill="' + a.b + '"/><circle cx="189" cy="210" r="4.6" fill="none" stroke="rgba(255,120,95,.35)" stroke-width="2"/>' +
          '<rect x="184" y="230" width="7" height="13" rx="3" fill="#14181c"/></g>';
      case 'phones':
        return '<path d="M130 100 C140 138 180 138 190 100" fill="none" stroke="' + a.c + '" stroke-width="8.4"/>' +
          '<path d="M130 100 C140 138 180 138 190 100" fill="none" stroke="rgba(255,255,255,.20)" stroke-width="3"/>' +
          '<g><rect x="120" y="112" width="25" height="42" rx="12" fill="' + a.c + '"/>' +
          '<rect x="175" y="112" width="25" height="42" rx="12" fill="' + a.c + '"/>' +
          '<rect x="126" y="120" width="13" height="26" rx="6.5" fill="#141a1e"/><rect x="181" y="120" width="13" height="26" rx="6.5" fill="#141a1e"/>' +
          '<circle cx="132" cy="133" r="5" fill="' + a.a + '"/><circle cx="188" cy="133" r="5" fill="' + a.a + '"/></g>';
      case 'pendant':
        return '<path d="M140 108 C148 152 172 152 180 108" fill="none" stroke="' + a.c + '" stroke-width="4.4" stroke-dasharray="6 3.4"/>' +
          cursorArt(149, 146, 1.5, a.a, a.c);
      case 'medal':
        return '<path d="M142 106 L160 172 L178 106" fill="none" stroke="' + a.a + '" stroke-width="11"/>' +
          '<path d="M142 106 L160 172 L178 106" fill="none" stroke="' + CORAL + '" stroke-width="3.4"/>' +
          '<circle cx="160" cy="200" r="29" fill="' + a.c + '"/><circle cx="160" cy="200" r="29" fill="url(#' + ctx.sheen + ')"/>' +
          '<circle cx="160" cy="200" r="22" fill="none" stroke="#c98a12" stroke-width="3.4"/>' + star(160, 200, 15, '#7a5206');
      default: return '';
    }
  }

  /* ---------- backgrounds ----------
     Original scenes in the creator-studio identity: deep green-black
     rooms, cream, coral, aqua and marigold light, with a calmer pool of
     light behind the figure so the clothes always read first. */
  function bgGrad(ctx, stops) {
    return '<defs><linearGradient id="bg' + ctx.u + '" x1="0" y1="0" x2="0" y2="1">' +
      stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"/>'; }).join('') +
      '</linearGradient></defs>' + (ctx.pad
        ? '<rect y="' + (-ctx.pad) + '" width="320" height="' + (540 + ctx.pad) + '" fill="url(#bg' + ctx.u + ')"/>'
        : '<rect width="320" height="540" fill="url(#bg' + ctx.u + ')"/>');
  }
  function monitorArt(x, y, w, h, accent) {
    var grid = '', i;
    for (i = 1; i < 4; i++) grid += '<path d="M' + (x + 8) + ' ' + (y + h * i / 4) + ' H' + (x + w - 8) + '" stroke="rgba(185,198,184,.13)" stroke-width="1"/>';
    return '<ellipse cx="' + (x + w / 2 + 3) + '" cy="' + (y + h + 5) + '" rx="' + (w * .46) + '" ry="4" fill="rgba(0,0,0,.4)"/>' +
      '<g><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="7" fill="#151916" stroke="rgba(200,215,200,.28)" stroke-width="1.2"/>' +
      '<rect x="' + (x + 4) + '" y="' + (y + 4) + '" width="' + (w - 8) + '" height="' + (h - 10) + '" rx="4" fill="#0e1a14"/>' + grid +
      '<rect x="' + (x + 4) + '" y="' + (y + 4) + '" width="' + (w - 8) + '" height="11" fill="#1c2b22"/>' +
      '<circle cx="' + (x + 11) + '" cy="' + (y + 9.5) + '" r="2.6" fill="#c2543f"/>' +
      '<circle cx="' + (x + 19) + '" cy="' + (y + 9.5) + '" r="2.6" fill="#c79a35"/>' +
      '<circle cx="' + (x + 27) + '" cy="' + (y + 9.5) + '" r="2.6" fill="#3d8a63"/>' +
      '<rect x="' + (x + 36) + '" y="' + (y + 6) + '" width="' + (w * .38) + '" height="7" rx="3.5" fill="#0a130e"/>' +
      '<circle cx="' + (x + w - 11) + '" cy="' + (y + 9.5) + '" r="3" fill="' + CORAL + '"/>' +
      barsArt(x + 10, y + h - 12, Math.min(1.15, w / 72), [AQUA, '#4d7fa8', accent]) +
      '<g fill="' + accent + '" opacity=".8"><rect x="' + (x + w - 24) + '" y="' + (y + h - 34) + '" width="15" height="5" rx="2.5"/>' +
      '<rect x="' + (x + w - 24) + '" y="' + (y + h - 24) + '" width="10" height="5" rx="2.5"/></g>' +
      '<path d="M' + (x + 4) + ' ' + (y + h * .58) + ' L' + (x + w * .42) + ' ' + (y + 4) + ' L' + (x + w * .60) + ' ' + (y + 4) + ' L' + (x + w * .20) + ' ' + (y + h * .58) + ' Z" fill="rgba(255,255,255,.07)"/>' +
      '<circle cx="' + (x + w - 9) + '" cy="' + (y + h - 3.4) + '" r="1.5" fill="' + AQUA + '"/></g>';
  }

  function plantArt(x, y, s, pot) {
    var leaves = [[-26, -64, -38], [-8, -86, -12], [12, -80, 16], [28, -58, 40], [0, -58, 2]].map(function (p) {
      return '<path d="M' + x + ' ' + y + ' C' + (x + p[0] * s * 0.4) + ' ' + (y + p[1] * s * 0.6) + ' ' + (x + p[0] * s) + ' ' + (y + p[1] * s) +
        '" fill="none" stroke="#2e5c46" stroke-width="' + (3.4 * s) + '"/>' +
        '<ellipse cx="' + (x + p[0] * s) + '" cy="' + (y + p[1] * s) + '" rx="' + (9 * s) + '" ry="' + (17 * s) +
        '" fill="#35755a" transform="rotate(' + p[2] + ' ' + (x + p[0] * s) + ' ' + (y + p[1] * s) + ')"/>';
    }).join('');
    return leaves + '<path d="M' + (x - 19 * s) + ' ' + y + ' H' + (x + 19 * s) + ' L' + (x + 14 * s) + ' ' + (y + 38 * s) +
      ' H' + (x - 14 * s) + ' Z" fill="' + (pot || '#c95f43') + '"/><rect x="' + (x - 21 * s) + '" y="' + (y - 6 * s) +
      '" width="' + (42 * s) + '" height="' + (10 * s) + '" rx="3" fill="' + tone(pot || '#c95f43', -0.18) + '"/>';
  }
  function skylineArt(base, colour, lit, seed) {
    var s = '', x = -6, i = 0;
    while (x < 326) {
      var w = 30 + ((i * 17 + seed) % 26), h = 90 + ((i * 43 + seed * 7) % 150);
      s += '<rect x="' + x + '" y="' + (base - h) + '" width="' + w + '" height="' + h + '" fill="' + colour + '"/>';
      for (var wy = base - h + 14; wy < base - 14; wy += 20) {
        for (var wx = x + 7; wx < x + w - 8; wx += 14) {
          if ((wx * 3 + wy * 7 + seed) % 5 < 2) s += '<rect x="' + wx + '" y="' + wy + '" width="6" height="9" fill="' + lit + '" opacity=".9"/>';
        }
      }
      x += w + 5; i++;
    }
    return s;
  }
  function starsArt(n, ymax, colour) {
    var s = '<g fill="' + (colour || CREAM) + '">';
    for (var i = 0; i < n; i++) {
      var x = (i * 67 + 23) % 320, y = (i * 41 + 13) % ymax;
      s += i % 6 === 0 ? star(x, y, 4.6, colour || CREAM) : '<circle cx="' + x + '" cy="' + y + '" r="' + (1.2 + (i % 3) * 0.7) + '" opacity=".85"/>';
    }
    return s + '</g>';
  }
  function floorArt(y, colour, line) {
    return '<rect y="' + y + '" width="320" height="' + (540 - y) + '" fill="' + colour + '"/>' +
      (line ? '<path d="M0 ' + y + ' H320" stroke="' + line + '" stroke-width="3.4"/>' : '') +
      '<g stroke="rgba(255,255,255,.07)" stroke-width="3">' +
      [40, 110, 180, 250].map(function (x) { return '<path d="M' + x + ' ' + y + ' L' + (x - 26) + ' 540"/>'; }).join('') + '</g>';
  }
  function archArt(fill, rim) {
    return '<path d="M62 500 V190 C62 96 104 44 160 44 C216 44 258 96 258 190 V500 Z" fill="' + fill + '"/>' +
      '<path d="M62 500 V190 C62 96 104 44 160 44 C216 44 258 96 258 190 V500" fill="none" stroke="' + rim + '" stroke-width="4" opacity=".85"/>' +
      '<path d="M78 500 V196 C78 112 112 62 160 62 C208 62 242 112 242 196 V500 Z" fill="rgba(255,255,255,.045)"/>';
  }

  function backgroundArt(id, ctx) {
    var a = artOf(id), k = a ? a.k : id.replace('bg-', '');
    switch (k) {
      case 'studio':
        return bgGrad(ctx, [[0, '#16241d'], [0.62, '#0e1813'], [1, '#0a120e']]) +
          '<g stroke="rgba(56,225,198,.10)" stroke-width="3"><path d="M40 0 V470 M280 0 V470 M0 120 H320"/></g>' +
          archArt('#1b2a23', AQUA) +
          '<circle cx="160" cy="190" r="104" fill="' + AQUA + '" opacity=".07"/>' +
          '<g><path d="M52 0 V26 M268 0 V26" stroke="#2c4238" stroke-width="4"/><circle cx="52" cy="32" r="7" fill="' + MARIGOLD + '"/><circle cx="268" cy="32" r="7" fill="' + MARIGOLD + '"/><circle cx="52" cy="32" r="17" fill="' + MARIGOLD + '" opacity=".16"/><circle cx="268" cy="32" r="17" fill="' + MARIGOLD + '" opacity=".16"/></g>' +
          monitorArt(8, 96, 76, 62, CORAL) + monitorArt(14, 172, 62, 50, MARIGOLD) +
          '<g><rect x="6" y="330" width="82" height="9" rx="3" fill="#2c4238"/><rect x="14" y="339" width="7" height="66" fill="#1b2a23"/><rect x="72" y="339" width="7" height="66" fill="#1b2a23"/>' +
          '<rect x="24" y="306" width="42" height="26" rx="4" fill="#0a100d" stroke="#2c4238" stroke-width="2.6"/>' + barsArt(30, 328, 0.5, [AQUA, CORAL, MARIGOLD]) +
          '<rect x="70" y="314" width="12" height="18" rx="3" fill="' + CORAL + '"/></g>' +
          /* ring light and camera, ready for a take */
          '<g><circle cx="276" cy="150" r="38" fill="none" stroke="' + CREAM + '" stroke-width="7"/>' +
          '<circle cx="276" cy="150" r="38" fill="none" stroke="' + AQUA + '" stroke-width="13" opacity=".16"/>' +
          '<rect x="260" y="136" width="32" height="24" rx="5" fill="#141a1e"/><circle cx="276" cy="148" r="8" fill="#232b33"/><circle cx="276" cy="148" r="4" fill="' + AQUA + '"/>' +
          '<circle cx="288" cy="141" r="2.6" fill="' + CORAL + '"/>' +
          '<path d="M276 188 V330 M276 330 L246 408 M276 330 L306 408 M276 330 V408" stroke="#2c4238" stroke-width="5" fill="none"/></g>' +
          plantArt(38, 452, 0.95) +
          '<g fill="#24382e"><rect x="262" y="430" width="50" height="8" rx="3"/><rect x="268" y="398" width="9" height="34" fill="' + CORAL + '"/><rect x="280" y="392" width="9" height="40" fill="' + AQUA + '"/><rect x="292" y="402" width="9" height="30" fill="' + MARIGOLD + '"/></g>' +
          floorArt(486, '#0c1512', 'rgba(56,225,198,.35)') +
          '<ellipse cx="160" cy="512" rx="104" ry="13" fill="' + AQUA + '" opacity=".08"/>';
      case 'city':
        return bgGrad(ctx, [[0, '#2a2f45'], [0.55, '#7a4a52'], [0.78, '#e08a5e'], [1, '#3a2c2c']]) +
          '<circle cx="252" cy="330" r="46" fill="#ffd9a0"/><circle cx="252" cy="330" r="72" fill="#ffb37a" opacity=".25"/>' +
          starsArt(26, 150) + skylineArt(470, '#3c3a52', '#ffd9a0', 11) + skylineArt(492, '#1d2030', MARIGOLD, 29) +
          '<g><rect x="18" y="206" width="54" height="40" rx="5" fill="#14201b" stroke="' + AQUA + '" stroke-width="3"/>' + barsArt(26, 240, 0.72, [AQUA, CORAL, MARIGOLD]) + '</g>' +
          floorArt(490, '#171a24', 'rgba(255,194,75,.4)') +
          '<path d="M0 522 H320" stroke="' + MARIGOLD + '" stroke-width="5" stroke-dasharray="26 20" opacity=".8"/>';
      case 'billboard':
        return bgGrad(ctx, [[0, '#141c26'], [0.7, '#1d2a33'], [1, '#10161a']]) + starsArt(30, 200) +
          skylineArt(486, '#151e26', '#9fd8cc', 7) +
          '<g><rect x="34" y="52" width="252" height="164" rx="10" fill="' + CREAM + '"/>' +
          '<rect x="34" y="52" width="252" height="16" fill="#14201b"/><rect x="34" y="52" width="92" height="16" fill="' + AQUA + '"/><rect x="126" y="52" width="74" height="16" fill="' + CORAL + '"/>' +
          '<g fill="#14201b"><rect x="56" y="86" width="104" height="13" rx="6"/><rect x="56" y="107" width="72" height="13" rx="6" opacity=".65"/></g>' +
          '<rect x="56" y="136" width="116" height="62" rx="7" fill="#14201b"/>' + barsArt(68, 190, 1.25, [AQUA, '#4d7fa8', CORAL]) +
          '<circle cx="232" cy="140" r="34" fill="' + MARIGOLD + '"/>' + cursorArt(219, 116, 1.7, '#14201b') +
          '<g fill="#f6d488">' + [64, 112, 160, 208, 256].map(function (x) { return '<circle cx="' + x + '" cy="40" r="6"/>'; }).join('') + '</g>' +
          '<rect x="152" y="216" width="17" height="180" fill="#39434c"/><path d="M160 300 L96 396 M160 300 L224 396" stroke="#39434c" stroke-width="7"/></g>' +
          floorArt(486, '#11161c', null) + '<path d="M0 518 H320" stroke="' + MARIGOLD + '" stroke-width="5" stroke-dasharray="26 20"/>';
      case 'rooftop':
        return bgGrad(ctx, [[0, '#3d3654'], [0.5, '#c06a58'], [0.8, '#f0a56e'], [1, '#4a3630']]) +
          '<circle cx="160" cy="356" r="62" fill="#ffd9a0"/><circle cx="160" cy="356" r="96" fill="#ffb37a" opacity=".22"/>' +
          skylineArt(472, '#453c52', '#ffe0a3', 19) +
          '<g><path d="M252 300 L260 224 H304 L312 300 Z" fill="#6d4c33"/><path d="M256 224 L282 198 L308 224 Z" fill="#54391f"/>' +
          '<g stroke="#54391f" stroke-width="4"><path d="M258 250 H306 M256 278 H308"/></g><path d="M262 300 L252 372 M302 300 L312 372" stroke="#54391f" stroke-width="6"/></g>' +
          '<path d="M-4 78 C70 122 140 96 200 108 C250 118 292 104 324 88" fill="none" stroke="#2b211c" stroke-width="3.4"/>' +
          '<g>' + [26, 70, 114, 158, 202, 246, 290].map(function (x, i) {
            var y = 98 + ((i % 3) - 1) * 9;
            return '<circle cx="' + x + '" cy="' + y + '" r="11" fill="' + MARIGOLD + '" opacity=".25"/><circle cx="' + x + '" cy="' + y + '" r="5.6" fill="#ffe6a8"/>';
          }).join('') + '</g>' +
          plantArt(34, 448, 0.8, '#7a4a3a') + floorArt(478, '#4c3d38', '#6e5850');
      case 'park':
        return bgGrad(ctx, [[0, '#bfe0d8'], [0.55, '#e6ecd2'], [1, '#7fae72']]) +
          '<circle cx="272" cy="62" r="28" fill="#fff0bc"/><circle cx="272" cy="62" r="46" fill="#ffe6a8" opacity=".4"/>' +
          '<g fill="#f4f6ec"><ellipse cx="80" cy="70" rx="52" ry="15"/><ellipse cx="190" cy="42" rx="36" ry="11"/></g>' +
          '<path d="M0 330 C80 296 150 312 210 300 C260 290 296 300 320 312 V540 H0 Z" fill="#5d8f5c"/>' +
          [[44, 330, 1.15], [282, 318, 1.3], [108, 306, 0.7], [224, 300, 0.62]].map(function (p) {
            return '<g><rect x="' + (p[0] - 6 * p[2]) + '" y="' + (p[1] - 70 * p[2]) + '" width="' + (12 * p[2]) + '" height="' + (78 * p[2]) + '" fill="#5d4430"/>' +
              '<circle cx="' + p[0] + '" cy="' + (p[1] - 104 * p[2]) + '" r="' + (46 * p[2]) + '" fill="#2e5c46"/>' +
              '<circle cx="' + (p[0] - 26 * p[2]) + '" cy="' + (p[1] - 82 * p[2]) + '" r="' + (30 * p[2]) + '" fill="#35755a"/>' +
              '<circle cx="' + (p[0] + 24 * p[2]) + '" cy="' + (p[1] - 126 * p[2]) + '" r="' + (28 * p[2]) + '" fill="#417f5f"/></g>';
          }).join('') +
          '<path d="M118 540 C138 470 148 420 152 372 L176 372 C182 424 196 476 220 540 Z" fill="#d9c49a"/>' +
          '<g><rect x="18" y="404" width="72" height="8" rx="3" fill="#6d4c33"/><rect x="18" y="382" width="72" height="7" rx="3" fill="#6d4c33"/><rect x="24" y="412" width="7" height="26" fill="#3a3a32"/><rect x="76" y="412" width="7" height="26" fill="#3a3a32"/></g>' +
          '<g fill="' + CORAL + '">' + [[60, 486], [262, 470], [292, 506], [36, 524]].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="4.4"/>'; }).join('') + '</g>';
      case 'office':
        return bgGrad(ctx, [[0, '#1b2a23'], [1, '#101a15']]) +
          '<g><rect x="196" y="40" width="112" height="252" rx="8" fill="#1d2c3d" stroke="#2c4238" stroke-width="6"/>' +
          starsArt(10, 130) + '<circle cx="282" cy="74" r="15" fill="#f0e6cc"/>' +
          '<g fill="#141e2c"><rect x="200" y="190" width="34" height="102"/><rect x="242" y="158" width="28" height="134"/><rect x="278" y="206" width="28" height="86"/></g>' +
          '<g fill="' + MARIGOLD + '">' + [[210, 210], [222, 240], [252, 182], [252, 222], [288, 230], [210, 268]].map(function (p) { return '<rect x="' + p[0] + '" y="' + p[1] + '" width="6" height="8"/>'; }).join('') + '</g>' +
          '<path d="M252 40 V292 M196 166 H308" stroke="#2c4238" stroke-width="6"/></g>' +
          '<g><rect x="12" y="56" width="112" height="150" rx="8" fill="' + CREAM + '"/><rect x="12" y="56" width="112" height="14" fill="#2c4238"/>' +
          '<path d="M30 92 H106 L92 122 H44 Z" fill="' + AQUA + '"/><path d="M44 128 H92 L82 152 H54 Z" fill="#4d7fa8"/><path d="M54 158 H82 L74 182 H62 Z" fill="' + CORAL + '"/>' +
          '<g fill="#2c4238"><rect x="28" y="192" width="52" height="6" rx="3"/><circle cx="102" cy="195" r="7" fill="' + MARIGOLD + '"/></g></g>' +
          '<g><rect x="8" y="386" width="104" height="10" rx="4" fill="#3a2e22"/><rect x="16" y="396" width="8" height="76" fill="#2b211c"/><rect x="96" y="396" width="8" height="76" fill="#2b211c"/></g>' +
          monitorArt(24, 322, 70, 56, CORAL) + plantArt(288, 452, 0.95) +
          '<circle cx="160" cy="200" r="110" fill="' + MARIGOLD + '" opacity=".06"/>' + floorArt(486, '#0d1611', 'rgba(255,194,75,.3)');
      case 'library': {
        var shelves = [96, 196, 296, 396].map(function (y, r) {
          var books = '', cols = ['#a8402a', '#24508c', '#3f5c40', '#d9a441', '#6e2430', '#14706a', '#c95f43'];
          for (var i = 0; i < 17; i++) {
            var x = 8 + i * 18.4;
            if (x > 104 && x < 204) continue;
            var h = 66 - ((i + r * 2) % 3) * 7;
            books += '<rect x="' + x + '" y="' + (y - h) + '" width="14" height="' + h + '" rx="2" fill="' + cols[(i + r * 3) % 7] + '"/>' +
              '<rect x="' + x + '" y="' + (y - h + 9) + '" width="14" height="4" fill="rgba(244,240,228,.7)"/>';
          }
          return books + '<rect x="0" y="' + y + '" width="320" height="11" fill="#6d4c33"/><rect x="0" y="' + y + '" width="320" height="4" fill="#86603d"/>';
        }).join('');
        return bgGrad(ctx, [[0, '#2e2118'], [1, '#1d140e']]) + archArt('#3a2a1e', 'rgba(255,194,75,.55)') + shelves +
          '<g><circle cx="284" cy="430" r="42" fill="' + MARIGOLD + '" opacity=".22"/><path d="M262 452 L274 414 H296 L308 452 Z" fill="#e9b44c"/><rect x="282" y="452" width="6" height="40" fill="#2b211c"/></g>' +
          floorArt(490, '#211610', null);
      }
      case 'beach':
        return bgGrad(ctx, [[0, '#a9d8e2'], [0.5, '#d8ecdc'], [1, '#eed9a8']]) +
          '<circle cx="54" cy="62" r="27" fill="#fff0bc"/><circle cx="54" cy="62" r="46" fill="#ffe6a8" opacity=".4"/>' +
          '<g fill="#f2f7f2"><ellipse cx="228" cy="66" rx="50" ry="14"/><ellipse cx="128" cy="40" rx="30" ry="10"/></g>' +
          '<rect y="286" width="320" height="122" fill="#2e7f92"/><rect y="286" width="320" height="16" fill="#3d97a8"/>' +
          '<g stroke="#d3f0ee" stroke-width="5" stroke-linecap="round" fill="none"><path d="M8 326 C34 318 58 318 82 326"/><path d="M206 344 C236 336 264 336 292 344"/><path d="M24 378 C46 371 66 371 88 378"/><path d="M232 390 C256 383 280 383 304 390"/></g>' +
          '<path d="M0 398 C90 382 180 392 320 402 V540 H0 Z" fill="#eed9a8"/>' +
          '<path d="M0 398 C90 382 180 392 320 402" fill="none" stroke="#f7ecd2" stroke-width="9"/>' +
          '<g><path d="M252 486 L278 322" stroke="#6d4c33" stroke-width="6"/>' +
          '<path d="M204 344 C238 292 296 286 326 330 C306 340 292 338 280 330 C268 342 252 342 240 332 C228 342 214 342 204 344 Z" fill="' + CORAL + '"/>' +
          '<path d="M246 306 C252 318 254 328 252 340 M292 302 C288 314 286 324 288 336" stroke="' + CREAM + '" stroke-width="11" fill="none"/></g>' +
          '<g><rect x="18" y="452" width="66" height="34" rx="6" fill="' + AQUA + '" transform="rotate(-6 51 469)"/><path d="M20 464 H84" stroke="' + CREAM + '" stroke-width="6"/></g>';
      case 'subway':
        return bgGrad(ctx, [[0, '#22302a'], [1, '#141c18']]) +
          '<g stroke="rgba(244,240,228,.10)" stroke-width="2.4">' +
          [70, 120, 170, 220, 270, 320, 370].map(function (y) { return '<path d="M0 ' + y + ' H320"/>'; }).join('') +
          [52, 104, 216, 268].map(function (x) { return '<path d="M' + x + ' 44 V392"/>'; }).join('') + '</g>' +
          '<rect width="320" height="46" fill="#14201b"/><circle cx="40" cy="23" r="15" fill="' + CORAL + '"/>' + cursorArt(34.5, 13, 0.72, CREAM) +
          '<rect x="68" y="17" width="128" height="12" rx="6" fill="' + CREAM + '" opacity=".9"/>' +
          '<g><rect x="12" y="74" width="80" height="118" rx="6" fill="#0e1512" stroke="#3a4a42" stroke-width="5"/>' + barsArt(24, 172, 1.2, [AQUA, '#4d7fa8', CORAL]) +
          '<rect x="24" y="88" width="48" height="8" rx="4" fill="' + CREAM + '"/></g>' +
          '<g><rect x="230" y="74" width="80" height="118" rx="6" fill="' + CREAM + '" stroke="#3a4a42" stroke-width="5"/>' +
          '<circle cx="270" cy="122" r="27" fill="' + CORAL + '"/>' + cursorArt(259, 102, 1.35, CREAM) +
          '<rect x="246" y="164" width="48" height="8" rx="4" fill="#14201b"/></g>' +
          '<g><rect y="392" width="320" height="92" fill="#54625c"/><rect y="392" width="320" height="12" fill="#6e7d76"/>' +
          '<g fill="#cfe6e0">' + [10, 62, 238, 284].map(function (x) { return '<rect x="' + x + '" y="416" width="36" height="40" rx="7"/>'; }).join('') + '</g>' +
          '<rect y="462" width="320" height="12" fill="' + AQUA + '"/></g>' +
          floorArt(484, '#2a332f', null) + '<path d="M0 494 H320" stroke="' + MARIGOLD + '" stroke-width="8" stroke-dasharray="16 11"/>';
      case 'mountains':
        return bgGrad(ctx, [[0, '#22344a'], [0.55, '#6d86a0'], [1, '#2c3e3a']]) + starsArt(24, 130) +
          '<circle cx="268" cy="66" r="22" fill="#f0e6cc"/><circle cx="258" cy="60" r="19" fill="#2c3e56"/>' +
          '<path d="M-20 380 L70 190 L130 300 L190 160 L260 300 L310 220 L340 380 Z" fill="#46586e"/>' +
          '<path d="M190 160 L216 212 L202 206 L190 222 L176 204 L164 212 Z M70 190 L92 236 L78 230 L68 244 L56 228 L46 236 Z" fill="#eef3f2"/>' +
          '<path d="M-20 430 L60 300 L130 396 L210 292 L290 400 L340 340 V470 H-20 Z" fill="#2c4238"/>' +
          '<g fill="#1d3028">' + [16, 44, 74, 252, 282, 306].map(function (x, i) {
            var h = 62 + (i % 3) * 18;
            return '<path d="M' + x + ' 478 L' + (x + 17) + ' ' + (478 - h) + ' L' + (x + 34) + ' 478 Z"/>';
          }).join('') + '</g>' +
          '<rect y="470" width="320" height="70" fill="#243c3e"/>' +
          '<g stroke="rgba(159,216,204,.55)" stroke-width="3.4" stroke-linecap="round"><path d="M18 496 H86 M232 488 H304 M44 522 H110 M220 524 H292"/></g>';
      case 'stadium': {
        var crowd = [236, 272, 308, 344].map(function (y, r) {
          var s = '';
          for (var i = 0; i < 24; i++) s += '<circle cx="' + (8 + i * 13.4) + '" cy="' + (y + ((i + r) % 2) * 8) + '" r="3.6" fill="' + [CREAM, CORAL, AQUA, MARIGOLD][(i + r * 2) % 4] + '" opacity=".85"/>';
          return s;
        }).join('');
        return bgGrad(ctx, [[0, '#14202e'], [1, '#16241c']]) + starsArt(20, 110) +
          '<path d="M0 206 C90 172 230 172 320 206 V392 H0 Z" fill="#22303c"/>' + crowd +
          '<rect x="104" y="118" width="112" height="62" rx="8" fill="#0a100d" stroke="#2c4238" stroke-width="4"/>' + barsArt(122, 168, 1.1, [AQUA, '#4d7fa8', CORAL]) +
          '<g>' + [26, 294].map(function (x) {
            var lamps = '';
            for (var r = 0; r < 3; r++) for (var c = 0; c < 4; c++) lamps += '<circle cx="' + (x - 24 + c * 16) + '" cy="' + (42 + r * 17) + '" r="6.4" fill="#fff3c8"/>';
            return '<rect x="' + (x - 4) + '" y="86" width="8" height="170" fill="#54625c"/><circle cx="' + x + '" cy="58" r="46" fill="#fff3c8" opacity=".14"/>' + lamps;
          }).join('') + '</g>' +
          '<rect y="392" width="320" height="148" fill="#2f6b4a"/>' +
          '<g fill="rgba(255,255,255,.06)"><rect x="40" y="392" width="40" height="148"/><rect x="120" y="392" width="40" height="148"/><rect x="200" y="392" width="40" height="148"/><rect x="280" y="392" width="40" height="148"/></g>' +
          '<g fill="none" stroke="#eaf3ec" stroke-width="4"><path d="M0 434 H320"/><ellipse cx="160" cy="508" rx="78" ry="25"/></g>';
      }
      case 'neon':
        return bgGrad(ctx, [[0, '#0d1614'], [1, '#080d0b']]) +
          '<g fill="none" stroke-linecap="round">' +
          '<rect x="34" y="46" width="252" height="392" rx="126" stroke="' + AQUA + '" stroke-width="14" opacity=".18"/>' +
          '<rect x="34" y="46" width="252" height="392" rx="126" stroke="' + AQUA + '" stroke-width="5"/>' +
          '<rect x="56" y="68" width="208" height="350" rx="104" stroke="' + CORAL + '" stroke-width="10" opacity=".16"/>' +
          '<rect x="56" y="68" width="208" height="350" rx="104" stroke="' + CORAL + '" stroke-width="3.6"/>' +
          '<path d="M12 168 H46 M274 168 H308 M12 348 H46 M274 348 H308" stroke="' + MARIGOLD + '" stroke-width="5"/></g>' +
          barsArt(18, 472, 1.05, [AQUA, CORAL, MARIGOLD]) + cursorArt(272, 420, 1.5, 'none', AQUA) +
          floorArt(488, '#0a100e', 'rgba(56,225,198,.6)') +
          '<ellipse cx="160" cy="512" rx="112" ry="13" fill="' + CORAL + '" opacity=".10"/>';
      case 'gallery':
        return bgGrad(ctx, [[0, '#efe6d2'], [0.8, '#e2d3b4'], [1, '#c9b48d']]) +
          archArt('#f4ecd9', 'rgba(109,76,51,.5)') +
          '<g><rect x="12" y="66" width="84" height="122" fill="#14201b" stroke="#6d4c33" stroke-width="7"/><circle cx="54" cy="116" r="26" fill="' + AQUA + '"/>' + cursorArt(45, 97, 1.25, '#14201b') + '<rect x="28" y="160" width="52" height="8" fill="' + CREAM + '"/></g>' +
          '<g><rect x="224" y="66" width="84" height="122" fill="' + CREAM + '" stroke="#6d4c33" stroke-width="7"/>' + barsArt(240, 170, 1.5, [AQUA, '#4d7fa8', CORAL]) + '<rect x="240" y="84" width="52" height="9" fill="#14201b"/></g>' +
          '<g><rect x="20" y="230" width="66" height="88" fill="#24508c" stroke="#6d4c33" stroke-width="6"/>' + star(53, 270, 22, MARIGOLD) + '</g>' +
          '<g><rect x="234" y="230" width="66" height="88" fill="' + CORAL + '" stroke="#6d4c33" stroke-width="6"/>' + cursorArt(254, 248, 1.7, CREAM) + '</g>' +
          '<g fill="#33302b"><rect x="36" y="32" width="38" height="9" rx="4"/><rect x="246" y="32" width="38" height="9" rx="4"/></g>' +
          '<g fill="' + MARIGOLD + '" opacity=".20"><path d="M55 41 L16 190 H96 Z"/><path d="M265 41 L226 190 H306 Z"/></g>' +
          floorArt(482, '#b3986c', '#8f7550');
      case 'space':
        return bgGrad(ctx, [[0, '#0a1220'], [0.7, '#14202e'], [1, '#1b2a2a']]) + starsArt(80, 460) +
          '<g><circle cx="262" cy="104" r="46" fill="#2e7f76"/><path d="M222 84 C244 70 282 72 302 92 C282 104 244 104 222 92 Z" fill="#38b39c"/>' +
          '<path d="M224 126 C248 114 282 116 300 130 C280 146 244 144 224 134 Z" fill="#1d5c54"/>' +
          '<ellipse cx="262" cy="112" rx="78" ry="16" fill="none" stroke="' + MARIGOLD + '" stroke-width="6" opacity=".85" transform="rotate(-14 262 112)"/></g>' +
          '<circle cx="52" cy="196" r="17" fill="#c95f43"/><circle cx="46" cy="190" r="5" fill="#a8482f"/><circle cx="60" cy="204" r="4" fill="#a8482f"/>' +
          '<g><path d="M36 330 L84 300 L76 318 L92 322 L48 352 Z" fill="' + CREAM + '"/><circle cx="70" cy="318" r="5" fill="' + AQUA + '"/><path d="M40 338 C26 348 18 360 14 374 C28 370 40 362 50 350 Z" fill="' + MARIGOLD + '"/></g>' +
          '<path d="M0 474 C80 448 170 462 320 452 V540 H0 Z" fill="#3d4a4a"/>' +
          '<g fill="#2e3a3a"><ellipse cx="52" cy="506" rx="30" ry="8"/><ellipse cx="278" cy="494" rx="24" ry="7"/><ellipse cx="240" cy="526" rx="34" ry="8"/></g>';
      case 'premiere': {
        var bulbs = '';
        for (var i = 0; i < 13; i++) bulbs += '<circle cx="' + (44 + i * 19.4) + '" cy="50" r="5.4"/><circle cx="' + (44 + i * 19.4) + '" cy="142" r="5.4"/>';
        return bgGrad(ctx, [[0, '#241418'], [1, '#160d10']]) +
          '<g fill="#4a1f2a"><path d="M0 0 H62 L46 500 H0 Z"/><path d="M320 0 H258 L274 500 H320 Z"/></g>' +
          '<g stroke="#632a39" stroke-width="6"><path d="M18 0 L10 500 M40 0 L30 500 M302 0 L310 500 M280 0 L290 500"/></g>' +
          '<rect x="26" y="34" width="268" height="124" rx="14" fill="#331a20" stroke="' + MARIGOLD + '" stroke-width="5"/>' +
          '<g fill="#ffe6a8">' + bulbs + '</g>' + star(88, 96, 24, MARIGOLD) + star(232, 96, 24, MARIGOLD) +
          '<g fill="#fff3c8" opacity=".16"><path d="M52 170 L128 500 H52 Z"/><path d="M268 170 L192 500 H268 Z"/></g>' +
          '<rect y="486" width="320" height="54" fill="#1d1114"/>' +
          '<path d="M88 540 L126 448 H194 L232 540 Z" fill="#a83226"/><path d="M126 448 H194" stroke="' + MARIGOLD + '" stroke-width="5"/>' +
          '<g><path d="M78 452 C110 478 130 478 152 462 M242 452 C210 478 190 478 168 462" fill="none" stroke="#7a2434" stroke-width="7"/>' +
          '<g fill="' + MARIGOLD + '"><circle cx="78" cy="446" r="8"/><circle cx="242" cy="446" r="8"/><rect x="75" y="446" width="6" height="64"/><rect x="239" y="446" width="6" height="64"/></g></g>';
      }
      default:
        return backgroundArt('bg-studio', ctx);
    }
  }

  function auraArt(id) {
    var a = artOf(id); if (!a) return '';
    var s = '', i, an;
    switch (a.k) {
      case 'halftone':
        for (var r = 0; r < 10; r++) for (var c = 0; c < 10; c++) {
          var x = 42 + c * 26, y = 44 + r * 26, dd = Math.hypot(x - 160, y - 170);
          if (dd < 158) s += '<circle cx="' + x + '" cy="' + y + '" r="' + Math.max(1.4, 7.4 - dd / 25).toFixed(1) +
            '" fill="' + ((r + c) % 5 === 0 ? AQUA : CORAL) + '" opacity=".5"/>';
        }
        return s;
      case 'sunburst':
        for (i = 0; i < 18; i++) {
          an = i * Math.PI / 9;
          s += '<path d="M160 216 L' + (160 + 230 * Math.cos(an)).toFixed(0) + ' ' + (216 + 230 * Math.sin(an)).toFixed(0) +
            ' L' + (160 + 230 * Math.cos(an + 0.13)).toFixed(0) + ' ' + (216 + 230 * Math.sin(an + 0.13)).toFixed(0) +
            ' Z" fill="' + MARIGOLD + '" opacity=".26"/>';
        }
        return s + '<circle cx="160" cy="216" r="92" fill="#ffd9a0" opacity=".34"/>';
      case 'ring':
        return '<circle cx="160" cy="208" r="122" fill="none" stroke="' + AQUA + '" stroke-width="18" opacity=".18"/>' +
          '<circle cx="160" cy="208" r="122" fill="none" stroke="#eafff8" stroke-width="6"/>' +
          '<rect x="146" y="76" width="28" height="18" rx="5" fill="#141a1e"/><circle cx="160" cy="85" r="5.4" fill="' + AQUA + '"/>';
      case 'spot':
        return '<path d="M160 -6 L42 506 H278 Z" fill="#fff3c8" opacity=".26"/>' +
          '<ellipse cx="160" cy="508" rx="116" ry="18" fill="#fff3c8" opacity=".42"/>';
      case 'grand':
        return '<circle cx="160" cy="212" r="130" fill="none" stroke="' + MARIGOLD + '" stroke-width="5.4"/>' +
          '<circle cx="160" cy="212" r="112" fill="none" stroke="' + CORAL + '" stroke-width="3.4" stroke-dasharray="4 11"/>' +
          '<circle cx="160" cy="212" r="96" fill="none" stroke="' + AQUA + '" stroke-width="2.6" opacity=".8"/>' +
          [[40, 96], [282, 88], [28, 308], [294, 318], [160, 40], [66, 430], [258, 436]].map(function (p, j) {
            return star(p[0], p[1], j === 4 ? 17 : 12, [MARIGOLD, AQUA, CORAL][j % 3]);
          }).join('');
      default: return '';
    }
  }
  function auraFrameArt(id, pad) {
    var a = artOf(id); if (!a) return '';
    /* Above the original height the scene is taller (see characterSVG),
       so a frame's top bar and the film strips move up with it instead
       of cutting across a crown. At pad 0 the original art below is
       used unchanged. */
    if (pad && a.k === 'frame') {
      return '<rect x="6" y="' + (6 - pad) + '" width="308" height="' + (528 + pad) + '" fill="none" stroke="' + CREAM + '" stroke-width="5"/>' +
        '<rect y="' + (-pad) + '" width="118" height="15" fill="' + AQUA + '"/><rect x="118" y="' + (-pad) + '" width="96" height="15" fill="' + CORAL + '"/>' +
        '<rect x="214" y="' + (-pad) + '" width="106" height="15" fill="' + MARIGOLD + '"/>' +
        '<g fill="#14201b">' + [18, 44, 70, 96].map(function (x) { return '<circle cx="' + x + '" cy="' + (7.5 - pad) + '" r="3.4"/>'; }).join('') + '</g>' +
        cursorArt(292, 500, 1.1, CREAM, '#14201b');
    }
    if (pad && a.k === 'film') {
      var f = '<rect y="' + (-pad) + '" width="27" height="' + (540 + pad) + '" fill="#10151a"/><rect x="293" y="' + (-pad) + '" width="27" height="' + (540 + pad) + '" fill="#10151a"/>';
      for (var fy = 14 - pad; fy < 540; fy += 38) {
        f += '<rect x="7.5" y="' + fy + '" width="12" height="19" rx="3" fill="' + CREAM + '"/>' +
          '<rect x="300.5" y="' + fy + '" width="12" height="19" rx="3" fill="' + CREAM + '"/>';
      }
      return f;
    }
    if (a.k === 'frame') {
      return '<rect x="6" y="6" width="308" height="528" fill="none" stroke="' + CREAM + '" stroke-width="5"/>' +
        '<rect width="118" height="15" fill="' + AQUA + '"/><rect x="118" width="96" height="15" fill="' + CORAL + '"/>' +
        '<rect x="214" width="106" height="15" fill="' + MARIGOLD + '"/>' +
        '<g fill="#14201b">' + [18, 44, 70, 96].map(function (x) { return '<circle cx="' + x + '" cy="7.5" r="3.4"/>'; }).join('') + '</g>' +
        cursorArt(292, 500, 1.1, CREAM, '#14201b');
    }
    if (a.k === 'film') {
      var s = '<rect width="27" height="540" fill="#10151a"/><rect x="293" width="27" height="540" fill="#10151a"/>';
      for (var y = 14; y < 540; y += 38) {
        s += '<rect x="7.5" y="' + y + '" width="12" height="19" rx="3" fill="' + CREAM + '"/>' +
          '<rect x="300.5" y="' + y + '" width="12" height="19" rx="3" fill="' + CREAM + '"/>';
      }
      return s;
    }
    return '';
  }

  /* ---------- body, build and height ----------
     The clothes are some fifteen hundred lines of art cut to one set of
     body landmarks, so a second body is not a second wardrobe. Instead
     the whole finished figure, garments, prints, clips, straps, hands
     and all, passes through one smooth width profile: x moves toward or
     away from the centre line by a factor that depends only on y. A
     point on a sleeve and the point of arm under it share a y, so they
     move together and nothing can drift off a seam, out of a clip or
     away from a wrist, at any slider stop. The profile is 1 above the
     ears and back to 1 at the ankles, so hats and shoes always fit
     exactly; glasses move the little the cheeks move, with the eyes
     under them.

     Three sliders feed it. Build adds or takes away size everywhere a
     body has it (a little at the jaw and neck, most at the torso,
     less at the legs). Body shape is how pronounced the chosen body
     is. The bodies themselves are meant to read clearly at the
     natural stop, respectfully and through the same modest clothes:
     feminine has a narrower jaw and neck, narrower shoulders, a chest
     that is fuller than the waist under it, a clear waist and wider
     hips, with soft garment shading under the chest; masculine is the
     broad shouldered original, and pushing shape up broadens the jaw,
     neck, shoulders and chest into a taper while pulling it down
     softens all of that; neutral sits between, with no chest shading.
     No cutouts, hems or emphasis are added to any garment, and a hijab
     covers the chest shading the way it covers the collar.

     Masculine at build 50 and shape 50 is the identity and skips the
     warp altogether, which is what keeps the original character byte
     for byte. The combined width is held between 0.76 and 1.22, so the
     most extreme slider corners stay a person in the scene instead of
     a line or a wall, and prints stretch no more than that.

     Height is one ordinary SVG scale of the figure (never the scene)
     anchored at the soles, a little more vertical than horizontal, so
     a shorter person is shorter rather than just a smaller copy. */
  var BODY_DELTAS = {
    masculine: [[58, 0], [76, .02], [92, .055], [112, .09], [135, .11], [170, .09],
      [205, .035], [232, -.025], [305, -.012], [380, .025], [450, .008], [492, 0], [540, 0]],
    neutral: [[58, 0], [76, -.01], [92, -.032], [112, -.07], [135, -.062], [170, -.05],
      [228, -.075], [268, .008], [305, .048], [365, .026], [440, .006], [492, 0], [540, 0]],
    feminine: [[58, 0], [76, -.02], [92, -.07], [112, -.15], [135, -.14], [170, -.08],
      [200, -.13], [228, -.18], [268, .02], [305, .12], [365, .065], [440, .014], [492, 0], [540, 0]]
  };
  var BUILD_DELTA = [[58, 0], [80, .015], [98, .05], [118, .12], [165, .165], [232, .18],
    [310, .16], [390, .11], [455, .045], [492, 0], [540, 0]];
  function profileAt(points, y) {
    if (y <= points[0][0]) return points[0][1];
    for (var i = 1; i < points.length; i++) {
      if (y <= points[i][0]) {
        var a = points[i - 1], b = points[i];
        /* smoothstep, so the silhouette has no kink at a landmark */
        var t = (y - a[0]) / (b[0] - a[0]);
        return a[1] + (b[1] - a[1]) * t * t * (3 - 2 * t);
      }
    }
    return points[points.length - 1][1];
  }
  /* How much of the body delta applies. Masculine at 50 is the original
     figure itself, so its delta runs from -1 (softer) through 0 to 1
     (broader). Feminine and neutral are already clear at 50, so the
     slider runs from about a third of that to 1.32 times it. */
  function shapeFactor(c) {
    if (c.body === 'masculine') return (c.shape - 50) / 50;
    return c.shape <= 50 ? 0.3 + 0.7 * c.shape / 50 : 1 + 0.32 * (c.shape - 50) / 50;
  }
  function characterScaleAt(character, y) {
    var c = sanitizeCharacter(character);
    var scale = 1 + profileAt(BODY_DELTAS[c.body], y) * shapeFactor(c) +
      profileAt(BUILD_DELTA, y) * (c.build - 50) / 50;
    return Math.max(0.76, Math.min(1.22, scale));
  }
  /* Soft shading on the garment itself, drawn over the top and under
     the straps, hands and head, so a hijab or a bag strap covers it
     naturally. Width alone cannot show a chest from the front; two
     quiet fold lines can, without changing any garment's cut. */
  function chestArt(look) {
    var c = look.c, o;
    if (c.body === 'feminine') {
      o = Math.round(Math.min(0.32, 0.09 + 0.17 * shapeFactor(c)) * 100) / 100;
      return '<g fill="none" stroke="rgba(6,10,8,' + o + ')" stroke-width="4" stroke-linecap="round">' +
        '<path d="M126 188 C135 200 149 203 157 196"/><path d="M194 188 C185 200 171 203 163 196"/></g>' +
        '<g fill="none" stroke="rgba(255,255,255,' + Math.round(o * 55) / 100 + ')" stroke-width="2.6" stroke-linecap="round">' +
        '<path d="M130 176 C138 170 148 169 155 173"/><path d="M190 176 C182 170 172 169 165 173"/></g>';
    }
    if (c.body === 'masculine' && c.shape > 50) {
      o = Math.round(0.18 * (c.shape - 50) / 50 * 100) / 100;
      return '<g fill="none" stroke="rgba(6,10,8,' + o + ')" stroke-width="3" stroke-linecap="round">' +
        '<path d="M126 180 C137 187 150 188 158 184"/><path d="M194 180 C183 187 170 188 162 184"/></g>';
    }
    return '';
  }
  /* Height 0 to 100: vertical scale 0.80 to about 1.067, with 75
     exactly 1, the original figure, and the horizontal scale moving
     about a third as much. The tallest hat in the shop (a crown whose
     top orb sits at y=0.4) has no room above the original frame, so
     above 75 the scene itself gains headroom: pad is the extra units
     at the top (with room for a frame aura's top bar too), the background gradient and any frame stretch into
     it, and the person grows into real space instead of clipping.
     The width never changes, so the figure is genuinely taller on
     screen, not zoomed out. */
  function characterHeightScale(character) {
    var c = sanitizeCharacter(character);
    var y = Math.round((0.80 + c.height * 0.20 / 75) * 10000) / 10000;
    var x = Math.round((1 + (y - 1) * 0.35) * 10000) / 10000;
    return { x: x, y: y,
      pad: y > 1 ? Math.ceil((516 - 0.4) * y - 516 + 18) : 0 };
  }
  function warpNum(n) { return String(Math.round(n * 100) / 100); }

  /* Rewrite one path in absolute commands with every point warped.
     Handles the full command set (the art uses M C L H V Z and the odd
     relative v, l and h) including implicit repeats and S/T reflection.
     H and V become L, because a vertical line's two ends sit at
     different widths. Stroke widths are left alone on purpose: a seam
     is a seam at any build. */
  function warpPath(d, warpX) {
    var tokens = d.match(/[MLHVCSQTAZmlhvcsqtaz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [];
    var out = '', i = 0, cmd = '', cur = [0, 0], start = [0, 0], cubic = null, quad = null;
    function num() { return parseFloat(tokens[i++]); }
    function pt(rel) { var x = num(), y = num(); return rel ? [cur[0] + x, cur[1] + y] : [x, y]; }
    function w(p) { return warpNum(warpX(p[0], p[1])) + ' ' + warpNum(p[1]); }
    while (i < tokens.length) {
      if (/[A-Za-z]/.test(tokens[i])) cmd = tokens[i++];
      else if (cmd === 'M') cmd = 'L';
      else if (cmd === 'm') cmd = 'l';
      var rel = cmd === cmd.toLowerCase(), k = cmd.toUpperCase(), a, b, p;
      if (k === 'Z') { out += 'Z'; cur = start.slice(); cubic = quad = null; continue; }
      if (k === 'M') { p = pt(rel); cur = start = p; out += 'M' + w(p) + ' '; cubic = quad = null; }
      else if (k === 'L') { p = pt(rel); cur = p; out += 'L' + w(p) + ' '; cubic = quad = null; }
      else if (k === 'H') { p = [(rel ? cur[0] : 0) + num(), cur[1]]; cur = p; out += 'L' + w(p) + ' '; cubic = quad = null; }
      else if (k === 'V') { p = [cur[0], (rel ? cur[1] : 0) + num()]; cur = p; out += 'L' + w(p) + ' '; cubic = quad = null; }
      else if (k === 'C' || k === 'S') {
        a = k === 'C' ? pt(rel) : (cubic ? [2 * cur[0] - cubic[0], 2 * cur[1] - cubic[1]] : cur.slice());
        b = pt(rel); p = pt(rel);
        out += 'C' + w(a) + ' ' + w(b) + ' ' + w(p) + ' ';
        cur = p; cubic = b; quad = null;
      } else if (k === 'Q' || k === 'T') {
        a = k === 'Q' ? pt(rel) : (quad ? [2 * cur[0] - quad[0], 2 * cur[1] - quad[1]] : cur.slice());
        p = pt(rel);
        out += 'Q' + w(a) + ' ' + w(p) + ' ';
        cur = p; quad = a; cubic = null;
      } else if (k === 'A') {
        var rx = num(), ry = num(), rot = num(), large = num(), sweep = num();
        p = pt(rel);
        out += 'A' + warpNum(rx * (warpX(260, p[1]) - 160) / 100) + ' ' + warpNum(ry) + ' ' + rot + ' ' +
          large + ' ' + sweep + ' ' + w(p) + ' ';
        cur = p; cubic = quad = null;
      } else { i++; }
    }
    return out.trim();
  }

  /* Warp a finished figure. Rects take the width at their own middle
     (a print band or a pocket), circles keep their radius so buttons
     and beads stay round, ellipses and polygon points follow the
     profile, lettering moves but is never stretched, and a rotation
     keeps its angle around its warped centre. Gradients are object
     bounding box and need nothing. */
  function warpFigure(svg, character) {
    var c = sanitizeCharacter(character);
    if (c.body === 'masculine' && c.build === 50 && c.shape === 50) return svg;
    function scaleAt(y) { return characterScaleAt(c, y); }
    function warpX(x, y) { return 160 + (x - 160) * scaleAt(y); }
    function attr(tag, name) {
      var m = tag.match(new RegExp(' ' + name + '="(-?[\\d.]+)"'));
      return m ? parseFloat(m[1]) : null;
    }
    function set(tag, name, value) {
      return tag.replace(new RegExp(' ' + name + '="-?[\\d.]+"'),
        ' ' + name + '="' + warpNum(value) + '"');
    }
    svg = svg.replace(/ d="([^"]+)"/g, function (m, d) { return ' d="' + warpPath(d, warpX) + '"'; });
    svg = svg.replace(/<rect [^>]*\/>/g, function (tag) {
      var x = attr(tag, 'x'), y = attr(tag, 'y'), wdt = attr(tag, 'width'), hgt = attr(tag, 'height');
      if (x === null || y === null || wdt === null) return tag;
      var mid = y + (hgt || 0) / 2;
      tag = set(tag, 'x', warpX(x, mid));
      tag = set(tag, 'width', wdt * scaleAt(mid));
      if (attr(tag, 'rx') !== null) tag = set(tag, 'rx', attr(tag, 'rx') * scaleAt(mid));
      return tag;
    });
    svg = svg.replace(/<(?:circle|ellipse) [^>]*\/>/g, function (tag) {
      var cx = attr(tag, 'cx'), cy = attr(tag, 'cy');
      if (cx === null || cy === null) return tag;
      tag = set(tag, 'cx', warpX(cx, cy));
      if (attr(tag, 'rx') !== null) tag = set(tag, 'rx', attr(tag, 'rx') * scaleAt(cy));
      return tag;
    });
    svg = svg.replace(/ points="([^"]+)"/g, function (m, points) {
      return ' points="' + points.trim().split(/\s+/).map(function (pair) {
        var xy = pair.split(',').map(Number);
        return warpNum(warpX(xy[0], xy[1])) + ',' + warpNum(xy[1]);
      }).join(' ') + '"';
    });
    svg = svg.replace(/<text [^>]*>/g, function (tag) {
      var x = attr(tag, 'x'), y = attr(tag, 'y');
      return x === null || y === null ? tag : set(tag, 'x', warpX(x, y));
    });
    svg = svg.replace(/transform="rotate\((-?[\d.]+) (-?[\d.]+) (-?[\d.]+)\)"/g,
      function (m, angle, cx, cy) {
        return 'transform="rotate(' + angle + ' ' + warpNum(warpX(Number(cx), Number(cy))) + ' ' + cy + ')"';
      });
    return svg;
  }

  function characterSVG(equipped, label, character) {
    /* Unknown or mismatched ids fall back to the free default, so a
       damaged save still draws a whole person. */
    var eq = {};
    Object.keys(DEFAULT_EQUIPPED).forEach(function (slot) {
      var id = equipped && equipped[slot];
      eq[slot] = ITEMS[id] && ITEMS[id].slot === slot ? id : DEFAULT_EQUIPPED[slot];
    });
    var look = lookOf(character);
    var u = ++svgSeq;
    var a = topArtOf(eq.top), bottom = artOf(eq.bottoms) || { k: 'jeans' };
    var heightScale = characterHeightScale(look.c);
    var ctx = { u: u, pad: heightScale.pad, sheen: 'sheen' + u, torso: 'torso' + u, sleeveL: 'sl' + u, sleeveR: 'sr' + u, legL: 'll' + u, legR: 'lr' + u };
    var bulk = a.k === 'puffer' ? 7 : a.k === 'coat' || a.k === 'blazer' ? 2 : 0;
    var w = bottomsWidth(bottom);
    var defs = '<defs><linearGradient id="' + ctx.sheen + '" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0" stop-color="#ffffff" stop-opacity=".20"/>' +
      '<stop offset=".34" stop-color="#ffffff" stop-opacity="0"/>' +
      '<stop offset=".66" stop-color="#060a08" stop-opacity="0"/>' +
      '<stop offset="1" stop-color="#060a08" stop-opacity=".30"/></linearGradient>' +
      /* Fabric weave and studio light (Dec 11, 2026): a fine woven thread
         pattern clipped to the garments, a warm key light from the upper
         left and a soft vignette over the finished scene. */
      '<pattern id="' + ctx.sheen + 'w" width="2.2" height="2.2" patternUnits="userSpaceOnUse">' +
      '<path d="M0 .5 H2.2" stroke="rgba(255,255,255,.038)" stroke-width=".8"/>' +
      '<path d="M.5 0 V2.2" stroke="rgba(0,0,0,.055)" stroke-width=".8"/></pattern>' +
      '<radialGradient id="' + ctx.sheen + 'l" cx=".24" cy=".06" r=".95">' +
      '<stop offset="0" stop-color="#fff2dc" stop-opacity=".17"/>' +
      '<stop offset=".5" stop-color="#fff2dc" stop-opacity=".04"/>' +
      '<stop offset="1" stop-color="#fff2dc" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + ctx.sheen + 'v" cx=".5" cy=".40" r=".80">' +
      '<stop offset="0" stop-color="#000000" stop-opacity="0"/>' +
      '<stop offset=".74" stop-color="#000000" stop-opacity="0"/>' +
      '<stop offset="1" stop-color="#000000" stop-opacity=".30"/></radialGradient>' +
      '<clipPath id="' + ctx.torso + '"><path d="' + torsoPath(!!a.short, topHem(a)) + '"/></clipPath>' +
      '<clipPath id="' + ctx.sleeveL + '"><path d="' + sleevePath('L', bulk) + '"/></clipPath>' +
      '<clipPath id="' + ctx.sleeveR + '"><path d="' + sleevePath('R', bulk) + '"/></clipPath>' +
      '<clipPath id="' + ctx.legL + '"><path d="' + legPathSide('L', w) + '"/></clipPath>' +
      '<clipPath id="' + ctx.legR + '"><path d="' + legPathSide('R', w) + '"/></clipPath></defs>';
    /* The scene is never warped or scaled, only the person in it. The
       clips travel with the figure so a print still ends at its seam,
       and the shadow stays on the floor at every height. */
    /* A duffel or hard case stands on the floor, so it does not grow
       with the thighs beside it; everything worn or carried warps
       with the body. At the original stops the order and the art are
       exactly what they always were. */
    var bag = bagArtOf(eq.backpack);
    var floorBag = bag && (bag.k === 'duffel' || bag.k === 'case') ? backpackArt(eq.backpack, ctx) : '';
    var figure = (floorBag ? '' : backpackArt(eq.backpack, ctx)) +
      legArt(eq.bottoms, ctx) +
      shoeArt(eq.shoes, ctx) +
      hairBackArt(look) +
      neckArt(look) + armSkinArt(look) +
      topArt(a, ctx) +
      (a.short ? '' : sleeveArt(a, 'L', ctx) + sleeveArt(a, 'R', ctx)) +
      /* woven thread and hanging folds, clipped to each garment itself
         so every one of the shop's tops, sleeves and legs gets cloth */
      [ctx.legL, ctx.legR, ctx.torso, ctx.sleeveL, ctx.sleeveR].map(function (clip) {
        return clipG(clip, '<rect x="40" y="90" width="240" height="410" fill="url(#' + ctx.sheen + 'w)"/>' +
          '<g fill="none" stroke="rgba(0,0,0,.13)" stroke-width="3.4" stroke-linecap="round">' +
          '<path d="M128 150 C124 220 122 320 124 470"/><path d="M196 150 C200 220 202 320 200 470"/>' +
          '<path d="M96 150 C92 200 94 240 98 272"/><path d="M226 150 C230 198 228 238 222 268"/></g>' +
          '<g fill="none" stroke="rgba(255,255,255,.10)" stroke-width="2.4" stroke-linecap="round">' +
          '<path d="M138 146 C134 220 133 320 135 470"/><path d="M104 148 C100 198 102 238 106 270"/></g>');
      }).join('') +
      chestArt(look) +
      handArt(look) +
      strapArt(eq.backpack, ctx) +
      accessoryArt(eq.accessory, ctx) +
      headArt(look) + hatArt(eq.hat) + glassesArt(eq.glasses);
    var person = '<ellipse cx="160" cy="516" rx="82" ry="10" fill="rgba(6,10,8,.34)"/>' +
      '<ellipse cx="160" cy="515" rx="50" ry="7" fill="rgba(6,10,8,.30)"/>' +
      floorBag + warpFigure(figure, look.c);
    if (look.c.height !== 75) {
      person = '<g transform="translate(160 516) scale(' + heightScale.x + ' ' + heightScale.y +
        ') translate(-160 -516)">' + person + '</g>';
    }
    return '<svg viewBox="0 ' + (-heightScale.pad) + ' 320 ' + (540 + heightScale.pad) +
      '" role="img" aria-label="' + escapeHtml(label || 'Your character') + '">' +
      warpFigure(defs, look.c) + backgroundArt(eq.background, ctx) + auraArt(eq.aura) +
      person + auraFrameArt(eq.aura, heightScale.pad) +
      '<rect x="0" y="' + (-heightScale.pad) + '" width="320" height="' + (540 + heightScale.pad) + '" fill="url(#' + ctx.sheen + 'l)"/>' +
      '<rect x="0" y="' + (-heightScale.pad) + '" width="320" height="' + (540 + heightScale.pad) + '" fill="url(#' + ctx.sheen + 'v)"/>' +
      '</svg>';
  }

  if (typeof document === 'undefined') return;   // Node tests stop here

  /* ================= browser UI ================= */
  var MODULES = Array.isArray(root.QUIZ_MODULES) ? root.QUIZ_MODULES : [];
  var QUESTIONS = Array.isArray(root.QUIZ_QUESTIONS) ? root.QUIZ_QUESTIONS : [];
  var TERMS = root.QUIZ_TERMS && typeof root.QUIZ_TERMS === 'object' ? root.QUIZ_TERMS : {};
  var WHY_WRONG = root.QUIZ_WHY_WRONG && typeof root.QUIZ_WHY_WRONG === 'object' ? root.QUIZ_WHY_WRONG : {};
  var MATCHER = termMatcher(TERMS);
  var VISUALS = root.QUIZ_VISUALS && typeof root.QUIZ_VISUALS === 'object' ? root.QUIZ_VISUALS : { diagrams: {}, questions: {} };
  var MODULE_NAME = {};
  MODULES.forEach(function (m) { MODULE_NAME[String(m.id)] = m.name; });

  var app = document.getElementById('app');
  var save = loadSave();
  var screen = 'home';
  var quiz = null;          // active session
  var lastResult = null;
  var shopFilter = 'top';   /* 172 items: open on Tops so phones stay fast; Everything is one tap away */
  var shopRarity = 'all';
  var shopSort = 'featured';
  var confirmingReset = false;
  var profileMsg = null;    // {kind:'good'|'bad', text}
  var lastTermButton = null;
  var CARDS = buildFlashcards(MODULES, QUESTIONS, TERMS);
  var fc = { category: 'all', onlyReview: false, shuffled: false, order: null,
             index: 0, flipped: false, confirmingReset: false };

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
    ['home', 'cards', 'shop', 'profile'].forEach(function (s) {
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
      app.innerHTML = '<div class="card"><h1 tabindex="-1">Digital Marketing Study Guide</h1>' +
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
      '<div class="hero-character">' + characterSVG(save.equipped, undefined, save.character) + '</div></section>' +

      '<section class="section"><h2>Pick a practice round</h2><div class="mode-grid">' +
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
        '<button type="button" class="mode-card" data-action="nav" data-screen="cards">' +
        '<span class="mode-name">Flashcards<span class="mode-count">' + CARDS.length + ' cards</span></span>' +
        '<p>Every question and glossary term as a flip card. Mark what you know and what to review again.</p></button>' +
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
        '<p>Coins now land as you study too: <strong>3 for a correct answer, 1 for a wrong one</strong>, plus coin streak bonuses ' +
        'when your answer streak hits a milestone: <strong>+5 coins at 3 in a row, +5 at 5, and +10 at 10, 20, 30 and 40</strong>. ' +
        'There are also round and perfect-round bonuses, and <strong>20 coins for your first finished round each day</strong>. Finished rounds also earn power-ups.</p>' +
        '<p style="margin:0">In the shop, <strong>10 XP still exchanges for 5 more coins</strong>. Flashcards pay <strong>2 XP the first time a card is ever marked Know it</strong> and no coins. There is nothing to buy with real money and no random packs.</p></section>' +

      (save.history.length
        ? '<section class="section card"><h2>Recent practice</h2><ul class="history-list">' +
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
             answers: [], chosen: null, xpEarned: 0, coinsEarned: 0, drops: [], reward: null,
             roundId: Date.now()+'-'+Math.random().toString(36).slice(2), finished: false };
    screen = 'quiz';
    render();
  }


  function powerupNames(ids) {
    return (ids||[]).map(function(id){return POWERUP_ITEMS[id]?POWERUP_ITEMS[id].name:id;}).join(', ');
  }
  function powerupState(item,q) {
    var a=save.activePowerups, aid=aidFor(save,q.id,false);
    if(item.id==='double-xp'&&a.doubleXP)return{active:true,text:'Active, '+a.doubleXP+' left'};
    if(item.id==='round-boost'&&a.roundBoost)return{active:true,text:'Active this round'};
    if(item.id==='coin-rush'&&a.coinRush)return{active:true,text:'Active this round'};
    if(item.id==='streak-shield'&&a.shield)return{active:true,text:'Armed'};
    if(item.id==='second-chance'&&a.secondChance)return{active:true,text:'Armed'};
    if(item.id==='double-jeopardy'&&a.jeopardyStake)return{active:true,text:'10 coins staked'};
    if(item.id==='hint'&&aid.hint)return{active:true,text:'Shown below'};
    if(item.id==='fifty-fifty'&&aid.eliminated.length>=2)return{active:true,text:'Two removed'};
    if(!(save.powerups[item.id]>0))return{disabled:true,text:'None left'};
    if(item.id==='double-jeopardy'&&save.coins<10)return{disabled:true,text:'Needs 10 coins'};
    if(item.id==='eraser'&&aid.eliminated.length>=3)return{disabled:true,text:'Nothing to erase'};
    return{text:item.short};
  }
  function renderPowerupBar(q) {
    return '<section class="powerup-bar" aria-label="Power-ups"><div class="powerup-head">'+
      '<strong>Power-ups</strong><span class="small muted">Tap before answering. XP multipliers do not stack; the highest applies.</span></div>'+
      '<div class="powerup-grid">'+POWERUPS.map(function(item){
        var st=powerupState(item,q);
        return '<button type="button" class="powerup-btn'+(st.active?' active':'')+'" data-action="powerup" data-id="'+item.id+'"'+
          ((st.active||st.disabled)?' disabled':'')+' title="'+escapeHtml(item.desc)+'" aria-label="'+
          escapeHtml(item.name+', '+(save.powerups[item.id]||0)+' owned. '+item.desc+' '+st.text)+'">'+
          '<span class="powerup-name">'+escapeHtml(item.name)+'</span>'+
          '<span class="powerup-count">x'+(save.powerups[item.id]||0)+'</span>'+
          '<span class="powerup-status">'+escapeHtml(st.text)+'</span></button>';
      }).join('')+'</div></section>';
  }
  function hintHtml(q) {
    if(!aidFor(save,q.id,false).hint)return '';
    var found=null;
    if(MATCHER){ MATCHER.lastIndex=0; var m;
      while((m=MATCHER.exec(q.q))!==null){ var k=m[2].toLowerCase().replace(/\s+/g,' ');
        if(TERMS[k]){found=TERMS[k];break;} if(!m[2])break; }
      MATCHER.lastIndex=0;
    }
    return '<div class="hint-card" role="status"><strong>Course hint</strong><p style="margin:4px 0 0">'+
      'This sits in <strong>'+escapeHtml(moduleName(q))+'</strong>. '+
      (found?'<strong>'+escapeHtml(found.title)+':</strong> '+escapeHtml(found.def)
        :'Look for the choice that directly serves the business goal in the question, and be suspicious of absolute promises.')+
      '</p></div>';
  }
  function renderPowerupShelf() {
    return '<section class="section"><h2>Power-ups</h2><p class="muted">Earned from streaks and finished rounds, or bought cheaply here. '+
      'No random packs. Double Jeopardy is always optional and capped at a 10-coin stake.</p><div class="powerup-shelf">'+
      POWERUPS.map(function(item){
        var afford=save.coins>=item.price;
        return '<article class="powerup-card"><div class="powerup-card-top"><strong>'+escapeHtml(item.name)+'</strong>'+
          '<span class="powerup-count">x'+(save.powerups[item.id]||0)+'</span></div><p>'+escapeHtml(item.desc)+'</p>'+
          '<button type="button" class="btn small-btn '+(afford?'':'secondary')+'" data-action="buy-powerup" data-id="'+item.id+'"'+
          (afford?'':' disabled')+'>'+(afford?'Buy 1 for '+item.price+' coins':'Need '+(item.price-save.coins)+' more coins')+'</button></article>';
      }).join('')+'</div></section>';
  }

  /* Why-wrong teaching, only ever shown after a final answer. A Second
     Chance first try reveals no reason: the specific reason would often
     point straight at the correct choice, so the retry stays a real retry.
     That first try still appears in the expandable list once the question
     is finally answered, so nothing is lost. */
  function wrongWhy(q, i) {
    var row = WHY_WRONG[q.id];
    return (Array.isArray(row) && typeof row[i] === 'string' && row[i]) ? row[i] : null;
  }
  function whyOthersHtml(q, explained) {
    var letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    var rest = q.choices.map(function (choice, i) { return i; })
      .filter(function (i) { return i !== q.answer && i !== explained && wrongWhy(q, i); });
    if (!rest.length) return '';
    return '<details class="why-others"><summary>Why the others are wrong</summary>' +
      rest.map(function (i) {
        return '<div class="why-other"><p class="why-other-choice"><span class="why-letter">' +
          letters[i] + '</span>' + terms(q.choices[i]) + '</p><p>' + terms(wrongWhy(q, i)) + '</p></div>';
      }).join('') + '</details>';
  }
  /* Light diagrams (visuals.js), mapped by stable question id. Before a
     final answer only the blank version renders: no text in the SVG, a
     neutral caption and a neutral aria-label, so nothing leaks and a
     Second Chance first try (quiz.chosen still null) stays a real retry.
     The labelled version appears only inside the explanation. */
  function visualHtml(q, labeled, hiddenNote) {
    var d = VISUALS.diagrams && VISUALS.diagrams[(VISUALS.questions || {})[q.id]];
    if (!d || typeof d.svg !== 'function') return '';
    return '<figure class="quiz-visual">' +
      '<div class="quiz-visual-art" role="img" aria-label="' +
      escapeHtml(labeled ? d.alt : 'Unlabelled diagram. ' + (hiddenNote || 'Labels are hidden until you answer.')) + '">' +
      d.svg(!!labeled) + '</div>' +
      '<figcaption>' + (labeled ? terms(d.caption) : (hiddenNote || 'Labels hidden until you answer.')) +
      '</figcaption></figure>';
  }
  function explanationHtml(q, chosen) {
    var correct = chosen === q.answer;
    var reason = correct ? null : wrongWhy(q, chosen);
    return (reason
        ? '<p class="why-yours"><strong>Why your pick is wrong:</strong> ' + terms(reason) + '</p>' +
          '<p class="why-correct"><strong>Correct answer:</strong> ' + terms(q.choices[q.answer]) + '</p>'
        : '') +
      '<p style="margin:0">' + terms(q.why) + '</p>' +
      visualHtml(q, true) +
      whyOthersHtml(q, reason ? chosen : null);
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
      (answered ? '' : visualHtml(q, false)) +
      (answered?'':renderPowerupBar(q)) + hintHtml(q) +
      '<div class="choices">' + q.choices.map(function (choice, i) {
        var cls = 'choice', note = '', mark = letters[i];
        var aid = aidFor(save,q.id,false);
        var removed = !answered && aid.eliminated.indexOf(i)>=0;
        var firstTry = !answered && aid.retryChoice===i;
        if (removed) { cls += ' removed locked'; mark = CROSS; note = '<span class="choice-note">Removed by power-up</span>'; }
        if (firstTry) { cls += ' wrong locked'; mark = CROSS; note = '<span class="choice-note">First try. Pick again.</span>'; }
        if (answered && i === q.answer) { cls += ' correct locked'; mark = CHECK; note = '<span class="choice-note">Correct answer</span>'; }
        else if (answered && i === quiz.chosen) { cls += ' wrong locked'; mark = CROSS; note = '<span class="choice-note">Your answer</span>'; }
        else if (answered) cls += ' locked';
        return '<div class="' + cls + '" data-choice="' + i + '">' +
          '<button type="button" class="choice-letter" data-action="choice" data-index="' + i + '"' +
          ((answered||removed||firstTry) ? ' disabled' : '') + ' aria-label="Choose ' + letters[i] + ': ' + escapeHtml(choice) + '">' +
          mark + '</button><div class="choice-body">' + terms(choice) + note + '</div></div>';
      }).join('') + '</div>' +
      (answered
        ? '<div class="feedback ' + (record.correct ? 'good' : 'bad') + '" role="status">' +
          '<div class="feedback-head">' +
          (record.correct ? CHECK.replace('<svg', '<svg width="22" height="22"') + ' Correct'
                          : CROSS.replace('<svg', '<svg width="22" height="22"') + ' Not quite') +
          '<span class="xp-chip">+' + record.xp + ' XP' +
          (record.bonus ? ' (includes +' + record.bonus + ' streak bonus)' : '') + '</span>' +
          '<span class="xp-chip">'+(record.coins>=0?'+':'')+record.coins+' coins</span></div>' +
          ((record.notes&&record.notes.length)?'<p class="small"><strong>'+escapeHtml(record.notes.join(' · '))+'</strong></p>':'') +
          ((record.drops&&record.drops.length)?'<p class="small"><strong>Power-up earned:</strong> '+escapeHtml(powerupNames(record.drops))+'</p>':'') +
          explanationHtml(q, quiz.chosen) + '</div>' +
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
    var aid=aidFor(save,q.id,false);
    if (aid.eliminated.indexOf(i)>=0 || aid.retryChoice===i) return;
    var correct = i === q.answer;
    if (!correct && consumeSecondChance(save,q.id,i)) {
      persist(); render(); toast('Second Chance used. Pick again.'); return;
    }
    var result = applyAnswer(save, correct, q.id);
    quiz.chosen = i;
    quiz.answers[quiz.index] = { id: q.id, chosen: i, correct: correct, xp: result.xp, bonus: result.bonus, coins: result.coins, notes: result.notes, drops: result.drops };
    quiz.xpEarned += result.xp; quiz.coinsEarned += result.coins; quiz.drops=quiz.drops.concat(result.drops);
    persist();
    render();
    if (correct) celebrate(38, null, result.xp);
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
      quiz.reward = completeRound(save,{score:score,total:quiz.questions.length,roundId:quiz.roundId});
      quiz.coinsEarned += quiz.reward.coins; quiz.drops=quiz.drops.concat(quiz.reward.drops);
      recordHistory(save, quiz.label, score, quiz.questions.length);
      persist();
      lastResult = quiz;
    }
    screen = 'results';
    render();
    window.scrollTo(0, 0);
    var pct = quiz.answers.filter(function (a) { return a.correct; }).length / quiz.questions.length;
    celebrate(pct >= 0.7 ? 160 : 60, null, quiz.xpEarned);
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
      '<p><strong>' + pct + '%</strong> &middot; <span class="xp-chip">+' + r.xpEarned + ' XP earned</span> <span class="xp-chip">'+(r.coinsEarned>=0?'+':'')+r.coinsEarned+' coins</span></p>' +
      (r.reward?'<p class="small muted">Round bonus '+r.reward.completion+' coins'+(r.reward.perfect?' · perfect +'+r.reward.perfect:'')+(r.reward.daily?' · first round today +'+r.reward.daily:'')+'. Exchange XP in the shop for even more.</p>':'') +
      (r.drops&&r.drops.length?'<p class="small"><strong>Power-ups earned:</strong> '+escapeHtml(powerupNames(r.drops))+'</p>':'') +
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
              (wrongWhy(q, r.answers[i].chosen)
                ? '<p class="why-yours"><strong>Why your pick is wrong:</strong> ' + terms(wrongWhy(q, r.answers[i].chosen)) + '</p>' : '') +
              '<p class="right-answer">&#10003; Correct: ' + terms(q.choices[q.answer]) + '</p>' +
              '<p style="margin:0">' + terms(q.why) + '</p>' +
              whyOthersHtml(q, r.answers[i].chosen) + '</article>';
          }).join('') + '</section>'
        : '<section class="section card"><h2>Nothing missed</h2><p style="margin:0">Every question right. Try the Full Course or raise the stakes with a longer streak.</p></section>') +
      '</div>';
  }

  /* ---------- shop ---------- */
  function effectPreview(id) {
    var na = artOf(id);
    if (na) {
      var c=na.c,a=na.a,b=na.b,inner='';
      if (na.k==='pixel') inner=[[30,26],[72,58],[116,24],[150,70],[52,92],[132,96]].map(function(q,i){return '<rect x="'+q[0]+'" y="'+q[1]+'" width="15" height="15" fill="'+[c,a,b][i%3]+'"/>';}).join('');
      else if (na.k==='poster') inner='<g><rect x="22" y="30" width="46" height="30" fill="'+c+'" transform="rotate(-14 45 45)"/><rect x="78" y="18" width="46" height="30" fill="'+a+'" transform="rotate(10 100 33)"/><rect x="112" y="66" width="46" height="30" fill="'+b+'" transform="rotate(-8 135 80)"/></g>';
      else if (na.k==='xp') inner='<text x="90" y="58" font-family="Arial,sans-serif" font-size="30" font-weight="bold" fill="'+c+'" text-anchor="middle">+10 XP</text><text x="48" y="96" font-family="Arial,sans-serif" font-size="16" font-weight="bold" fill="'+a+'">+10</text><text x="126" y="98" font-family="Arial,sans-serif" font-size="16" font-weight="bold" fill="'+b+'">+10</text>';
      else if (na.k==='chart') inner='<g><rect x="30" y="76" width="20" height="28" fill="'+c+'"/><rect x="62" y="58" width="20" height="46" fill="'+a+'"/><rect x="94" y="40" width="20" height="64" fill="'+b+'"/><rect x="126" y="20" width="20" height="84" fill="'+c+'"/><path d="M28 68l44-20 38-16 42-20" stroke="#f8f1e3" stroke-width="5" fill="none"/></g>';
      else if (na.k==='click') inner=[[36,24,c],[92,44,a],[140,20,b]].map(function(q){return '<path d="M'+q[0]+' '+q[1]+'v46l13-10 8 17 10-5-8-16h18z" fill="'+q[2]+'"/>';}).join('');
      else if (na.k==='ring'||na.k==='spot') inner=(na.k==='spot'?'<path d="M90 0l-62 116h124z" fill="'+c+'" opacity=".35"/>':'')+'<g fill="none" stroke-width="5"><circle cx="90" cy="58" r="18" stroke="'+c+'"/><circle cx="90" cy="58" r="34" stroke="'+a+'"/><circle cx="90" cy="58" r="50" stroke="'+b+'"/></g>';
      else if (na.k==='comet'||na.k==='neon') inner='<g stroke-width="6" stroke-linecap="round"><path d="M16 34h92" stroke="'+c+'"/><path d="M42 62h110" stroke="'+a+'"/><path d="M10 90h84" stroke="'+b+'"/></g><g fill="#f8f1e3"><circle cx="112" cy="34" r="6"/><circle cx="156" cy="62" r="6"/></g>';
      else if (na.k==='blaze') inner=[[48,c],[90,a],[132,b]].map(function(q){return '<path d="M'+q[0]+' 12q24 34 12 66-6 18-12 18t-12-18q-12-32 12-66z" fill="'+q[1]+'"/>';}).join('');
      else if (na.k==='flash') inner='<circle cx="90" cy="58" r="42" fill="'+c+'" opacity=".8"/><g stroke="'+a+'" stroke-width="5" stroke-linecap="round"><path d="M90 4v18M90 94v18M24 58h20M136 58h20M42 16l13 13M138 16l-13 13"/></g>';
      else if (na.k==='bolt') inner=[[46,c],[92,a],[138,b]].map(function(q){return '<path d="M'+(q[0]+8)+' 8l-22 52h16l-8 42 34-58H'+q[0]+'l12-36z" fill="'+q[1]+'"/>';}).join('');
      else inner='<circle cx="90" cy="58" r="46" fill="none" stroke="'+c+'" stroke-width="5"/>'+[[46,40],[90,24],[136,44],[64,86],[120,88]].map(function(q,i){return '<polygon points="'+starPoints(q[0],q[1],15,6)+'" fill="'+[c,a,b][i%3]+'"/>';}).join('');
      return '<svg viewBox="0 0 180 116" role="img" aria-label="Effect preview" style="background:#14201b">'+inner+'</svg>';
    }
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
    return '<div class="item-preview">' + characterSVG(preview, 'Character wearing ' + item.name, save.character) + '</div>';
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
      '<div><div class="item-slot">' + slotLabel + '</div><div class="item-name">' + escapeHtml(item.name) + '</div>' +
      '<span class="rarity rarity-' + item.rarity.toLowerCase() + '">' + item.rarity + '</span></div>' +
      '<p class="item-desc">' + escapeHtml(item.desc) + '</p>' +
      (equipped ? '<span class="equipped-tag">&#10003; Equipped</span>'
        : owned ? '<span class="small muted">Owned</span>'
        : '<span class="price">' + coinIcon() + item.price + ' coins</span>') +
      (item.slot === 'effect'
        ? '<button type="button" class="btn small-btn secondary" data-action="preview-effect" data-id="' + item.id + '">Preview effect</button>' : '') +
      action + '</article>';
  }

  /* ---------- flashcards ----------
     The Healthcare Core Facts pattern in this studio's clothes: one
     card, tap to flip, Know it or Review again, a category filter,
     review only, and shuffle. Only the face now showing is in the
     page at all, so the answer and the labelled diagram are never
     sitting hidden in the markup: the front gets the blank diagram
     and only the definitions that cannot give the back away (see
     flashcardFrontGuard), the back links fully. Definition buttons
     carry their own data-action, so tapping one opens the definition
     without flipping the card under it. */
  function fcDeck() {
    var deck = filterFlashcards(CARDS, save.cardMarks, fc);
    if (fc.shuffled && fc.order) {
      var byId = {};
      deck.forEach(function (c) { byId[c.id] = c; });
      var ordered = fc.order.map(function (id) { return byId[id]; }).filter(Boolean);
      deck.forEach(function (c) { if (fc.order.indexOf(c.id) < 0) ordered.push(c); });
      deck = ordered;
    }
    fc.index = Math.max(0, Math.min(fc.index, Math.max(0, deck.length - 1)));
    return deck;
  }
  function fcMove(step) {
    var deck = fcDeck();
    if (!deck.length) return;
    fc.index = (fc.index + step + deck.length) % deck.length;
    fc.flipped = false; fc.confirmingReset = false;
    render();
  }
  function fcMark(mark) {
    var deck = fcDeck();
    if (!deck.length) return;
    var card = deck[fc.index];
    var result = markCard(save, card.id, mark);
    persist();
    var after = fcDeck();
    /* If the card left the deck (review only, marked known), this
       index already points at the next card. Otherwise advance,
       stopping at the end rather than wrapping silently. */
    if (after.length && after[fc.index] && after[fc.index].id === card.id &&
        fc.index < after.length - 1) fc.index++;
    fc.flipped = false; fc.confirmingReset = false;
    render();
    if (result.xp) toast('Know it. +' + result.xp + ' XP, first time for this card.');
  }
  function fcResetRow() {
    return '<div class="btn-row">' + (fc.confirmingReset
      ? '<button type="button" class="btn danger small-btn" data-action="fc-reset-confirm">Yes, reset every marking</button>' +
        '<button type="button" class="btn secondary small-btn" data-action="fc-reset-cancel">Keep them</button>' +
        '<span class="small muted">Quiz progress, coins and levels stay. Cards already rewarded will not pay XP again.</span>'
      : '<button type="button" class="btn secondary small-btn" data-action="fc-reset">Reset flashcard markings</button>') +
      '</div>';
  }
  function renderCards() {
    var deck = fcDeck();
    var overall = cardStats(CARDS, save.cardMarks);
    var inFilter = cardStats(filterFlashcards(CARDS, save.cardMarks,
      { category: fc.category }), save.cardMarks);
    var html = '<h1 tabindex="-1">Flashcards</h1>' +
      '<p class="muted">Every course question and glossary term as a flip card. Tap the card to flip it. ' +
      'Highlighted words open their definition without flipping. Keyboard: space flips, arrow keys move, ' +
      'K marks Know it, R marks Review again.</p>' +
      '<p class="fc-stats"><strong>' + overall.known + ' known</strong> &middot; ' + overall.review +
      ' to review again &middot; ' + overall.unmarked + ' unmarked, of ' + overall.total + ' cards' +
      (fc.category !== 'all'
        ? ' <span class="muted">(this filter: ' + inFilter.known + ' known, ' + inFilter.review +
          ' to review, ' + inFilter.unmarked + ' unmarked)</span>' : '') + '</p>' +
      '<div class="fc-filters"><label>Category <select id="fc-category">' +
      '<option value="all"' + (fc.category === 'all' ? ' selected' : '') + '>All cards</option>' +
      '<option value="glossary"' + (fc.category === 'glossary' ? ' selected' : '') + '>Glossary</option>' +
      MODULES.filter(function (m) {
        return CARDS.some(function (c) { return c.category === String(m.id); });
      }).map(function (m) {
        return '<option value="' + escapeHtml(m.id) + '"' +
          (fc.category === String(m.id) ? ' selected' : '') + '>' + escapeHtml(m.name) + '</option>';
      }).join('') + '</select></label>' +
      '<div class="trait-row">' +
      '<button type="button" class="trait-btn" data-action="fc-review" aria-pressed="' + fc.onlyReview +
      '">Review again only</button>' +
      '<button type="button" class="trait-btn" data-action="fc-shuffle" aria-pressed="' + fc.shuffled + '">' +
      (fc.shuffled ? 'Shuffled · shuffle again' : 'Shuffle') + '</button>' +
      (fc.shuffled ? '<button type="button" class="trait-btn" data-action="fc-unshuffle">Back in order</button>' : '') +
      '</div></div>';
    if (!deck.length) {
      app.innerHTML = html + '<div class="card"><p style="margin:0">' + (fc.onlyReview
        ? 'Nothing marked Review again in this filter. Either it is all known, or nothing is marked yet.'
        : 'No cards in this filter yet.') + '</p></div>' + fcResetRow();
      return;
    }
    var card = deck[fc.index];
    var mark = save.cardMarks[card.id];
    var picture = card.kind === 'question'
      ? visualHtml({ id: card.questionId }, fc.flipped, 'Labels hidden until you flip the card.') : '';
    var face = fc.flipped
      ? '<p class="fc-kicker">' + (card.kind === 'term' ? 'Definition' : 'Answer') + '</p>' +
        '<p class="fc-back-text"><strong>' + terms(card.back) + '</strong></p>' +
        (card.extra ? '<p class="fc-extra">' +
          (card.kind === 'term' ? '<span class="fc-extra-label">Example</span> ' : '') +
          terms(card.extra) + '</p>' : '') + picture +
        '<p class="fc-hint">Tap to flip back</p>'
      : '<p class="fc-kicker">' + escapeHtml(card.categoryLabel) + '</p>' +
        '<p class="fc-front-text' + (card.kind === 'term' ? ' fc-term' : '') + '">' +
        linkTerms(card.front, TERMS, MATCHER, flashcardFrontGuard(card, TERMS, MATCHER)) + '</p>' +
        (card.kind === 'term' ? '<p class="fc-hint">What does this mean?</p>' : '') + picture +
        '<p class="fc-hint">Tap to flip</p>';
    app.innerHTML = html +
      '<p class="fc-position">Card ' + (fc.index + 1) + ' of ' + deck.length +
      (mark ? ' &middot; <span class="fc-mark fc-mark-' + mark + '">' +
        (mark === 'known' ? 'Know it' : 'Review again') + '</span>' : '') + '</p>' +
      '<div class="progress fc-bar" role="progressbar" aria-label="Deck progress" aria-valuemin="0" aria-valuemax="' +
      deck.length + '" aria-valuenow="' + (fc.index + 1) + '"><div style="width:' +
      Math.round((fc.index + 1) / deck.length * 100) + '%"></div></div>' +
      '<div class="flashcard' + (fc.flipped ? ' flipped' : '') + '" id="flashcard" tabindex="0" role="button" ' +
      'data-action="fc-flip" aria-label="' +
      (fc.flipped ? 'Card back. Activate to see the front.' : 'Card front. Activate to flip and see the answer.') +
      '"><div class="flashcard-face">' + face + '</div></div>' +
      '<div class="fc-actions">' +
      '<button type="button" class="btn secondary" data-action="fc-prev" aria-label="Previous card">&larr; Previous</button>' +
      '<button type="button" class="btn fc-review-btn" data-action="fc-mark" data-mark="review">Review again</button>' +
      '<button type="button" class="btn" data-action="fc-mark" data-mark="known">Know it</button>' +
      '<button type="button" class="btn secondary" data-action="fc-next" aria-label="Next card">Next &rarr;</button></div>' +
      '<p class="small muted">Marking a card moves to the next one. The first time a card is ever marked Know it, ' +
      'it pays ' + CARD_XP + ' XP. Cards never pay coins, so the quiz stays the way to earn the shop. ' +
      'Markings save on this device and travel in your backup code.</p>' + fcResetRow();
  }

  function renderShop() {
    var blocks = Math.floor(save.xpBalance / EXCHANGE_XP);
    var items = CATALOG.filter(function (it) {
      return (shopFilter === 'all' || it.slot === shopFilter) &&
             (shopRarity === 'all' || it.rarity === shopRarity);
    });
    if (shopSort === 'price-low') items = items.slice().sort(function(x,y){return x.price-y.price;});
    if (shopSort === 'price-high') items = items.slice().sort(function(x,y){return y.price-x.price;});
    if (shopSort === 'rarity') { var rank={Legendary:0,Epic:1,Rare:2,Common:3};
      items = items.slice().sort(function(x,y){return rank[x.rarity]-rank[y.rarity]||y.price-x.price;}); }
    if (shopSort === 'name') items = items.slice().sort(function(x,y){return x.name.localeCompare(y.name);});
    app.innerHTML =
      '<h1 tabindex="-1">Shop</h1>' +
      '<p class="muted">Cosmetics and power-ups, everything earned by studying. No real money, no random packs.</p>' +
      '<section class="shop-top"><div class="hero-character">' + characterSVG(save.equipped, undefined, save.character) + '</div>' +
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

      '<p class="small muted">Skin tone, hair, body, build and height are free and live on your ' +
      'profile, not in the shop. <button type="button" class="link-btn" data-action="nav" ' +
      'data-screen="profile">Customize your character</button></p>' +
      renderPowerupShelf() +
      '<div class="filter-row" role="group" aria-label="Shop categories">' +
        [{ id: 'all', label: 'Everything' }].concat(SLOTS).map(function (s) {
          return '<button type="button" class="filter-btn" data-action="filter" data-slot="' + s.id +
            '" aria-pressed="' + (shopFilter === s.id) + '">' + s.label + '</button>';
        }).join('') + '</div>' +
      '<div class="shop-controls">' +
        '<label>Rarity <select id="shop-rarity">' +
          ['all','Common','Rare','Epic','Legendary'].map(function(r){
            return '<option value="'+r+'"'+(shopRarity===r?' selected':'')+'>'+(r==='all'?'Every rarity':r)+'</option>';}).join('') +
        '</select></label>' +
        '<label>Sort <select id="shop-sort">' +
          [['featured','Featured'],['price-low','Price, low to high'],['price-high','Price, high to low'],['rarity','Rarest first'],['name','Name']].map(function(o){
            return '<option value="'+o[0]+'"'+(shopSort===o[0]?' selected':'')+'>'+o[1]+'</option>';}).join('') +
        '</select></label>' +
        '<span class="muted small" role="status">' + items.length + ' of ' + CATALOG.length + ' items</span></div>' +
      (items.length ? '<section class="item-grid">' + items.map(itemCard).join('') + '</section>'
                    : '<div class="card"><h2>Nothing here yet</h2><p style="margin:0">No items match that category and rarity. Try another rarity.</p></div>');
  }

  /* ---------- character customizer (profile) ----------
     Free traits, kept well away from the shop's prices: no coins, no XP,
     no rarity, and the preview beside the controls is the real figure
     in whatever is equipped, so a person sees their own clothes fit
     before they leave the page. Every choice is a labelled button, so
     colour is never the only thing saying what a swatch is. */
  function traitButton(key, value, label, pressed, swatch, aria) {
    return '<button type="button" class="trait-btn" data-action="character" data-key="' + key +
      '" data-value="' + value + '" aria-pressed="' + !!pressed + '"' +
      (aria ? ' aria-label="' + escapeHtml(aria) + '"' : '') + '>' +
      (swatch ? '<span class="trait-swatch" style="background:' + swatch + '" aria-hidden="true"></span>' : '') +
      '<span>' + escapeHtml(label) + '</span></button>';
  }
  function traitGroup(label, buttons, note) {
    return '<div class="trait-group"><h3>' + label + '</h3>' +
      (buttons ? '<div class="trait-row" role="group" aria-label="' + label + '">' + buttons + '</div>' : '') +
      (note ? '<p class="small muted trait-note">' + note + '</p>' : '') + '</div>';
  }
  /* One slider with its ends named and its value in words and numbers.
     Dragging it redraws only the preview beside it (see the input
     handler), so the figure changes under the finger and the slider
     never loses the drag to a page rebuild. */
  function traitSlider(key, c, note) {
    var spec = CHARACTER_SLIDERS[key];
    return '<div class="trait-group"><h3><label for="char-' + key + '">' + spec.label + '</label></h3>' +
      '<div class="slider-row"><span aria-hidden="true">' + spec.low + '</span>' +
      '<input type="range" id="char-' + key + '" data-character-slider="' + key + '" min="' + spec.min +
      '" max="' + spec.max + '" step="' + spec.step + '" value="' + c[key] + '" aria-label="' + spec.label +
      ', ' + spec.low.toLowerCase() + ' to ' + spec.high.toLowerCase() + '">' +
      '<span aria-hidden="true">' + spec.high + '</span></div>' +
      '<p class="small trait-note"><output id="char-' + key + '-out" for="char-' + key + '">' +
      characterSliderLabel(key, c[key]) + ' · ' + c[key] + ' of 100</output>' +
      (note ? ' <span class="muted">' + note + '</span>' : '') + '</p></div>';
  }
  function renderCustomizer() {
    var c = sanitizeCharacter(save.character);
    var hijab = c.hair === 'hijab';
    return '<section class="section card customizer" id="customizer"><h2>Your character</h2>' +
      '<p class="muted"><strong>Always free.</strong> This is who your character is, not something to ' +
      'buy, so nothing here costs coins or XP and nothing is locked. Pick the traits that fit you. ' +
      'Your clothes, hats and bags are cut to the body you pick, and your choice is saved on this ' +
      'device and carried in your backup code.</p>' +
      '<div class="customizer-grid"><div class="profile-character" id="customizer-preview">' +
        characterSVG(save.equipped, 'Your character as customized', c) + '</div><div>' +
      traitGroup('Skin tone', SKIN_TONES.map(function (t, i) {
        return traitButton('skin', t.id, String(i + 1), c.skin === t.id, t.base,
          'Skin tone ' + (i + 1) + ' of ' + SKIN_TONES.length +
          (i === 0 ? ', lightest' : i === SKIN_TONES.length - 1 ? ', deepest' : ''));
      }).join('')) +
      traitGroup('Hair', CHARACTER_OPTIONS.hair.map(function (o) {
        return traitButton('hair', o.id, o.label, c.hair === o.id);
      }).join('')) +
      traitGroup(hijab ? 'Hijab colour' : 'Hair colour', HAIR_COLORS.map(function (t) {
        return traitButton('hairColor', t.id, t.label, c.hairColor === t.id, t.base);
      }).join('')) +
      traitGroup('Body', CHARACTER_OPTIONS.body.map(function (o) {
        return traitButton('body', o.id, o.label, c.body === o.id);
      }).join('')) +
      traitSlider('shape', c, 'How pronounced that body is.') +
      traitSlider('build', c, 'Add or take away size.') +
      traitSlider('height', c) +
      (hijab
        ? traitGroup('Facial hair', '', 'Not shown with a hijab. Your setting is kept for other styles.')
        : traitGroup('Facial hair', CHARACTER_OPTIONS.facialHair.map(function (o) {
            return traitButton('facialHair', o.id, o.label, c.facialHair === o.id);
          }).join(''), 'In your hair colour.')) +
      '<div class="btn-row"><button type="button" class="btn secondary small-btn" ' +
        'data-action="character-reset">Back to the original character</button></div>' +
      '</div></div></section>';
  }

  /* ---------- profile and settings ---------- */
  function renderProfile() {
    var accuracy = save.totalAnswered ? Math.round(save.totalCorrect / save.totalAnswered * 100) + '%' : '—';
    app.innerHTML =
      '<h1 tabindex="-1">Profile</h1>' +
      '<section class="profile-grid"><div class="profile-character">' + characterSVG(save.equipped, undefined, save.character) + '</div>' +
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

      renderCustomizer() +

      (save.history.length
        ? '<section class="section card"><h2>Practice history</h2><ul class="history-list">' +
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
  var EFFECT_COLOURS = ['#38e1c6', '#ff6a59', '#ffc24b', '#4d7fa8', '#f4f0e4'];
  var particles = [], confettiRunning = false;

  /* Expansion effects. Canvas only, pointer-events:none in CSS, so an
     effect can never block a tap or delay the next question. */
  function spawnEffect(kind, a, count, xp) {
    var W = window.innerWidth, H = window.innerHeight, cols = [a.c, a.a, a.b];
    var i, n = Math.max(14, count);
    function add(p) { particles.push(Object.assign({ kind: kind, g: 0, delay: 0, rot: 0, vr: 0, vx: 0, vy: 0, life: 70, size: 8, colour: cols[0] }, p)); }
    if (a.k === 'pixel') for (i = 0; i < n; i++) add({ shape:'pixel', x: Math.random()*W, y: -20-Math.random()*H*.35, vy: 3+Math.random()*4, vx:(Math.random()-.5)*1.2, size:7+Math.random()*8, colour:cols[i%3], life:110, vr:(Math.random()-.5)*.15 });
    else if (a.k === 'poster') for (i = 0; i < n*.7; i++) add({ shape:'poster', x:W/2, y:H*.38, vx:(Math.random()-.5)*11, vy:-(3+Math.random()*7), g:.2, size:16+Math.random()*18, colour:cols[i%3], rot:Math.random()*3, vr:(Math.random()-.5)*.25, life:85 });
    else if (a.k === 'xp') { for (i = 0; i < 9; i++) add({ shape:'xp', text:'+'+(xp||10)+' XP', x:W/2+(Math.random()-.5)*W*.55, y:H*.55+Math.random()*50, vy:-(1.6+Math.random()*1.4), vx:(Math.random()-.5)*1.4, size:i?16:26, colour:cols[i%3], life:85, delay:i*4 });
      for (i = 0; i < 18; i++) add({ shape:'pixel', x:W/2+(Math.random()-.5)*W*.5, y:H*.55, vy:-(2+Math.random()*3), g:.05, size:6, colour:cols[i%3], life:70 }); }
    else if (a.k === 'chart') { for (i = 0; i < 7; i++) add({ shape:'bar', x:W/2-150+i*50, y:H*.78, size:34, h:36+i*24, colour:cols[i%3], life:95, delay:i*5 });
      add({ shape:'trend', x:W/2-150, y:H*.78, life:105, colour:'#f8f1e3' }); }
    else if (a.k === 'click') for (i = 0; i < n*.6; i++) add({ shape:'cursor', x:W/2+(Math.random()-.5)*W*.7, y:H*.42+(Math.random()-.5)*120, vx:(Math.random()-.5)*5, vy:-(2+Math.random()*4), g:.12, size:13+Math.random()*10, colour:cols[i%3], rot:(Math.random()-.5)*.7, life:80 });
    else if (a.k === 'ring' || a.k === 'spot') { if (a.k==='spot') add({ shape:'spot', x:W/2, y:0, life:80, colour:a.c });
      for (i = 0; i < 4; i++) add({ shape:'ring', x:W/2, y:H*.42, r:12, vr:4.5, colour:cols[i%3], life:62, delay:i*9, size:5 });
      for (i = 0; i < 24; i++) { var an=i/24*Math.PI*2; add({ shape:'pixel', x:W/2, y:H*.42, vx:Math.cos(an)*5, vy:Math.sin(an)*5, size:6, colour:cols[i%3], life:55 }); } }
    else if (a.k === 'comet' || a.k === 'neon') for (i = 0; i < (a.k==='neon'?14:20); i++) add({ shape:'trail', x:-80-Math.random()*220, y:40+Math.random()*H*.55, vx:10+Math.random()*7, vy:a.k==='neon'?0:2.2, size:a.k==='neon'?110:70, colour:cols[i%3], life:95, delay:i*3 });
    else if (a.k === 'blaze') { var boost = Math.min(2.2, 1 + (save.currentStreak||0)*.12);
      for (i = 0; i < n; i++) add({ shape:'flame', x:W/2+(Math.random()-.5)*W*.65, y:H*.82, vy:-(2.4+Math.random()*3.4)*boost, vx:(Math.random()-.5)*1.6, size:(12+Math.random()*16)*boost, colour:cols[i%3], life:75, delay:Math.random()*14 }); }
    else if (a.k === 'flash') { add({ shape:'flash', x:W/2, y:H*.4, r:30, vr:16, life:30, colour:a.c });
      for (i = 0; i < 28; i++) { var a2=Math.random()*Math.PI*2; add({ shape:'pixel', x:W/2, y:H*.4, vx:Math.cos(a2)*(3+Math.random()*6), vy:Math.sin(a2)*(3+Math.random()*6), size:5, colour:cols[i%3], life:55 }); } }
    else if (a.k === 'bolt') for (i = 0; i < 16; i++) add({ shape:'bolt', x:W*(.12+Math.random()*.76), y:H*(.12+Math.random()*.4), vy:1.2, size:22+Math.random()*22, colour:cols[i%3], life:58, delay:i*4 });
    else if (a.k === 'grand') { spawnEffect(kind,{k:'ring',c:a.c,a:a.a,b:a.b},count,xp);
      for (i = 0; i < n; i++) add({ kind:['stars','coins','ribbons'][i%3], x:W/2+(Math.random()-.5)*W*.8, y:H*.34, vx:(Math.random()-.5)*8, vy:-(4+Math.random()*6), g:.2, size:8+Math.random()*6, colour:cols[i%3], rot:Math.random()*3, vr:(Math.random()-.5)*.3, life:105, delay:i%18 }); }
  }
  function drawShape(ctx, p) {
    ctx.fillStyle = p.colour; ctx.strokeStyle = p.colour;
    if (p.shape==='pixel') { ctx.rotate(p.rot); ctx.fillRect(-p.size/2,-p.size/2,p.size,p.size); }
    else if (p.shape==='poster') { ctx.rotate(p.rot); ctx.fillRect(-p.size/2,-p.size/3,p.size,p.size*.66); ctx.fillStyle='rgba(20,18,16,.35)'; ctx.fillRect(-p.size/2,p.size*.12,p.size,4); }
    else if (p.shape==='xp') { ctx.font='850 '+p.size+'px system-ui,sans-serif'; ctx.textAlign='center'; ctx.lineWidth=4; ctx.strokeStyle='rgba(20,18,16,.75)'; ctx.strokeText(p.text,0,0); ctx.fillText(p.text,0,0); }
    else if (p.shape==='bar') { var grow=Math.min(1,(95-p.life+18)/28); ctx.fillRect(-p.size/2,-p.h*grow,p.size,p.h*grow); }
    else if (p.shape==='trend') { ctx.lineWidth=5; ctx.lineCap='round'; ctx.beginPath(); ctx.moveTo(0,-52); ctx.lineTo(100,-92); ctx.lineTo(190,-128); ctx.lineTo(308,-196); ctx.stroke(); }
    else if (p.shape==='cursor') { ctx.rotate(p.rot); var s=p.size; ctx.beginPath(); ctx.moveTo(0,-s); ctx.lineTo(0,s); ctx.lineTo(s*.42,s*.58); ctx.lineTo(s*.7,s*1.15); ctx.lineTo(s*1.05,s*.92); ctx.lineTo(s*.78,s*.4); ctx.lineTo(s*1.25,s*.4); ctx.closePath(); ctx.fill(); }
    else if (p.shape==='ring') { ctx.lineWidth=p.size; ctx.beginPath(); ctx.arc(0,0,p.r,0,Math.PI*2); ctx.stroke(); }
    else if (p.shape==='flash') { ctx.globalAlpha*=.38; ctx.beginPath(); ctx.arc(0,0,p.r,0,Math.PI*2); ctx.fill(); }
    else if (p.shape==='spot') { ctx.globalAlpha*=.22; ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(-190,window.innerHeight); ctx.lineTo(190,window.innerHeight); ctx.closePath(); ctx.fill(); }
    else if (p.shape==='trail') { ctx.lineWidth=5; ctx.lineCap='round'; ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(-p.size,-p.vy*9); ctx.stroke(); ctx.beginPath(); ctx.arc(0,0,5,0,Math.PI*2); ctx.fill(); }
    else if (p.shape==='flame') { var f=p.size; ctx.beginPath(); ctx.moveTo(0,-f); ctx.quadraticCurveTo(f*.75,-f*.2,f*.45,f*.55); ctx.quadraticCurveTo(0,f,-f*.45,f*.55); ctx.quadraticCurveTo(-f*.75,-f*.2,0,-f); ctx.fill(); }
    else if (p.shape==='bolt') { var b=p.size; ctx.beginPath(); ctx.moveTo(b*.2,-b); ctx.lineTo(-b*.35,b*.1); ctx.lineTo(b*.05,b*.1); ctx.lineTo(-b*.2,b); ctx.lineTo(b*.45,-b*.15); ctx.lineTo(b*.05,-b*.15); ctx.closePath(); ctx.fill(); }
  }
  function calmCelebrate(xp) {
    /* Reduced motion: one still ring and the XP, no movement at all. */
    var canvas = document.getElementById('confetti');
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = window.innerWidth * dpr; canvas.height = window.innerHeight * dpr;
    var ctx = canvas.getContext('2d'); ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.strokeStyle = '#c9f16f'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(window.innerWidth/2, window.innerHeight*.4, 54, 0, Math.PI*2); ctx.stroke();
    ctx.fillStyle = '#f8f1e3'; ctx.font = '850 20px system-ui,sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('+' + (xp || 10) + ' XP', window.innerWidth/2, window.innerHeight*.4 + 7);
    setTimeout(function () { ctx.clearRect(0,0,window.innerWidth,window.innerHeight); }, 900);
  }

  function celebrate(count, override, xp) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { calmCelebrate(xp); return; }
    var canvas = document.getElementById('confetti');
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    var kind = override || save.equipped.effect;
    var na = artOf(kind);
    if (na) { spawnEffect(kind, na, count, xp);
      if (!confettiRunning) { confettiRunning = true; requestAnimationFrame(confettiFrame); } return; }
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
      p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= 0.992; if (p.r != null) p.r += p.vr; else p.rot += p.vr; p.life--;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.globalAlpha = Math.min(1, p.life / 26);
      ctx.fillStyle = p.colour; ctx.strokeStyle = p.colour;
      if (p.shape) { drawShape(ctx, p); }
      else if (p.kind === 'stars') {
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
    else if (screen === 'cards') renderCards();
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
    if (action === 'preview-effect') { celebrate(90, el.getAttribute('data-id'), 10); return; }
    if (action === 'powerup') {
      if (!quiz || quiz.chosen!==null) return;
      var used=activatePowerup(save,el.getAttribute('data-id'),quiz.questions[quiz.index]);
      if (used.ok) { if(el.getAttribute('data-id')==='double-jeopardy')quiz.coinsEarned-=10;
        persist(); toast(used.item.name+' active.'); } else toast(used.reason);
      render(); return;
    }
    if (action === 'buy-powerup') {
      var bp=buyPowerup(save,el.getAttribute('data-id'));
      if(bp.ok){persist();toast(bp.item.name+' added to your power-ups.');}
      else if(bp.reason==='coins')toast('You need '+bp.need+' more coins.');
      render(); return;
    }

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
    if (action === 'fc-flip') {
      fc.flipped = !fc.flipped; render();
      var cardEl = document.getElementById('flashcard');
      if (cardEl && cardEl.focus) cardEl.focus({ preventScroll: true });
      return;
    }
    if (action === 'fc-prev') { fcMove(-1); return; }
    if (action === 'fc-next') { fcMove(1); return; }
    if (action === 'fc-mark') { fcMark(el.getAttribute('data-mark')); return; }
    if (action === 'fc-review') {
      fc.onlyReview = !fc.onlyReview; fc.index = 0; fc.flipped = false; render(); return;
    }
    if (action === 'fc-shuffle') {
      fc.shuffled = true;
      fc.order = shuffle(CARDS.map(function (c) { return c.id; }));
      fc.index = 0; fc.flipped = false; render(); return;
    }
    if (action === 'fc-unshuffle') {
      fc.shuffled = false; fc.order = null; fc.index = 0; fc.flipped = false; render(); return;
    }
    if (action === 'fc-reset') { fc.confirmingReset = true; render(); return; }
    if (action === 'fc-reset-cancel') { fc.confirmingReset = false; render(); return; }
    if (action === 'fc-reset-confirm') {
      /* Markings only: the rewarded list stays, so XP cannot be farmed. */
      save.cardMarks = {}; fc.index = 0; fc.flipped = false; fc.confirmingReset = false;
      persist(); render(); toast('Flashcard markings reset.'); return;
    }
    if (action === 'character' || action === 'character-reset') {
      var key = el.getAttribute('data-key'), value = el.getAttribute('data-value');
      if (action === 'character-reset') save.character = Object.assign({}, DEFAULT_CHARACTER);
      else if (!setCharacterOption(save, key, value)) return;
      persist(); render();
      /* The page was rebuilt under the finger: put focus back on the
         same control instead of dropping it at the top. */
      var again = action === 'character-reset'
        ? app.querySelector('[data-action="character-reset"]')
        : app.querySelector('[data-action="character"][data-key="' + key + '"][data-value="' + value + '"]');
      if (again) again.focus({ preventScroll: true });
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

  /* Sliders: while one is dragged, save the stop and redraw only the
     preview and the slider's own value, so the figure changes live
     under the finger and the drag is never broken by a page rebuild.
     On release (change) the whole page renders, so the profile figure
     above catches up too, with focus put back on the same slider. */
  document.addEventListener('input', function (event) {
    var el = event.target;
    var key = el.getAttribute && el.getAttribute('data-character-slider');
    if (!key || !setCharacterOption(save, key, Number(el.value))) return;
    persist();
    var c = sanitizeCharacter(save.character);
    var out = document.getElementById('char-' + key + '-out');
    if (out) out.textContent = characterSliderLabel(key, c[key]) + ' · ' + c[key] + ' of 100';
    var preview = document.getElementById('customizer-preview');
    if (preview) preview.innerHTML = characterSVG(save.equipped, 'Your character as customized', save.character);
  });
  document.addEventListener('change', function (event) {
    var sliderKey = event.target.getAttribute && event.target.getAttribute('data-character-slider');
    if (sliderKey) {
      if (!setCharacterOption(save, sliderKey, Number(event.target.value))) return;
      persist(); render();
      var again = document.getElementById('char-' + sliderKey);
      if (again && again.focus) again.focus({ preventScroll: true });
      return;
    }
    if (event.target.id === 'fc-category') {
      fc.category = event.target.value; fc.index = 0; fc.flipped = false;
      fc.confirmingReset = false; render(); return;
    }
    if (event.target.id === 'shop-rarity' || event.target.id === 'shop-sort') {
      var rarityEl=document.getElementById('shop-rarity'), sortEl=document.getElementById('shop-sort');
      if (rarityEl) shopRarity=rarityEl.value;
      if (sortEl) shopSort=sortEl.value;
      render();
    }
  });
  document.getElementById('term-scrim').addEventListener('click', closeTerm);
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !document.getElementById('term-panel').hidden) { closeTerm(); return; }
    if (screen !== 'cards') return;
    var tag = event.target && event.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (event.key === 'ArrowLeft') fcMove(-1);
    else if (event.key === 'ArrowRight') fcMove(1);
    else if ((event.key === ' ' || event.key === 'Enter') && event.target.id === 'flashcard') {
      event.preventDefault();
      fc.flipped = !fc.flipped; render();
      var again = document.getElementById('flashcard');
      if (again && again.focus) again.focus({ preventScroll: true });
    }
    else if ((event.key === 'k' || event.key === 'K') && tag !== 'BUTTON') fcMark('known');
    else if ((event.key === 'r' || event.key === 'R') && tag !== 'BUTTON') fcMark('review');
  });

  render();

  /* Offline support. Relative path, and only where service workers are
     allowed, so opening the file directly still works. */
  if ('serviceWorker' in navigator &&
      (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(function () { /* offline is a bonus */ });
    });
  }
})();
