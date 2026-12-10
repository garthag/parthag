/* Roof truss on columns.
 * Truss types: PRATT, HOWE, FINK, FAN, WARREN (pitched) and PARALLEL (flat
 * Pratt, parallel chords, rigidly connected to the columns at both chords).
 * Truss members are pin-jointed (axial only); columns are beam-columns.
 * Knee braces (optional) give portal action between column and bottom chord.
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var S = node ? require('./sections.js') : root.Sections;
  var DS = node ? require('./design.js') : root.Design;
  var E = 2e8;

  var TYPES = {
    PRATT: 'Pratt truss', HOWE: 'Howe truss', FINK: 'Fink (compound) truss', FAN: 'Fan truss',
    WARREN: 'Warren truss', PARALLEL: 'Parallel-chord (flat Pratt) truss'
  };

  /** truss geometry in frame coordinates (m). Returns nodes, members (role TC/BC/WEB), top-chord node list */
  function geometry(type, W, H, theta, maxPanel) {
    var tn = Math.tan(theta), half = W / 2, slopeLen = half / Math.cos(theta);
    var nodes = [], mem = [], key = {};
    function N(x, y, tag) { var k = x.toFixed(4) + ',' + y.toFixed(4); if (key[k] !== undefined) return key[k]; nodes.push({ x: x, y: y, tag: tag || '' }); key[k] = nodes.length - 1; return key[k]; }
    function M(a, b, role) { if (a === b) return; for (var i = 0; i < mem.length; i++) if ((mem[i].a === a && mem[i].b === b) || (mem[i].a === b && mem[i].b === a)) return; mem.push({ a: a, b: b, role: role }); }
    var n = Math.max(2, Math.ceil(slopeLen / maxPanel));
    var depth = 0, T = [], B = [], i;
    function topY(x) { var xm = x <= half ? x : W - x; return H + xm * tn; }
    if (type === 'FINK') n = n > 2 ? 4 : 2;
    if (type === 'FAN') n = Math.min(Math.max(n, 2), 4);
    var dx = half / n;
    if (type === 'PARALLEL') depth = Math.max(0.6, Math.min(2.5, W / 12));
    // top chord nodes (left to right)
    for (i = 0; i <= 2 * n; i++) T.push(N(i * dx, topY(i * dx), 'T'));
    for (i = 0; i < 2 * n; i++) M(T[i], T[i + 1], 'TC');
    var sL = T[0], sR = T[2 * n];
    if (type === 'PRATT' || type === 'HOWE' || type === 'PARALLEL') {
      for (i = 0; i <= 2 * n; i++) B.push(type === 'PARALLEL' ? N(i * dx, topY(i * dx) - depth, 'B') : (i === 0 ? sL : i === 2 * n ? sR : N(i * dx, H, 'B')));
      for (i = 0; i < 2 * n; i++) M(B[i], B[i + 1], 'BC');
      for (i = type === 'PARALLEL' ? 1 : 1; i < 2 * n; i++) M(T[i], B[i], 'WEB'); // verticals (end posts are the columns)
      for (i = 0; i < n; i++) {
        var pr = type === 'HOWE';
        if (type === 'PARALLEL' || !pr) { if (i >= (type === 'PARALLEL' ? 0 : 1)) { M(T[i], B[i + 1], 'WEB'); M(T[2 * n - i], B[2 * n - i - 1], 'WEB'); } }
        else if (i >= 1) { M(B[i], T[i + 1], 'WEB'); M(B[2 * n - i], T[2 * n - i - 1], 'WEB'); }
      }
    } else if (type === 'WARREN') {
      var BL = [], BR = [];
      for (i = 0; i < n; i++) { BL.push(N((i + 0.5) * dx, H, 'B')); BR.push(N(W - (i + 0.5) * dx, H, 'B')); }
      M(sL, BL[0], 'BC'); M(sR, BR[0], 'BC');
      for (i = 0; i < n - 1; i++) { M(BL[i], BL[i + 1], 'BC'); M(BR[i], BR[i + 1], 'BC'); }
      M(BL[n - 1], BR[n - 1], 'BC');
      for (i = 0; i < n; i++) { M(BL[i], T[i + 1], 'WEB'); M(BR[i], T[2 * n - i - 1], 'WEB'); if (i >= 1) { M(T[i], BL[i], 'WEB'); M(T[2 * n - i], BR[i], 'WEB'); } }
      B = [sL].concat(BL, BR.slice().reverse(), [sR]);
    } else if (type === 'FAN') {
      var b1 = N(W / 3, H, 'B'), b2 = N(2 * W / 3, H, 'B');
      M(sL, b1, 'BC'); M(b1, b2, 'BC'); M(b2, sR, 'BC');
      for (i = 1; i <= n; i++) { M(b1, T[i], 'WEB'); M(b2, T[2 * n - i], 'WEB'); }
      B = [sL, b1, b2, sR];
    } else if (type === 'FINK') {
      var p1 = N(W / 3, H, 'B'), p2 = N(2 * W / 3, H, 'B');
      if (n === 2) {
        M(sL, p1, 'BC'); M(p1, p2, 'BC'); M(p2, sR, 'BC');
        M(T[1], p1, 'WEB'); M(p1, T[2], 'WEB'); M(T[3], p2, 'WEB'); M(p2, T[2], 'WEB');
        B = [sL, p1, p2, sR];
      } else {
        var aL = N(W / 6, H, 'B'), aR = N(5 * W / 6, H, 'B');
        var ap = T[4], kL = N((W / 3 + half) / 2, (H + nodes[ap].y) / 2, 'K'), kR = N(W - (W / 3 + half) / 2, (H + nodes[ap].y) / 2, 'K');
        M(sL, aL, 'BC'); M(aL, p1, 'BC'); M(p1, p2, 'BC'); M(p2, aR, 'BC'); M(aR, sR, 'BC');
        [[T[1], aL], [aL, T[2]], [T[2], p1], [p1, kL], [kL, ap], [T[3], kL], [kL, T[2]],
          [T[7], aR], [aR, T[6]], [T[6], p2], [p2, kR], [kR, ap], [T[5], kR], [kR, T[6]]].forEach(function (e) { M(e[0], e[1], 'WEB'); });
        B = [sL, aL, p1, p2, aR, sR];
      }
    }
    return { nodes: nodes, members: mem, top: T, bottom: B, n: n, dx: dx, depth: depth, supportL: sL, supportR: sR, apex: T[n],
      botL: type === 'PARALLEL' ? B[0] : null, botR: type === 'PARALLEL' ? B[2 * n] : null };
  }

  function build(inp, g, sec) {
    var type = inp.trussType, theta = g.theta;
    var maxP = Math.max(1.0, inp.purlinSpacing);
    if (type === 'FINK' || type === 'FAN') maxP = Math.max(maxP, 0.01);
    var tg = geometry(type, g.W, g.H, theta, maxP);
    var fix = inp.baseType === 'fixed' ? [1, 1, 1] : [1, 1, 0];
    var nodes = tg.nodes.map(function (p) { return { x: p.x, y: p.y, tag: p.tag }; }), members = [];
    function add(x, y, f) { nodes.push({ x: x, y: y, fix: f }); return nodes.length - 1; }
    function mm(a, b, s, role, side, pin, extra) {
      var o = { i: a, j: b, E: E, A: s.A * 1e-6, I: (s.Iz || 1e-9) * 1e-12, role: role, side: side, w: s.w, sec: s, pin: !!pin };
      if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
      members.push(o); return members.length - 1;
    }
    var baseL = add(0, 0, fix), baseR = add(g.W, 0, fix);
    var knee = inp.kneeBrace && type !== 'PARALLEL';
    var kb = 0, kbNodeL = null, kbNodeR = null;
    // columns
    [['L', baseL, tg.supportL, tg.botL], ['R', baseR, tg.supportR, tg.botR]].forEach(function (c) {
      var side = c[0], x = side === 'L' ? 0 : g.W;
      if (type === 'PARALLEL') {
        mm(c[1], c[3], sec.COL, 'COL', side); mm(c[3], c[2], sec.COL, 'COL', side);
      } else if (knee) {
        // brace to first bottom-chord node inboard of the support
        var cand = tg.bottom.filter(function (b) { return b !== tg.supportL && b !== tg.supportR; })
          .map(function (b) { return nodes[b]; });
        var want = Math.min(0.3 * g.H, g.W / 5), best = null;
        cand.forEach(function (p) { var d = Math.abs(Math.abs(p.x - x) - want); if (best === null || d < best.d) best = { d: d, x: p.x }; });
        var tx = best.x;
        var target = tg.bottom.filter(function (b) { return Math.abs(nodes[b].x - tx) < 1e-6; })[0];
        kb = Math.min(Math.max(Math.abs(tx - x), 0.8), 0.35 * g.H);
        var kn = add(x, g.H - kb);
        mm(c[1], kn, sec.COL, 'COL', side); mm(kn, c[2], sec.COL, 'COL', side);
        mm(kn, target, sec.KB, 'KB', side, true);
        if (side === 'L') kbNodeL = kn; else kbNodeR = kn;
      } else mm(c[1], c[2], sec.COL, 'COL', side);
    });
    tg.members.forEach(function (m) {
      var xm = (nodes[m.a].x + nodes[m.b].x) / 2;
      mm(m.a, m.b, sec[m.role], m.role, xm <= g.W / 2 ? 'L' : 'R', true);
    });
    return { nodes: nodes, members: members, supports: [baseL, baseR], eaveNodes: [tg.supportL, tg.supportR], apexNode: tg.apex, tg: tg, kb: kb,
      kneeNodes: [kbNodeL, kbNodeR] };
  }

  /** nodal load cases (purlins at top-chord nodes) */
  function cases(inp, ld, g, lay, model) {
    var tg = model.tg, s = g.bay, th = g.theta, c = Math.cos(th), sn = Math.sin(th), pd = ld.wind.pd;
    var T = tg.top, nodes = model.nodes, out = { DL: { udl: [], nodal: [] }, LL: { nodal: [] } };
    // truss self weight spread over top nodes by plan length
    var trussW = 0; model.members.forEach(function (m) { if (m.pin) trussW += m.w * 9.81e-3 * Math.hypot(nodes[m.j].x - nodes[m.i].x, nodes[m.j].y - nodes[m.i].y); });
    var swPlan = trussW / g.W;
    var Ws = ld.dead.roof * g.W * s + trussW + ld.dead.wall * s * g.H;
    var trib = T.map(function (t, i) {
      var x = nodes[t].x, xl = i > 0 ? (x + nodes[T[i - 1]].x) / 2 : x, xr = i < T.length - 1 ? (x + nodes[T[i + 1]].x) / 2 : x;
      return { left: Math.max(0, Math.min(xr, g.W / 2) - xl), right: Math.max(0, xr - Math.max(xl, g.W / 2)), plan: xr - xl };
    });
    T.forEach(function (t, i) {
      out.DL.nodal.push({ n: t, fy: -(ld.dead.roof * s + swPlan) * trib[i].plan });
      out.LL.nodal.push({ n: t, fy: -ld.live.roof * s * trib[i].plan });
    });
    model.members.forEach(function (m, mi) { if (m.role === 'COL') { var sw = m.w * 9.81e-3; out.DL.udl.push({ m: mi, qx: 0, qy: -sw }); Ws += sw * Math.abs(nodes[m.j].y - nodes[m.i].y) / 2; } });
    model.eaveNodes.forEach(function (n) { out.DL.nodal.push({ n: n, fy: -ld.dead.wall * s * g.H }); });
    ld.windCases.forEach(function (w) {
      var pl = (w.lw - w.cpi) * pd * s, pr = (w.rw - w.cpi) * pd * s;
      var plr = (w.lr - w.cpi) * pd * s, prr = (w.rr - w.cpi) * pd * s;
      var cs = { udl: [], nodal: [] };
      model.members.forEach(function (m, mi) { if (m.role === 'COL') cs.udl.push(m.side === 'L' ? { m: mi, qx: pl, qy: 0 } : { m: mi, qx: -pr, qy: 0 }); });
      T.forEach(function (t, i) {
        var sl = trib[i].left / c, sr = trib[i].right / c;
        cs.nodal.push({ n: t, fx: plr * sl * sn - prr * sr * sn, fy: -plr * sl * c - prr * sr * c });
      });
      out[w.id] = cs;
    });
    var Vb = ld.seismic.Ah * Ws;
    out.EL = { nodal: model.eaveNodes.map(function (n) { return { n: n, fx: Vb / 2 }; }) };
    out.ELn = { nodal: model.eaveNodes.map(function (n) { return { n: n, fx: -Vb / 2 }; }) };
    return { cases: out, seismicWeight: Ws, Vb: Vb, trussW: trussW };
  }

  function memberLen(model, m) { var a = model.nodes[m.i], b = model.nodes[m.j]; return Math.hypot(b.x - a.x, b.y - a.y); }

  /** envelope of axial force per pin member */
  function axialEnv(model, comb, combos) {
    return model.members.map(function (m, mi) {
      var C = 0, T = 0, Cg = 0, cc = 0, ct = 0;
      comb.forEach(function (cm, ci) {
        var N = cm[mi].N[0];
        if (-N > C) { C = -N; cc = ci; } if (N > T) { T = N; ct = ci; }
        var gravity = !Object.keys(combos[ci].f).some(function (k) { return k.indexOf('WL') === 0 || k.indexOf('EL') === 0; });
        if (gravity && -N > Cg) Cg = -N;
      });
      return { C: C, T: T, Cg: Cg, cc: cc, ct: ct };
    });
  }

  function checkMember(s, inp, model, mi, env, lay, g, localM) {
    var m = model.members[mi], L = memberLen(model, m) * 1000;
    var KLz, KLy;
    if (m.role === 'TC') { KLz = L; KLy = L; }
    else if (m.role === 'BC') { KLz = L; KLy = Math.max(L, (inp.bcRestraint > 0 ? inp.bcRestraint : g.W / 3) * 1000); }
    else { KLz = 0.85 * L; KLy = L; }
    var F = { C: env.C, T: env.T, M: m.role === 'TC' ? localM : 0 };
    return DS.trussMember(s, inp.grade, F, { L: L, KLz: KLz, KLy: KLy, nb: 2, wind: env.C > 0 && env.Cg < 0.05 * env.C });
  }

  function design(ctx, Eng) {
    var inp = ctx.inp, ld = ctx.ld, g = ctx.g, lay = ctx.lay, combos = ctx.combos, out = ctx.out, ov = ctx.override, stock = ctx.stock;
    var defs = out.groupDefs, byId = {}; defs.forEach(function (d) { byId[d.id] = d; });
    var cands = {};
    ['COL', 'TC', 'BC', 'WEB', 'KB'].forEach(function (id) {
      if (!byId[id]) return;
      cands[id] = Eng.candidates(byId[id], inp, stock, lay).filter(function (s) {
        if (id === 'TC' || id === 'BC') return s.type !== 'L' || s.b >= 50;
        if (s.type === '2L' || s.type === 'L') return s.leg ? s.leg >= 40 : s.b >= 40;
        return true;
      });
      if (!cands[id].length) throw new Error('No sections enabled for ' + byId[id].label + ' – enable families in Steel stock.');
    });
    var sec = { COL: cands.COL[Math.floor(cands.COL.length / 2)], TC: cands.TC[Math.floor(cands.TC.length / 3)], BC: cands.BC[Math.floor(cands.BC.length / 3)],
      WEB: cands.WEB[Math.floor(cands.WEB.length / 4)], KB: cands.KB ? cands.KB[Math.floor(cands.KB.length / 4)] : null };
    Object.keys(ov).forEach(function (k) { if (sec.hasOwnProperty(k) && S.get(ov[k])) sec[k] = S.get(ov[k]); });
    if (!sec.KB) sec.KB = sec.WEB;
    var model, fc, an, comb, env, serv, groupRes = {}, failed = {};
    var cr = inp.colRestraint > 0 ? inp.colRestraint : Math.min(g.H, 2 * lay.girtSp);

    function analyse() {
      model = build(inp, g, sec); fc = cases(inp, ld, g, lay, model); fc.crane = Eng.addCrane(inp, g, model, fc.cases);
      an = Eng.analyseCases(model, fc.cases, 11);
      comb = combos.map(function (cb) { return Eng.comboStations(an.st, cb, model.members.length); });
      env = axialEnv(model, comb, combos);
      serv = Eng.serviceability(inp, ld, g, model, an.res, 240);
    }
    // local top-chord bending when purlins fall between nodes
    var panelSlope = model ? 0 : 0;
    function localMoment() {
      var tg = model.tg, p = tg.dx / Math.cos(g.theta);
      var k = Math.ceil(p / Math.max(inp.purlinSpacing, 0.5) - 1e-6);
      if (k <= 1) return { M: 0, k: 1, p: p };
      var q = 1.5 * (ld.dead.roof + ld.live.roof) * g.bay * Math.cos(g.theta); // kN/m along slope (normal comp. approx)
      return { M: q * p * p / 10, k: k, p: p };
    }
    function chooseGroup(id) {
      var lm = localMoment();
      var list = cands[id].map(function (s) {
        var worst = null;
        model.members.forEach(function (m, mi) {
          if (m.role !== id) return;
          var r = checkMember(s, inp, model, mi, env[mi], lay, g, lm.M);
          if (!worst || r.util > worst.util) { worst = r; worst.member = mi; }
        });
        return { sec: s, res: worst, pass: worst.util <= inp.targetUtil };
      });
      return list;
    }
    function colDesign(s) {
      var worst = null, Kz = inp.baseType === 'fixed' ? (inp.kneeBrace ? 1.2 : 2.0) : 2.0;
      if (inp.trussType === 'PARALLEL') Kz = inp.baseType === 'fixed' ? 1.2 : 2.0;
      var L = { KLz: Kz * g.H * 1000, KLy: cr * 1000, LLT: cr * 1000, slLimit: 180 };
      comb.forEach(function (cm, ci) {
        model.members.forEach(function (m, mi) {
          if (m.role !== 'COL') return;
          var f = cm[mi], Pc = 0, Nt = 0, Mz = 0, Vm = 0;
          for (var k = 0; k < f.N.length; k++) { Pc = Math.min(Pc, f.N[k]); Nt = Math.max(Nt, f.N[k]); Mz = Math.max(Mz, Math.abs(f.M[k])); Vm = Math.max(Vm, Math.abs(f.V[k])); }
          var F = { N: Pc < -1e-6 ? Pc : Nt, Mz: Mz, My: 0, V: Vm };
          var r = DS.beamColumn(s, inp.grade, F, L);
          r.combo = combos[ci].id; r.comboDesc = combos[ci].desc; r.forces = F;
          if (!worst || r.util > worst.util) worst = r;
        });
      });
      worst.L = L;
      return worst;
    }
    var it;
    for (it = 0; it < 4; it++) {
      analyse();
      var changed = false;
      ['TC', 'BC', 'WEB', 'KB'].forEach(function (id) {
        if (!byId[id] || ov[id]) return;
        var list = chooseGroup(id), p = list.filter(function (x) { return x.pass; })[0];
        if (!p) { p = list[list.length - 1]; failed[id] = true; } else failed[id] = false;
        if (p.sec !== sec[id]) { sec[id] = p.sec; changed = true; }
      });
      if (!ov.COL) {
        var pc = null;
        for (var i = 0; i < cands.COL.length; i++) { var r = colDesign(cands.COL[i]); if (r.util <= inp.targetUtil) { pc = cands.COL[i]; break; } }
        if (!pc) { pc = cands.COL[cands.COL.length - 1]; failed.COL = true; } else failed.COL = false;
        if (pc !== sec.COL) { sec.COL = pc; changed = true; }
      }
      if (!changed && it > 0) break;
    }
    analyse();
    // serviceability: stiffen chords if apex deflection fails (truss stiffness ~ chord area)
    for (var sIt = 0; sIt < 8 && serv.apexRatio > 1; sIt++) {
      var bump = false;
      ['TC', 'BC'].forEach(function (id) { if (ov[id]) return; var ix = cands[id].indexOf(sec[id]); if (ix < cands[id].length - 1) { sec[id] = cands[id][ix + 1]; bump = true; } });
      if (!bump) break; analyse();
    }
    for (sIt = 0; sIt < 12 && serv.swayRatio > 1; sIt++) {
      if (ov.COL) break; var ic = cands.COL.indexOf(sec.COL); if (ic >= cands.COL.length - 1) break;
      sec.COL = cands.COL[ic + 1]; analyse();
    }
    // final strength re-check after stiffening (self-weight changed): only move sections up
    for (var fIt = 0; fIt < 3; fIt++) {
      var up = false;
      ['TC', 'BC', 'WEB', 'KB'].forEach(function (id) {
        if (!byId[id] || ov[id]) return;
        var list = chooseGroup(id), ix = cands[id].indexOf(sec[id]);
        var p = list.filter(function (x, k) { return x.pass && cands[id].indexOf(x.sec) >= ix; })[0];
        if (!list.filter(function (x) { return x.sec === sec[id]; })[0].pass && p) { sec[id] = p.sec; up = true; }
      });
      if (!ov.COL && colDesign(sec.COL).util > inp.targetUtil) {
        for (var ci2 = cands.COL.indexOf(sec.COL) + 1; ci2 < cands.COL.length; ci2++) if (colDesign(cands.COL[ci2]).util <= inp.targetUtil) { sec.COL = cands.COL[ci2]; up = true; break; }
      }
      if (!up) break; analyse();
    }
    var lm = localMoment();
    ['TC', 'BC', 'WEB', 'KB'].forEach(function (id) {
      if (!byId[id]) return;
      var list = chooseGroup(id), cur = list.filter(function (x) { return x.sec === sec[id]; })[0];
      groupRes[id] = { sec: sec[id], res: cur.res, pass: cur.res.util <= inp.targetUtil, overridden: !!ov[id],
        options: list.filter(function (x) { return x.pass; }).slice(0, 8),
        all: list.map(function (x) { return { name: x.sec.name, util: x.res.util, pass: x.pass, w: x.sec.w }; }) };
      var mi = cur.res.member, e = env[mi];
      cur.res.forces = { C: e.C, T: e.T };
      cur.res.combo = combos[e.C >= e.T ? e.cc : e.ct].id; cur.res.comboDesc = combos[e.C >= e.T ? e.cc : e.ct].desc;
      cur.res.at = 'member ' + (mi + 1) + ', L = ' + memberLen(model, model.members[mi]).toFixed(2) + ' m';
    });
    Object.keys(groupRes).forEach(function (k) { failed[k] = !groupRes[k].pass; });
    var colRes = colDesign(sec.COL);
    failed.COL = colRes.util > inp.targetUtil;
    groupRes.COL = { sec: sec.COL, res: colRes, pass: colRes.util <= inp.targetUtil, overridden: !!ov.COL };
    Object.keys(groupRes).forEach(function (k) { out.groups[k] = groupRes[k]; });
    out.groups.COL.all = cands.COL.map(function (s) { return { name: s.name, w: s.w }; });
    // weights
    var trussWt = 0;
    model.members.forEach(function (m) { if (m.pin) trussWt += m.w * memberLen(model, m); });
    var colWt = 0; model.members.forEach(function (m) { if (m.role === 'COL') colWt += m.w * memberLen(model, m); });
    var util = Math.max.apply(null, Object.keys(groupRes).map(function (k) { return groupRes[k].res.util; }).concat([serv.apexRatio, serv.swayRatio]));
    out.frame = { col: sec.COL, raf: null, colRes: colRes, rafRes: groupRes.TC.res, serv: serv, util: util,
      pass: util <= inp.targetUtil + 1e-9 && !Object.keys(failed).some(function (k) { return failed[k]; }),
      weightPerFrame: trussWt + colWt, trussWeight: trussWt, seismicWeight: fc.seismicWeight, Vb: fc.Vb, crane: fc.crane, colL: colRes.L,
      rafL: { KLz: 0, KLy: 0, LLT: 0 }, combForces: comb, model: model, reactions: Eng.reactionsOf(model, an.res, combos),
      roles: model.members.map(function (m) { return m.role; }), axial: env, localTC: lm,
      conn: { knee: { M: 0, V: 0, N: 0 }, apex: { M: 0, V: 0, N: 0 } } };
    out.frameSearch = { pairs: 0, evaluated: it + 1, note: 'truss sizing iterations' };
    Object.keys(failed).forEach(function (k) { if (failed[k] && byId[k]) out.warnings.push(byId[k].label + ': no available section passes – heaviest shown.'); });
    if (lm.k > 1) out.warnings.push('Truss panel ' + lm.p.toFixed(2) + ' m along slope > purlin spacing: ' + (lm.k - 1) + ' intermediate purlin(s) per panel; top chord designed for local bending ' + lm.M.toFixed(2) + ' kNm.');
    // purlin layout at truss top-chord nodes (+ intermediates)
    var tg = model.tg, cos = Math.cos(g.theta), pos = [];
    for (var j = 0; j <= tg.n; j++) for (var q = 0; q < (j < tg.n ? lm.k : 1); q++) pos.push((j * tg.dx + q * tg.dx / lm.k) / cos);
    pos = pos.map(function (p) { return Math.min(Math.max(p, 0.1), g.slopeLen - 0.15); });
    lay.purlinPos = pos; lay.nPurlinLines = pos.length; lay.purlinSp = tg.dx / cos / lm.k;
    lay.qty.PUR = { n: pos.length * 2 * g.nBays, len: g.bay }; lay.qty.PUR.total = lay.qty.PUR.n * g.bay;
    lay.qty.SAG = { n: inp.sagRods * (pos.length - 1) * 2 * g.nBays, len: lay.purlinSp }; lay.qty.SAG.total = lay.qty.SAG.n * lay.purlinSp;
    lay.haunchLen = 0;
    out.lay = lay;
    // alternatives: family schemes (same forces – truss is statically determinate)
    var schemes = [
      ['Double angles (chords) + single angles (webs)', { TC: '2ISA', BC: '2ISA', WEB: 'ISA', KB: 'ISA' }],
      ['Double angles throughout', { TC: '2ISA', BC: '2ISA', WEB: '2ISA', KB: '2ISA' }],
      ['Square hollow sections (IS 4923)', { TC: 'SHS', BC: 'SHS', WEB: 'SHS', KB: 'SHS' }],
      ['Tubular (CHS) truss', { TC: 'CHS', BC: 'CHS', WEB: 'CHS', KB: 'CHS' }],
      ['SHS chords + angle webs', { TC: 'SHS', BC: 'SHS', WEB: 'ISA', KB: 'ISA' }]
    ];
    var alts = [];
    schemes.forEach(function (sc) {
      var pickd = {}, wt = 0, ok = true, utils = [];
      ['TC', 'BC', 'WEB', 'KB'].forEach(function (id) {
        if (!byId[id]) return;
        var fam = sc[1][id];
        var cl = S.LIB.filter(function (s) { return s.family === fam && !(stock && stock.items && stock.items[s.name] && stock.items[s.name].on === false) && (s.type !== 'L' && s.type !== '2L' || (s.leg || s.b) >= 40); }).sort(function (a, b) { return a.w - b.w; });
        var p = null;
        for (var i = 0; i < cl.length && !p; i++) {
          var u = 0;
          model.members.forEach(function (m, mi) { if (m.role === id) u = Math.max(u, checkMember(cl[i], inp, model, mi, env[mi], lay, g, lm.M).util); });
          if (u <= inp.targetUtil) { p = cl[i]; utils.push(u); }
        }
        if (!p) { ok = false; return; }
        pickd[id] = p.name;
        model.members.forEach(function (m) { if (m.role === id) wt += p.w * memberLen(model, m); });
      });
      if (!ok) return;
      var cur = Object.keys(pickd).every(function (k) { return sec[k].name === pickd[k]; });
      alts.push({ label: sc[0], parts: Object.keys(pickd).map(function (k) { return [byId[k].label.replace('Truss ', ''), pickd[k]]; }), weightPerFrame: wt + colWt,
        utils: [Math.max.apply(null, utils)], serv: serv, override: pickd, current: cur, note: 'truss ' + Math.round(wt) + ' kg' });
    });
    out.frameAlts = alts.sort(function (a, b) { return a.weightPerFrame - b.weightPerFrame; });
  }

  var api = { design: design, geometry: geometry, TYPES: TYPES, memberLen: memberLen };
  if (node) module.exports = api; else root.Truss = api;
})(this);
