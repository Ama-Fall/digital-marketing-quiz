'use strict';
/* Original diagrams for the Digital Marketing Study Guide, drawn as inline
   SVG in the after-hours creator studio style: a green-black studio,
   cream type, aqua, coral and marigold. Realistic rendering pass
   (Dec 11, 2026): real objects with volume instead of clip-art —
   metal-framed phones with side keys, camera islands, status bars and
   glass reflections; a bezelled monitor on its stand showing a
   dashboard with window chrome, gridlined charts and gradient bars;
   a glass funnel with elliptical rims; a laptop and a vented server
   rack; photographic product shots (studio backdrop, softbox glow,
   glass bottle with highlights) and profile-photo avatars with hair,
   skin shading and clothing. Lighting is consistent: key light from
   the upper left, contact shadows under every object, no cartoon
   outlines, no cute faces. Honest limit: this is shaded SVG
   illustration, not photography. No copied images, logos or brand
   marks. Only concepts that actually appear in the 47 questions.

   Leak rule: svg(false) is the pre-answer version. It contains NO text
   elements at all (enforced by test-visuals.js), no numbers, no arrows
   that give away a direction, and no answer-bearing distinctions: equal
   boxes instead of the campaign tree, identical phones instead of named
   placements, even bars in both budget panels, identical A/B cards.
   Decorative detail (reflections, avatars, product shots) is identical
   across the panels it appears in, so realism adds no clue.
   svg(true) appears only inside the explanation after a final answer, so
   a Second Chance first try still shows the blank version.

   Questions are mapped by stable id here, so data.js is untouched. */
