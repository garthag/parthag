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
    handrail: { name: 'Handrail', color: '#9be15d', sec: 'CHS 42.4x3.2' }
  };
  var ROLES = { floor: 'Floor beam', tie: 'Tie beam', wind: 'Wind girder beam', crossover: 'Cross-over beam', bracing: 'Bracing', strut: 'Strut', joist: 'Joist', stringer: 'Stringer', handrail: 'Handrail', chord: 'Chord', web: 'Web' };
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
  function expand(o) {
    var M = [], items = [], sec = o.sec || TYPES[o.type].sec;
    function m(a, b, s, role) { M.push({ a: a, b: b, sec: s, role: role || o.role || o.type, obj: o.id }); }
    var i, n;
    switch (o.type) {
      case 'column':
        m(o.a, o.b, sec, 'column');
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
      case 'plate': items.push({ kind: o.plate || 'gusset', obj: o.id, at: o.a, L: o.L || 300, B: o.B || 200, t: o.t || 10, desc: (PLATES[o.plate] || 'Plate') + ' ' + (o.L || 300) + '×' + (o.B || 200) + '×' + (o.t || 10) }); break;
    }
    return { members: M, items: items };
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
    var members = [], items = [];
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
    B.members.forEach(function (m) {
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
      var horiz = Math.abs(m.a[2] - m.b[2]) < 1;
      [m.a, m.b].forEach(function (p) { var c = colAt(p); if (c && horiz) { c.P += m.Vu; c.feeds.push(m.id); } });
      var s = S.get(m.sec);
      if (!s || !s.Iz || s.type === 'ROD') return;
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

  /* ---------- BOM ---------- */
  function bom(B) {
    var bySec = {}, marks = {}, plates = [], misc = {};
    B.members.forEach(function (m) {
      var k = m.sec; if (!bySec[k]) bySec[k] = { sec: k, n: 0, len: 0, wt: 0 };
      bySec[k].n++; bySec[k].len += m.L / 1000; bySec[k].wt += m.wt;
      var mk = m.role + '|' + m.sec + '|' + Math.round(m.L / 5) * 5;
      if (!marks[mk]) marks[mk] = { role: m.role, sec: m.sec, L: Math.round(m.L / 5) * 5, qty: 0, wt: m.wt };
      marks[mk].qty++;
    });
    var pref = { column: 'C', floor: 'B', tie: 'TB', wind: 'WG', crossover: 'XB', bracing: 'BR', strut: 'ST', joist: 'J', stringer: 'SG', handrail: 'HR', hrpost: 'HP', chord: 'CH', web: 'W', stile: 'LS', rung: 'RG', cage: 'CG', tread: 'TR' }, cnt = {};
    var mlist = Object.keys(marks).map(function (k) { return marks[k]; }).sort(function (a, b) { return a.role < b.role ? -1 : a.role > b.role ? 1 : b.L - a.L; });
    mlist.forEach(function (x) { var p = pref[x.role] || 'M'; cnt[p] = (cnt[p] || 0) + 1; x.mark = p + cnt[p]; });
    B.items.forEach(function (it) {
      if (it.kind === 'grating') misc.grating = (misc.grating || 0) + it.area;
      else if (it.kind === 'toe') misc.toe = (misc.toe || 0) + it.len;
      else if (it.kind === 'hr') { misc.hr = (misc.hr || 0) + it.len; misc.hrPosts = (misc.hrPosts || 0) + it.posts; }
      else if (it.kind === 'hoop') misc.hoops = (misc.hoops || 0) + 1;
      else if (it.kind === 'tread') misc.treads = (misc.treads || 0) + it.n;
      else if (it.kind === 'gusset' && it.n) misc.gussets = (misc.gussets || 0) + it.n;
      else plates.push({ desc: it.desc, L: it.L, B: it.B, t: it.t, wt: (it.L || 0) * (it.B || 0) * (it.t || 0) * 7.85e-6 });
    });
    var secs = Object.keys(bySec).map(function (k) { return bySec[k]; }).sort(function (a, b) { return b.wt - a.wt; });
    var total = secs.reduce(function (a, s) { return a + s.wt; }, 0) + plates.reduce(function (a, p) { return a + p.wt; }, 0) + (misc.grating || 0) * 35 + (misc.toe || 0) * 4.71 + (misc.hoops || 0) * 5.2 + (misc.treads || 0) * 9 + (misc.gussets || 0) * 6;
    return { sections: secs, marks: mlist, plates: plates, misc: misc, total: total };
  }

  /* ---------- editing operations ---------- */
  function History(model) { this.stack = [clone(model)]; this.pos = 0; }
  History.prototype.push = function (m) { this.stack = this.stack.slice(0, this.pos + 1); this.stack.push(clone(m)); if (this.stack.length > 80) this.stack.shift(); this.pos = this.stack.length - 1; };
  History.prototype.undo = function () { if (this.pos > 0) this.pos--; return clone(this.stack[this.pos]); };
  History.prototype.redo = function () { if (this.pos < this.stack.length - 1) this.pos++; return clone(this.stack[this.pos]); };

  function addObj(model, o) { o.id = model.nextId++; if (!o.sec && TYPES[o.type]) o.sec = TYPES[o.type].sec; model.objects.push(o); return o; }
  function moveObj(o, d) { ['a', 'b'].forEach(function (k) { if (o[k]) o[k] = add3(o[k], d); }); }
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
    var secMatch = /((?:2-)?IS[A-Z]{1,2} [\dx.]+|SHS [\dx.]+|RHS [\dx.]+|CHS [\dx.]+|ROD \d+ dia|[ZC] [\dx.]+)$/i.exec(raw);
    var sec = secMatch ? secMatch[1].toUpperCase().replace('DIA', 'dia').replace(/^(.)HS/, function (x) { return x; }) : null;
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
      case 'HELP': case '?': return 'COL, BEAM, TIE, WINDBEAM, CROSSOVER, BRACE, TRUSS, WG, PLATFORM, WALKWAY, LADDER, STAIR, HANDRAIL (styles ' + Object.keys(HR_STYLES).join('/') + '), PLATE, GRID, LEVEL, MOVE, COPY, OFFSET, MIRROR, DEL, SECTION, UDL, UNDO, REDO – points: grid (A1), x,y,z or @dx,dy,dz; levels by name (FL1) or z.';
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

  /** handrail along the plan edge of selected beams (one rail run per beam) */
  function handrailOnBeams(model, ids, style) {
    var made = 0;
    ids.forEach(function (id) { var o = model.objects.filter(function (x) { return x.id === id; })[0]; if (!o || o.type !== 'beam') return; addObj(model, { type: 'handrail', a: o.a.slice(), b: o.b.slice(), pts: [o.a.slice(), o.b.slice()], hrStyle: style || 'pipe2', sec: 'CHS 42.4x3.2' }); made++; });
    return made;
  }
  var api = { HR_STYLES: HR_STYLES, handrailOnBeams: handrailOnBeams, TYPES: TYPES, ROLES: ROLES, PLATES: PLATES, newModel: newModel, sample: sample, expand: expand, build: build, analyse: analyse, bom: bom, History: History,
    addObj: addObj, moveObj: moveObj, copyObjs: copyObjs, offsetObj: offsetObj, mirrorObjs: mirrorObjs, command: command, parsePoint: parsePoint, clone: clone };
  if (node) module.exports = api; else root.Modeller = api;
})(this);
