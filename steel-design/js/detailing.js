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
      fixed: fixed, col: col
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


  /* convex hull (monotone chain) of [x,y] points */
  function hull(pts) {
    pts = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function cr(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    var lo = [], hi = [], i;
    for (i = 0; i < pts.length; i++) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], pts[i]) <= 0) lo.pop(); lo.push(pts[i]); }
    for (i = pts.length - 1; i >= 0; i--) { while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], pts[i]) <= 0) hi.pop(); hi.push(pts[i]); }
    hi.pop(); lo.pop(); return lo.concat(hi);
  }
  function polyArea(p) { var a = 0; for (var i = 0; i < p.length; i++) { var q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return Math.abs(a) / 2; }

  /** end-plate bolt-row layout (mm from top of plate) */
  function kneeLayout(knee, tfv, dv, dhv) {
    var kneeH = knee.ext + dv + dhv + 25, kr = [knee.edge], y0 = knee.ext + tfv + knee.edge, r;
    for (r = 0; r < knee.nTensionRows - 1; r++) kr.push(y0 + r * knee.pitch);
    var bottomRow = kneeH - 25 - tfv - knee.edge, sh = [];
    for (r = 0; r < knee.nShearRows; r++) sh.push(bottomRow - r * knee.pitch);
    var lastT = kr[kr.length - 1], firstS = sh[sh.length - 1], mids = [], gap = firstS - lastT, nMid = Math.max(0, Math.ceil(gap / 300) - 1);
    for (r = 1; r <= nMid; r++) mids.push(lastT + gap * r / (nMid + 1));
    knee.rows = kr.concat(mids, sh.reverse()).map(Math.round);
    knee.nBolts = knee.rows.length * 2; knee.H = Math.round(kneeH); knee.Bw = knee.bp;
  }
  function symLayout(ep, dv, tfv) {
    var H = Math.round(ep.ext * 2 + dv);
    ep.rows = [ep.edge, ep.ext + tfv + ep.edge, H - ep.ext - tfv - ep.edge, H - ep.edge].map(Math.round);
    var gap = ep.rows[2] - ep.rows[1];
    if (gap > 300) { var nm = Math.ceil(gap / 300) - 1, add = []; for (var r = 1; r <= nm; r++) add.push(Math.round(ep.rows[1] + gap * r / (nm + 1))); ep.rows = ep.rows.concat(add); }
    ep.rows.sort(function (a, b) { return a - b; });
    ep.nBolts = ep.rows.length * 2; ep.H = H; ep.Bw = ep.bp;
  }
  function epHoles(ep) { var h = []; ep.rows.forEach(function (r) { h.push([ep.Bw / 2 - ep.gauge / 2, ep.H - r, ep.hole], [ep.Bw / 2 + ep.gauge / 2, ep.H - r, ep.hole]); }); return h; }

  /* ================= main detailing ================= */
  function detail(o, stock) {
    var inp = o.inp, g = o.geom, lay = o.lay, G = o.groups, fr = o.frame;
    var steel = inp.grade, fu = S.fuOf(steel), cos = Math.cos(g.theta), tan = Math.tan(g.theta);
    var det = { marks: [], conns: {}, notes: [], system: o.system };
    var nF = g.nFrames, braced = {}; lay.bracedBays.forEach(function (b) { braced[b] = 1; braced[b + 1] = 1; });
    var nBF = Object.keys(braced).length;
    var ctx = { o: o, inp: inp, g: g, lay: lay, G: G, fr: fr, steel: steel, fu: fu, cos: cos, tan: tan, det: det, nF: nF, nBF: nBF, stock: stock, bolts: {} };

    ctx.part = function (p, desc, profile, qty, L, B, t, wkgm, geom) {
      var wt = wkgm ? wkgm * L / 1000 : (geom && geom.area ? geom.area * t : L * B * t) * S.STEEL_DENSITY * 1e-9;
      return { part: p, desc: desc, profile: profile, qty: qty, L: Math.round(L), B: B ? Math.round(B) : '', t: t || '', unitWt: wt, wt: wt * qty, isPlate: !wkgm, geom: geom || null };
    };
    ctx.plate = function (p, desc, qty, L, B, t, holes, poly) {
      var geom = { w: B, h: L, holes: holes || [], poly: poly || null };
      if (poly) geom.area = polyArea(poly);
      return ctx.part(p, desc, 'PL' + t, qty, L, B, t, 0, geom);
    };
    ctx.mk = function (mark, group, desc, sec, qty, L, parts, extra) {
      var all = (parts || []).slice();
      if (sec) { var main = ctx.part(mark.toLowerCase() + '-1', desc, sec.name, 1, L, 0, 0, sec.w); main.isMain = true; all.unshift(main); }
      var wEach = all.reduce(function (a, p) { return a + p.wt; }, 0);
      var m = { mark: mark, group: group, desc: desc, sec: sec, qty: qty, L: Math.round(L), parts: all, wEach: wEach, wTotal: wEach * qty };
      if (extra) Object.keys(extra).forEach(function (k) { m[k] = extra[k]; });
      if (qty > 0) det.marks.push(m); return m;
    };
    ctx.addBolt = function (grade, d, grip, n, use) {
      var L = boltLen(grip, d), key = 'M' + d + ' × ' + L + ' – Gr ' + grade;
      if (!ctx.bolts[key]) ctx.bolts[key] = { key: key, d: d, L: L, grade: grade, qty: 0, use: [] };
      ctx.bolts[key].qty += n; if (ctx.bolts[key].use.indexOf(use) < 0) ctx.bolts[key].use.push(use);
    };

    // purlin / girt cleats & bracing gussets (all systems)
    var pur = G.PUR.sec, grt = G.GRT.sec;
    function cleat(sec, R) {
      var d = sec.coldFormed ? 12 : 16, cap = boltCap(d, '4.6', sec.t || sec.tw, fu, 1);
      var n = Math.max(2, Math.ceil(R * 1e3 / cap.Vdb));
      var h = up(Math.max(sec.h - 20, 2 * cap.e + (n - 1) * Math.max(cap.p, 50)), 5);
      var pitch = Math.max(cap.p, up(h - 2 * cap.e, 5) / Math.max(n - 1, 1));
      var holes = []; for (var i = 0; i < n; i++) holes.push([65, cap.e + i * pitch, HOLE[d]]);
      return { d: d, n: n, h: h, w: 100, t: sec.coldFormed ? 6 : 8, hole: HOLE[d], pitch: pitch, edge: cap.e, R: R, holes: holes };
    }
    var pr = G.PUR.res.loads, gr = G.GRT.res.loads;
    var Rpur = 1.5 * Math.max(pr.gd + pr.ll, pr.wu) * g.bay * (inp.purlinContinuity === 'continuous' ? 0.6 : 0.5);
    var Rgrt = 1.5 * gr.ww * g.bay * 0.5;
    det.conns.purlinCleat = cleat(pur, Rpur); det.conns.purlinCleat.mark = 'CL1';
    det.conns.girtCleat = cleat(grt, Rgrt); det.conns.girtCleat.mark = 'CL2';
    det.conns.rbGusset = gusset('GP1', o.bracing.Trb, G.RBR.sec, steel);
    det.conns.wbGusset = gusset('GP2', o.bracing.Twb, G.WBR.sec, steel);
    ctx.cleatPart = function (c, n, desc) { return ctx.plate(c.mark.toLowerCase(), desc, n, c.h, c.w, c.t, c.holes); };
    ctx.gussetPart = function (gp, n, desc) {
      var holes = gp.type === 'rod' ? [[gp.B / 2, gp.L / 2, gp.hole]] : (function () { var r = []; for (var j = 0; j < gp.n; j++) r.push([gp.gaugeLine, gp.edge + j * gp.pitch, gp.hole]); return r; })();
      return ctx.plate(gp.mark.toLowerCase(), desc, n, gp.L, gp.B, gp.t, holes);
    };

    if (o.system === 'TRUSS') mainTruss(ctx); else mainFrame(ctx);
    secondary(ctx);
    finish(ctx);
    return det;
  }

  /* ---------- portal & PEB frames ---------- */
  function mainFrame(ctx) {
    var o = ctx.o, inp = ctx.inp, g = ctx.g, lay = ctx.lay, G = ctx.G, fr = ctx.fr, det = ctx.det, steel = ctx.steel, cos = ctx.cos;
    var peb = o.system === 'PEB';
    var colSec = G.COL.sec, rafSec = G.RAF.sec;
    var cp = peb ? colSec.peb.p : null, rp = peb ? rafSec.peb.p : null;
    var col = peb ? S.builtUp(cp.dT, cp.bf, cp.tf, cp.tw) : colSec;          // column at top (knee)
    var colBase = peb ? S.builtUp(cp.dB, cp.bf, cp.tf, cp.tw) : colSec;      // column at base
    var raf = peb ? S.builtUp(rp.dK, rp.bf, rp.tf, rp.tw) : rafSec;          // rafter at knee
    var rafM = peb ? S.builtUp(rp.dM, rp.bf, rp.tf, rp.tw) : rafSec;         // rafter mid / apex
    var haunch = !peb && inp.haunch;
    var c = fr.conn;
    var dh = raf.h + (haunch ? raf.h : 0);
    var knee = endPlate('EP1 – Knee (eave) end plate', c.knee.M, c.knee.V, c.knee.N, raf, dh / cos, col.b, inp.boltGrade, steel, false);
    var apex = endPlate('EP2 – Apex (ridge) end plate', c.apex.M, c.apex.V, c.apex.N, rafM, rafM.h / cos, 0, inp.boltGrade, steel, true);
    var bp = basePlate(o, colBase, fr.reactions, steel);
    det.conns.knee = knee; det.conns.apex = apex; det.conns.base = bp;
    var tst = plateT(Math.max(raf.tf, col.tw), 8);
    var stW = Math.floor((col.b - col.tw) / 2 - 5), stH = col.h - 2 * col.tf;
    det.conns.stiffener = { t: tst, w: stW, h: stH, n: haunch ? 4 : 2 };
    var Hmm = g.H * 1000, tcap = 10, colLen = Hmm - bp.t - tcap;
    kneeLayout(knee, raf.tf / cos, raf.h / cos, haunch ? raf.h : 0);
    symLayout(apex, rafM.h / cos, rafM.tf / cos);
    var splice = null;
    if (peb) {
      splice = endPlate('SP1 – Rafter splice end plate', c.splice.M, c.splice.V, c.splice.N, rafM, rafM.h, rafM.b, inp.boltGrade, steel, true);
      symLayout(splice, rafM.h, rafM.tf); det.conns.splice = splice;
      // web-to-flange weld (shear flow)
      var Vmax = Math.max(c.knee.V, c.splice.V) * 1e3, sec = raf;
      var q = Vmax * (sec.b * sec.tf * (sec.h - sec.tf) / 2) / sec.Iz, fw = weldStrength(410);
      det.conns.webWeld = { q: q, s: Math.max(minWeld(sec.tw), Math.ceil(q / (2 * 0.7 * fw)), 4), note: 'continuous fillet both sides (SAW)' };
    }
    var nGR = lay.nGirtRows, nPL = lay.nPurlinLines;
    var girtLv = lay.girtPos.map(function (y) { return Math.round(y * 1000 - bp.t); });
    var bpHoles = (function () {
      var bx = [-bp.gx / 2, bp.gx / 2], by = bp.nb > 4 && bp.fixed ? [-bp.gy / 2, 0, bp.gy / 2] : [-bp.gy / 2, bp.gy / 2], h = [];
      bx.forEach(function (a) { by.forEach(function (b) { h.push([bp.L / 2 + a, bp.B / 2 + b, bp.hole]); }); });
      return h.slice(0, bp.nb);
    })();
    var gc = det.conns.girtCleat, wbg = det.conns.wbGusset, rbg = det.conns.rbGusset, pc = det.conns.purlinCleat;
    var colParts = [
      ctx.plate('bp1', 'Base plate', 1, bp.B, bp.L, bp.t, bpHoles),
      ctx.plate('cp1', 'Cap plate', 1, col.b, col.h, tcap),
      ctx.plate('st1', 'Web stiffener', det.conns.stiffener.n, stH, stW, tst),
      ctx.cleatPart(gc, nGR, 'Girt cleat')
    ];
    if (peb) {
      var webPoly = [[0, 0], [colLen, 0], [colLen, cp.dT - 2 * cp.tf], [0, cp.dB - 2 * cp.tf]];
      colParts.unshift(ctx.plate('cw1', 'Column web (tapered)', 1, Math.max(cp.dB, cp.dT) - 2 * cp.tf, colLen, cp.tw, [], webPoly.map(function (p) { return [p[0], p[1]]; })));
      colParts.unshift(ctx.plate('cf1', 'Column flange (inner & outer)', 2, cp.bf, colLen, cp.tf));
    }
    var c2Parts = colParts.concat([ctx.gussetPart(wbg, lay.wbTiers + 1, 'Wall-bracing gusset')]);
    var cGeo = { girtLevels: girtLv, knee: knee, colLen: colLen, tcap: tcap, bpT: bp.t, peb: cp, colTop: col, colBase: colBase };
    var nBF = ctx.nBF, nF = ctx.nF;
    ctx.mk('C1', 'COL', peb ? 'PEB column (built-up, tapered)' : 'Main frame column', peb ? null : col, 2 * (nF - nBF), colLen, colParts, cGeo);
    ctx.mk('C2', 'COL', peb ? 'PEB column, braced bay' : 'Main frame column (braced bay)', peb ? null : col, 2 * nBF, colLen, c2Parts, cGeo);
    ctx.addBolt(inp.boltGrade, knee.d, knee.tp + col.tf, knee.nBolts * 2 * nF, 'Knee EP1');
    ctx.addBolt(inp.boltGrade, apex.d, 2 * apex.tp, apex.nBolts * nF, 'Apex EP2');
    var run = g.W * 1000 / 2 - col.h / 2 - knee.tp - apex.tp, rafLen = run / cos;
    var purAll = lay.purlinPos.map(function (s) { return Math.round(s * 1000 - (col.h / 2 + knee.tp) / cos); });
    var flyN = Math.ceil(nPL / inp.flyBraceEvery);
    var nRB = lay.npSlope + 1;
    var kneeHoles = epHoles(knee), apexHoles = epHoles(apex);
    if (!peb) {
      var haunchLen = haunch ? lay.haunchLen * 1000 / cos : 0;
      var rafParts = [
        ctx.plate('ep1', 'Knee end plate', 1, knee.H, knee.Bw, knee.tp, kneeHoles),
        ctx.plate('ep2', 'Apex end plate', 1, apex.H, apex.Bw, apex.tp, apexHoles),
        ctx.cleatPart(pc, nPL, 'Purlin cleat'),
        ctx.plate('fb1', 'Fly-brace cleat', flyN, 100, 75, 8, [[37.5, 60, 14]])
      ];
      if (haunch) {
        var hw = ctx.plate('hw1', 'Haunch web (triangular)', 1, raf.h, haunchLen, plateT(raf.tw, 6), [], [[0, 0], [haunchLen, raf.h], [0, raf.h]]);
        rafParts.push(hw, ctx.plate('hf1', 'Haunch flange', 1, raf.b, Math.sqrt(haunchLen * haunchLen + raf.h * raf.h), plateT(raf.tf, 8)),
          ctx.plate('hs1', 'Haunch end stiffener', 2, raf.h, (raf.b - raf.tw) / 2 - 5, tst));
      }
      var rGeo = { purlinPos: purAll, run: run, cutAngle: 90 - g.thetaDeg, haunchLen: haunchLen, knee: knee, apex: apex };
      ctx.mk('R1', 'RAF', 'Main frame rafter (L & R hand)', raf, 2 * (nF - nBF), rafLen, rafParts, rGeo);
      ctx.mk('R2', 'RAF', 'Rafter, braced bay (L & R hand)', raf, 2 * nBF, rafLen, rafParts.concat([ctx.gussetPart(rbg, nRB, 'Roof-bracing gusset')]), rGeo);
      if (rafLen > inp.stockLength * 1000) det.notes.push('Rafter cut length ' + Math.round(rafLen) + ' mm exceeds stock length – provide a full-strength bolted splice (end plates) or a CJP butt-welded splice at the 1/3 point.');
    } else {
      // rafter in two shipping pieces: RA (tapered, knee to splice) and RB (uniform, splice to apex)
      var LtMm = rafSec.peb.Lt * 1000;
      var raLen = Math.round(LtMm - (col.h / 2 + knee.tp) / cos - splice.tp);
      var rbLen = Math.round(rafLen - raLen - 2 * splice.tp);
      var spHoles = epHoles(splice);
      var cutA = purAll.filter(function (x) { return x < raLen; }), cutB = purAll.filter(function (x) { return x >= raLen + 2 * splice.tp; }).map(function (x) { return x - raLen - 2 * splice.tp; });
      var raWeb = [[0, 0], [raLen, 0], [raLen, rp.dM - 2 * rp.tf], [0, rp.dK - 2 * rp.tf]];
      var raParts = [
        ctx.plate('rf1', 'Rafter flange (top & bottom)', 2, rp.bf, raLen, rp.tf),
        ctx.plate('rw1', 'Rafter web (tapered)', 1, rp.dK - 2 * rp.tf, raLen, rp.tw, [], raWeb),
        ctx.plate('ep1', 'Knee end plate', 1, knee.H, knee.Bw, knee.tp, kneeHoles),
        ctx.plate('sp1', 'Splice end plate', 1, splice.H, splice.Bw, splice.tp, spHoles),
        ctx.cleatPart(pc, cutA.length, 'Purlin cleat'),
        ctx.plate('fb1', 'Fly-brace cleat', Math.ceil(cutA.length / inp.flyBraceEvery), 100, 75, 8, [[37.5, 60, 14]])
      ];
      var rbParts = [
        ctx.plate('rf2', 'Rafter flange (top & bottom)', 2, rp.bf, rbLen, rp.tf),
        ctx.plate('rw2', 'Rafter web', 1, rp.dM - 2 * rp.tf, rbLen, rp.tw),
        ctx.plate('sp1', 'Splice end plate', 1, splice.H, splice.Bw, splice.tp, spHoles),
        ctx.plate('ep2', 'Apex end plate', 1, apex.H, apex.Bw, apex.tp, apexHoles),
        ctx.cleatPart(pc, cutB.length, 'Purlin cleat'),
        ctx.plate('fb1', 'Fly-brace cleat', Math.ceil(cutB.length / inp.flyBraceEvery), 100, 75, 8, [[37.5, 60, 14]])
      ];
      var common = { cutAngle: 90 - g.thetaDeg, knee: knee, apex: apex, splice: splice, peb: rp };
      function geo(extra) { var x = {}; Object.keys(common).forEach(function (k) { x[k] = common[k]; }); Object.keys(extra).forEach(function (k) { x[k] = extra[k]; }); return x; }
      ctx.mk('RK1', 'RAF', 'PEB rafter – knee segment (tapered, L & R)', null, 2 * (nF - nBF), raLen, raParts, geo({ seg: 'A', purlinPos: cutA }));
      ctx.mk('RK2', 'RAF', 'PEB rafter – knee segment, braced bay', null, 2 * nBF, raLen, raParts.concat([ctx.gussetPart(rbg, Math.max(1, Math.round(nRB / 2)), 'Roof-bracing gusset')]), geo({ seg: 'A', purlinPos: cutA }));
      ctx.mk('RM1', 'RAF', 'PEB rafter – apex segment (L & R)', null, 2 * (nF - nBF), rbLen, rbParts, geo({ seg: 'B', purlinPos: cutB }));
      ctx.mk('RM2', 'RAF', 'PEB rafter – apex segment, braced bay', null, 2 * nBF, rbLen, rbParts.concat([ctx.gussetPart(rbg, Math.max(1, nRB - Math.round(nRB / 2)), 'Roof-bracing gusset')]), geo({ seg: 'B', purlinPos: cutB }));
      ctx.addBolt(inp.boltGrade, splice.d, 2 * splice.tp, splice.nBolts * 2 * nF, 'Rafter splice SP1');
      if (rbLen > inp.stockLength * 1000) det.notes.push('PEB apex segment ' + rbLen + ' mm is longer than ' + inp.stockLength + ' m – add a second splice or check transport.');
    }
    var fb = S.get('ISA 50x50x5');
    ctx.mk('FB1', 'FB', 'Fly brace (purlin to rafter/column inner flange)', fb, 2 * flyN * nF + 2 * Math.ceil(nGR / 2) * nF, Math.round(Math.SQRT2 * (raf.h + pur(ctx).h / 2) + 80), []);
    ctx.addBolt('4.6', 12, 8 + 5, 2 * 2 * (2 * flyN * nF + 2 * Math.ceil(nGR / 2) * nF), 'Fly brace');
    ctx.colForGable = rafM; ctx.colDepth = col.h; ctx.colB = col.b;
    if (knee.fail) det.notes.push('Knee connection bolts are over-stressed – increase haunch depth or bolt grade.');
    if (apex.fail) det.notes.push('Apex connection bolts are over-stressed – add an apex haunch or raise bolt grade.');
    if (colLen > inp.stockLength * 1000 && !peb) det.notes.push('Column cut length exceeds stock length – provide a CJP butt-welded splice.');
  }
  function pur(ctx) { return ctx.G.PUR.sec; }

  /* ---------- roof truss ---------- */
  function mainTruss(ctx) {
    var o = ctx.o, inp = ctx.inp, g = ctx.g, lay = ctx.lay, G = ctx.G, fr = ctx.fr, det = ctx.det, steel = ctx.steel, fu = ctx.fu;
    var model = fr.model, tg = model.tg, env = fr.axial, nodes = model.nodes, col = G.COL.sec;
    var bolted = inp.trussConn !== 'welded', fw = weldStrength(410);
    var bp = basePlate(o, col, fr.reactions, steel); det.conns.base = bp;
    var tcap = 16, Hmm = g.H * 1000;
    // column top (truss bearing) forces from the column member ending at the support node
    var Vtop = 0, Ttop = 0;
    fr.combForces.forEach(function (cm) {
      model.members.forEach(function (m, mi) {
        if (m.role !== 'COL' || (m.j !== model.eaveNodes[0] && m.j !== model.eaveNodes[1])) return;
        var f = cm[mi], k = f.N.length - 1; Vtop = Math.max(Vtop, Math.abs(f.V[k])); Ttop = Math.max(Ttop, f.N[k]);
      });
    });
    var brgCap = boltCap(20, '4.6', 12, fu, 1), nBrg = Math.max(4, 2 * Math.ceil(Vtop * 1e3 / brgCap.Vdb / 2));
    det.conns.bearing = { V: Vtop, T: Ttop, n: nBrg, d: 20, Vdb: brgCap.Vdb / 1e3, t: tcap, L: col.h + 60, B: Math.max(col.b + 60, 200),
      inter: Math.pow(Vtop * 1e3 / nBrg / brgCap.Vdsb, 2) + Math.pow(Ttop * 1e3 / nBrg / brgCap.Tdb, 2) };
    // ---- gussets at every truss node ----
    var tnodes = {};
    model.members.forEach(function (m, mi) {
      if (!m.pin) return;
      [m.i, m.j].forEach(function (n, end) { if (nodes[n].fix) return; (tnodes[n] = tnodes[n] || []).push({ mi: mi, other: end ? m.i : m.j }); });
    });
    var trussNodeIds = Object.keys(tnodes).map(Number).filter(function (n) { return nodes[n].tag !== undefined && (nodes[n].tag !== '' || tnodes[n].some(function (c) { return model.members[c.mi].role !== 'KB'; })); });
    var gussets = [], memEnd = {}; // memEnd[mi][node] = {c, n, p, e, d}
    function forceOf(mi) { var e = env[mi]; return Math.max(e.C, e.T); }
    trussNodeIds.forEach(function (n) {
      var P = nodes[n], conns = tnodes[n].map(function (c) {
        var m = model.members[c.mi], Q = nodes[c.other], L = Math.hypot(Q.x - P.x, Q.y - P.y);
        return { mi: c.mi, m: m, ux: (Q.x - P.x) / L, uy: (Q.y - P.y) / L, F: forceOf(c.mi), sec: m.sec };
      });
      // chords: continuous if two collinear chord members of same role
      var chords = conns.filter(function (c) { return c.m.role === 'TC' || c.m.role === 'BC'; });
      var Fmax = Math.max.apply(null, conns.map(function (c) { return c.F; }));
      var tgus = plateT(Fmax <= 150 ? 8 : Fmax <= 250 ? 10 : Fmax <= 400 ? 12 : 16, 8);
      var pts = [], holes = [];
      conns.forEach(function (c) {
        var s = c.sec, leg = s.leg || s.h, dbl = s.type === '2L', tube = s.type === 'HOLLOW';
        var F = c.F;
        if (c.m.role === 'TC' || c.m.role === 'BC') {
          var partner = chords.filter(function (d) { return d !== c && d.m.role === c.m.role && Math.abs(d.ux * c.ux + d.uy * c.uy + 1) < 0.02; })[0];
          if (partner) F = Math.max(Math.abs(c.F - partner.F) / 1, 0);
        }
        var d = F > 90 ? 20 : 16, cap = boltCap(d, '4.6', dbl ? Math.min(tgus, 2 * s.t) : Math.min(tgus, s.t || 8), fu, dbl ? 2 : 1);
        var nb = Math.max(2, Math.ceil(F * 1e3 / cap.Vdb));
        var e = cap.e, p = Math.max(cap.p, 50);
        // setback: webs clear the chords
        var setback = 30, isCh = c.m.role === 'TC' || c.m.role === 'BC';
        var contChord = isCh && chords.some(function (d) { return d !== c && d.m.role === c.m.role && Math.abs(d.ux * c.ux + d.uy * c.uy + 1) < 0.02; });
        if (!isCh || !contChord) {
          chords.forEach(function (ch) {
            if (ch === c) return;
            var sin = Math.abs(c.ux * ch.uy - c.uy * ch.ux); if (sin < 0.05) return;
            var chLeg = ch.sec.leg || ch.sec.h;
            setback = Math.max(setback, (0.6 * chLeg + 15) / sin);
          });
        }
        setback = up(setback, 5);
        var Lw = 0;
        if (!bolted || tube) { Lw = up(F * 1e3 / (0.7 * 6 * fw * (tube ? 2 : (dbl ? 4 : 2))) + 2 * 6, 10); nb = 0; }
        var zone = bolted && !tube ? 2 * e + (nb - 1) * p : Math.max(Lw, 60);
        var half = (tube ? s.b : leg) / 2 + 8;
        var nx = -c.uy, ny = c.ux;
        var isChord = c.m.role === 'TC' || c.m.role === 'BC';
        var cont = isChord && contChord;
        var a0 = cont ? 0 : setback, a1 = cont ? Math.max(zone, 80) : setback + zone;
        [[a0, half], [a0, -half], [a1, half], [a1, -half]].forEach(function (q) { pts.push([c.ux * q[0] + nx * q[1], c.uy * q[0] + ny * q[1]]); });
        if (bolted && !tube) for (var k = 0; k < nb; k++) { var a = (cont ? 10 : setback) + e + k * p; holes.push([c.ux * a, c.uy * a, HOLE[d]]); }
        memEnd[c.mi] = memEnd[c.mi] || {};
        memEnd[c.mi][n] = { setback: isChord ? 0 : setback, nb: nb, d: d, e: e, p: p, Lw: Lw, F: F, chord: isChord };
        if (nb) ctx.addBolt('4.6', d, dbl ? 2 * s.t + tgus : s.t + tgus, nb * ctx.nF, 'Truss node bolts');
      });
      // trim gusset at chords: keep inside the chord heel line for top chord (purlin seat)
      var poly = hull(pts).map(function (q) { return [Math.round(q[0] / 5) * 5, Math.round(q[1] / 5) * 5]; });
      var xs = poly.map(function (q) { return q[0]; }), ys = poly.map(function (q) { return q[1]; });
      var bb = { x0: Math.min.apply(null, xs), x1: Math.max.apply(null, xs), y0: Math.min.apply(null, ys), y1: Math.max.apply(null, ys) };
      gussets.push({ node: n, x: P.x * 1000, y: P.y * 1000, t: tgus, poly: poly, holes: holes.map(function (h) { return [Math.round(h[0]), Math.round(h[1]), h[2]]; }),
        bb: bb, L: bb.x1 - bb.x0, B: bb.y1 - bb.y0, Fmax: Fmax, support: nodes[n].tag === 'T' && (n === model.eaveNodes[0] || n === model.eaveNodes[1]), apex: n === model.apexNode });
    });
    // mark gussets: mirror pairs share marks
    var W = g.W * 1000, marks = [], gi = 0;
    gussets.sort(function (a, b) { return a.x - b.x || a.y - b.y; });
    gussets.forEach(function (gs) {
      var xm = Math.min(gs.x, W - gs.x), mid = Math.abs(gs.x - W / 2) < 1;
      var ex = marks.filter(function (k) { return Math.abs(k.xm - xm) < 1 && Math.abs(k.y - gs.y) < 1; })[0];
      if (!ex) { gi++; ex = { mark: 'TG' + gi, xm: xm, y: gs.y, qty: 0, gs: gs, mid: mid }; marks.push(ex); }
      ex.qty++; gs.mark = ex.mark;
    });
    // ---- member cut lengths ----
    var parts = [], webMap = {};
    function wpLen(m) { return Math.hypot(nodes[m.j].x - nodes[m.i].x, nodes[m.j].y - nodes[m.i].y) * 1000; }
    var tcL = 0, tcR = 0, bcPieces = [];
    model.members.forEach(function (m, mi) {
      if (!m.pin) return;
      if (m.role === 'TC') { if (m.side === 'L') tcL += wpLen(m); else tcR += wpLen(m); }
    });
    var tcSec = G.TC.sec, bcSec = G.BC.sec;
    var bcLen = 0; model.members.forEach(function (m) { if (m.role === 'BC') bcLen += wpLen(m); });
    var stockMm = inp.stockLength * 1000;
    var tcCut = Math.round(tcL - 10), bcHalf = inp.trussType === 'PARALLEL' || bcLen > stockMm;
    parts.push(ctx.part('tc', 'Top chord (L & R, continuous)', tcSec.name, 2, tcCut, 0, 0, tcSec.w));
    parts.push(bcHalf ? ctx.part('bc', 'Bottom chord (2 halves, spliced at centre)', bcSec.name, 2, Math.round(bcLen / 2 - 10), 0, 0, bcSec.w)
      : ctx.part('bc', 'Bottom chord (continuous)', bcSec.name, 1, Math.round(bcLen - 20), 0, 0, bcSec.w));
    var webs = [];
    model.members.forEach(function (m, mi) {
      if (m.role !== 'WEB') return;
      var e = memEnd[mi] || {}, sb = (e[m.i] ? e[m.i].setback : 0) + (e[m.j] ? e[m.j].setback : 0);
      var L = Math.round((wpLen(m) - sb) / 5) * 5, key = m.sec.name + '|' + L;
      if (!webMap[key]) { webMap[key] = { sec: m.sec, L: L, qty: 0, ids: [] }; webs.push(webMap[key]); }
      webMap[key].qty++; webMap[key].ids.push(mi);
    });
    webs.sort(function (a, b) { return b.L - a.L; }).forEach(function (w, i) {
      w.mark = 'w' + (i + 1);
      parts.push(ctx.part(w.mark, 'Web member', w.sec.name, w.qty, w.L, 0, 0, w.sec.w));
    });
    model.members.forEach(function (m, mi) { if (m.role === 'WEB') { var e = memEnd[mi] || {}; var L = Math.round((wpLen(m) - (e[m.i] ? e[m.i].setback : 0) - (e[m.j] ? e[m.j].setback : 0)) / 5) * 5; m.partMark = webMap[m.sec.name + '|' + L].mark; m.cut = L; } });
    marks.forEach(function (k) {
      var gs = k.gs, poly = gs.poly.map(function (q) { return [q[0] - gs.bb.x0, q[1] - gs.bb.y0]; });
      var holes = gs.holes.map(function (h) { return [h[0] - gs.bb.x0, h[1] - gs.bb.y0, h[2]]; });
      k.part = ctx.plate(k.mark.toLowerCase(), 'Gusset at node' + (k.mid ? ' (centre)' : ' (L & R mirror)') + (gs.support ? ' – support' : gs.apex ? ' – apex' : ''), k.qty, gs.B, gs.L, gs.t, holes, poly);
      parts.push(k.part);
    });
    // support shoe (bearing) plates and purlin cleats on top chord
    var brg = det.conns.bearing;
    var shoeHoles = []; for (var h = 0; h < brg.n; h++) shoeHoles.push([h % 2 ? brg.B - 50 : 50, 50 + Math.floor(h / 2) * Math.max(60, (brg.L - 100) / Math.max(1, brg.n / 2 - 1)), 22]);
    parts.push(ctx.plate('sh1', 'Support shoe plate (slotted one end)', 2, brg.L, brg.B, 12, shoeHoles));
    parts.push(ctx.cleatPart(det.conns.purlinCleat, 2 * lay.nPurlinLines, 'Purlin cleat on top chord'));
    if (bcHalf || tcCut > stockMm) {
      var spl = Math.max(4, 2 * Math.ceil(forceOf(model.members.findIndex(function (m) { return m.role === 'BC'; })) * 1e3 / boltCap(20, '4.6', 10, fu, 2).Vdb / 2));
      parts.push(ctx.plate('sp1', 'Chord splice plate', 3, 300, (bcSec.leg || bcSec.h) * 2 + 20, 10));
      det.notes.push('Truss chords exceed stock length / transport limit – truss shipped in two halves with bolted chord splices (' + spl + ' × M20 each side).');
    }
    var nRB = lay.npSlope + 1;
    var trussGeo = { model: model, gussets: gussets, gmarks: marks, webs: webs, memEnd: memEnd, tcCut: tcCut, span: W, rise: g.rise * 1000, bolted: bolted };
    ctx.mk('T1', 'TRUSS', TrussName(inp) + ' – span ' + Math.round(W) + ' mm', null, ctx.nF - ctx.nBF, 0, parts, { truss: trussGeo });
    ctx.mk('T2', 'TRUSS', TrussName(inp) + ' – braced bay', null, ctx.nBF, 0, parts.concat([ctx.gussetPart(det.conns.rbGusset, nRB, 'Roof-bracing cleat on top chord')]), { truss: trussGeo });
    det.truss = trussGeo;
    // knee brace
    var kbSec = G.KB ? G.KB.sec : null;
    if (kbSec) {
      var kbMi = model.members.findIndex(function (m) { return m.role === 'KB'; });
      var kbLen = Math.round(wpLen(model.members[kbMi]) - 100 - ((memEnd[kbMi] && memEnd[kbMi][model.members[kbMi].j]) ? memEnd[kbMi][model.members[kbMi].j].setback : 80));
      var kbF = forceOf(kbMi), kcap = boltCap(16, '4.6', kbSec.t, fu, kbSec.type === '2L' ? 2 : 1), kn = Math.max(2, Math.ceil(kbF * 1e3 / kcap.Vdb));
      det.conns.kneeBrace = { F: kbF, n: kn, d: 16, kb: model.kb };
      ctx.mk('KB1', 'KB', 'Knee brace (column to bottom chord)', kbSec, 2 * ctx.nF, kbLen, []);
      ctx.addBolt('4.6', 16, kbSec.t * (kbSec.type === '2L' ? 2 : 1) + 10, kn * 2 * 2 * ctx.nF, 'Knee brace');
    }
    // columns
    var colLen = Hmm - bp.t - tcap;
    var girtLv = lay.girtPos.map(function (y) { return Math.round(y * 1000 - bp.t); });
    var bpHoles = (function () { var hh = []; [-bp.gx / 2, bp.gx / 2].forEach(function (a) { [-bp.gy / 2, bp.gy / 2].forEach(function (b) { hh.push([bp.L / 2 + a, bp.B / 2 + b, bp.hole]); }); }); return hh.slice(0, bp.nb); })();
    var capHoles = shoeHoles;
    var colParts = [
      ctx.plate('bp1', 'Base plate', 1, bp.B, bp.L, bp.t, bpHoles),
      ctx.plate('cp1', 'Cap / bearing plate (truss seat)', 1, brg.L, brg.B, tcap, capHoles),
      ctx.cleatPart(det.conns.girtCleat, lay.nGirtRows, 'Girt cleat')
    ];
    if (kbSec) colParts.push(ctx.plate('kg1', 'Knee-brace gusset on column', 1, 220, 200, 10, [[100, 60, 18], [100, 120, 18]]));
    var cGeo = { girtLevels: girtLv, colLen: colLen, tcap: tcap, bpT: bp.t, truss: true, kbLevel: kbSec ? Math.round(Hmm - model.kb * 1000 - bp.t) : null, knee: null };
    ctx.mk('C1', 'COL', 'Column (truss support)', col, 2 * (ctx.nF - ctx.nBF), colLen, colParts, cGeo);
    ctx.mk('C2', 'COL', 'Column, braced bay', col, 2 * ctx.nBF, colLen, colParts.concat([ctx.gussetPart(det.conns.wbGusset, lay.wbTiers + 1, 'Wall-bracing gusset')]), cGeo);
    ctx.addBolt('4.6', 20, 12 + tcap, brg.n * 2 * ctx.nF, 'Truss bearing');
    // bottom-chord longitudinal ties
    var bcs = inp.bcRestraint > 0 ? inp.bcRestraint : g.W / 3, nTie = Math.max(1, Math.round(g.W / bcs) - 1);
    var tie = S.get('ISA 50x50x6');
    ctx.mk('BT1', 'BT', 'Bottom-chord longitudinal tie', tie, nTie * g.nBays, g.bay * 1000 - 20, []);
    ctx.addBolt('4.6', 16, 6 + 10, 2 * 2 * nTie * g.nBays, 'Bottom-chord ties');
    ctx.colForGable = tcSec; ctx.colDepth = col.h; ctx.colB = col.b;
  }
  function TrussName(inp) { var t = { PRATT: 'Pratt truss', HOWE: 'Howe truss', FINK: 'Fink truss', FAN: 'Fan truss', WARREN: 'Warren truss', PARALLEL: 'Parallel-chord truss' }; return t[inp.trussType] || 'Roof truss'; }

  /* ---------- secondary members (all systems) ---------- */
  function secondary(ctx) {
    var o = ctx.o, inp = ctx.inp, g = ctx.g, lay = ctx.lay, G = ctx.G, det = ctx.det, tan = ctx.tan, cos = ctx.cos;
    var pur = G.PUR.sec, grt = G.GRT.sec, nGR = lay.nGirtRows;
    var cont = inp.purlinContinuity === 'continuous';
    var pc = det.conns.purlinCleat, gc = det.conns.girtCleat;
    ctx.mk('P1', 'PUR', cont ? 'Roof purlin (lapped 10% each side)' : 'Roof purlin (simple span)', pur, lay.qty.PUR.n, cont ? g.bay * 1000 * 1.2 : g.bay * 1000 - 10, [], { sag: inp.sagRods, cleat: pc });
    ctx.mk('G1', 'GRT', 'Side-wall girt', grt, nGR * 2 * g.nBays, g.bay * 1000 - 10, [], { sag: inp.sagRods, cleat: gc });
    var gcol = G.GCL.sec, gcs = lay.gcs * 1000;
    ctx.mk('G2', 'GRT', 'Gable-end girt', grt, nGR * 2 * lay.nGableSpans, gcs - gcol.h - 10, [], { sag: 0, cleat: gc });
    ctx.addBolt('4.6', pc.d, pc.t + (pur.t || pur.tw) * (cont ? 2 : 1), pc.n * 2 * lay.qty.PUR.n, 'Purlin cleat');
    ctx.addBolt('4.6', gc.d, gc.t + (grt.t || grt.tw), gc.n * 2 * (nGR * 2 * g.nBays + nGR * 2 * lay.nGableSpans), 'Girt cleat');
    var Hmm = g.H * 1000, girtLv = lay.girtPos.map(function (y) { return Math.round(y * 1000 - 12); });
    var topDepth = (ctx.colForGable ? ctx.colForGable.h : 300) / cos;
    for (var k = 1; k <= Math.ceil(lay.nGableColsPerEnd / 2); k++) {
      var x = k * lay.gcs, xm = Math.min(x, g.W - x);
      var hgt = Hmm + xm * 1000 * tan - topDepth - 20 - 12;
      var cnt = Math.abs(x - g.W / 2) < 1e-6 ? 2 : 4;
      ctx.mk('GC' + k, 'GCL', 'Gable wind column @ ' + x.toFixed(2) + ' m', gcol, cnt, hgt - 12, [
        ctx.plate('bp' + (k + 1), 'Base plate', 1, gcol.b + 100, gcol.h + 100, 12, [[50, 50, 22], [gcol.h + 50, 50, 22], [50, gcol.b + 50, 22], [gcol.h + 50, gcol.b + 50, 22]]),
        ctx.plate('tp' + k, 'Top slotted cleat (vertical slot 18×40)', 1, 200, gcol.b, 10, [[gcol.b / 2 - 30, 120, 18], [gcol.b / 2 + 30, 120, 18]]),
        ctx.cleatPart(gc, nGR, 'Girt cleat')
      ], { girtLevels: girtLv, gable: true });
    }
    var nGC = 2 * lay.nGableColsPerEnd;
    ctx.addBolt('4.6', 16, 10 + 12, 2 * nGC, 'Gable col top (slotted)');
    var rb = G.RBR.sec, wb = G.WBR.sec;
    ctx.mk('RB1', 'RBR', 'Roof X-bracing', rb, lay.qty.RBR.n, rb.type === 'ROD' ? lay.rbDiag * 1000 + 2 * 75 : lay.rbDiag * 1000 - 2 * 150, [], { rod: rb.type === 'ROD', gus: det.conns.rbGusset });
    ctx.mk('WB1', 'WBR', 'Wall X-bracing', wb, lay.qty.WBR.n, wb.type === 'ROD' ? lay.wbDiag * 1000 + 2 * 75 : lay.wbDiag * 1000 - 2 * 150, [], { rod: wb.type === 'ROD', gus: det.conns.wbGusset });
    if (rb.type !== 'ROD') ctx.addBolt('4.6', det.conns.rbGusset.d, det.conns.rbGusset.t + rb.t, det.conns.rbGusset.n * 2 * lay.qty.RBR.n, 'Roof bracing');
    if (wb.type !== 'ROD') ctx.addBolt('4.6', det.conns.wbGusset.d, det.conns.wbGusset.t + wb.t, det.conns.wbGusset.n * 2 * lay.qty.WBR.n, 'Wall bracing');
    var es = G.STR.sec, epW = Math.max(es.b + 60, 120), epH = Math.max(es.h + 60, 150);
    ctx.mk('ES1', 'STR', 'Eave strut', es, lay.qty.STR.n, g.bay * 1000 - (ctx.colB || 200) - 20, [
      ctx.plate('pl1', 'Strut end plate', 2, epH, epW, 10, [[25, 25, 18], [epW - 25, 25, 18], [25, epH - 25, 18], [epW - 25, epH - 25, 18]])
    ]);
    ctx.addBolt('4.6', 16, 20, 4 * 2 * lay.qty.STR.n, 'Eave strut');
    ctx.mk('SR1', 'SAG', 'Sag rod (threaded 50 mm both ends)', G.SAG.sec, lay.qty.SAG.n, lay.purlinSp * 1000 + 2 * 50, []);
    var bp = det.conns.base;
    det.anchors = { d: bp.d, grade: bp.grade, L: bp.Ld + bp.t + bp.grout + 2 * bp.d + 50, qty: bp.nb * 2 * ctx.nF + 4 * nGC, Ld: bp.Ld,
      note: 'J-type / plate-anchored, with 2 hex nuts + plate washer (IS 1363 / IS 5624). Gable columns: 4 × M20.' };
  }

  /* ---------- bolts, part numbering, BOM, cutting plan ---------- */
  function finish(ctx) {
    var det = ctx.det, inp = ctx.inp, g = ctx.g, stock = ctx.stock;
    det.bolts = Object.keys(ctx.bolts).map(function (k) { var b = ctx.bolts[k]; b.qtySpare = Math.ceil(b.qty * 1.05); b.wtEach = Math.PI * b.d * b.d / 4 * (b.L + 0.8 * b.d * 1.5) * 7.85e-6; return b; })
      .filter(function (b) { return b.qty > 0; });
    // Tekla-style single-part numbering: identical plates share a part mark (p1, p2, ...), profiles (b1, b2, ...)
    var pk = {}, np = 0, nb = 0;
    det.marks.forEach(function (m) {
      m.parts.forEach(function (p) {
        var key = p.isPlate ? 'P|' + p.profile + '|' + p.L + '|' + p.B + '|' + JSON.stringify(p.geom ? [p.geom.holes, p.geom.poly] : '') : 'B|' + p.profile + '|' + p.L;
        if (!pk[key]) pk[key] = { mark: p.isPlate ? 'p' + (++np) : 'b' + (++nb), part: p, qty: 0, used: [] };
        p.pmark = pk[key].mark; pk[key].qty += p.qty * m.qty; if (pk[key].used.indexOf(m.mark) < 0) pk[key].used.push(m.mark);
      });
    });
    det.singleParts = Object.keys(pk).map(function (k) { return pk[k]; });
    var bomM = [], bomP = {}, secTot = {};
    function addSec(name, L, qty, wt) {
      var sec = S.get(name);
      if (sec && sec.type === '2L') { addSec(sec.single.name, L, qty * 2, wt); return; }
      if (!secTot[name]) secTot[name] = { name: name, len: 0, wt: 0, pieces: [], kgm: sec ? sec.w : 0, perim: sec ? (sec.perim || 0) : 0, cf: sec && sec.coldFormed };
      secTot[name].len += L * qty / 1000; secTot[name].wt += (sec ? sec.w : 0) * L * qty / 1000;
      for (var q = 0; q < qty; q++) secTot[name].pieces.push(L);
    }
    det.marks.forEach(function (m) {
      m.parts.forEach(function (p) {
        if (p.isPlate) {
          var key = p.profile;
          if (!bomP[key]) bomP[key] = { t: p.t, area: 0, wt: 0, pieces: 0 };
          bomP[key].area += (p.geom && p.geom.area ? p.geom.area : p.L * p.B) * p.qty * m.qty / 1e6; bomP[key].wt += p.wt * m.qty; bomP[key].pieces += p.qty * m.qty;
        } else addSec(p.profile, p.L, p.qty * m.qty);
      });
      bomM.push({ mark: m.mark, desc: m.desc, sec: m.sec ? m.sec.name : 'Built-up / assembly', qty: m.qty, L: m.L, wEach: m.wEach, wTotal: m.wTotal, kgm: m.sec ? m.sec.w : null });
    });
    var stockLen = inp.stockLength * 1000;
    var sections = Object.keys(secTot).map(function (k) {
      var st = secTot[k];
      var plan = st.cf ? null : cuttingPlan(st.pieces, stockLen, 3);
      var bars = plan ? plan.length : 0, buyLen = plan ? bars * stockLen / 1000 : st.len;
      var avail = stock && stock.items && stock.items[k] && stock.items[k].qty > 0 ? stock.items[k].qty : null;
      return { name: k, kgm: st.kgm, len: st.len, wt: st.wt, nPieces: st.pieces.length, bars: bars, buyLen: buyLen,
        buyWt: buyLen * st.kgm, wastePct: plan ? (1 - st.len / buyLen) * 100 : 0, plan: plan, coldFormed: !!st.cf,
        paint: st.perim * st.len / 1000, avail: avail, short: avail !== null ? Math.max(0, buyLen - avail) : null };
    }).sort(function (a, b) { return b.wt - a.wt; });
    var plates = Object.keys(bomP).map(function (k) { var p = bomP[k]; return { name: k, t: p.t, area: p.area, wt: p.wt, pieces: p.pieces }; }).sort(function (a, b) { return a.t - b.t; });
    var secWt = sections.reduce(function (a, s) { return a + s.wt; }, 0), plWt = plates.reduce(function (a, s) { return a + s.wt; }, 0);
    var boltWt = det.bolts.reduce(function (a, b) { return a + b.wtEach * b.qtySpare; }, 0), buyWt = sections.reduce(function (a, s) { return a + s.buyWt; }, 0) + plWt * 1.08;
    var paint = sections.reduce(function (a, s) { return a + s.paint; }, 0) + plates.reduce(function (a, p) { return a + 2 * p.area; }, 0);
    var floor = g.W * g.L;
    det.bom = { members: bomM, sections: sections, plates: plates, summary: { secWt: secWt, plWt: plWt, boltWt: boltWt, netWt: secWt + plWt + boltWt,
      grossWt: (secWt + plWt) * (1 + inp.wastagePct / 100) + boltWt, buyWt: buyWt, paint: paint, perM2: (secWt + plWt + boltWt) / floor, floor: floor } };
  }

  var api = { detail: detail, boltCap: boltCap, endPlate: endPlate, basePlate: basePlate, gusset: gusset, cuttingPlan: cuttingPlan, hull: hull, HOLE: HOLE, BOLT_GR: BOLT_GR };
  if (node) module.exports = api; else root.Detailing = api;
})(this);
