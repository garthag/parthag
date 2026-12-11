/* Girder drawings: model-space geometry (mm) shared by the interactive CAD
 * view and the A3 fabrication sheets (GA, marking plan, joint details, chord
 * set-out, BOM, single parts). Sheets reuse Drawings.Sheet (SVG + DXF).
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var DR = node ? require('./drawings.js') : root.Drawings;
  var S = node ? require('./sections.js') : root.Sections;
  function f0(x) { return Math.round(x); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  /** model geometry in mm: polygons and lines tagged by layer */
  function model(o) {
    var g = o.inp, geo = o.geo, box = g.type === 'BOX';
    var tc = S.get(g.topChord), bc = S.get(g.botChord);
    var hbT = box ? tc.b : tc.h, hbB = box ? bc.b : bc.h;
    var M = { polys: [], lines: [], nodes: [], texts: [], snaps: [], L: g.L, D: g.D, hbT: hbT, hbB: hbB, members: [] };
    function poly(pts, layer, fill, data) { M.polys.push({ pts: pts, layer: layer, fill: fill, data: data }); pts.forEach(function (p) { M.snaps.push(p); }); }
    // chords
    poly([[0, g.D - hbT / 2], [g.L, g.D - hbT / 2], [g.L, g.D + hbT / 2], [0, g.D + hbT / 2]], 'chord', '#c9d6ea', { kind: 'chord', mark: 'TC1', sec: tc.name });
    poly([[0, -hbB / 2], [g.L, -hbB / 2], [g.L, hbB / 2], [0, hbB / 2]], 'chord', '#c9d6ea', { kind: 'chord', mark: 'BC1', sec: bc.name });
    if (!box) { // flange lines for web-vertical chords
      M.lines.push({ a: [0, g.D + hbT / 2 - tc.tf], b: [g.L, g.D + hbT / 2 - tc.tf], layer: 'hidden' }, { a: [0, g.D - hbT / 2 + tc.tf], b: [g.L, g.D - hbT / 2 + tc.tf], layer: 'hidden' });
      M.lines.push({ a: [0, hbB / 2 - bc.tf], b: [g.L, hbB / 2 - bc.tf], layer: 'hidden' }, { a: [0, -hbB / 2 + bc.tf], b: [g.L, -hbB / 2 + bc.tf], layer: 'hidden' });
    }
    // gussets
    (o.gussets || []).forEach(function (gs) { poly(gs.poly.map(function (q) { return [gs.x + q[0], gs.y + q[1]]; }), 'gusset', '#f3e7c9', { kind: 'gusset', mark: gs.mark, t: gs.t, L: gs.L, H: gs.H }); });
    // lacing members (true leg width) + welds
    o.members.forEach(function (x) {
      if (x.role === 'TC' || x.role === 'BC') return;
      var m = o.model.members[x.mi], a = geo.nodes[m.i], b = geo.nodes[m.j];
      var L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, nx = -uy, ny = ux;
      var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, h = x.cut / 2, w = (x.weld ? x.weld.b : 50) / 2;
      var p1 = [mx - ux * h, my - uy * h], p2 = [mx + ux * h, my + uy * h];
      poly([[p1[0] + nx * w, p1[1] + ny * w], [p2[0] + nx * w, p2[1] + ny * w], [p2[0] - nx * w, p2[1] - ny * w], [p1[0] - nx * w, p1[1] - ny * w]], 'lacing', x.role === 'DIA' ? '#dde4ee' : '#e6ecd9',
        { kind: 'lacing', mi: x.mi, mark: x.mark, sec: x.sec.name, cut: x.cut, N: x.N, util: x.res.util, weld: x.weld, angle: x.res.angle });
      M.lines.push({ a: [a.x, a.y], b: [b.x, b.y], layer: 'workline' });
      if (x.weld) [[p1, 1], [p2, -1]].forEach(function (e) {
        var p = e[0], d = e[1];
        M.lines.push({ a: [p[0] + nx * w, p[1] + ny * w], b: [p[0] + nx * w + d * ux * x.weld.heel, p[1] + ny * w + d * uy * x.weld.heel], layer: 'weld' });
        M.lines.push({ a: [p[0] - nx * w, p[1] - ny * w], b: [p[0] - nx * w + d * ux * x.weld.toe, p[1] - ny * w + d * uy * x.weld.toe], layer: 'weld' });
      });
      M.members.push({ mi: x.mi, mark: x.mark, mid: [mx, my], ux: ux, uy: uy });
    });
    geo.nodes.forEach(function (p, i) { M.nodes.push({ x: p.x, y: p.y, i: i }); M.snaps.push([p.x, p.y]); });
    return M;
  }

  /* ---------------- interactive CAD view (model coordinates) ---------------- */
  function cadSVG(o, layers) {
    var M = model(o), L = M.L, D = M.D, pad = Math.max(400, D * 0.6);
    var vb = [-pad, -(D + pad + M.hbT), L + 2 * pad, D + 2 * pad + M.hbT + M.hbB];
    var s = ['<svg xmlns="http://www.w3.org/2000/svg" class="cad" viewBox="' + vb.join(' ') + '" preserveAspectRatio="xMidYMid meet">'];
    s.push('<style>.cad text{font-family:Arial,sans-serif}.lyr-hidden{display:none}</style>');
    s.push('<rect x="' + (vb[0] - 1e5) + '" y="' + (vb[1] - 1e5) + '" width="' + (vb[2] + 2e5) + '" height="' + (vb[3] + 2e5) + '" fill="#10151d"/>');
    // grid every 500 mm
    s.push('<g class="lyr" data-lyr="grid">');
    for (var x = 0; x <= L; x += 500) s.push('<line x1="' + x + '" y1="' + (pad * 0.6) + '" x2="' + x + '" y2="' + (-(D + pad * 0.6)) + '" stroke="#1d2633" stroke-width="' + (x % 1000 ? 2 : 4) + '"/>');
    s.push('</g><g transform="scale(1,-1)">');
    var groups = { chord: [], gusset: [], lacing: [], hidden: [], workline: [], weld: [] };
    M.polys.forEach(function (p, k) {
      var d = p.data || {}, attrs = d.kind === 'lacing' ? ' data-mi="' + d.mi + '"' : (d.kind === 'gusset' ? ' data-gp="' + esc(d.mark) + '"' : ' data-ch="' + esc(d.mark) + '"');
      groups[p.layer].push('<polygon class="ent" points="' + p.pts.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ') + '" fill="' + (p.layer === 'lacing' ? (d.util > 1 ? '#5a2328' : '#253348') : p.layer === 'gusset' ? '#4a3d22' : '#2a3a52') + '" stroke="' + (p.layer === 'gusset' ? '#e8c46a' : p.layer === 'lacing' ? (d.util > 1 ? '#ff6b6b' : '#7fb2ff') : '#9fc3ff') + '" stroke-width="3"' + attrs + '/>');
    });
    M.lines.forEach(function (l) {
      var st = l.layer === 'weld' ? 'stroke="#ff8a3d" stroke-width="9"' : l.layer === 'workline' ? 'stroke="#d65db1" stroke-width="2" stroke-dasharray="40 15 6 15"' : 'stroke="#6d7b91" stroke-width="2" stroke-dasharray="20 12"';
      groups[l.layer].push('<line x1="' + l.a[0].toFixed(1) + '" y1="' + l.a[1].toFixed(1) + '" x2="' + l.b[0].toFixed(1) + '" y2="' + l.b[1].toFixed(1) + '" ' + st + '/>');
    });
    ['chord', 'hidden', 'gusset', 'lacing', 'weld', 'workline'].forEach(function (k) { s.push('<g class="lyr' + (layers && layers[k] === false ? ' lyr-hidden' : '') + '" data-lyr="' + k + '">' + groups[k].join('') + '</g>'); });
    s.push('<g class="lyr' + (layers && layers.node === false ? ' lyr-hidden' : '') + '" data-lyr="node">' + M.nodes.map(function (n) { return '<circle cx="' + n.x + '" cy="' + n.y + '" r="14" fill="#ffd166"/>'; }).join('') + '</g>');
    s.push('</g>');
    // text & dims (not mirrored)
    var th = Math.max(55, D / 14);
    s.push('<g class="lyr' + (layers && layers.text === false ? ' lyr-hidden' : '') + '" data-lyr="text" font-size="' + th + '" fill="#e8eef7">');
    M.members.forEach(function (m) { s.push('<text x="' + m.mid[0].toFixed(0) + '" y="' + (-m.mid[1] + th / 3).toFixed(0) + '" text-anchor="middle" fill="#ffffff" stroke="#10151d" stroke-width="' + (th / 6).toFixed(0) + '" paint-order="stroke">' + esc(m.mark) + '</text>'); });
    s.push('<text x="' + (L / 2) + '" y="' + (-(D + M.hbT / 2 + th * 0.6)) + '" text-anchor="middle">TC1 ' + esc(o.inp.topChord) + '</text>');
    s.push('<text x="' + (L / 2) + '" y="' + (M.hbB / 2 + th * 1.4) + '" text-anchor="middle">BC1 ' + esc(o.inp.botChord) + '</text>');
    s.push('</g>');
    s.push('<g class="lyr' + (layers && layers.dim === false ? ' lyr-hidden' : '') + '" data-lyr="dim" stroke="#4fc3f7" fill="#4fc3f7" font-size="' + th + '">' + dimSVG(0, M.hbB / 2 + pad * 0.55, L, M.hbB / 2 + pad * 0.55, 'L = ' + f0(L), th) +
      dimSVG(-pad * 0.55, -0, -pad * 0.55, -D, 'D = ' + f0(D), th, true) + '</g>');
    s.push('<g id="cadOverlay"></g></svg>');
    return { svg: s.join(''), model: M, viewBox: vb };
  }
  function dimSVG(x1, y1, x2, y2, label, th, vert) {
    var o = '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke-width="3"/>';
    var t = th * 0.5;
    o += '<line x1="' + (x1 - t) + '" y1="' + (y1 + t) + '" x2="' + (x1 + t) + '" y2="' + (y1 - t) + '" stroke-width="4"/><line x1="' + (x2 - t) + '" y1="' + (y2 + t) + '" x2="' + (x2 + t) + '" y2="' + (y2 - t) + '" stroke-width="4"/>';
    var mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    o += vert ? '<text x="' + (mx - th * 0.4) + '" y="' + my + '" text-anchor="middle" stroke="none" transform="rotate(-90 ' + (mx - th * 0.4) + ' ' + my + ')">' + label + '</text>' : '<text x="' + mx + '" y="' + (my - th * 0.4) + '" text-anchor="middle" stroke="none">' + label + '</text>';
    return o;
  }

  /* ---------------- A3 sheets ---------------- */
  function hdr(o, no, title, sub) {
    var proj = { projectName: o.inp.title + ' – ' + o.inp.mark, client: o.ctx && o.ctx.client, location: o.ctx && o.ctx.location, designer: o.ctx && o.ctx.designer, checker: o.ctx && o.ctx.checker, approver: '', jobNo: o.ctx && o.ctx.jobNo, drawingPrefix: o.inp.mark };
    var sh = new DR.Sheet({ inp: proj }, no, title, sub); sh.frame(); return sh;
  }
  function drawModel(sh, M, X, Y, opts) {
    opts = opts || {};
    M.polys.forEach(function (p) {
      var pp = opts.xmax !== undefined ? clipPoly(p.pts, -1e6, -1e6, opts.xmax, 1e6) : p.pts; if (pp.length < 3) return;
      var pts = pp.map(function (q) { return [X(q[0]), Y(q[1])]; });
      sh.pl(pts, p.layer === 'gusset' ? 't' : 'm', true, p.layer === 'gusset' ? '#f3e7c9' : p.layer === 'lacing' ? '#dde4ee' : '#c9d6ea');
    });
    if (!opts.noWeld) M.lines.forEach(function (l) {
      if (opts.xmax !== undefined) { var cl = clipLine(l.a, l.b, -1e6, -1e6, opts.xmax, 1e6); if (!cl) return; l = { a: cl[0], b: cl[1], layer: l.layer }; }
      if (l.layer === 'weld') sh.line(X(l.a[0]), Y(l.a[1]), X(l.b[0]), Y(l.b[1]), 'r');
      else if (l.layer === 'workline') sh.line(X(l.a[0]), Y(l.a[1]), X(l.b[0]), Y(l.b[1]), 'c');
      else if (l.layer === 'hidden') sh.line(X(l.a[0]), Y(l.a[1]), X(Math.min(l.b[0], opts.xmax !== undefined ? opts.xmax : l.b[0])), Y(l.b[1]), 'h');
    });
  }
  /** Sutherland–Hodgman polygon clip to rectangle */
  function clipPoly(pts, x0, y0, x1, y1) {
    var edges = [function (p) { return p[0] >= x0; }, function (p) { return p[0] <= x1; }, function (p) { return p[1] >= y0; }, function (p) { return p[1] <= y1; }];
    var cuts = [function (a, b) { var t = (x0 - a[0]) / (b[0] - a[0]); return [x0, a[1] + t * (b[1] - a[1])]; }, function (a, b) { var t = (x1 - a[0]) / (b[0] - a[0]); return [x1, a[1] + t * (b[1] - a[1])]; },
      function (a, b) { var t = (y0 - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), y0]; }, function (a, b) { var t = (y1 - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), y1]; }];
    var out = pts;
    for (var e = 0; e < 4 && out.length; e++) {
      var inp = out; out = [];
      for (var i = 0; i < inp.length; i++) {
        var cur = inp[i], prev = inp[(i + inp.length - 1) % inp.length], ci = edges[e](cur), pi = edges[e](prev);
        if (ci) { if (!pi) out.push(cuts[e](prev, cur)); out.push(cur); } else if (pi) out.push(cuts[e](prev, cur));
      }
    }
    return out;
  }
  function clipLine(a, b, x0, y0, x1, y1) { var p = clipPoly([a, b, b], x0, y0, x1, y1); return p.length >= 2 ? [p[0], p[1]] : null; }
  function fit(box, x0, y0, x1, y1, free) {
    var sx = box.w / (x1 - x0), sy = box.h / (y1 - y0);
    if (!free) sx = sy = Math.min(sx, sy); else sy = Math.min(sy, sx * free);
    var ox = box.x + (box.w - (x1 - x0) * sx) / 2, oy = box.y + (box.h - (y1 - y0) * sy) / 2;
    return { X: function (x) { return ox + (x - x0) * sx; }, Y: function (y) { return oy + (y1 - y) * sy; }, sx: sx, sy: sy };
  }
  function stdNotes(o) {
    var g = o.inp;
    return ['All dimensions in mm. Do not scale. Steel IS 2062 ' + g.grade + '; sections to IS 808.',
      'Fillet welds by SMAW to IS 816 / IS 9595 with E7018 (IS 814) electrodes; weld sizes & lengths per weld schedule (IS 800 cl 10.5).',
      'Lacing to IS 800 cl 7.6: inclination 40°–70°, KL/r ≤ 145; end tie plates TP1 at both ends (cl 7.6.5).',
      'Fabrication tolerance IS 7215; erection IS 12843. Primer: 1 coat zinc phosphate + 2 coats enamel.'];
  }

  function sheetGA(o) {
    var g = o.inp, M = model(o), sh = hdr(o, g.mark + '-01', 'General arrangement', 'GENERAL ARRANGEMENT – ' + (g.type === 'BOX' ? 'BOX' : 'LATTICE') + ' GIRDER ' + g.mark + '  (SPAN ' + f0(g.L) + ', DEPTH ' + f0(g.D) + ' c/c CHORDS)');
    var half = g.L > 6000, xmax = half ? g.L / 2 + 150 : g.L;
    var v = fit({ x: 25, y: 30, w: 300, h: 92 }, -300, -M.hbB / 2 - 350, xmax + 200, g.D + M.hbT / 2 + 300);
    drawModel(sh, M, v.X, v.Y, { xmax: xmax });
    if (half) { sh.line(v.X(g.L / 2), v.Y(-M.hbB), v.X(g.L / 2), v.Y(g.D + M.hbT), 'c'); sh.text(v.X(g.L / 2) + 1, v.Y(g.D + M.hbT) - 1, 'CL (SYMMETRICAL)', 2, 'start', 'tr'); }
    // panel chain dims along bottom chord
    var bx = o.geo.bot.map(function (n) { return o.geo.nodes[n].x; }).filter(function (x) { return x <= xmax; });
    var yd = v.Y(-M.hbB / 2) + 6;
    for (var i = 1; i < bx.length; i++) sh.dim(v.X(bx[i - 1]), yd, v.X(bx[i]), yd, -0.01, f0(bx[i] - bx[i - 1]), 0, { k: 'spacing', v: bx[i] - bx[i - 1], t: 'Panel length (bottom chord)' });
    sh.dim(v.X(0), yd + 7, v.X(half ? g.L / 2 : g.L), yd + 7, -0.01, half ? 'HALF SPAN ' + f0(g.L / 2) + ' (SPAN ' + f0(g.L) + ')' : 'SPAN ' + f0(g.L), 0, { k: 'L', v: g.L, t: 'Girder span (full)' });
    sh.dim(v.X(-150), v.Y(0), v.X(-150), v.Y(g.D), 5, f0(g.D), 0, { k: 'D', v: g.D, t: 'Girder depth (chord c/c)' });
    var th = o.summary.thetaDeg;
    sh.text(v.X(o.geo.s * 0.5), v.Y(g.D * 0.5), 'θ = ' + th.toFixed(1) + '°', 2.2, 'middle', 'tr');
    sh.text(v.X(xmax / 2), v.Y(g.D + M.hbT / 2) - 3, 'TC1  ' + g.topChord + (g.type === 'BOX' ? ' (web horizontal)' : ''), 2.4, 'middle', 'tb');
    sh.text(v.X(xmax / 2), v.Y(-M.hbB / 2) + 18, 'BC1  ' + g.botChord, 2.4, 'middle', 'tb');
    // section A-A
    var tc = S.get(g.topChord), bc = S.get(g.botChord), box = g.type === 'BOX';
    var sc = Math.min(60 / (g.D + 400), 0.08), cx = 370, cy = 75;
    sh.text(cx, 30, 'SECTION A-A', 2.6, 'middle', 'tb');
    function chordSec(sec, yc) {
      if (box) { // web horizontal: draw rotated I
        var hh = sec.h * sc, bb = sec.b * sc;
        sh.rect(cx - hh / 2, cy + yc - bb / 2, Math.max(sec.tf * sc, 0.5), bb, 'm', '#c9d6ea'); sh.rect(cx + hh / 2 - Math.max(sec.tf * sc, 0.5), cy + yc - bb / 2, Math.max(sec.tf * sc, 0.5), bb, 'm', '#c9d6ea');
        sh.rect(cx - hh / 2, cy + yc - Math.max(sec.tw * sc, 0.4) / 2, hh, Math.max(sec.tw * sc, 0.4), 'm', '#c9d6ea');
      } else DR.ishape(sh, cx, cy + yc, sec, sc);
    }
    chordSec(tc, -g.D * sc / 2); chordSec(bc, g.D * sc / 2);
    var lw = (box ? tc.h : 0) * sc / 2;
    [-1, box ? 1 : null].forEach(function (sd) { if (sd === null) return; var xx = cx + sd * (lw + 0.8); sh.line(xx, cy - g.D * sc / 2, xx, cy + g.D * sc / 2, 'b'); });
    sh.dim(cx + 12, cy - g.D * sc / 2, cx + 12, cy + g.D * sc / 2, -3, f0(g.D), 0, { k: 'D', v: g.D, t: 'Girder depth (chord c/c)' });
    if (box) sh.dim(cx - lw, cy + g.D * sc / 2 + 6, cx + lw, cy + g.D * sc / 2 + 6, -2, f0(tc.h));
    sh.text(cx, cy + g.D * sc / 2 + 14, box ? 'LACING ' + g.lacing + ' ON BOTH FACES' : 'LACING ' + g.lacing + ' (' + g.lacingType + ')', 2, 'middle');
    // plan (half) below
    var vp = fit({ x: 25, y: 125, w: 300, h: 26 }, -300, -400, xmax + 200, 400);
    var bw = box ? tc.h : tc.b;
    sh.rect(vp.X(0), vp.Y(bw / 2), (xmax) * vp.sx, bw * vp.sy, 'm', '#c9d6ea');
    o.geo.top.forEach(function (n) { var x = o.geo.nodes[n].x; if (x <= xmax) sh.line(vp.X(x), vp.Y(bw / 2) - 1, vp.X(x), vp.Y(-bw / 2) + 1, 't'); });
    sh.text(vp.X(0), vp.Y(bw / 2) - 2, 'PLAN ON TOP CHORD (lacing node set-out)', 2.2, 'start', 'tb');
    sh.dim(vp.X(xmax) + 3, vp.Y(bw / 2), vp.X(xmax) + 3, vp.Y(-bw / 2), -2, f0(bw));
    // design summary
    var rows = o.groups.map(function (x) { return [x.label, x.sec.name, x.util.toFixed(2), x.pass ? 'OK' : 'FAIL']; });
    rows.push(['Deflection (service)', f0(o.serv.defl) + ' / ' + f0(o.serv.lim) + ' mm', o.serv.ratio.toFixed(2), o.serv.ratio <= 1 ? 'OK' : 'FAIL']);
    sh.text(250, 160, 'DESIGN SUMMARY (IS 800:2007) – w = ' + g.udl + ' kN/m × ' + g.loadFactor + (g.p1 > 0 ? ', P = ' + g.p1 + ' kN' : ''), 2.3, 'start', 'tb');
    sh.table(250, 162, [{ h: 'Member', w: 52 }, { h: 'Section', w: 40 }, { h: 'Util', w: 12 }, { h: '', w: 12 }], rows, 4.0);
    DR.notes(sh, 20, 215, stdNotes(o));
    return sh;
  }

  function sheetMarking(o) {
    var g = o.inp, M = model(o), sh = hdr(o, g.mark + '-02', 'Marking plan', 'MARKING PLAN – PIECE MARKS (FRONT FACE' + (g.type === 'BOX' ? '; BACK FACE IDENTICAL' : '') + ')');
    var v = fit({ x: 20, y: 28, w: 380, h: 85 }, -200, -M.hbB / 2 - 300, g.L + 200, g.D + M.hbT / 2 + 300, 3);
    drawModel(sh, M, v.X, v.Y, { noWeld: true });
    M.members.forEach(function (m, k) { sh.circ(v.X(m.mid[0]), v.Y(m.mid[1]), 2.2, 'm'); sh.text(v.X(m.mid[0]), v.Y(m.mid[1]) + 0.8, m.mark, 1.8, 'middle', 'tb'); });
    o.geo.nodes.forEach(function (p, i) { sh.text(v.X(p.x), v.Y(p.y) + (p.y > g.D / 2 ? -3.5 : 5), 'N' + (i + 1), 1.5, 'middle', 'tr'); });
    sh.text(v.X(g.L / 2), v.Y(g.D + M.hbT / 2) - 2, 'TC1', 2.4, 'middle', 'tb'); sh.text(v.X(g.L / 2), v.Y(-M.hbB / 2) + 4, 'BC1', 2.4, 'middle', 'tb');
    (o.gussets || []).forEach(function (gs) { if (gs.x < g.L / 2) sh.text(v.X(gs.x), v.Y(gs.y) + (gs.top ? 7 : -5), gs.mark, 1.6, 'middle', 'tg'); });
    var rows = o.bom.map(function (b) { return [b.mark, b.desc, b.profile, b.qty, b.L, b.B || '', b.wt.toFixed(1)]; });
    sh.text(20, 124, 'PIECE LIST – ' + g.mark + ' (No. off: ' + g.qty + ')', 2.6, 'start', 'tb');
    sh.table(20, 126, [{ h: 'Mark', w: 14 }, { h: 'Description', w: 62 }, { h: 'Profile', w: 30 }, { h: 'Qty', w: 10 }, { h: 'L', w: 14 }, { h: 'B', w: 12 }, { h: 'Wt kg', w: 16 }], rows.slice(0, 20), 3.9);
    sh.text(215, 124, 'ERECTION: girder ' + g.mark + ' to be lifted at nodes N1/N' + (o.geo.bot.length) + ' (bottom chord) with spreader beam.', 2.1);
    sh.text(215, 129, 'Hard-stamp piece marks on each part near the left end; paint mark on both faces.', 2.1);
    sh.text(215, 134, 'Assembly sequence: chords on jig → tack lacing L-marks → end posts EP → full welding → tie plates TP1.', 2.1);
    DR.notes(sh, 20, 215, stdNotes(o));
    return sh;
  }

  function sheetJoints(o) {
    var g = o.inp, M = model(o), sh = hdr(o, g.mark + '-03', 'Joint details & weld schedule', 'TYPICAL JOINT DETAILS (ENLARGED) AND WELD SCHEDULE');
    // Detail A: around the top node with largest lacing force
    var best = null; o.members.forEach(function (x) { if (x.weld && (!best || x.weld.F > best.weld.F)) best = x; });
    var mm = o.model.members[best.mi], nA = o.geo.nodes[mm.i].y > o.geo.nodes[mm.j].y ? mm.i : mm.j, P = o.geo.nodes[nA];
    var R = Math.max(450, best.weld.heel * 2.4 + 200);
    var v = fit({ x: 25, y: 30, w: 170, h: 105 }, P.x - R, P.y - R * 0.95, P.x + R, P.y + M.hbT / 2 + 120);
    sh.rect(25, 30, 170, 105, 't');
    var clip = { x0: P.x - R, x1: P.x + R, y0: P.y - R * 0.95, y1: P.y + M.hbT / 2 + 120 };
    M.polys.forEach(function (p) {
      var pts = clipPoly(p.pts, clip.x0, clip.y0, clip.x1, clip.y1); if (pts.length < 3) return;
      sh.pl(pts.map(function (q) { return [v.X(q[0]), v.Y(q[1])]; }), p.layer === 'gusset' ? 't' : 'm', true, p.layer === 'gusset' ? '#f3e7c9' : p.layer === 'lacing' ? '#dde4ee' : '#c9d6ea');
    });
    M.lines.forEach(function (l) { if (l.layer !== 'weld' && l.layer !== 'workline') return; var c = clipLine(l.a, l.b, clip.x0, clip.y0, clip.x1, clip.y1); if (c) sh.line(v.X(c[0][0]), v.Y(c[0][1]), v.X(c[1][0]), v.Y(c[1][1]), l.layer === 'weld' ? 'r' : 'c'); });
    sh.text(30, 35, 'DETAIL A – TYPICAL ' + (o.useGusset ? 'GUSSETED' : 'DIRECT-WELDED') + ' LACING JOINT (node N' + (nA + 1) + ')', 2.4, 'start', 'tb');
    var w = best.weld;
    sh.weld(v.X(P.x + best.cut * 0), v.Y(P.y - R * 0.45), 150, 120, w.s + ' ⊿  HEEL ' + w.heel + ' / TOE ' + w.toe + ' (each end, each angle)');
    sh.text(30, 128, best.mark + ' ' + best.sec.name + ': F = ' + w.F.toFixed(1) + ' kN per angle, fillet ' + w.s + ' mm, Lw = ' + w.Lw.toFixed(0) + ' mm (balanced about centroid c = ' + w.c.toFixed(1) + ' mm)', 2.0);
    // Detail B: support end
    var v2 = fit({ x: 205, y: 30, w: 120, h: 105 }, -350, -M.hbB / 2 - 350, 700, g.D + M.hbT / 2 + 150);
    sh.rect(205, 30, 120, 105, 't');
    M.polys.forEach(function (p) {
      var pts = clipPoly(p.pts, -350, -1e6, 700, 1e6); if (pts.length < 3) return;
      sh.pl(pts.map(function (q) { return [v2.X(q[0]), v2.Y(q[1])]; }), p.layer === 'gusset' ? 't' : 'm', true, p.layer === 'gusset' ? '#f3e7c9' : p.layer === 'lacing' ? '#dde4ee' : '#c9d6ea');
    });
    var bp = o.summary.bearing;
    sh.rect(v2.X(-bp.L / 2), v2.Y(-M.hbB / 2), bp.L * v2.sx, bp.t * v2.sy + 0.5, 'm', '#666');
    sh.rect(v2.X(-5), v2.Y(g.D + M.hbT / 2), 10 * v2.sx + 0.6, (g.D + M.hbT / 2 + M.hbB / 2) * v2.sy, 'm', '#999');
    sh.text(210, 35, 'DETAIL B – SUPPORT END', 2.4, 'start', 'tb');
    sh.text(210, 128, 'BP1 ' + bp.L + '×' + bp.B + '×' + bp.t + ' bearing plate, ST1 stiffeners, TP1 end tie plate 10 thk', 2.0);
    sh.text(210, 132, 'Reactions (factored): ' + o.reactions.left.toFixed(1) + ' kN each end', 2.0);
    // weld schedule
    var rows = o.welds.map(function (x) { return [x.mark, x.sec, x.F.toFixed(1), x.s, x.heel, x.toe, x.ends, ((x.heel + x.toe) * x.ends / 1000).toFixed(2)]; });
    (o.gussetMarks || []).forEach(function (k) { rows.push([k.mark + ' → chord', 'PL' + k.gs.t, '–', k.gs.chordWeld.s, k.gs.L, k.gs.L, k.qty, (2 * k.gs.L * k.qty / 1000).toFixed(2)]); });
    sh.text(20, 144, 'WELD SCHEDULE (fillet, fwd = fu/(√3·γmw) = 189 MPa)', 2.5, 'start', 'tb');
    sh.table(20, 146, [{ h: 'Mark', w: 22 }, { h: 'Member', w: 32 }, { h: 'F/angle kN', w: 18 }, { h: 's mm', w: 10 }, { h: 'Heel', w: 12 }, { h: 'Toe', w: 12 }, { h: 'Ends', w: 10 }, { h: 'Total m', w: 14 }], rows.slice(0, 14), 3.8);
    var wt = o.weldTotals.map(function (x) { return [x.s + ' mm', x.m.toFixed(2), x.kg.toFixed(1)]; });
    sh.text(210, 144, 'WELD TOTALS', 2.5, 'start', 'tb');
    sh.table(210, 146, [{ h: 'Size', w: 14 }, { h: 'Length m', w: 18 }, { h: 'Metal kg', w: 18 }], wt, 3.8);
    DR.notes(sh, 20, 215, stdNotes(o));
    return sh;
  }

  function sheetChords(o) {
    var g = o.inp, sh = hdr(o, g.mark + '-04', 'Chord set-out (marking)', 'CHORD ASSEMBLY – NODE SET-OUT FOR MARKING LACING POSITIONS (FROM LEFT END)');
    [['TC1', g.topChord, o.geo.top, 45], ['BC1', g.botChord, o.geo.bot, 120]].forEach(function (c) {
      var v = fit({ x: 25, y: c[3], w: 370, h: 18 }, -100, -100, g.L + 100, 100, 50);
      sh.rect(v.X(0), v.Y(60), g.L * v.sx, 120 * v.sy, 'm', '#c9d6ea');
      var xs = c[2].map(function (n) { return o.geo.nodes[n].x; });
      xs.forEach(function (x) { sh.line(v.X(x), v.Y(60) - 1.5, v.X(x), v.Y(-60) + 1.5, 'r'); });
      sh.text(25, c[3] - 7, c[0] + ' – ' + c[1] + ' – CUT LENGTH ' + f0(g.L) + (o.summary.splices ? ' (' + (o.summary.splices + 1) + ' pieces, splice per SP1)' : ''), 2.5, 'start', 'tb');
      var y = v.Y(-60) + 5;
      xs.forEach(function (x, i) { if (i) sh.dim(v.X(xs[i - 1]), y, v.X(x), y, -0.01, f0(x - xs[i - 1])); });
      // running (ordinate) dims like Tekla
      xs.forEach(function (x, i) { sh.text(v.X(x), v.Y(60) - 2.5, f0(x), 1.6, 'start', 'dt', -60); });
      if (o.summary.splices) for (var k = 1; k <= o.summary.splices; k++) { var sx = Math.round(g.L * k / (o.summary.splices + 1) + (c[0] === 'BC1' ? 600 : 0)); sh.line(v.X(sx), v.Y(90), v.X(sx), v.Y(-90), 'b'); sh.text(v.X(sx), v.Y(-90) + 12, 'SPLICE @ ' + sx, 1.8, 'middle', 'tr'); }
    });
    sh.text(25, 160, 'Marking: mark node work points on the chord flange face with centre punch from the LEFT end datum; lacing angle gauge line passes through work point.', 2.1);
    sh.text(25, 165, 'Ordinate dimensions are measured from the left end of the chord (Tekla-style running dimensions).', 2.1);
    DR.notes(sh, 20, 215, stdNotes(o));
    return sh;
  }

  function sheetBOM(o) {
    var g = o.inp, sh = hdr(o, g.mark + '-05', 'Bill of materials', 'BILL OF MATERIALS – ' + g.mark + ' (No. off ' + g.qty + ')');
    var rows = o.bom.map(function (b) { return [b.mark, b.desc, b.profile, b.qty, b.L, b.B || '', (b.unit || 0).toFixed(2), b.wt.toFixed(1), (b.wt * g.qty).toFixed(1)]; });
    rows.push(['', 'TOTAL STEEL', '', '', '', '', '', o.summary.steel.toFixed(1), o.summary.total.toFixed(1)]);
    sh.table(20, 24, [{ h: 'Mark', w: 14 }, { h: 'Description', w: 80 }, { h: 'Profile', w: 34 }, { h: 'Qty', w: 10 }, { h: 'L mm', w: 16 }, { h: 'B mm', w: 14 }, { h: 'kg/ea', w: 16 }, { h: 'kg/girder', w: 20 }, { h: 'kg total', w: 20 }], rows, 4.4);
    var y = 24 + 4.4 * (rows.length + 2);
    sh.text(20, y + 4, 'WELDING CONSUMABLES', 2.5, 'start', 'tb');
    sh.table(20, y + 6, [{ h: 'Fillet', w: 16 }, { h: 'Length (m)', w: 22 }, { h: 'Weld metal (kg)', w: 26 }], o.weldTotals.map(function (x) { return [x.s + ' mm', x.m.toFixed(2), x.kg.toFixed(2)]; }), 4.2);
    sh.text(120, y + 4, 'SUMMARY', 2.5, 'start', 'tb');
    sh.table(120, y + 6, [{ h: 'Item', w: 50 }, { h: 'Value', w: 40 }], [
      ['Steel per girder', o.summary.steel.toFixed(1) + ' kg'], ['Steel per metre', o.summary.perM.toFixed(1) + ' kg/m'], ['Electrodes (approx.)', o.summary.electrodesKg.toFixed(1) + ' kg'],
      ['Painting area', o.summary.paint.toFixed(2) + ' m²'], ['Total for ' + g.qty + ' girder(s)', o.summary.total.toFixed(1) + ' kg']], 4.2);
    DR.notes(sh, 20, 222, stdNotes(o));
    return sh;
  }

  function sheetParts(o) {
    var g = o.inp, sh = hdr(o, g.mark + '-06', 'Single-part drawings', 'SINGLE-PART DRAWINGS – LACING MEMBERS AND GUSSET PLATES');
    var k = 0;
    o.pieces.slice(0, 6).forEach(function (p) {
      var cx = 25 + (k % 3) * 128, cy = 28 + Math.floor(k / 3) * 40; k++;
      var sec = p.sec.type === '2L' ? p.sec.single : p.sec, b = sec.b, sc = Math.min(100 / p.L, 0.12);
      var ang = p.angle || 90;
      sh.text(cx, cy, p.mark + ' – ' + p.sec.name + '  L = ' + p.L + '  QTY ' + p.qty, 2.3, 'start', 'tb');
      sh.rect(cx, cy + 6, p.L * sc, Math.max(b * sc, 3), 'm', '#dde4ee');
      sh.dim(cx, cy + 6 + Math.max(b * sc, 3), cx + p.L * sc, cy + 6 + Math.max(b * sc, 3), -4, f0(p.L));
      sh.text(cx, cy + 22, 'Square cut both ends; lacing angle ' + ang.toFixed(1) + '° to chord. Mark gauge line @ ' + Math.round(sec.cy || b / 2) + ' from heel.', 1.8);
    });
    (o.gussetMarks || []).slice(0, 6).forEach(function (gm, i) {
      var gs = gm.gs, cx = 25 + (i % 3) * 128, cy = 112 + Math.floor(i / 3) * 52;
      var xs = gs.poly.map(function (q) { return q[0]; }), ys = gs.poly.map(function (q) { return q[1]; });
      var x0 = Math.min.apply(null, xs), y0 = Math.min.apply(null, ys), w = Math.max.apply(null, xs) - x0, h = Math.max.apply(null, ys) - y0, sc = Math.min(60 / w, 34 / h, 0.25);
      sh.text(cx, cy, gm.mark + ' – PL ' + gs.t + ' × ' + gs.L + ' × ' + gs.H + '  QTY ' + gm.qty, 2.3, 'start', 'tb');
      sh.pl(gs.poly.map(function (q) { return [cx + 5 + (q[0] - x0) * sc, cy + 42 - (q[1] - y0) * sc]; }), 'b', true, '#f3f5f9');
      sh.dim(cx + 5, cy + 42, cx + 5 + w * sc, cy + 42, -3, f0(w)); sh.dim(cx + 5 + w * sc, cy + 42, cx + 5 + w * sc, cy + 42 - h * sc, -3, f0(h));
    });
    DR.notes(sh, 20, 222, stdNotes(o));
    return sh;
  }

  function sheets(o) { return [sheetGA(o), sheetMarking(o), sheetJoints(o), sheetChords(o), sheetBOM(o), sheetParts(o)]; }

  /* 3D segments for the 3D viewer (mm) */
  function segments3d(o) {
    var g = o.inp, geo = o.geo, box = g.type === 'BOX', tc = S.get(g.topChord), bc = S.get(g.botChord);
    var w = box ? tc.h : tc.b, segs = [];
    function bar(a, b, hw, hz, col) { // rectangular bar outline: half depth hw (y), half width hz (z)
      [[hw, hz], [hw, -hz], [-hw, hz], [-hw, -hz]].forEach(function (o2) { segs.push({ a: [a[0], a[1] + o2[0], o2[1]], b: [b[0], b[1] + o2[0], o2[1]], c: col }); });
      [a, b].forEach(function (p) { segs.push({ a: [p[0], p[1] + hw, hz], b: [p[0], p[1] + hw, -hz], c: col }, { a: [p[0], p[1] - hw, hz], b: [p[0], p[1] - hw, -hz], c: col }, { a: [p[0], p[1] + hw, hz], b: [p[0], p[1] - hw, hz], c: col }, { a: [p[0], p[1] + hw, -hz], b: [p[0], p[1] - hw, -hz], c: col }); });
    }
    var hT = (box ? tc.b : tc.h) / 2, hB = (box ? bc.b : bc.h) / 2;
    bar([0, g.D], [g.L, g.D], hT, w / 2, '#5aa9ff'); bar([0, 0], [g.L, 0], hB, w / 2, '#5aa9ff');
    var faces = box ? [w / 2 + 3, -w / 2 - 3] : [0];
    o.members.forEach(function (x) {
      if (x.role === 'TC' || x.role === 'BC') return;
      var m = o.model.members[x.mi], a = geo.nodes[m.i], b = geo.nodes[m.j];
      faces.forEach(function (z) { segs.push({ a: [a.x, a.y, z], b: [b.x, b.y, z], c: x.res.util > 1 ? '#ff5d5d' : '#ffb347', w: 2 }); });
    });
    return segs;
  }

  var api = { model: model, cadSVG: cadSVG, sheets: sheets, segments3d: segments3d };
  if (node) module.exports = api; else root.GirderDraw = api;
})(this);
