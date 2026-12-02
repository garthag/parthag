/* Connection design (IS 800:2007 Section 10 & cl 7.4), fabrication detailing,
 * assembly marks, cut lengths, BOM and stock cutting plan.
 * Units: N, mm unless noted.
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var S = node ? require('./sections.js') : root.Sections;
  var GM0 = 1.10, GM1 = 1.25, GMB = 1.25, GMW = 1.25;

  var BOLT_GR = { '4.6': { fub: 400, fyb: 240 }, '8.8': { fub: 800, fyb: 640 }, '10.9': { fub: 1000, fyb: 900 } };
  var ANB = { 12: 84.3, 16: 157, 20: 245, 24: 353, 27: 459, 30: 561, 36: 817 }; // IS 1367 tensile stress area
  var HOLE = { 12: 13, 16: 18, 20: 22, 24: 26, 27: 30, 30: 33, 36: 39 };          // IS 800 Table 19
  var TAU_BD = { 20: 1.2, 25: 1.4, 30: 1.5, 35: 1.7, 40: 1.9 };

  function up(x, step) { return Math.ceil(x / step - 1e-9) * step; }
  function plateT(t, min) { var need = Math.max(t, min || 6); for (var i = 0; i < S.PLATES.length; i++) if (S.PLATES[i] >= need - 1e-9) return S.PLATES[i]; return up(need, 5); }
  function edgeMin(d) { return up(1.7 * HOLE[d], 5); }
  function pitchMin(d) { return up(2.5 * d, 5); }
  function Asb(d) { return Math.PI * d * d / 4; }

  function boltCap(d, grade, tPly, fuPly, nShear) {
    var g = BOLT_GR[grade], An = ANB[d], d0 = HOLE[d];
    var Vdsb = g.fub / Math.sqrt(3) * (nShear || 1) * An / GMB;
    var e = edgeMin(d), p = pitchMin(d);
    var kb = Math.min(e / (3 * d0), p / (3 * d0) - 0.25, g.fub / fuPly, 1);
    var Vdpb = 2.5 * kb * d * tPly * fuPly / GMB;
    var Tnb = Math.min(0.9 * g.fub * An, g.fyb * Asb(d) * GMB / GM0);
    return { Vdsb: Vdsb, Vdpb: Vdpb, Vdb: Math.min(Vdsb, Vdpb), Tdb: Tnb / GMB, d0: d0, e: e, p: p };
  }
  function weldStrength(fu) { return fu / (Math.sqrt(3) * GMW); } // per unit throat, cl 10.5.7.1.1
  function minWeld(t) { return t <= 10 ? 3 : t <= 20 ? 5 : t <= 32 ? 6 : 8; }       // Table 21
  function boltLen(grip, d) { var L = grip + 0.8 * d + 2 * 3 + 2 * 1.5 * (d / 10) + 5; var std = [30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 90, 100, 110, 120, 130, 140, 150, 160, 180, 200]; for (var i = 0; i < std.length; i++) if (std[i] >= L) return std[i]; return up(L, 10); }

  /* ---------------- base plate & anchor bolts ---------------- */
  function basePlate(o, col, react, steelGrade) {
    var inp = o.inp, fy = S.fyOf(steelGrade, 20), fck = inp.fck, fixed = inp.baseType === 'fixed';
    var Pu = 0, Tu = 0, Hu = 0, Mu = 0, gov = {};
    react.forEach(function (r) {
      [r.left, r.right].forEach(function (s) {
        if (s.V > Pu) { Pu = s.V; gov.P = r.combo; }
        if (-s.V > Tu) { Tu = -s.V; gov.T = r.combo; }
        if (Math.abs(s.H) > Hu) { Hu = Math.abs(s.H); gov.H = r.combo; }
        if (Math.abs(s.M) > Mu) { Mu = Math.abs(s.M); gov.M = r.combo; }
      });
    });
    var P = Pu * 1e3, T = Tu * 1e3, H = Hu * 1e3, M = Mu * 1e6;
    var fb = 0.6 * fck; // cl 7.4.1
    var nb = 4, d, cap, Lp, Bp, tb, gx, gy, Tb, pr;
    var dList = [20, 24, 30, 36];
    for (var di = 0; di < dList.length; di++) {
      d = dList[di]; var e = edgeMin(d);
      if (fixed) {
        gx = col.h + 2 * (e + 10); Lp = gx + 2 * e; Bp = Math.max(col.b + 2 * 50, 2 * e + pitchMin(d) * 2);
        gy = Bp - 2 * e;
      } else {
        Lp = col.h + 2 * 50; Bp = col.b + 2 * 50;
        gx = Math.max(col.h - 2 * col.tf - 2 * (e + 10), pitchMin(d)); gy = Math.max(col.tw + 2 * (8 + 1.5 * HOLE[d]), pitchMin(d));
        gy = up(gy, 10); gx = up(gx, 10) > col.h - 2 * col.tf - 2 * e ? Math.max(pitchMin(d), col.h - 2 * col.tf - 2 * e) : up(gx, 10);
      }
      // enlarge for bearing
      for (var it = 0; it < 40; it++) {
        pr = P / (Lp * Bp) + 6 * M / (Bp * Lp * Lp);
        if (pr <= fb) break; Lp += 25; Bp += 25; if (fixed) { gx += 25; gy += 25; }
      }
      Tb = fixed ? Math.max(0, M / gx / (nb / 2) + T / nb) : T / nb;
      cap = boltCap(d, inp.anchorGrade, 20, 410, 1);
      var Vb = H / nb;
      var inter = Math.pow(Vb / cap.Vdsb, 2) + Math.pow(Tb / cap.Tdb, 2);
      if (inter <= 1) break;
      if (di === dList.length - 1 && nb < 8) { nb += 2; di = -1; }
    }
    var a = (Lp - col.h) / 2, b = (Bp - col.b) / 2, w = Math.max(pr, 0.0001);
    var ts1 = Math.sqrt(Math.max(2.5 * w * (a * a - 0.3 * b * b), 0) * GM0 / fy);
    var lever = fixed ? (gx - col.h) / 2 : Math.max(gy / 2 - col.tw / 2 - 8, 20);
    var ts2 = Tb > 0 ? Math.sqrt(4 * Tb * lever * GM0 / (Math.min(Bp / 2, 2 * lever + HOLE[d] * 2) * fy)) : 0;
    var tp = plateT(Math.max(ts1, ts2, col.tf), 16);
    var tau = TAU_BD[fck] || 1.4, fyb = BOLT_GR[inp.anchorGrade].fyb;
    var Ld = Math.max(300, up(d * 0.87 * fyb / (4 * tau * 1.0), 50));
    var fw = weldStrength(410), s = Math.max(6, minWeld(tp));
    var Lw = 2 * col.b + 2 * (col.h - 2 * col.tf) + 2 * (col.b - col.tw);
    var weldReq = Math.max(T, H) / (0.7 * s * fw);
    return {
      mark: 'BP1', Pu: Pu, Tu: Tu, Hu: Hu, Mu: Mu, gov: gov, fb: fb, pressure: pr, L: Lp, B: Bp, t: tp,
      a: a, b: b, ts1: ts1, ts2: ts2, nb: nb, d: d, grade: inp.anchorGrade, gx: gx, gy: gy, Tb: Tb / 1e3,
      Vb: H / nb / 1e3, Tdb: cap.Tdb / 1e3, Vdsb: cap.Vdsb / 1e3, inter: Math.pow(H / nb / cap.Vdsb, 2) + Math.pow(Tb / cap.Tdb, 2),
      Ld: Ld, hole: HOLE[d] + 6, weld: s, weldLen: Lw, weldReq: weldReq, grout: 40,
      fixed: fixed
    };
  }

  /* ---------------- end-plate moment connection ---------------- */
  function endPlate(name, M, V, N, raf, depth, colFlangeB, boltGrade, steelGrade, extBoth) {
    // M kNm, V kN, N kN (+tension). depth = total depth at the plate (haunch incl.)
    var fy = S.fyOf(steelGrade, 20), fu = S.fuOf(steelGrade);
    var z = depth - raf.tf;
    var Ft = Math.abs(M) * 1e6 / z + Math.max(N, 0) * 1e3 / 2;
    var bp = Math.min(Math.max(raf.b + 30, 150), Math.max(colFlangeB || 0, raf.b + 30));
    var best = null, dList = [16, 20, 24, 27, 30];
    for (var nt = 2; nt <= 4 && !best; nt++) {
      for (var i = 0; i < dList.length; i++) {
        var d = dList[i], cap = boltCap(d, boltGrade, 20, fu, 1);
        var eff = nt === 2 ? 1 : (nt === 3 ? 0.9 : 0.8);
        var Tb = 1.2 * Ft / (2 * nt * eff); // 20% prying allowance
        if (Tb <= cap.Tdb) { best = { d: d, nt: nt, Tb: Tb, cap: cap }; break; }
      }
    }
    if (!best) { var cc = boltCap(30, boltGrade, 20, fu, 1); best = { d: 30, nt: 4, Tb: 1.2 * Ft / 8 / 0.8, cap: cc, fail: true }; }
    var d = best.d, cap2 = best.cap, e = edgeMin(d), p = Math.max(pitchMin(d), 70);
    var g = up(Math.max(raf.tw + 2 * (8 + e), 90), 10);
    if (g > bp - 2 * e) bp = g + 2 * e;
    // shear bolts in compression zone
    var nsRows = Math.max(1, Math.ceil(V * 1e3 / (2 * cap2.Vdb)));
    var vPerBolt = V * 1e3 / (2 * (nsRows + best.nt));
    var interact = Math.pow(vPerBolt / cap2.Vdsb, 2) + Math.pow(best.Tb / cap2.Tdb, 2);
    var m = e; // bolt to flange/weld distance
    var Mpl = best.Tb * m / 2; // per bolt, T-stub in double curvature (prying incl. in Tb)
    var beff = Math.max(bp / 2, p);
    var tp = plateT(Math.max(Math.sqrt(4 * Mpl * GM0 / (beff * fy)), d, raf.tf), 16);
    var ext = extBoth ? 2 * e + raf.tf : 2 * e;
    // flange weld
    var fw = weldStrength(Math.min(fu, 410));
    var Fflange = Ft;
    var sF = Fflange / (2 * raf.b * 0.7 * fw);
    var flangeWeld = sF > raf.tf * 0.7 ? 'Full-penetration butt weld' : Math.max(minWeld(tp), Math.ceil(sF)) + ' mm fillet both sides';
    var sW = V * 1e3 / (2 * (depth - 2 * raf.tf) * 0.7 * fw);
    var webWeld = Math.max(minWeld(tp), Math.ceil(sW), 6) + ' mm fillet both sides';
    return {
      name: name, M: Math.abs(M), V: Math.abs(V), N: N, z: z, Ft: Ft / 1e3, d: d, grade: boltGrade, nTensionRows: best.nt,
      nShearRows: nsRows, nBolts: 2 * (best.nt + nsRows), Tb: best.Tb / 1e3, Tdb: cap2.Tdb / 1e3, Vb: vPerBolt / 1e3, Vdb: cap2.Vdb / 1e3,
      inter: interact, fail: !!best.fail || interact > 1, tp: tp, bp: up(bp, 10), gauge: g, pitch: p, edge: e, ext: ext,
      flangeWeld: flangeWeld, webWeld: webWeld, hole: HOLE[d], depth: depth
    };
  }

  /* ---------------- gusset for bracing ---------------- */
  function gusset(mark, T, sec, grade) {
    var fy = S.fyOf(grade, 12), fu = S.fuOf(grade);
    var Tn = T * 1e3;
    if (sec.type === 'ROD') {
      var d0 = sec.d + 2, tg = plateT(Math.max(8, Tn * GM1 / (0.9 * fu * (120 - d0))), 8);
      var Lg = 160, Bg = 160;
      var nut = 'Hillside washer + 2 nuts (IS 1363) each end';
      return { mark: mark, type: 'rod', T: T, t: tg, L: Lg, B: Bg, hole: d0, n: 1, d: sec.d, note: nut,
        weld: '6 mm fillet both sides, ' + (Math.ceil(Tn / (2 * 0.7 * 6 * weldStrength(410)) / 10) * 10 + 20) + ' mm long min' };
    }
    var d = T > 60 ? 20 : 16, cap = boltCap(d, '4.6', Math.min(sec.t, 8), fu, 1);
    var n = Math.max(2, Math.ceil(Tn / cap.Vdb));
    var e = cap.e, p = cap.p, Lc = (n - 1) * p;
    var Ww = Math.max(2 * Lc * Math.tan(Math.PI / 6), sec.b);
    var tg = plateT(Math.max(sec.t, Tn * GM0 / (Ww * fy), 8), 8);
    var Lg = up(e + Lc + e + 60, 10), Bg = up(Math.max(Ww + 2 * e, 160), 10);
    // block shear (cl 6.4) on gusset
    var g1 = sec.b * 0.55, Avg = (Lc + e) * tg, Avn = (Lc + e - (n - 0.5) * cap.d0) * tg;
    var Atg = (g1) * tg, Atn = (g1 - 0.5 * cap.d0) * tg;
    var Tdb1 = Avg * fy / (Math.sqrt(3) * GM0) + 0.9 * Atn * fu / GM1;
    var Tdb2 = 0.9 * Avn * fu / (Math.sqrt(3) * GM1) + Atg * fy / GM0;
    return { mark: mark, type: 'angle', T: T, t: tg, L: Lg, B: Bg, d: d, n: n, pitch: p, edge: e, hole: cap.d0,
      Vdb: cap.Vdb / 1e3, block: Math.min(Tdb1, Tdb2) / 1e3, gaugeLine: up(g1, 5), boltGrade: '4.6',
      weld: '6 mm fillet both sides, ' + up(Tn / (2 * 0.7 * 6 * weldStrength(410)) + 20, 10) + ' mm long min' };
  }

  /* ---------------- cutting optimisation (first-fit decreasing) ---------------- */
  function cuttingPlan(pieces, stockLen, kerf) {
    var bars = [];
    pieces.slice().sort(function (a, b) { return b - a; }).forEach(function (L) {
      if (L > stockLen) { bars.push({ cuts: [L], used: L, over: true }); return; }
      for (var i = 0; i < bars.length; i++) if (!bars[i].over && bars[i].used + L + kerf <= stockLen) { bars[i].cuts.push(L); bars[i].used += L + kerf; return; }
      bars.push({ cuts: [L], used: L + kerf });
    });
    return bars;
  }

  /* ================= main detailing ================= */
  function detail(o, stock) {
    var inp = o.inp, g = o.geom, lay = o.lay, G = o.groups, fr = o.frame;
    var col = G.COL.sec, raf = G.RAF.sec, th = g.theta, cos = Math.cos(th), tan = Math.tan(th);
    var steel = inp.grade, fu = S.fuOf(steel);
    var det = { marks: [], conns: {}, notes: [] };

    // --- connection forces from frame envelopes ---
    var Mk = 0, Vk = 0, Nk = 0, Ma = 0, Va = 0, Na = 0;
    fr.combForces.forEach(function (mem) {
      var m1 = mem[1], last = m1.M.length - 1;
      if (Math.abs(m1.M[0]) > Mk) { Mk = Math.abs(m1.M[0]); Vk = Math.abs(m1.V[0]); Nk = m1.N[0]; }
      if (Math.abs(m1.M[last]) > Ma) { Ma = Math.abs(m1.M[last]); Va = Math.abs(m1.V[last]); Na = m1.N[last]; }
      Vk = Math.max(Vk, Math.abs(m1.V[0]));
    });
    var dh = raf.h + (inp.haunch ? raf.h : 0);
    var knee = endPlate('EP1 – Knee (eave) end plate', Mk, Vk, Nk, raf, dh / cos, col.b, inp.boltGrade, steel, false);
    var apex = endPlate('EP2 – Apex (ridge) end plate', Ma, Va, Na, raf, raf.h / cos, 0, inp.boltGrade, steel, true);
    var bp = basePlate(o, col, fr.reactions, steel);
    det.conns = { knee: knee, apex: apex, base: bp };

    // column web stiffeners opposite rafter flanges (cl 8.7)
    var tst = plateT(Math.max(raf.tf, col.tw), 8);
    var stW = Math.floor((col.b - col.tw) / 2 - 5), stH = col.h - 2 * col.tf;
    det.conns.stiffener = { t: tst, w: stW, h: stH, n: inp.haunch ? 4 : 2 };

    // --- knee geometry (mm). Column top at H; end-plate top flush with column top ---
    var Hmm = g.H * 1000, tcap = 10;
    var colLen = Hmm - bp.t - tcap;
    var dv = raf.h / cos, dhv = inp.haunch ? raf.h : 0; // haunch depth (vertical at knee)
    var kneeH = knee.ext + dv + dhv + 25;
    // bolt rows from top of plate (mm)
    var kr = [knee.edge]; var y0 = knee.ext + raf.tf / cos + knee.edge;
    for (var r = 0; r < knee.nTensionRows - 1; r++) kr.push(y0 + r * knee.pitch);
    var bottomRow = kneeH - 25 - raf.tf - knee.edge;
    var sh = []; for (r = 0; r < knee.nShearRows; r++) sh.push(bottomRow - r * knee.pitch);
    var lastT = kr[kr.length - 1], firstS = sh[sh.length - 1];
    var mids = []; var gap = firstS - lastT, nMid = Math.max(0, Math.ceil(gap / 300) - 1);
    for (r = 1; r <= nMid; r++) mids.push(lastT + gap * r / (nMid + 1));
    knee.rows = kr.concat(mids, sh.reverse()).map(function (v) { return Math.round(v); });
    knee.nBolts = knee.rows.length * 2; knee.H = Math.round(kneeH); knee.Bw = knee.bp;
    var apexH = Math.round(apex.ext * 2 + dv);
    apex.rows = [apex.edge, apex.ext + raf.tf / cos + apex.edge, apexH - apex.ext - raf.tf / cos - apex.edge, apexH - apex.edge].map(Math.round);
    var aGap = apex.rows[2] - apex.rows[1]; if (aGap > 300) { var nm = Math.ceil(aGap / 300) - 1; for (r = 1; r <= nm; r++) apex.rows.splice(1 + r, 0, Math.round(apex.rows[1] + aGap * r / (nm + 1))); }
    apex.rows.sort(function (a, b) { return a - b; });
    apex.nBolts = apex.rows.length * 2; apex.H = apexH; apex.Bw = apex.bp;

    // --- rafter cut length ---
    var run = g.W * 1000 / 2 - col.h / 2 - knee.tp - apex.tp;
    var rafLen = run / cos;
    var haunchLen = inp.haunch ? lay.haunchLen * 1000 / cos : 0;

    // --- purlin / girt cleats ---
    var pur = G.PUR.sec, grt = G.GRT.sec;
    function cleat(sec, R) {
      var d = sec.coldFormed ? 12 : 16, cap = boltCap(d, '4.6', sec.t || sec.tw, fu, 1);
      var n = Math.max(2, Math.ceil(R * 1e3 / cap.Vdb));
      var h = up(Math.max(sec.h - 20, 2 * cap.e + (n - 1) * Math.max(cap.p, 50)), 5);
      return { d: d, n: n, h: h, w: 100, t: sec.coldFormed ? 6 : 8, hole: HOLE[d], pitch: Math.max(cap.p, up(h - 2 * cap.e, 5) / Math.max(n - 1, 1)), edge: cap.e, R: R };
    }
    var pr = G.PUR.res.loads, gr = G.GRT.res.loads;
    var Rpur = 1.5 * Math.max(pr.gd + pr.ll, pr.wu) * g.bay * (inp.purlinContinuity === 'continuous' ? 0.6 : 0.5);
    var Rgrt = 1.5 * gr.ww * g.bay * 0.5;
    det.conns.purlinCleat = cleat(pur, Rpur); det.conns.purlinCleat.mark = 'CL1';
    det.conns.girtCleat = cleat(grt, Rgrt); det.conns.girtCleat.mark = 'CL2';

    // --- bracing gussets ---
    det.conns.rbGusset = gusset('GP1', o.bracing.Trb, G.RBR.sec, steel);
    det.conns.wbGusset = gusset('GP2', o.bracing.Twb, G.WBR.sec, steel);

    // ================= assembly marks =================
    var nF = g.nFrames, braced = {}; lay.bracedBays.forEach(function (b) { braced[b] = 1; braced[b + 1] = 1; });
    var nBracedFrames = Object.keys(braced).length;
    function part(p, desc, profile, qty, L, B, t, wkgm) {
      var wt = wkgm ? wkgm * L / 1000 : L * B * t * S.STEEL_DENSITY * 1e-9;
      return { part: p, desc: desc, profile: profile, qty: qty, L: Math.round(L), B: B ? Math.round(B) : '', t: t || '', unitWt: wt, wt: wt * qty, isPlate: !wkgm };
    }
    function mk(mark, group, desc, sec, qty, L, parts, extra) {
      var main = part(mark.toLowerCase() + '-1', desc, sec.name, 1, L, 0, 0, sec.w);
      main.isMain = true;
      var all = [main].concat(parts || []);
      var wEach = all.reduce(function (a, p) { return a + p.wt; }, 0);
      var m = { mark: mark, group: group, desc: desc, sec: sec, qty: qty, L: Math.round(L), parts: all, wEach: wEach, wTotal: wEach * qty };
      if (extra) Object.keys(extra).forEach(function (k) { m[k] = extra[k]; });
      det.marks.push(m); return m;
    }
    var nPL = lay.nPurlinLines, nGR = lay.nGirtRows;
    var girtLv = lay.girtPos.map(function (y) { return Math.round(y * 1000 - bp.t); });
    var colParts = [
      part('bp1', 'Base plate', 'PL' + bp.t, 1, bp.L, bp.B, bp.t),
      part('cp1', 'Cap plate', 'PL' + tcap, 1, col.h, col.b, tcap),
      part('st1', 'Web stiffener', 'PL' + tst, det.conns.stiffener.n, stH, stW, tst),
      part('cl2', 'Girt cleat', 'PL' + det.conns.girtCleat.t, nGR, det.conns.girtCleat.h, det.conns.girtCleat.w, det.conns.girtCleat.t)
    ];
    var c2Parts = colParts.concat([part('gp2', 'Wall-bracing gusset', 'PL' + det.conns.wbGusset.t, lay.wbTiers + 1, det.conns.wbGusset.L, det.conns.wbGusset.B, det.conns.wbGusset.t)]);
    var cGeo = { girtLevels: girtLv, knee: knee, colLen: colLen, tcap: tcap, bpT: bp.t };
    mk('C1', 'COL', 'Main frame column', col, 2 * (nF - nBracedFrames), colLen, colParts, cGeo);
    mk('C2', 'COL', 'Main frame column (braced bay)', col, 2 * nBracedFrames, colLen, c2Parts, cGeo);
    if (2 * (nF - nBracedFrames) === 0) det.marks.splice(det.marks.findIndex(function (m) { return m.mark === 'C1'; }), 1);

    var purPos = lay.purlinPos.map(function (s) { return Math.round(s * 1000 - (col.h / 2 + knee.tp) / cos); });
    var hw = inp.haunch ? part('hw1', 'Haunch web (triangular)', 'PL' + plateT(raf.tw, 6), 1, haunchLen, raf.h, plateT(raf.tw, 6)) : null;
    if (hw) { hw.unitWt /= 2; hw.wt /= 2; hw.desc += ' – ½ area'; }
    var hf = inp.haunch ? part('hf1', 'Haunch flange', 'PL' + plateT(raf.tf, 8), 1, Math.sqrt(haunchLen * haunchLen + raf.h * raf.h), raf.b, plateT(raf.tf, 8)) : null;
    var rafParts = [
      part('ep1', 'Knee end plate', 'PL' + knee.tp, 1, knee.H, knee.Bw, knee.tp),
      part('ep2', 'Apex end plate', 'PL' + apex.tp, 1, apex.H, apex.Bw, apex.tp),
      part('cl1', 'Purlin cleat', 'PL' + det.conns.purlinCleat.t, nPL, det.conns.purlinCleat.h, det.conns.purlinCleat.w, det.conns.purlinCleat.t),
      part('fb1', 'Fly-brace cleat', 'PL8', Math.ceil(nPL / inp.flyBraceEvery), 100, 75, 8)
    ];
    if (hw) { rafParts.push(hw); rafParts.push(hf); rafParts.push(part('hs1', 'Haunch end stiffener', 'PL' + tst, 2, raf.h, (raf.b - raf.tw) / 2 - 5, tst)); }
    var rGeo = { purlinPos: purPos, run: run, cutAngle: 90 - g.thetaDeg, haunchLen: haunchLen, knee: knee, apex: apex };
    var nRB = lay.npSlope + 1;
    var r2Parts = rafParts.concat([part('gp1', 'Roof-bracing gusset', 'PL' + det.conns.rbGusset.t, nRB, det.conns.rbGusset.L, det.conns.rbGusset.B, det.conns.rbGusset.t)]);
    mk('R1', 'RAF', 'Main frame rafter (L & R hand)', raf, 2 * (nF - nBracedFrames), rafLen, rafParts, rGeo);
    mk('R2', 'RAF', 'Rafter, braced bay (L & R hand)', raf, 2 * nBracedFrames, rafLen, r2Parts, rGeo);
    if (2 * (nF - nBracedFrames) === 0) det.marks.splice(det.marks.findIndex(function (m) { return m.mark === 'R1'; }), 1);

    var cont = inp.purlinContinuity === 'continuous';
    var pL = cont ? g.bay * 1000 * 1.2 : g.bay * 1000 - 10;
    mk('P1', 'PUR', cont ? 'Roof purlin (lapped 10% each side)' : 'Roof purlin (simple span)', pur, G.PUR ? lay.qty.PUR.n : 0, pL, [], { sag: inp.sagRods, cleat: det.conns.purlinCleat });
    mk('G1', 'GRT', 'Side-wall girt', grt, nGR * 2 * g.nBays, g.bay * 1000 - 10, [], { sag: inp.sagRods, cleat: det.conns.girtCleat });
    var gcs = lay.gcs * 1000, gcol = G.GCL.sec;
    mk('G2', 'GRT', 'Gable-end girt', grt, nGR * 2 * lay.nGableSpans, gcs - gcol.h - 10, [], { sag: 0, cleat: det.conns.girtCleat });

    // gable columns: distinct heights by position
    for (var k = 1; k <= Math.ceil(lay.nGableColsPerEnd / 2); k++) {
      var x = k * lay.gcs, xm = Math.min(x, g.W - x);
      var hgt = Hmm + xm * 1000 * tan - raf.h / cos - 20 - 12;
      var cnt = (x === g.W / 2) ? 2 : 4;
      var bpG = { L: gcol.h + 100, B: gcol.b + 100, t: 12 };
      mk('GC' + k, 'GCL', 'Gable wind column @ ' + x.toFixed(2) + ' m', gcol, cnt, hgt - bpG.t, [
        part('bp' + (k + 1), 'Base plate', 'PL12', 1, bpG.L, bpG.B, 12),
        part('tp' + k, 'Top slotted cleat (vertical slot)', 'PL10', 1, 200, gcol.b, 10),
        part('cl2', 'Girt cleat', 'PL' + det.conns.girtCleat.t, nGR, det.conns.girtCleat.h, det.conns.girtCleat.w, det.conns.girtCleat.t)
      ], { girtLevels: girtLv, gable: true });
    }

    var rb = G.RBR.sec, wb = G.WBR.sec;
    var rbL = rb.type === 'ROD' ? lay.rbDiag * 1000 + 2 * 75 : lay.rbDiag * 1000 - 2 * 150;
    var wbL = wb.type === 'ROD' ? lay.wbDiag * 1000 + 2 * 75 : lay.wbDiag * 1000 - 2 * 150;
    mk('RB1', 'RBR', 'Roof X-bracing', rb, lay.qty.RBR.n, rbL, [], { rod: rb.type === 'ROD', gus: det.conns.rbGusset });
    mk('WB1', 'WBR', 'Wall X-bracing', wb, lay.qty.WBR.n, wbL, [], { rod: wb.type === 'ROD', gus: det.conns.wbGusset });
    var es = G.STR.sec;
    mk('ES1', 'STR', 'Eave strut', es, lay.qty.STR.n, g.bay * 1000 - col.b - 20, [
      part('pl1', 'Strut end plate', 'PL10', 2, Math.max(es.h + 60, 150), Math.max(es.b + 60, 120), 10)
    ]);
    var sr = G.SAG.sec;
    mk('SR1', 'SAG', 'Sag rod (threaded 50 mm both ends)', sr, lay.qty.SAG.n, lay.purlinSp * 1000 + 2 * 50, []);
    var fb = S.get('ISA 50x50x5');
    var fbL = Math.round(Math.SQRT2 * (raf.h + pur.h / 2) + 80);
    mk('FB1', 'RAF', 'Fly brace (purlin to rafter/column inner flange)', fb, 2 * Math.ceil(nPL / inp.flyBraceEvery) * nF + 2 * Math.ceil(nGR / 2) * nF, fbL, []);

    // ================= bolts =================
    var bolts = {};
    function addBolt(grade, d, grip, n, use) {
      var L = boltLen(grip, d), key = 'M' + d + ' × ' + L + ' – Gr ' + grade;
      if (!bolts[key]) bolts[key] = { key: key, d: d, L: L, grade: grade, qty: 0, use: [] };
      bolts[key].qty += n; if (bolts[key].use.indexOf(use) < 0) bolts[key].use.push(use);
    }
    addBolt(inp.boltGrade, knee.d, knee.tp + col.tf, knee.nBolts * 2 * nF, 'Knee EP1');
    addBolt(inp.boltGrade, apex.d, 2 * apex.tp, apex.nBolts * nF, 'Apex EP2');
    var pc = det.conns.purlinCleat, gc = det.conns.girtCleat;
    addBolt('4.6', pc.d, pc.t + (pur.t || pur.tw) * (cont ? 2 : 1), pc.n * 2 * lay.qty.PUR.n, 'Purlin cleat');
    var nGirtsAll = nGR * 2 * g.nBays + nGR * 2 * lay.nGableSpans;
    addBolt('4.6', gc.d, gc.t + (grt.t || grt.tw), gc.n * 2 * nGirtsAll, 'Girt cleat');
    if (rb.type !== 'ROD') addBolt('4.6', det.conns.rbGusset.d, det.conns.rbGusset.t + rb.t, det.conns.rbGusset.n * 2 * lay.qty.RBR.n, 'Roof bracing');
    if (wb.type !== 'ROD') addBolt('4.6', det.conns.wbGusset.d, det.conns.wbGusset.t + wb.t, det.conns.wbGusset.n * 2 * lay.qty.WBR.n, 'Wall bracing');
    addBolt('4.6', 16, 20, 4 * 2 * lay.qty.STR.n, 'Eave strut');
    addBolt('4.6', 12, 8 + 5, 2 * 2 * (det.marks.filter(function (m) { return m.mark === 'FB1'; })[0].qty), 'Fly brace');
    var nGC = 2 * lay.nGableColsPerEnd;
    addBolt('4.6', 16, 10 + raf.tf, 2 * nGC, 'Gable col top (slotted)');
    det.bolts = Object.keys(bolts).map(function (k) { var b = bolts[k]; b.qtySpare = Math.ceil(b.qty * 1.05); b.wtEach = Math.PI * b.d * b.d / 4 * (b.L + 0.8 * b.d * 1.5) * 7.85e-6; return b; });
    det.anchors = { d: bp.d, grade: bp.grade, L: bp.Ld + bp.t + bp.grout + 2 * bp.d + 50, qty: bp.nb * 2 * nF + 4 * nGC, Ld: bp.Ld,
      note: 'J-type / plate-anchored, with 2 hex nuts + plate washer (IS 1363 / IS 5624). Gable columns: 4 × M20.' };

    // ================= BOM =================
    var bomM = [], bomP = {}, secTot = {};
    det.marks.forEach(function (m) {
      m.parts.forEach(function (p) {
        if (p.isPlate) {
          var key = p.profile;
          if (!bomP[key]) bomP[key] = { t: p.t, area: 0, wt: 0, pieces: 0 };
          bomP[key].area += p.L * p.B * p.qty * m.qty / 1e6; bomP[key].wt += p.wt * m.qty; bomP[key].pieces += p.qty * m.qty;
        } else {
          if (!secTot[p.profile]) secTot[p.profile] = { name: p.profile, len: 0, wt: 0, pieces: [], kgm: 0, perim: 0 };
          var sec = S.get(p.profile);
          secTot[p.profile].kgm = sec.w; secTot[p.profile].perim = sec.perim || 0;
          secTot[p.profile].len += p.L * m.qty / 1000; secTot[p.profile].wt += p.wt * m.qty;
          for (var q = 0; q < m.qty; q++) secTot[p.profile].pieces.push(p.L);
        }
      });
      bomM.push({ mark: m.mark, desc: m.desc, sec: m.sec.name, qty: m.qty, L: m.L, wEach: m.wEach, wTotal: m.wTotal, kgm: m.sec.w });
    });
    var stockLen = inp.stockLength * 1000;
    var sections = Object.keys(secTot).map(function (k) {
      var st = secTot[k], sec = S.get(k);
      var rolled = sec.coldFormed ? null : cuttingPlan(st.pieces, stockLen, 3);
      var bars = rolled ? rolled.length : 0;
      var buyLen = rolled ? bars * stockLen / 1000 : st.len;
      var avail = stock && stock.items && stock.items[k] && stock.items[k].qty > 0 ? stock.items[k].qty : null;
      return { name: k, kgm: st.kgm, len: st.len, wt: st.wt, nPieces: st.pieces.length, bars: bars, buyLen: buyLen,
        buyWt: buyLen * st.kgm, wastePct: rolled ? (1 - st.len / buyLen) * 100 : 0, plan: rolled, coldFormed: !!sec.coldFormed,
        paint: st.perim * st.len / 1000, avail: avail, short: avail !== null ? Math.max(0, buyLen - avail) : null };
    }).sort(function (a, b) { return b.wt - a.wt; });
    var plates = Object.keys(bomP).map(function (k) { var p = bomP[k]; return { name: k, t: p.t, area: p.area, wt: p.wt, pieces: p.pieces }; })
      .sort(function (a, b) { return a.t - b.t; });
    var secWt = sections.reduce(function (a, s) { return a + s.wt; }, 0);
    var plWt = plates.reduce(function (a, s) { return a + s.wt; }, 0);
    var boltWt = det.bolts.reduce(function (a, b) { return a + b.wtEach * b.qtySpare; }, 0);
    var buyWt = sections.reduce(function (a, s) { return a + s.buyWt; }, 0);
    var paint = sections.reduce(function (a, s) { return a + s.paint; }, 0) + plates.reduce(function (a, p) { return a + 2 * p.area; }, 0);
    var floor = g.W * g.L;
    det.bom = { members: bomM, sections: sections, plates: plates, summary: {
      secWt: secWt, plWt: plWt, boltWt: boltWt, netWt: secWt + plWt + boltWt,
      grossWt: (secWt + plWt) * (1 + inp.wastagePct / 100) + boltWt, buyWt: buyWt, paint: paint,
      perM2: (secWt + plWt + boltWt) / floor, floor: floor } };
    if (rafLen > stockLen) det.notes.push('Rafter cut length ' + Math.round(rafLen) + ' mm exceeds stock length – provide a full-strength bolted splice (end plates) or a CJP butt-welded splice at the 1/3 point.');
    if (colLen > stockLen) det.notes.push('Column cut length exceeds stock length – provide a CJP butt-welded splice.');
    if (knee.fail) det.notes.push('Knee connection bolts are over-stressed – increase haunch depth or bolt grade.');
    if (apex.fail) det.notes.push('Apex connection bolts are over-stressed – add an apex haunch or raise bolt grade.');
    return det;
  }

  var api = { detail: detail, boltCap: boltCap, endPlate: endPlate, basePlate: basePlate, gusset: gusset, cuttingPlan: cuttingPlan, HOLE: HOLE, BOLT_GR: BOLT_GR };
  if (node) module.exports = api; else root.Detailing = api;
})(this);
