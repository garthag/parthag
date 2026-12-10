/* Lattice / box girder designer (all input dimensions in mm, loads in kN).
 *
 * Box girder: two chords (e.g. ISMB 200) placed with the web horizontal so the
 *   flanges form the front and back faces; lacing angles are welded on BOTH
 *   faces (two lacing planes). Box width = chord depth h.
 * Lattice girder: single plane; chords with web vertical, lacing welded to
 *   gusset plates on the chord inner flange.
 * Lacing patterns: WARREN (single lacing), PRATT (N-girder: verticals +
 *   diagonals), XDOUBLE (double / cross lacing).
 * Analysis: 2D frame, chords continuous (frame members), lacing pin-jointed.
 * Design: IS 800:2007 – chords cl 7, 8, 9.3; lacing cl 6, 7.5, 7.6;
 *   fillet welds cl 10.5 (balanced welds for angles); gussets cl 6.4 / Whitmore.
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var S = node ? require('./sections.js') : root.Sections;
  var AN = node ? require('./analysis.js') : root.Analysis;
  var DS = node ? require('./design.js') : root.Design;
  var GM0 = 1.10, GMW = 1.25, E = 2e8;

  var DEFAULTS = {
    mark: 'LG1', title: 'Box lattice girder', type: 'BOX', pattern: 'WARREN',
    L: 12000, D: 900, spacingMode: 'spacing', spacing: 900, angleDeg: 50,
    topChord: 'ISMB 200', botChord: 'ISMB 200', lacing: 'ISA 50x50x6', lacingType: 'single', vertical: 'ISA 50x50x6',
    conn: 'auto', weldSize: 0, grade: 'E250',
    udl: 20, p1x: 0, p1: 0, p2x: 0, p2: 0, loadFactor: 1.5, selfWeight: true,
    topRestraint: 3000, botRestraint: 3000, deflLimit: 300, support: 'bottom',
    stockLength: 12000, qty: 1
  };
  var PATTERNS = { WARREN: 'Warren (single lacing)', PRATT: 'N-type / Pratt (verticals + diagonals)', XDOUBLE: 'Double lacing (X)' };
  var TYPES = { BOX: 'Box girder (lacing on both faces)', LATTICE: 'Lattice girder (single plane, gussets)' };

  function merge(inp) { var o = {}; Object.keys(DEFAULTS).forEach(function (k) { var v = inp && inp[k]; o[k] = (v === undefined || v === '' || v === null || (typeof DEFAULTS[k] === 'number' && isNaN(+v))) ? DEFAULTS[k] : (typeof DEFAULTS[k] === 'number' ? +v : (typeof DEFAULTS[k] === 'boolean' ? (v === true || v === 'true') : v)); }); return o; }
  function up(x, s) { return Math.ceil(x / s - 1e-9) * s; }
  function minWeld(t) { return t <= 10 ? 3 : t <= 20 ? 5 : t <= 32 ? 6 : 8; }
  function fwd(fu) { return fu / (Math.sqrt(3) * GMW); }

  /** lacing section used for one plane (single or double angle) */
  function lacingSec(name, kind) {
    var s = S.get(name) || S.get('ISA 50x50x6');
    if (s.type === 'L' && kind === 'double') return S.get('2-ISA ' + s.h + 'x' + s.b + 'x' + s.t) || s;
    return s;
  }

  function geometry(g) {
    var D = g.D, L = g.L, n, s;
    if (g.spacingMode === 'angle') {
      var th = Math.max(20, Math.min(75, g.angleDeg)) * Math.PI / 180;
      s = g.pattern === 'WARREN' ? 2 * D / Math.tan(th) : D / Math.tan(th);
      n = Math.max(2, Math.round(L / s));
    } else n = Math.max(2, Math.round(L / Math.max(100, g.spacing)));
    s = L / n;
    var nodes = [], top = [], bot = [], mem = [];
    function N(x, y) { nodes.push({ x: x, y: y }); return nodes.length - 1; }
    var i;
    for (i = 0; i <= n; i++) bot.push(N(i * s, 0));
    if (g.pattern === 'WARREN') {
      top.push(N(0, D)); for (i = 0; i < n; i++) top.push(N((i + 0.5) * s, D)); top.push(N(L, D));
    } else for (i = 0; i <= n; i++) top.push(N(i * s, D));
    for (i = 0; i < top.length - 1; i++) mem.push({ a: top[i], b: top[i + 1], role: 'TC' });
    for (i = 0; i < bot.length - 1; i++) mem.push({ a: bot[i], b: bot[i + 1], role: 'BC' });
    mem.push({ a: bot[0], b: top[0], role: 'END' }); mem.push({ a: bot[n], b: top[top.length - 1], role: 'END' });
    if (g.pattern === 'WARREN') {
      for (i = 0; i < n; i++) { mem.push({ a: bot[i], b: top[i + 1], role: 'DIA' }); mem.push({ a: top[i + 1], b: bot[i + 1], role: 'DIA' }); }
    } else if (g.pattern === 'PRATT') {
      for (i = 1; i < n; i++) mem.push({ a: bot[i], b: top[i], role: 'VER' });
      for (i = 0; i < n; i++) {
        var xc = (i + 0.5) * s;
        if (Math.abs(xc - L / 2) < 1) { mem.push({ a: top[i], b: bot[i + 1], role: 'DIA' }); mem.push({ a: bot[i], b: top[i + 1], role: 'DIA' }); }
        else if (xc < L / 2) mem.push({ a: top[i], b: bot[i + 1], role: 'DIA' });
        else mem.push({ a: bot[i], b: top[i + 1], role: 'DIA' });
      }
    } else { // XDOUBLE
      for (i = 0; i < n; i++) { mem.push({ a: top[i], b: bot[i + 1], role: 'DIA' }); mem.push({ a: bot[i], b: top[i + 1], role: 'DIA' }); }
    }
    var dx = g.pattern === 'WARREN' ? s / 2 : s;
    return { nodes: nodes, top: top, bot: bot, members: mem, n: n, s: s, theta: Math.atan2(D, dx) };
  }

  function run(raw) {
    var g = merge(raw), out = { inp: g, warnings: [], checks: [] };
    var tc = S.get(g.topChord), bc = S.get(g.botChord);
    if (!tc || !bc) throw new Error('Unknown chord section.');
    var box = g.type === 'BOX', planes = box ? 2 : 1;
    var lac = lacingSec(g.lacing, g.lacingType), ver = lacingSec(g.vertical || g.lacing, g.lacingType);
    var geo = geometry(g); out.geo = geo;
    var thetaDeg = geo.theta * 180 / Math.PI;
    // ---------------- model (m, kN) ----------------
    var model = { nodes: geo.nodes.map(function (p) { return { x: p.x / 1000, y: p.y / 1000 }; }), members: [] };
    var supL = g.support === 'top' ? geo.top[0] : geo.bot[0], supR = g.support === 'top' ? geo.top[geo.top.length - 1] : geo.bot[geo.bot.length - 1];
    model.nodes[supL].fix = [1, 1, 0]; model.nodes[supR].fix = [0, 1, 0];
    model.supports = [supL, supR];
    geo.members.forEach(function (m) {
      var sec = m.role === 'TC' ? tc : m.role === 'BC' ? bc : m.role === 'VER' || m.role === 'END' ? ver : lac;
      var chord = m.role === 'TC' || m.role === 'BC';
      // in-plane stiffness: box chord bends about its minor axis
      var I = chord ? (box ? sec.Iy : sec.Iz) : 0;
      model.members.push({ i: m.a, j: m.b, E: E, A: sec.A * (chord ? 1 : planes) * 1e-6, I: (I || 1) * 1e-12, pin: !chord, role: m.role, sec: sec });
    });
    // ---------------- loads ----------------
    var swChord = (tc.w + bc.w) * 9.81e-3; // kN/m
    var lacLen = 0; geo.members.forEach(function (m) { if (m.role !== 'TC' && m.role !== 'BC') { var a = geo.nodes[m.a], b = geo.nodes[m.b]; lacLen += Math.hypot(b.x - a.x, b.y - a.y) / 1000; } });
    var swLac = lac.w * 9.81e-3 * lacLen * planes / (g.L / 1000);
    var sw = g.selfWeight ? swChord + swLac * 1.10 : 0; // +10 % gussets & welds
    function loadCase(f) {
      var lc = { udl: [], nodal: [] };
      model.members.forEach(function (m, mi) {
        if (m.role === 'TC') lc.udl.push({ m: mi, qx: 0, qy: -f * (g.udl + (g.selfWeight ? tc.w * 9.81e-3 + swLac * 1.1 : 0)) });
        if (m.role === 'BC' && g.selfWeight) lc.udl.push({ m: mi, qx: 0, qy: -f * bc.w * 9.81e-3 });
      });
      [[g.p1x, g.p1], [g.p2x, g.p2]].forEach(function (p) {
        if (!(p[1] > 0)) return;
        var best = geo.top.reduce(function (a, n) { return Math.abs(geo.nodes[n].x - p[0]) < Math.abs(geo.nodes[a].x - p[0]) ? n : a; }, geo.top[0]);
        lc.nodal.push({ n: best, fy: -f * p[1] });
      });
      return lc;
    }
    var rU = AN.analyse(model, loadCase(g.loadFactor)), rS = AN.analyse(model, loadCase(1.0));
    out.model = model; out.res = rU;
    var totalLoad = (g.udl + sw) * g.L / 1000 + (g.p1 > 0 ? g.p1 : 0) + (g.p2 > 0 ? g.p2 : 0);
    out.loads = { sw: sw, swChord: swChord, swLac: swLac, total: totalLoad, factored: totalLoad * g.loadFactor, Mmax: 0, Vmax: 0 };
    // beam-theory check values
    out.loads.Mbeam = (g.udl + sw) * g.loadFactor * Math.pow(g.L / 1000, 2) / 8;
    // ---------------- member forces & design ----------------
    var fy = S.fyOf(g.grade, 16), fu = S.fuOf(g.grade);
    var memRes = [];
    model.members.forEach(function (m, mi) {
      var mr = rU.members[mi], L = mr.L * 1000, n = 11, Nmin = 0, Nmax = 0, Mx = 0, Vx = 0;
      for (var k = 0; k < n; k++) { var f = AN.forcesAt(mr, mr.L * k / (n - 1)); Nmin = Math.min(Nmin, f.N); Nmax = Math.max(Nmax, f.N); Mx = Math.max(Mx, Math.abs(f.M)); Vx = Math.max(Vx, Math.abs(f.V)); }
      var chord = m.role === 'TC' || m.role === 'BC', r;
      if (chord) {
        var restr = (m.role === 'TC' ? g.topRestraint : (g.botRestraint || g.L)) || g.L;
        var F = { N: Nmin < -1e-6 ? Nmin : Nmax, Mz: box ? 0 : Mx, My: box ? Mx : 0, V: Vx };
        var slim = F.N < 0 ? 180 : 400;
        var Lr = box ? { KLz: Math.max(restr, L), KLy: L, LLT: 0, slLimit: slim } : { KLz: L, KLy: Math.max(restr, L), LLT: Math.max(restr, L), slLimit: slim };
        r = DS.beamColumn(m.sec, g.grade, F, Lr);
        r.forces = F;
      } else {
        // force per lacing plane; lacing effective length 0.7 L (welded, cl 7.6.6.3)
        r = DS.trussMember(m.sec, g.grade, { C: -Nmin / planes, T: Nmax / planes, M: 0 }, { L: L, KLz: 0.7 * L, KLy: 0.7 * L, nb: 2, wind: false });
        var ang = Math.abs(Math.atan2(model.nodes[m.j].y - model.nodes[m.i].y, model.nodes[m.j].x - model.nodes[m.i].x) * 180 / Math.PI);
        if (ang > 90) ang = 180 - ang;
        if (m.role === 'DIA') {
          r.checks.push({ name: 'Lacing inclination 40°–70°', clause: 'cl 7.6.4', demand: ang, capacity: 70, unit: '°', ratio: ang < 40 ? 40 / ang : ang / 70, note: ang.toFixed(1) + '° to chord axis' });
          var lr = 0.7 * L / m.sec.rmin;
          r.checks.push({ name: 'Lacing slenderness ≤ 145', clause: 'cl 7.6.6.3', demand: lr, capacity: 145, unit: '', ratio: lr / 145, note: 'KL = 0.7 L (welded)' });
          r.util = r.checks.reduce(function (a, c) { return Math.max(a, c.ratio); }, 0);
        }
        r.forces = { C: -Nmin / planes, T: Nmax / planes };
        r.angle = ang;
      }
      memRes.push({ mi: mi, role: m.role, sec: m.sec, L: L, N: Math.abs(Nmin) > Nmax ? Nmin : Nmax, Nmin: Nmin, Nmax: Nmax, M: Mx, V: Vx, res: r });
    });
    out.members = memRes;
    function worst(roles) { var w = null; memRes.forEach(function (x) { if (roles.indexOf(x.role) >= 0 && (!w || x.res.util > w.res.util)) w = x; }); return w; }
    out.groups = [
      { id: 'TC', label: 'Top chord', sec: tc, w: worst(['TC']) },
      { id: 'BC', label: 'Bottom chord', sec: bc, w: worst(['BC']) },
      { id: 'DIA', label: 'Lacing diagonals (' + g.lacingType + ')', sec: lac, w: worst(['DIA']) },
      { id: 'VER', label: g.pattern === 'PRATT' ? 'Verticals & end posts' : 'End posts', sec: ver, w: worst(['VER', 'END']) }
    ].filter(function (x) { return x.w; });
    out.groups.forEach(function (x) { x.util = x.w.res.util; x.pass = x.util <= 1.0; });
    // deflection (service) at mid-span bottom chord
    var mid = geo.bot.reduce(function (a, n) { return Math.abs(geo.nodes[n].x - g.L / 2) < Math.abs(geo.nodes[a].x - g.L / 2) ? n : a; }, geo.bot[0]);
    var defl = Math.abs(rS.D[mid * 3 + 1]) * 1000, dlim = g.L / g.deflLimit;
    out.serv = { defl: defl, lim: dlim, ratio: defl / dlim };
    out.allPass = out.groups.every(function (x) { return x.pass; }) && out.serv.ratio <= 1;
    out.loads.Mmax = Math.max.apply(null, memRes.filter(function (x) { return x.role === 'BC'; }).map(function (x) { return Math.abs(x.N); })) * g.D / 1000;
    out.loads.Vmax = Math.max(Math.abs(rU.R[supL * 3 + 1]), Math.abs(rU.R[supR * 3 + 1]));
    out.reactions = { left: rU.R[supL * 3 + 1], right: rU.R[supR * 3 + 1], H: rU.R[supL * 3] };

    // ---------------- connections: welds & gussets ----------------
    var fw = fwd(Math.min(fu, 410));
    var hb = function (sec) { return box ? sec.b : sec.h; }; // chord band seen in elevation
    var nodeConn = {};
    memRes.forEach(function (x) { if (x.role === 'TC' || x.role === 'BC') return; var m = model.members[x.mi]; [m.i, m.j].forEach(function (nd) { (nodeConn[nd] = nodeConn[nd] || []).push(x); }); });
    var welds = [], needGusset = g.type === 'LATTICE' || g.conn === 'gusset';
    function weldFor(x) {
      var s1 = x.sec.type === '2L' ? x.sec.single : x.sec, t = s1.t || s1.tf, b = s1.b || s1.h, c = s1.cy || b / 2;
      var F = Math.max(Math.abs(x.res.forces.C || 0), Math.abs(x.res.forces.T || 0)) / (x.sec.type === '2L' ? 2 : 1); // per angle
      var chordT = Math.max(tc.tf, bc.tf);
      var smax = Math.max(3, Math.floor(t - 1.5)), smin = Math.min(smax, Math.max(minWeld(Math.max(chordT, t)), 3));
      var s = g.weldSize > 0 ? Math.min(g.weldSize, smax) : Math.min(smax, Math.max(smin, 4));
      var Lw = F * 1e3 / (0.7 * s * fw);
      var heel = up(Math.max(Lw * (b - c) / b + 2 * s, 4 * s, 40), 5), toe = up(Math.max(Lw * c / b + 2 * s, 4 * s, 40), 5);
      // available overlap on the chord face (box, direct weld)
      var ang = (x.res.angle || 90) * Math.PI / 180, chordSec = x.sec === null ? tc : tc;
      var overlap = Math.floor((hb(chordSec) - 10) / Math.max(Math.sin(ang), 0.3));
      return { F: F, s: s, Lw: Lw, heel: heel, toe: toe, total: heel + toe, overlap: overlap, fits: Math.max(heel, toe) <= overlap - 5, t: t, b: b, c: c };
    }
    memRes.forEach(function (x) { if (x.role === 'TC' || x.role === 'BC') return; x.weld = weldFor(x); if (!x.weld.fits && g.conn === 'auto' && box) needGusset = true; });
    if (g.conn === 'direct' && memRes.some(function (x) { return x.weld && !x.weld.fits; })) out.warnings.push('Direct welding chosen but required weld length exceeds the overlap on the chord flange – use gussets or a larger weld/angle.');
    out.useGusset = needGusset && g.conn !== 'direct';
    // gusset per node
    var gussets = [];
    if (out.useGusset) {
      Object.keys(nodeConn).forEach(function (k) {
        var nd = +k, P = geo.nodes[nd], isTop = P.y > g.D / 2, chordSec = isTop ? tc : bc, face = (isTop ? -1 : 1) * hb(chordSec) / 2; // inner face offset
        var pts = [], members = [];
        nodeConn[nd].forEach(function (x) {
          var m = model.members[x.mi], oth = m.i === nd ? m.j : m.i, Q = geo.nodes[oth];
          var L = Math.hypot(Q.x - P.x, Q.y - P.y), ux = (Q.x - P.x) / L, uy = (Q.y - P.y) / L, nx = -uy, ny = ux;
          var sinA = Math.max(Math.abs(uy), 0.3), setb = (Math.abs(face) + 15) / sinA;
          var zone = Math.max(x.weld.heel, x.weld.toe) + 10, half = x.weld.b / 2 + 10;
          [[setb, half], [setb, -half], [setb + zone, half], [setb + zone, -half]].forEach(function (q) { pts.push([ux * q[0] + nx * q[1], uy * q[0] + ny * q[1]]); });
          members.push({ mi: x.mi, setback: setb, zone: zone, ux: ux, uy: uy });
        });
        var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
        var x0 = Math.min.apply(null, xs) - 10, x1 = Math.max.apply(null, xs) + 10;
        // rectangle-ish gusset welded to chord inner face, trimmed to members (hull)
        pts.push([x0, face], [x1, face]);
        var poly = hullPts(pts).map(function (q) { return [Math.round(q[0] / 5) * 5, Math.round(q[1] / 5) * 5]; });
        var Fmax = Math.max.apply(null, nodeConn[nd].map(function (x) { return x.weld.F * (x.sec.type === '2L' ? 2 : 1); }));
        var tl = Math.max.apply(null, nodeConn[nd].map(function (x) { return x.weld.t; }));
        var Ww = Math.max.apply(null, nodeConn[nd].map(function (x) { return x.weld.b + 2 * Math.max(x.weld.heel, x.weld.toe) * Math.tan(Math.PI / 6); }));
        var tg = [8, 10, 12, 16, 20].filter(function (t) { return t >= Math.max(tl + 2, 8, Fmax * 1e3 * GM0 / (Ww * fy)); })[0] || 20;
        var Lg = x1 - x0, Hfree = Math.max.apply(null, ys.map(function (y) { return Math.abs(y - face); }));
        // gusset-to-chord weld: horizontal component of member forces
        var Hsum = Math.abs(nodeConn[nd].reduce(function (a, x) { var m = model.members[x.mi], oth = m.i === nd ? m.j : m.i, Q = geo.nodes[oth]; var Lm = Math.hypot(Q.x - P.x, Q.y - P.y); return a + (x.N / planes) * (Q.x - P.x) / Lm; }, 0));
        var sg = Math.max(minWeld(Math.max(tg, chordSec.tf)), 5), needL = Hsum * 1e3 / (2 * 0.7 * sg * fw);
        gussets.push({ node: nd, x: P.x, y: P.y, top: isTop, poly: poly, t: tg, L: Math.round(Lg), H: Math.round(Hfree), members: members, Fmax: Fmax,
          chordWeld: { s: sg, need: Math.ceil(needL), avail: Math.round(Lg), ok: needL <= Lg } });
      });
      // marks: identical (L, H, t, top) share a mark
      var gm = [];
      gussets.forEach(function (gs) {
        gs.L = up(gs.L, 25); gs.H = up(gs.H, 25);
        var key = gs.L + 'x' + gs.H + 'x' + gs.t + (gs.top ? 'T' : 'B');
        var e = gm.filter(function (k) { return k.key === key; })[0];
        if (!e) { e = { key: key, mark: 'GP' + (gm.length + 1), qty: 0, gs: gs }; gm.push(e); }
        e.qty += planes; gs.mark = e.mark;
      });
      out.gussetMarks = gm;
    }
    out.gussets = gussets;

    // ---------------- cut lengths & piece marks ----------------
    var pieces = [], lacMap = {};
    memRes.forEach(function (x) {
      if (x.role === 'TC' || x.role === 'BC') return;
      var m = model.members[x.mi], a = geo.nodes[m.i], b = geo.nodes[m.j];
      var wp = Math.hypot(b.x - a.x, b.y - a.y), sinA = Math.max(Math.abs(b.y - a.y) / wp, 0.05), cosA = Math.abs(b.x - a.x) / wp;
      var hbT = hb(tc), hbB = hb(bc), leg = x.weld.b, cut;
      if (out.useGusset) cut = wp - (hbT / 2 + 15) / sinA - (hbB / 2 + 15) / sinA - leg * cosA / sinA;
      else cut = wp + (hbT / 2 + hbB / 2 - 20) / sinA - leg * cosA / sinA; // ends lie on the chord flange faces
      cut = Math.round(cut / 5) * 5; x.cut = cut;
      var key = x.sec.name + '|' + cut + '|' + x.role;
      if (!lacMap[key]) { lacMap[key] = { sec: x.sec, L: cut, qty: 0, role: x.role, ids: [], angle: x.res.angle }; pieces.push(lacMap[key]); }
      lacMap[key].qty += planes; lacMap[key].ids.push(x.mi);
    });
    pieces.sort(function (p, q) { return (p.role === q.role ? q.L - p.L : (p.role === 'DIA' ? -1 : 1)); });
    var nd = 0, nv = 0;
    pieces.forEach(function (p) { p.mark = p.role === 'DIA' ? 'L' + (++nd) : (p.role === 'END' ? 'EP' : 'V') + (++nv); p.ids.forEach(function (mi) { memRes[mi].mark = p.mark; }); });
    out.pieces = pieces;
    // weld schedule
    var weldTab = {};
    memRes.forEach(function (x) {
      if (!x.weld) return;
      var key = x.mark;
      if (!weldTab[key]) weldTab[key] = { mark: x.mark, sec: x.sec.name, F: 0, s: x.weld.s, heel: 0, toe: 0, ends: 0, angle: x.res.angle };
      var w = weldTab[key]; w.F = Math.max(w.F, x.weld.F); w.heel = Math.max(w.heel, x.weld.heel); w.toe = Math.max(w.toe, x.weld.toe); w.ends += 2 * planes * (x.sec.type === '2L' ? 2 : 1);
    });
    out.welds = Object.keys(weldTab).map(function (k) { return weldTab[k]; });

    // ---------------- BOM ----------------
    var bom = [], bearing = { L: 250, B: box ? tc.h + 50 : tc.b + 50, t: 16 };
    function addB(mark, desc, profile, qty, L, kgm, extra) { var wt = kgm * L / 1000; bom.push(Object.assign({ mark: mark, desc: desc, profile: profile, qty: qty, L: Math.round(L), unit: wt, wt: wt * qty }, extra || {})); }
    var tcLen = g.L + (box ? 0 : 0), splices = Math.ceil(g.L / g.stockLength) - 1;
    addB('TC1', 'Top chord', tc.name, 1, tcLen, tc.w);
    addB('BC1', 'Bottom chord', bc.name, 1, g.L, bc.w);
    pieces.forEach(function (p) { addB(p.mark, p.role === 'DIA' ? 'Lacing diagonal (' + p.angle.toFixed(1) + '°)' : p.role === 'END' ? 'End post' : 'Vertical', p.sec.name, p.qty, p.L, p.sec.w); });
    var plateRows = [];
    if (out.useGusset) out.gussetMarks.forEach(function (k) { var a = polyArea(k.gs.poly); plateRows.push({ mark: k.mark, desc: 'Gusset plate (' + (k.gs.top ? 'top' : 'bottom') + ' chord)', profile: 'PL' + k.gs.t, qty: k.qty, L: k.gs.L, B: k.gs.H, unit: a * k.gs.t * 7.85e-6, poly: k.gs.poly }); });
    var endH = g.D + Math.max(hb(tc), hb(bc));
    plateRows.push({ mark: 'TP1', desc: 'End tie / diaphragm plate (cl 7.6.5)', profile: 'PL10', qty: 2 * planes, L: Math.round(endH), B: 250, unit: endH * 250 * 10 * 7.85e-6 });
    plateRows.push({ mark: 'BP1', desc: 'Bearing plate', profile: 'PL' + bearing.t, qty: 2, L: bearing.L, B: bearing.B, unit: bearing.L * bearing.B * bearing.t * 7.85e-6 });
    plateRows.push({ mark: 'ST1', desc: 'Bearing stiffener (pair each end)', profile: 'PL10', qty: 4, L: Math.round(box ? tc.h - 2 * tc.tw : bc.h - 2 * bc.tf), B: Math.round(box ? (tc.b - tc.tw) / 2 : (bc.b - bc.tw) / 2 - 5), unit: 0 });
    var st = plateRows[plateRows.length - 1]; st.unit = st.L * st.B * 10 * 7.85e-6;
    if (splices > 0) plateRows.push({ mark: 'SP1', desc: 'Chord splice cover plate (full-strength)', profile: 'PL12', qty: splices * 2 * 2, L: 400, B: Math.round(tc.b), unit: 400 * tc.b * 12 * 7.85e-6 });
    plateRows.forEach(function (p) { p.wt = p.unit * p.qty; bom.push(p); });
    // weld totals
    var weldLen = {}, weldWt = 0;
    out.welds.forEach(function (w) { var len = (w.heel + w.toe) * w.ends / 1000; weldLen[w.s] = (weldLen[w.s] || 0) + len; });
    gussets.forEach(function (gs) { weldLen[gs.chordWeld.s] = (weldLen[gs.chordWeld.s] || 0) + 2 * gs.L * planes / 1000; });
    Object.keys(weldLen).forEach(function (s) { weldWt += 0.5 * s * s * weldLen[s] * 1000 * 7.85e-6 * 1.0; });
    out.weldTotals = Object.keys(weldLen).map(function (s) { return { s: +s, m: weldLen[s], kg: 0.5 * s * s * weldLen[s] * 7.85e-3 }; });
    var steel = bom.reduce(function (a, b) { return a + b.wt; }, 0);
    var paint = 0; bom.forEach(function (b) { var sec = S.get(b.profile); paint += sec ? (sec.perim || 0) * b.L * b.qty / 1e6 : (b.L * (b.B || 0) * 2 * b.qty / 1e6); });
    out.bom = bom; out.summary = { steel: steel, weldMetal: weldWt, electrodesKg: weldWt * 1.6, paint: paint, perM: steel / (g.L / 1000), splices: splices,
      total: steel * g.qty, bearing: bearing, planes: planes, thetaDeg: thetaDeg, panel: geo.s, n: geo.n };
    if (splices > 0) out.warnings.push('Chord length ' + g.L + ' mm > stock ' + g.stockLength + ' mm: ' + splices + ' full-strength splice(s) per chord (stagger top & bottom splices).');
    if (thetaDeg < 40 || thetaDeg > 70) out.warnings.push('Lacing angle ' + thetaDeg.toFixed(1) + '° is outside 40°–70° (IS 800 cl 7.6.4) – change spacing or depth.');
    return out;
  }

  function hullPts(pts) {
    pts = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function cr(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    var lo = [], hi = [], i;
    for (i = 0; i < pts.length; i++) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], pts[i]) <= 0) lo.pop(); lo.push(pts[i]); }
    for (i = pts.length - 1; i >= 0; i--) { while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], pts[i]) <= 0) hi.pop(); hi.push(pts[i]); }
    hi.pop(); lo.pop(); return lo.concat(hi);
  }
  function polyArea(p) { var a = 0; for (var i = 0; i < p.length; i++) { var q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return Math.abs(a) / 2; }

  var SAMPLES = {
    'Box girder 12 m – ISMB 200 chords, single lacing ISA 60x60x6': { type: 'BOX', pattern: 'WARREN', L: 12000, D: 900, spacing: 900, topChord: 'ISMB 200', botChord: 'ISMB 200', lacing: 'ISA 60x60x6', lacingType: 'single', udl: 12 },
    'Box girder 15 m – ISMC 250 chords, double lacing (X)': { type: 'BOX', pattern: 'XDOUBLE', L: 15000, D: 1200, spacing: 1200, topChord: 'ISMC 250', botChord: 'ISMC 250', lacing: 'ISA 60x60x6', lacingType: 'single', udl: 15 },
    'Lattice girder 18 m – N-type, double angle lacing': { type: 'LATTICE', pattern: 'PRATT', L: 18000, D: 1500, spacing: 1500, topChord: 'ISMB 300', botChord: 'ISMB 200', lacing: 'ISA 55x55x6', lacingType: 'double', vertical: 'ISA 55x55x6', udl: 12 },
    'Lattice girder 9 m – Warren, light roof load': { type: 'LATTICE', pattern: 'WARREN', L: 9000, D: 750, spacing: 750, topChord: 'ISMC 175', botChord: 'ISMC 150', lacing: 'ISA 50x50x6', lacingType: 'single', udl: 6 }
  };

  /** auto-size: lightest passing chords (same family as given) and lacing angle */
  function optimize(raw) {
    var g = merge(raw), base = {}; Object.keys(raw || {}).forEach(function (k) { base[k] = raw[k]; });
    function fam(n) { var s = S.get(n); return s ? s.family : 'ISMB'; }
    var chords = S.LIB.filter(function (s) { return s.family === fam(g.topChord); }).sort(function (a, b) { return a.w - b.w; });
    var lacs = S.LIB.filter(function (s) { return s.family === 'ISA' && s.b >= 40; }).sort(function (a, b) { return a.w - b.w; });
    function tryRun(o) { try { return run(o); } catch (e) { return null; } }
    function grp(r, id) { var x = r.groups.filter(function (q) { return q.id === id; })[0]; return x ? x.util : 0; }
    var o = Object.assign({}, base), r, i, log = [];
    // 1. lacing (forces depend little on chords)
    for (i = 0; i < lacs.length; i++) { o.lacing = lacs[i].name; o.vertical = lacs[i].name; r = tryRun(o); if (r && grp(r, 'DIA') <= 1 && grp(r, 'VER') <= 1) break; }
    // 2. top chord, then bottom chord
    for (i = 0; i < chords.length; i++) { o.topChord = chords[i].name; o.botChord = chords[i].name; r = tryRun(o); if (r && grp(r, 'TC') <= 1 && grp(r, 'BC') <= 1) break; }
    var ti = i;
    for (i = 0; i <= ti && i < chords.length; i++) { o.botChord = chords[i].name; r = tryRun(o); if (r && grp(r, 'BC') <= 1) break; }
    // 3. deflection: grow both chords
    r = tryRun(o);
    for (i = ti; r && r.serv.ratio > 1 && i < chords.length - 1; i++) { o.topChord = chords[i + 1].name; o.botChord = chords[Math.min(i + 1, chords.length - 1)].name; r = tryRun(o); }
    // 4. final re-check: chord changes alter lacing forces / gusset sizes – grow lacing until everything passes
    var li = Math.max(0, lacs.map(function (x) { return x.name; }).indexOf(o.lacing));
    while (r && !r.allPass && li < lacs.length - 1) { li++; o.lacing = lacs[li].name; o.vertical = lacs[li].name; r = tryRun(o); }
    return { inp: o, res: r };
  }

  var api = { run: run, optimize: optimize, DEFAULTS: DEFAULTS, PATTERNS: PATTERNS, TYPES: TYPES, SAMPLES: SAMPLES, geometry: geometry, merge: merge };
  if (node) module.exports = api; else root.Girder = api;
})(this);
