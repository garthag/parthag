/* Crane gantry girder drawings: CAD model (elevation + cross-section),
 * A3 sheets (GA with elevation / section / stiffener & rail-clip details,
 * stage-wise IS 800 design sheet, BOM) and 3D segments. Units mm.
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var DR = node ? require('./drawings.js') : root.Drawings;
  function f0(x) { return Math.round(x); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  /* cross-section outlines (x across, y up; origin bottom-centre of I) */
  function sectionShapes(o) {
    var I = o.I, C = o.C, h = I.h, b = I.b, tf = I.tf, tw = I.tw, out = [];
    var s = o.stiff;
    out.push({ layer: 'stiff', info: 'Bearing stiffener PL' + s.t, pts: [[tw / 2, tf], [tw / 2 + s.b, tf], [tw / 2 + s.b, h - tf], [tw / 2, h - tf]] });
    out.push({ layer: 'stiff', info: 'Bearing stiffener PL' + s.t, pts: [[-tw / 2 - s.b, tf], [-tw / 2, tf], [-tw / 2, h - tf], [-tw / 2 - s.b, h - tf]] });
    out.push({ layer: 'member', info: I.name, pts: [[-b / 2, 0], [b / 2, 0], [b / 2, tf], [tw / 2, tf], [tw / 2, h - tf], [b / 2, h - tf], [b / 2, h], [-b / 2, h], [-b / 2, h - tf], [-tw / 2, h - tf], [-tw / 2, tf], [-b / 2, tf]] });
    var y1 = h + C.tw, hc = C.h / 2, yb = y1 - C.b, t = C.tf;
    out.push({ layer: 'plate', info: C.name + ' cap channel (web on flange, toes down)', pts: [[-hc, y1], [hc, y1], [hc, yb], [hc - t, yb], [hc - t, h], [-hc + t, h], [-hc + t, yb], [-hc, yb]] });
    var rh = railH(o), rw = 55;
    out.push({ layer: 'rail', info: 'Crane rail ' + o.inp.rail + ' kg/m', pts: [[-rw / 2, y1], [rw / 2, y1], [rw / 2, y1 + 12], [9, y1 + 18], [9, y1 + rh - 18], [rw / 2 - 8, y1 + rh - 14], [rw / 2 - 8, y1 + rh], [-rw / 2 + 8, y1 + rh], [-rw / 2 + 8, y1 + rh - 14], [-9, y1 + rh - 18], [-9, y1 + 18], [-rw / 2, y1 + 12]] });
    return out;
  }
  function railH(o) { return Math.max(60, Math.round(o.inp.rail * 2.2)); }

  function model(o) {
    var g = o.inp, I = o.I, C = o.C, L = g.L, h = I.h, Ht = h + C.tw, polys = [], lines = [], labels = [], snaps = [];
    function box(x0, y0, x1, y1, layer, info) { polys.push({ layer: layer, info: info, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] }); snaps.push([x0, y0], [x1, y0], [x1, y1], [x0, y1]); }
    // elevation
    box(0, 0, L, I.tf, 'member', 'G1 ' + I.name + ' bottom flange');
    box(0, I.tf, L, h - I.tf, 'member', 'G1 ' + I.name + ' web');
    box(0, h - I.tf, L, h, 'member', 'G1 ' + I.name + ' top flange');
    box(0, h, L, Ht, 'plate', 'G2 ' + C.name + ' L = ' + L);
    lines.push({ layer: 'hidden', a: [0, Ht - C.b], b: [L, Ht - C.b] });
    box(0, Ht, L, Ht + railH(o), 'rail', 'R1 crane rail');
    var st = o.stiff, xs = [150, L - 150 - st.t];
    xs.forEach(function (x) { box(x, I.tf, x + st.t, h - I.tf, 'stiff', 'S1 bearing stiffener PL' + st.t + '×' + st.b + '×' + st.h); });
    box(-60, -20, 240, 0, 'stiff', 'P1 seat plate'); box(L - 240, -20, L + 60, 0, 'stiff', 'P1 seat plate');
    // rail clips @ 600
    for (var x = 300; x < L; x += 600) lines.push({ layer: 'weld', a: [x - 30, Ht + 10], b: [x + 30, Ht + 10] });
    // intermittent / continuous channel welds
    lines.push({ layer: 'weld', a: [0, h + 2], b: [L, h + 2] });
    lines.push({ layer: 'workline', a: [-200, o.comp.ybar], b: [L + 200, o.comp.ybar] });
    labels.push({ x: L / 2, y: Ht + railH(o) + 120, t: g.mark + ' – ' + I.name + ' + ' + C.name + ', span ' + L });
    labels.push({ x: 300, y: -260, t: 'S1' }, { x: L - 300, y: -260, t: 'S1' });
    // section to the right
    var sx = L + Math.max(900, I.b * 3), shapes = sectionShapes(o);
    shapes.forEach(function (s) { polys.push({ layer: s.layer, info: 'Section A-A: ' + s.info, pts: s.pts.map(function (p) { return [p[0] + sx, p[1]]; }) }); s.pts.forEach(function (p) { snaps.push([p[0] + sx, p[1]]); }); });
    lines.push({ layer: 'workline', a: [sx - C.h, o.comp.ybar], b: [sx + C.h, o.comp.ybar] });
    labels.push({ x: sx, y: Ht + railH(o) + 120, t: 'SECTION A-A' });
    var bx = [-100, sx + C.h / 2 + 200, -400, Ht + railH(o) + 300];
    return { polys: polys, lines: lines, labels: labels, snaps: snaps, bbox: [bx[0], bx[2], bx[1], bx[3]], sx: sx, Ht: Ht };
  }
  var COL = { member: ['#2a3a52', '#9fc3ff'], plate: ['#4a3d22', '#e8c46a'], rail: ['#3d2a2a', '#ff9e9e'], stiff: ['#2f4632', '#8fe39a'] };
  function cadSVG(o, layers) {
    var M = model(o), b = M.bbox, vb = [b[0], -b[3], b[2] - b[0], b[3] - b[1]];
    var s = ['<svg xmlns="http://www.w3.org/2000/svg" class="cad" viewBox="' + vb.join(' ') + '" preserveAspectRatio="xMidYMid meet"><style>.lyr-hidden{display:none}.cad text{font-family:Arial,sans-serif}</style>'];
    s.push('<rect x="' + (vb[0] - 1e5) + '" y="' + (vb[1] - 1e5) + '" width="' + (vb[2] + 2e5) + '" height="' + (vb[3] + 2e5) + '" fill="#10151d"/><g transform="scale(1,-1)">');
    var grp = { member: [], plate: [], rail: [], stiff: [], weld: [], workline: [], hidden: [] };
    M.polys.forEach(function (p) { var c2 = COL[p.layer]; grp[p.layer].push('<polygon class="ent" data-info="' + esc(p.info || '') + '" points="' + p.pts.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ') + '" fill="' + c2[0] + '" stroke="' + c2[1] + '" stroke-width="3"/>'); });
    M.lines.forEach(function (l) { var st = l.layer === 'weld' ? 'stroke="#ff8a3d" stroke-width="9"' : l.layer === 'workline' ? 'stroke="#d65db1" stroke-width="3" stroke-dasharray="40 15 6 15"' : 'stroke="#6d7b91" stroke-width="3" stroke-dasharray="20 12"'; grp[l.layer].push('<line x1="' + l.a[0].toFixed(1) + '" y1="' + l.a[1].toFixed(1) + '" x2="' + l.b[0].toFixed(1) + '" y2="' + l.b[1].toFixed(1) + '" ' + st + '/>'); });
    ['member', 'plate', 'rail', 'stiff', 'hidden', 'weld', 'workline'].forEach(function (k) { s.push('<g class="lyr' + (layers && layers[k] === false ? ' lyr-hidden' : '') + '" data-lyr="' + k + '">' + grp[k].join('') + '</g>'); });
    s.push('</g>');
    var th = Math.max(50, o.inp.L / 90), L = o.inp.L, dy = 180;
    s.push('<g class="lyr' + (layers && layers.text === false ? ' lyr-hidden' : '') + '" data-lyr="text" fill="#e8eef7" font-size="' + th + '">' + M.labels.map(function (l) { return '<text x="' + l.x + '" y="' + (-l.y) + '" text-anchor="middle">' + esc(l.t) + '</text>'; }).join('') + '</g>');
    s.push('<g class="lyr' + (layers && layers.dim === false ? ' lyr-hidden' : '') + '" data-lyr="dim" stroke="#4fc3f7" fill="#4fc3f7" font-size="' + th + '"><line x1="0" y1="' + dy + '" x2="' + L + '" y2="' + dy + '" stroke-width="4"/><text x="' + L / 2 + '" y="' + (dy + th * 1.3) + '" text-anchor="middle" stroke="none">SPAN ' + L + '</text>' +
      '<line x1="' + (-80) + '" y1="0" x2="-80" y2="' + (-M.Ht) + '" stroke-width="4"/><text x="-120" y="' + (-M.Ht / 2) + '" text-anchor="middle" stroke="none" transform="rotate(-90 -120 ' + (-M.Ht / 2) + ')">' + f0(M.Ht) + '</text></g>');
    s.push('<g id="cadOverlay"></g></svg>');
    return { svg: s.join(''), model: { snaps: M.snaps }, viewBox: vb };
  }

  /* ---------------- sheets ---------------- */
  function hdr(o, no, title, sub) { var sh = new DR.Sheet({ inp: { projectName: o.inp.title + ' – ' + o.inp.mark, jobNo: o.inp.mark } }, no, title, sub); sh.frame(); return sh; }
  function fill(l) { return l === 'plate' ? '#f3e7c9' : l === 'rail' ? '#f6d6d6' : l === 'stiff' ? '#d9f0dc' : '#c9d6ea'; }
  function notes(o) {
    var g = o.inp;
    return ['Steel ' + g.grade + ' to IS 2062; rail to IS 3443; welding to IS 816 / IS 9595, E7018 electrodes.',
      'Channel-to-girder fillet ' + o.weldS + ' mm both toes, continuous over 500 mm at each end, 150 @ 250 c/c elsewhere (or continuous where noted).',
      'Bearing stiffeners S1 fitted to bottom flange (ground for bearing) and fillet welded to web.',
      'Rail clips @ 600 c/c, staggered; rail joints welded or fish-plated as per crane manufacturer.',
      'Crane loads: W ' + g.W + ' kN, crab ' + g.Wc + ' kN, bridge ' + g.Wb + ' kN, Lc ' + g.Lc + ' mm, wheel c/c ' + g.c + ' mm (IS 875-2 impact ' + g.impactV * 100 + '/' + g.impactH * 100 + '/' + g.impactL * 100 + ' %).',
      'Fatigue (IS 800 Section 13) to be checked for crane class M5 and above.'];
  }
  function sheetGA(o) {
    var g = o.inp, sh = hdr(o, g.mark + '-01', 'Gantry girder – general arrangement', 'ELEVATION, SECTION A-A, STIFFENER & SEAT DETAILS'), M = model(o), L = g.L;
    var s = Math.min(250 / (L + 300), 70 / (M.Ht + railH(o) + 200)), X = function (x) { return 30 + (x + 60) * s; }, Y = function (y) { return 110 - y * s; };
    M.polys.forEach(function (p) { if (p.pts[0][0] > L + 200) return; sh.pl(p.pts.map(function (q) { return [X(q[0]), Y(q[1])]; }), p.layer === 'member' ? 'm' : 't', true, fill(p.layer)); });
    M.lines.forEach(function (l) { if (l.a[0] > L + 300 || l.layer === 'workline') return; sh.line(X(l.a[0]), Y(l.a[1]), X(l.b[0]), Y(l.b[1]), l.layer === 'weld' ? 'r' : 'h'); });
    sh.dim(X(0), Y(-20), X(L), Y(-20), 8, 'SPAN ' + L, 0, { k: 'L', v: L, t: 'Gantry girder span' }); sh.dim(X(L), Y(0), X(L), Y(M.Ht), 6, f0(M.Ht));
    sh.text(X(L / 2), Y(M.Ht + railH(o)) - 6, 'ELEVATION – ' + g.mark + ' (No. off ' + g.qty + ')', 2.6, 'middle', 'tb');
    sh.leader(X(L * 0.3), Y(M.Ht - 5), X(L * 0.3) + 15, Y(M.Ht) - 14, 'G2 ' + o.C.name);
    sh.leader(X(L * 0.6), Y(o.I.h / 2), X(L * 0.6) + 15, Y(o.I.h / 2) - 14, 'G1 ' + o.I.name);
    sh.leader(X(150), Y(o.I.h / 2), X(150) + 12, Y(o.I.h / 2) + 22, 'S1 PL' + o.stiff.t + ' pair');
    // section A-A (scaled)
    var shapes = sectionShapes(o), Hs = M.Ht + railH(o), sc = Math.min(80 / Hs, 70 / o.C.h), cx = 330, cy = 175;
    shapes.forEach(function (p) { sh.pl(p.pts.map(function (q) { return [cx + q[0] * sc, cy - q[1] * sc]; }), p.layer === 'member' ? 'm' : 't', true, fill(p.layer)); });
    sh.dim(cx - o.C.h / 2 * sc, cy - M.Ht * sc, cx + o.C.h / 2 * sc, cy - M.Ht * sc, -(6 + railH(o) * sc), f0(o.C.h));
    sh.dim(cx - o.I.b / 2 * sc, cy, cx + o.I.b / 2 * sc, cy, 6, f0(o.I.b));
    sh.dim(cx + o.C.h / 2 * sc, cy, cx + o.C.h / 2 * sc, cy - M.Ht * sc, 8, f0(M.Ht));
    sh.line(cx - o.C.h / 2 * sc - 8, cy - o.comp.ybar * sc, cx + o.C.h / 2 * sc + 4, cy - o.comp.ybar * sc, 'c');
    sh.text(cx - o.C.h / 2 * sc - 9, cy - o.comp.ybar * sc + 1, 'N.A. ' + f0(o.comp.ybar), 1.9, 'end');
    sh.text(cx, cy + 14, 'SECTION A-A', 2.6, 'middle', 'tb');
    sh.weld(cx + o.C.h / 2 * sc - 2, cy - o.I.h * sc, cx + o.C.h / 2 * sc + 20, cy - o.I.h * sc + 18, o.weldS + ' ⊿ both toes');
    // stiffener & seat detail
    var st = o.stiff, bx = 40, by = 140;
    sh.text(bx, by, 'S1 – BEARING STIFFENER (4 nos)', 2.3, 'start', 'tb');
    var s2 = Math.min(50 / st.h, 30 / st.b); sh.rect(bx, by + 4, st.b * s2, st.h * s2, 'm', '#d9f0dc');
    sh.dim(bx, by + 4 + st.h * s2, bx + st.b * s2, by + 4 + st.h * s2, -4, f0(st.b)); sh.dim(bx + st.b * s2, by + 4, bx + st.b * s2, by + 4 + st.h * s2, -4, f0(st.h));
    sh.text(bx, by + st.h * s2 + 14, 'PL' + st.t + ' × ' + st.b + ' × ' + st.h + ', 15×15 corner snipes, 6 ⊿ to web', 2);
    var p1 = o.bom.filter(function (r) { return r.mark === 'P1'; })[0];
    sh.text(bx + 80, by, 'P1 – SEAT PLATE (2 nos)', 2.3, 'start', 'tb'); sh.rect(bx + 80, by + 4, 45, 22, 'm', '#d9f0dc');
    [[8, 6], [37, 6], [8, 16], [37, 16]].forEach(function (q) { sh.circ(bx + 80 + q[0], by + 4 + q[1], 1.6, 'm'); });
    sh.text(bx + 80, by + 32, 'PL20 × ' + p1.B + ' × 300, 4 slotted holes 22×40 (M20)', 2);
    DR.notes(sh, 20, 218, notes(o));
    return sh;
  }
  function sheetCalc(o) {
    var sh = hdr(o, o.inp.mark + '-02', 'Gantry girder – stage-wise design', 'IS 800:2007 / IS 875 (PART 2) DESIGN CALCULATION'), y = 24, col = 0;
    o.stages.forEach(function (st) {
      var rows = st.rows.map(function (r) { return [r[0], r[1]]; }).concat((st.checks || []).map(function (c) { return ['CHECK ' + c.name + ' (' + c.clause + ')', c.ratio.toFixed(2) + (c.ratio <= 1 ? '  OK' : '  FAIL')]; }));
      var hgt = 3.6 * (rows.length + 1) + 6;
      if (y + hgt > 222) { y = 24; col++; }
      var x = 20 + col * 200;
      sh.text(x, y + 3, 'STAGE ' + st.n + ' – ' + st.title.toUpperCase() + '   [' + st.clause + ']', 2.2, 'start', 'tb');
      sh.table(x, y + 5, [{ h: 'Item', w: 120 }, { h: 'Value', w: 70 }], rows, 3.6);
      y += hgt + 2;
    });
    sh.text(20, 232, 'RESULT: max utilisation ' + o.util.toFixed(2) + (o.allPass ? ' – SECTION ADEQUATE' : ' – REVISE SECTION'), 3, 'start', 'tb');
    return sh;
  }
  function sheetBOM(o) {
    var g = o.inp, sh = hdr(o, g.mark + '-03', 'Gantry girder – BOM & single parts', 'BILL OF MATERIALS (per girder), SINGLE-PART CUT LIST');
    var rows = o.bom.map(function (r) { return [r.mark, r.desc, r.profile, r.qty, r.L, r.B, r.unit.toFixed(2), r.wt.toFixed(1), (r.wt * g.qty).toFixed(1)]; });
    rows.push(['', 'TOTAL per girder (incl. rail)', '', '', '', '', '', o.summary.steel.toFixed(1), o.summary.total.toFixed(1)]);
    sh.text(20, 24, 'BILL OF MATERIALS – ' + g.mark + ' (No. off ' + g.qty + ')', 2.6, 'start', 'tb');
    sh.table(20, 27, [{ h: 'Mark', w: 14 }, { h: 'Description', w: 80 }, { h: 'Profile', w: 40 }, { h: 'Qty', w: 10 }, { h: 'L mm', w: 16 }, { h: 'B mm', w: 16 }, { h: 'kg/ea', w: 18 }, { h: 'kg', w: 18 }, { h: 'kg all', w: 20 }], rows, 4.2);
    var y = 70;
    [['G1', o.I.name, g.L, '#c9d6ea'], ['G2', o.C.name, g.L, '#f3e7c9']].forEach(function (p) { sh.text(20, y, p[0] + ' – ' + p[1] + ', SQUARE CUT', 2.3, 'start', 'tb'); sh.rect(20, y + 3, 200, 8, 'm', p[3]); sh.dim(20, y + 11, 220, y + 11, -4, 'CUT ' + p[2]); y += 26; });
    DR.notes(sh, 20, 200, notes(o));
    return sh;
  }
  function sheets(o) { return [sheetGA(o), sheetCalc(o), sheetBOM(o)]; }

  function segments3d(o) {
    var L = o.inp.L, segs = [], I = o.I, C = o.C;
    function prism(pts, x0, x1, c) { for (var i = 0; i < pts.length; i++) { var a = pts[i], b = pts[(i + 1) % pts.length]; segs.push({ a: [x0, a[0], a[1]], b: [x0, b[0], b[1]], c: c }, { a: [x1, a[0], a[1]], b: [x1, b[0], b[1]], c: c }); if (i % 2 === 0) segs.push({ a: [x0, a[0], a[1]], b: [x1, a[0], a[1]], c: c, w: 1.2 }); } }
    var cols = { member: '#5aa9ff', plate: '#e8c46a', rail: '#ff9e9e' };
    sectionShapes(o).forEach(function (s) { if (s.layer === 'stiff') { prism(s.pts, 150, 150 + o.stiff.t, '#8fe39a'); prism(s.pts, L - 150 - o.stiff.t, L - 150, '#8fe39a'); } else prism(s.pts, 0, L, cols[s.layer]); });
    return segs;
  }
  var api = { model: model, cadSVG: cadSVG, sheets: sheets, segments3d: segments3d, sectionShapes: sectionShapes };
  if (node) module.exports = api; else root.GantryDraw = api;
})(this);
