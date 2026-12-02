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
    grade: 'E250', boltGrade: '8.8', anchorGrade: '4.6', fck: 25,
    roofSheetDL: 0.08, purlinDL: 0.08, collateralDL: 0.15, wallCladDL: 0.10, roofLL: 0, snowS0: 0,
    Vb: 44, terrain: 2, k1: 1.0, k3: 1.0, k4: 1.0, permeability: 'medium',
    seismicZone: 'III', soilType: 'II', importance: 1.0, R: 3,
    purlinContinuity: 'simple', sagRods: 1, cladding: 'elastic', targetUtil: 1.0,
    respectStock: false, stockLength: 12, wastagePct: 3
  };

  var GROUPS = [
    { id: 'COL', label: 'Main frame column', mark: 'C', fam: ['ISMB', 'ISWB', 'ISHB'] },
    { id: 'RAF', label: 'Main frame rafter', mark: 'R', fam: ['ISMB', 'ISWB'] },
    { id: 'PUR', label: 'Roof purlin', mark: 'P', fam: ['CF-Z', 'CF-C', 'ISMC'] },
    { id: 'GRT', label: 'Side / gable girt', mark: 'G', fam: ['CF-Z', 'CF-C', 'ISMC'] },
    { id: 'GCL', label: 'Gable wind column', mark: 'GC', fam: ['ISMB', 'ISMC', 'ISWB'] },
    { id: 'RBR', label: 'Roof bracing (X)', mark: 'RB', fam: ['ROD', 'ISA'] },
    { id: 'WBR', label: 'Wall bracing (X)', mark: 'WB', fam: ['ROD', 'ISA'] },
    { id: 'STR', label: 'Eave strut / tie', mark: 'ES', fam: ['SHS', 'CHS', 'RHS', 'ISA'] },
    { id: 'SAG', label: 'Sag rod', mark: 'SR', fam: ['ROD'] }
  ];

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

  // ---------------- main frame -----------------
  function frameModel(inp, g, col, raf) {
    var E = 2e8, fix = inp.baseType === 'fixed' ? [1, 1, 1] : [1, 1, 0];
    return {
      nodes: [{ x: 0, y: 0, fix: fix }, { x: 0, y: g.H }, { x: g.W / 2, y: g.hRidge }, { x: g.W, y: g.H }, { x: g.W, y: 0, fix: fix }],
      members: [
        { i: 0, j: 1, E: E, A: col.A * 1e-6, I: col.Iz * 1e-12 },
        { i: 1, j: 2, E: E, A: raf.A * 1e-6, I: raf.Iz * 1e-12 },
        { i: 2, j: 3, E: E, A: raf.A * 1e-6, I: raf.Iz * 1e-12 },
        { i: 4, j: 3, E: E, A: col.A * 1e-6, I: col.Iz * 1e-12 }
      ]
    };
  }

  function frameCases(inp, ld, g, lay, col, raf) {
    var s = g.bay, c = Math.cos(g.theta), sn = Math.sin(g.theta), pd = ld.wind.pd;
    var swc = col.w * 9.81e-3, swr = raf.w * 9.81e-3;
    var cases = {};
    var qd = ld.dead.roof * s * c + swr;
    var wallP = ld.dead.wall * s * g.H;
    cases.DL = { udl: [{ m: 0, qx: 0, qy: -swc }, { m: 1, qx: 0, qy: -qd }, { m: 2, qx: 0, qy: -qd }, { m: 3, qx: 0, qy: -swc }],
      nodal: [{ n: 1, fy: -wallP }, { n: 3, fy: -wallP }] };
    var ql = ld.live.roof * s * c;
    cases.LL = { udl: [{ m: 1, qx: 0, qy: -ql }, { m: 2, qx: 0, qy: -ql }] };
    ld.windCases.forEach(function (w) {
      var pl = (w.lw - w.cpi) * pd * s, pr = (w.rw - w.cpi) * pd * s;
      var plr = (w.lr - w.cpi) * pd * s, prr = (w.rr - w.cpi) * pd * s;
      cases[w.id] = { udl: [
        { m: 0, qx: pl, qy: 0 }, { m: 3, qx: -pr, qy: 0 },
        { m: 1, qx: plr * sn, qy: -plr * c }, { m: 2, qx: -prr * sn, qy: -prr * c }] };
    });
    var Ws = ld.dead.roof * g.W * s + 2 * swr * g.slopeLen + swc * g.H + ld.dead.wall * s * g.H;
    var Vb = ld.seismic.Ah * Ws;
    cases.EL = { nodal: [{ n: 1, fx: Vb / 2 }, { n: 3, fx: Vb / 2 }] };
    cases.ELn = { nodal: [{ n: 1, fx: -Vb / 2 }, { n: 3, fx: -Vb / 2 }] };
    return { cases: cases, seismicWeight: Ws, Vb: Vb };
  }

  function stations(mr) {
    var out = { N: [], V: [], M: [], x: [] };
    for (var k = 0; k < NST; k++) {
      var x = mr.L * k / (NST - 1), f = AN.forcesAt(mr, x);
      out.x.push(x); out.N.push(f.N); out.V.push(f.V); out.M.push(f.M);
    }
    return out;
  }

  function evalFrame(inp, ld, g, lay, combos, col, raf, keepDetail) {
    var model = frameModel(inp, g, col, raf);
    var fc = frameCases(inp, ld, g, lay, col, raf);
    var res = {}, st = {};
    Object.keys(fc.cases).forEach(function (k) {
      res[k] = AN.analyse(model, fc.cases[k]);
      st[k] = res[k].members.map(stations);
    });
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
      var mem = [0, 1, 2, 3].map(function (mi) {
        var N = [], V = [], M = [];
        for (var k = 0; k < NST; k++) { N.push(0); V.push(0); M.push(0); }
        Object.keys(cb.f).forEach(function (lc) {
          var f = cb.f[lc], a = st[lc][mi];
          for (var k = 0; k < NST; k++) { N[k] += f * a.N[k]; V[k] += f * a.V[k]; M[k] += f * a.M[k]; }
        });
        return { N: N, V: V, M: M, x: st.DL[mi].x };
      });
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
    // serviceability (unfactored)
    var apex = Math.abs(res.LL.D[2 * 3 + 1]) * 1000;
    var sway = 0, swayCase = '';
    ld.windCases.forEach(function (w) {
      var d = Math.max(Math.abs(res[w.id].D[3]), Math.abs(res[w.id].D[9])) * 1000;
      if (d > sway) { sway = d; swayCase = w.id; }
    });
    var deflLim = g.W * 1000 / (inp.cladding === 'brittle' ? 240 : 180);
    var swayLim = g.H * 1000 / (inp.cladding === 'brittle' ? 240 : 150);
    var serv = {
      apex: apex, apexLim: deflLim, apexRatio: apex / deflLim,
      sway: sway, swayLim: swayLim, swayRatio: sway / swayLim, swayCase: swayCase
    };
    var util = Math.max(worstC.util, worstR.util, serv.apexRatio, serv.swayRatio);
    var wt = 2 * g.H * col.w + 2 * g.slopeLen * raf.w;
    var out = { col: col, raf: raf, colRes: worstC, rafRes: worstR, serv: serv, util: util,
      pass: util <= inp.targetUtil + 1e-9 && !worstC.slenderWarn && !worstR.slenderWarn, weightPerFrame: wt,
      seismicWeight: fc.seismicWeight, Vb: fc.Vb, colL: colL, rafL: rafL };
    if (keepDetail) {
      out.combForces = envelope; out.caseResults = res; out.model = model; out.caseStations = st;
      // support reactions (max/min per combo) for base plate design
      out.reactions = combos.map(function (cb) {
        var R = new Array(15).fill(0);
        Object.keys(cb.f).forEach(function (lc) { res[lc].R.forEach(function (v, i) { R[i] += cb.f[lc] * v; }); });
        return { combo: cb.id, left: { H: R[0], V: R[1], M: R[2] }, right: { H: R[12], V: R[13], M: R[14] } };
      });
    }
    return out;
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

  /** Run full design. opts.override = {GROUP: sectionName}; stock = {items:{name:{on,qty}}, families:{GROUP:[...]}} */
  function run(rawInp, stock, override) {
    var inp = merge(rawInp);
    override = override || {};
    var ld = LD.compute(inp), g = ld.geom, lay = layout(inp, g);
    var combos = LD.combinations(ld.windCases.map(function (w) { return w.id; }));
    var out = { inp: inp, loads: ld, geom: g, lay: lay, combos: combos, groups: {}, warnings: [] };

    // ---- main frame: search column/rafter pairs ----
    var cc = candidates(GROUPS[0], inp, stock, lay), rc = candidates(GROUPS[1], inp, stock, lay);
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
    if (!colSec || !rafSec) {
      if (alts.length) {
        // honour a single override by picking the lightest passing partner
        var pick = alts.filter(function (a) { return (!colSec || a.col === colSec) && (!rafSec || a.raf === rafSec); })[0];
        if (!pick && (colSec || rafSec)) {
          var partner = (colSec ? rc : cc).map(function (p) { return colSec ? evalFrame(inp, ld, g, lay, combos, colSec, p, false) : evalFrame(inp, ld, g, lay, combos, p, rafSec, false); })
            .filter(function (e) { return e.pass; })[0];
          pick = partner;
        }
        if (!pick) { pick = alts[0]; out.warnings.push('Overridden section has no passing partner – lightest passing frame used.'); }
        colSec = pick.col; rafSec = pick.raf;
      } else {
        colSec = colSec || cc[cc.length - 1]; rafSec = rafSec || rc[rc.length - 1];
        out.warnings.push('No column/rafter combination from the available stock passes all IS 800 checks. Heaviest available sections are shown – add heavier sections to stock or reduce bay spacing.');
      }
    }
    out.frame = evalFrame(inp, ld, g, lay, combos, colSec, rafSec, true);
    out.frameAlts = alts;
    out.groups.COL = { sec: colSec, res: out.frame.colRes, pass: out.frame.colRes.util <= inp.targetUtil };
    out.groups.RAF = { sec: rafSec, res: out.frame.rafRes, pass: out.frame.rafRes.util <= inp.targetUtil };

    // ---- secondary members ----
    var totalSW = out.frame.seismicWeight * g.nFrames;
    var bf = bracingForces(inp, ld, g, lay, totalSW);
    out.bracing = bf;
    GROUPS.slice(2).forEach(function (grp) {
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
    out.groups.COL.options = alts.map(function (a) { return a.col; }).filter(function (v, i, arr) { return arr.indexOf(v) === i; }).slice(0, 8).map(function (s) { return { sec: s }; });
    out.groups.RAF.options = alts.map(function (a) { return a.raf; }).filter(function (v, i, arr) { return arr.indexOf(v) === i; }).slice(0, 8).map(function (s) { return { sec: s }; });
    out.candidates = {};
    GROUPS.forEach(function (grp) { out.candidates[grp.id] = candidates(grp, inp, stock, lay).filter(function (s) { return minSize(grp.id, s); }).map(function (s) { return s.name; }); });
    out.allPass = Object.keys(out.groups).every(function (k) { return out.groups[k].pass; }) && out.frame.pass;
    return out;
  }

  var api = { run: run, DEFAULTS: DEFAULTS, GROUPS: GROUPS, merge: merge, layout: layout, NST: NST };
  if (node) module.exports = api; else root.Engine = api;
})(this);