(function (root) {
  var C = { bg: '#0e1a15', panel: '#16241d', panel2: '#1d2f26', ink: '#f4f0e4',
    muted: '#b9c6b8', line: '#3a5044', aqua: '#38e1c6', coral: '#ff8a78',
    marigold: '#ffc24b', dark: '#08110d', record: '#ff6a59' };
  var seq = 0, P = '';
  function uid() { return P + 'u' + (++seq); }
  function g(name) { return 'url(#' + P + name + ')'; }

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function txt(x, y, s, size, fill, weight, anchor) {
    return '<text x="' + x + '" y="' + y + '" font-size="' + (size || 16) + '" fill="' +
      (fill || C.ink) + '" text-anchor="' + (anchor || 'middle') + '" font-weight="' + (weight || 800) +
      '" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif">' + esc(s) + '</text>';
  }
  function rect(x, y, w, h, r, fill, stroke, sw, extra) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (r || 0) +
      '" fill="' + (fill || 'none') + '" stroke="' + (stroke || 'none') + '" stroke-width="' + (sw || 0) + '"' + (extra || '') + '/>';
  }
  function circ(x, y, r, fill, stroke, w, extra) {
    return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + (fill || 'none') +
      '" stroke="' + (stroke || 'none') + '" stroke-width="' + (w || 0) + '"' + (extra || '') + '/>';
  }
  function ell(x, y, rx, ry, fill, extra) {
    return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + fill + '"' + (extra || '') + '/>';
  }
  function ln(x1, y1, x2, y2, stroke, w, dash) {
    return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + stroke +
      '" stroke-width="' + (w || 2) + '" stroke-linecap="round"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>';
  }
  function path(d, fill, extra) { return '<path d="' + d + '" fill="' + (fill || 'none') + '"' + (extra || '') + '/>'; }
  function arrow(x1, y1, x2, y2, color) {
    var a = Math.atan2(y2 - y1, x2 - x1), L = 10;
    return ln(x1, y1, x2, y2, color, 2.6) + path('M' + x2 + ' ' + y2 + ' L' +
      (x2 - L * Math.cos(a - .42)).toFixed(1) + ' ' + (y2 - L * Math.sin(a - .42)).toFixed(1) + ' L' +
      (x2 - L * Math.cos(a + .42)).toFixed(1) + ' ' + (y2 - L * Math.sin(a + .42)).toFixed(1) + ' Z', color);
  }
  /* Soft contact shadow: stacked ellipses, no filter dependency. */
  function shadow(cx, cy, rx, ry, o) {
    return ell(cx, cy, rx, ry, 'rgba(0,0,0,' + (o || .28) * .45 + ')') +
      ell(cx, cy, rx * .78, ry * .78, 'rgba(0,0,0,' + (o || .28) * .6 + ')') +
      ell(cx, cy, rx * .52, ry * .58, 'rgba(0,0,0,' + (o || .28) + ')');
  }
  function stops(list) {
    return list.map(function (s) {
      return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>';
    }).join('');
  }
  function lin(id, x2, y2, list) {
    return '<linearGradient id="' + P + id + '" x1="0" y1="0" x2="' + x2 + '" y2="' + y2 + '">' + stops(list) + '</linearGradient>';
  }
  /* Studio room: lit back wall with acoustic panels, a floor that catches
     the key light, and a vignette. No words, ever. */
  function open(h) {
    P = 'v' + (++seq) + '-';
    var s = '<svg viewBox="0 0 460 ' + h + '" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><defs>' +
      lin('bg', 0, 1, [[0, '#1a2b21'], [.62, '#101d16'], [1, '#0a130e']]) +
      lin('floor', 0, 1, [[0, '#1d2f25'], [1, '#070d09']]) +
      lin('panel', 0, 1, [[0, '#24382c'], [.5, '#19281f'], [1, '#121e16']]) +
      lin('card', 0, 1, [[0, '#22352a'], [1, '#15221a']]) +
      lin('screen', 0, 1, [[0, '#14231b'], [1, '#0c1711']]) +
      lin('metal', 1, 0, [[0, '#6a756d'], [.18, '#2b332e'], [.5, '#171c19'], [.82, '#333b36'], [1, '#10140f']]) +
      lin('bezel', 0, 1, [[0, '#2e3631'], [.12, '#151916'], [1, '#0a0d0b']]) +
      lin('aqua', 1, 0, [[0, '#8ff2dd'], [.45, '#38e1c6'], [1, '#12937f']]) +
      lin('coral', 1, 0, [[0, '#ffb5a6'], [.45, '#ff7d68'], [1, '#d1472f']]) +
      lin('gold', 1, 0, [[0, '#ffdd8a'], [.45, '#ffc24b'], [1, '#cf8f18']]) +
      lin('neut', 1, 0, [[0, '#47604f'], [.5, '#2a3d31'], [1, '#18261d']]) +
      lin('backdrop', 0, 1, [[0, '#cfe6da'], [.55, '#6fae9c'], [.78, '#2c6a5c'], [1, '#1b4740']]) +
      lin('backdrop2', 0, 1, [[0, '#f3d9bd'], [.55, '#d29a72'], [.78, '#8a5a3e'], [1, '#5f3c28']]) +
      lin('glass', 1, 0, [[0, '#ffd2c2'], [.22, '#ff9a82'], [.55, '#e2603f'], [.85, '#a83a20'], [1, '#7e2a14']]) +
      lin('sheen', 1, 1, [[0, '#ffffff', .34], [.38, '#ffffff', .07], [.55, '#ffffff', 0], [1, '#ffffff', 0]]) +
      '<radialGradient id="' + P + 'glow" cx=".22" cy=".08" r=".95">' +
        stops([[0, '#9fe8d2', .30], [.45, '#38e1c6', .08], [1, '#38e1c6', 0]]) + '</radialGradient>' +
      '<radialGradient id="' + P + 'vig" cx=".5" cy=".42" r=".78">' +
        stops([[0, '#000000', 0], [.72, '#000000', 0], [1, '#000000', .42]]) + '</radialGradient>' +
      '<radialGradient id="' + P + 'soft" cx=".5" cy=".5" r=".5">' +
        stops([[0, '#ffffff', .85], [.6, '#ffffff', .28], [1, '#ffffff', 0]]) + '</radialGradient>' +
      '</defs>' + rect(0, 0, 460, h, 18, g('bg'));
    var i;
    for (i = 0; i < 8; i++) /* acoustic wall panels, lit edges */
      s += rect(10 + i * 57, 10, 49, h - 58, 5, 'rgba(244,240,228,.028)', 'rgba(0,0,0,.35)', 1) +
        ln(11 + i * 57, 12, 11 + i * 57, h - 50, 'rgba(244,240,228,.07)', 1.4);
    s += rect(0, h - 40, 460, 40, 0, g('floor')) + ln(0, h - 40, 460, h - 40, 'rgba(159,232,210,.20)', 1.4);
    for (i = -3; i <= 3; i++) s += ln(230 + i * 62, h - 40, 230 + i * 92, h, 'rgba(0,0,0,.30)', 1.2);
    return s + rect(0, 0, 460, h, 18, g('glow'));
  }
  function close(h) { return rect(0, 0, 460, h, 18, g('vig'), 'rgba(159,232,210,.16)', 1.2) + '</svg>'; }

  /* A raised dashboard card: drop shadow, gradient face, lit top edge. */
  function card(x, y, w, h, r, fill) {
    r = r == null ? 10 : r;
    return rect(x + 1.5, y + 4, w, h, r, 'rgba(0,0,0,.38)') +
      rect(x, y, w, h, r, fill || g('card'), 'rgba(185,198,184,.20)', 1) +
      ln(x + r, y + 1, x + w - r, y + 1, 'rgba(255,255,255,.20)', 1.4);
  }
  /* Gradient chart bar with a lit left face and a bright cap. */
  function bar(x, y, w, h, grad) {
    return rect(x + 2, y + 3, w, h, 3, 'rgba(0,0,0,.35)') + rect(x, y, w, h, 3, grad) +
      rect(x, y, w * .34, h, 3, 'rgba(255,255,255,.22)') +
      ln(x + 2, y + 1.2, x + w - 2, y + 1.2, 'rgba(255,255,255,.65)', 1.6);
  }
  function grid(x, y, w, h, rows) {
    var s = '', i;
    for (i = 0; i <= rows; i++) s += ln(x, y + h * i / rows, x + w, y + h * i / rows, 'rgba(185,198,184,.13)', 1);
    return s + ln(x, y + h, x + w, y + h, 'rgba(185,198,184,.45)', 1.4) +
      ln(x, y, x, y + h, 'rgba(185,198,184,.28)', 1.2);
  }
  /* Studio product photograph: seamless backdrop, softbox glow, a glass
     bottle with cap, neck, label, specular stripe and floor reflection.
     The same shot everywhere it is used at a given size. */
  function photo(x, y, w, h, warm) {
    var id = uid(), cx = x + w / 2, floorY = y + h * .84, bw = w * .30, bh = Math.min(h * .58, w * .30 * 2.55), by = floorY - bh;
    var s = '<clipPath id="' + id + '">' + rect(x, y, w, h, 4, '#000') + '</clipPath><g clip-path="url(#' + id + ')">' +
      rect(x, y, w, h, 0, g(warm ? 'backdrop2' : 'backdrop')) +
      ell(x + w * .26, y + h * .20, w * .46, h * .34, g('soft'), ' opacity=".8"') +
      rect(x, floorY, w, y + h - floorY, 0, 'rgba(0,0,0,.22)') +
      shadow(cx + bw * .14, floorY + h * .035, bw * .95, h * .045, .5) +
      /* reflection */
      rect(cx - bw / 2, floorY + 2, bw, bh * .22, bw * .18, 'rgba(255,150,120,.20)') +
      /* bottle body, shoulders, neck, pump cap */
      path('M' + (cx - bw / 2) + ' ' + floorY + ' L' + (cx - bw / 2) + ' ' + (by + bh * .22) +
        ' C' + (cx - bw / 2) + ' ' + (by + bh * .08) + ' ' + (cx - bw * .20) + ' ' + (by + bh * .05) + ' ' + (cx - bw * .16) + ' ' + by +
        ' L' + (cx + bw * .16) + ' ' + by +
        ' C' + (cx + bw * .20) + ' ' + (by + bh * .05) + ' ' + (cx + bw / 2) + ' ' + (by + bh * .08) + ' ' + (cx + bw / 2) + ' ' + (by + bh * .22) +
        ' L' + (cx + bw / 2) + ' ' + floorY + ' Z', g('glass')) +
      rect(cx - bw * .17, by - bh * .20, bw * .34, bh * .21, 2, g('metal')) +
      rect(cx - bw * .17, by - bh * .20, bw * .34, bh * .045, 2, 'rgba(255,255,255,.5)') +
      /* label and its printed lines (no lettering) */
      rect(cx - bw * .40, by + bh * .34, bw * .80, bh * .44, 2, '#f1e9d8') +
      rect(cx - bw * .40, by + bh * .34, bw * .16, bh * .44, 2, 'rgba(255,255,255,.55)') +
      rect(cx + bw * .22, by + bh * .34, bw * .18, bh * .44, 2, 'rgba(90,50,30,.28)') +
      circ(cx, by + bh * .45, bw * .11, 'none', '#2c6a5c', Math.max(1, bw * .035)) +
      ln(cx - bw * .24, by + bh * .62, cx + bw * .24, by + bh * .62, '#7c7466', Math.max(1, h * .014)) +
      ln(cx - bw * .17, by + bh * .70, cx + bw * .17, by + bh * .70, '#a79c8a', Math.max(1, h * .011)) +
      /* specular stripe and rim light */
      rect(cx - bw * .40, by + bh * .10, bw * .11, bh * .86, bw * .05, 'rgba(255,255,255,.62)') +
      rect(cx + bw * .40, by + bh * .14, bw * .05, bh * .80, bw * .025, 'rgba(160,240,220,.55)') +
      rect(x, y, w, h, 0, g('vig'), 'none', 0, ' opacity=".55"') + '</g>';
    return s;
  }
  /* Profile photograph: backdrop, clothing, neck, shaded face and hair.
     Six sitters, always in the same order, so panels stay comparable. */
  var SITTERS = [
    { skin: '#6f452a', hi: '#96683d', sh: '#4a2c17', hair: '#17110d', style: 'short', top: '#24508c', bg: '#33544a' },
    { skin: '#d2945f', hi: '#eabd90', sh: '#a06a38', hair: '#2e1d12', style: 'long', top: '#8a3b2e', bg: '#4a4234' },
    { skin: '#f0c9a3', hi: '#fbe0c4', sh: '#c99a6e', hair: '#7a3517', style: 'curly', top: '#2c6a5c', bg: '#37475a' },
    { skin: '#8a5830', hi: '#a87a4c', sh: '#5f3a1c', hair: '#1d2c4e', style: 'wrap', top: '#5c4a72', bg: '#2e4a42' },
    { skin: '#54311b', hi: '#75502f', sh: '#331c0d', hair: '#120d09', style: 'braids', top: '#c2a273', bg: '#54402e' },
    { skin: '#b0753f', hi: '#ca9a63', sh: '#7e5025', hair: '#241a12', style: 'beard', top: '#33302b', bg: '#3c4a3a' }
  ];
  function avatar(cx, cy, r, i) {
    var p = SITTERS[i % SITTERS.length], id = uid(), u = r / 20;
    var s = '<clipPath id="' + id + '">' + circ(cx, cy, r, '#000') + '</clipPath><g clip-path="url(#' + id + ')">' +
      rect(cx - r, cy - r, r * 2, r * 2, 0, p.bg) +
      ell(cx - r * .4, cy - r * .55, r * .95, r * .8, g('soft'), ' opacity=".45"');
    if (p.style === 'long' || p.style === 'braids')
      s += path('M' + (cx - 10 * u) + ' ' + (cy + 16 * u) + ' C' + (cx - 12 * u) + ' ' + (cy - 2 * u) + ' ' + (cx - 10 * u) + ' ' + (cy - 14 * u) + ' ' + cx + ' ' + (cy - 15 * u) +
        ' C' + (cx + 10 * u) + ' ' + (cy - 14 * u) + ' ' + (cx + 12 * u) + ' ' + (cy - 2 * u) + ' ' + (cx + 10 * u) + ' ' + (cy + 16 * u) + ' Z', p.hair);
    s += /* shoulders and collar */
      path('M' + (cx - 17 * u) + ' ' + (cy + 21 * u) + ' C' + (cx - 16 * u) + ' ' + (cy + 10 * u) + ' ' + (cx - 8 * u) + ' ' + (cy + 7 * u) + ' ' + cx + ' ' + (cy + 7 * u) +
        ' C' + (cx + 8 * u) + ' ' + (cy + 7 * u) + ' ' + (cx + 16 * u) + ' ' + (cy + 10 * u) + ' ' + (cx + 17 * u) + ' ' + (cy + 21 * u) + ' Z', p.top) +
      path('M' + (cx + 4 * u) + ' ' + (cy + 7.5 * u) + ' C' + (cx + 12 * u) + ' ' + (cy + 8 * u) + ' ' + (cx + 16 * u) + ' ' + (cy + 12 * u) + ' ' + (cx + 17 * u) + ' ' + (cy + 21 * u) +
        ' L' + (cx + 6 * u) + ' ' + (cy + 21 * u) + ' Z', 'rgba(0,0,0,.28)') +
      path('M' + (cx - 5 * u) + ' ' + (cy + 7 * u) + ' C' + (cx - 2 * u) + ' ' + (cy + 10 * u) + ' ' + (cx + 2 * u) + ' ' + (cy + 10 * u) + ' ' + (cx + 5 * u) + ' ' + (cy + 7 * u) +
        ' L' + (cx + 3.4 * u) + ' ' + (cy + 6 * u) + ' C' + (cx + 1.5 * u) + ' ' + (cy + 8.4 * u) + ' ' + (cx - 1.5 * u) + ' ' + (cy + 8.4 * u) + ' ' + (cx - 3.4 * u) + ' ' + (cy + 6 * u) + ' Z', 'rgba(0,0,0,.35)') +
      /* neck, in shadow under the jaw */
      rect(cx - 3.4 * u, cy + 1 * u, 6.8 * u, 7 * u, 2 * u, p.sh) +
      /* head: cranium, jaw, lit and shaded sides */
      path('M' + cx + ' ' + (cy - 14 * u) + ' C' + (cx + 7.5 * u) + ' ' + (cy - 14 * u) + ' ' + (cx + 8.6 * u) + ' ' + (cy - 8 * u) + ' ' + (cx + 8 * u) + ' ' + (cy - 1 * u) +
        ' C' + (cx + 7.4 * u) + ' ' + (cy + 4 * u) + ' ' + (cx + 4 * u) + ' ' + (cy + 6.4 * u) + ' ' + cx + ' ' + (cy + 6.4 * u) +
        ' C' + (cx - 4 * u) + ' ' + (cy + 6.4 * u) + ' ' + (cx - 7.4 * u) + ' ' + (cy + 4 * u) + ' ' + (cx - 8 * u) + ' ' + (cy - 1 * u) +
        ' C' + (cx - 8.6 * u) + ' ' + (cy - 8 * u) + ' ' + (cx - 7.5 * u) + ' ' + (cy - 14 * u) + ' ' + cx + ' ' + (cy - 14 * u) + ' Z', p.skin) +
      path('M' + (cx + 2 * u) + ' ' + (cy - 13.6 * u) + ' C' + (cx + 7.6 * u) + ' ' + (cy - 13 * u) + ' ' + (cx + 8.6 * u) + ' ' + (cy - 8 * u) + ' ' + (cx + 8 * u) + ' ' + (cy - 1 * u) +
        ' C' + (cx + 7.4 * u) + ' ' + (cy + 4 * u) + ' ' + (cx + 4 * u) + ' ' + (cy + 6.4 * u) + ' ' + (cx + 1 * u) + ' ' + (cy + 6.4 * u) +
        ' C' + (cx + 4.6 * u) + ' ' + (cy + 1 * u) + ' ' + (cx + 4.6 * u) + ' ' + (cy - 8 * u) + ' ' + (cx + 2 * u) + ' ' + (cy - 13.6 * u) + ' Z', p.sh, ' opacity=".55"') +
      ell(cx - 3.6 * u, cy - 1 * u, 3 * u, 4.4 * u, p.hi, ' opacity=".5"') +
      /* brows, eyes, nose, mouth: small and quiet, as in a photo */
      '<g stroke="rgba(20,12,6,.85)" stroke-linecap="round">' +
      '<path d="M' + (cx - 6 * u) + ' ' + (cy - 4.6 * u) + ' C' + (cx - 4.4 * u) + ' ' + (cy - 5.6 * u) + ' ' + (cx - 2.4 * u) + ' ' + (cy - 5.6 * u) + ' ' + (cx - 1.2 * u) + ' ' + (cy - 5 * u) + '" stroke-width="' + 1.3 * u + '"/>' +
      '<path d="M' + (cx + 1.2 * u) + ' ' + (cy - 5 * u) + ' C' + (cx + 2.4 * u) + ' ' + (cy - 5.6 * u) + ' ' + (cx + 4.4 * u) + ' ' + (cy - 5.6 * u) + ' ' + (cx + 6 * u) + ' ' + (cy - 4.6 * u) + '" stroke-width="' + 1.3 * u + '"/>' +
      '<path d="M' + cx + ' ' + (cy - 3 * u) + ' L' + (cx - 1 * u) + ' ' + (cy + 1.2 * u) + ' C' + (cx - .2 * u) + ' ' + (cy + 2 * u) + ' ' + (cx + 1.2 * u) + ' ' + (cy + 2 * u) + ' ' + (cx + 1.6 * u) + ' ' + (cy + 1.2 * u) + '" stroke-width="' + .9 * u + '" opacity=".55"/></g>' +
      ell(cx - 3.6 * u, cy - 2.6 * u, 1.5 * u, .95 * u, '#1c1108') +
      ell(cx + 3.6 * u, cy - 2.6 * u, 1.5 * u, .95 * u, '#1c1108') +
      circ(cx - 3.1 * u, cy - 3 * u, .45 * u, 'rgba(255,255,255,.9)') +
      circ(cx + 4.1 * u, cy - 3 * u, .45 * u, 'rgba(255,255,255,.9)') +
      path('M' + (cx - 2.8 * u) + ' ' + (cy + 3.4 * u) + ' C' + (cx - 1 * u) + ' ' + (cy + 4.6 * u) + ' ' + (cx + 1 * u) + ' ' + (cy + 4.6 * u) + ' ' + (cx + 2.8 * u) + ' ' + (cy + 3.4 * u) +
        ' C' + (cx + 1 * u) + ' ' + (cy + 3 * u) + ' ' + (cx - 1 * u) + ' ' + (cy + 3 * u) + ' ' + (cx - 2.8 * u) + ' ' + (cy + 3.4 * u) + ' Z', 'rgba(90,40,32,.85)');
    if (p.style === 'short' || p.style === 'beard')
      s += path('M' + (cx - 8.6 * u) + ' ' + (cy - 3 * u) + ' C' + (cx - 9.4 * u) + ' ' + (cy - 12 * u) + ' ' + (cx - 6 * u) + ' ' + (cy - 15.6 * u) + ' ' + cx + ' ' + (cy - 15.6 * u) +
        ' C' + (cx + 6 * u) + ' ' + (cy - 15.6 * u) + ' ' + (cx + 9.4 * u) + ' ' + (cy - 12 * u) + ' ' + (cx + 8.6 * u) + ' ' + (cy - 3 * u) +
        ' C' + (cx + 7.6 * u) + ' ' + (cy - 8 * u) + ' ' + (cx + 5 * u) + ' ' + (cy - 9.6 * u) + ' ' + cx + ' ' + (cy - 9.6 * u) +
        ' C' + (cx - 5 * u) + ' ' + (cy - 9.6 * u) + ' ' + (cx - 7.6 * u) + ' ' + (cy - 8 * u) + ' ' + (cx - 8.6 * u) + ' ' + (cy - 3 * u) + ' Z', p.hair) +
        path('M' + (cx - 7 * u) + ' ' + (cy - 11 * u) + ' C' + (cx - 4 * u) + ' ' + (cy - 14.4 * u) + ' ' + (cx + 1 * u) + ' ' + (cy - 15 * u) + ' ' + (cx + 4 * u) + ' ' + (cy - 14.6 * u) +
          ' C' + (cx - 1 * u) + ' ' + (cy - 13.6 * u) + ' ' + (cx - 4.4 * u) + ' ' + (cy - 12.4 * u) + ' ' + (cx - 7 * u) + ' ' + (cy - 11 * u) + ' Z', 'rgba(255,235,210,.20)');
    if (p.style === 'beard')
      s += path('M' + (cx - 8 * u) + ' ' + (cy - 2 * u) + ' C' + (cx - 7.6 * u) + ' ' + (cy + 5 * u) + ' ' + (cx - 4 * u) + ' ' + (cy + 8.4 * u) + ' ' + cx + ' ' + (cy + 8.4 * u) +
        ' C' + (cx + 4 * u) + ' ' + (cy + 8.4 * u) + ' ' + (cx + 7.6 * u) + ' ' + (cy + 5 * u) + ' ' + (cx + 8 * u) + ' ' + (cy - 2 * u) +
        ' C' + (cx + 6 * u) + ' ' + (cy + 1.6 * u) + ' ' + (cx + 4.4 * u) + ' ' + (cy + 2.4 * u) + ' ' + (cx + 3.4 * u) + ' ' + (cy + 2.2 * u) +
        ' C' + (cx + 2 * u) + ' ' + (cy + 5.4 * u) + ' ' + (cx - 2 * u) + ' ' + (cy + 5.4 * u) + ' ' + (cx - 3.4 * u) + ' ' + (cy + 2.2 * u) +
        ' C' + (cx - 4.4 * u) + ' ' + (cy + 2.4 * u) + ' ' + (cx - 6 * u) + ' ' + (cy + 1.6 * u) + ' ' + (cx - 8 * u) + ' ' + (cy - 2 * u) + ' Z', p.hair);
    if (p.style === 'curly') {
      var k;
      for (k = 0; k < 11; k++) {
        var a = Math.PI * (0.02 + k * .096);
        s += circ(cx - Math.cos(a) * 8.4 * u, cy - 6 * u - Math.sin(a) * 8.6 * u, 3.6 * u, p.hair);
      }
      s += ell(cx - 3 * u, cy - 13 * u, 5 * u, 2.4 * u, 'rgba(255,210,170,.28)');
    }
    if (p.style === 'long' || p.style === 'braids')
      s += path('M' + (cx - 9.6 * u) + ' ' + (cy + 8 * u) + ' C' + (cx - 10.6 * u) + ' ' + (cy - 6 * u) + ' ' + (cx - 7 * u) + ' ' + (cy - 15.4 * u) + ' ' + cx + ' ' + (cy - 15.4 * u) +
        ' C' + (cx + 7 * u) + ' ' + (cy - 15.4 * u) + ' ' + (cx + 10.6 * u) + ' ' + (cy - 6 * u) + ' ' + (cx + 9.6 * u) + ' ' + (cy + 8 * u) +
        ' L' + (cx + 7.4 * u) + ' ' + (cy + 8 * u) + ' C' + (cx + 8.4 * u) + ' ' + (cy - 4 * u) + ' ' + (cx + 6 * u) + ' ' + (cy - 9.4 * u) + ' ' + cx + ' ' + (cy - 10.4 * u) +
        ' C' + (cx - 6 * u) + ' ' + (cy - 9.4 * u) + ' ' + (cx - 8.4 * u) + ' ' + (cy - 4 * u) + ' ' + (cx - 7.4 * u) + ' ' + (cy + 8 * u) + ' Z', p.hair) +
        path('M' + (cx - 8.6 * u) + ' ' + (cy + 6 * u) + ' C' + (cx - 9.2 * u) + ' ' + (cy - 4 * u) + ' ' + (cx - 6.4 * u) + ' ' + (cy - 11 * u) + ' ' + (cx - 2 * u) + ' ' + (cy - 13.4 * u),
          'none', ' stroke="rgba(255,230,200,.30)" stroke-width="' + 1.5 * u + '"');
    if (p.style === 'wrap')
      s += path('M' + (cx - 11 * u) + ' ' + (cy + 14 * u) + ' C' + (cx - 12 * u) + ' ' + (cy + 2 * u) + ' ' + (cx - 10.6 * u) + ' ' + (cy - 4 * u) + ' ' + (cx - 10 * u) + ' ' + (cy - 8 * u) +
        ' C' + (cx - 8 * u) + ' ' + (cy - 15 * u) + ' ' + (cx - 4 * u) + ' ' + (cy - 16.6 * u) + ' ' + cx + ' ' + (cy - 16.6 * u) +
        ' C' + (cx + 4 * u) + ' ' + (cy - 16.6 * u) + ' ' + (cx + 8 * u) + ' ' + (cy - 15 * u) + ' ' + (cx + 10 * u) + ' ' + (cy - 8 * u) +
        ' C' + (cx + 10.6 * u) + ' ' + (cy - 4 * u) + ' ' + (cx + 12 * u) + ' ' + (cy + 2 * u) + ' ' + (cx + 11 * u) + ' ' + (cy + 14 * u) +
        ' C' + (cx + 6 * u) + ' ' + (cy + 10 * u) + ' ' + (cx - 6 * u) + ' ' + (cy + 10 * u) + ' ' + (cx - 11 * u) + ' ' + (cy + 14 * u) + ' Z' +
        ' M' + cx + ' ' + (cy - 12.4 * u) + ' C' + (cx + 6.4 * u) + ' ' + (cy - 12.4 * u) + ' ' + (cx + 8.2 * u) + ' ' + (cy - 8 * u) + ' ' + (cx + 8 * u) + ' ' + (cy - 1 * u) +
        ' C' + (cx + 7.6 * u) + ' ' + (cy + 5 * u) + ' ' + (cx + 4 * u) + ' ' + (cy + 7.6 * u) + ' ' + cx + ' ' + (cy + 7.6 * u) +
        ' C' + (cx - 4 * u) + ' ' + (cy + 7.6 * u) + ' ' + (cx - 7.6 * u) + ' ' + (cy + 5 * u) + ' ' + (cx - 8 * u) + ' ' + (cy - 1 * u) +
        ' C' + (cx - 8.2 * u) + ' ' + (cy - 8 * u) + ' ' + (cx - 6.4 * u) + ' ' + (cy - 12.4 * u) + ' ' + cx + ' ' + (cy - 12.4 * u) + ' Z',
        p.hair, ' fill-rule="evenodd"') +
        path('M' + (cx - 9.6 * u) + ' ' + (cy + 10 * u) + ' C' + (cx - 10.4 * u) + ' ' + (cy - 2 * u) + ' ' + (cx - 8 * u) + ' ' + (cy - 11 * u) + ' ' + (cx - 3 * u) + ' ' + (cy - 14.6 * u),
          'none', ' stroke="rgba(190,215,255,.45)" stroke-width="' + 1.8 * u + '"') +
        path('M' + (cx + 6 * u) + ' ' + (cy + 8 * u) + ' C' + (cx + 8 * u) + ' ' + (cy + 2 * u) + ' ' + (cx + 8.6 * u) + ' ' + (cy - 4 * u) + ' ' + (cx + 8 * u) + ' ' + (cy - 9 * u),
          'none', ' stroke="rgba(0,0,0,.4)" stroke-width="' + 1.6 * u + '"');
    return s + '</g>' + circ(cx, cy, r, 'none', 'rgba(244,240,228,.35)', 1.2) +
      path('M' + (cx - r * .72) + ' ' + (cy - r * .68) + ' A' + r + ' ' + r + ' 0 0 1 ' + (cx + r * .3) + ' ' + (cy - r * .95),
        'none', ' stroke="rgba(255,255,255,.5)" stroke-width="1.4" stroke-linecap="round"');
  }
  function people(cx, cy, rings, ringColor) {
    var pts = [[-40, -26], [0, -32], [40, -26], [-40, 26], [0, 20], [40, 26]], s = '';
    pts.forEach(function (p, i) {
      s += shadow(cx + p[0] + 2, cy + p[1] + 21, 17, 3.4, .4);
      if (rings) s += circ(cx + p[0], cy + p[1], 24.5, 'none', 'rgba(255,194,75,.30)', 4) +
        circ(cx + p[0], cy + p[1], 22.5, 'none', ringColor || C.marigold, 2);
      s += avatar(cx + p[0], cy + p[1], 20, i);
      if (rings) /* a repeat-view eye badge, bottom right of the photo */
        s += circ(cx + p[0] + 15, cy + p[1] + 15, 8, '#101d16', ringColor || C.marigold, 1.4) +
          path('M' + (cx + p[0] + 9.5) + ' ' + (cy + p[1] + 15) + ' C' + (cx + p[0] + 12) + ' ' + (cy + p[1] + 11.6) + ' ' + (cx + p[0] + 18) + ' ' + (cy + p[1] + 11.6) + ' ' + (cx + p[0] + 20.5) + ' ' + (cy + p[1] + 15) +
            ' C' + (cx + p[0] + 18) + ' ' + (cy + p[1] + 18.4) + ' ' + (cx + p[0] + 12) + ' ' + (cy + p[1] + 18.4) + ' ' + (cx + p[0] + 9.5) + ' ' + (cy + p[1] + 15) + ' Z',
            'none', ' stroke="' + C.ink + '" stroke-width="1.3"') +
          circ(cx + p[0] + 15, cy + p[1] + 15, 2.2, C.ink);
    });
    return s;
  }
  /* A real phone: titanium rail, side keys, black bezel, camera island,
     status glyphs, home indicator and a diagonal glass reflection.
     content(sx, sy, sw, sh) draws the screen. */
  function phone(x, y, w, h, content) {
    var id = uid(), sx = x + 4.5, sy = y + 4.5, sw = w - 9, sh = h - 9, s = shadow(x + w / 2 + 4, y + h + 5, w * .56, 6, .55);
    s += rect(x - 1.6, y + h * .20, 2.4, h * .07, 1.2, '#454f48') + rect(x - 1.6, y + h * .30, 2.4, h * .11, 1.2, '#454f48') +
      rect(x + w - .8, y + h * .24, 2.4, h * .13, 1.2, '#39423c') +
      rect(x, y, w, h, w * .16, g('metal')) +
      rect(x + 1.6, y + 1.6, w - 3.2, h - 3.2, w * .145, '#050707') +
      '<clipPath id="' + id + '">' + rect(sx, sy, sw, sh, w * .125, '#000') + '</clipPath>' +
      '<g clip-path="url(#' + id + ')">' + rect(sx, sy, sw, sh, 0, g('screen')) + content(sx, sy, sw, sh) +
      path('M' + sx + ' ' + (sy + sh * .52) + ' L' + (sx + sw * .72) + ' ' + sy + ' L' + (sx + sw) + ' ' + sy +
        ' L' + (sx + sw * .30) + ' ' + (sy + sh * .52) + ' Z', g('sheen')) + '</g>' +
      /* camera island and lens */
      rect(x + w / 2 - w * .17, y + 9, w * .34, 10, 5, '#050707') +
      circ(x + w / 2 + w * .09, y + 14, 3, '#101a24') + circ(x + w / 2 + w * .09, y + 14, 1.4, '#2c4a6e') +
      circ(x + w / 2 + w * .09 - 1, y + 13, .7, 'rgba(190,225,255,.9)');
    var i;
    for (i = 0; i < 4; i++) s += rect(sx + 7 + i * 3.4, sy + 11 - i * 1.8, 2.2, 3 + i * 1.8, .7, 'rgba(244,240,228,.92)');
    s += rect(sx + sw - 20, sy + 6.5, 13, 7, 2.4, 'none', 'rgba(244,240,228,.75)', 1) +
      rect(sx + sw - 18.6, sy + 7.9, 8.5, 4.2, 1.4, 'rgba(244,240,228,.92)') +
      rect(x + w / 2 - w * .16, y + h - 10, w * .32, 3.4, 1.7, 'rgba(244,240,228,.85)');
    return s;
  }
  /* A monitor on its stand, showing a browser window. content gets the
     page area under the chrome bar. */
  function monitor(x, y, w, h, content) {
    var id = uid(), sx = x + 7, sy = y + 7, sw = w - 14, sh = h - 16;
    var s = shadow(x + w / 2, y + h + 34, w * .30, 6, .6) +
      path('M' + (x + w / 2 - 13) + ' ' + (y + h) + ' L' + (x + w / 2 - 9) + ' ' + (y + h + 26) +
        ' L' + (x + w / 2 + 9) + ' ' + (y + h + 26) + ' L' + (x + w / 2 + 13) + ' ' + (y + h) + ' Z', g('metal')) +
      ell(x + w / 2, y + h + 29, w * .17, 6.5, '#232a26') + ell(x + w / 2, y + h + 27, w * .17, 6, g('metal')) +
      rect(x, y, w, h, 12, g('bezel'), 'rgba(200,215,200,.22)', 1) +
      '<clipPath id="' + id + '">' + rect(sx, sy, sw, sh, 6, '#000') + '</clipPath>' +
      '<g clip-path="url(#' + id + ')">' + rect(sx, sy, sw, sh, 0, g('screen')) +
      rect(sx, sy, sw, 24, 0, '#1c2b22') + ln(sx, sy + 24, sx + sw, sy + 24, 'rgba(0,0,0,.5)', 1.2) +
      circ(sx + 15, sy + 12, 4.4, '#c2543f') + circ(sx + 29, sy + 12, 4.4, '#c79a35') + circ(sx + 43, sy + 12, 4.4, '#3d8a63') +
      circ(sx + 13.6, sy + 10.6, 1.4, 'rgba(255,255,255,.65)') + circ(sx + 27.6, sy + 10.6, 1.4, 'rgba(255,255,255,.65)') +
      circ(sx + 41.6, sy + 10.6, 1.4, 'rgba(255,255,255,.65)') +
      rect(sx + 58, sy + 5, sw * .46, 14, 7, '#0e1913', 'rgba(185,198,184,.18)', 1) +
      circ(sx + 68, sy + 12, 3.4, 'none', 'rgba(185,198,184,.8)', 1.3) +
      ln(sx + 78, sy + 12, sx + 58 + sw * .34, sy + 12, 'rgba(185,198,184,.38)', 3.4) +
      avatar(sx + sw - 17, sy + 12, 8, 0) +
      content(sx, sy + 24, sw, sh - 24) +
      path('M' + sx + ' ' + (sy + sh * .46) + ' L' + (sx + sw * .40) + ' ' + sy + ' L' + (sx + sw * .58) + ' ' + sy +
        ' L' + (sx + sw * .16) + ' ' + (sy + sh * .46) + ' Z', g('sheen'), ' opacity=".5"') + '</g>' +
      circ(x + w / 2, y + 3.6, 1.8, '#16222e') +
      circ(x + w - 16, y + h - 4.5, 1.7, C.aqua);
    return s;
  }
  /* Grey UI text lines, the way a screenshot reads at this size. */
  function lines(x, y, widths, gap, color, wgt) {
    return widths.map(function (w, i) {
      return ln(x, y + i * (gap || 9), x + w, y + i * (gap || 9), color || 'rgba(185,198,184,.42)', wgt || 3.6);
    }).join('');
  }
  function heart(cx, cy, s, fill) {
    return path('M' + cx + ' ' + (cy + 5 * s) + ' C' + (cx - 8 * s) + ' ' + (cy - 1 * s) + ' ' + (cx - 6.4 * s) + ' ' + (cy - 7 * s) + ' ' + (cx - 3 * s) + ' ' + (cy - 7 * s) +
      ' C' + (cx - 1 * s) + ' ' + (cy - 7 * s) + ' ' + cx + ' ' + (cy - 5.4 * s) + ' ' + cx + ' ' + (cy - 4.6 * s) +
      ' C' + cx + ' ' + (cy - 5.4 * s) + ' ' + (cx + 1 * s) + ' ' + (cy - 7 * s) + ' ' + (cx + 3 * s) + ' ' + (cy - 7 * s) +
      ' C' + (cx + 6.4 * s) + ' ' + (cy - 7 * s) + ' ' + (cx + 8 * s) + ' ' + (cy - 1 * s) + ' ' + cx + ' ' + (cy + 5 * s) + ' Z', fill || 'rgba(244,240,228,.92)');
  }

  var diagrams = {

    funnel: {
      title: 'The marketing funnel',
      alt: 'Funnel diagram: awareness at the wide top, consideration in the middle, leads and sales at the narrow bottom.',
      caption: 'The funnel: awareness reaches new people, consideration covers traffic and engagement, and leads or sales need a tracked action. Pick the objective that matches the goal.',
      svg: function (labeled) {
        var s = open(282), cx = 196;
        var rows = [
          { y: 48, h: 62, w1: 292, w2: 216, grad: 'aqua', c: C.aqua, t: 'Awareness' },
          { y: 118, h: 58, w1: 210, w2: 152, grad: 'gold', c: C.marigold, t: 'Consideration' },
          { y: 182, h: 54, w1: 146, w2: 102, grad: 'coral', c: C.coral, t: 'Leads / Sales' }
        ];
        s += shadow(cx + 8, 262, 120, 8, .55);
        rows.forEach(function (r, i) {
          var grad = labeled ? g(r.grad) : g('neut');
          /* glass body, then the elliptical mouth with its inner shadow */
          s += path('M' + (cx - r.w1 / 2) + ' ' + r.y + ' L' + (cx + r.w1 / 2) + ' ' + r.y +
              ' L' + (cx + r.w2 / 2) + ' ' + (r.y + r.h) + ' C' + (cx + r.w2 * .28) + ' ' + (r.y + r.h + 7) + ' ' +
              (cx - r.w2 * .28) + ' ' + (r.y + r.h + 7) + ' ' + (cx - r.w2 / 2) + ' ' + (r.y + r.h) + ' Z', grad) +
            path('M' + (cx - r.w1 / 2) + ' ' + r.y + ' L' + (cx - r.w1 * .18) + ' ' + r.y +
              ' L' + (cx - r.w2 * .16) + ' ' + (r.y + r.h + 4) + ' L' + (cx - r.w2 / 2) + ' ' + (r.y + r.h) + ' Z', 'rgba(255,255,255,.26)') +
            path('M' + (cx + r.w1 * .30) + ' ' + r.y + ' L' + (cx + r.w1 / 2) + ' ' + r.y +
              ' L' + (cx + r.w2 / 2) + ' ' + (r.y + r.h) + ' L' + (cx + r.w2 * .26) + ' ' + (r.y + r.h + 5) + ' Z', 'rgba(0,0,0,.20)') +
            ell(cx, r.y, r.w1 / 2, 10 - i * 1.6, labeled ? r.c : '#31463a') +
            ell(cx, r.y, r.w1 / 2 - 7, 7.4 - i * 1.2, 'rgba(4,10,7,.72)') +
            ell(cx - r.w1 * .16, r.y - 1, r.w1 * .26, 3.4, 'rgba(255,255,255,.16)') +
            path('M' + (cx - r.w1 / 2) + ' ' + r.y + ' A' + (r.w1 / 2) + ' ' + (10 - i * 1.6) + ' 0 0 1 ' + (cx + r.w1 * .18) + ' ' + (r.y - 9 + i * 1.4),
              'none', ' stroke="rgba(255,255,255,.65)" stroke-width="1.8" stroke-linecap="round"') +
            ln(cx - r.w1 * .40, r.y + 9, cx - r.w2 * .38, r.y + r.h - 6, 'rgba(255,255,255,.55)', 3);
          if (labeled) {
            s += ln(cx + r.w2 / 2 + 14, r.y + r.h / 2, 330, r.y + r.h / 2, 'rgba(185,198,184,.45)', 1.2, '3 4') +
              circ(cx + r.w2 / 2 + 14, r.y + r.h / 2, 3, r.c) +
              txt(336, r.y + r.h / 2 + 5, r.t, r.t.length > 12 ? 13.5 : 15, C.ink, 800, 'start');
          }
        });
        /* stem and the drop that comes out of it */
        s += rect(cx - 13, 236, 26, 14, 3, g('metal')) +
          (labeled ? path('M' + cx + ' 252 C' + (cx + 6) + ' 260 ' + (cx + 5) + ' 266 ' + cx + ' 266 C' + (cx - 5) + ' 266 ' + (cx - 6) + ' 260 ' + cx + ' 252 Z', g('coral')) : '');
        return s + close(282);
      }
    },

    structure: {
      title: 'Campaign, ad sets, ads',
      alt: 'Ads Manager structure: one campaign on top, ad sets under it, and individual ads at the bottom.',
      caption: 'The campaign holds the objective. Each ad set holds the audience, placements, budget and schedule. The ads hold the creative people see.',
      svg: function (labeled) {
        var s = open(282);
        s += monitor(46, 14, 368, 222, function (sx, sy, sw, sh) {
          var q = rect(sx, sy, 44, sh, 0, '#101c15') + ln(sx + 44, sy, sx + 44, sy + sh, 'rgba(0,0,0,.55)', 1.2), i;
          for (i = 0; i < 5; i++)
            q += rect(sx + 9, sy + 16 + i * 34, 26, 22, 6, i === 1 ? 'rgba(56,225,198,.16)' : 'rgba(185,198,184,.06)') +
              circ(sx + 22, sy + 27 + i * 34, 5.5, 'none', i === 1 ? C.aqua : 'rgba(185,198,184,.55)', 1.6);
          var x = sx + 58, w = sw - 72;
          if (!labeled) { /* three equal rows: no tree, no order given away */
            for (i = 0; i < 3; i++)
              q += card(x + 18, sy + 18 + i * 58, w - 36, 44, 9) +
                rect(x + 32, sy + 30 + i * 58, 20, 20, 6, g('neut')) +
                lines(x + 64, sy + 36 + i * 58, [118, 76], 12) +
                rect(x + w - 62, sy + 32 + i * 58, 30, 16, 8, 'rgba(185,198,184,.14)');
            return q;
          }
          var cx = x + w / 2;
          q += card(cx - 86, sy + 8, 172, 38, 9, g('aqua')) +
            circ(cx - 62, sy + 27, 11, 'rgba(6,20,16,.85)') +
            circ(cx - 62, sy + 27, 6.5, 'none', C.aqua, 2) + circ(cx - 62, sy + 27, 2.2, C.aqua) +
            txt(cx + 12, sy + 33, 'Campaign', 17, C.dark, 850);
          [cx - 92, cx + 92].forEach(function (ax, ai) {
            q += path('M' + cx + ' ' + (sy + 46) + ' V' + (sy + 56) + ' H' + ax + ' V' + (sy + 66),
                'none', ' stroke="rgba(185,198,184,.55)" stroke-width="1.8"') +
              card(ax - 78, sy + 66, 156, 42, 9) +
              rect(ax - 78, sy + 66, 5, 42, 2.5, g('gold')) +
              avatar(ax - 52, sy + 87, 13, ai * 2 + 1) + avatar(ax - 36, sy + 87, 13, ai * 2 + 2) +
              txt(ax + 26, sy + 84, 'Ad set', 16, C.marigold, 850) +
              lines(ax - 2, sy + 99, [56], 9, 'rgba(185,198,184,.35)', 3);
            [-44, 44].forEach(function (dx, di) {
              q += path('M' + ax + ' ' + (sy + 108) + ' V' + (sy + 116) + ' H' + (ax + dx) + ' V' + (sy + 122),
                  'none', ' stroke="rgba(185,198,184,.55)" stroke-width="1.8"') +
                card(ax + dx - 38, sy + 122, 76, 54, 8) +
                photo(ax + dx - 32, sy + 127, 64, 32, (ai + di) % 2) +
                txt(ax + dx, sy + 172, 'Ad', 13.5, C.coral, 850);
            });
          });
          return q;
        });
        return s + close(282);
      }
    },

    audiences: {
      title: 'Core, custom and lookalike audiences',
      alt: 'Three audience types: core, built from traits you pick; custom, people already known; lookalike, similar new people.',
      caption: 'A core audience uses location, age and interests you select. A custom audience is people who already interacted, used for retargeting. A lookalike audience finds similar new people.',
      svg: function (labeled) {
        var cols = [
          { cx: 82, c: C.aqua, grad: 'aqua', t: 'Core', sub: 'traits you pick' },
          { cx: 230, c: C.marigold, grad: 'gold', t: 'Custom', sub: 'already known' },
          { cx: 378, c: C.coral, grad: 'coral', t: 'Lookalike', sub: 'similar, new' }
        ], s = open(282);
        cols.forEach(function (col, ci) {
          s += shadow(col.cx + 4, 252, 68, 7, .5) + card(col.cx - 70, 28, 140, 230, 14, g('panel')) +
            rect(col.cx - 70, 28, 140, 5, 2.5, labeled ? g(col.grad) : g('neut')) +
            people(col.cx, 116, false);
          /* the control under the photos: sliders, a list, a match dial —
             only once labelled; blank cards carry the same grey rows */
          if (!labeled) {
            s += lines(col.cx - 44, 196, [88, 64], 15, 'rgba(185,198,184,.30)', 4.4);
          } else if (ci === 0) {
            [188, 206].forEach(function (y, i) {
              s += ln(col.cx - 46, y, col.cx + 46, y, 'rgba(185,198,184,.28)', 4) +
                ln(col.cx - 46, y, col.cx + (i ? 6 : 26), y, C.aqua, 4) +
                circ(col.cx + (i ? 6 : 26), y, 7, g('metal'), 'rgba(255,255,255,.6)', 1) +
                circ(col.cx + (i ? 6 : 26) - 2, y - 2, 2, 'rgba(255,255,255,.8)');
            });
          } else if (ci === 1) {
            [182, 200].forEach(function (y, i) {
              s += rect(col.cx - 48, y - 7, 96, 15, 7.5, 'rgba(255,194,75,.14)', 'rgba(255,194,75,.35)', 1) +
                circ(col.cx - 38, y, 4.4, C.marigold) + lines(col.cx - 28, y, [i ? 44 : 60], 9, 'rgba(244,240,228,.55)', 3.6);
            });
          } else {
            s += path('M' + (col.cx - 34) + ' 208 A36 36 0 0 1 ' + (col.cx + 34) + ' 208',
                'none', ' stroke="rgba(185,198,184,.25)" stroke-width="6" stroke-linecap="round"') +
              path('M' + (col.cx - 34) + ' 208 A36 36 0 0 1 ' + (col.cx + 20) + ' 180',
                'none', ' stroke="' + C.coral + '" stroke-width="6" stroke-linecap="round"') +
              ln(col.cx, 208, col.cx + 17, 188, C.ink, 2.6) + circ(col.cx, 208, 5, g('metal'));
          }
          if (labeled) s += txt(col.cx, 234, col.t, 17, C.ink, 850) +
            txt(col.cx, 252, col.sub, 12.5, C.muted, 650);
        });
        return s + close(282);
      }
    },

    placements: {
      title: 'Ad placements',
      alt: 'Four phone screens showing placements: Feed, Stories, Reels and Search.',
      caption: 'Placements are where an ad can appear: Feed, Stories, Reels or Search. Advantage+ placements let Meta shift delivery toward the surfaces likely to get results.',
      svg: function (labeled) {
        var names = ['Feed', 'Stories', 'Reels', 'Search'], s = open(282);
        names.forEach(function (name, i) {
          var x = 22 + i * 110, cx = x + 48;
          s += phone(x, 26, 96, 206, function (sx, sy, sw, sh) {
            var q = '';
            if (!labeled || i === 0) {
              /* a feed post: author row, the product shot, actions, caption */
              q += avatar(sx + 15, sy + 32, 9, 0) + lines(sx + 29, sy + 29, [34, 22], 8, 'rgba(244,240,228,.6)', 3.4) +
                circ(sx + sw - 10, sy + 32, 1.6, C.muted) + circ(sx + sw - 10, sy + 38, 1.6, C.muted) +
                photo(sx, sy + 48, sw, 88, false) +
                heart(sx + 13, sy + 150, .95, labeled ? '#ff6a59' : 'rgba(244,240,228,.92)') +
                circ(sx + 32, sy + 149, 6.4, 'none', 'rgba(244,240,228,.9)', 1.8) +
                path('M' + (sx + 47) + ' ' + (sy + 143) + ' L' + (sx + 60) + ' ' + (sy + 149) + ' L' + (sx + 47) + ' ' + (sy + 155) + ' L' + (sx + 50) + ' ' + (sy + 149) + ' Z',
                  'none', ' stroke="rgba(244,240,228,.9)" stroke-width="1.7" stroke-linejoin="round"') +
                lines(sx + 7, sy + 168, [sw - 22, sw - 40], 9, 'rgba(185,198,184,.5)', 3.4) +
                rect(sx + 7, sy + 184, sw - 14, 13, 6.5, labeled ? g('aqua') : g('neut'));
            } else if (i === 1) {
              q += photo(sx, sy, sw, sh, true) +
                rect(sx + 6, sy + 22, sw * .56, 3.4, 1.7, 'rgba(255,255,255,.95)') +
                rect(sx + 8 + sw * .56, sy + 22, sw * .30, 3.4, 1.7, 'rgba(255,255,255,.38)') +
                avatar(sx + 15, sy + 40, 9, 1) + lines(sx + 29, sy + 40, [32], 8, 'rgba(255,255,255,.85)', 3.6) +
                rect(sx + 7, sy + sh - 34, sw - 34, 17, 8.5, 'rgba(8,14,11,.42)', 'rgba(255,255,255,.75)', 1.2) +
                heart(sx + sw - 13, sy + sh - 25, 1.05);
            } else if (i === 2) {
              q += photo(sx, sy, sw, sh, false) +
                rect(sx, sy + sh - 74, sw, 74, 0, 'rgba(4,10,7,.38)') +
                circ(sx + sw / 2, sy + sh * .44, 17, 'rgba(6,12,9,.42)', 'rgba(255,255,255,.55)', 1.2) +
                path('M' + (sx + sw / 2 - 5) + ' ' + (sy + sh * .44 - 8) + ' L' + (sx + sw / 2 + 9) + ' ' + (sy + sh * .44) +
                  ' L' + (sx + sw / 2 - 5) + ' ' + (sy + sh * .44 + 8) + ' Z', 'rgba(255,255,255,.95)') +
                avatar(sx + 14, sy + sh - 58, 8.5, 4) + lines(sx + 27, sy + sh - 58, [30], 8, 'rgba(255,255,255,.9)', 3.6) +
                lines(sx + 7, sy + sh - 40, [sw - 34, sw - 48], 9, 'rgba(255,255,255,.72)', 3.4) +
                heart(sx + sw - 13, sy + sh - 86, 1.05) +
                circ(sx + sw - 13, sy + sh - 62, 6.6, 'none', 'rgba(255,255,255,.92)', 1.9) +
                rect(sx, sy + sh - 14, sw * .62, 3, 1.5, '#ff6a59') +
                rect(sx + sw * .62, sy + sh - 14, sw * .38, 3, 1.5, 'rgba(255,255,255,.35)');
            } else {
              q += rect(sx + 7, sy + 24, sw - 14, 20, 10, '#22352a', 'rgba(185,198,184,.25)', 1) +
                circ(sx + 19, sy + 34, 5.4, 'none', C.aqua, 1.9) + ln(sx + 23, sy + 38, sx + 27.5, sy + 42.5, C.aqua, 2) +
                lines(sx + 34, sy + 34, [34], 8, 'rgba(244,240,228,.55)', 3.6);
              var r, c;
              for (r = 0; r < 3; r++) for (c = 0; c < 2; c++)
                q += photo(sx + 6 + c * (sw / 2 - 2), sy + 52 + r * 48, sw / 2 - 9, 44, (r + c) % 2);
            }
            return q;
          });
          if (labeled) s += txt(cx, 262, name, 16, C.ink, 850);
        });
        return s + close(282);
      }
    },

    budget: {
      title: 'Daily and lifetime budgets',
      alt: 'Two budget panels: daily, an average amount each day; lifetime, one total spread unevenly across the schedule.',
      caption: 'A daily budget aims at an average amount per day. A lifetime budget caps the total over the full schedule, so Meta can spend more on stronger days.',
      svg: function (labeled) {
        var s = open(282);
        [{ x: 24, t: 'Daily', sub: 'average a day', c: C.aqua, grad: 'aqua', bars: [86, 86, 86, 86, 86, 86, 86] },
         { x: 238, t: 'Lifetime', sub: 'total for the schedule', c: C.marigold, grad: 'gold', bars: [42, 66, 112, 74, 94, 122, 56] }
        ].forEach(function (p) {
          s += shadow(p.x + 103, 256, 92, 7, .5) + card(p.x, 30, 198, 220, 14, g('panel')) +
            rect(p.x, 30, 198, 5, 2.5, labeled ? g(p.grad) : g('neut')) +
            circ(p.x + 24, 58, 11, 'rgba(6,14,10,.8)', 'rgba(185,198,184,.25)', 1) +
            circ(p.x + 24, 58, 7, 'none', labeled ? p.c : C.muted, 1.8) +
            ln(p.x + 24, 58, p.x + 24, 52.5, labeled ? p.c : C.muted, 1.8) +
            ln(p.x + 24, 58, p.x + 28, 60, labeled ? p.c : C.muted, 1.8);
          if (labeled) s += txt(p.x + 44, 64, p.t, 18, C.ink, 850, 'start') +
            txt(p.x + 99, 238, p.sub, 13, C.muted, 650);
          else s += lines(p.x + 44, 58, [72], 9, 'rgba(185,198,184,.35)', 5);
          var gx = p.x + 20, gy = 84, gw = 162, gh = 126;
          s += grid(gx, gy, gw, gh, 4);
          if (labeled && p.grad === 'aqua')
            s += ln(gx, gy + gh - 86, gx + gw, gy + gh - 86, 'rgba(244,240,228,.65)', 1.4, '5 4');
          (labeled ? p.bars : [80, 80, 80, 80, 80, 80, 80]).forEach(function (h, i) {
            s += bar(gx + 8 + i * 22.4, gy + gh - h, 15, h, labeled ? g(p.grad) : g('neut')) +
              ln(gx + 15.5 + i * 22.4, gy + gh + 5, gx + 15.5 + i * 22.4, gy + gh + 10, 'rgba(185,198,184,.5)', 1.6);
          });
        });
        return s + close(282);
      }
    },

    abtest: {
      title: 'A clean A/B test',
      alt: 'Two ad cards side by side that match except for one changed hook at the top.',
      caption: 'A clean A/B test changes one meaningful variable, such as the hook, and keeps the offer, audience and budget steady, so the result is readable.',
      svg: function (labeled) {
        var s = open(282);
        [{ x: 78, t: 'A', c: C.aqua, grad: 'aqua' }, { x: 262, t: 'B', c: C.coral, grad: 'coral' }].forEach(function (p, i) {
          s += phone(p.x, 22, 120, 224, function (sx, sy, sw, sh) {
            var q = avatar(sx + 16, sy + 34, 10, 0) +
              lines(sx + 31, sy + 31, [42, 26], 9, 'rgba(244,240,228,.62)', 3.6) +
              /* the one thing that changes */
              rect(sx + 7, sy + 52, sw - 14, 30, 8, labeled ? g(p.grad) : g('neut')) +
              photo(sx, sy + 90, sw, 82, false) +
              heart(sx + 14, sy + 186, 1) +
              circ(sx + 35, sy + 185, 7, 'none', 'rgba(244,240,228,.9)', 1.8) +
              lines(sx + 8, sy + 202, [sw - 26, sw - 48], 9, 'rgba(185,198,184,.5)', 3.4);
            if (labeled) q += txt(sx + sw / 2, sy + 72, i ? 'new hook' : 'hook', 14.5, C.dark, 850);
            else q += lines(sx + 20, sy + 67, [sw - 40], 9, 'rgba(244,240,228,.45)', 5);
            return q;
          });
          if (labeled) s += circ(p.x + 60, 22, 15, '#101d16', p.c, 2) +
            txt(p.x + 60, 28, p.t, 16, p.c, 850);
        });
        if (labeled) s += txt(230, 274, 'one change, the rest steady', 14.5, C.marigold, 800);
        return s + close(282);
      }
    },

    tracking: {
      title: 'Pixel and Conversions API',
      alt: 'Tracking path: the browser pixel and the server Conversions API both send tracked events to Meta.',
      caption: 'The Meta Pixel sends browser events and the Conversions API sends server events, such as a purchase event with value. Consent and correct setup still matter.',
      svg: function (labeled) {
        var s = open(282), i, j;
        /* laptop: lid, screen with a shop page, hinge, deck in perspective */
        s += shadow(112, 140, 92, 6, .55) +
          rect(34, 26, 156, 100, 9, g('bezel'), 'rgba(200,215,200,.25)', 1) +
          rect(40, 32, 144, 88, 4, g('screen')) +
          rect(40, 32, 144, 15, 4, '#1c2b22') +
          circ(49, 39.5, 3.2, '#c2543f') + circ(59, 39.5, 3.2, '#c79a35') + circ(69, 39.5, 3.2, '#3d8a63') +
          rect(79, 35, 72, 9, 4.5, '#0e1913') + lines(86, 39.5, [46], 8, 'rgba(185,198,184,.4)', 2.8) +
          photo(47, 53, 62, 60, false) +
          lines(117, 60, [58, 44], 9, 'rgba(244,240,228,.65)', 4) +
          lines(117, 84, [58, 50, 34], 8, 'rgba(185,198,184,.42)', 3.2) +
          rect(117, 104, 52, 12, 6, labeled ? g('aqua') : g('neut')) +
          path('M40 84 L96 32 L122 32 L64 84 Z', g('sheen'), ' opacity=".55"') +
          circ(112, 29.4, 1.6, '#16222e') +
          path('M28 126 L196 126 L208 138 C208 142 204 144 198 144 L26 144 C20 144 16 142 16 138 Z', g('metal')) +
          path('M86 129 L138 129 L142 135 L82 135 Z', 'rgba(0,0,0,.38)');
        /* server rack: rails, units, vents, drive bays, status lights */
        s += shadow(112, 266, 86, 6, .55) + rect(38, 166, 148, 84, 7, '#11161a', 'rgba(200,215,200,.20)', 1) +
          rect(38, 166, 148, 5, 2.5, 'rgba(255,255,255,.14)');
        for (i = 0; i < 4; i++) {
          var y = 174 + i * 19;
          s += rect(46, y, 132, 16, 3, g('bezel'), 'rgba(0,0,0,.6)', 1) +
            rect(50, y + 3, 34, 12, 2, '#0a0e10');
          for (j = 0; j < 7; j++) s += ln(54 + j * 4.4, y + 5, 54 + j * 4.4, y + 13, 'rgba(160,175,165,.35)', 1.6);
          for (j = 0; j < 4; j++)
            s += rect(92 + j * 15, y + 3.5, 12, 11, 2, '#1a2126', 'rgba(0,0,0,.7)', .8) +
              ln(94 + j * 15, y + 6, 102 + j * 15, y + 6, 'rgba(200,215,200,.22)', 1.4) +
              circ(100 + j * 15, y + 11.5, 1.3, (i + j) % 3 ? '#38e1c6' : '#ffc24b');
          s += circ(168, y + 9, 2.6, i % 2 ? '#ffc24b' : '#38e1c6') +
            circ(168, y + 9, 5, 'none', 'rgba(120,240,210,.25)', 2);
        }
        /* the receiving dashboard */
        s += shadow(372, 232, 78, 7, .5) + card(298, 62, 148, 162, 13, g('panel')) +
          rect(298, 62, 148, 5, 2.5, labeled ? g('coral') : g('neut')) +
          grid(316, 128, 112, 62, 3);
        [26, 40, 34, 54].forEach(function (h, i) {
          s += bar(324 + i * 27, 190 - (labeled ? h : 38), 17, labeled ? h : 38, labeled ? g('coral') : g('neut'));
        });
        if (labeled) {
          s += txt(112, 18, 'Pixel', 16, C.aqua, 850) +
            txt(112, 160, 'from the browser', 12, C.muted, 650) +
            txt(112, 270, 'Conversions API', 14.5, C.marigold, 850) +
            txt(372, 94, 'Meta', 19, C.ink, 850) +
            txt(372, 114, 'tracked events', 12.5, C.muted, 650) +
            txt(372, 214, 'view, cart, purchase', 11.5, C.coral, 750) +
            path('M196 82 C232 82 252 100 290 116', 'none', ' stroke="' + C.aqua + '" stroke-width="2.4" stroke-dasharray="1 6" stroke-linecap="round"') +
            arrow(272, 108, 294, 118, C.aqua) +
            path('M192 208 C230 208 252 194 290 178', 'none', ' stroke="' + C.marigold + '" stroke-width="2.4" stroke-dasharray="1 6" stroke-linecap="round"') +
            arrow(272, 186, 294, 176, C.marigold) +
            txt(240, 232, 'from the server', 11.5, C.muted, 650);
        }
        return s + close(282);
      }
    },

    reach: {
      title: 'Reach, impressions and frequency',
      alt: 'Reach counts unique people, impressions count total showings including repeats, and frequency is impressions divided by reach.',
      caption: 'Reach counts unique people and impressions count total showings, repeats included. High frequency with falling CTR can mean creative fatigue.',
      svg: function (labeled) {
        var s = open(282);
        [{ x: 24, t: 'Reach', sub: 'unique people', c: C.aqua, grad: 'aqua', rings: false },
         { x: 238, t: 'Impressions', sub: 'total showings', c: C.marigold, grad: 'gold', rings: true }
        ].forEach(function (p) {
          s += shadow(p.x + 103, 230, 92, 7, .5) + card(p.x, 28, 198, 196, 14, g('panel')) +
            rect(p.x, 28, 198, 5, 2.5, labeled ? g(p.grad) : g('neut')) +
            people(p.x + 99, 140, labeled && p.rings, p.c);
          if (labeled) s += txt(p.x + 99, 62, p.t, 18, C.ink, 850) +
            txt(p.x + 99, 212, p.sub, 13, C.muted, 650);
          else s += lines(p.x + 65, 58, [68], 9, 'rgba(185,198,184,.35)', 5.4);
        });
        if (labeled) s += card(128, 240, 204, 32, 16, '#101d16') +
          txt(230, 261, 'Frequency = impressions ÷ reach', 13.5, C.coral, 850);
        return s + close(282);
      }
    },

    metrics: {
      title: 'CTR, CPC, CPM and ROAS',
      alt: 'Four metric tiles: CTR is clicks divided by impressions, CPC is spend divided by clicks, CPM is cost per 1,000 impressions, ROAS is revenue divided by spend.',
      caption: 'CTR shows how often views became clicks. CPC and CPM describe different costs, and ROAS is tracked revenue divided by ad spend, before other costs.',
      svg: function (labeled) {
        var s = open(282);
        s += monitor(30, 12, 400, 228, function (sx, sy, sw, sh) {
          var q = rect(sx, sy, 44, sh, 0, '#101c15') + ln(sx + 44, sy, sx + 44, sy + sh, 'rgba(0,0,0,.55)', 1.2), i;
          for (i = 0; i < 5; i++)
            q += rect(sx + 9, sy + 16 + i * 34, 26, 22, 6, i === 2 ? 'rgba(56,225,198,.16)' : 'rgba(185,198,184,.06)') +
              circ(sx + 22, sy + 27 + i * 34, 5.5, 'none', i === 2 ? C.aqua : 'rgba(185,198,184,.55)', 1.6);
          var tiles = [
            { t: 'CTR', sub: 'clicks ÷ impressions', c: C.aqua, grad: 'aqua', icon: 'cursor' },
            { t: 'CPC', sub: 'spend ÷ clicks', c: C.marigold, grad: 'gold', icon: 'coin' },
            { t: 'CPM', sub: 'per 1,000 impressions', c: C.coral, grad: 'coral', icon: 'eye' },
            { t: 'ROAS', sub: 'revenue ÷ spend', c: C.aqua, grad: 'aqua', icon: 'return' }
          ];
          tiles.forEach(function (p, i) {
            var x = sx + 58 + (i % 2) * 166, y = sy + 10 + Math.floor(i / 2) * 90, w = 156, h = 82;
            q += card(x, y, w, h, 10) + rect(x, y, 5, h, 2.5, labeled ? g(p.grad) : g('neut')) +
              circ(x + 26, y + 26, 14, 'rgba(6,14,10,.85)', 'rgba(185,198,184,.22)', 1);
            if (!labeled) {
              q += circ(x + 26, y + 26, 5, 'rgba(185,198,184,.45)') +
                lines(x + 50, y + 26, [58], 9, 'rgba(185,198,184,.38)', 6.4) +
                lines(x + 16, y + 56, [112, 78], 11, 'rgba(185,198,184,.30)', 4.4);
              return;
            }
            if (p.icon === 'cursor')
              q += path('M' + (x + 20) + ' ' + (y + 17) + ' L' + (x + 20) + ' ' + (y + 36) + ' L' + (x + 25) + ' ' + (y + 31.5) +
                ' L' + (x + 28.5) + ' ' + (y + 38) + ' L' + (x + 32) + ' ' + (y + 36.4) + ' L' + (x + 28.6) + ' ' + (y + 30) +
                ' L' + (x + 35) + ' ' + (y + 30) + ' Z', p.c);
            else if (p.icon === 'coin')
              q += circ(x + 26, y + 26, 9, g('gold')) + circ(x + 26, y + 26, 6.4, 'none', 'rgba(90,55,5,.65)', 1.6) +
                ell(x + 22.6, y + 21.6, 3.4, 2.2, 'rgba(255,255,255,.65)');
            else if (p.icon === 'eye')
              q += path('M' + (x + 15) + ' ' + (y + 26) + ' C' + (x + 19) + ' ' + (y + 19.4) + ' ' + (x + 33) + ' ' + (y + 19.4) + ' ' + (x + 37) + ' ' + (y + 26) +
                  ' C' + (x + 33) + ' ' + (y + 32.6) + ' ' + (x + 19) + ' ' + (y + 32.6) + ' ' + (x + 15) + ' ' + (y + 26) + ' Z',
                  'none', ' stroke="' + p.c + '" stroke-width="2"') +
                circ(x + 26, y + 26, 4.4, p.c) + circ(x + 27.6, y + 24.4, 1.4, '#0c1711');
            else
              q += path('M' + (x + 34) + ' ' + (y + 20) + ' A9 9 0 1 0 ' + (x + 35) + ' ' + (y + 29),
                  'none', ' stroke="' + p.c + '" stroke-width="2.6" stroke-linecap="round"') +
                path('M' + (x + 27) + ' ' + (y + 15.5) + ' L' + (x + 36) + ' ' + (y + 16.5) + ' L' + (x + 34.5) + ' ' + (y + 25) + ' Z', p.c);
            q += txt(x + 50, y + 34, p.t, 21, p.c, 850, 'start') +
              txt(x + 16, y + 66, p.sub, p.sub.length > 19 ? 12.5 : 13.5, C.ink, 700, 'start');
          });
          return q;
        });
        return s + close(282);
      }
    }
  };

  root.QUIZ_VISUALS = {
    diagrams: diagrams,
    /* Light touch: 18 of 47, only where a picture carries the concept. */
    questions: {
      q2: 'funnel', q22: 'funnel', q25: 'funnel',
      q19: 'structure',
      q26: 'audiences', q27: 'audiences', q28: 'audiences',
      q30: 'placements', q31: 'placements',
      q33: 'budget',
      q36: 'abtest',
      q37: 'tracking', q38: 'tracking', q39: 'tracking',
      q41: 'reach', q44: 'reach',
      q42: 'metrics', q43: 'metrics'
    }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.QUIZ_VISUALS;
})(typeof window !== 'undefined' ? window : globalThis);
