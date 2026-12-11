'use strict';
/* Original light diagrams for the Digital Marketing Quiz, drawn as inline
   SVG in the after-hours creator studio style: a green-black monitor panel,
   cream type, aqua, coral and marigold. No copied images, logos or brand
   marks. Only concepts that actually appear in the 47 questions.

   Leak rule: svg(false) is the pre-answer version. It contains NO text
   elements at all (enforced by test-visuals.js), no numbers, no arrows
   that give away a direction, and no answer-bearing distinctions: equal
   boxes instead of the campaign tree, identical phones instead of named
   placements, even bars in both budget panels, identical A/B cards.
   svg(true) appears only inside the explanation after a final answer, so
   a Second Chance first try still shows the blank version.

   Questions are mapped by stable id here, so data.js is untouched. */
(function (root) {
  var C = { bg: '#0e1a15', panel: '#16241d', panel2: '#1d2f26', ink: '#f4f0e4',
    muted: '#b9c6b8', line: '#3a5044', aqua: '#38e1c6', coral: '#ff8a78',
    marigold: '#ffc24b', dark: '#08110d', record: '#ff6a59' };

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function txt(x, y, s, size, fill, weight) {
    return '<text x="' + x + '" y="' + y + '" font-size="' + (size || 16) + '" fill="' +
      (fill || C.ink) + '" text-anchor="middle" font-weight="' + (weight || 800) + '">' + esc(s) + '</text>';
  }
  function rect(x, y, w, h, r, fill, stroke, sw) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (r || 0) +
      '" fill="' + (fill || 'none') + '" stroke="' + (stroke || 'none') + '" stroke-width="' + (sw || 0) + '"/>';
  }
  function circ(x, y, r, fill, stroke, w) {
    return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + (fill || 'none') +
      '" stroke="' + (stroke || 'none') + '" stroke-width="' + (w || 0) + '"/>';
  }
  function ln(x1, y1, x2, y2, stroke, w, dash) {
    return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + stroke +
      '" stroke-width="' + (w || 2) + '" stroke-linecap="round"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>';
  }
  function poly(p, fill) { return '<polygon points="' + p + '" fill="' + fill + '"/>'; }
  function arrow(x1, y1, x2, y2, color) {
    var a = Math.atan2(y2 - y1, x2 - x1), L = 10;
    return ln(x1, y1, x2, y2, color, 3) + poly(x2 + ',' + y2 + ' ' +
      (x2 - L * Math.cos(a - .45)).toFixed(1) + ',' + (y2 - L * Math.sin(a - .45)).toFixed(1) + ' ' +
      (x2 - L * Math.cos(a + .45)).toFixed(1) + ',' + (y2 - L * Math.sin(a + .45)).toFixed(1), color);
  }
  /* Studio monitor panel: fine grid, record light, no words. */
  function open(h) {
    var s = '<svg viewBox="0 0 460 ' + h + '" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">' +
      rect(1, 1, 458, h - 2, 18, C.bg, C.line, 2), i;
    for (i = 46; i < 460; i += 46) s += ln(i, 8, i, h - 8, 'rgba(244,240,228,.045)', 1);
    for (i = 46; i < h; i += 46) s += ln(8, i, 452, i, 'rgba(244,240,228,.045)', 1);
    return s + circ(26, 24, 6, C.record) + circ(26, 24, 11, 'none', 'rgba(255,106,89,.4)', 2);
  }
  function people(cx, cy, color, rings) {
    var pts = [[-34, -20], [0, -28], [34, -20], [-34, 22], [0, 14], [34, 22]], s = '';
    pts.forEach(function (p) {
      if (rings) s += circ(cx + p[0], cy + p[1], 15, 'none', C.marigold, 2) +
        circ(cx + p[0], cy + p[1], 19, 'none', 'rgba(255,194,75,.35)', 2);
      s += circ(cx + p[0], cy + p[1] - 5, 6, color) +
        '<path d="M' + (cx + p[0] - 9) + ' ' + (cy + p[1] + 11) + 'c2-8 6-11 9-11s7 3 9 11z" fill="' + color + '"/>';
    });
    return s;
  }

  var diagrams = {

    funnel: {
      title: 'The marketing funnel',
      alt: 'Funnel diagram: awareness at the wide top, consideration in the middle, leads and sales at the narrow bottom.',
      caption: 'The funnel: awareness reaches new people, consideration covers traffic and engagement, and leads or sales need a tracked action. Pick the objective that matches the goal.',
      svg: function (labeled) {
        var rows = [
          { y: 44, w1: 330, w2: 262, c: C.aqua, t: 'Awareness' },
          { y: 118, w1: 252, w2: 190, c: C.marigold, t: 'Consideration' },
          { y: 192, w1: 182, w2: 128, c: C.coral, t: 'Leads / Sales' }
        ], s = open(282);
        rows.forEach(function (r) {
          s += poly((230 - r.w1 / 2) + ',' + r.y + ' ' + (230 + r.w1 / 2) + ',' + r.y + ' ' +
            (230 + r.w2 / 2) + ',' + (r.y + 62) + ' ' + (230 - r.w2 / 2) + ',' + (r.y + 62),
            labeled ? r.c : C.panel2);
          if (labeled) s += txt(230, r.y + 39, r.t, 18, C.dark, 850);
          else s += ln(196, r.y + 31, 264, r.y + 31, C.line, 4);
        });
        return s + '</svg>';
      }
    },

    structure: {
      title: 'Campaign, ad sets, ads',
      alt: 'Ads Manager structure: one campaign on top, ad sets under it, and individual ads at the bottom.',
      caption: 'The campaign holds the objective. Each ad set holds the audience, placements, budget and schedule. The ads hold the creative people see.',
      svg: function (labeled) {
        var s = open(282), i;
        if (!labeled) { /* three equal boxes: no tree, no order given away */
          for (i = 0; i < 3; i++) s += rect(110, 42 + i * 78, 240, 56, 12, C.panel2, C.line, 2) +
            ln(180, 70 + i * 78, 280, 70 + i * 78, C.line, 4);
          return s + '</svg>';
        }
        s += rect(140, 36, 180, 50, 12, C.aqua) + txt(230, 68, 'Campaign', 18, C.dark, 850);
        [125, 335].forEach(function (cx) {
          s += ln(230, 86, cx, 118, C.muted, 2.5) +
            rect(cx - 82, 118, 164, 48, 12, C.panel2, C.marigold, 2.5) +
            txt(cx, 149, 'Ad set', 17, C.marigold, 850);
          [-46, 46].forEach(function (dx) {
            s += ln(cx, 166, cx + dx, 198, C.muted, 2.5) +
              rect(cx + dx - 40, 198, 80, 46, 10, C.panel, C.coral, 2.5) +
              txt(cx + dx, 228, 'Ad', 17, C.coral, 850);
          });
        });
        return s + '</svg>';
      }
    },

    audiences: {
      title: 'Core, custom and lookalike audiences',
      alt: 'Three audience types: core, built from traits you pick; custom, people already known; lookalike, similar new people.',
      caption: 'A core audience uses location, age and interests you select. A custom audience is people who already interacted, used for retargeting. A lookalike audience finds similar new people.',
      svg: function (labeled) {
        var cols = [
          { cx: 82, c: C.aqua, t: 'Core', sub: 'traits you pick' },
          { cx: 230, c: C.marigold, t: 'Custom', sub: 'already known' },
          { cx: 378, c: C.coral, t: 'Lookalike', sub: 'similar, new' }
        ], s = open(282);
        cols.forEach(function (col) {
          s += circ(col.cx, 118, 64, C.panel, labeled ? col.c : C.line, 3) +
            people(col.cx, 118, labeled ? col.c : C.muted, false);
          if (labeled) s += txt(col.cx, 222, col.t, 18, C.ink, 850) +
            txt(col.cx, 248, col.sub, 14, C.muted, 700);
          else s += ln(col.cx - 34, 216, col.cx + 34, 216, C.line, 4);
        });
        return s + '</svg>';
      }
    },

    placements: {
      title: 'Ad placements',
      alt: 'Four phone screens showing placements: Feed, Stories, Reels and Search.',
      caption: 'Placements are where an ad can appear: Feed, Stories, Reels or Search. Advantage+ placements let Meta shift delivery toward the surfaces likely to get results.',
      svg: function (labeled) {
        var names = ['Feed', 'Stories', 'Reels', 'Search'], s = open(282);
        names.forEach(function (name, i) {
          var x = 28 + i * 108, cx = x + 44;
          s += rect(x, 40, 88, 172, 14, C.panel, C.line, 2.5) + ln(cx - 14, 54, cx + 14, 54, C.line, 4);
          if (!labeled) {
            s += rect(x + 12, 72, 64, 112, 8, C.panel2);
          } else if (i === 0) {
            s += rect(x + 12, 70, 64, 52, 8, C.aqua) + ln(x + 16, 138, x + 72, 138, C.muted, 4) +
              ln(x + 16, 154, x + 58, 154, C.line, 4) + rect(x + 12, 172, 64, 28, 8, C.panel2);
          } else if (i === 1) {
            s += rect(x + 10, 66, 68, 136, 8, C.marigold) + ln(x + 18, 78, x + 52, 78, C.dark, 4) +
              ln(x + 56, 78, x + 70, 78, 'rgba(8,17,13,.35)', 4) + circ(cx, 140, 17, C.dark);
          } else if (i === 2) {
            s += rect(x + 10, 66, 68, 136, 8, C.coral) +
              poly((cx - 11) + ',116 ' + (cx - 11) + ',152 ' + (cx + 17) + ',134', C.dark) +
              ln(x + 18, 186, x + 58, 186, C.dark, 4);
          } else {
            s += rect(x + 12, 70, 64, 26, 13, C.panel2, C.aqua, 2.5) +
              circ(x + 30, 83, 7, 'none', C.aqua, 3) + ln(x + 35, 89, x + 41, 95, C.aqua, 3) +
              rect(x + 12, 112, 64, 38, 8, C.panel2) + rect(x + 12, 160, 64, 38, 8, C.panel2);
          }
          s += labeled ? txt(cx, 246, name, 17, C.ink, 850)
            : ln(cx - 28, 240, cx + 28, 240, C.line, 4);
        });
        return s + '</svg>';
      }
    },

    budget: {
      title: 'Daily and lifetime budgets',
      alt: 'Two budget panels: daily, an average amount each day; lifetime, one total spread unevenly across the schedule.',
      caption: 'A daily budget aims at an average amount per day. A lifetime budget caps the total over the full schedule, so Meta can spend more on stronger days.',
      svg: function (labeled) {
        var s = open(282);
        [{ x: 28, t: 'Daily', sub: 'average a day', c: C.aqua, bars: [86, 86, 86, 86] },
         { x: 240, t: 'Lifetime', sub: 'total for the schedule', c: C.marigold, bars: [48, 112, 66, 96] }
        ].forEach(function (p) {
          s += rect(p.x, 40, 192, 202, 14, C.panel, C.line, 2);
          (labeled ? p.bars : [80, 80, 80, 80]).forEach(function (h, i) {
            s += rect(p.x + 22 + i * 42, 196 - h, 28, h, 6, labeled ? p.c : C.panel2);
          });
          s += ln(p.x + 14, 198, p.x + 178, 198, C.line, 3);
          if (labeled) s += txt(p.x + 96, 74, p.t, 18, C.ink, 850) +
            txt(p.x + 96, 228, p.sub, 13.5, C.muted, 700);
          else s += ln(p.x + 62, 68, p.x + 130, 68, C.line, 4);
        });
        return s + '</svg>';
      }
    },

    abtest: {
      title: 'A clean A/B test',
      alt: 'Two ad cards side by side that match except for one changed hook at the top.',
      caption: 'A clean A/B test changes one meaningful variable, such as the hook, and keeps the offer, audience and budget steady, so the result is readable.',
      svg: function (labeled) {
        var s = open(282);
        [{ x: 52, t: 'A', c: C.aqua }, { x: 252, t: 'B', c: C.coral }].forEach(function (p, i) {
          s += rect(p.x, 52, 156, 178, 14, C.panel, labeled ? p.c : C.line, 2.5) +
            rect(p.x + 16, 96, 124, 34, 8, labeled ? p.c : C.panel2) +
            ln(p.x + 20, 158, p.x + 136, 158, C.muted, 5) +
            ln(p.x + 20, 182, p.x + 136, 182, C.line, 5) +
            rect(p.x + 38, 198, 80, 20, 10, C.panel2);
          if (labeled) s += txt(p.x + 78, 84, p.t, 20, p.c, 850) +
            txt(p.x + 78, 119, i ? 'new hook' : 'hook', 14, C.dark, 850);
        });
        if (labeled) s += txt(230, 266, 'one change, the rest steady', 15, C.marigold, 800);
        return s + '</svg>';
      }
    },

    tracking: {
      title: 'Pixel and Conversions API',
      alt: 'Tracking path: the browser pixel and the server Conversions API both send tracked events to Meta.',
      caption: 'The Meta Pixel sends browser events and the Conversions API sends server events, such as a purchase event with value. Consent and correct setup still matter.',
      svg: function (labeled) {
        var s = open(282);
        [{ y: 52, t: 'Pixel', sub: 'from the browser', c: C.aqua },
         { y: 164, t: 'Conversions API', sub: 'from the server', c: C.marigold }
        ].forEach(function (p) {
          s += rect(30, p.y, 176, 72, 13, C.panel, labeled ? p.c : C.line, 2.5);
          if (labeled) s += txt(118, p.y + 33, p.t, p.t.length > 8 ? 15.5 : 18, p.c, 850) +
            txt(118, p.y + 57, p.sub, 13.5, C.muted, 700) +
            arrow(214, p.y + 36, 286, 144, p.c);
          else s += ln(76, p.y + 36, 160, p.y + 36, C.line, 4);
        });
        s += rect(290, 92, 150, 104, 14, C.panel2, labeled ? C.coral : C.line, 2.5);
        if (labeled) s += txt(365, 134, 'Meta', 19, C.ink, 850) +
          txt(365, 160, 'tracked events', 13.5, C.muted, 700) +
          txt(365, 182, 'view, cart, purchase', 12, C.coral, 750);
        else s += circ(365, 144, 20, 'none', C.line, 3);
        return s + '</svg>';
      }
    },

    reach: {
      title: 'Reach, impressions and frequency',
      alt: 'Reach counts unique people, impressions count total showings including repeats, and frequency is impressions divided by reach.',
      caption: 'Reach counts unique people and impressions count total showings, repeats included. High frequency with falling CTR can mean creative fatigue.',
      svg: function (labeled) {
        var s = open(282);
        [{ x: 28, t: 'Reach', sub: 'unique people', c: C.aqua, rings: false },
         { x: 240, t: 'Impressions', sub: 'total showings', c: C.marigold, rings: true }
        ].forEach(function (p) {
          s += rect(p.x, 40, 192, 172, 14, C.panel, C.line, 2) +
            people(p.x + 96, 128, labeled ? p.c : C.muted, labeled && p.rings);
          if (labeled) s += txt(p.x + 96, 72, p.t, 17, C.ink, 850) +
            txt(p.x + 96, 198, p.sub, 13.5, C.muted, 700);
          else s += ln(p.x + 62, 66, p.x + 130, 66, C.line, 4);
        });
        if (labeled) s += txt(230, 252, 'Frequency = impressions ÷ reach', 16, C.coral, 850);
        return s + '</svg>';
      }
    },

    metrics: {
      title: 'CTR, CPC, CPM and ROAS',
      alt: 'Four metric tiles: CTR is clicks divided by impressions, CPC is spend divided by clicks, CPM is cost per 1,000 impressions, ROAS is revenue divided by spend.',
      caption: 'CTR shows how often views became clicks. CPC and CPM describe different costs, and ROAS is tracked revenue divided by ad spend, before other costs.',
      svg: function (labeled) {
        var tiles = [
          { x: 30, y: 42, t: 'CTR', sub: 'clicks ÷ impressions', c: C.aqua },
          { x: 238, y: 42, t: 'CPC', sub: 'spend ÷ clicks', c: C.marigold },
          { x: 30, y: 156, t: 'CPM', sub: 'per 1,000 impressions', c: C.coral },
          { x: 238, y: 156, t: 'ROAS', sub: 'revenue ÷ spend', c: C.aqua }
        ], s = open(282);
        tiles.forEach(function (p) {
          s += rect(p.x, p.y, 192, 98, 14, C.panel, labeled ? p.c : C.line, 2.5) +
            circ(p.x + 24, p.y + 24, 6, labeled ? p.c : C.line);
          if (labeled) s += txt(p.x + 96, p.y + 48, p.t, 24, p.c, 850) +
            txt(p.x + 96, p.y + 78, p.sub, 14, C.ink, 750);
          else s += ln(p.x + 62, p.y + 42, p.x + 130, p.y + 42, C.line, 5) +
            ln(p.x + 46, p.y + 72, p.x + 146, p.y + 72, C.line, 4);
        });
        return s + '</svg>';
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
