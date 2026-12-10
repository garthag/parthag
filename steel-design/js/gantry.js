/* Crane gantry girder (EOT crane) – IS 800:2007 + IS 875 (Part 2) / IS 807.
 * Section: rolled I (ISMB / ISWB / NPB / WPB) with a channel (ISMC) on the top
 * flange (web of the channel flat on the flange, toes down). Units mm, kN.
 * Stage-wise: wheel loads → impact (vertical 25 %, lateral 10 %, longitudinal 5 %)
 * → absolute max BM / SF for two moving wheels → compound section properties →
 * biaxial bending with LTB (cl 8.2, 9.3.1) → shear (cl 8.4) → web local
 * capacity under wheel (cl 8.7.4) → deflections (Table 6: L/750 vertical,
 * L/400 lateral) → I–channel weld (cl 10.5).
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var S = node ? require('./sections.js') : root.Sections;
  var DS = node ? require('./design.js') : root.Design;
  var GM0 = 1.10;
  var DEFAULTS = { mark: 'GG1', title: 'Gantry girder', W: 100, Wc: 30, Wb: 160, Lc: 20000, a: 1000, c: 3500, L: 6000, I: 'ISWB 500', C: 'ISMC 250', rail: 30, grade: 'E250', qty: 2, impactV: 0.25, impactH: 0.10, impactL: 0.05, Nsc: 500000, fatCat: 92, fatCatB: 118, fatShear: 67, gmft: 1.15 };
  function merge(r) { var o = {}; Object.keys(DEFAULTS).forEach(function (k) { var v = r && r[k]; o[k] = (v === undefined || v === '' || v === null || (typeof DEFAULTS[k] === 'number' && isNaN(+v))) ? DEFAULTS[k] : (typeof DEFAULTS[k] === 'number' ? +v : v); }); return o; }

  /** compound I + top channel (web flat on flange) – properties about horizontal (z) & vertical (y) axes */
  function compound(I, C) {
    // channel web sits on the I top flange, flanges (toes) hang down; cy is measured from the web back (= top face)
    var A = I.A + C.A, yI = I.h / 2, yC = I.h + C.tw - C.cy;
    var ybar = (I.A * yI + C.A * yC) / A;
    var Iz = I.Iz + I.A * Math.pow(ybar - yI, 2) + C.Iy + C.A * Math.pow(yC - ybar, 2); // channel bends about its minor axis here
    var ytop = I.h + C.tw; // top of channel web
    var Zt = Iz / (ytop - ybar), Zb = Iz / ybar;
    // top flange region for lateral bending: channel (about its major axis) + I top flange
    var Iyt = C.Iz + I.tf * Math.pow(I.b, 3) / 12, Zyt = Iyt / (C.h / 2);
    var Iy = I.Iy + C.Iz;
    return { A: A, ybar: ybar, Iz: Iz, Zt: Zt, Zb: Zb, Iy: Iy, Iyt: Iyt, Zyt: Zyt, h: I.h + C.tw, ytop: ytop, yC: yC };
  }
  /** absolute max moment & shear for two equal moving loads P at spacing c on simple span L */
  function moving(P, c, L) {
    var M2 = c < 0.586 * L ? P * Math.pow(L - c / 2, 2) / (2 * L) : 0, M1 = P * L / 4;
    var V = P * (1 + Math.max(0, (L - c)) / L);
    return { M: Math.max(M1, M2), V: V, case: M2 > M1 ? 'both wheels, CL midway between resultant & wheel' : 'single wheel at mid-span' };
  }
  /** IS 800 cl 13.4: fatigue strength for N cycles from detail category ffn (normal) or τfn (shear) */
  function fatStrength(cat, N, shear) {
    if (shear) return cat * Math.pow(2e6 / Math.min(N, 1e8), 1 / 5);
    if (N <= 5e6) return cat * Math.pow(2e6 / N, 1 / 3);
    return 0.7368 * cat * Math.pow(5e6 / Math.min(N, 1e8), 1 / 5);
  }
  function fatigue(g, mvS, Rmax, cp, I, Ls, Q, sw) {
    var mi = moving(Rmax * (1 + g.impactV), g.c / 1000, Ls); // stress range from crane only (dead load is constant)
    var dfT = mi.M * 1e6 / cp.Zb, dfC = mi.M * 1e6 / cp.Zt;
    var dtau = mi.V * 1e3 / (I.h * I.tw), qr = mi.V * 1e3 * Q / cp.Iz, dtw = qr / (2 * 0.7 * sw);
    var tp = Math.max(I.tf, 1), mur = tp > 25 ? Math.pow(25 / tp, 0.25) : 1;
    var ff = fatStrength(g.fatCat, g.Nsc), ffB = fatStrength(g.fatCatB, g.Nsc), tf = fatStrength(g.fatShear, g.Nsc, true);
    var ffd = mur * ff / g.gmft, ffdB = mur * ffB / g.gmft, tfd = tf / g.gmft, exempt = Math.max(dfT, dfC) <= 27 / g.gmft;
    return { df: Math.max(dfT / ffdB, dfC / ffd), stage: { n: 9, title: 'Fatigue', clause: 'IS 800 Section 13 (cl 13.1–13.4, Tables 26/27)', rows: [
      ['Equivalent full-load stress cycles Nsc (IS 807 crane class)', (+g.Nsc).toExponential(1)], ['Detail category: top (channel fillet weld) / bottom (rolled) / shear', g.fatCat + ' / ' + g.fatCatB + ' / ' + g.fatShear + ' MPa'],
      ['γmft (Table 26) · μr (t > 25 mm)', g.gmft + ' · ' + mur.toFixed(3)],
      ['Δf flange = M(wheels+impact)/Ze  (bottom / top)', dfT.toFixed(1) + ' / ' + dfC.toFixed(1) + ' MPa'],
      ['ff = ffn (2×10⁶/N)^⅓  (N ≤ 5×10⁶) else 0.737 ffn (5×10⁶/N)^⅕  top / bottom', ff.toFixed(1) + ' / ' + ffB.toFixed(1) + ' MPa'],
      ['Δτ web = V/(h tw) · Δτ weld throat', dtau.toFixed(1) + ' · ' + dtw.toFixed(1) + ' MPa'], ['τf = τfn (2×10⁶/N)^⅕', tf.toFixed(1) + ' MPa'],
      ['cl 13.1.1 exemption Δf ≤ 27/γmft', exempt ? 'yes – assessment not mandatory' : 'no – check required']],
      checks: [{ name: 'Δf top flange (welded) ≤ μr ff / γmft', clause: 'cl 13.5.1', demand: dfC, capacity: ffd, ratio: dfC / ffd },
        { name: 'Δf bottom flange (rolled) ≤ μr ff / γmft', clause: 'cl 13.5.1', demand: dfT, capacity: ffdB, ratio: dfT / ffdB },
        { name: 'Δτ (web, weld) ≤ τf / γmft', clause: 'cl 13.5.1', demand: Math.max(dtau, dtw), capacity: tfd, ratio: Math.max(dtau, dtw) / tfd }] } };
  }
  function run(raw) {
    var g = merge(raw), I = S.get(g.I), C = S.get(g.C), st = [], warn = [];
    if (!I || I.type !== 'I') throw new Error('Choose an I-section for the girder');
    if (!C || C.type !== 'C') throw new Error('Choose a channel (ISMC) for the top cap');
    var fy = S.fyOf(g.grade, Math.max(I.tf, C.tw)), Ls = g.L / 1000;
    // 1 wheel loads
    var Rmax = g.Wb / 4 + (g.W + g.Wc) * (g.Lc - g.a) / (2 * g.Lc);
    var Pv = Rmax * (1 + g.impactV), Hl = g.impactH * (g.W + g.Wc) / 4, Fl = g.impactL * Rmax;
    st.push({ n: 1, title: 'Crane wheel loads', clause: 'IS 875 (Part 2) cl 6, IS 807', rows: [['Max reaction per wheel Rmax = Wb/4 + (W+Wc)(Lc−a)/(2Lc)', Rmax.toFixed(1) + ' kN'], ['Vertical with impact (+' + g.impactV * 100 + ' %)', Pv.toFixed(1) + ' kN'], ['Lateral per wheel = ' + g.impactH * 100 + ' % (W+Wc)/4', Hl.toFixed(2) + ' kN'], ['Longitudinal per wheel = ' + g.impactL * 100 + ' % Rmax', Fl.toFixed(2) + ' kN']] });
    // 2 moments & shears
    var cp = compound(I, C), sw = (I.w + C.w + g.rail) * 9.81e-3;
    var mv = moving(Pv, g.c / 1000, Ls), mh = moving(Hl, g.c / 1000, Ls);
    var Md = sw * Ls * Ls / 8, Vd = sw * Ls / 2;
    var Mz = 1.5 * (mv.M + Md), Vz = 1.5 * (mv.V + Vd), My = 1.5 * mh.M;
    st.push({ n: 2, title: 'Bending moments & shear (factored 1.5)', clause: 'Influence-line, absolute max', rows: [['Load position', mv.case], ['M vertical (wheels + impact)', mv.M.toFixed(1) + ' kNm'], ['M self-weight + rail', Md.toFixed(1) + ' kNm'], ['Mz,d = 1.5 (Σ)', Mz.toFixed(1) + ' kNm'], ['My,d lateral = 1.5 · ' + mh.M.toFixed(2), My.toFixed(2) + ' kNm'], ['Vd = 1.5 (V wheels + V sw)', Vz.toFixed(1) + ' kN']] });
    // 3 section
    st.push({ n: 3, title: 'Compound section ' + I.name + ' + ' + C.name, clause: 'section properties', rows: [['Area', (cp.A / 100).toFixed(1) + ' cm²'], ['Neutral axis from bottom', cp.ybar.toFixed(1) + ' mm'], ['Iz', (cp.Iz / 1e4).toFixed(0) + ' cm⁴'], ['Ze top / bottom', (cp.Zt / 1e3).toFixed(0) + ' / ' + (cp.Zb / 1e3).toFixed(0) + ' cm³'], ['Top-flange region Iy,top', (cp.Iyt / 1e4).toFixed(0) + ' cm⁴']] });
    // 4 bending with LTB (elastic, monosymmetric approx: use top-flange region)
    var Zmin = Math.min(cp.Zt, cp.Zb), LLT = g.L;
    var hf = cp.h - I.tf, Mcr = Math.PI * Math.PI * 2e5 * cp.Iy * hf / (2 * LLT * LLT) * Math.sqrt(1 + (1 / 20) * Math.pow((LLT / Math.sqrt(cp.Iy / cp.A)) / (hf / (I.tf + C.tw)), 2));
    var lam = Math.sqrt(Zmin * fy / Mcr), phi = 0.5 * (1 + 0.21 * (lam - 0.2) + lam * lam), chi = Math.min(1, lam <= 0.4 ? 1 : 1 / (phi + Math.sqrt(phi * phi - lam * lam)));
    var Mdz = chi * Zmin * fy / GM0 / 1e6, Mdy = cp.Zyt * fy / GM0 / 1e6, inter = Mz / Mdz + My / Mdy;
    st.push({ n: 4, title: 'Biaxial bending with lateral-torsional buckling', clause: 'IS 800 cl 8.2.2, 9.3.1.1', rows: [['Mcr', (Mcr / 1e6).toFixed(0) + ' kNm'], ['λLT / χLT', lam.toFixed(2) + ' / ' + chi.toFixed(3)], ['Mdz = χLT Ze fy/γm0 (elastic, semi-compact)', Mdz.toFixed(1) + ' kNm'], ['Mdy (top-flange region)', Mdy.toFixed(1) + ' kNm']],
      checks: [{ name: 'Mz/Mdz + My/Mdy,top ≤ 1', clause: 'cl 9.3.1.1', demand: inter, capacity: 1, ratio: inter }] });
    // 5 shear
    var Vdc = I.h * I.tw * fy / (Math.sqrt(3) * GM0) / 1e3;
    st.push({ n: 5, title: 'Shear', clause: 'cl 8.4', rows: [['Vd = h tw fy/(√3 γm0)', Vdc.toFixed(1) + ' kN']], checks: [{ name: 'V ≤ Vd', clause: 'cl 8.4', demand: Vz, capacity: Vdc, ratio: Vz / Vdc }] });
    // 6 web under wheel (local yielding, dispersion 1:2.5 through flange + channel web + rail)
    var rr = 10, b1 = 50, n2 = 2.5 * (I.tf + C.tw + rr + 50), Fw = (b1 + n2) * I.tw * fy / GM0 / 1e3, Pw = 1.5 * Pv;
    st.push({ n: 6, title: 'Web local capacity under wheel', clause: 'cl 8.7.4', rows: [['Stiff bearing b1 + dispersion n2', (b1 + n2).toFixed(0) + ' mm'], ['Fw = (b1+n2) tw fy/γm0', Fw.toFixed(1) + ' kN']], checks: [{ name: 'Factored wheel ≤ Fw', clause: 'cl 8.7.4', demand: Pw, capacity: Fw, ratio: Pw / Fw }] });
    // 7 deflections (service, no impact)
    var mvS = moving(Rmax, g.c / 1000, Ls), mhS = moving(g.impactH * (g.W + g.Wc) / 4, g.c / 1000, Ls);
    var dv = mvS.M * 1e6 * g.L * g.L / (9.6 * 2e5 * cp.Iz) + 5 * sw * Math.pow(g.L, 4) / (384 * 2e5 * cp.Iz), dl = mhS.M * 1e6 * g.L * g.L / (9.6 * 2e5 * cp.Iyt);
    var limV = g.W > 500 ? g.L / 1000 : g.L / 750, limH = g.L / 400;
    st.push({ n: 7, title: 'Deflections (service)', clause: 'IS 800 Table 6 (EOT crane)', rows: [['Vertical δ ≈ M L²/(9.6 EI)', dv.toFixed(1) + ' mm'], ['Lateral δ', dl.toFixed(1) + ' mm']],
      checks: [{ name: 'Vertical ≤ L/' + (g.W > 500 ? 1000 : 750), clause: 'Table 6', demand: dv, capacity: limV, ratio: dv / limV }, { name: 'Lateral ≤ L/400', clause: 'Table 6', demand: dl, capacity: limH, ratio: dl / limH }] });
    // 8 weld I–channel (shear flow at interface)
    var Q = C.A * (cp.yC - cp.ybar), q = Vz * 1e3 * Q / cp.Iz, fwd = 410 / (Math.sqrt(3) * 1.25), s = Math.max(6, Math.ceil(q / (2 * 0.7 * fwd)));
    st.push({ n: 8, title: 'Channel-to-I weld', clause: 'cl 10.5.7', rows: [['Shear flow q = V Q / I', q.toFixed(0) + ' N/mm'], ['Fillet (both toes)', s + ' mm continuous (or 150 @ 250 intermittent if q < 50 % capacity)']], checks: [{ name: 'q ≤ 2 × 0.7 s fwd', clause: 'cl 10.5.7', demand: q, capacity: 2 * 0.7 * s * fwd, ratio: q / (2 * 0.7 * s * fwd) }] });
    // 9 fatigue (IS 800 Section 13) – service wheel loads with impact, γf = 1.0
    var fat = fatigue(g, mvS, Rmax, cp, I, Ls, Q, s);
    st.push(fat.stage);
    st.forEach(function (x) { x.util = (x.checks || []).reduce(function (m, k) { return Math.max(m, k.ratio); }, 0); });
    var util = st.reduce(function (m, x) { return Math.max(m, x.util); }, 0);
    var stiff = { t: Math.max(10, Math.ceil(I.tf)), b: Math.floor((I.b - I.tw) / 2 - 5), h: I.h - 2 * I.tf };
    var bom = [
      { mark: 'G1', desc: 'Gantry girder', profile: I.name, qty: 1, L: g.L, B: '', unit: I.w * g.L / 1000 },
      { mark: 'G2', desc: 'Top cap channel', profile: C.name, qty: 1, L: g.L, B: '', unit: C.w * g.L / 1000 },
      { mark: 'S1', desc: 'Bearing stiffener (pair each end)', profile: 'PL' + stiff.t, qty: 4, L: stiff.h, B: stiff.b, unit: stiff.h * stiff.b * stiff.t * 7.85e-6 },
      { mark: 'P1', desc: 'Bearing / seat plate', profile: 'PL20', qty: 2, L: 300, B: Math.round(I.b + 60), unit: 300 * (I.b + 60) * 20 * 7.85e-6 },
      { mark: 'R1', desc: 'Crane rail (by others, ' + g.rail + ' kg/m) – clips @ 600', profile: 'RAIL', qty: 1, L: g.L, B: '', unit: g.rail * g.L / 1000 }
    ];
    bom.forEach(function (b) { b.wt = b.unit * b.qty; });
    var steel = bom.reduce(function (a, b) { return a + b.wt; }, 0);
    return { inp: g, weldS: s, stages: st, util: util, allPass: util <= 1, comp: cp, I: I, C: C, Pv: Pv, Rmax: Rmax, bom: bom, warnings: warn, stiff: stiff,
      summary: { steel: steel, total: steel * g.qty, perM: steel / Ls, util: util }, Mz: Mz, My: My, Vz: Vz };
  }
  function optimize(raw) {
    var g = merge(raw), Is = S.LIB.filter(function (s) { return (s.family === 'ISWB' || s.family === 'ISMB' || s.family === 'NPB' || s.family === 'WPB') && s.h >= 200; }).sort(function (a, b) { return a.w - b.w; });
    var Cs = S.LIB.filter(function (s) { return s.family === 'ISMC' && s.h >= 150; }).sort(function (a, b) { return a.w - b.w; }), best = null;
    Is.forEach(function (I) { Cs.forEach(function (C) { if (C.h < I.b) return; var o = Object.assign({}, raw, { I: I.name, C: C.name }), r; try { r = run(o); } catch (e) { return; } if (r.allPass && (!best || r.summary.steel < best.res.summary.steel)) best = { inp: o, res: r }; }); });
    return best || { inp: raw, res: run(raw) };
  }
  var SAMPLES = {
    'EOT 10 t, 20 m crane span, 6 m bay': { W: 100, Wc: 30, Wb: 160, Lc: 20000, a: 1000, c: 3500, L: 6000, I: 'ISWB 500', C: 'ISMC 250', rail: 30 },
    'EOT 20 t, 24 m crane span, 7.5 m bay': { W: 200, Wc: 60, Wb: 280, Lc: 24000, a: 1200, c: 3800, L: 7500, I: 'WPB 590x300x177.8', C: 'ISMC 300', rail: 40 },
    'EOT 5 t, 15 m crane span, 6 m bay': { W: 50, Wc: 15, Wb: 90, Lc: 15000, a: 900, c: 3000, L: 6000, I: 'ISMB 400', C: 'ISMC 200', rail: 22 }
  };
  var api = { run: run, fatStrength: fatStrength, optimize: optimize, compound: compound, moving: moving, DEFAULTS: DEFAULTS, SAMPLES: SAMPLES, merge: merge };
  if (node) module.exports = api; else root.Gantry = api;
})(this);
