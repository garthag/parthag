/* Built-up column drawings: model geometry (mm) for the CAD view and A3
 * sheets – front elevation (lacing face), side elevation (solid face),
 * plan sections A-A (top), B-B (middle), C-C (bottom), details, stage-wise
 * IS 800 design sheet, BOM, plus 3D segments.
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var DR = node ? require('./drawings.js') : root.Drawings;
  function f0(x) { return Math.round(x); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  /* component outline in plan (mm), centred on built-up centroid */
  function planShapes(o) {
    var g = o.inp, c = o.comp, Sp = o.S, out = [];
    function chan(xBack, dir) { // dir +1: flanges to +x
      var h = c.h, b = c.b, tf = c.tf, tw = c.tw, x0 = xBack, x1 = xBack + dir * b, xw = xBack + dir * tw;
      out.push([[x0, -h / 2], [x1, -h / 2], [x1, -h / 2 + tf], [xw, -h / 2 + tf], [xw, h / 2 - tf], [x1, h / 2 - tf], [x1, h / 2], [x0, h / 2]]);
    }
    function ish(xc) { var h = c.h, b = c.b, tf = c.tf, tw = c.tw; out.push([[xc - b / 2, -h / 2], [xc + b / 2, -h / 2], [xc + b / 2, -h / 2 + tf], [xc + tw / 2, -h / 2 + tf], [xc + tw / 2, h / 2 - tf], [xc + b / 2, h / 2 - tf], [xc + b / 2, h / 2], [xc - b / 2, h / 2], [xc - b / 2, h / 2 - tf], [xc - tw / 2, h / 2 - tf], [xc - tw / 2, -h / 2 + tf], [xc - b / 2, -h / 2 + tf]]); }
    function ang(cx, cy, sx, sy) { var b = c.b, t = c.t; out.push([[cx, cy], [cx + sx * b, cy], [cx + sx * b, cy + sy * t], [cx + sx * t, cy + sy * t], [cx + sx * t, cy + sy * b], [cx, cy + sy * b]]); }
    if (g.type === 'SINGLE') { if (c.type === 'I') ish(0); else out.push([[-c.b / 2, -c.h / 2], [c.b / 2, -c.h / 2], [c.b / 2, c.h / 2], [-c.b / 2, c.h / 2]]); }
    else if (g.type === 'CH_BB') { chan(-Sp / 2, -1); chan(Sp / 2, 1); }
    else if (g.type === 'CH_FF') { chan(-Sp / 2, 1); chan(Sp / 2, -1); }
    else if (g.type === 'I_TWIN') { ish(-Sp / 2); ish(Sp / 2); }
    else { var a = Sp / 2; ang(-a, -a, 1, 1); ang(a, -a, -1, 1); ang(a, a, -1, -1); ang(-a, a, 1, -1); }
    return out;
  }
  /* x-extents of the components as seen in the front (lacing-face) view */
  function frontBands(o) {
    var g = o.inp, c = o.comp, Sp = o.S;
    if (g.type === 'SINGLE') return [[-c.b / 2, c.b / 2]];
    if (g.type === 'CH_BB') return [[-Sp / 2 - c.b, -Sp / 2], [Sp / 2, Sp / 2 + c.b]];
    if (g.type === 'CH_FF') return [[-Sp / 2, -Sp / 2 + c.b], [Sp / 2 - c.b, Sp / 2]];
    if (g.type === 'I_TWIN') return [[-Sp / 2 - c.b / 2, -Sp / 2 + c.b / 2], [Sp / 2 - c.b / 2, Sp / 2 + c.b / 2]];
    return [[-Sp / 2, -Sp / 2 + c.b], [Sp / 2 - c.b, Sp / 2]];
  }
  /* lacing / batten positions along the height */
  function connPositions(o) {
    var g = o.inp, L = g.L, bp = o.base, list = [];
    if (o.lace) {
      var y0 = bp.t + o.lace.tie.D, y1 = L - bp.cap.t - o.lace.tie.D, half = o.lace.L0 / 2, n = Math.max(1, Math.round((y1 - y0) / half)), step = (y1 - y0) / n;
      for (var k = 0; k < n; k++) {
        var ya = y0 + k * step, yb = ya + step;
        list.push({ a: [k % 2 ? 1 : -1, ya], b: [k % 2 ? -1 : 1, yb] });
        if (g.system === 'LACE_D') list.push({ a: [k % 2 ? -1 : 1, ya], b: [k % 2 ? 1 : -1, yb] });
      }
      o.lacePitch = step;
    }
    return list;
  }
  function battenPositions(o) {
    if (!o.batt) return [];
    var g = o.inp, b = o.batt, bp = o.base, res = [];
    var y0 = bp.t, y1 = g.L - bp.cap.t;
    res.push({ y: y0, d: b.dEnd, end: true });
    var n = b.n - 2, span = (y1 - y0 - 2 * b.dEnd);
    for (var i = 1; i <= n; i++) res.push({ y: y0 + b.dEnd + span * i / (n + 1) - b.d / 2, d: b.d });
    res.push({ y: y1 - b.dEnd, d: b.dEnd, end: true });
    return res;
  }

  function model(o) {
    var g = o.inp, c = o.comp, P = o.props, L = g.L, bp = o.base, M = { polys: [], lines: [], snaps: [], labels: [] };
    function poly(pts, layer, info) { M.polys.push({ pts: pts, layer: layer, info: info }); pts.forEach(function (p) { M.snaps.push(p); }); }
    var W = P.W, H = P.H, gap = 900;
    // ---- front elevation (origin x = 0 at centroid) ----
    var bands = frontBands(o), yb = bp.t, yt = L - bp.cap.t;
    poly([[-bp.B / 2, 0], [bp.B / 2, 0], [bp.B / 2, bp.t], [-bp.B / 2, bp.t]], 'plate', 'BP1 base plate ' + bp.L + '×' + bp.B + '×' + bp.t);
    poly([[-bp.cap.B / 2, yt], [bp.cap.B / 2, yt], [bp.cap.B / 2, L], [-bp.cap.B / 2, L]], 'plate', 'CP1 cap plate ' + bp.cap.L + '×' + bp.cap.B + '×' + bp.cap.t);
    bands.forEach(function (bd, i) { poly([[bd[0], yb], [bd[1], yb], [bd[1], yt], [bd[0], yt]], 'member', 'M1 ' + c.name + ' – length ' + f0(o.Lc) + ' mm'); });
    if (o.lace) {
      var ag = o.lace.ag / 2, w = o.lace.sec.b / 2;
      [[yb, yb + o.lace.tie.D], [yt - o.lace.tie.D, yt]].forEach(function (y) { poly([[-W / 2, y[0]], [W / 2, y[0]], [W / 2, y[1]], [-W / 2, y[1]]], 'plate', 'TP1 end tie plate ' + o.lace.tie.D + '×' + o.lace.tie.W + '×' + o.lace.tie.T); });
      connPositions(o).forEach(function (l) {
        var A = [l.a[0] * ag, l.a[1]], B = [l.b[0] * ag, l.b[1]], len = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / len, uy = (B[1] - A[1]) / len, nx = -uy, ny = ux;
        var cut = o.lace.cut, mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, p1 = [mx - ux * cut / 2, my - uy * cut / 2], p2 = [mx + ux * cut / 2, my + uy * cut / 2];
        poly([[p1[0] + nx * w, p1[1] + ny * w], [p2[0] + nx * w, p2[1] + ny * w], [p2[0] - nx * w, p2[1] - ny * w], [p1[0] - nx * w, p1[1] - ny * w]], 'lacing', 'LA1 ' + o.lace.sec.name + ' cut ' + o.lace.cut + ' mm · F = ' + o.lace.F.toFixed(1) + ' kN · weld ' + o.lace.s + ' mm heel ' + o.lace.heel + '/toe ' + o.lace.toe);
        M.lines.push({ a: A, b: B, layer: 'workline' });
        [[p1, 1], [p2, -1]].forEach(function (e) { M.lines.push({ a: [e[0][0] + nx * w, e[0][1] + ny * w], b: [e[0][0] + nx * w + e[1] * ux * o.lace.heel, e[0][1] + ny * w + e[1] * uy * o.lace.heel], layer: 'weld' }); });
      });
    }
    battenPositions(o).forEach(function (bt) { poly([[-W / 2, bt.y], [W / 2, bt.y], [W / 2, bt.y + bt.d], [-W / 2, bt.y + bt.d]], 'plate', (bt.end ? 'BT2 end' : 'BT1 intermediate') + ' batten ' + bt.d + '×' + o.batt.w + '×' + o.batt.t); });
    M.labels.push({ x: 0, y: L + 250, t: 'FRONT ELEVATION (' + (o.batt ? 'batten' : 'lacing') + ' face)' });
    // ---- side elevation ----
    var xs = W / 2 + gap + H / 2;
    poly([[xs - bp.L / 2, 0], [xs + bp.L / 2, 0], [xs + bp.L / 2, bp.t], [xs - bp.L / 2, bp.t]], 'plate', 'BP1 base plate');
    poly([[xs - bp.cap.L / 2, yt], [xs + bp.cap.L / 2, yt], [xs + bp.cap.L / 2, L], [xs - bp.cap.L / 2, L]], 'plate', 'CP1 cap plate');
    poly([[xs - H / 2, yb], [xs + H / 2, yb], [xs + H / 2, yt], [xs - H / 2, yt]], 'member', 'M1 ' + c.name + ' (side / solid face)');
    if (g.type !== 'ANG4' && g.type !== 'SINGLE') { M.lines.push({ a: [xs - H / 2 + c.tf, yb], b: [xs - H / 2 + c.tf, yt], layer: 'hidden' }, { a: [xs + H / 2 - c.tf, yb], b: [xs + H / 2 - c.tf, yt], layer: 'hidden' }); }
    if (o.lace) [[yb, o.lace.tie.D], [yt - o.lace.tie.D, o.lace.tie.D]].forEach(function (y) { poly([[xs - H / 2 - o.lace.tie.T, y[0]], [xs - H / 2, y[0]], [xs - H / 2, y[0] + y[1]], [xs - H / 2 - o.lace.tie.T, y[0] + y[1]]], 'plate', 'TP1 (edge view)'); });
    battenPositions(o).forEach(function (bt) { poly([[xs - H / 2 - o.batt.t, bt.y], [xs - H / 2, bt.y], [xs - H / 2, bt.y + bt.d], [xs - H / 2 - o.batt.t, bt.y + bt.d]], 'plate', 'batten (edge view)'); });
    M.labels.push({ x: xs, y: L + 250, t: 'SIDE ELEVATION' });
    // ---- plan section B-B at mid height (true size) ----
    var xp = xs + H / 2 + gap + W / 2, yp = L / 2;
    planShapes(o).forEach(function (sh) { poly(sh.map(function (q) { return [xp + q[0], yp + q[1]]; }), 'member', 'Section B-B: ' + (P.n > 1 ? P.n + ' × ' : '') + c.name); });
    if (o.lace || o.batt) [-1, 1].forEach(function (s2) { var y = yp + s2 * (H / 2 + 4); M.lines.push({ a: [xp - W / 2, y], b: [xp + W / 2, y], layer: 'lacing' }); });
    M.labels.push({ x: xp, y: yp + H / 2 + 220, t: 'SECTION B-B (plan, true size)' });
    M.bbox = [-Math.max(W, bp.B) / 2 - 400, -300, xp + W / 2 + 400, L + 500];
    M.views = { xs: xs, xp: xp, yp: yp };
    return M;
  }

  function cadSVG(o, layers) {
    var M = model(o), b = M.bbox, vb = [b[0], -b[3], b[2] - b[0], b[3] - b[1]];
    var col = { member: ['#2a3a52', '#9fc3ff'], plate: ['#4a3d22', '#e8c46a'], lacing: ['#253348', '#7fb2ff'] };
    var s = ['<svg xmlns="http://www.w3.org/2000/svg" class="cad" viewBox="' + vb.join(' ') + '" preserveAspectRatio="xMidYMid meet"><style>.lyr-hidden{display:none}.cad text{font-family:Arial,sans-serif}</style>'];
    s.push('<rect x="' + (vb[0] - 1e5) + '" y="' + (vb[1] - 1e5) + '" width="' + (vb[2] + 2e5) + '" height="' + (vb[3] + 2e5) + '" fill="#10151d"/><g transform="scale(1,-1)">');
    var grp = { member: [], plate: [], lacing: [], weld: [], workline: [], hidden: [] };
    M.polys.forEach(function (p) { var c2 = col[p.layer]; grp[p.layer].push('<polygon class="ent" data-info="' + esc(p.info || '') + '" points="' + p.pts.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ') + '" fill="' + c2[0] + '" stroke="' + c2[1] + '" stroke-width="3"/>'); });
    M.lines.forEach(function (l) { var st = l.layer === 'weld' ? 'stroke="#ff8a3d" stroke-width="9"' : l.layer === 'workline' ? 'stroke="#d65db1" stroke-width="2" stroke-dasharray="40 15 6 15"' : l.layer === 'lacing' ? 'stroke="#7fb2ff" stroke-width="8"' : 'stroke="#6d7b91" stroke-width="2" stroke-dasharray="20 12"'; grp[l.layer].push('<line x1="' + l.a[0].toFixed(1) + '" y1="' + l.a[1].toFixed(1) + '" x2="' + l.b[0].toFixed(1) + '" y2="' + l.b[1].toFixed(1) + '" ' + st + '/>'); });
    ['member', 'plate', 'hidden', 'lacing', 'weld', 'workline'].forEach(function (k) { s.push('<g class="lyr' + (layers && layers[k] === false ? ' lyr-hidden' : '') + '" data-lyr="' + k + '">' + grp[k].join('') + '</g>'); });
    s.push('</g>');
    var th = Math.max(60, o.inp.L / 70);
    s.push('<g class="lyr' + (layers && layers.text === false ? ' lyr-hidden' : '') + '" data-lyr="text" fill="#e8eef7" font-size="' + th + '">' + M.labels.map(function (l) { return '<text x="' + l.x + '" y="' + (-l.y) + '" text-anchor="middle">' + esc(l.t) + '</text>'; }).join('') + '</g>');
    var P = o.props, dx = -Math.max(P.W, o.base.B) / 2 - 200;
    s.push('<g class="lyr" data-lyr="dim" stroke="#4fc3f7" fill="#4fc3f7" font-size="' + th + '"><line x1="' + dx + '" y1="0" x2="' + dx + '" y2="' + (-o.inp.L) + '" stroke-width="4"/><text x="' + (dx - th * 0.4) + '" y="' + (-o.inp.L / 2) + '" text-anchor="middle" stroke="none" transform="rotate(-90 ' + (dx - th * 0.4) + ' ' + (-o.inp.L / 2) + ')">L = ' + o.inp.L + '</text>' +
      '<line x1="' + (-P.W / 2) + '" y1="' + (th * 1.2) + '" x2="' + (P.W / 2) + '" y2="' + (th * 1.2) + '" stroke-width="4"/><text x="0" y="' + (th * 2.4) + '" text-anchor="middle" stroke="none">' + f0(P.W) + '</text></g>');
    s.push('<g id="cadOverlay"></g></svg>');
    return { svg: s.join(''), model: { snaps: M.snaps.map(function (p) { return p; }) }, viewBox: vb };
  }

  /* ---------------- sheets ---------------- */
  function hdr(o, no, title, sub) { var sh = new DR.Sheet({ inp: { projectName: o.inp.title + ' – ' + o.inp.mark, jobNo: o.inp.mark } }, no, title, sub); sh.frame(); return sh; }
  function fit(box, x0, y0, x1, y1) { var s = Math.min(box.w / (x1 - x0), box.h / (y1 - y0)), ox = box.x + (box.w - (x1 - x0) * s) / 2, oy = box.y + (box.h - (y1 - y0) * s) / 2; return { X: function (x) { return ox + (x - x0) * s; }, Y: function (y) { return oy + (y1 - y) * s; }, s: s }; }
  function drawPolys(sh, M, v, filter, xoff) {
    M.polys.forEach(function (p) { if (filter && !filter(p)) return; sh.pl(p.pts.map(function (q) { return [v.X(q[0] - (xoff || 0)), v.Y(q[1])]; }), p.layer === 'plate' ? 't' : 'm', true, p.layer === 'plate' ? '#f3e7c9' : p.layer === 'lacing' ? '#dde4ee' : '#c9d6ea'); });
  }
  function section(sh, o, cx, cy, sc, title, withBase) {
    var P = o.props;
    if (withBase) sh.rect(cx - o.base.B / 2 * sc, cy - o.base.L / 2 * sc, o.base.B * sc, o.base.L * sc, 't', '#f6f1e2');
    planShapes(o).forEach(function (s) { sh.pl(s.map(function (q) { return [cx + q[0] * sc, cy - q[1] * sc]; }), 'm', true, '#c9d6ea'); });
    if (o.lace || o.batt) [-1, 1].forEach(function (s2) { var y = cy - s2 * (P.H / 2 + 6) * sc; sh.line(cx - P.W / 2 * sc, y, cx + P.W / 2 * sc, y, o.batt ? 'b' : 'r'); });
    if (withBase) { [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) { sh.circ(cx + q[0] * (o.base.B / 2 - 40) * sc, cy + q[1] * (o.base.L / 2 - 40) * sc, Math.max((o.base.d + 6) * sc / 2, 0.6), 'm'); }); }
    sh.text(cx, cy - Math.max(P.H, withBase ? o.base.L : 0) / 2 * sc - 4, title, 2.3, 'middle', 'tb');
    sh.dim(cx - P.W / 2 * sc, cy + P.H / 2 * sc + 3, cx + P.W / 2 * sc, cy + P.H / 2 * sc + 3, -2.5, f0(P.W), 0, o.inp.type === 'SINGLE' ? null : { k: 'W', v: P.W, dS: P.W - o.S, t: 'Overall width of the built-up column' });
    if (o.inp.type !== 'SINGLE') sh.text(cx, cy + P.H / 2 * sc + 11, 'S = ' + o.S + (o.inp.type === 'CH_BB' ? ' (back-to-back gap)' : o.inp.type === 'CH_FF' ? ' (face-to-face, overall)' : o.inp.type === 'I_TWIN' ? ' (c/c)' : ' (box)'), 1.9, 'middle');
  }
  function notes(o) {
    return ['All dimensions in mm. Steel IS 2062 ' + o.inp.grade + '; sections IS 808. Do not scale.',
      'Built-up member to IS 800 cl 7.6 (lacing) / 7.7 (battens); lacing & battens on both faces.',
      'Welding IS 816 / IS 9595, E7018 electrodes; fillet sizes per weld schedule. Mill column ends for bearing (cl 7.4.3).',
      'Fabrication tolerance IS 7215; erection IS 12843; grout 25–40 mm under base plate.'];
  }
  function sheetGA(o) {
    var g = o.inp, M = model(o), sh = hdr(o, g.mark + '-01', 'Column general arrangement', 'BUILT-UP COLUMN ' + g.mark + ' – ' + (o.props.n > 1 ? o.props.n + ' × ' : '') + o.comp.name + ' – ' + ({ LACE_S: 'SINGLE LACED', LACE_D: 'DOUBLE LACED', BATTEN: 'BATTENED' }[g.system] || '') + ' – L = ' + g.L);
    var P = o.props, xs = M.views.xs;
    var vf = fit({ x: 25, y: 26, w: 115, h: 180 }, -Math.max(P.W, o.base.B) / 2 - 150, -100, Math.max(P.W, o.base.B) / 2 + 150, g.L + 150);
    drawPolys(sh, M, vf, function (p) { var xs0 = p.pts[0][0]; return xs0 < M.views.xs - P.H; });
    M.lines.forEach(function (l) { if (l.a[0] > xs - P.H) return; if (l.layer === 'weld') sh.line(vf.X(l.a[0]), vf.Y(l.a[1]), vf.X(l.b[0]), vf.Y(l.b[1]), 'r'); });
    sh.text(vf.X(0), 24, 'FRONT ELEVATION (' + (o.batt ? 'BATTEN' : o.lace ? 'LACING' : 'FLANGE') + ' FACE)', 2.3, 'middle', 'tb');
    sh.dim(vf.X(-Math.max(P.W, o.base.B) / 2 - 80), vf.Y(0), vf.X(-Math.max(P.W, o.base.B) / 2 - 80), vf.Y(g.L), 4, 'L = ' + g.L, 0, { k: 'L', v: g.L, t: 'Column length' });
    if (o.lace) { sh.dim(vf.X(P.W / 2 + 60), vf.Y(o.base.t + o.lace.tie.D), vf.X(P.W / 2 + 60), vf.Y(o.base.t + o.lace.tie.D + o.lacePitch), -4, f0(o.lacePitch)); sh.text(vf.X(P.W / 2 + 90), vf.Y(g.L * 0.55), 'LACING ' + o.lace.sec.name + ' @ ' + f0(o.lacePitch) + ', θ = ' + g.theta + '°', 2, 'start', 'tb', -90); }
    if (o.batt) sh.text(vf.X(P.W / 2 + 90), vf.Y(g.L * 0.55), 'BATTENS PL ' + o.batt.t + ' @ ' + o.batt.C + ' c/c', 2, 'start', 'tb', -90);
    // side elevation
    var vs = fit({ x: 145, y: 26, w: 85, h: 180 }, xs - Math.max(P.H, o.base.L) / 2 - 150, -100, xs + Math.max(P.H, o.base.L) / 2 + 150, g.L + 150);
    drawPolys(sh, M, vs, function (p) { var x0 = p.pts[0][0]; return x0 > xs - P.H - 300 && x0 < M.views.xp - P.W; });
    sh.text(vs.X(xs), 24, 'SIDE ELEVATION', 2.3, 'middle', 'tb');
    sh.dim(vs.X(xs - P.H / 2), vs.Y(-60), vs.X(xs + P.H / 2), vs.Y(-60), -3, f0(P.H));
    // sections A-A, B-B, C-C
    var sc = Math.min(40 / Math.max(P.W, o.base.B), 40 / Math.max(P.H, o.base.L), 0.25);
    section(sh, o, 280, 50, sc, 'SECTION A-A (TOP, at cap)', false);
    section(sh, o, 280, 110, sc, 'SECTION B-B (MIDDLE)', false);
    section(sh, o, 280, 172, sc, 'SECTION C-C (BOTTOM, base plate)', true);
    // cut marks on elevations
    [[g.L - 400, 'A'], [g.L / 2, 'B'], [350, 'C']].forEach(function (q) { var y = vf.Y(q[0]); sh.line(vf.X(-P.W / 2 - 60), y, vf.X(-P.W / 2 - 20), y, 'b'); sh.line(vf.X(P.W / 2 + 20), y, vf.X(P.W / 2 + 60), y, 'b'); sh.text(vf.X(-P.W / 2 - 70), y + 1, q[1], 2.4, 'end', 'tb'); sh.text(vf.X(P.W / 2 + 70), y + 1, q[1], 2.4, 'start', 'tb'); });
    // summary
    var rows = o.stages.filter(function (s) { return s.checks; }).map(function (s) { return [s.n + '. ' + s.title, s.clause.slice(0, 26), s.util.toFixed(2), s.util <= 1 ? 'OK' : 'FAIL']; });
    sh.text(320, 30, 'DESIGN SUMMARY – P = ' + g.P + ' kN' + (g.Mx ? ', Mx = ' + g.Mx : '') + (g.My ? ', My = ' + g.My : ''), 2.2, 'start', 'tb');
    sh.table(320, 32, [{ h: 'Stage', w: 54 }, { h: 'Util', w: 12 }, { h: '', w: 10 }], rows.map(function (r) { return [r[0].slice(0, 32), r[2], r[3]]; }), 3.8);
    DR.notes(sh, 20, 228, notes(o));
    return sh;
  }
  function sheetCalc(o) {
    var g = o.inp, sh = hdr(o, g.mark + '-02', 'Stage-wise design (IS 800)', 'STAGE-WISE DESIGN CALCULATION – IS 800:2007 SECTION 7 (BUILT-UP COMPRESSION MEMBER)');
    var y = 24, col = 0;
    o.stages.forEach(function (st) {
      var rows = st.rows.map(function (r) { return [r[0], String(r[1])]; });
      (st.checks || []).forEach(function (c) { rows.push(['✓ ' + c.name + ' (' + c.clause + ')', (c.demand !== undefined && c.demand !== null ? Number(c.demand).toFixed(1) + ' / ' + Number(c.capacity).toFixed(1) + '  → ' : '') + c.ratio.toFixed(2) + (c.ratio <= 1 ? ' OK' : ' FAIL')]); });
      var hgt = 3.6 * (rows.length + 1) + 6;
      if (y + hgt > 222) { y = 24; col++; }
      var x = 20 + col * 200;
      sh.text(x, y + 3, 'STAGE ' + st.n + ' – ' + st.title.toUpperCase() + '   [' + st.clause + ']', 2.2, 'start', 'tb');
      sh.table(x, y + 5, [{ h: 'Item', w: 112 }, { h: 'Value', w: 78 }], rows, 3.6);
      y += hgt + 2;
    });
    return sh;
  }
  function sheetDetails(o) {
    var g = o.inp, sh = hdr(o, g.mark + '-03', 'Details, BOM & single parts', 'DETAILS – ' + (o.lace ? 'LACING JOINT' : o.batt ? 'BATTEN' : 'BASE') + ', BASE / CAP PLATES, BILL OF MATERIALS');
    var M = model(o), P = o.props;
    // detail of connection region (front view, enlarged)
    var y0 = o.lace ? o.base.t + o.lace.tie.D - 100 : o.batt ? o.base.t + o.batt.dEnd + (o.batt.C) - 200 : 0;
    var span = o.lace ? o.lacePitch * 2.2 + 200 : 900;
    var v = fit({ x: 25, y: 28, w: 120, h: 95 }, -P.W / 2 - 120, y0, P.W / 2 + 120, y0 + span);
    sh.rect(25, 28, 120, 95, 't');
    M.polys.forEach(function (p) {
      if (p.pts[0][0] > M.views.xs - P.H - 300) return;
      var pts = p.pts.map(function (q) { return [Math.max(-P.W / 2 - 120, Math.min(P.W / 2 + 120, q[0])), Math.max(y0, Math.min(y0 + span, q[1]))]; });
      sh.pl(pts.map(function (q) { return [v.X(q[0]), v.Y(q[1])]; }), p.layer === 'plate' ? 't' : 'm', true, p.layer === 'plate' ? '#f3e7c9' : p.layer === 'lacing' ? '#dde4ee' : '#c9d6ea');
    });
    M.lines.forEach(function (l) { if (l.layer !== 'weld' || l.a[0] > M.views.xs - P.H) return; if (l.a[1] < y0 || l.a[1] > y0 + span) return; sh.line(v.X(l.a[0]), v.Y(l.a[1]), v.X(l.b[0]), v.Y(l.b[1]), 'r'); });
    sh.text(28, 33, 'DETAIL D1 – ' + (o.lace ? 'LACING TO COMPONENT FLANGE' : o.batt ? 'BATTEN TO COMPONENT' : 'COLUMN SHAFT'), 2.2, 'start', 'tb');
    if (o.lace) sh.weld(v.X(0), v.Y(y0 + span * 0.5), 120, 112, o.lace.s + ' ⊿ HEEL ' + o.lace.heel + ' / TOE ' + o.lace.toe + ' each end');
    if (o.batt) sh.text(28, 118, 'Batten PL ' + o.batt.d + '×' + o.batt.w + '×' + o.batt.t + ', lap ' + o.batt.lap + ', fillet ' + o.batt.s + ' mm all round lap', 2);
    // base plate detail
    var b = o.base, sc = Math.min(60 / b.B, 60 / b.L, 0.2), cx = 200, cy = 75;
    sh.rect(cx - b.B / 2 * sc, cy - b.L / 2 * sc, b.B * sc, b.L * sc, 'b', '#f3f5f9');
    planShapes(o).forEach(function (s) { sh.pl(s.map(function (q) { return [cx + q[0] * sc, cy - q[1] * sc]; }), 'h', true); });
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) { sh.circ(cx + q[0] * (b.B / 2 - 40) * sc, cy + q[1] * (b.L / 2 - 40) * sc, Math.max((b.d + 6) * sc / 2, 0.6), 'm'); });
    sh.dim(cx - b.B / 2 * sc, cy + b.L / 2 * sc, cx + b.B / 2 * sc, cy + b.L / 2 * sc, -3, f0(b.B)); sh.dim(cx + b.B / 2 * sc, cy - b.L / 2 * sc, cx + b.B / 2 * sc, cy + b.L / 2 * sc, -3, f0(b.L));
    sh.text(cx, cy - b.L / 2 * sc - 4, 'BP1 – BASE PLATE ' + b.L + '×' + b.B + '×' + b.t + ', 4 HOLES ' + (b.d + 6) + 'φ', 2.2, 'middle', 'tb');
    sh.text(cx, cy + b.L / 2 * sc + 10, 'CP1 – cap plate ' + b.cap.L + '×' + b.cap.B + '×' + b.cap.t + '; column ends milled for full bearing', 1.9, 'middle');
    // BOM
    var rows = o.bom.map(function (r) { return [r.mark, r.desc, r.profile, r.qty, r.L, r.B, r.unit.toFixed(2), r.wt.toFixed(1)]; });
    rows.push(['', 'TOTAL per column', '', '', '', '', '', o.summary.steel.toFixed(1)]);
    sh.text(20, 136, 'BILL OF MATERIALS – ' + g.mark + ' (No. off ' + g.qty + ', total ' + o.summary.total.toFixed(0) + ' kg)', 2.4, 'start', 'tb');
    sh.table(20, 138, [{ h: 'Mark', w: 14 }, { h: 'Description', w: 62 }, { h: 'Profile', w: 30 }, { h: 'Qty', w: 10 }, { h: 'L mm', w: 16 }, { h: 'B mm', w: 14 }, { h: 'kg/ea', w: 16 }, { h: 'kg', w: 16 }], rows, 4.0);
    if (o.lace) {
      sh.text(270, 30, 'LA1 – LACING ANGLE (single part)', 2.3, 'start', 'tb');
      sh.rect(270, 38, 100, 6, 'm', '#dde4ee'); sh.dim(270, 44, 370, 44, -4, 'CUT ' + o.lace.cut);
      sh.text(270, 56, o.lace.sec.name + ', qty ' + o.lace.n + ', square cut both ends, θ = ' + g.theta + '°', 2);
    }
    DR.notes(sh, 20, 222, notes(o));
    return sh;
  }
  function sheets(o) { return [sheetGA(o), sheetCalc(o), sheetDetails(o)]; }

  function segments3d(o) {
    var g = o.inp, P = o.props, L = g.L, segs = [];
    function box(x0, x1, z0, z1, y0, y1, c) {
      var pts = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
      for (var i = 0; i < 4; i++) { var a = pts[i], b = pts[(i + 1) % 4]; segs.push({ a: [a[0], y0, a[1]], b: [b[0], y0, b[1]], c: c }, { a: [a[0], y1, a[1]], b: [b[0], y1, b[1]], c: c }, { a: [a[0], y0, a[1]], b: [a[0], y1, a[1]], c: c, w: 1.6 }); }
    }
    frontBands(o).forEach(function (bd) { box(bd[0], bd[1], -P.H / 2, P.H / 2, o.base.t, L - o.base.cap.t, '#5aa9ff'); });
    box(-o.base.B / 2, o.base.B / 2, -o.base.L / 2, o.base.L / 2, 0, o.base.t, '#e8c46a');
    box(-o.base.cap.B / 2, o.base.cap.B / 2, -o.base.cap.L / 2, o.base.cap.L / 2, L - o.base.cap.t, L, '#e8c46a');
    if (o.lace) { var ag = o.lace.ag / 2; connPositions(o).forEach(function (l) { [P.H / 2 + 5, -P.H / 2 - 5].forEach(function (z) { segs.push({ a: [l.a[0] * ag, l.a[1], z], b: [l.b[0] * ag, l.b[1], z], c: '#ffb347', w: 2 }); }); }); }
    battenPositions(o).forEach(function (bt) { [P.H / 2 + 5, -P.H / 2 - 5].forEach(function (z) { segs.push({ a: [-P.W / 2, bt.y, z], b: [P.W / 2, bt.y, z], c: '#ffb347', w: 2 }, { a: [-P.W / 2, bt.y + bt.d, z], b: [P.W / 2, bt.y + bt.d, z], c: '#ffb347', w: 2 }); }); });
    return segs;
  }

  var api = { model: model, cadSVG: cadSVG, sheets: sheets, segments3d: segments3d, planShapes: planShapes };
  if (node) module.exports = api; else root.ColumnDraw = api;
})(this);
