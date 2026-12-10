/* Isolated pad footing under steel columns – IS 456:2000 (limit state).
 * Input: factored base reactions (Pu compression, Tu uplift, Hu shear, Mu moment)
 * from the steel design, base plate size and anchor bolt layout.
 * Service loads ≈ factored / 1.5 (conservative for wind combinations at 1.2).
 * Checks: bearing (SBC, no tension under service), one-way shear (Table 19),
 * punching shear (cl 31.6.3), flexure (cl 34.2, Annex G), min. steel (cl 26.5.2.1),
 * uplift stability (self-weight of footing + soil vs net uplift, FOS 1.2 on unfactored).
 * Units: kN, m for loads/sizes in results; mm for detailing.
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var DR = node ? require('./drawings.js') : root.Drawings;
  var TAUC = { // IS 456 Table 19 – pt % : τc (MPa) for M20, M25, M30+
    pt: [0.15, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0],
    20: [0.28, 0.36, 0.48, 0.56, 0.62, 0.67, 0.72, 0.75, 0.79],
    25: [0.29, 0.36, 0.49, 0.57, 0.64, 0.70, 0.74, 0.78, 0.82],
    30: [0.29, 0.37, 0.50, 0.59, 0.66, 0.71, 0.76, 0.80, 0.84]
  };
  function tauc(pt, fck) { var col = TAUC[fck >= 30 ? 30 : fck >= 25 ? 25 : 20], P = TAUC.pt; if (pt <= P[0]) return col[0]; for (var i = 1; i < P.length; i++) if (pt <= P[i]) return col[i - 1] + (col[i] - col[i - 1]) * (pt - P[i - 1]) / (P[i] - P[i - 1]); return col[col.length - 1]; }
  var DEF = { sbc: 200, Df: 1.5, fck: 25, fy: 500, cover: 50, bar: 12, gammaSoil: 18, gammaC: 25 };

  /** o: {Pu, Tu, Hu, Mu (kN, kNm factored), bpL, bpB (mm), sbc, Df, fck, fy, mark} */
  function design(o) {
    var p = Object.assign({}, DEF, o), checks = [];
    var a0 = Math.max(400, Math.ceil(((o.bpL || 300) + 200) / 50) * 50) / 1000, b0 = Math.max(400, Math.ceil(((o.bpB || 300) + 200) / 50) * 50) / 1000; // pedestal (m)
    var hp = p.Df + 0.3; // pedestal top 300 above GL, footing base at Df
    var Ps = (p.Pu || 0) / 1.5, Ms = ((p.Mu || 0) + (p.Hu || 0) * hp) / 1.5;
    var Ped = a0 * b0 * hp * p.gammaC;
    var L = Math.max(1.0, Math.ceil(Math.sqrt(1.1 * (Ps + Ped) / p.sbc) * 10) / 10), B = L, D = 0.3, i;
    var q;
    for (i = 0; i < 60; i++) { // size for bearing
      var Wf = L * B * D * p.gammaC + (L * B - a0 * b0) * (p.Df - D) * p.gammaSoil, N = Ps + Ped + Wf, e = Ms / N;
      q = { max: N / (L * B) * (1 + 6 * e / L), min: N / (L * B) * (1 - 6 * e / L), N: N, e: e };
      if (q.max <= p.sbc && q.min >= 0) break; L = Math.round((L + 0.1) * 10) / 10; if (e > L / 6) B = Math.max(B, L * 0.8); else B = L;
    }
    // net factored pressure (self weight of footing & soil excluded)
    var Pu = p.Pu || 0, Mu = (p.Mu || 0) + (p.Hu || 0) * hp, qu = Pu / (L * B) + 6 * Mu / (B * L * L); // kN/m²
    var aL = (L - a0) / 2, aB = (B - b0) / 2, res;
    for (D = 0.3; D <= 1.5; D = Math.round((D + 0.05) * 100) / 100) {
      var d = D * 1000 - p.cover - p.bar; // mm
      var MuL = qu * B * aL * aL / 2, MuB = qu * L * aB * aB / 2; // kNm about pedestal faces
      var Ast = function (M, b) { var bb = b * 1000, dd = d, Mn = M * 1e6, k = 4.6 * Mn / (p.fck * bb * dd * dd); if (k >= 1) return Infinity; return 0.5 * p.fck / p.fy * (1 - Math.sqrt(1 - k)) * bb * dd; };
      var AstL = Math.max(Ast(MuL, B), 0.0012 * B * 1000 * D * 1000), AstB = Math.max(Ast(MuB, L), 0.0012 * L * 1000 * D * 1000);
      var ptL = 100 * AstL / (B * 1000 * d), ptB = 100 * AstB / (L * 1000 * d);
      var VuL = qu * B * Math.max(0, aL - d / 1000), VuB = qu * L * Math.max(0, aB - d / 1000);
      var tvL = VuL * 1e3 / (B * 1000 * d), tvB = VuB * 1e3 / (L * 1000 * d), tcL = tauc(ptL, p.fck), tcB = tauc(ptB, p.fck);
      var ap = a0 + d / 1000, bp = b0 + d / 1000, Vp = qu * (L * B - ap * bp), tvp = Vp * 1e3 / (2 * (ap + bp) * 1000 * d), ks = Math.min(1, 0.5 + Math.min(a0, b0) / Math.max(a0, b0)), tcp = ks * 0.25 * Math.sqrt(p.fck);
      res = { D: D, d: d, MuL: MuL, MuB: MuB, AstL: AstL, AstB: AstB, ptL: ptL, ptB: ptB, tvL: tvL, tvB: tvB, tcL: tcL, tcB: tcB, tvp: tvp, tcp: tcp, Vp: Vp };
      if (isFinite(AstL) && isFinite(AstB) && tvL <= tcL && tvB <= tcB && tvp <= tcp) break;
    }
    var barA = Math.PI * p.bar * p.bar / 4, sL = Math.min(300, 3 * res.d, Math.floor(barA * B * 1000 / res.AstL / 10) * 10), sB = Math.min(300, 3 * res.d, Math.floor(barA * L * 1000 / res.AstB / 10) * 10);
    var nL = Math.ceil((B * 1000 - 2 * p.cover) / sL) + 1, nB = Math.ceil((L * 1000 - 2 * p.cover) / sB) + 1;
    // uplift
    var Tser = (p.Tu || 0) / 1.5, Wres = L * B * res.D * p.gammaC + (L * B - a0 * b0) * (p.Df - res.D) * p.gammaSoil + Ped, upFos = Tser > 0 ? Wres / Tser : Infinity;
    checks.push({ name: 'Max soil pressure ≤ SBC', clause: 'service', demand: q.max, capacity: p.sbc, ratio: q.max / p.sbc });
    checks.push({ name: 'No tension under footing (e ≤ L/6)', clause: 'service', demand: q.e, capacity: L / 6, ratio: q.e / (L / 6) });
    checks.push({ name: 'One-way shear (long)', clause: 'IS 456 cl 34.2.4.1, Table 19', demand: res.tvL, capacity: res.tcL, ratio: res.tvL / res.tcL });
    checks.push({ name: 'One-way shear (short)', clause: 'IS 456 Table 19', demand: res.tvB, capacity: res.tcB, ratio: res.tvB / res.tcB });
    checks.push({ name: 'Punching shear at d/2', clause: 'IS 456 cl 31.6.3', demand: res.tvp, capacity: res.tcp, ratio: res.tvp / res.tcp });
    if (Tser > 0) checks.push({ name: 'Uplift: resisting weight / uplift ≥ 1.2', clause: 'stability', demand: 1.2, capacity: upFos, ratio: 1.2 / upFos });
    var util = checks.reduce(function (m, c) { return Math.max(m, c.ratio); }, 0);
    var conc = L * B * res.D + a0 * b0 * (p.Df - res.D + 0.3), rebarKg = ((nL * (L * 1000 - 2 * p.cover)) + (nB * (B * 1000 - 2 * p.cover))) * barA * 7.85e-6 + a0 * b0 * 0.01 * (p.Df - res.D + 0.3 + 0.5) * 7850, exc = (L + 0.6) * (B + 0.6) * p.Df;
    return { mark: o.mark || 'F1', L: L, B: B, D: res.D, d: res.d, a0: a0, b0: b0, hp: hp, Df: p.Df, sbc: p.sbc, fck: p.fck, fy: p.fy, bar: p.bar, sL: sL, sB: sB, nL: nL, nB: nB, q: q, qu: qu, res: res, checks: checks, util: util, ok: util <= 1,
      Ps: Ps, Ms: Ms, Pu: Pu, Mu: Mu, Tu: p.Tu || 0, Hu: p.Hu || 0, upFos: upFos, concrete: conc, rebar: rebarKg, excavation: exc, bp: { L: o.bpL, B: o.bpB, gx: o.gx, gy: o.gy, nb: o.nb, d: o.boltD, Ld: o.Ld } };
  }
  /** footings for a building design (R from Engine.run, D from Detailing.detail) */
  function forBuilding(R, D, opts) {
    var inp = R.inp, bp = D.conns && D.conns.base || {}, nF = R.geom.nFrames, o = opts || {};
    var f = design({ mark: 'F1', Pu: bp.Pu, Tu: bp.Tu, Hu: bp.Hu, Mu: bp.Mu, bpL: bp.L, bpB: bp.B, gx: bp.gx, gy: bp.gy, nb: bp.nb, boltD: bp.d, Ld: bp.Ld, sbc: +(o.sbc || inp.sbc || DEF.sbc), Df: +(o.Df || inp.foundDepth || DEF.Df), fck: +(inp.fck || 25), fy: +(o.fy || DEF.fy) });
    f.count = nF * 2;
    var gab = Math.max(0, Math.round(R.geom.W / (inp.gableColSpacing || 6)) - 1), fg = gab ? design({ mark: 'F2', Pu: (bp.Pu || 0) * 0.35, Tu: (bp.Tu || 0) * 0.35, Hu: (bp.Hu || 0) * 0.5, Mu: 0, bpL: 300, bpB: 250, gx: 150, gy: 100, nb: 4, boltD: 20, Ld: 600, sbc: f.sbc, Df: f.Df, fck: f.fck, fy: f.fy }) : null;
    if (fg) fg.count = gab * 2;
    return { list: fg ? [f, fg] : [f], geom: R.geom, inp: inp };
  }
  function quantities(fb) { var q = { concrete: 0, rebar: 0, excavation: 0 }; (fb.list || []).forEach(function (f) { q.concrete += f.concrete * f.count; q.rebar += f.rebar * f.count; q.excavation += f.excavation * f.count; }); return q; }

  /* -------- drawing: foundation & anchor bolt layout -------- */
  function sheet(fb, prefix) {
    var g = fb.geom, inp = fb.inp, f1 = fb.list[0];
    var sh = new DR.Sheet({ inp: inp }, (prefix || inp.drawingPrefix || 'SD') + '-FD-01', 'Foundation & anchor bolt layout', 'FOUNDATION LAYOUT, ANCHOR BOLT PLAN, FOOTING DETAILS (IS 456:2000)');
    sh.frame();
    var Lm = g.L, Wm = g.W, s = Math.min(215 / Lm, 92 / Wm), x0 = 42, y0 = 62, X = function (x) { return x0 + x * s; }, Y = function (y) { return y0 + y * s; };
    for (var i = 0; i < g.nFrames; i++) {
      var x = i * g.bay;
      sh.line(X(x), Y(-2), X(x), Y(Wm + 2), 'c'); sh.bubble(X(x), Y(-4.5), String(i + 1));
      [0, Wm].forEach(function (y) { var fl = f1.L * s, fbw = f1.B * s; sh.rect(X(x) - fbw / 2, Y(y) - fl / 2, fbw, fl, 'h'); sh.rect(X(x) - f1.b0 * s / 2, Y(y) - f1.a0 * s / 2, f1.b0 * s, f1.a0 * s, 't', '#e9eef5'); sh.text(X(x) + fbw / 2 + 1, Y(y) - fl / 2 - 0.5, f1.mark, 1.8); });
    }
    [['A', 0], ['B', Wm]].forEach(function (r) { sh.line(X(-2), Y(r[1]), X(Lm + 2), Y(r[1]), 'c'); sh.bubble(X(-4.5), Y(r[1]), r[0]); });
    if (fb.list[1]) { var f2 = fb.list[1], n = Math.round(Wm / (inp.gableColSpacing || 6)); for (var k = 1; k < n; k++) [0, Lm].forEach(function (x2) { var y = k * Wm / n; sh.rect(X(x2) - f2.B * s / 2, Y(y) - f2.L * s / 2, f2.B * s, f2.L * s, 'h'); sh.text(X(x2) + f2.B * s / 2 + 1, Y(y), f2.mark, 1.8); }); }
    sh.dim(X(0), Y(Wm + 2), X(Lm), Y(Wm + 2), 6, Math.round(Lm * 1000)); sh.dim(X(Lm + 2), Y(0), X(Lm + 2), Y(Wm), -6, Math.round(Wm * 1000));
    sh.text(X(Lm / 2), y0 - 16, 'FOUNDATION LAYOUT PLAN', 2.6, 'middle', 'tb');
    // anchor bolt plan (enlarged)
    var bp = f1.bp, cx = 320, cy = 80, sc = Math.min(60 / (f1.b0 * 1000), 60 / (f1.a0 * 1000));
    sh.rect(cx - f1.b0 * 500 * sc, cy - f1.a0 * 500 * sc, f1.b0 * 1000 * sc, f1.a0 * 1000 * sc, 'm', '#e9eef5');
    if (bp.L) { sh.rect(cx - bp.B / 2 * sc, cy - bp.L / 2 * sc, bp.B * sc, bp.L * sc, 'b', '#f3e7c9'); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) { sh.circ(cx + q[0] * (bp.gy || 100) / 2 * sc * (bp.B > bp.L ? 1 : 1), cy + q[1] * (bp.gx || 200) / 2 * sc, Math.max(0.8, (bp.d || 20) / 2 * sc), 'm'); });
      sh.dim(cx - (bp.gy || 100) / 2 * sc, cy + f1.a0 * 500 * sc, cx + (bp.gy || 100) / 2 * sc, cy + f1.a0 * 500 * sc, 5, bp.gy || 100); sh.dim(cx + f1.b0 * 500 * sc, cy - (bp.gx || 200) / 2 * sc, cx + f1.b0 * 500 * sc, cy + (bp.gx || 200) / 2 * sc, -5, bp.gx || 200); }
    sh.dim(cx - f1.b0 * 500 * sc, cy - f1.a0 * 500 * sc, cx + f1.b0 * 500 * sc, cy - f1.a0 * 500 * sc, -5, Math.round(f1.b0 * 1000));
    sh.text(cx, cy - f1.a0 * 500 * sc - 12, 'ANCHOR BOLT PLAN – ' + (bp.nb || 4) + ' × M' + (bp.d || 20) + ' Gr ' + (inp.anchorGrade || '4.6') + ', Ld ' + (bp.Ld || 600), 2.2, 'middle', 'tb');
    // footing section
    var fx0 = 285, fy0 = 182, s2 = Math.min(110 / (f1.L * 1000), 60 / ((f1.Df + 0.3) * 1000));
    var Lw = f1.L * 1000 * s2, Dw = f1.D * 1000 * s2, pw = f1.a0 * 1000 * s2, ph = (f1.Df - f1.D + 0.3) * 1000 * s2;
    sh.rect(fx0, fy0, Lw, Dw, 'm', '#e9eef5'); sh.rect(fx0 + (Lw - pw) / 2, fy0 - ph, pw, ph, 'm', '#e9eef5');
    sh.line(fx0 - 10, fy0 - ph + 0.3 * 1000 * s2, fx0 + Lw + 10, fy0 - ph + 0.3 * 1000 * s2, 'h'); sh.text(fx0 + Lw + 11, fy0 - ph + 0.3 * 1000 * s2, 'GL', 2);
    sh.line(fx0 + 3, fy0 + Dw - 3, fx0 + Lw - 3, fy0 + Dw - 3, 'r');
    [-1, 1].forEach(function (q) { sh.line(fx0 + Lw / 2 + q * (bp.gx || 200) / 2 * s2, fy0 - ph, fx0 + Lw / 2 + q * (bp.gx || 200) / 2 * s2, fy0 - ph + Math.min((bp.Ld || 600), f1.Df * 1000) * s2, 'h'); });
    sh.dim(fx0, fy0 + Dw, fx0 + Lw, fy0 + Dw, 6, Math.round(f1.L * 1000)); sh.dim(fx0 + Lw, fy0, fx0 + Lw, fy0 + Dw, -5, Math.round(f1.D * 1000)); sh.dim(fx0, fy0 - ph + 0.3 * 1000 * s2, fx0, fy0 + Dw, 6, Math.round(f1.Df * 1000));
    sh.text(fx0 + Lw / 2, fy0 + Dw + 16, 'SECTION – FOOTING ' + f1.mark + ' (T' + f1.bar + ' @ ' + f1.sL + ' / ' + f1.sB + ' c/c bottom, both ways)', 2.2, 'middle', 'tb');
    // schedule
    var rows = fb.list.map(function (f) { return [f.mark, f.count, (f.L * 1000) + ' × ' + (f.B * 1000) + ' × ' + Math.round(f.D * 1000), Math.round(f.a0 * 1000) + ' × ' + Math.round(f.b0 * 1000), 'T' + f.bar + '@' + f.sL + ' / T' + f.bar + '@' + f.sB, f.q.max.toFixed(0) + ' / ' + f.sbc, f.util.toFixed(2) + (f.ok ? ' OK' : ' REVISE')]; });
    sh.text(20, 180, 'FOOTING SCHEDULE', 2.4, 'start', 'tb');
    sh.table(20, 182, [{ h: 'Mark', w: 12 }, { h: 'Nos', w: 10 }, { h: 'L × B × D mm', w: 34 }, { h: 'Pedestal mm', w: 26 }, { h: 'Bottom steel', w: 40 }, { h: 'q / SBC kN/m²', w: 26 }, { h: 'Util', w: 20 }], rows, 4.2);
    DR.notes(sh, 20, 212, ['Concrete M' + f1.fck + ', reinforcement Fe ' + f1.fy + ' (IS 1786); clear cover 50 mm (footing), 40 mm (pedestal).', 'Design to IS 456:2000; SBC ' + f1.sbc + ' kN/m² at ' + (f1.Df * 1000) + ' mm below GL – to be confirmed by soil investigation.', 'Anchor bolts IS 5624 / Gr ' + (inp.anchorGrade || '4.6') + ' with template; 40 mm non-shrink grout under base plates after alignment.', 'Pedestal: 4 corner bars + 0.8 % longitudinal min., 8 mm ties @ 150 c/c.', 'Service loads taken as factored / 1.5. Uplift FOS ' + (isFinite(f1.upFos) ? f1.upFos.toFixed(2) : '–') + '.']);
    return sh;
  }
  var api = { design: design, forBuilding: forBuilding, quantities: quantities, sheet: sheet, tauc: tauc, DEF: DEF };
  if (node) module.exports = api; else root.Foundation = api;
})(this);
