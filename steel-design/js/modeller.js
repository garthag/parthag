/* 3D structure modeller engine (mm, kN).
 * Grids (X/Y with labels), levels (Z), and parametric objects that expand to
 * members (linear, with section) and plates/items:
 *   column, beam (floor / tie / wind / crossover / bracing), truss, windgirder,
 *   platform, walkway, ladder (IS 3696-2), stair (IS 3696-1), plate.
 * Editing: add / delete / move / copy (arrays) / offset / mirror, undo / redo,
 * AutoCAD-style command line. Analysis: simple load take-down beam → column with
 * IS 800 checks (beams: bending, shear, deflection; columns: axial + slenderness).
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var S = node ? require('./sections.js') : root.Sections;
  var DS = node ? require('./design.js') : root.Design;

  var TYPES = {
    column: { name: 'Column', color: '#5aa9ff', sec: 'ISHB 300' },
    beam: { name: 'Beam', color: '#ffb347', sec: 'ISMB 300' },
    truss: { name: 'Truss', color: '#ffd166', sec: '2-ISA 75x75x6' },
    windgirder: { name: 'Wind girder', color: '#c38bff', sec: 'ISMC 200' },
    platform: { name: 'Platform', color: '#3ddc97', sec: 'ISMC 200' },
    walkway: { name: 'Walkway', color: '#3ddc97', sec: 'ISMC 150' },
    ladder: { name: 'Ladder (cage)', color: '#ff7b7b', sec: 'ISA 65x65x6' },
    stair: { name: 'Staircase', color: '#ff9f43', sec: 'ISMC 200' },
    plate: { name: 'Plate', color: '#e8c46a', sec: 'PL' },
    handrail: { name: 'Handrail', color: '#9be15d', sec: 'CHS 42.4x3.2' },
    rod: { name: 'Tie / sag rod', color: '#ff5d8f', sec: 'ROD 20 dia' },
    equipment: { name: 'Equipment', color: '#8fd3ff', sec: '' },
    crane: { name: 'Crane runway (EOT)', color: '#ffa94d', sec: 'ISMB 500' },
    bridge: { name: 'Bridge / gallery', color: '#7fd1b9', sec: '' }
  };
  /* EOT crane data (typical Indian EOT, IS 807 / IS 875-2). W = capacity; bridge & crab weights per maker if known. */
  function craneData(o) {
    var cap = +o.cap || 10, W = cap * 9.81, Wc = +o.Wc > 0 ? +o.Wc : 0.3 * W, Wb = +o.Wb > 0 ? +o.Wb : 1.6 * Math.pow(cap, 0.85) * 9.81;
    var Lc = Math.max(3000, +o.span || 15000) / 1000, ha = Math.min((+o.hook || 1000) / 1000, Lc / 3), c = (+o.wheelBase || 3500);
    var Rmax = (W + Wc) * (Lc - ha) / Lc + Wb / 2, Rmin = (W + Wc) * ha / Lc + Wb / 2;
    var imp = o.impact === undefined || o.impact === '' ? 0.25 : +o.impact;
    return { cap: cap, W: W, Wc: Wc, Wb: Wb, Lc: Lc, ha: ha, c: c, Pmax: Rmax / 2, Pmin: Rmin / 2, PmaxI: Rmax / 2 * (1 + imp), imp: imp,
      H: 0.10 * (W + Wc) / 4, Hl: 0.05 * Rmax / 2 };
  }
  /* geometry of a crane runway: rail A from a→b, rail B offset by span to the left of a→b (in plan) */
  function craneRails(model, o) {
    var dx = o.b[0] - o.a[0], dy = o.b[1] - o.a[1], L = Math.hypot(dx, dy) || 1, u = [dx / L, dy / L, 0], nrm = [-dy / L, dx / L, 0], sp = +o.span || 15000;
    // supports where grid lines cross the rail (gantry girders simply supported bay to bay)
    var cuts = [0, L], g = model.grids;
    if (Math.abs(u[0]) > 0.7) g.x.forEach(function (x) { var t = (x - o.a[0]) / u[0]; if (t > 50 && t < L - 50) cuts.push(t); });
    if (Math.abs(u[1]) > 0.7) g.y.forEach(function (y) { var t = (y - o.a[1]) / u[1]; if (t > 50 && t < L - 50) cuts.push(t); });
    if (cuts.length === 2 && +o.bay > 0) for (var t2 = +o.bay; t2 < L - 50; t2 += +o.bay) cuts.push(t2);
    cuts.sort(function (p, q) { return p - q; });
    return { L: L, u: u, n: nrm, span: sp, cuts: cuts, A: o.a, B: [o.a[0] + nrm[0] * sp, o.a[1] + nrm[1] * sp, o.a[2]] };
  }
  /* ================= steel bridges & galleries ================= */
  var BRIDGE_USES = {
    foot: { name: 'Foot bridge (pedestrian)', W: 2500, D: 2700, form: 'WARREN_V', ll: 5, roof: false, clad: false, nStr: 2, nConv: 0, conv: 0, convLL: 0, pipeB: 0, pipeT: 0, hr: true,
      secs: { tc: 'ISMC 200', bc: 'ISMC 200', ep: 'ISMC 200', vt: 'ISA 75x75x8', dg: 'ISA 90x90x8', xb: 'ISMB 200', xt: 'ISMC 125', bb: 'ISA 65x65x6', bt: 'ISA 65x65x6', st: 'ISMC 125', mg: 'ISMB 500', tr: 'ISHB 250' } },
    conveyor: { name: 'Conveyor gallery', W: 3500, D: 3000, form: 'WARREN_V', ll: 3, roof: true, clad: true, nStr: 2, nConv: 1, conv: 2.0, convLL: 3.0, pipeB: 0, pipeT: 0, hr: true,
      secs: { tc: 'ISHB 250', bc: 'ISHB 250', ep: 'ISHB 250', vt: 'ISA 100x100x10', dg: 'ISHB 200', xb: 'ISMB 300', xt: 'ISMC 150', bb: 'ISA 75x75x6', bt: 'ISA 75x75x6', st: 'ISMC 150', mg: 'ISMB 600', tr: 'ISHB 300' } },
    pipe: { name: 'Pipe bridge', W: 2000, D: 2000, form: 'PRATT', ll: 0, roof: false, clad: false, nStr: 0, nConv: 0, conv: 0, convLL: 0, pipeB: 12, pipeT: 8, hr: false,
      secs: { tc: 'ISMC 250', bc: 'ISMC 250', ep: 'ISMC 250', vt: 'ISA 75x75x8', dg: 'ISA 90x90x8', xb: 'ISMB 250', xt: 'ISMC 150', bb: 'ISA 65x65x6', bt: 'ISA 65x65x6', st: 'ISMC 125', mg: 'ISMB 500', tr: 'ISHB 250' } }
  };
  var BRIDGE_FORMS = {
    WARREN: { name: 'Warren', ico: 'M4 50 H76 M10 22 H70 M4 50 L10 22 L16 50 L22 22 L28 50 L34 22 L40 50 L46 22 L52 50 L58 22 L64 50 L70 22 L76 50' },
    WARREN_V: { name: 'Warren + verticals', ico: 'M4 22 H76 M4 50 H76 M4 22 V50 M16 22 V50 M28 22 V50 M40 22 V50 M52 22 V50 M64 22 V50 M76 22 V50 M4 50 L16 22 L28 50 L40 22 L52 50 L64 22 L76 50' },
    PRATT: { name: 'Pratt (N-truss)', ico: 'M4 22 H76 M4 50 H76 M4 22 V50 M16 22 V50 M28 22 V50 M40 22 V50 M52 22 V50 M64 22 V50 M76 22 V50 M4 22 L16 50 M16 22 L28 50 M28 22 L40 50 M52 50 L40 22 M64 50 L52 22 M76 50 L64 22' },
    HOWE: { name: 'Howe', ico: 'M4 22 H76 M4 50 H76 M4 22 V50 M16 22 V50 M28 22 V50 M40 22 V50 M52 22 V50 M64 22 V50 M76 22 V50 M4 50 L16 22 M16 50 L28 22 M28 50 L40 22 M52 22 L40 50 M64 22 L52 50 M76 22 L64 50' },
    K: { name: 'K-truss', ico: 'M4 22 H76 M4 50 H76 M4 22 V50 M16 22 V50 M28 22 V50 M40 22 V50 M52 22 V50 M64 22 V50 M76 22 V50 M4 22 L16 36 L4 50 M16 22 L28 36 L16 50 M28 22 L40 36 L28 50 M52 22 L40 36 L52 50 M64 22 L52 36 L64 50 M76 22 L64 36 L76 50' },
    VIERENDEEL: { name: 'Vierendeel (no diagonals)', ico: 'M4 22 H76 M4 50 H76 M4 22 V50 M17 22 V50 M30 22 V50 M43 22 V50 M56 22 V50 M69 22 V50 M76 22 V50' },
    GIRDER: { name: 'Plate / rolled girder', ico: 'M4 30 H76 M4 46 H76 M4 30 V46 M76 30 V46 M4 30 V46 M8 32 H72 M8 44 H72' }
  };
  /* member groups: [key, label, design role] */
  var BRIDGE_GROUPS = [['tc', 'Top chord', 'chord'], ['bc', 'Bottom chord', 'chord'], ['ep', 'End posts (portal)', 'chord'], ['vt', 'Verticals', 'web'], ['dg', 'Diagonals', 'web'], ['xb', 'Cross girders (deck)', 'floor'],
    ['xt', 'Top cross struts', 'strut'], ['bb', 'Bottom plan bracing', 'bracing'], ['bt', 'Top plan bracing', 'bracing'], ['st', 'Deck stringers', 'joist'], ['mg', 'Main girders', 'floor'], ['tr', 'Trestle columns', 'column']];
  var GROUP_ROLE = {}; BRIDGE_GROUPS.forEach(function (g) { GROUP_ROLE[g[0]] = g[2]; });
  function secKind(s) { if (!s) return 'SYM'; if (s.type === 'I') return 'I'; if (s.type === 'C') return 'C'; if (s.type === 'CF') return /Z/.test(s.family || '') ? 'Z' : 'C'; if (s.type === 'L') return 'L'; if (s.type === '2L') return '2L'; return 'SYM'; }
  /** orientation choices for a member group and section shape – the first one is the standard practice */
  function oriOptions(grp, sec, form) {
    var k = secKind(typeof sec === 'string' ? S.get(sec) : sec), ch = grp === 'tc' || grp === 'bc', web = grp === 'vt' || grp === 'dg' || grp === 'ep';
    if (k === 'SYM') return [['std', 'Symmetric section – no orientation']];
    if (ch) {
      if (k === 'I') return form === 'VIERENDEEL' ? [['web', 'Web vertical – bending in the frame plane (standard for Vierendeel)'], ['flv', 'Flanges vertical, web horizontal']] : [['flv', 'Flanges vertical, web horizontal (standard truss chord – gussets on flanges)'], ['web', 'Web vertical (beam orientation)']];
      if (k === 'C' || k === 'Z') return [['out', 'Web in truss plane, toes outward (standard)'], ['in', 'Web in truss plane, toes inward']];
      if (k === 'L') return grp === 'tc' ? [['out', 'Heel at top, horizontal leg outward (standard)'], ['in', 'Heel at top, horizontal leg inward']] : [['in', 'Heel at bottom, horizontal leg inward – seats the deck (standard)'], ['out', 'Heel at bottom, horizontal leg outward']];
      if (k === '2L') return grp === 'tc' ? [['std', 'Back-to-back, legs ⊤ – gusset below (standard)'], ['rev', 'Legs ⊥']] : [['std', 'Back-to-back, legs ⊥ – gusset above (standard)'], ['rev', 'Legs ⊤']];
    }
    if (web) {
      if (k === 'I') return form === 'VIERENDEEL' ? [['web', 'Web in the frame plane – rigid bending member (standard for Vierendeel)'], ['flp', 'Flanges parallel to truss plane']] : [['flp', 'Flanges parallel to truss plane (standard, between chord flanges)'], ['web', 'Web in truss plane']];
      if (k === 'C' || k === 'Z') return [['out', 'Web on gusset, toes outward (standard)'], ['in', 'Web on gusset, toes inward']];
      if (k === 'L') return [['out', 'One leg on gusset, outstand outward (standard)'], ['in', 'One leg on gusset, outstand inward']];
      if (k === '2L') return [['std', 'Back-to-back on the gusset (standard)']];
    }
    if (grp === 'bb' || grp === 'bt') {
      if (k === 'L') return [['flat', 'Horizontal leg on top, flat on the gusset (standard)'], ['up', 'Horizontal leg at the bottom']];
      if (k === '2L') return [['std', 'Back-to-back, vertical gusset']];
    }
    if (grp === 'tr') return [['long', 'Strong axis along the bridge (standard)'], ['across', 'Strong axis across the bridge']];
    if (k === 'I') return [['web', 'Web vertical (standard)'], ['flat', 'Web horizontal']];
    return [['pos', 'Web vertical, toes forward (standard)'], ['neg', 'Web vertical, toes back']];
  }
  function v3(a) { return a; } // readability
  function sub3(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function crs3(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function nrm3(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function scl3(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  /** local frame of a member's section: z along the member, y = section depth direction, x = width (toes / legs) */
  function memberFrame(m) {
    var z = nrm3(sub3(m.b, m.a)), vert = Math.abs(z[2]) > 0.999, rot = (m.rot || 0) * Math.PI / 180;
    var yv = m.yv || (vert ? [Math.cos(rot), Math.sin(rot), 0] : [0, 0, 1]);
    var y = sub3(yv, scl3(z, dot3(yv, z)));
    if (Math.hypot(y[0], y[1], y[2]) < 1e-6) y = vert ? [1, 0, 0] : [0, 0, 1];
    y = nrm3(y);
    return { x: crs3(y, z), y: y, z: z };
  }
  /** physical (as-built) end points – work line plus the member's offset */
  function memberPhys(m) { var o = m.off || [0, 0, 0]; return { a: [m.a[0] + o[0], m.a[1] + o[1], m.a[2] + o[2]], b: [m.b[0] + o[0], m.b[1] + o[1], m.b[2] + o[2]] }; }
  /** extent of a section above its work line along a global direction (after centroid shift) */
  function secExtent(s, F, dir, shift) {
    var ol = S.outline(s), mx = -1e9, sx = shift ? shift[0] : -ol.cx, sy = shift ? shift[1] : -ol.cy;
    var gx = dot3(F.x, dir), gy = dot3(F.y, dir);
    ol.polys.forEach(function (pl) { pl.forEach(function (p) { mx = Math.max(mx, (p[0] + sx) * gx + (p[1] + sy) * gy); }); });
    return mx;
  }
  /** centroid shift (profile coords) that puts the centroid on the work line */
  function centroidShift(s) {
    if (!s) return [0, 0];
    var ol = S.outline(s), k = secKind(s);
    if (k === 'I' || k === 'SYM' || k === 'Z') return [0, 0];
    if (s.type === 'C' && s.cy) return [s.b / 2 - s.cy, 0];
    return [-ol.cx, -ol.cy];
  }
  function bridgeDefaults(o) { var u = BRIDGE_USES[o.use] || BRIDGE_USES.foot; return u; }
  function bridgeSec(o, g) {
    var u = bridgeDefaults(o), f = o.form || u.form;
    if (o.secs && o.secs[g]) return o.secs[g];
    if (g === 'vt' && f === 'VIERENDEEL') return u.secs.tc;                 // Vierendeel: verticals carry the shear by bending
    if (g === 'mg') { var L = o.a && o.b ? dist(o.a, o.b) : 15000, h = Math.max(500, Math.min(2000, Math.round(L / 18 / 50) * 50)); return 'BU ' + h + 'x' + Math.max(250, Math.round(h / 3 / 25) * 25) + 'x' + (h >= 1000 ? 25 : 20) + '/' + (h >= 1000 ? 12 : 10); }
    return u.secs[g];
  }
  function bridgeGeom(o) {
    var u0 = bridgeDefaults(o), d = sub3(o.b, o.a), L = Math.hypot(d[0], d[1], d[2]) || 1, u = scl3(d, 1 / L);
    var h = Math.hypot(u[0], u[1]) || 1, n = [-u[1] / h, u[0] / h, 0];
    var W = +o.W || u0.W, D = +o.D || u0.D, form = o.form || u0.form;
    var np = +o.panels > 0 ? Math.round(+o.panels) : Math.max(2, Math.round(L / Math.max(1500, Math.min(D * (form === 'WARREN' ? 1.15 : 1), 4500))));
    if (form !== 'VIERENDEEL' && form !== 'GIRDER' && np % 2) np++;
    return { L: L, u: u, n: n, W: W, D: D, form: form, np: np, p: L / np, z0: o.a[2] };
  }
  /** orientation vectors {yv, xv} for a member of group grp */
  function oriVec(grp, s, key, c) {
    var k = secKind(s), Z = [0, 0, 1], z = c.z, out = c.out || c.n, hz = nrm3(crs3(Z, z)), pin = nrm3(crs3(out, z));
    if (Math.hypot(hz[0], hz[1], hz[2]) < 1e-6 || isNaN(hz[0])) hz = c.n;
    var opts = oriOptions(grp, s, c.form); if (!opts.some(function (x) { return x[0] === key; })) key = opts[0][0];
    if (k === 'SYM') return { yv: Math.abs(z[2]) > 0.99 ? c.u : (grp === 'vt' || grp === 'dg' || grp === 'ep' ? pin : Z) };
    if (grp === 'tc' || grp === 'bc') {
      if (k === 'I') return key === 'web' ? { yv: Z } : { yv: out };
      if (k === 'C' || k === 'Z') return { yv: Z, xv: key === 'in' ? scl3(out, -1) : out };
      if (k === 'L') return { yv: grp === 'tc' ? [0, 0, -1] : Z, xv: key === 'in' ? scl3(out, -1) : out };
      if (k === '2L') return { yv: (grp === 'tc') === (key !== 'rev') ? [0, 0, -1] : Z };
    }
    if (grp === 'vt' || grp === 'dg' || grp === 'ep') {
      if (k === 'I') return key === 'web' ? { yv: pin } : { yv: out };
      return { yv: pin, xv: key === 'in' ? scl3(out, -1) : out };
    }
    if (grp === 'bb' || grp === 'bt') { if (k === 'L') return { yv: key === 'up' ? Z : [0, 0, -1], xv: hz }; return { yv: Z }; }
    if (grp === 'tr') return { yv: key === 'across' ? c.n : c.u };
    if (k === 'I') return key === 'flat' ? { yv: hz } : { yv: Z };
    return { yv: Z, xv: key === 'neg' ? scl3(hz, -1) : hz };
  }
  function expandBridge(o, M, items) {
    var G = bridgeGeom(o), u0 = bridgeDefaults(o), u = G.u, n = G.n, W = G.W, D = G.D, np = G.np, p = G.p, Z = [0, 0, 1], ori = o.ori || {};
    var form = G.form, girder = form === 'GIRDER', topBr = !girder && o.topBr !== false;
    var SEC = {}; BRIDGE_GROUPS.forEach(function (g) { SEC[g[0]] = S.get(bridgeSec(o, g[0])); });
    function P(s, side, hgt) { return [o.a[0] + u[0] * s + n[0] * side * W / 2, o.a[1] + u[1] * s + n[1] * side * W / 2, o.a[2] + u[2] * s + hgt]; }
    function P2(s, y, hgt) { return [o.a[0] + u[0] * s + n[0] * y, o.a[1] + u[1] * s + n[1] * y, o.a[2] + u[2] * s + hgt]; }
    var made = [];
    function bm(a, b, grp, side, extra) {
      var name = bridgeSec(o, grp), s = SEC[grp], out = side ? scl3(n, side) : n;
      var z = nrm3(sub3(b, a)), ov = oriVec(grp, s, ori[grp], { z: z, out: out, n: n, u: u, form: form });
      var role = GROUP_ROLE[grp];
      if (grp === 'xt') role = 'chord';                       // top struts carry roof / pipe loads: beam-column
      if (grp === 'xb' && (o.use || 'foot') === 'pipe' && !(+o.nStr > 0)) role = 'chord'; // no deck to restrain the flange
      if ((grp === 'vt' || grp === 'dg' || grp === 'ep') && extra && extra.pin === false) role = 'chord'; // end posts / Vierendeel: bending
      var mm = { a: a, b: b, sec: name, role: role, grp: grp, obj: o.id, yv: ov.yv, side: side || 0 };
      if (grp === 'st') mm.pin = true;                         // stringers simply supported between cross girders
      if (ov.xv && s) { var F = memberFrame(mm); if (dot3(F.x, ov.xv) < 0) { mm.a = b; mm.b = a; } }
      if (extra) Object.keys(extra).forEach(function (k) { mm[k] = extra[k]; });
      if (mm.a !== a && (mm.relA || mm.relB)) { var t0 = mm.relA; mm.relA = mm.relB; mm.relB = t0; }
      M.push(mm); made.push(mm); return mm;
    }
    var sides = [1, -1], T = {}, Bn = {}, Mid = {};
    // ---- main trusses / girders ----
    sides.forEach(function (sd) {
      var B = [], Tp = [], Md = [];
      for (var i = 0; i <= np; i++) B.push(P(i * p, sd, 0));
      if (girder) { for (i = 0; i < np; i++) bm(B[i], B[i + 1], 'mg', sd); Bn[sd] = B; return; }
      if (form === 'WARREN') for (i = 0; i < np; i++) Tp.push(P((i + 0.5) * p, sd, D));
      else for (i = 0; i <= np; i++) Tp.push(P(i * p, sd, D));
      for (i = 0; i < np; i++) bm(B[i], B[i + 1], 'bc', sd);
      for (i = 0; i < Tp.length - 1; i++) bm(Tp[i], Tp[i + 1], 'tc', sd, topBr ? null : { klOut: 2.5 }); // pony truss: top chord restrained only by U-frames
      if (form === 'WARREN') {
        for (i = 0; i < np; i++) { bm(B[i], Tp[i], i === 0 ? 'ep' : 'dg', sd, i === 0 ? { pin: false, endPost: true } : null); bm(Tp[i], B[i + 1], i === np - 1 ? 'ep' : 'dg', sd, i === np - 1 ? { pin: false, endPost: true } : null); }
      } else {
        for (i = 0; i <= np; i++) {
          var endv = i === 0 || i === np;
          if (form === 'K' && !endv) { Md[i] = P(i * p, sd, D / 2); bm(B[i], Md[i], 'vt', sd, { pin: false }); bm(Md[i], Tp[i], 'vt', sd, { pin: false }); } // continuous through the K node (out-of-plane stability)
          else bm(B[i], Tp[i], endv ? 'ep' : 'vt', sd, endv || form === 'VIERENDEEL' ? { pin: false, endPost: endv } : null);
        }
        for (i = 0; i < np; i++) {
          var left = i < np / 2;
          if (form === 'WARREN_V') { if (i % 2 === 0) bm(B[i], Tp[i + 1], 'dg', sd); else bm(Tp[i], B[i + 1], 'dg', sd); }
          else if (form === 'PRATT') { if (left) bm(Tp[i], B[i + 1], 'dg', sd); else bm(B[i], Tp[i + 1], 'dg', sd); }
          else if (form === 'HOWE') { if (left) bm(B[i], Tp[i + 1], 'dg', sd); else bm(Tp[i], B[i + 1], 'dg', sd); }
          else if (form === 'K') { if (left) { bm(Tp[i], Md[i + 1], 'dg', sd); bm(B[i], Md[i + 1], 'dg', sd); } else { bm(Md[i], Tp[i + 1], 'dg', sd); bm(Md[i], B[i + 1], 'dg', sd); } }
        }
      }
      Bn[sd] = B; T[sd] = Tp; Mid[sd] = Md;
    });
    // ---- deck: cross girders, stringers, bottom plan bracing ----
    var B1 = Bn[1], B2 = Bn[-1];
    for (var i = 0; i <= np; i++) bm(B1[i], B2[i], 'xb', 0);
    var nStr = o.nStr !== undefined && o.nStr !== '' ? +o.nStr : u0.nStr;
    for (var k = 1; k <= nStr; k++) { var y = W / 2 - k * W / (nStr + 1); for (i = 0; i < np; i++) bm(P2(i * p, y, 0), P2((i + 1) * p, y, 0), 'st', 0); }
    for (i = 0; i < np; i++) { if (i % 2 === 0) bm(B1[i], B2[i + 1], 'bb', 0); else bm(B2[i], B1[i + 1], 'bb', 0); }
    // ---- top struts & top plan bracing (through truss) ----
    if (!girder && topBr) {
      var T1 = T[1], T2 = T[-1];
      for (i = 0; i < T1.length; i++) bm(T1[i], T2[i], 'xt', 0, i === 0 || i === T1.length - 1 ? { pin: false } : null);
      for (i = 0; i < T1.length - 1; i++) { if (i % 2 === 0) bm(T1[i], T2[i + 1], 'bt', 0); else bm(T2[i], T1[i + 1], 'bt', 0); }
      // end portals: knee braces end post → top strut
      if (form !== 'WARREN') [0, np].forEach(function (ie) {
        sides.forEach(function (sd) { var s0 = ie * p; bm(P(s0, sd, D * 0.72), P2(s0, sd * W / 4, D), 'bt', 0, { knee: true }); });
      });
    }
    // ---- supports ----
    var sup = o.support || 'bearing', zg = o.gl !== undefined && o.gl !== '' ? +o.gl : (modelRef && modelRef.levels.length ? Math.min.apply(null, modelRef.levels.map(function (l) { return l.z; })) : 0);
    if (sup === 'trestle' && o.a[2] - zg > 500) {
      [0, np].forEach(function (ie, e) {
        var tops = [Bn[1][ie], Bn[-1][ie]], bots = tops.map(function (q) { return [q[0], q[1], zg]; });
        // the bridge sits on the trestle cap through bearings: no moment transfer at the column top
        tops.forEach(function (q, j) { bm(bots[j], q, 'tr', 0, { relB: true }); items.push({ kind: 'base', obj: o.id, at: bots[j], desc: 'Trestle base plate', auto: true }); });
        var H = o.a[2] - zg, nb = Math.max(1, Math.round(H / Math.max(W, 2500)));
        for (var q = 0; q < nb; q++) {
          var za = zg + H * q / nb, zb = zg + H * (q + 1) / nb, A1 = [bots[0][0], bots[0][1], za], A2 = [bots[1][0], bots[1][1], za], C1 = [bots[0][0], bots[0][1], zb], C2 = [bots[1][0], bots[1][1], zb];
          bm(A1, C2, 'bb', 0, { trestle: true }); bm(A2, C1, 'bb', 0, { trestle: true });
          if (q < nb - 1) bm(C1, C2, 'xt', 0, { trestle: true });
        }
      });
    } else {
      [[0, 1, [1, 1, 1]], [0, -1, [1, 0, 1]], [np, 1, [0, 1, 1]], [np, -1, [0, 0, 1]]].forEach(function (q) {
        // fix in global terms: along-bridge restraint uses u, transverse uses n
        items.push({ kind: 'bearing', obj: o.id, at: Bn[q[1]][q[0]], along: q[2][0], across: q[2][1], desc: (q[2][0] && q[2][1] ? 'Fixed (pinned) bearing' : q[2][0] || q[2][1] ? 'Guided sliding bearing' : 'Free sliding bearing') });
      });
    }
    // ---- physical positions (Tekla-style offsets from the analytical work lines) ----
    var ext = function (mm, dir) { var s = S.get(mm.sec); if (!s) return 0; return secExtent(s, memberFrame(mm), dir, centroidShift(s)); };
    var bcTop = 0, tcTop = 0, xbTop = 0, xtTopDz = 0;
    made.forEach(function (mm) {
      var s = S.get(mm.sec); if (!s) return;
      var F = memberFrame(mm), cs = centroidShift(s), off = [F.x[0] * cs[0] + F.y[0] * cs[1], F.x[1] * cs[0] + F.y[1] * cs[1], F.x[2] * cs[0] + F.y[2] * cs[1]];
      mm.off = off;
      if (mm.grp === 'bc' || mm.grp === 'mg') bcTop = Math.max(bcTop, ext(mm, Z));
      if (mm.grp === 'tc') tcTop = Math.max(tcTop, ext(mm, Z));
    });
    var xbM = made.filter(function (mm) { return mm.grp === 'xb'; })[0], xtM = made.filter(function (mm) { return mm.grp === 'xt' && !mm.trestle; })[0];
    var dzXb = xbM ? bcTop - ext(xbM, Z) : 0, dzXt = xtM ? tcTop - ext(xtM, Z) : 0;
    xbTop = bcTop; // top of cross girders flush with the top of the bottom chord / main girder
    var stDz = 0, stM = made.filter(function (mm) { return mm.grp === 'st'; })[0];
    if (stM) stDz = xbTop + ext(stM, [0, 0, -1]); // stringers seated on the cross girders
    var xbTf = xbM && SEC.xb ? (SEC.xb.tf || 10) : 10, xtTf = xtM && SEC.xt ? (SEC.xt.tf || SEC.xt.t || 8) : 8;
    made.forEach(function (mm) {
      if (!mm.off) return; var dz = 0;
      if (mm.grp === 'xb') dz = dzXb;
      else if (mm.grp === 'st') dz = stDz;
      else if (mm.grp === 'xt' && !mm.trestle) dz = dzXt;
      else if (mm.grp === 'bb' && !mm.trestle) dz = xbTop - xbTf - ext(mm, Z);
      else if (mm.grp === 'bt' && !mm.knee) dz = tcTop - xtTf - 12 - ext(mm, Z);
      mm.off = [mm.off[0], mm.off[1], mm.off[2] + dz];
    });
    // ---- misc items ----
    var deckOn = nStr > 0 || (o.use || 'foot') !== 'pipe';
    items.push({ kind: 'gusset', obj: o.id, n: girder ? 0 : 2 * (np + 1) * 2, desc: 'Truss gusset plates PL12' });
    if (deckOn) items.push({ kind: 'grating', obj: o.id, area: W * G.L / 1e6, desc: 'Deck grating / chequered plate' });
    if ((o.hr !== undefined ? o.hr : u0.hr) && !girder) items.push({ kind: 'hr', obj: o.id, len: 2 * G.L / 1000, posts: 2 * (Math.ceil(G.L / 1500) + 1), desc: 'Walkway handrail both sides' });
    var clad = o.clad !== undefined ? o.clad : u0.clad;
    if (clad) items.push({ kind: 'sheet', obj: o.id, area: (W + 2 * D) * G.L / 1e6, desc: 'Gallery sheeting (roof + sides)' });
    items.push({ kind: 'bridge', obj: o.id, desc: (BRIDGE_USES[o.use] || BRIDGE_USES.foot).name + ' ' + (G.L / 1000).toFixed(1) + ' m, ' + BRIDGE_FORMS[form].name, geom: G });
  }
  var ROLES = { runway: 'Crane runway girder', rod: 'Tie / sag rod', floor: 'Floor beam', tie: 'Tie beam', wind: 'Wind girder beam', crossover: 'Cross-over beam', bracing: 'Bracing', strut: 'Strut', joist: 'Joist', stringer: 'Stringer', handrail: 'Handrail', chord: 'Chord', web: 'Web' };
  var PLATES = { base: 'Base plate', cap: 'Cap plate', gusset: 'Gusset plate', stiffener: 'Stiffener', spacer: 'Spacer / packing plate', end: 'End plate', splice: 'Splice plate', fin: 'Fin / cleat plate' };

  function newModel() {
    return {
      name: 'Structure model', grids: { x: [0, 6000, 12000, 18000], y: [0, 6000, 12000], lx: ['1', '2', '3', '4'], ly: ['A', 'B', 'C'] },
      levels: [{ name: 'GL', z: 0 }, { name: 'FL1', z: 4000 }, { name: 'FL2', z: 8000 }],
      objects: [], nextId: 1, loads: { floorLL: 5, floorDL: 1.5, walkLL: 3, stairLL: 5 }
    };
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function dist(a, b) { return Math.sqrt(Math.pow(b[0] - a[0], 2) + Math.pow(b[1] - a[1], 2) + Math.pow(b[2] - a[2], 2)); }
  function lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function add3(a, d) { return [a[0] + d[0], a[1] + d[1], a[2] + d[2]]; }

  /* ---------- object → members / items ---------- */
  var modelRef = null;
  function expand(o) {
    var M = [], items = [], sec = o.sec || TYPES[o.type].sec;
    function m(a, b, s, role) { M.push({ a: a, b: b, sec: s, role: role || o.role || o.type, obj: o.id }); }
    var i, n;
    switch (o.type) {
      case 'bridge': expandBridge(o, M, items); break;
      case 'column':
        m(o.a, o.b, sec, 'column'); M[M.length - 1].rot = o.rot || 0;
        if (o.base !== false) items.push({ kind: 'base', obj: o.id, at: o.a, desc: 'Base plate', auto: true });
        break;
      case 'beam': m(o.a, o.b, sec, o.role || 'floor'); break;
      case 'truss': {
        var D = o.depth || 1500, np = Math.max(2, o.panels || Math.round(dist(o.a, o.b) / 1500)), web = o.web || 'ISA 50x50x6';
        var up = [0, 0, D], T = [], B = [];
        for (i = 0; i <= np; i++) { var p = lerp(o.a, o.b, i / np); B.push(p); T.push(add3(p, up)); }
        for (i = 0; i < np; i++) { m(T[i], T[i + 1], sec, 'chord'); m(B[i], B[i + 1], sec, 'chord'); }
        for (i = 0; i <= np; i++) m(B[i], T[i], web, 'web');
        for (i = 0; i < np; i++) { if (i < np / 2) m(T[i], B[i + 1], web, 'web'); else m(B[i], T[i + 1], web, 'web'); }
        items.push({ kind: 'gusset', obj: o.id, n: 2 * (np + 1), desc: 'Truss gusset plates PL10' });
        break;
      }
      case 'windgirder': {
        var w = o.width || 1500, L = dist(o.a, o.b), ux = (o.b[0] - o.a[0]) / L, uy = (o.b[1] - o.a[1]) / L, nx = -uy * w, ny = ux * w;
        n = Math.max(2, Math.round(L / w));
        var P1 = [], P2 = [];
        for (i = 0; i <= n; i++) { var q = lerp(o.a, o.b, i / n); P1.push(q); P2.push([q[0] + nx, q[1] + ny, q[2]]); }
        for (i = 0; i < n; i++) { m(P1[i], P1[i + 1], sec, 'chord'); m(P2[i], P2[i + 1], sec, 'chord'); m(i % 2 ? P1[i] : P2[i], i % 2 ? P2[i + 1] : P1[i + 1], o.web || 'ISA 65x65x6', 'web'); }
        for (i = 0; i <= n; i++) m(P1[i], P2[i], o.web || 'ISA 65x65x6', 'strut');
        break;
      }
      case 'platform': {
        var x0 = Math.min(o.a[0], o.b[0]), x1 = Math.max(o.a[0], o.b[0]), y0 = Math.min(o.a[1], o.b[1]), y1 = Math.max(o.a[1], o.b[1]), z = o.a[2];
        var js = o.joist || 1000, jsec = o.joistSec || 'ISMC 125';
        m([x0, y0, z], [x1, y0, z], sec, 'floor'); m([x0, y1, z], [x1, y1, z], sec, 'floor');
        m([x0, y0, z], [x0, y1, z], sec, 'floor'); m([x1, y0, z], [x1, y1, z], sec, 'floor');
        n = Math.max(1, Math.round((x1 - x0) / js));
        for (i = 1; i < n; i++) { var xx = x0 + (x1 - x0) * i / n; m([xx, y0, z], [xx, y1, z], jsec, 'joist'); }
        items.push({ kind: 'grating', obj: o.id, area: (x1 - x0) * (y1 - y0) / 1e6, desc: 'Grating 25×5 @ 30 c/c (IS 2062) / chequered plate 6 thk' });
        if (o.handrail !== false) handrail(M, items, o, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [x0, y0, z]]);
        break;
      }
      case 'walkway': {
        var Lw = dist(o.a, o.b), wd = o.width || 1000, ex = (o.b[0] - o.a[0]) / Lw, ey = (o.b[1] - o.a[1]) / Lw, ox = -ey * wd / 2, oy = ex * wd / 2;
        var A1 = [o.a[0] + ox, o.a[1] + oy, o.a[2]], A2 = [o.a[0] - ox, o.a[1] - oy, o.a[2]], B1 = [o.b[0] + ox, o.b[1] + oy, o.b[2]], B2 = [o.b[0] - ox, o.b[1] - oy, o.b[2]];
        m(A1, B1, sec, 'stringer'); m(A2, B2, sec, 'stringer');
        n = Math.max(1, Math.round(Lw / 1000));
        for (i = 0; i <= n; i++) m(lerp(A1, B1, i / n), lerp(A2, B2, i / n), o.crossSec || 'ISA 65x65x6', 'joist');
        items.push({ kind: 'grating', obj: o.id, area: Lw * wd / 1e6, desc: 'Walkway grating' });
        if (o.handrail !== false) { handrail(M, items, o, [A1, B1]); handrail(M, items, o, [A2, B2]); }
        break;
      }
      case 'ladder': { // IS 3696 (Part 2): rungs 300 c/c, width ≥ 380 (450 used), cage hoops above 3 m
        var H = o.b[2] - o.a[2], wl = 450, d = o.dir || 0, cx = Math.cos(d), cy = Math.sin(d), sx = -cy * wl / 2, sy = cx * wl / 2;
        var top = H + 1000; // stiles extend 1 m above landing
        var s1 = [o.a[0] + sx, o.a[1] + sy, o.a[2]], s2 = [o.a[0] - sx, o.a[1] - sy, o.a[2]];
        m(s1, [s1[0], s1[1], o.a[2] + top], o.stile || 'ISA 65x65x6', 'stile'); m(s2, [s2[0], s2[1], o.a[2] + top], o.stile || 'ISA 65x65x6', 'stile');
        var nr = Math.floor(H / 300);
        for (i = 1; i <= nr; i++) m([s1[0], s1[1], o.a[2] + i * 300], [s2[0], s2[1], o.a[2] + i * 300], 'ROD 20 dia', 'rung');
        if (H > 3000) {
          var nh = Math.floor((top - 2200) / 900) + 1, R = 350, ccx = o.a[0] - cx * (R + 50), ccy = o.a[1] - cy * (R + 50);
          for (i = 0; i < nh; i++) { var zh = o.a[2] + 2200 + i * 900; items.push({ kind: 'hoop', obj: o.id, at: [ccx, ccy, zh], r: R, desc: 'Cage hoop flat 50×6, 700 dia' }); }
          for (var k = 0; k < 5; k++) { var an = d + Math.PI / 2 + k * Math.PI / 4; m([ccx + Math.cos(an) * R, ccy + Math.sin(an) * R, o.a[2] + 2200], [ccx + Math.cos(an) * R, ccy + Math.sin(an) * R, o.a[2] + top], 'ISA 50x50x5', 'cage'); }
        }
        break;
      }
      case 'stair': { // IS 3696 (Part 1): rise ≤ 190 (≈180), going ≥ 250, pitch 30°–38° preferred
        var dz = o.b[2] - o.a[2], run = Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]), wdt = o.width || 900;
        var nst = Math.max(2, Math.ceil(dz / 190)), rise = dz / nst, going = run / (nst - 1 || 1);
        var e2x = (o.b[0] - o.a[0]) / run, e2y = (o.b[1] - o.a[1]) / run, px = -e2y * wdt / 2, py = e2x * wdt / 2;
        var a1 = [o.a[0] + px, o.a[1] + py, o.a[2]], a2 = [o.a[0] - px, o.a[1] - py, o.a[2]], b1 = [o.b[0] + px, o.b[1] + py, o.b[2]], b2 = [o.b[0] - px, o.b[1] - py, o.b[2]];
        m(a1, b1, sec, 'stringer'); m(a2, b2, sec, 'stringer');
        for (i = 1; i < nst; i++) { var t = i / nst; m(lerp(a1, b1, t), lerp(a2, b2, t), 'ISA 50x50x6', 'tread'); }
        items.push({ kind: 'tread', obj: o.id, n: nst - 1, desc: 'Tread grating ' + wdt + ' × 250 (with nosing)', rise: rise, going: going, pitch: Math.atan2(dz, run) * 180 / Math.PI });
        if (o.handrail !== false) { handrail(M, items, o, [a1, b1]); handrail(M, items, o, [a2, b2]); }
        break;
      }
      case 'handrail': handrail(M, items, o, (o.pts && o.pts.length > 1 ? o.pts : [o.a, o.b]), o.hrStyle); break;
      case 'rod': {
        m(o.a, o.b, sec, 'rod');
        var Lr = dist(o.a, o.b);
        items.push({ kind: 'turnbuckle', obj: o.id, n: Lr > 3000 || o.turnbuckle ? 1 : 0, desc: 'Turnbuckle + 2 hex nuts & washers (IS 1363), ' + sec });
        break;
      }
      case 'equipment': {
        var Le = +o.L || 2000, Be = +o.B || 1500, He = +o.H || 1500;
        items.push({ kind: 'equip', obj: o.id, at: o.a, L: Le, B: Be, H: He, W: +o.W || 0, Wop: +o.Wop || 0, dyn: +o.dyn || 1, legs: equipLegs(o), desc: (o.name || 'Equipment') + ' ' + Le + '×' + Be + '×' + He + ', ' + ((+o.W || 0) + (+o.Wop || 0)) + ' kN operating' });
        break;
      }
      case 'crane': {
        var cr = craneRails(modelRef || { grids: { x: [], y: [] } }, o);
        [cr.A, cr.B].forEach(function (P0, ri) {
          for (var k = 0; k < cr.cuts.length - 1; k++) {
            var p1 = [P0[0] + cr.u[0] * cr.cuts[k], P0[1] + cr.u[1] * cr.cuts[k], P0[2]], p2 = [P0[0] + cr.u[0] * cr.cuts[k + 1], P0[1] + cr.u[1] * cr.cuts[k + 1], P0[2]];
            M.push({ a: p1, b: p2, sec: sec, role: 'runway', obj: o.id, rail: ri, s0: cr.cuts[k] });
          }
          items.push({ kind: 'rail', obj: o.id, len: cr.L / 1000, desc: 'Crane rail ' + (o.railKg || 30) + ' kg/m + clips @ 600 (rail ' + (ri ? 'B' : 'A') + ')', railKg: +o.railKg || 30 });
        });
        var cd = craneData(o);
        items.push({ kind: 'crane', obj: o.id, data: cd, rails: cr, desc: 'EOT crane ' + cd.cap + ' t, span ' + (cr.span / 1000).toFixed(1) + ' m (by crane maker)' });
        items.push({ kind: 'stopper', obj: o.id, n: 4, desc: 'End stoppers with buffer pads' });
        break;
      }
      case 'plate': items.push({ kind: o.plate || 'gusset', obj: o.id, at: o.a, L: o.L || 300, B: o.B || 200, t: o.t || 10, desc: (PLATES[o.plate] || 'Plate') + ' ' + (o.L || 300) + '×' + (o.B || 200) + '×' + (o.t || 10) }); break;
    }
    return { members: M, items: items };
  }
  /** equipment support points (legs / skid ends) at the support level */
  function equipLegs(o) {
    var Lx = (+o.legX || +o.L || 2000) / 2, Ly = (+o.legY || +o.B || 1500) / 2, c = o.a;
    if (o.support === 'legs3') return [[c[0] - Lx, c[1] - Ly, c[2]], [c[0] + Lx, c[1] - Ly, c[2]], [c[0], c[1] + Ly, c[2]]];
    return [[c[0] - Lx, c[1] - Ly, c[2]], [c[0] + Lx, c[1] - Ly, c[2]], [c[0] + Lx, c[1] + Ly, c[2]], [c[0] - Lx, c[1] + Ly, c[2]]];
  }
  /* Handrail styles (IS 3696-1 / IS 4912 practice): top rail 1000–1100 mm, intermediate rail(s),
   * posts ≤ 1500 c/c, toe plate 100 × 6. Pipes to IS 1161 / IS 1239 (32 NB ≈ CHS 42.4, 25 NB ≈ CHS 33.7). */
  var HR_STYLES = {
    pipe2: { name: '2-rail pipe (32 NB rails, 32 NB posts)', rails: [1100, 550], rail: 'CHS 42.4x3.2', post: 'CHS 42.4x3.2' },
    pipe3: { name: '3-rail pipe (top 1100, 750, 400)', rails: [1100, 750, 400], rail: 'CHS 42.4x3.2', post: 'CHS 48.3x4' },
    angle: { name: 'Angle posts + pipe rails', rails: [1100, 550], rail: 'CHS 33.7x3.2', post: 'ISA 50x50x6' },
    flat: { name: 'Flat-bar / angle rails (light)', rails: [1000, 500], rail: 'ISA 40x40x5', post: 'ISA 50x50x5' },
    stair: { name: 'Stair handrail (rail 900 above nosing)', rails: [900, 450], rail: 'CHS 42.4x3.2', post: 'CHS 42.4x3.2' },
    guard: { name: 'Guard rail + mesh infill (roof edge)', rails: [1100, 600, 150], rail: 'CHS 48.3x4', post: 'SHS 49.5x49.5x3.6' }
  };
  function handrail(M, items, o, pts, styleKey) {
    var st = HR_STYLES[styleKey || o.hrStyle || (o.type === 'stair' ? 'stair' : 'pipe2')] || HR_STYLES.pipe2;
    var railSec = o.railSec || st.rail, postSec = o.postSec || st.post, sp = Math.min(+o.postSpacing || 1500, 1500), total = 0, posts = 0;
    var rails = st.rails.map(function (h, i) { return i === 0 && o.hrHeight ? +o.hrHeight : h; });
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1], L = dist(a, b); total += L;
      rails.forEach(function (h) { M.push({ a: [a[0], a[1], a[2] + h], b: [b[0], b[1], b[2] + h], sec: railSec, role: 'handrail', obj: o.id }); });
      var n = Math.max(1, Math.ceil(L / sp));
      for (var k = (i === 0 ? 0 : 1); k <= n; k++) { var p = lerp(a, b, k / n); posts++; M.push({ a: p, b: [p[0], p[1], p[2] + rails[0]], sec: postSec, role: 'hrpost', obj: o.id }); }
    }
    items.push({ kind: 'hr', obj: o.id, len: total / 1000, posts: posts, style: st.name, desc: 'Handrail – ' + st.name });
    if (o.toe !== false && o.type !== 'stair') items.push({ kind: 'toe', obj: o.id, len: total / 1000, desc: 'Toe plate 100 × 6' });
  }

  /* ---------- whole model: members, nodes, load take-down, checks ---------- */
  function build(model) {
    var members = [], items = []; modelRef = model;
    model.objects.forEach(function (o) { var e = expand(o); e.members.forEach(function (mm) { members.push(mm); }); e.items.forEach(function (it) { items.push(it); }); });
    members.forEach(function (mm, i) { mm.id = i; mm.L = dist(mm.a, mm.b); var s = S.get(mm.sec); mm.w = s ? s.w : 0; mm.wt = mm.w * mm.L / 1000; });
    return { members: members, items: items };
  }
  function analyse(model) {
    var B = build(model), L = model.loads, cols = B.members.filter(function (m) { return m.role === 'column'; });
    cols.forEach(function (c) { c.P = 0; c.feeds = []; });
    function colAt(p) { // column whose axis passes through p (plan within 300 mm, z within its height)
      var best = null;
      cols.forEach(function (c) { var z0 = Math.min(c.a[2], c.b[2]), z1 = Math.max(c.a[2], c.b[2]); if (p[2] < z0 - 50 || p[2] > z1 + 50) return; var d = Math.hypot(p[0] - c.a[0], p[1] - c.a[1]); if (d < 300 && (!best || d < best.d)) best = { c: c, d: d }; });
      return best && best.c;
    }
    var objById = {}; model.objects.forEach(function (o) { objById[o.id] = o; });
    // equipment legs → concentrated loads on the supporting beams (factored 1.5, with dynamic factor)
    B.equipNotes = [];
    B.items.forEach(function (it) {
      if (it.kind !== 'equip') return;
      var Pl = 1.5 * (it.W + it.Wop) * it.dyn / it.legs.length;
      it.legs.forEach(function (p) {
        var hit = beamUnder(B.members, p);
        if (hit) { (hit.m.pl = hit.m.pl || []).push({ a: hit.a, P: Pl, src: it.obj }); }
        else B.equipNotes.push('Equipment #' + it.obj + ': no beam under leg at ' + p.map(Math.round).join(', ') + ' – add a beam or adjust leg spacing.');
      });
    });
    B.members.forEach(function (m) {
      if (m.role === 'rod') return;
      if (m.role === 'column' || m.role === 'handrail' || m.role === 'hrpost' || m.role === 'rung' || m.role === 'cage' || m.role === 'web' || m.role === 'tread' || m.role === 'stile' || m.role === 'strut') return;
      var o = objById[m.obj], w = (o && o.udl !== undefined && o.udl !== '') ? +o.udl : null;
      if (w === null) { // default tributary loads per IS 875-2
        if (m.role === 'joist' && o && o.type === 'walkway') w = (L.walkLL + 0.5) * 1.0;
        else if (m.role === 'floor' || m.role === 'joist') w = (L.floorLL + L.floorDL) * (o && o.type === 'platform' ? (o.joist || 1000) / 1000 : 2.0);
        else if (m.role === 'stringer') w = (o && o.type === 'stair' ? L.stairLL : L.walkLL) * ((o && o.width) || 1000) / 2000 + 0.5;
        else if (m.role === 'tie' || m.role === 'strut' || m.role === 'crossover' || m.role === 'wind' || m.role === 'bracing' || m.role === 'chord') w = 0;
        else w = 2;
      }
      var span = (o && (o.type === 'walkway' || o.type === 'stair') && m.role === 'stringer') ? Math.min(m.L, +o.span || 6000) : m.L;
      var sw = m.w * 9.81e-3, Lm = span / 1000, wu = 1.5 * (w + sw);
      m.udl = w; m.Mu = wu * Lm * Lm / 8; m.Vu = wu * Lm / 2;
      (m.pl || []).forEach(function (q) { var a = q.a / 1000, b = Math.max(0, Lm - a); m.Mu += q.P * a * b / Lm; m.Vu += q.P * Math.max(a, b) / Lm; });
      if (m.role === 'runway' && o) { // two moving wheels, absolute max moment / shear (IS 875-2 impact included)
        var cd = craneData(o), P = 1.5 * cd.PmaxI, c = cd.c / 1000;
        var Mm = c < 0.586 * Lm ? P * Math.pow(Lm - c / 2, 2) / (2 * Lm) : P * Lm / 4;
        m.Mu += Mm; m.Vu += P * (1 + Math.max(0, Lm - c) / Lm); m.crane = cd;
      }
      var horiz = Math.abs(m.a[2] - m.b[2]) < 1;
      [m.a, m.b].forEach(function (p) { var c = colAt(p); if (c && horiz) { c.P += m.Vu; c.feeds.push(m.id); } });
      var s = S.get(m.sec);
      if (!s || !s.Iz || s.type === 'ROD') return;
      if (m.role === 'runway') { var cdm = m.crane || craneData(o || {}), cc = cdm.c / 1000, Myr = 1.5 * (cc < 0.586 * Lm ? cdm.H * Math.pow(Lm - cc / 2, 2) / (2 * Lm) : cdm.H * Lm / 4); var r0 = DS.beamColumn(s, 'E250', { N: 0.0001, Mz: m.Mu, My: Myr, V: m.Vu }, { KLz: span, KLy: span, LLT: span, slLimit: 0 }); var dv = runwayDefl(cdm.Pmax, cdm.c, span, s.Iz), lv = span / 750; r0.checks.push({ name: 'Deflection L/750 (crane, service)', clause: 'Table 6', demand: dv, capacity: lv, unit: 'mm', ratio: dv / lv, note: '' }); r0.util = Math.max(r0.util, dv / lv); m.res = r0; m.span = span; return; }
      var LLT = m.role === 'floor' || m.role === 'joist' || m.role === 'stringer' ? 0 : m.L;
      var r = DS.beamColumn(s, 'E250', { N: 0.0001, Mz: m.Mu, My: 0, V: m.Vu }, { KLz: span, KLy: span, LLT: LLT ? span : 0, slLimit: m.role === 'tie' || m.role === 'bracing' ? 350 : 0 });
      m.span = span;
      if (w > 0) { var d = 5 * (w + sw) * Math.pow(span, 4) / (384 * 2e5 * s.Iz), lim = span / 300; r.checks.push({ name: 'Deflection L/300', clause: 'Table 6', demand: d, capacity: lim, unit: 'mm', ratio: d / lim, note: '' }); r.util = Math.max(r.util, d / lim); }
      m.res = r;
    });
    cols.forEach(function (c) {
      var s = S.get(c.sec); if (!s) return;
      c.P += 1.5 * c.wt * 9.81e-3;
      var r = DS.beamColumn(s, 'E250', { N: -Math.max(c.P, 0.1), Mz: 0.05 * c.P * Math.min(s.h, 600) / 1000, My: 0, V: 0 }, { KLz: c.L, KLy: c.L, LLT: c.L, slLimit: 180 });
      c.res = r;
    });
    B.items.forEach(function (it) { if (it.kind === 'base') { var c = colAt([it.at[0], it.at[1], it.at[2] + 10]); var P = c ? c.P : 50, s = c ? S.get(c.sec) : { h: 300, b: 250, tf: 12 }; var Lp = Math.ceil((s.h + 150) / 10) * 10, Bp = Math.ceil((s.b + 150) / 10) * 10, w = P * 1e3 / (Lp * Bp), a = 75, t = Math.max(Math.sqrt(2.5 * w * (a * a - 0.3 * a * a) * 1.1 / 250), s.tf, 12); it.L = Lp; it.B = Bp; it.t = [12, 16, 20, 25, 32, 40].filter(function (x) { return x >= t; })[0] || 40; it.P = P; it.desc = 'Base plate ' + Lp + '×' + Bp + '×' + it.t + ', 4 × M20 anchors'; } });
    B.util = Math.max(0, Math.max.apply(null, B.members.filter(function (m) { return m.res; }).map(function (m) { return m.res.util; }).concat([0])));
    return B;
  }

  /** mid-span deflection of a simply supported runway, two wheels symmetric about mid-span (service, no impact) */
  function runwayDefl(P, c, L, Iz) {
    var d = 0; [L / 2 - c / 2, L / 2 + c / 2].forEach(function (x) { if (x <= 0 || x >= L) return; var a = Math.min(x, L - x); d += P * 1e3 * a * (3 * L * L - 4 * a * a) / (48 * 2e5 * Iz); });
    return d;
  }
  /** nearest horizontal beam under a point (plan ≤ 300 mm off the member line, z within 150 mm) */
  function beamUnder(members, p) {
    var best = null;
    members.forEach(function (m) {
      if (m.role === 'column' || m.role === 'handrail' || m.role === 'hrpost' || m.role === 'rod' || m.role === 'bracing' || m.role === 'rung' || m.role === 'cage' || m.role === 'stile') return;
      if (Math.abs(m.a[2] - m.b[2]) > 1 || Math.abs(m.a[2] - p[2]) > 150) return;
      var dx = m.b[0] - m.a[0], dy = m.b[1] - m.a[1], L = Math.hypot(dx, dy); if (L < 1) return;
      var t = ((p[0] - m.a[0]) * dx + (p[1] - m.a[1]) * dy) / L; if (t < -1 || t > L + 1) return;
      var d = Math.hypot(m.a[0] + dx / L * t - p[0], m.a[1] + dy / L * t - p[1]);
      if (d <= 300 && (!best || d < best.d)) best = { m: m, a: Math.max(0, Math.min(L, t)), d: d };
    });
    return best;
  }

  /* ---------- BOM ---------- */
  function bom(B) {
    var bySec = {}, marks = {}, plates = [], misc = {};
    B.members.forEach(function (m) {
      var k = m.sec; if (!bySec[k]) bySec[k] = { sec: k, n: 0, len: 0, wt: 0 };
      bySec[k].n++; bySec[k].len += m.L / 1000; bySec[k].wt += m.wt;
      var mk = (m.grp || m.role) + '|' + m.sec + '|' + Math.round(m.L / 5) * 5;
      if (!marks[mk]) marks[mk] = { role: m.grp || m.role, sec: m.sec, L: Math.round(m.L / 5) * 5, qty: 0, wt: m.wt };
      marks[mk].qty++;
    });
    var pref = { column: 'C', floor: 'B', tie: 'TB', wind: 'WG', crossover: 'XB', bracing: 'BR', strut: 'ST', joist: 'J', stringer: 'SG', handrail: 'HR', hrpost: 'HP', chord: 'CH', web: 'W', stile: 'LS', rung: 'RG', cage: 'CG', tread: 'TR', runway: 'GG', rod: 'RD', tc: 'TC', bc: 'BC', ep: 'EP', vt: 'V', dg: 'D', xb: 'XG', xt: 'XS', bb: 'BB', bt: 'TB', st: 'SR', mg: 'MG', tr: 'TR' }, cnt = {};
    var mlist = Object.keys(marks).map(function (k) { return marks[k]; }).sort(function (a, b) { return a.role < b.role ? -1 : a.role > b.role ? 1 : b.L - a.L; });
    mlist.forEach(function (x) { var p = pref[x.role] || 'M'; cnt[p] = (cnt[p] || 0) + 1; x.mark = p + cnt[p]; });
    B.items.forEach(function (it) {
      if (it.kind === 'grating') misc.grating = (misc.grating || 0) + it.area;
      else if (it.kind === 'toe') misc.toe = (misc.toe || 0) + it.len;
      else if (it.kind === 'hr') { misc.hr = (misc.hr || 0) + it.len; misc.hrPosts = (misc.hrPosts || 0) + it.posts; }
      else if (it.kind === 'hoop') misc.hoops = (misc.hoops || 0) + 1;
      else if (it.kind === 'tread') misc.treads = (misc.treads || 0) + it.n;
      else if (it.kind === 'gusset' && it.n) misc.gussets = (misc.gussets || 0) + it.n;
      else if (it.kind === 'turnbuckle') misc.turnbuckles = (misc.turnbuckles || 0) + it.n;
      else if (it.kind === 'rail') { misc.rail = (misc.rail || 0) + it.len; misc.railKg = (misc.railKg || 0) + it.len * it.railKg; }
      else if (it.kind === 'stopper') misc.stoppers = (misc.stoppers || 0) + it.n;
      else if (it.kind === 'bearing') misc.bearings = (misc.bearings || 0) + 1;
      else if (it.kind === 'sheet') misc.sheeting = (misc.sheeting || 0) + it.area;
      else if (it.kind === 'equip' || it.kind === 'crane' || it.kind === 'bridge') { (misc.equipment = misc.equipment || []).push(it.desc); }
      else plates.push({ desc: it.desc, L: it.L, B: it.B, t: it.t, wt: (it.L || 0) * (it.B || 0) * (it.t || 0) * 7.85e-6 });
    });
    var secs = Object.keys(bySec).map(function (k) { return bySec[k]; }).sort(function (a, b) { return b.wt - a.wt; });
    var total = secs.reduce(function (a, s) { return a + s.wt; }, 0) + plates.reduce(function (a, p) { return a + p.wt; }, 0) + (misc.grating || 0) * 35 + (misc.toe || 0) * 4.71 + (misc.hoops || 0) * 5.2 + (misc.treads || 0) * 9 + (misc.gussets || 0) * 6 + (misc.turnbuckles || 0) * 2.5 + (misc.stoppers || 0) * 40 + (misc.bearings || 0) * 60;
    return { sections: secs, marks: mlist, plates: plates, misc: misc, total: total };
  }

  /* ---------- editing operations ---------- */
  function History(model) { this.stack = [clone(model)]; this.pos = 0; }
  History.prototype.push = function (m) { this.stack = this.stack.slice(0, this.pos + 1); this.stack.push(clone(m)); if (this.stack.length > 80) this.stack.shift(); this.pos = this.stack.length - 1; };
  History.prototype.undo = function () { if (this.pos > 0) this.pos--; return clone(this.stack[this.pos]); };
  History.prototype.redo = function () { if (this.pos < this.stack.length - 1) this.pos++; return clone(this.stack[this.pos]); };

  function addObj(model, o) { o.id = model.nextId++; if (!o.sec && TYPES[o.type]) o.sec = TYPES[o.type].sec; model.objects.push(o); return o; }
  function moveObj(o, d) { ['a', 'b'].forEach(function (k) { if (o[k]) o[k] = add3(o[k], d); }); }
  /** apply fn(point) to every model point of an object (a, b, handrail points) */
  function mapObjPts(o, fn) {
    ['a', 'b'].forEach(function (k) { if (Array.isArray(o[k]) && o[k].length === 3) o[k] = fn(o[k].slice()); });
    if (Array.isArray(o.pts)) o.pts = o.pts.map(function (p) { return Array.isArray(p) && p.length === 3 ? fn(p.slice()) : p; });
  }
  /** change the spacing between grid lines i-1 and i (axis 'x' | 'y') or levels i-1 and i (axis 'z') to sp.
   *  Like moving a grid line in Tekla: everything beyond line i shifts by the change, points between the two
   *  lines stretch in proportion, points before line i-1 stay. Returns the shift (mm). */
  function setSpacing(model, axis, i, sp) {
    var k = axis === 'x' ? 0 : axis === 'y' ? 1 : 2, arr = axis === 'z' ? model.levels.map(function (l) { return l.z; }) : model.grids[axis];
    if (!(i > 0 && i < arr.length) || !(sp > 0)) throw new Error('bad spacing');
    var c0 = arr[i - 1], c1 = arr[i], old = c1 - c0, d = sp - old, tol = 1;
    if (Math.abs(d) < 0.5) return 0;
    var f = function (c) { return c <= c0 + tol ? c : c >= c1 - tol ? c + d : c0 + (c - c0) * sp / old; };
    if (axis === 'z') model.levels.forEach(function (l) { l.z = Math.round(f(l.z)); });
    else model.grids[axis] = arr.map(function (c) { return Math.round(f(c)); });
    model.objects.forEach(function (o) { mapObjPts(o, function (p) { p[k] = Math.round(f(p[k]) * 10) / 10; return p; }); });
    return d;
  }
  function copyObjs(model, ids, d, count) {
    var out = [];
    for (var c = 1; c <= (count || 1); c++) ids.forEach(function (id) { var src = model.objects.filter(function (o) { return o.id === id; })[0]; if (!src) return; var n = clone(src); moveObj(n, [d[0] * c, d[1] * c, d[2] * c]); out.push(addObj(model, n)); });
    return out;
  }
  function offsetObj(model, id, dist0) { // parallel offset in plan (perpendicular to member)
    var src = model.objects.filter(function (o) { return o.id === id; })[0]; if (!src || !src.b) return null;
    var dx = src.b[0] - src.a[0], dy = src.b[1] - src.a[1], L = Math.hypot(dx, dy) || 1;
    var n = clone(src); moveObj(n, [-dy / L * dist0, dx / L * dist0, 0]); return addObj(model, n);
  }
  function mirrorObjs(model, ids, axis, at) {
    return ids.map(function (id) { var src = model.objects.filter(function (o) { return o.id === id; })[0]; if (!src) return null; var n = clone(src); ['a', 'b'].forEach(function (k) { if (n[k]) n[k][axis === 'x' ? 0 : 1] = 2 * at - n[k][axis === 'x' ? 0 : 1]; }); return addObj(model, n); });
  }

  /* ---------- coordinates: "1A", "A1", "x,y,z", "@dx,dy,dz", level names ---------- */
  function parsePoint(model, tok, z, last) {
    if (!tok) return null;
    var t = String(tok).trim(), rel = t[0] === '@';
    if (rel) t = t.slice(1);
    if (/^-?[\d.]+,-?[\d.]+(,-?[\d.]+)?$/.test(t)) {
      var v = t.split(',').map(Number); if (v.length === 2) v.push(z || 0);
      return rel && last ? add3(last, v) : v;
    }
    var g = model.grids, m = /^([A-Za-z]+)(\d+)$/.exec(t) || /^(\d+)([A-Za-z]+)$/.exec(t);
    if (m) {
      var a = isNaN(+m[1]) ? m[1] : m[2], b = isNaN(+m[1]) ? m[2] : m[1];
      var ix = g.lx.indexOf(String(b)), iy = g.ly.indexOf(String(a).toUpperCase());
      if (ix >= 0 && iy >= 0) return [g.x[ix], g.y[iy], z || 0];
    }
    return null;
  }
  function levelZ(model, tok) { if (tok === undefined) return null; var l = model.levels.filter(function (x) { return x.name.toUpperCase() === String(tok).toUpperCase(); })[0]; return l ? l.z : (isNaN(+tok) ? null : +tok); }
  function isSec(t) { return !!S.get(t); }

  /** AutoCAD-style command line. Returns message; mutates model. */
  function command(model, line, sel, last) {
    var raw = line.trim(); if (!raw) return '';
    var secMatch = /((?:2-)?IS[A-Z]{1,2} [\dx.]+|BU [\dx\/]+|SHS [\dx.]+|RHS [\dx.]+|CHS [\dx.]+|ROD \d+ dia|[ZC] [\dx.]+)$/i.exec(raw);
    var sec = secMatch ? secMatch[1].toUpperCase().replace(/(\d)X(?=\d)/g, '$1x').replace('DIA', 'dia').replace(/^(.)HS/, function (x) { return x; }) : null;
    if (sec && !isSec(sec)) { var alt = S.LIB.filter(function (s) { return s.name.toUpperCase() === sec.toUpperCase(); })[0]; sec = alt ? alt.name : null; }
    var body = secMatch ? raw.slice(0, secMatch.index).trim() : raw;
    var tk = body.split(/\s+/), cmd = tk[0].toUpperCase(), z;
    function P(i, zz) { return parsePoint(model, tk[i], zz, last); }
    switch (cmd) {
      case 'COL': case 'COLUMN': { // COL A1 [z0] [z1] [sec] | COL x,y,z0 x,y,z1
        var p = P(1, 0); if (!p) return '✖ COL <grid|x,y,z> [bottom] [top] [section]';
        var z0 = levelZ(model, tk[2]), z1 = levelZ(model, tk[3]);
        var top = tk[2] && tk[2].indexOf(',') > 0 ? P(2) : [p[0], p[1], z1 !== null ? z1 : (z0 !== null && tk[3] === undefined ? z0 : model.levels[model.levels.length - 1].z)];
        if (z0 !== null && tk[3] !== undefined) p[2] = z0;
        var o = addObj(model, { type: 'column', a: p, b: top, sec: sec || TYPES.column.sec }); return '✔ Column ' + o.id + ' ' + o.sec;
      }
      case 'BEAM': case 'TIE': case 'WINDBEAM': case 'CROSSOVER': case 'BRACE': {
        z = levelZ(model, tk[3]); var a = P(1, z || 0), b = P(2, z || 0); if (!a || !b) return '✖ ' + cmd + ' <p1> <p2> [level|z] [section]';
        if (z !== null) { a[2] = a[2] || z; b[2] = b[2] || z; }
        var role = { BEAM: 'floor', TIE: 'tie', WINDBEAM: 'wind', CROSSOVER: 'crossover', BRACE: 'bracing' }[cmd];
        var o2 = addObj(model, { type: 'beam', a: a, b: b, role: role, sec: sec || (role === 'tie' ? 'ISMC 150' : role === 'bracing' ? 'ISA 75x75x6' : TYPES.beam.sec) }); return '✔ ' + ROLES[role] + ' ' + o2.id;
      }
      case 'TRUSS': { z = levelZ(model, tk[3]); var ta = P(1, z || 0), tb = P(2, z || 0); if (!ta || !tb) return '✖ TRUSS <p1> <p2> [level] [depth] [section]'; addObj(model, { type: 'truss', a: ta, b: tb, depth: +tk[4] || 1500, sec: sec || TYPES.truss.sec }); return '✔ Truss'; }
      case 'WINDGIRDER': case 'WG': { z = levelZ(model, tk[3]); var wa = P(1, z || 0), wb = P(2, z || 0); if (!wa || !wb) return '✖ WG <p1> <p2> [level] [width]'; addObj(model, { type: 'windgirder', a: wa, b: wb, width: +tk[4] || 1500, sec: sec || TYPES.windgirder.sec }); return '✔ Wind girder'; }
      case 'PLATFORM': case 'PF': { z = levelZ(model, tk[3]); var pa = P(1, z || 0), pb = P(2, z || 0); if (!pa || !pb) return '✖ PLATFORM <corner1> <corner2> <level|z> [section]'; pa[2] = pb[2] = z !== null ? z : pa[2]; addObj(model, { type: 'platform', a: pa, b: pb, sec: sec || TYPES.platform.sec, joist: 1000 }); return '✔ Platform'; }
      case 'WALKWAY': case 'WW': { z = levelZ(model, tk[3]); var ka = P(1, z || 0), kb = P(2, z || 0); if (!ka || !kb) return '✖ WALKWAY <p1> <p2> [level] [width]'; if (z !== null) { ka[2] = kb[2] = z; } addObj(model, { type: 'walkway', a: ka, b: kb, width: +tk[4] || 1000, sec: sec || TYPES.walkway.sec }); return '✔ Walkway'; }
      case 'LADDER': { var la = P(1, 0); var lz = levelZ(model, tk[2]); if (!la || lz === null) return '✖ LADDER <base point> <top level|z> [dir°]'; addObj(model, { type: 'ladder', a: la, b: [la[0], la[1], lz], dir: (+tk[3] || 0) * Math.PI / 180, sec: 'ISA 65x65x6' }); return '✔ Ladder (IS 3696-2)'; }
      case 'STAIR': { var sa = P(1, 0), sb = P(2, 0); if (!sa || !sb) return '✖ STAIR <bottom x,y,z> <top x,y,z> [width]'; addObj(model, { type: 'stair', a: sa, b: sb, width: +tk[3] || 900, sec: sec || TYPES.stair.sec }); return '✔ Staircase (IS 3696-1)'; }
      case 'HANDRAIL': case 'HR': { // HANDRAIL p1 p2 [p3 …] [level] [style]
        var styles = Object.keys(HR_STYLES), sty = tk.filter(function (x) { return styles.indexOf(x.toLowerCase()) >= 0; })[0];
        var rest = tk.slice(1).filter(function (x) { return x !== sty; }), zz = null, ptsH = [];
        rest.forEach(function (x) { var lz2 = levelZ(model, x); if (lz2 !== null && x.indexOf(',') < 0 && !/^[A-Za-z]+\d+$|^\d+[A-Za-z]+$/.test(x)) zz = lz2; });
        rest.forEach(function (x) { var pp = parsePoint(model, x, zz || 0, last); if (pp) { if (zz !== null && x.split(',').length < 3) pp[2] = zz; ptsH.push(pp); } });
        if (ptsH.length < 2) return '✖ HANDRAIL <p1> <p2> [p3…] [level] [' + styles.join('|') + ']';
        addObj(model, { type: 'handrail', a: ptsH[0], b: ptsH[ptsH.length - 1], pts: ptsH, hrStyle: sty ? sty.toLowerCase() : 'pipe2', sec: 'CHS 42.4x3.2' }); return '✔ Handrail (' + (sty || 'pipe2') + ', ' + ptsH.length + ' points)';
      }
      case 'PLATE': { var qa = P(1, 0); if (!qa) return '✖ PLATE <point> <base|cap|gusset|stiffener|spacer|end|splice|fin> L B t'; addObj(model, { type: 'plate', a: qa, plate: (tk[2] || 'gusset').toLowerCase(), L: +tk[3] || 300, B: +tk[4] || 200, t: +tk[5] || 10 }); return '✔ Plate'; }
      case 'GRID': { // GRID X 0 6000 6000 ... (spacings) | GRID Y ...
        var ax = (tk[1] || '').toUpperCase(), vals = tk.slice(2).map(Number).filter(function (v) { return !isNaN(v); }); if ((ax !== 'X' && ax !== 'Y') || !vals.length) return '✖ GRID X|Y <first> <spacing> <spacing> …';
        var pos = [vals[0]]; for (var i = 1; i < vals.length; i++) pos.push(pos[i - 1] + vals[i]);
        model.grids[ax.toLowerCase()] = pos; model.grids['l' + ax.toLowerCase()] = pos.map(function (_, j) { return ax === 'X' ? String(j + 1) : String.fromCharCode(65 + j); });
        return '✔ Grid ' + ax + ': ' + pos.join(', ');
      }
      case 'LEVEL': { var nm = tk[1], lv = +tk[2]; if (!nm || isNaN(lv)) return '✖ LEVEL <name> <z>'; model.levels = model.levels.filter(function (x) { return x.name !== nm; }).concat([{ name: nm, z: lv }]).sort(function (a, b) { return a.z - b.z; }); return '✔ Level ' + nm + ' @ ' + lv; }
      case 'MOVE': case 'M': { var d = (tk[1] || '').split(',').map(Number); if (d.length < 2 || !sel.length) return '✖ select objects, then MOVE dx,dy[,dz]'; if (d.length === 2) d.push(0); model.objects.forEach(function (o) { if (sel.indexOf(o.id) >= 0) moveObj(o, d); }); return '✔ Moved ' + sel.length; }
      case 'COPY': case 'CO': { var dc = (tk[1] || '').split(',').map(Number); if (dc.length < 2 || !sel.length) return '✖ select objects, then COPY dx,dy[,dz] [count]'; if (dc.length === 2) dc.push(0); var c2 = copyObjs(model, sel, dc, +tk[2] || 1); return '✔ Copied ' + c2.length; }
      case 'OFFSET': case 'O': { if (sel.length !== 1) return '✖ select one beam, then OFFSET distance'; var oo = offsetObj(model, sel[0], +tk[1] || 1000); return oo ? '✔ Offset → ' + oo.id : '✖ cannot offset'; }
      case 'MIRROR': case 'MI': { if (!sel.length) return '✖ select objects, then MIRROR X|Y <at>'; mirrorObjs(model, sel, (tk[1] || 'x').toLowerCase(), +tk[2] || 0); return '✔ Mirrored ' + sel.length; }
      case 'DEL': case 'ERASE': case 'E': { var nb = model.objects.length; model.objects = model.objects.filter(function (o) { return sel.indexOf(o.id) < 0; }); return '✔ Deleted ' + (nb - model.objects.length); }
      case 'SECTION': case 'SEC': { if (!sel.length || !sec) return '✖ select objects, then SECTION <name>'; model.objects.forEach(function (o) { if (sel.indexOf(o.id) >= 0) o.sec = sec; }); return '✔ Section ' + sec; }
      case 'UDL': { model.objects.forEach(function (o) { if (sel.indexOf(o.id) >= 0) o.udl = +tk[1]; }); return '✔ UDL ' + tk[1] + ' kN/m on ' + sel.length; }
      case 'ROD': { var ra = P(1, 0), rb = P(2, 0); if (!ra || !rb) return '✖ ROD <p1> <p2> [ROD 20 dia]'; var ro = addObj(model, { type: 'rod', a: ra, b: rb, sec: sec && /^ROD/.test(sec) ? sec : 'ROD 20 dia' }); return '✔ Tie rod ' + ro.id + ' ' + ro.sec; }
      case 'EQUIP': case 'EQ': { // EQUIP <centre> <level|z> L B H W Wop [dyn]
        var ze = levelZ(model, tk[2]), ec = P(1, ze || 0); if (!ec || ze === null) return '✖ EQUIP <centre point> <level|z> L B H W(kN) Wop(kN) [dynamic factor]';
        ec[2] = ze; var eo = addObj(model, { type: 'equipment', a: ec, L: +tk[3] || 2000, B: +tk[4] || 1500, H: +tk[5] || 1500, W: +tk[6] || 20, Wop: +tk[7] || 0, dyn: +tk[8] || 1, name: 'Equipment', support: 'legs4' });
        return '✔ Equipment ' + eo.id + ' (' + eo.W + ' + ' + eo.Wop + ' kN)';
      }
      case 'BRIDGE': case 'GALLERY': { // BRIDGE <start> <end> <level|z> [FOOT|CONVEYOR|PIPE] [WARREN|WARREN_V|PRATT|HOWE|K|VIERENDEEL|GIRDER] [W] [D]
        var zb = levelZ(model, tk[3]); if (zb === null) zb = 0; var b1 = P(1, zb), b2 = P(2, zb);
        if (!b1 || !b2) return '✖ BRIDGE <start> <end> <level|z> [FOOT|CONVEYOR|PIPE] [form] [W mm] [D mm]';
        b1[2] = b2[2] = zb; var rest = tk.slice(4), use = 'foot', form = null, nums = [];
        rest.forEach(function (t) { var T = String(t).toUpperCase(); if (/^(FOOT|CONVEYOR|PIPE)/.test(T)) use = T.indexOf('CONV') === 0 ? 'conveyor' : T.indexOf('PIPE') === 0 ? 'pipe' : 'foot'; else if (BRIDGE_FORMS[T]) form = T; else if (!isNaN(+t)) nums.push(+t); });
        var bo = addObj(model, { type: 'bridge', a: b1, b: b2, use: use, form: form || BRIDGE_USES[use].form, W: nums[0] || BRIDGE_USES[use].W, D: nums[1] || BRIDGE_USES[use].D, support: 'bearing' });
        return '✔ ' + BRIDGE_USES[use].name + ' ' + bo.id + ' – ' + BRIDGE_FORMS[bo.form].name + ', ' + (dist(b1, b2) / 1000).toFixed(1) + ' m span';
      }
      case 'CRANE': { // CRANE <rail A start> <rail A end> <level|z> span cap [section]
        var zc = levelZ(model, tk[3]), c1 = P(1, zc || 0), c2 = P(2, zc || 0); if (!c1 || !c2 || zc === null) return '✖ CRANE <railA start> <railA end> <rail level|z> <span mm> <capacity t> [section]';
        c1[2] = c2[2] = zc; var co = addObj(model, { type: 'crane', a: c1, b: c2, span: +tk[4] || 15000, cap: +tk[5] || 10, wheelBase: 3500, hook: 1000, railKg: 30, sec: sec || 'ISMB 500' });
        return '✔ Crane runway ' + co.id + ' – ' + co.cap + ' t, span ' + co.span;
      }
      case 'HELP': case '?': return 'BRIDGE, ROD, EQUIP, CRANE, COL, BEAM, TIE, WINDBEAM, CROSSOVER, BRACE, TRUSS, WG, PLATFORM, WALKWAY, LADDER, STAIR, HANDRAIL (styles ' + Object.keys(HR_STYLES).join('/') + '), PLATE, GRID, LEVEL, MOVE, COPY, OFFSET, MIRROR, DEL, SECTION, UDL, UNDO, REDO – points: grid (A1), x,y,z or @dx,dy,dz; levels by name (FL1) or z.';
    }
    return '✖ Unknown command "' + cmd + '" – type HELP';
  }

  /** sample: two-storey platform structure with stair, ladder, walkway, crossover, wind girder */
  function sample() {
    var m = newModel(), g = m.grids;
    for (var i = 0; i < g.x.length; i++) for (var j = 0; j < g.y.length; j++) addObj(m, { type: 'column', a: [g.x[i], g.y[j], 0], b: [g.x[i], g.y[j], 8000], sec: 'ISHB 350' });
    [4000, 8000].forEach(function (z) {
      for (var i2 = 0; i2 < g.x.length - 1; i2++) for (var j2 = 0; j2 < g.y.length; j2++) addObj(m, { type: 'beam', a: [g.x[i2], g.y[j2], z], b: [g.x[i2 + 1], g.y[j2], z], role: 'floor', sec: 'ISMB 350' });
      for (var i3 = 0; i3 < g.x.length; i3++) for (var j3 = 0; j3 < g.y.length - 1; j3++) addObj(m, { type: 'beam', a: [g.x[i3], g.y[j3], z], b: [g.x[i3], g.y[j3 + 1], z], role: i3 % 3 === 0 ? 'floor' : 'tie', sec: i3 % 3 === 0 ? 'ISMB 300' : 'ISMC 200' });
    });
    addObj(m, { type: 'platform', a: [0, 0, 4000], b: [6000, 6000, 4000], sec: 'ISMC 300', joist: 1000, joistSec: 'ISMB 250' });
    addObj(m, { type: 'stair', a: [7000, -3200, 0], b: [7000, -200, 4000], width: 900, sec: 'ISMC 200' });
    addObj(m, { type: 'ladder', a: [18600, 12000, 4000], b: [18600, 12000, 8000], dir: 0 });
    addObj(m, { type: 'walkway', a: [0, 12600, 8000], b: [18000, 12600, 8000], width: 1000, sec: 'ISMC 200', span: 6000 });
    addObj(m, { type: 'beam', a: [12000, 6000, 8000], b: [12000, 12000, 8000], role: 'crossover', sec: 'ISMB 250' });
    addObj(m, { type: 'windgirder', a: [0, 0, 8000], b: [18000, 0, 8000], width: 1500, sec: 'ISMC 150', web: 'ISA 65x65x6' });
    for (var b = 0; b < 2; b++) addObj(m, { type: 'beam', a: [0, 6000 * b, 0], b: [0, 6000 * (b + 1), 4000], role: 'bracing', sec: 'ISA 75x75x6' });
    return m;
  }

  /** sample: industrial crane bay (built-up columns, EOT runway, rod bracing) + equipment platform */
  /** auto-size failing members: lightest heavier section of the same family (then the next family up);
   *  bridge objects are sized per member group (top chord, diagonals …). analyseFn(model) → B */
  var NEXT_FAM = { ISWB: 'WPB', NPB: 'WPB', ISMC: 'ISMB', ISA: '2ISA', ISMB: 'ISWB', ISHB: 'WPB', ISLB: 'ISMB', ISJB: 'ISMB', ISLC: 'ISMC', ISJC: 'ISMC', ISUA: '2ISA', SHS: 'RHS' };
  function autoSize(model, analyseFn, maxIt) {
    var changed = 0, B = analyseFn(model);
    for (var it = 0; it < (maxIt || 40); it++) {
      var bad = {};
      B.members.forEach(function (m) {
        if (!m.res || m.res.util <= 1) return;
        var o = model.objects.filter(function (x) { return x.id === m.obj; })[0]; if (!o) return;
        if (o.type === 'bridge') bad[m.obj + '|g|' + m.grp] = 1;
        else bad[m.obj + '|' + (m.role === 'joist' ? 'joistSec' : m.role === 'web' || m.role === 'strut' ? 'web' : 'sec')] = 1;
      });
      var keys = Object.keys(bad); if (!keys.length) break;
      keys.forEach(function (key) {
        var p = key.split('|'), o = model.objects.filter(function (x) { return x.id === +p[0]; })[0];
        var curName = p[1] === 'g' ? bridgeSec(o, p[2]) : (o[p[1]] || o.sec), cur = S.get(curName); if (!cur) return;
        var list = S.LIB.filter(function (s) { return s.family === cur.family && s.w > cur.w; }).sort(function (a, b) { return a.w - b.w; });
        if (cur.family === 'BU') { var bh = Math.min(3000, cur.h + 100), btf = Math.min(40, cur.tf + 2), bb2 = Math.min(800, cur.b + 25), btw = Math.max(cur.tw, Math.ceil(bh / 150)); list = [S.get('BU ' + bh + 'x' + bb2 + 'x' + btf + '/' + btw)].filter(Boolean); }
        if (!list.length && NEXT_FAM[cur.family]) list = S.LIB.filter(function (s) { return s.family === NEXT_FAM[cur.family] && s.w > cur.w * 0.9; }).sort(function (a, b) { return a.w - b.w; });
        if (!list.length) return;
        if (p[1] === 'g') { o.secs = o.secs || {}; o.secs[p[2]] = list[0].name; } else o[p[1]] = list[0].name;
        changed++;
      });
      B = analyseFn(model);
    }
    return { changed: changed, B: B };
  }
  function sampleBridge() {
    var m = newModel();
    m.name = 'Conveyor gallery on trestles + pipe bridge';
    m.grids = { x: [0, 30000], y: [0, 16000], lx: ['1', '2'], ly: ['A', 'B'] };
    m.levels = [{ name: 'GL', z: 0 }, { name: 'PB', z: 7000 }, { name: 'CG', z: 9000 }];
    m.settings = { wind: { mode: 'open' } };
    addObj(m, { type: 'bridge', a: [0, 0, 9000], b: [30000, 0, 9000], use: 'conveyor', form: 'WARREN_V', W: 3500, D: 3000, support: 'trestle', gl: 0 });
    addObj(m, { type: 'bridge', a: [0, 16000, 7000], b: [18000, 16000, 7000], use: 'pipe', form: 'PRATT', W: 2000, D: 2000, support: 'bearing' });
    return m;
  }
  function sampleIndustrial() {
    var m = newModel();
    m.name = 'Industrial crane bay + equipment platform';
    m.grids = { x: [0, 6000, 12000, 18000, 24000, 30000], y: [0, 6000, 12000, 18000], lx: ['1', '2', '3', '4', '5', '6'], ly: ['A', 'B', 'C', 'D'] };
    m.levels = [{ name: 'GL', z: 0 }, { name: 'EQ', z: 4000 }, { name: 'RL', z: 8000 }, { name: 'TOS', z: 10000 }];
    var g = m.grids;
    g.x.forEach(function (x) { [0, 18000].forEach(function (y) { addObj(m, { type: 'column', a: [x, y, 0], b: [x, y, 10000], sec: 'BU 600x300x16/10', rot: 90 }); }); }); // web along the frame (Y)
    m.settings = { wind: { mode: 'clad' } };
    g.x.forEach(function (x) { addObj(m, { type: 'beam', a: [x, 0, 10000], b: [x, 18000, 10000], role: 'floor', sec: 'BU 700x250x14/8', udl: 4 }); });
    [0, 18000].forEach(function (y) { for (var i = 0; i < g.x.length - 1; i++) addObj(m, { type: 'beam', a: [g.x[i], y, 10000], b: [g.x[i + 1], y, 10000], role: 'tie', sec: 'ISMB 300' }); });
    [0, 18000].forEach(function (y) { [[0, 6000], [24000, 30000]].forEach(function (bx) {
      addObj(m, { type: 'rod', a: [bx[0], y, 0], b: [bx[1], y, 8000], sec: 'ROD 32 dia' }); addObj(m, { type: 'rod', a: [bx[1], y, 0], b: [bx[0], y, 8000], sec: 'ROD 32 dia' });
      addObj(m, { type: 'rod', a: [bx[0], y, 8000], b: [bx[1], y, 10000], sec: 'ROD 25 dia' }); addObj(m, { type: 'rod', a: [bx[1], y, 8000], b: [bx[0], y, 10000], sec: 'ROD 25 dia' }); }); });
    addObj(m, { type: 'crane', a: [0, 0, 8000], b: [30000, 0, 8000], span: 18000, cap: 10, wheelBase: 3500, hook: 1000, railKg: 30, sec: 'BU 600x300x16/10' });
    // equipment platform (grids 3-4 / B-C) on its own columns
    [[12000, 6000], [18000, 6000], [12000, 12000], [18000, 12000]].forEach(function (p) { addObj(m, { type: 'column', a: [p[0], p[1], 0], b: [p[0], p[1], 4000], sec: 'ISHB 350' }); });
    addObj(m, { type: 'platform', a: [12000, 6000, 4000], b: [18000, 12000, 4000], sec: 'ISMB 400', joist: 1000, joistSec: 'ISMB 300', handrail: true });
    addObj(m, { type: 'equipment', a: [15000, 9000, 4000], L: 2400, B: 1600, H: 1800, legX: 2000, legY: 2000, W: 40, Wop: 30, dyn: 1.25, name: 'Pump-motor skid', support: 'legs4' });
    [[[12000, 6000], [18000, 6000]], [[12000, 12000], [18000, 12000]], [[12000, 6000], [12000, 12000]], [[18000, 6000], [18000, 12000]]].forEach(function (e) {
      addObj(m, { type: 'rod', a: [e[0][0], e[0][1], 0], b: [e[1][0], e[1][1], 4000], sec: 'ROD 20 dia' }); addObj(m, { type: 'rod', a: [e[1][0], e[1][1], 0], b: [e[0][0], e[0][1], 4000], sec: 'ROD 20 dia' }); });
    addObj(m, { type: 'ladder', a: [11400, 9000, 0], b: [11400, 9000, 4000], dir: 0 });
    return m;
  }

  /** handrail along the plan edge of selected beams (one rail run per beam) */
  function handrailOnBeams(model, ids, style) {
    var made = 0;
    ids.forEach(function (id) { var o = model.objects.filter(function (x) { return x.id === id; })[0]; if (!o || o.type !== 'beam') return; addObj(model, { type: 'handrail', a: o.a.slice(), b: o.b.slice(), pts: [o.a.slice(), o.b.slice()], hrStyle: style || 'pipe2', sec: 'CHS 42.4x3.2' }); made++; });
    return made;
  }
  var api = { autoSize: autoSize, sampleBridge: sampleBridge, BRIDGE_USES: BRIDGE_USES, BRIDGE_FORMS: BRIDGE_FORMS, BRIDGE_GROUPS: BRIDGE_GROUPS, oriOptions: oriOptions, memberFrame: memberFrame, memberPhys: memberPhys, centroidShift: centroidShift, bridgeGeom: bridgeGeom, bridgeSec: bridgeSec, secKind: secKind, sampleIndustrial: sampleIndustrial, craneData: craneData, craneRails: craneRails, equipLegs: equipLegs, beamUnder: beamUnder, runwayDefl: runwayDefl, HR_STYLES: HR_STYLES, handrailOnBeams: handrailOnBeams, TYPES: TYPES, ROLES: ROLES, PLATES: PLATES, newModel: newModel, sample: sample, expand: expand, build: build, analyse: analyse, bom: bom, History: History,
    addObj: addObj, moveObj: moveObj, setSpacing: setSpacing, mapObjPts: mapObjPts, copyObjs: copyObjs, offsetObj: offsetObj, mirrorObjs: mirrorObjs, command: command, parsePoint: parsePoint, clone: clone };
  if (node) module.exports = api; else root.Modeller = api;
})(this);
