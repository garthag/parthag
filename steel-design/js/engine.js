/* Design engine: builds the portal-frame model, runs all load cases and IS 800
 * combinations, designs every member group and searches the available steel
 * stock for the lightest passing section combinations.
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var S = node ? require('./sections.js') : root.Sections;
  var LD = node ? require('./loads.js') : root.Loads;
  var AN = node ? require('./analysis.js') : root.Analysis;
  var DS = node ? require('./design.js') : root.Design;

  var NST = 21; // stations per member

  var DEFAULTS = {
    projectName: 'Design of Steel Structure – Industrial Shed', client: '', location: '', jobNo: 'SD-001',
    designer: '', checker: '', approver: '', drawingPrefix: 'SD',
    length: 36, width: 20, eaveHeight: 8, slopeRatio: 10, baySpacing: 6,
    purlinSpacing: 1.5, girtSpacing: 1.8, brickWall: 0, gableColSpacing: 6,
    baseType: 'pinned', haunch: true, flyBraceEvery: 2, colRestraint: 0,
    grade: 'E250', boltGrade: '8.8', anchorGrade: '4.6', fck: 25, sbc: 200, foundDepth: 1.5,
    roofSheetDL: 0.08, purlinDL: 0.08, collateralDL: 0.15, wallCladDL: 0.10, roofLL: 0, snowS0: 0,
    Vb: 44, terrain: 2, k1: 1.0, k3: 1.0, k4: 1.0, permeability: 'medium',
    seismicZone: 'III', soilType: 'II', importance: 1.0, R: 3,
    purlinContinuity: 'simple', sagRods: 1, cladding: 'elastic', targetUtil: 1.0,
    respectStock: false, stockLength: 12, wastagePct: 3,
    system: 'PORTAL', use: 'industrial', trussType: 'PRATT', kneeBrace: true, bcRestraint: 0, trussConn: 'bolted',
    pebTaper: 0.35,
    craneCap: 0, craneRail: 0, craneEcc: 0.6, craneWheelBase: 3.5, craneHookApp: 1.0
  };

  var MAIN = {
    PORTAL: [
      { id: 'COL', label: 'Main frame column', mark: 'C', fam: ['ISMB', 'ISWB', 'ISHB'] },
      { id: 'RAF', label: 'Main frame rafter', mark: 'R', fam: ['ISMB', 'ISWB'] }],
    PEB: [
      { id: 'COL', label: 'PEB tapered column (built-up)', mark: 'C', fam: ['BU'] },
      { id: 'RAF', label: 'PEB tapered rafter (built-up)', mark: 'R', fam: ['BU'] }],
    TRUSS: [
      { id: 'COL', label: 'Column (truss support)', mark: 'C', fam: ['ISMB', 'ISWB', 'ISHB'] },
      { id: 'TC', label: 'Truss top chord', mark: 'TC', fam: ['2ISA'] },
      { id: 'BC', label: 'Truss bottom chord', mark: 'BC', fam: ['2ISA'] },
      { id: 'WEB', label: 'Truss web members', mark: 'TW', fam: ['ISA', '2ISA'] },
      { id: 'KB', label: 'Knee brace', mark: 'KB', fam: ['ISA', '2ISA'] }]
  };
  var SECONDARY = [
    { id: 'PUR', label: 'Roof purlin', mark: 'P', fam: ['CF-Z', 'CF-C', 'ISMC'] },
    { id: 'GRT', label: 'Side / gable girt', mark: 'G', fam: ['CF-Z', 'CF-C', 'ISMC'] },
    { id: 'GCL', label: 'Gable wind column', mark: 'GC', fam: ['ISMB', 'ISMC', 'ISWB'] },
    { id: 'RBR', label: 'Roof bracing (X)', mark: 'RB', fam: ['ROD', 'ISA'] },
    { id: 'WBR', label: 'Wall bracing (X)', mark: 'WB', fam: ['ROD', 'ISA'] },
    { id: 'STR', label: 'Eave strut / tie', mark: 'ES', fam: ['SHS', 'CHS', 'RHS', 'ISA'] },
    { id: 'SAG', label: 'Sag rod', mark: 'SR', fam: ['ROD'] }
  ];
  function groupDefs(system, inp) {
    var m = (MAIN[system] || MAIN.PORTAL).filter(function (g) { return g.id !== 'KB' || (inp && inp.kneeBrace && inp.trussType !== 'PARALLEL'); });
    return m.concat(SECONDARY);
  }
  var GROUPS = groupDefs('PORTAL');

  function merge(inp) { var o = {}; Object.keys(DEFAULTS).forEach(function (k) { o[k] = (inp && inp[k] !== undefined && inp[k] !== '' && inp[k] !== null) ? inp[k] : DEFAULTS[k]; }); return o; }

  /** Geometry of secondary members and quantities */
  function layout(inp, g) {
    var lay = {};
    var e0 = 0.4, e1 = 0.25, n = Math.ceil((g.slopeLen - e0 - e1) / inp.purlinSpacing) + 1;
    lay.nPurlinLines = Math.max(2, n);
    lay.purlinSp = (g.slopeLen - e0 - e1) / (lay.nPurlinLines - 1);
    lay.purlinPos = []; for (var i = 0; i < lay.nPurlinLines; i++) lay.purlinPos.push(e0 + i * lay.purlinSp);
    var b0 = Math.max(inp.brickWall, 0.2), top = g.H - 0.3;
    var ng = Math.max(2, Math.ceil((top - b0) / inp.girtSpacing) + 1);
    lay.nGirtRows = ng; lay.girtSp = (top - b0) / (ng - 1);
    lay.girtPos = []; for (i = 0; i < ng; i++) lay.girtPos.push(b0 + i * lay.girtSp);
    var nSpan = Math.max(1, Math.round(g.W / inp.gableColSpacing));
    lay.nGableSpans = nSpan; lay.gcs = g.W / nSpan; lay.nGableColsPerEnd = nSpan - 1;
    lay.bracedBays = g.nBays >= 3 ? [0, g.nBays - 1] : [0];
    lay.npSlope = Math.max(1, Math.round(g.slopeLen / g.bay));
    lay.panel = g.slopeLen / lay.npSlope;
    lay.rbDiag = Math.sqrt(lay.panel * lay.panel + g.bay * g.bay);
    lay.wbTiers = g.H > 1.5 * g.bay ? 2 : 1;
    lay.wbDiag = Math.sqrt(Math.pow(g.H / lay.wbTiers, 2) + g.bay * g.bay);
    lay.haunchLen = inp.haunch ? Math.max(1.0, Math.round(g.W / 10 * 10) / 10) : 0;
    // member counts and total lengths per group (m)
    var nF = g.nFrames, nb = lay.bracedBays.length;
    lay.qty = {
      COL: { n: 2 * nF, len: g.H }, RAF: { n: 2 * nF, len: g.slopeLen },
      PUR: { n: lay.nPurlinLines * 2 * g.nBays, len: g.bay },
      GRT: { n: lay.nGirtRows * 2 * g.nBays + lay.nGirtRows * 2 * nSpan, len: g.bay },
      GCL: { n: 2 * lay.nGableColsPerEnd, len: g.hRidge },
      RBR: { n: nb * 2 * lay.npSlope * 2, len: lay.rbDiag },
      WBR: { n: 2 * nb * 2 * lay.wbTiers, len: lay.wbDiag },
      STR: { n: 2 * g.nBays, len: g.bay },
      SAG: { n: inp.sagRods * (lay.nPurlinLines - 1) * 2 * g.nBays, len: lay.purlinSp }
    };
    Object.keys(lay.qty).forEach(function (k) { lay.qty[k].total = lay.qty[k].n * lay.qty[k].len; });
    return lay;
  }

  function candidates(group, inp, stock, lay) {
    var fams = (stock && stock.families && stock.families[group.id]) || group.fam;
    return S.LIB.filter(function (s) {
      if (fams.indexOf(s.family) < 0) return false;
      var st = stock && stock.items && stock.items[s.name];
      if (st && st.on === false) return false;
      if (inp.respectStock && st && st.qty > 0 && lay && lay.qty[group.id] && lay.qty[group.id].total > st.qty) return false;
      return true;
    }).sort(function (a, b) { return a.w - b.w; });
  }

  // ---------------- main frame (generic helpers) -----------------
  /* model members carry: role ('COL'|'RAF'), side ('L'|'R'), w (kg/m). model.eaveNodes = [l, r], apexNode */
  function frameModel(inp, g, col, raf) {
    var E = 2e8, fix = inp.baseType === 'fixed' ? [1, 1, 1] : [1, 1, 0];
    function m(i, j, s, role, side) { return { i: i, j: j, E: E, A: s.A * 1e-6, I: s.Iz * 1e-12, role: role, side: side, w: s.w, sec: s }; }
    return {
      nodes: [{ x: 0, y: 0, fix: fix }, { x: 0, y: g.H }, { x: g.W / 2, y: g.hRidge }, { x: g.W, y: g.H }, { x: g.W, y: 0, fix: fix }],
      members: [m(0, 1, col, 'COL', 'L'), m(1, 2, raf, 'RAF', 'L'), m(2, 3, raf, 'RAF', 'R'), m(4, 3, col, 'COL', 'R')],
      eaveNodes: [1, 3], apexNode: 2, supports: [0, 4]
    };
  }

  /** load cases for a frame whose members are tagged COL/RAF with side L/R */
  function frameCases(inp, ld, g, lay, model) {
    var s = g.bay, c = Math.cos(g.theta), sn = Math.sin(g.theta), pd = ld.wind.pd;
    var cases = { DL: { udl: [], nodal: [] }, LL: { udl: [] } };
    var wallP = ld.dead.wall * s * g.H, Ws = ld.dead.roof * g.W * s + ld.dead.wall * s * g.H;
    model.members.forEach(function (mb, mi) {
      var sw = mb.w * 9.81e-3, L = Math.hypot(model.nodes[mb.j].x - model.nodes[mb.i].x, model.nodes[mb.j].y - model.nodes[mb.i].y);
      if (mb.role === 'COL') { cases.DL.udl.push({ m: mi, qx: 0, qy: -sw }); Ws += sw * L / 2; }
      else { cases.DL.udl.push({ m: mi, qx: 0, qy: -(ld.dead.roof * s * c + sw) }); cases.LL.udl.push({ m: mi, qx: 0, qy: -ld.live.roof * s * c }); Ws += sw * L; }
    });
    model.eaveNodes.forEach(function (n) { cases.DL.nodal.push({ n: n, fy: -wallP }); });
    ld.windCases.forEach(function (w) {
      var pl = (w.lw - w.cpi) * pd * s, pr = (w.rw - w.cpi) * pd * s;
      var plr = (w.lr - w.cpi) * pd * s, prr = (w.rr - w.cpi) * pd * s;
      cases[w.id] = { udl: model.members.map(function (mb, mi) {
        if (mb.role === 'COL') return mb.side === 'L' ? { m: mi, qx: pl, qy: 0 } : { m: mi, qx: -pr, qy: 0 };
        return mb.side === 'L' ? { m: mi, qx: plr * sn, qy: -plr * c } : { m: mi, qx: -prr * sn, qy: -prr * c };
      }) };
    });
    var cr = addCrane(inp, g, model, cases);
    if (cr) Ws += cr.seis;
    var Vb = ld.seismic.Ah * Ws;
    cases.EL = { nodal: model.eaveNodes.map(function (n) { return { n: n, fx: Vb / 2 }; }) };
    cases.ELn = { nodal: model.eaveNodes.map(function (n) { return { n: n, fx: -Vb / 2 }; }) };
    return { cases: cases, seismicWeight: Ws, Vb: Vb, crane: cr };
  }

  /** add crane cases CRL / CRR (vertical, max on left / right) and SU / SUn (surge) to a frame's load cases */
  function addCrane(inp, g, model, cases) {
    var cr = craneLoads(inp, g, g.bay);
    if (!cr) return null;
    function put(cs, side, P, H) {
      model.members.forEach(function (mb, mi) {
        if (mb.role !== 'COL' || mb.side !== side) return;
        var ni = model.nodes[mb.i], nj = model.nodes[mb.j], y0 = Math.min(ni.y, nj.y), y1 = Math.max(ni.y, nj.y);
        if (Math.abs(ni.x - nj.x) > 1e-6 || cr.hr < y0 - 1e-9 || cr.hr >= y1) return;
        var a = Math.abs(cr.hr - ni.y);
        var e = side === 'L' ? cr.e : -cr.e; // bracket on the inner face
        cs.point.push({ m: mi, a: a, fx: H || 0, fy: -P, mz: -P * e });
      });
    }
    cases.CRL = { point: [] }; put(cases.CRL, 'L', cr.Rmax); put(cases.CRL, 'R', cr.Rmin);
    cases.CRR = { point: [] }; put(cases.CRR, 'L', cr.Rmin); put(cases.CRR, 'R', cr.Rmax);
    cases.SU = { point: [] }; put(cases.SU, 'L', 0, cr.H); put(cases.SU, 'R', 0, cr.H);
    cases.SUn = { point: [] }; put(cases.SUn, 'L', 0, -cr.H); put(cases.SUn, 'R', 0, -cr.H);
    return cr;
  }

  /**
   * EOT crane loads on one frame (IS 875-2 cl 6.3 / IS 800 Table 4).
   * Crane weights follow typical Indian EOT data (bridge ≈ 1.6 W^0.85 t, crab ≈ 0.3 W).
   * Rmax/Rmin = column reaction of one gantry line from two wheels (spacing c) on a simply supported gantry of span = bay.
   */
  function craneLoads(inp, g, bay) {
    var cap = +inp.craneCap || 0;
    if (cap <= 0) return null;
    var W = cap * 9.81, Wc = 0.3 * W, Wb = 1.6 * Math.pow(cap, 0.85) * 9.81;
    var Lc = Math.max(3, g.W - 1.0), a = Math.min(+inp.craneHookApp || 1, Lc / 3);
    var hr = +inp.craneRail > 0 ? +inp.craneRail : Math.max(1, g.H - 1.5);
    hr = Math.min(hr, g.H - 0.3);
    var Rend = (W + Wc) * (Lc - a) / Lc + Wb / 2, Rend2 = (W + Wc) * a / Lc + Wb / 2;
    var c = Math.min(+inp.craneWheelBase || 3.5, bay * 0.95);
    var fac = 1 + (bay - c) / bay; // two equal wheels, one over the column
    var impV = 1.25, Pw = Rend / 2, Pw2 = Rend2 / 2;
    var gw = 0.9 * bay; // self weight of gantry girder + rail ≈ 0.9 kN/m × bay (typical)
    var Rmax = Pw * impV * fac + gw, Rmin = Pw2 * fac + gw;
    var Hs = 0.10 * (W + Wc) / 4 * fac; // surge 10 % of (W + crab) shared by 4 wheels
    return { cap: cap, W: W, Wc: Wc, Wb: Wb, Lc: Lc, a: a, hr: hr, e: +inp.craneEcc || 0.6, c: c,
      Pw: Pw, Pw2: Pw2, Rmax: Rmax, Rmin: Rmin, H: Hs, seis: (Wb + Wc) / 2 + 2 * gw };
  }

  function stations(mr, nst, xs) {
    nst = nst || NST;
    var out = { N: [], V: [], M: [], x: [] };
    for (var k = 0; k < nst; k++) {
      var x = xs ? xs[k] : mr.L * k / (nst - 1), f = AN.forcesAt(mr, x);
      out.x.push(x); out.N.push(f.N); out.V.push(f.V); out.M.push(f.M);
    }
    return out;
  }
  /** station positions per member: uniform, with stations moved to either side of any concentrated load */
  function stationX(L, nst, pts) {
    var xs = []; for (var k = 0; k < nst; k++) xs.push(L * k / (nst - 1));
    var used = {};
    pts.forEach(function (a) {
      if (a <= 1e-6 || a >= L - 1e-6) return;
      var k = Math.round(a / L * (nst - 1)); k = Math.max(1, Math.min(nst - 3, k));
      while (used[k] || used[k + 1]) { k++; if (k > nst - 3) return; }
      xs[k] = a - 1e-6; xs[k + 1] = a + 1e-6; used[k] = used[k + 1] = 1;
    });
    return xs.sort(function (p, q) { return p - q; });
  }

  /** analyse every load case; returns per-case results and member stations */
  function analyseCases(model, cases, nst) {
    nst = nst || NST;
    var res = {}, st = {}, pts = model.members.map(function () { return []; });
    Object.keys(cases).forEach(function (k) { res[k] = AN.analyse(model, cases[k]); (cases[k].point || []).forEach(function (p) { if (pts[p.m].indexOf(p.a) < 0) pts[p.m].push(p.a); }); });
    var xsAll = res.DL ? res.DL.members.map(function (m, mi) { return pts[mi].length ? stationX(m.L, nst, pts[mi]) : null; }) : [];
    Object.keys(res).forEach(function (k) { st[k] = res[k].members.map(function (m, mi) { return stations(m, nst, xsAll[mi]); }); });
    return { res: res, st: st };
  }
  /** factored station forces for one combination: array per member {N,V,M,x} */
  function comboStations(st, cb, nMem) {
    var out = [];
    for (var mi = 0; mi < nMem; mi++) {
      var ref = st.DL[mi], n = ref.x.length, N = new Array(n).fill(0), V = new Array(n).fill(0), M = new Array(n).fill(0);
      Object.keys(cb.f).forEach(function (lc) { var f = cb.f[lc], a = st[lc] && st[lc][mi]; if (!a) return; for (var k = 0; k < n; k++) { N[k] += f * a.N[k]; V[k] += f * a.V[k]; M[k] += f * a.M[k]; } });
      out.push({ N: N, V: V, M: M, x: ref.x });
    }
    return out;
  }
  function reactionsOf(model, res, combos) {
    var sup = model.supports;
    return combos.map(function (cb) {
      var R = new Array(model.nodes.length * 3).fill(0);
      Object.keys(cb.f).forEach(function (lc) { if (res[lc]) res[lc].R.forEach(function (v, i) { R[i] += cb.f[lc] * v; }); });
      var o = { combo: cb.id, sup: sup.map(function (n) { return { node: n, H: R[n * 3], V: R[n * 3 + 1], M: R[n * 3 + 2] }; }) };
      o.left = o.sup[0]; o.right = o.sup[o.sup.length - 1];
      return o;
    });
  }
  function serviceability(inp, ld, g, model, res, deflDiv) {
    var apex = Math.abs(res.LL.D[model.apexNode * 3 + 1]) * 1000;
    var sway = 0, swayCase = '';
    ld.windCases.forEach(function (w) {
      var d = Math.max.apply(null, model.eaveNodes.map(function (n) { return Math.abs(res[w.id].D[n * 3]); })) * 1000;
      if (d > sway) { sway = d; swayCase = w.id; }
    });
    var dd = deflDiv || (inp.cladding === 'brittle' ? 240 : 180);
    var deflLim = g.W * 1000 / dd, swayLim = g.H * 1000 / (inp.cladding === 'brittle' ? 240 : 150);
    return { apex: apex, apexLim: deflLim, apexDiv: dd, apexRatio: apex / deflLim, sway: sway, swayLim: swayLim, swayRatio: sway / swayLim, swayCase: swayCase };
  }

  function evalFrame(inp, ld, g, lay, combos, col, raf, keepDetail) {
    var model = frameModel(inp, g, col, raf);
    var fc = frameCases(inp, ld, g, lay, model);
    var an = analyseCases(model, fc.cases), res = an.res, st = an.st;
    // haunch depth ratio per rafter station
    var Lr = g.slopeLen, Lh = lay.haunchLen / Math.cos(g.theta);
    function dRatio(mi, x) {
      if (!Lh) return 1;
      var xe = mi === 1 ? x : Lr - x;
      return xe < Lh ? 1 + (1 - xe / Lh) : 1; // haunch doubles depth at the knee
    }
    var colL = { KLz: (inp.baseType === 'fixed' ? 1.2 : 2.0) * g.H * 1000, KLy: 0, LLT: 0, slLimit: 180 };
    var cr = inp.colRestraint > 0 ? inp.colRestraint : Math.min(g.H, 2 * lay.girtSp);
    colL.KLy = cr * 1000; colL.LLT = cr * 1000;
    var fly = inp.flyBraceEvery * lay.purlinSp;
    var rafL = { KLz: g.slopeLen * 1000, KLy: fly * 1000, LLT: fly * 1000, slLimit: 180 };
    var worstC = null, worstR = null;
    var envelope = combos.map(function (cb) {
      var mem = comboStations(st, cb, 4);
      [[0, 3], [1, 2]].forEach(function (pair, gi) {
        pair.forEach(function (mi) {
          var m = mem[mi], Pc = 0, Mz = 0, Vm = 0, Nt = 0;
          for (var k = 0; k < NST; k++) {
            Pc = Math.min(Pc, m.N[k]); Nt = Math.max(Nt, m.N[k]); Vm = Math.max(Vm, Math.abs(m.V[k]));
            var mz = Math.abs(m.M[k]) / (gi === 1 ? dRatio(mi, m.x[k]) : 1);
            Mz = Math.max(Mz, mz);
          }
          var F = { N: Pc < -1e-6 ? Pc : Nt, Mz: Mz, My: 0, V: Vm };
          var r = DS.beamColumn(gi === 0 ? col : raf, inp.grade, F, gi === 0 ? colL : rafL);
          r.combo = cb.id; r.comboDesc = cb.desc; r.forces = F; r.member = mi;
          if (gi === 0) { if (!worstC || r.util > worstC.util) worstC = r; }
          else if (!worstR || r.util > worstR.util) worstR = r;
        });
      });
      return keepDetail ? mem : null;
    });
    var serv = serviceability(inp, ld, g, model, res);
    var util = Math.max(worstC.util, worstR.util, serv.apexRatio, serv.swayRatio);
    var wt = 2 * g.H * col.w + 2 * g.slopeLen * raf.w;
    var out = { col: col, raf: raf, colRes: worstC, rafRes: worstR, serv: serv, util: util,
      pass: util <= inp.targetUtil + 1e-9 && !worstC.slenderWarn && !worstR.slenderWarn, weightPerFrame: wt,
      seismicWeight: fc.seismicWeight, Vb: fc.Vb, colL: colL, rafL: rafL, crane: fc.crane };
    if (keepDetail) {
      out.combForces = envelope; out.caseResults = res; out.model = model; out.caseStations = st;
      // support reactions (max/min per combo) for base plate design
      out.reactions = reactionsOf(model, res, combos);
      out.conn = connForces(envelope, 1, 2);
      out.roles = model.members.map(function (m) { return m.role; });
    }
    return out;
  }

  /** knee (start of rafter mi) and apex (end of rafter mi) forces */
  function connForces(envelope, kneeMem, apexMem) {
    var o = { knee: { M: 0, V: 0, N: 0 }, apex: { M: 0, V: 0, N: 0 } };
    envelope.forEach(function (mem) {
      var a = mem[kneeMem], b = mem[apexMem === undefined ? kneeMem : apexMem];
      if (Math.abs(a.M[0]) > o.knee.M) { o.knee.M = Math.abs(a.M[0]); o.knee.N = a.N[0]; }
      o.knee.V = Math.max(o.knee.V, Math.abs(a.V[0]));
      if (Math.abs(b.M[0]) > o.apex.M) { o.apex.M = Math.abs(b.M[0]); o.apex.N = b.N[0]; }
      o.apex.V = Math.max(o.apex.V, Math.abs(b.V[0]));
    });
    return o;
  }

  // ------------- secondary members ---------------
  function designPurlin(inp, ld, g, lay, s) {
    var sp = lay.purlinSp, L = g.bay, c = Math.cos(g.theta), sn = Math.sin(g.theta);
    var sw = s.w * 9.81e-3, gd = (ld.dead.sheet + ld.dead.collateral) * sp + sw;
    var ll = ld.live.roof * sp * c, wu = ld.wind.roofUplift * sp;
    var cont = inp.purlinContinuity === 'continuous', k = cont ? 10 : 8;
    var Ly = L / (inp.sagRods + 1);
    var g1n = 1.5 * (gd + ll) * c, g1t = 1.5 * (gd + ll) * sn;
    var upn = Math.max(0, 1.5 * wu - 0.9 * gd * c), upt = 0.9 * gd * sn;
    var cases = [
      { name: '1.5(DL+LL)', Mz: g1n * L * L / k, My: g1t * Ly * Ly / 8, V: g1n * L * (cont ? 0.6 : 0.5), restrained: true },
      { name: '0.9DL+1.5WL (uplift)', Mz: upn * L * L / k, My: upt * Ly * Ly / 8, V: upn * L * (cont ? 0.6 : 0.5), restrained: false, LLT: Ly * 1000 }
    ];
    var wserv = Math.max(ll * c, wu - gd * c);
    var r = DS.flexural(s, inp.grade, cases, L, { coef: (cont ? 2.65 : 5) / 384, w: wserv, L: L * 1000, limit: inp.cladding === 'brittle' ? 180 : 150, label: 'LL / WL' });
    r.loads = { gd: gd, ll: ll, wu: wu, sp: sp, Ly: Ly };
    return r;
  }

  function designGirt(inp, ld, g, lay, s) {
    var sp = lay.girtSp, L = g.bay, sw = s.w * 9.81e-3;
    var ww = ld.wind.wallPress * sp, gr = ld.dead.wall * sp + sw;
    var Ly = L / (inp.sagRods + 1);
    var cases = [
      { name: '1.5DL+1.5WL (pressure)', Mz: 1.5 * ww * L * L / 8, My: 1.5 * gr * Ly * Ly / 8, V: 1.5 * ww * L / 2, restrained: true },
      { name: '1.5DL+1.5WL (suction)', Mz: 1.5 * ww * L * L / 8, My: 1.5 * gr * Ly * Ly / 8, V: 1.5 * ww * L / 2, restrained: false, LLT: Ly * 1000 }
    ];
    var r = DS.flexural(s, inp.grade, cases, L, { coef: 5 / 384, w: ww, L: L * 1000, limit: inp.cladding === 'brittle' ? 180 : 150, label: 'WL' });
    r.loads = { ww: ww, gr: gr, sp: sp };
    return r;
  }

  function designGableCol(inp, ld, g, lay, s) {
    var h = g.hRidge, b = lay.gcs, ww = ld.wind.wallPress * b;
    var P = 1.5 * (ld.dead.wall * b * h + s.w * 9.81e-3 * h);
    var Mz = 1.5 * ww * h * h / 8, V = 1.5 * ww * h / 2;
    var Lr = 2 * lay.girtSp * 1000;
    var r = DS.beamColumn(s, inp.grade, { N: -P, Mz: Mz, My: 0, V: V }, { KLz: h * 1000, KLy: Lr, LLT: Lr, slLimit: 180 });
    var d = 5 * ww * Math.pow(h * 1000, 4) / (384 * DS.E * s.Iz), lim = h * 1000 / 150;
    r.checks.push({ name: 'Deflection (WL)', clause: 'cl 5.6.1 Table 6', demand: d, capacity: lim, unit: 'mm', ratio: d / lim, note: 'H/150' });
    r.util = Math.max(r.util, d / lim);
    r.governing = '1.5DL + 1.5WL'; r.loads = { P: P, Mz: Mz, V: V, h: h, b: b };
    return r;
  }

  function bracingForces(inp, ld, g, lay, totalSeismicW) {
    var Ag = g.W * g.H + g.W * g.rise / 2;
    var Fw = ld.wind.gableNet * Ag / 2;   // total longitudinal wind to roof level
    var Ftop = Fw / 2;                    // per braced end
    var Feq = ld.seismic.Ah * totalSeismicW / 2; // per braced end (two systems)
    var Fend = Math.max(1.5 * Ftop, 1.5 * Feq);
    var gov = 1.5 * Ftop >= 1.5 * Feq ? 'Wind (longitudinal)' : 'Seismic (longitudinal)';
    var V = Fend / 2; // each eave reaction of the horizontal roof truss
    var Trb = V * lay.rbDiag / g.bay;
    var Twb = V * lay.wbDiag / g.bay;
    var sumW = (ld.dead.sheet + ld.dead.collateral + ld.live.roof * Math.cos(g.theta)) + ld.dead.purlin;
    var Tsag = 1.5 * sumW * Math.sin(g.theta) * (g.bay / (inp.sagRods + 1)) * g.slopeLen;
    return { Ag: Ag, Fw: Fw, Ftop: Ftop, Feq: Feq, Fend: Fend, V: V, Trb: Trb, Twb: Twb, Tstrut: V, Tsag: Tsag, governs: gov };
  }

  function designSecondary(gid, inp, ld, g, lay, s, bf) {
    switch (gid) {
      case 'PUR': return designPurlin(inp, ld, g, lay, s);
      case 'GRT': return designGirt(inp, ld, g, lay, s);
      case 'GCL': return designGableCol(inp, ld, g, lay, s);
      case 'RBR': return withGov(DS.tensionMember(s, inp.grade, bf.Trb, lay.rbDiag * 1000), bf.governs);
      case 'WBR': return withGov(DS.tensionMember(s, inp.grade, bf.Twb, lay.wbDiag * 1000), bf.governs);
      case 'STR': return withGov(DS.strut(s, inp.grade, bf.Tstrut, g.bay * 1000, 250), bf.governs);
      case 'SAG': return withGov(DS.tensionMember(s, inp.grade, bf.Tsag, lay.purlinSp * 1000), '1.5(DL+LL) slope component');
    }
  }
  function withGov(r, gov) { r.governing = gov; return r; }

  function minSize(gid, s) {
    if (gid === 'SAG') return s.d >= 12;
    if (gid === 'RBR' || gid === 'WBR') return s.type !== 'ROD' || s.d >= 16;
    if (gid === 'STR') return s.type !== 'L' || s.b >= 50;
    return true;
  }

  /** Portal frame: search every column x rafter pair from stock */
  function designPortal(ctx) {
    var inp = ctx.inp, ld = ctx.ld, g = ctx.g, lay = ctx.lay, combos = ctx.combos, out = ctx.out, override = ctx.override;
    var defs = MAIN.PORTAL;
    var cc = candidates(defs[0], inp, ctx.stock, lay), rc = candidates(defs[1], inp, ctx.stock, lay);
    if (!cc.length || !rc.length) throw new Error('No column or rafter sections are available in stock. Enable some I-sections in the Steel Stock tab.');
    var pairs = [];
    cc.forEach(function (c) { rc.forEach(function (r) { pairs.push({ c: c, r: r, w: 2 * g.H * c.w + 2 * g.slopeLen * r.w }); }); });
    pairs.sort(function (a, b) { return a.w - b.w; });
    var alts = [], evaluated = 0;
    for (var i = 0; i < pairs.length && alts.length < 12; i++) {
      var ev = evalFrame(inp, ld, g, lay, combos, pairs[i].c, pairs[i].r, false); evaluated++;
      if (ev.pass) alts.push(ev);
    }
    out.frameSearch = { pairs: pairs.length, evaluated: evaluated };
    var colSec = override.COL ? S.get(override.COL) : null, rafSec = override.RAF ? S.get(override.RAF) : null;
    if (colSec && colSec.family === 'BU') colSec = null; if (rafSec && rafSec.family === 'BU') rafSec = null;
    if (!colSec || !rafSec) {
      if (alts.length) {
        var pick = alts.filter(function (a) { return (!colSec || a.col === colSec) && (!rafSec || a.raf === rafSec); })[0];
        if (!pick && (colSec || rafSec)) {
          pick = (colSec ? rc : cc).map(function (p) { return colSec ? evalFrame(inp, ld, g, lay, combos, colSec, p, false) : evalFrame(inp, ld, g, lay, combos, p, rafSec, false); })
            .filter(function (e) { return e.pass; })[0];
        }
        if (!pick) { pick = alts[0]; out.warnings.push('Overridden section has no passing partner – lightest passing frame used.'); }
        colSec = pick.col; rafSec = pick.raf;
      } else {
        colSec = colSec || cc[cc.length - 1]; rafSec = rafSec || rc[rc.length - 1];
        out.warnings.push('No column/rafter combination from the available stock passes all IS 800 checks. Heaviest available sections are shown – add heavier sections to stock, reduce bay spacing, or try the PEB / truss system.');
      }
    }
    out.frame = evalFrame(inp, ld, g, lay, combos, colSec, rafSec, true);
    out.frameAlts = alts.map(function (a) { return { label: a.col.name + ' / ' + a.raf.name, parts: [['Column', a.col.name], ['Rafter', a.raf.name]], weightPerFrame: a.weightPerFrame,
      utils: [a.colRes.util, a.rafRes.util], serv: a.serv, override: { COL: a.col.name, RAF: a.raf.name }, current: a.col === colSec && a.raf === rafSec }; });
    out.groups.COL = { sec: colSec, res: out.frame.colRes, pass: out.frame.colRes.util <= inp.targetUtil };
    out.groups.RAF = { sec: rafSec, res: out.frame.rafRes, pass: out.frame.rafRes.util <= inp.targetUtil };
    out.groups.COL.options = alts.map(function (a) { return a.col; }).filter(function (v, i, arr) { return arr.indexOf(v) === i; }).slice(0, 8).map(function (s) { return { sec: s }; });
    out.groups.RAF.options = alts.map(function (a) { return a.raf; }).filter(function (v, i, arr) { return arr.indexOf(v) === i; }).slice(0, 8).map(function (s) { return { sec: s }; });
  }

  /** Run full design. override = {GROUP: sectionName}; stock = {items:{name:{on,qty}}, families:{GROUP:[...]}, plates:{t:bool}} */
  function run(rawInp, stock, override) {
    var inp = merge(rawInp);
    override = override || {};
    if (inp.system === 'TRUSS' && inp.trussType !== 'PARALLEL' && !inp.kneeBrace && inp.baseType !== 'fixed') inp.baseType = 'fixed';
    var ld = LD.compute(inp), g = ld.geom, lay = layout(inp, g);
    var combos = LD.combinations(ld.windCases.map(function (w) { return w.id; }), (+inp.craneCap || 0) > 0);
    var defs = groupDefs(inp.system, inp);
    var out = { inp: inp, loads: ld, geom: g, lay: lay, combos: combos, groups: {}, warnings: [], system: inp.system, groupDefs: defs };
    var ctx = { inp: inp, ld: ld, g: g, lay: lay, combos: combos, out: out, override: override, stock: stock };
    if (inp.system === 'PEB') (node ? require('./peb.js') : root.PEB).design(ctx, api);
    else if (inp.system === 'TRUSS') (node ? require('./truss.js') : root.Truss).design(ctx, api);
    else designPortal(ctx);
    lay = out.lay;

    // ---- secondary members ----
    var totalSW = out.frame.seismicWeight * g.nFrames;
    var bf = bracingForces(inp, ld, g, lay, totalSW);
    out.bracing = bf;
    SECONDARY.forEach(function (grp) {
      var cand = candidates(grp, inp, stock, lay).filter(function (s) { return minSize(grp.id, s); });
      var list = cand.map(function (s) {
        var r = designSecondary(grp.id, inp, ld, g, lay, s, bf);
        return { sec: s, res: r, pass: r.util <= inp.targetUtil && !r.slenderWarn };
      });
      var chosen = null;
      if (override[grp.id]) {
        var os = S.get(override[grp.id]);
        if (os) { var rr = designSecondary(grp.id, inp, ld, g, lay, os, bf); chosen = { sec: os, res: rr, pass: rr.util <= inp.targetUtil, overridden: true }; }
      }
      if (!chosen) chosen = list.filter(function (x) { return x.pass; })[0];
      if (!chosen) {
        chosen = list[list.length - 1];
        if (chosen) out.warnings.push(grp.label + ': no available section passes – heaviest available shown.');
      }
      if (!chosen) { out.warnings.push(grp.label + ': no section family enabled in stock.'); return; }
      out.groups[grp.id] = { sec: chosen.sec, res: chosen.res, pass: chosen.pass, overridden: !!chosen.overridden,
        options: list.filter(function (x) { return x.pass; }).slice(0, 8),
        all: list.map(function (x) { return { name: x.sec.name, util: x.res.util, pass: x.pass, w: x.sec.w }; }) };
    });
    out.candidates = out.candidates || {};
    defs.forEach(function (grp) { if (!out.candidates[grp.id]) out.candidates[grp.id] = candidates(grp, inp, stock, lay).filter(function (s) { return minSize(grp.id, s); }).map(function (s) { return s.name; }); });
    out.allPass = Object.keys(out.groups).every(function (k) { return out.groups[k].pass; }) && out.frame.pass;
    return out;
  }

  var api = { run: run, DEFAULTS: DEFAULTS, GROUPS: GROUPS, MAIN: MAIN, SECONDARY: SECONDARY, groupDefs: groupDefs, merge: merge, layout: layout, NST: NST,
    candidates: candidates, frameCases: frameCases, stations: stations, analyseCases: analyseCases, comboStations: comboStations,
    reactionsOf: reactionsOf, craneLoads: craneLoads, addCrane: addCrane, serviceability: serviceability, connForces: connForces };
  if (node) module.exports = api; else root.Engine = api;
})(this);
