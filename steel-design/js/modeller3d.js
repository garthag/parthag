/* Modeller – 3D analysis & design layer.
 * Builds a space-frame from the modeller objects, applies IS 875 (1, 2, 3) and
 * IS 1893 loads, runs every IS 800 Table 4 / IS 1893 cl 6.3 combination,
 * checks P-Δ sensitivity (λcr, amplified sway, IS 800 cl 4.4), storey drift,
 * designs members (IS 800), beam-to-column joints (fin / end plates, column
 * stiffeners) and base plates, and detects clashes.
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var S = node ? require('./sections.js') : root.Sections;
  var DS = node ? require('./design.js') : root.Design;
  var A3 = node ? require('./analysis3d.js') : root.Analysis3D;
  var MOD = node ? require('./modeller.js') : root.Modeller;
  var DT = node ? require('./detailing.js') : root.Detailing;

  var STRUCT = { column: 1, floor: 1, tie: 1, wind: 1, crossover: 1, bracing: 1, strut: 1, joist: 1, stringer: 1, chord: 1, web: 1, tread: 1 };
  var BEAMS = { floor: 1, tie: 1, wind: 1, crossover: 1, joist: 1, stringer: 1 };
  var ZONE = { II: 0.10, III: 0.16, IV: 0.24, V: 0.36 }, MINAH = { II: 0.007, III: 0.011, IV: 0.016, V: 0.024 };

  function settings(model) {
    var d = { analysis: '3d', base: 'fixed', joints: 'rigid', K: 1.0, wind: { on: true, Vb: 44, terrain: 2, mode: 'open', Cf: 2.0, shield: 0.8 }, eq: { on: true, zone: 'III', soil: 'II', I: 1.0, R: 4 } };
    var s = model.settings || {};
    Object.keys(d).forEach(function (k) { if (s[k] === undefined) s[k] = d[k]; else if (typeof d[k] === 'object') Object.keys(d[k]).forEach(function (kk) { if (s[k][kk] === undefined) s[k][kk] = d[k][kk]; }); });
    model.settings = s; return s;
  }
  function k2(z, tc) { var H = [10, 15, 20, 30, 50, 100], T = { 1: [1.05, 1.09, 1.12, 1.15, 1.20, 1.26], 2: [1.00, 1.05, 1.07, 1.12, 1.17, 1.24], 3: [0.91, 0.97, 1.01, 1.06, 1.12, 1.20], 4: [0.80, 0.80, 0.80, 0.97, 1.10, 1.20] }[tc] || [1, 1.05, 1.07, 1.12, 1.17, 1.24]; z = Math.max(z / 1000, 10); for (var i = 1; i < H.length; i++) if (z <= H[i]) return T[i - 1] + (T[i] - T[i - 1]) * (z - H[i - 1]) / (H[i] - H[i - 1]); return T[T.length - 1]; }
  function sa(T, soil) { if (T < 0.1) return 1 + 15 * T; if (soil === 'I') return T <= 0.4 ? 2.5 : 1 / T; if (soil === 'II') return T <= 0.55 ? 2.5 : 1.36 / T; return T <= 0.67 ? 2.5 : 1.67 / T; }
  function segDist(p1, q1, p2, q2) { // closest distance between segments
    var d1 = [q1[0] - p1[0], q1[1] - p1[1], q1[2] - p1[2]], d2 = [q2[0] - p2[0], q2[1] - p2[1], q2[2] - p2[2]], r = [p1[0] - p2[0], p1[1] - p2[1], p1[2] - p2[2]];
    function dt(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    var a = dt(d1, d1), e = dt(d2, d2), f = dt(d2, r), c = dt(d1, r), b = dt(d1, d2), den = a * e - b * b, s = 0, t;
    s = den > 1e-9 ? Math.max(0, Math.min(1, (b * f - c * e) / den)) : 0;
    t = (b * s + f) / e; if (t < 0) { t = 0; s = Math.max(0, Math.min(1, -c / a)); } else if (t > 1) { t = 1; s = Math.max(0, Math.min(1, (b - c) / a)); }
    var c1 = [p1[0] + d1[0] * s, p1[1] + d1[1] * s, p1[2] + d1[2] * s], c2 = [p2[0] + d2[0] * t, p2[1] + d2[1] * t, p2[2] + d2[2] * t];
    return { d: Math.hypot(c1[0] - c2[0], c1[1] - c2[1], c1[2] - c2[2]), s: s, t: t, p: c1 };
  }

  function analyse3d(model) {
    var st = settings(model), B = MOD.analyse(model), Lds = model.loads, warn = [];
    var objById = {}; model.objects.forEach(function (o) { objById[o.id] = o; });
    // ---- nodes & elements (split members at intermediate nodes) ----
    var nodes = [], key = {};
    function nodeOf(p) { var k = Math.round(p[0]) + ',' + Math.round(p[1]) + ',' + Math.round(p[2]); if (key[k] === undefined) { key[k] = nodes.length; nodes.push([Math.round(p[0]), Math.round(p[1]), Math.round(p[2])]); } return key[k]; }
    var sm = B.members.filter(function (m) { return STRUCT[m.role] && S.get(m.sec); });
    sm.forEach(function (m) { m.ni = nodeOf(m.a); m.nj = nodeOf(m.b); });
    var elems = [];
    sm.forEach(function (m) {
      var a = m.a, b = m.b, L = m.L, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, uz = (b[2] - a[2]) / L, ts = [];
      nodes.forEach(function (p, ni) { if (ni === m.ni || ni === m.nj) return; var t = (p[0] - a[0]) * ux + (p[1] - a[1]) * uy + (p[2] - a[2]) * uz; if (t <= 1 || t >= L - 1) return; var d = Math.hypot(a[0] + ux * t - p[0], a[1] + uy * t - p[1], a[2] + uz * t - p[2]); if (d < 2) ts.push([t, ni]); });
      ts.sort(function (x, y) { return x[0] - y[0]; });
      var chain = [m.ni].concat(ts.map(function (x) { return x[1]; }), [m.nj]), s = S.get(m.sec), o = objById[m.obj] || {};
      var pin = m.role === 'bracing' || m.role === 'web' || (st.joints === 'pinned' && BEAMS[m.role]);
      m.elems = [];
      for (var i = 0; i < chain.length - 1; i++) {
        elems.push({ i: chain[i], j: chain[i + 1], A: s.A, Iz: s.Iz, Iy: s.Iy || s.Iz, J: s.It || s.A * Math.pow(s.tf || 5, 2) / 3, rot: (o.rot || 0) * Math.PI / 180, pin: pin, mem: m });
        m.elems.push(elems.length - 1);
      }
    });
    // supports: lowest end of every column at the lowest level of that column stack
    var fix = {}, zmin = Math.min.apply(null, nodes.map(function (p) { return p[2]; }));
    sm.forEach(function (m) { if (m.role !== 'column') return; var lo = m.a[2] <= m.b[2] ? m.ni : m.nj; if (Math.abs(nodes[lo][2] - zmin) < 1 || !elems.some(function (e) { return e.mem.role === 'column' && (e.j === lo || e.i === lo) && e.mem !== m; })) fix[lo] = st.base === 'fixed' ? [1, 1, 1, 1, 1, 1] : [1, 1, 1, 0, 0, 0]; });
    if (!Object.keys(fix).length) throw new Error('No column bases found – add columns.');
    // connected components without supports (free-standing stairs, walkways…): support them so the model solves
    var adjN = nodes.map(function () { return []; }); elems.forEach(function (e) { adjN[e.i].push(e.j); adjN[e.j].push(e.i); });
    var comp = new Array(nodes.length).fill(-1), nc = 0;
    for (var s0 = 0; s0 < nodes.length; s0++) { if (comp[s0] >= 0 || !adjN[s0].length) continue; var stack = [s0]; comp[s0] = nc; while (stack.length) { var v = stack.pop(); adjN[v].forEach(function (w) { if (comp[w] < 0) { comp[w] = nc; stack.push(w); } }); } nc++; }
    for (var ci = 0; ci < nc; ci++) {
      var nn = []; comp.forEach(function (c, ni) { if (c === ci) nn.push(ni); });
      if (nn.some(function (ni) { return fix[ni]; })) continue;
      var objs = {}; elems.forEach(function (e) { if (comp[e.i] === ci) objs[e.mem.obj] = 1; });
      var low = Math.min.apply(null, nn.map(function (ni) { return nodes[ni][2]; }));
      var high = Math.max.apply(null, nn.map(function (ni) { return nodes[ni][2]; }));
      var sup = nn.filter(function (ni) { return nodes[ni][2] < low + 50 || (high - low > 500 && nodes[ni][2] > high - 50 && model.levels.some(function (l) { return Math.abs(l.z - high) < 60; })); });
      if (low > zmin + 50) { // elevated & unconnected: assume supported at the extreme ends (brackets)
        var gx = model.grids.x, gy = model.grids.y;
        sup = nn.filter(function (ni) { var p = nodes[ni]; return gx.some(function (x) { return Math.abs(p[0] - x) < 60; }) || gy.some(function (y) { return Math.abs(p[1] - y) < 60; }); });
        if (sup.length < 2) { var ext = nn.slice().sort(function (a, b) { return nodes[a][0] + nodes[a][1] - nodes[b][0] - nodes[b][1]; }); sup = [ext[0], ext[ext.length - 1]]; }
        warn.push('Objects ' + Object.keys(objs).map(function (k) { return '#' + k; }).join(', ') + ' are not connected to the frame – assumed supported by brackets at ' + sup.length + ' points (on grid lines). Model brackets / beams to connect them.');
      }
      sup.forEach(function (ni, k) { fix[ni] = k === 0 ? [1, 1, 1, 1, 1, 1] : [1, 1, 1, 0, 0, 0]; });
      if (low <= zmin + 50 && high - low > 500) warn.push('Objects ' + Object.keys(objs).map(function (k) { return '#' + k; }).join(', ') + ' (free-standing) – supported at grade and at the top landing level.');
    }
    // ---- load cases ----
    var cases = { DL: { udl: [], nodal: [] }, LL: { udl: [], nodal: [] }, WX: { udl: [], nodal: [] }, WY: { udl: [], nodal: [] }, EX: { udl: [], nodal: [] }, EY: { udl: [], nodal: [] } };
    var levelW = {}; // seismic weight lumped by level z
    var lvZ = model.levels.map(function (l) { return l.z; });
    function addW(z, w) { var best = lvZ.reduce(function (a, b) { return Math.abs(b - z) < Math.abs(a - z) ? b : a; }, lvZ[0]); var k = Math.round(best); levelW[k] = (levelW[k] || 0) + w; }
    elems.forEach(function (el, ei) {
      var m = el.mem, s = S.get(m.sec), o = objById[m.obj] || {}, sw = s.w * 9.81e-3; // kN/m = N/mm
      var a = nodes[el.i], b = nodes[el.j], Lm = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      var dl = 0, ll = 0;
      if (o.udl !== undefined && o.udl !== '' && o.udl !== null && BEAMS[m.role]) ll = +o.udl;
      else if (m.role === 'joist' && o.type === 'walkway') { ll = Lds.walkLL; dl = 0.5; }
      else if (m.role === 'floor' || m.role === 'joist') { var tr = o.type === 'platform' ? (o.joist || 1000) / 1000 : 2.0; dl = Lds.floorDL * tr; ll = Lds.floorLL * tr; }
      else if (m.role === 'stringer') { var wd = (o.width || 1000) / 2000; ll = (o.type === 'stair' ? Lds.stairLL : Lds.walkLL) * wd; dl = 0.5; }
      cases.DL.udl.push({ e: ei, q: [0, 0, -(sw + dl)] });
      if (ll) cases.LL.udl.push({ e: ei, q: [0, 0, -ll] });
      el.dl = sw + dl; el.ll = ll;
      var frac = Lds.floorLL > 3 ? 0.5 : 0.25; // IS 1893 Table 10
      var Wt = (sw + dl + frac * ll) * Lm / 1000; // kN
      if (m.role === 'column') { addW(a[2], Wt / 2); addW(b[2], Wt / 2); } else addW((a[2] + b[2]) / 2, Wt);
      // wind (open frame: force coefficient on projected depth)
      if (st.wind.on && st.wind.mode === 'open') {
        var zc = (a[2] + b[2]) / 2, vz = st.wind.Vb * k2(zc, st.wind.terrain), pz = 0.6 * vz * vz / 1e6; // N/mm²
        var dproj = Math.max(s.h || 50, s.b || 50), ux = (b[0] - a[0]) / Lm, uy = (b[1] - a[1]) / Lm;
        var qx = st.wind.Cf * st.wind.shield * pz * dproj * Math.sqrt(Math.max(0, 1 - ux * ux)), qy = st.wind.Cf * st.wind.shield * pz * dproj * Math.sqrt(Math.max(0, 1 - uy * uy));
        if (qx) cases.WX.udl.push({ e: ei, q: [qx, 0, 0] });
        if (qy) cases.WY.udl.push({ e: ei, q: [0, qy, 0] });
      }
    });
    if (st.wind.on && st.wind.mode === 'clad') {
      var g = model.grids, xs = g.x, ys = g.y;
      elems.forEach(function (el, ei) {
        if (el.mem.role !== 'column') return; var p = nodes[el.i], q = nodes[el.j], zc = (p[2] + q[2]) / 2, vz = st.wind.Vb * k2(zc, st.wind.terrain), pz = 0.6 * vz * vz / 1e6;
        function trib(arr, v) { var i = arr.indexOf(v); if (i < 0) return 0; return ((i > 0 ? v - arr[i - 1] : 0) + (i < arr.length - 1 ? arr[i + 1] - v : 0)) / 2; }
        var X0 = Math.min.apply(null, xs), X1 = Math.max.apply(null, xs), Y0 = Math.min.apply(null, ys), Y1 = Math.max.apply(null, ys);
        if (Math.abs(p[0] - X0) < 5) cases.WX.udl.push({ e: ei, q: [0.7 * pz * trib(ys, p[1]), 0, 0] });
        if (Math.abs(p[0] - X1) < 5) cases.WX.udl.push({ e: ei, q: [0.5 * pz * trib(ys, p[1]), 0, 0] });
        if (Math.abs(p[1] - Y0) < 5) cases.WY.udl.push({ e: ei, q: [0, 0.7 * pz * trib(xs, p[0]), 0] });
        if (Math.abs(p[1] - Y1) < 5) cases.WY.udl.push({ e: ei, q: [0, 0.5 * pz * trib(xs, p[0]), 0] });
      });
    }
    // seismic (IS 1893 cl 7.6): VB = Ah W, Qi = VB Wi hi² / Σ Wj hj²
    var hTop = (Math.max.apply(null, nodes.map(function (p) { return p[2]; })) - zmin) / 1000;
    var braced = sm.some(function (m) { return m.role === 'bracing'; });
    var X0b = Math.min.apply(null, nodes.map(function (p) { return p[0]; })), X1b = Math.max.apply(null, nodes.map(function (p) { return p[0]; }));
    var Tn = braced ? 0.09 * hTop / Math.sqrt(Math.max((X1b - X0b) / 1000, 1)) : 0.085 * Math.pow(hTop, 0.75);
    var Ah = Math.max(ZONE[st.eq.zone] / 2 * sa(Tn, st.eq.soil) * st.eq.I / st.eq.R, MINAH[st.eq.zone]);
    var Wtot = 0, sumWh2 = 0; Object.keys(levelW).forEach(function (z) { var h = (z - zmin) / 1000; Wtot += levelW[z]; if (h > 0.01) sumWh2 += levelW[z] * h * h; });
    var VB = Ah * Wtot, Q = {};
    if (st.eq.on && sumWh2 > 0) Object.keys(levelW).forEach(function (z) {
      var h = (z - zmin) / 1000; if (h < 0.01) return;
      var Qi = VB * levelW[z] * h * h / sumWh2, at = []; nodes.forEach(function (p, ni) { if (Math.abs(p[2] - z) < 300 && elems.some(function (e) { return e.mem.role === 'column' && (e.i === ni || e.j === ni); })) at.push(ni); });
      if (!at.length) nodes.forEach(function (p, ni) { if (Math.abs(p[2] - z) < 300) at.push(ni); });
      Q[z] = Qi;
      at.forEach(function (ni) { cases.EX.nodal.push({ n: ni, f: [Qi * 1000 / at.length, 0, 0, 0, 0, 0] }); cases.EY.nodal.push({ n: ni, f: [0, Qi * 1000 / at.length, 0, 0, 0, 0] }); });
    });
    var res = A3.analyse({ nodes: nodes, fix: fix, elems: elems }, cases);
    // ---- P-Δ sensitivity (λcr per storey, Horne's method) & drift ----
    var levels = [zmin].concat(model.levels.map(function (l) { return l.z; }).filter(function (z) { return z > zmin + 500 && nodes.some(function (p) { return Math.abs(p[2] - z) < 300; }); })).sort(function (a, b) { return a - b; });
    function storeyDrift(caseName, dir) {
      var out = [];
      for (var i = 1; i < levels.length; i++) {
        var z0 = levels[i - 1], z1 = levels[i], top = [], bot = [];
        nodes.forEach(function (p, ni) { if (Math.abs(p[2] - z1) < 300) top.push(res[caseName].disp[ni][dir]); if (Math.abs(p[2] - z0) < 300) bot.push(res[caseName].disp[ni][dir]); });
        if (!top.length) continue;
        var dt = top.reduce(function (a, b) { return a + b; }, 0) / top.length, db = bot.length ? bot.reduce(function (a, b) { return a + b; }, 0) / bot.length : 0;
        out.push({ z0: z0, z1: z1, h: z1 - z0, d: Math.abs(dt - db) });
      }
      return out;
    }
    function gravityAbove(z) { var s = 0; elems.forEach(function (e) { var p = nodes[e.i], q = nodes[e.j], L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if ((p[2] + q[2]) / 2 > z + 1) s += 1.2 * (e.dl + e.ll) * L / 1000; }); return s; }
    function shearAbove(caseName, dir, z) { var s = 0; (cases[caseName].nodal || []).forEach(function (n) { if (nodes[n.n][2] > z + 1) s += Math.abs(n.f[dir]); }); (cases[caseName].udl || []).forEach(function (u) { var e = elems[u.e], p = nodes[e.i], q = nodes[e.j], L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); var frac = Math.max(0, Math.min(1, (Math.max(p[2], q[2]) - z) / Math.max(Math.abs(q[2] - p[2]), 1))); if (Math.min(p[2], q[2]) > z + 1) frac = 1; s += Math.abs(u.q[dir]) * L * frac; }); return s / 1000; }
    var pdelta = {}, drift = {};
    [['X', 0], ['Y', 1]].forEach(function (d) {
      var lat = st.eq.on ? 'E' + d[0] : 'W' + d[0], lc = shearAbove(lat, d[1], levels[0] - 1) > 0 ? lat : 'W' + d[0];
      var sd = storeyDrift(lc, d[1]), lam = Infinity;
      sd.forEach(function (x) { var H = shearAbove(lc, d[1], x.z0), N = gravityAbove(x.z0); if (x.d > 1e-6 && N > 0) { x.lcr = H * x.h / (N * x.d); lam = Math.min(lam, x.lcr); } });
      var amp = lam >= 10 ? 1 : lam > 1 ? 1 / (1 - 1 / lam) : 3;
      pdelta[d[0]] = { lcr: lam, amp: amp, basis: lc };
      if (lam < 10) warn.push('Sway sensitive in ' + d[0] + ': λcr = ' + lam.toFixed(2) + (lam < 4 ? ' < 4 – IS 800 cl 4.4: full second-order analysis / stiffen the frame.' : ' (4–10): lateral effects amplified by ' + amp.toFixed(2) + ' (amplified sway method, IS 800 cl 4.4).'));
      drift['W' + d[0]] = storeyDrift('W' + d[0], d[1]).map(function (x) { x.lim = x.h / 300; x.ratio = x.d / x.lim; return x; });
      drift['E' + d[0]] = storeyDrift('E' + d[0], d[1]).map(function (x) { x.d *= st.eq.R; x.lim = 0.004 * x.h; x.ratio = x.d / x.lim; return x; });
    });
    // ---- combinations ----
    var ax = pdelta.X.amp, ay = pdelta.Y.amp, combos = [{ id: 'C1', f: { DL: 1.5, LL: 1.5 }, d: '1.5(DL+LL)' }], n = 2;
    [['WX', ax], ['WY', ay]].forEach(function (w) { if (!st.wind.on) return; [1, -1].forEach(function (sg) { var s2 = sg > 0 ? '+' : '−'; combos.push({ id: 'C' + n++, f: { DL: 1.2, LL: 1.2, [w[0]]: 1.2 * sg * w[1] }, d: '1.2(DL+LL' + s2 + w[0] + ')' }, { id: 'C' + n++, f: { DL: 1.5, [w[0]]: 1.5 * sg * w[1] }, d: '1.5(DL' + s2 + w[0] + ')' }, { id: 'C' + n++, f: { DL: 0.9, [w[0]]: 1.5 * sg * w[1] }, d: '0.9DL' + s2 + '1.5' + w[0] }); }); });
    [['EX', ax], ['EY', ay]].forEach(function (e) { if (!st.eq.on) return; [1, -1].forEach(function (sg) { var s2 = sg > 0 ? '+' : '−'; combos.push({ id: 'C' + n++, f: { DL: 1.2, LL: 1.2, [e[0]]: 1.2 * sg * e[1] }, d: '1.2(DL+LL' + s2 + e[0] + ')' }, { id: 'C' + n++, f: { DL: 1.5, [e[0]]: 1.5 * sg * e[1] }, d: '1.5(DL' + s2 + e[0] + ')' }, { id: 'C' + n++, f: { DL: 0.9, [e[0]]: 1.5 * sg * e[1] }, d: '0.9DL' + s2 + '1.5' + e[0] }); }); });
    // ---- member design (envelope per combo over the member's sub-elements) ----
    var colAtNode0 = {}; sm.forEach(function (m) { if (m.role === 'column') m.elems.forEach(function (ei) { colAtNode0[elems[ei].i] = 1; colAtNode0[elems[ei].j] = 1; }); });
    function elemForces(ei, x) { var o = {}; Object.keys(cases).forEach(function (c) { o[c] = A3.forcesAt(res[c].elems[ei], elems[ei], x); }); return o; }
    sm.forEach(function (m) {
      var s = S.get(m.sec), worst = null, st5 = [];
      m.elems.forEach(function (ei) { var L = res.DL.elems[ei].L; [0, 0.25, 0.5, 0.75, 1].forEach(function (t) { st5.push({ ei: ei, f: elemForces(ei, L * t) }); }); });
      var segL = Math.max.apply(null, m.elems.map(function (ei) { return res.DL.elems[ei].L; }));
      combos.forEach(function (cb) {
        var N = 0, Nt = 0, Mz = 0, My = 0, V = 0;
        st5.forEach(function (sp) { var nn = 0, mz = 0, my = 0, vy = 0, vz = 0; Object.keys(cb.f).forEach(function (c) { var f = sp.f[c], k = cb.f[c]; nn += k * f.N; mz += k * f.Mz; my += k * f.My; vy += k * f.Vy; vz += k * f.Vz; }); N = Math.min(N, nn); Nt = Math.max(Nt, nn); Mz = Math.max(Mz, Math.abs(mz)); My = Math.max(My, Math.abs(my)); V = Math.max(V, Math.abs(vy), Math.abs(vz)); });
        var r;
        if (m.role === 'bracing' || m.role === 'web' || m.role === 'strut') r = DS.trussMember(s, 'E250', { C: -N / 1e3, T: Nt / 1e3, M: 0 }, { L: m.L, KLz: m.L, KLy: m.L, nb: 2, wind: true });
        else {
          var col = m.role === 'column', KL = col ? st.K * segL : segL, LLT = col ? segL : (m.role === 'floor' || m.role === 'joist' || m.role === 'stringer' ? 0 : segL);
          r = DS.beamColumn(s, 'E250', { N: (N < -1 ? N : Nt) / 1e3, Mz: Mz / 1e6, My: My / 1e6, V: V / 1e3 }, { KLz: KL, KLy: KL, LLT: LLT, slLimit: col ? 180 : (m.role === 'tie' ? 350 : 0) });
          r.forces = { N: (N < -1 ? N : Nt) / 1e3, Mz: Mz / 1e6, My: My / 1e6, V: V / 1e3 };
        }
        r.combo = cb.id + ' ' + cb.d;
        if (!worst || r.util > worst.util) worst = r;
      });
      if (BEAMS[m.role] && s.Iz && elems[m.elems[0]].ll > 0) {
        // deflection from the analysis (LL, service): node displacements relative to the member chord + local sag of each sub-element
        var chain = [elems[m.elems[0]].i].concat(m.elems.map(function (ei) { return elems[ei].j; }));
        var zA = res.LL.disp[chain[0]][2], zB = res.LL.disp[chain[chain.length - 1]][2], Ltot = m.L, dmax = 0, xs = 0;
        var supp = [0]; // positions of restrained points along the member
        chain.forEach(function (ni, k) {
          if (k) xs += res.DL.elems[m.elems[k - 1]].L;
          var rel = Math.abs(res.LL.disp[ni][2] - (zA + (zB - zA) * xs / Ltot));
          var sub = k ? 5 * elems[m.elems[k - 1]].ll * Math.pow(res.DL.elems[m.elems[k - 1]].L, 4) / (384 * 2e5 * s.Iz) : 0;
          dmax = Math.max(dmax, rel + sub);
          if (k && k < chain.length - 1 && (fix[ni] || colAtNode0[ni])) supp.push(xs);
        });
        supp.push(Ltot); var span = 0; for (var q2 = 1; q2 < supp.length; q2++) span = Math.max(span, supp[q2] - supp[q2 - 1]);
        var lim = span / 300;
        worst.checks.push({ name: 'Deflection LL (span/300)', clause: 'Table 6', demand: dmax, capacity: lim, unit: 'mm', ratio: dmax / lim, note: 'from 3D analysis, span between supports ' + Math.round(span) });
        worst.util = Math.max(worst.util, dmax / lim);
      }
      m.res = worst; m.Mu = worst.forces ? worst.forces.Mz : 0; m.Vu = worst.forces ? worst.forces.V : 0; m.udl = elems[m.elems[0]].dl + elems[m.elems[0]].ll; m.span = m.L;
      if (m.role === 'column') m.P = worst.forces ? Math.abs(Math.min(worst.forces.N, 0)) : 0;
    });
    B.members.forEach(function (m) { if (!STRUCT[m.role]) m.res = null; });
    // ---- reactions & base plates ----
    var bases = Object.keys(fix).map(Number).map(function (ni) {
      var env = { P: 0, T: 0, H: 0, M: 0, combo: '' };
      combos.forEach(function (cb) { var r = [0, 0, 0, 0, 0, 0]; Object.keys(cb.f).forEach(function (c) { var rr = res[c].reac[ni]; if (rr) for (var k = 0; k < 6; k++) r[k] += cb.f[c] * rr[k]; }); if (r[2] / 1e3 > env.P) { env.P = r[2] / 1e3; env.combo = cb.id; } env.T = Math.max(env.T, -r[2] / 1e3); env.H = Math.max(env.H, Math.hypot(r[0], r[1]) / 1e3); env.M = Math.max(env.M, Math.hypot(r[3], r[4]) / 1e6); });
      var col = sm.filter(function (m) { return m.role === 'column' && (m.ni === ni || m.nj === ni); })[0], s = col ? S.get(col.sec) : { h: 300, b: 250, tf: 12 };
      var L = Math.ceil((s.h + 200) / 10) * 10, Bw = Math.ceil((s.b + 200) / 10) * 10, fb = 0.6 * 25, pr;
      for (var it = 0; it < 40; it++) { pr = env.P * 1e3 / (L * Bw) + 6 * env.M * 1e6 / (Bw * L * L); if (pr <= fb) break; L += 25; Bw += 25; }
      var a = (L - s.h) / 2, tb = Math.max(Math.sqrt(2.5 * pr * a * a * 0.7 * 1.1 / 240), s.tf, 16), lever = s.h + 2 * 40, Tb = Math.max(0, env.M * 1e6 / lever - env.P * 1e3 / 2) / 2 + env.T * 1e3 / 4;
      var dB = [20, 24, 30, 36].filter(function (d) { return 0.9 * 400 * ({ 20: 245, 24: 353, 30: 561, 36: 817 })[d] / 1.25 >= Tb; })[0] || 36;
      return { node: ni, at: nodes[ni], col: col ? col.sec : '', P: env.P, T: env.T, H: env.H, M: env.M, combo: env.combo, L: L, B: Bw, t: [16, 20, 25, 32, 40, 50].filter(function (x) { return x >= tb; })[0] || 50, bolts: 4, d: dB, pressure: pr, shearKey: env.H > 0.3 * Math.max(env.P, 1) };
    });
    // ---- joints: beam ends framing into columns ----
    var colAtNode = {}; sm.forEach(function (m) { if (m.role === 'column') m.elems.forEach(function (ei) { colAtNode[elems[ei].i] = m; colAtNode[elems[ei].j] = m; }); });
    var joints = [];
    sm.forEach(function (m) {
      if (!BEAMS[m.role]) return;
      [[m.ni, 0], [m.nj, 1]].forEach(function (pr2) {
        var c = colAtNode[pr2[0]]; if (!c) return;
        var ei = m.elems[pr2[1] ? m.elems.length - 1 : 0], x = pr2[1] ? res.DL.elems[ei].L : 0, V = 0, Mj = 0, Nj = 0;
        combos.forEach(function (cb) { var vv = 0, mm = 0, nn = 0; Object.keys(cb.f).forEach(function (cs) { var f = A3.forcesAt(res[cs].elems[ei], elems[ei], x); vv += cb.f[cs] * Math.hypot(f.Vy, f.Vz); mm += cb.f[cs] * f.Mz; nn += cb.f[cs] * f.N; }); V = Math.max(V, Math.abs(vv)); if (Math.abs(mm) > Mj) { Mj = Math.abs(mm); Nj = nn; } });
        var sb = S.get(m.sec), sc = S.get(c.sec), j = { beam: m.sec, col: c.sec, role: m.role, V: V / 1e3, M: Mj / 1e6, at: nodes[pr2[0]] };
        if (st.joints === 'rigid' && j.M > 5 && sb.type === 'I') {
          var ep = DT.endPlate('Moment end plate', j.M, j.V, Nj / 1e3, sb, sb.h, sc.b, '8.8', 'E250', true);
          var Fc = j.M * 1e6 / (sb.h - sb.tf), Fw = (sb.tf + 5 * (sc.tf + 10)) * sc.tw * S.fyOf('E250', sc.tw) / 1.1;
          j.type = 'Extended end plate (moment)'; j.bolts = ep.nBolts + ' × M' + ep.d + ' Gr 8.8'; j.plate = (ep.bp) + ' × ' + Math.round(sb.h + 2 * ep.ext) + ' × ' + ep.tp; j.weld = ep.flangeWeld + ' / web ' + ep.webWeld; j.inter = ep.inter;
          j.stiff = Fc > Fw ? 'Column web stiffeners PL' + Math.max(10, Math.ceil(sb.tf / 2) * 2) + ' pair at both beam flanges (Fc ' + (Fc / 1e3).toFixed(0) + ' > Fw ' + (Fw / 1e3).toFixed(0) + ' kN, cl 8.7.4)' : 'No stiffener needed (Fc ' + (Fc / 1e3).toFixed(0) + ' ≤ Fw ' + (Fw / 1e3).toFixed(0) + ' kN)';
        } else {
          var cap = DT.boltCap(20, '8.8', Math.min(10, sb.tw || 8), 410, 1), nb = Math.max(2, Math.ceil(j.V * 1e3 / cap.Vdb)), tp = Math.max(8, Math.ceil((sb.tw || 6) / 2) * 2), hp = Math.max(Math.round(0.6 * (sb.h || 200) / 10) * 10, (nb - 1) * 70 + 80);
          j.type = 'Fin plate (shear)'; j.bolts = nb + ' × M20 Gr 8.8 (1 row @ 70)'; j.plate = '100 × ' + hp + ' × ' + tp; j.weld = '6 mm fillet both sides to column'; j.inter = j.V * 1e3 / (nb * cap.Vdb); j.stiff = '—';
        }
        joints.push(j);
      });
    });
    var jg = {}; joints.forEach(function (j) { var k = j.type + '|' + j.beam + '|' + j.col + '|' + j.bolts + '|' + j.plate; if (!jg[k]) jg[k] = Object.assign({ n: 0 }, j); jg[k].n++; jg[k].V = Math.max(jg[k].V, j.V); jg[k].M = Math.max(jg[k].M, j.M); });
    var jointTypes = Object.keys(jg).map(function (k, i) { var x = jg[k]; x.mark = 'JT' + (i + 1); return x; });
    // ---- clash check ----
    var clashes = [], all = B.members.filter(function (m) { return S.get(m.sec); });
    function rad(m) { var s = S.get(m.sec); return Math.max(s.h || 30, s.b || 30) / 2; }
    for (var i2 = 0; i2 < all.length; i2++) for (var j2 = i2 + 1; j2 < all.length; j2++) {
      var A = all[i2], Bm = all[j2]; if (A.obj === Bm.obj) continue;
      if (Math.max(A.a[0], A.b[0]) + 600 < Math.min(Bm.a[0], Bm.b[0]) || Math.max(Bm.a[0], Bm.b[0]) + 600 < Math.min(A.a[0], A.b[0])) continue;
      if (Math.max(A.a[1], A.b[1]) + 600 < Math.min(Bm.a[1], Bm.b[1]) || Math.max(Bm.a[1], Bm.b[1]) + 600 < Math.min(A.a[1], A.b[1])) continue;
      if (Math.max(A.a[2], A.b[2]) + 600 < Math.min(Bm.a[2], Bm.b[2]) || Math.max(Bm.a[2], Bm.b[2]) + 600 < Math.min(A.a[2], A.b[2])) continue;
      var sd2 = segDist(A.a, A.b, Bm.a, Bm.b), lim2 = (rad(A) + rad(Bm)) * 0.85;
      if (sd2.d >= lim2) continue;
      var endA = sd2.s < 0.02 || sd2.s > 0.98, endB = sd2.t < 0.02 || sd2.t > 0.98;
      if (endA || endB) continue; // connection at a member end
      if ((A.role === 'handrail' || A.role === 'hrpost') && (Bm.role === 'handrail' || Bm.role === 'hrpost')) continue;
      clashes.push({ a: A, b: Bm, d: sd2.d, at: sd2.p });
      if (clashes.length > 200) break;
    }
    B.d3 = { settings: st, nodes: nodes.length, elems: elems.length, combos: combos, pdelta: pdelta, drift: drift, bases: bases, joints: joints, jointTypes: jointTypes, clashes: clashes,
      seismic: { Ah: Ah, T: Tn, W: Wtot, VB: VB, Q: Q }, warnings: warn, bandwidth: res._bw, dof: res._n };
    B.util = Math.max(0, Math.max.apply(null, B.members.filter(function (m) { return m.res; }).map(function (m) { return m.res.util; }).concat([0])));
    return B;
  }

  var api = { analyse3d: analyse3d, settings: settings, segDist: segDist };
  if (node) module.exports = api; else root.Modeller3D = api;
})(this);
