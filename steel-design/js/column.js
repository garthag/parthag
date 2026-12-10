/* Built-up column designer – IS 800:2007 Section 7 (all dimensions in mm, loads kN).
 * Types:  SINGLE  single rolled section
 *         CH_BB   two channels back-to-back (flanges outward)
 *         CH_FF   two channels face-to-face (toes inward)
 *         I_TWIN  two I-sections
 *         ANG4    four angles at the corners of a square box
 * Connection: LACE_S single lacing | LACE_D double lacing | BATTEN battens
 * Stage-wise checks: (1) section properties & spacing, (2) slenderness incl.
 * cl 7.6.1.5 / 7.7.1.4 increase, (3) axial (cl 7.1.2, class c built-up),
 * (4) combined N+M (cl 9.3), (5) component between lacing/batten points
 * (cl 7.6.5.1 / 7.7.1.?), (6) lacing (cl 7.6.2–7.6.6) or battens (cl 7.7.2),
 * (7) welds (cl 10.5), (8) tie plates (cl 7.6.5), (9) base & cap plates (cl 7.4).
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var S = node ? require('./sections.js') : root.Sections;
  var DS = node ? require('./design.js') : root.Design;
  var GM0 = 1.10, GMW = 1.25;

  var TYPES = {
    SINGLE: 'Single rolled section', CH_BB: '2 channels back-to-back', CH_FF: '2 channels face-to-face (toe-to-toe)',
    I_TWIN: '2 I-sections (twin)', ANG4: '4 angles – box (laced all faces)'
  };
  var SYSTEMS = { LACE_S: 'Single lacing', LACE_D: 'Double lacing (X)', BATTEN: 'Battens' };
  var ENDS = { PP: ['Pinned – pinned', 1.0], FP: ['Fixed – pinned', 0.8], FF: ['Fixed – fixed', 0.65], FFR: ['Fixed – free (cantilever)', 2.0] };
  var DEFAULTS = {
    mark: 'BC1', title: 'Built-up column', type: 'CH_BB', system: 'LACE_S', section: 'ISMC 250', L: 6000, ends: 'PP',
    P: 900, Mx: 0, My: 0, spacingMode: 'auto', S: 200, lacing: 'ISA 45x45x5', theta: 45, battenT: 0, weldSize: 0,
    grade: 'E250', fck: 25, qty: 1
  };

  function merge(inp) { var o = {}; Object.keys(DEFAULTS).forEach(function (k) { var v = inp && inp[k]; o[k] = (v === undefined || v === '' || v === null || (typeof DEFAULTS[k] === 'number' && isNaN(+v))) ? DEFAULTS[k] : (typeof DEFAULTS[k] === 'number' ? +v : v); }); return o; }
  function up(x, s) { return Math.ceil(x / s - 1e-9) * s; }
  function minWeld(t) { return t <= 10 ? 3 : t <= 20 ? 5 : t <= 32 ? 6 : 8; }
  var fwd = 410 / (Math.sqrt(3) * GMW);
  function plateT(t, min) { var L = [6, 8, 10, 12, 16, 20, 25, 28, 32, 36, 40]; var need = Math.max(t, min || 6); for (var i = 0; i < L.length; i++) if (L[i] >= need) return L[i]; return up(need, 5); }

  /** built-up geometry & properties for spacing S */
  function props(g, c, Sp) {
    var o = { n: 2 }, A = c.A;
    if (g.type === 'SINGLE') return { n: 1, A: A, Ix: c.Iz, Iy: c.Iy, rx: c.rz, ry: c.ry, Zx: c.Zez, Zy: c.Zey, W: c.b, H: c.h, d: 0, a: 0 };
    if (g.type === 'ANG4') {
      var e = Sp / 2 - c.cy, I = 4 * (c.Iz + A * e * e);
      return { n: 4, A: 4 * A, Ix: I, Iy: I, rx: Math.sqrt(I / (4 * A)), ry: Math.sqrt(I / (4 * A)), Zx: I / (Sp / 2), Zy: I / (Sp / 2), W: Sp, H: Sp, d: e, a: Sp - 2 * c.cy, compR: c.rmin };
    }
    var d;
    if (g.type === 'CH_BB') d = Sp / 2 + c.cy;        // S = clear gap between web backs
    else if (g.type === 'CH_FF') d = Sp / 2 - c.cy;   // S = overall width (web back to web back)
    else d = Sp / 2;                                   // I_TWIN: S = c/c of I-sections
    var Ix = 2 * c.Iz, Iy = 2 * (c.Iy + A * d * d);
    var W = g.type === 'CH_BB' ? Sp + 2 * c.b : g.type === 'CH_FF' ? Sp : Sp + c.b;
    return { n: 2, A: 2 * A, Ix: Ix, Iy: Iy, rx: Math.sqrt(Ix / (2 * A)), ry: Math.sqrt(Iy / (2 * A)), Zx: Ix / (c.h / 2), Zy: Iy / (W / 2), W: W, H: c.h, d: d, a: 2 * d, compR: c.ry };
  }

  function run(raw) {
    var g = merge(raw), out = { inp: g, stages: [], warnings: [] };
    var c = S.get(g.section); if (!c) throw new Error('Unknown section ' + g.section);
    if (g.type === 'ANG4' && c.type !== 'L') c = S.get('ISA 75x75x8');
    if ((g.type === 'CH_BB' || g.type === 'CH_FF') && c.type !== 'C') c = S.get('ISMC 250');
    if (g.type === 'I_TWIN' && c.type !== 'I') c = S.get('ISMB 250');
    var fy = S.fyOf(g.grade, c.tf), fu = S.fuOf(g.grade), K = ENDS[g.ends][1], KL = K * g.L;
    var laced = g.system !== 'BATTEN', single = g.type === 'SINGLE';
    // ---- stage 1: spacing (auto: ry >= 1.1 rx so the open axis does not govern) ----
    var Sp = g.S;
    if (!single && g.spacingMode === 'auto') {
      var lo = g.type === 'CH_FF' ? 2 * c.b + 20 : g.type === 'ANG4' ? 2 * c.b + 50 : g.type === 'I_TWIN' ? c.b + 50 : 50;
      for (Sp = lo; Sp < 2000; Sp += 5) { var pp = props(g, c, Sp); if (pp.ry >= 1.10 * pp.rx || (g.type === 'ANG4' && Sp >= Math.max(lo, KL / 30))) break; }
      if (g.type === 'ANG4') Sp = Math.max(Sp, up(KL / 25, 25));
      Sp = up(Sp, 5);
    }
    var P = props(g, c, Sp); out.props = P; out.S = Sp; out.comp = c;
    if (g.type === 'CH_FF' && Sp < 2 * c.b + 20) out.warnings.push('Face-to-face channels: toes would touch – minimum overall width ' + (2 * c.b + 20) + ' mm.');
    out.stages.push({ n: 1, title: 'Section properties & spacing', clause: 'cl 7.6 / 7.7 (built-up members)', rows: [
      ['Component', c.name + (P.n > 1 ? ' × ' + P.n : '')], ['Spacing S', Sp + ' mm' + (g.spacingMode === 'auto' && !single ? ' (auto, ry ≥ 1.1 rx)' : '')],
      ['Overall size W × H', Math.round(P.W) + ' × ' + Math.round(P.H) + ' mm'], ['Area A', (P.A / 100).toFixed(1) + ' cm²'],
      ['Ix / Iy', (P.Ix / 1e4).toFixed(0) + ' / ' + (P.Iy / 1e4).toFixed(0) + ' cm⁴'], ['rx / ry', P.rx.toFixed(1) + ' / ' + P.ry.toFixed(1) + ' mm']] });
    // ---- stage 2: slenderness ----
    var lx = KL / P.rx, ly0 = KL / P.ry, inc = single ? 1 : (laced ? 1.05 : 1.10), ly = ly0 * inc;
    var lam = Math.max(lx, ly);
    out.stages.push({ n: 2, title: 'Effective length & slenderness', clause: 'cl 7.2 Table 11, cl 3.8 Table 3' + (single ? '' : laced ? ', cl 7.6.1.5 (+5 %)' : ', cl 7.7.1.4 (+10 %)'), rows: [
      ['End condition', ENDS[g.ends][0] + ' → K = ' + K], ['KL', KL.toFixed(0) + ' mm'], ['λx = KL/rx', lx.toFixed(1)], ['λy = KL/ry' + (single ? '' : ' × ' + inc), ly.toFixed(1)]],
      checks: [{ name: 'Slenderness λ ≤ 180', clause: 'Table 3', demand: lam, capacity: 180, ratio: lam / 180 }] });
    // ---- stage 3: axial ----
    var alpha = single ? null : 0.49;
    function fcdOf(l) { var fcc = Math.PI * Math.PI * 2e5 / (l * l), lb = Math.sqrt(fy / fcc), a = alpha || (c.type === 'I' && c.h / c.b > 1.2 ? 0.34 : 0.49); var phi = 0.5 * (1 + a * (lb - 0.2) + lb * lb); return Math.min((fy / GM0) / (phi + Math.sqrt(phi * phi - lb * lb)), fy / GM0); }
    var fcd = Math.min(fcdOf(lx), fcdOf(ly)), Pd = P.A * fcd / 1e3;
    out.stages.push({ n: 3, title: 'Axial compression', clause: 'cl 7.1.2, Table 10 (built-up: class c)', rows: [['fcd (governing λ ' + lam.toFixed(1) + ')', fcd.toFixed(1) + ' MPa'], ['Pd = A·fcd', Pd.toFixed(1) + ' kN'], ['P (factored)', g.P + ' kN']],
      checks: [{ name: 'P ≤ Pd', clause: 'cl 7.1.2', demand: g.P, capacity: Pd, ratio: g.P / Pd }] });
    // ---- stage 4: combined ----
    var Mdx = P.Zx * fy / GM0 / 1e6, Mdy = P.Zy * fy / GM0 / 1e6, inter = g.P / Pd + (g.Mx > 0 ? g.Mx / Mdx : 0) + (g.My > 0 ? g.My / Mdy : 0);
    out.stages.push({ n: 4, title: 'Combined axial + bending', clause: 'cl 9.3.2 (elastic moduli, conservative linear interaction)', rows: [['Mdx / Mdy', Mdx.toFixed(1) + ' / ' + Mdy.toFixed(1) + ' kNm'], ['Mx / My (factored)', g.Mx + ' / ' + g.My + ' kNm']],
      checks: [{ name: 'P/Pd + Mx/Mdx + My/Mdy ≤ 1', clause: 'cl 9.3.2', demand: inter, capacity: 1, ratio: inter }] });
    // ---- stage 5–8: lacing / battens ----
    var Vt = 0.025 * g.P + (g.Mx > 0 || g.My > 0 ? 4 * Math.max(g.Mx, g.My) / (g.L / 1000) * 0 : 0); // cl 7.6.6.1: 2.5 % of axial
    var planes = g.type === 'ANG4' ? 2 : 2, a = P.a, lace = null, batt = null, compR = P.compR || c.rmin;
    var th = Math.max(40, Math.min(70, g.theta)) * Math.PI / 180;
    if (!single && laced) {
      var ls = S.get(g.lacing) || S.get('ISA 45x45x5');
      var ag = g.type === 'I_TWIN' ? Sp : (g.type === 'CH_BB' ? Sp + 2 * c.b - 2 * Math.min(c.b * 0.55, 30) : g.type === 'CH_FF' ? Sp - 2 * Math.min(c.b * 0.45, 25) : Sp - 2 * c.cy);
      ag = Math.max(ag, 60);
      var lenWP = ag / Math.sin(th), L0 = 2 * ag / Math.tan(th);
      var F = Vt / (planes * Math.sin(th)) / (g.system === 'LACE_D' ? 2 : 1);
      var lr = DS.trussMember(ls, g.grade, { C: F, T: F, M: 0 }, { L: lenWP, KLz: 0.7 * lenWP, KLy: 0.7 * lenWP, nb: 2, wind: false });
      var lam0 = L0 / compR;
      // weld of lacing angle to component flange (balanced)
      var t = ls.t, b = ls.b, cc = ls.cy, smax = Math.max(3, Math.floor(t - 1.5)), s = g.weldSize > 0 ? Math.min(g.weldSize, smax) : Math.min(smax, Math.max(minWeld(Math.max(c.tf, t)), 4));
      var Lw = F * 1e3 / (0.7 * s * fwd), heel = up(Math.max(Lw * (b - cc) / b + 2 * s, 4 * s, 40), 5), toe = up(Math.max(Lw * cc / b + 2 * s, 4 * s, 40), 5);
      var nLace = Math.ceil(g.L / L0) * (g.system === 'LACE_D' ? 2 : 1);
      var tieD = up(Math.max(a, 2 * c.b, 150), 10), tieT = plateT(Math.max(ag / 50, 6)), tieW = Math.round(P.W);
      lace = { sec: ls, ag: ag, len: lenWP, cut: Math.round((lenWP - b / Math.tan(th) - 10) / 5) * 5, L0: L0, F: F, res: lr, s: s, heel: heel, toe: toe, Lw: Lw, n: nLace * planes * (g.type === 'ANG4' ? 2 : 1), lam0: lam0, tie: { D: tieD, T: tieT, W: tieW } };
      out.stages.push({ n: 5, title: 'Component between lacing points', clause: 'cl 7.6.5.1', rows: [['Lacing node pitch on each component L0 = 2·a·cotθ', L0.toFixed(0) + ' mm'], ['rmin of component', compR.toFixed(1) + ' mm']],
        checks: [{ name: 'L0/rmin ≤ 50', clause: 'cl 7.6.5.1', demand: lam0, capacity: 50, ratio: lam0 / 50 }, { name: 'L0/rmin ≤ 0.7 λ (whole)', clause: 'cl 7.6.5.1', demand: lam0, capacity: 0.7 * lam, ratio: lam0 / (0.7 * lam) }] });
      out.stages.push({ n: 6, title: (g.system === 'LACE_D' ? 'Double' : 'Single') + ' lacing ' + ls.name, clause: 'cl 7.6.2 – 7.6.6', rows: [['Transverse shear Vt = 2.5 % P', Vt.toFixed(1) + ' kN'], ['Lacing angle θ', (th * 180 / Math.PI).toFixed(1) + '°'],
        ['Force per lacing F = Vt / (N·sinθ' + (g.system === 'LACE_D' ? '·2' : '') + ')', F.toFixed(2) + ' kN'], ['Work-point length', lenWP.toFixed(0) + ' mm, cut ' + lace.cut + ' mm'], ['Nos. of lacing angles', lace.n]],
        checks: lr.checks.concat([{ name: 'Lacing KL/r ≤ 145 (KL = 0.7 l)', clause: 'cl 7.6.6.3', demand: 0.7 * lenWP / ls.rmin, capacity: 145, ratio: 0.7 * lenWP / ls.rmin / 145 }, { name: 'Inclination 40°–70°', clause: 'cl 7.6.4', demand: th * 180 / Math.PI, capacity: 70, ratio: Math.max(40 / (th * 180 / Math.PI), th * 180 / Math.PI / 70) }]) });
      out.stages.push({ n: 7, title: 'Lacing welds (balanced fillet)', clause: 'cl 10.5.7', rows: [['Fillet size s', s + ' mm'], ['Required effective length Lw = F/(0.7 s fwd)', Lw.toFixed(0) + ' mm'], ['Heel / toe runs (incl. 2s returns)', heel + ' / ' + toe + ' mm each end']] });
      out.stages.push({ n: 8, title: 'End tie plates', clause: 'cl 7.6.5.1 (tie plates at ends, as battens)', rows: [['Tie plate (depth × width × t)', tieD + ' × ' + tieW + ' × ' + tieT + ' mm'], ['Rule', 'depth ≥ a and ≥ 2b; t ≥ (distance between welds)/50']] });
    } else if (!single) {
      // battens
      var Cmax = Math.min(50 * compR, 0.7 * lam * compR), nsp = Math.max(3, Math.ceil((g.L - a) / Cmax)), C = Math.floor((g.L - a) / nsp / 10) * 10;
      var lamC = C / compR;
      var dB = up(Math.max(0.75 * a, 2 * c.b, 100), 10), dEnd = up(Math.max(a, 2 * c.b, 150), 10);
      var lap = Math.max(4 * 8, Math.min(c.b - 10, 80)), wd = g.type === 'I_TWIN' ? Sp - c.b + 2 * lap : g.type === 'CH_BB' ? Sp + 2 * lap : Sp;
      var tB = g.battenT > 0 ? g.battenT : plateT(Math.max((wd - 2 * lap) / 50, 6));
      var Vb = Vt * C / (planes * a), Mb = Vt * C / (2 * planes) / 1000;
      var tauV = Vb * 1e3 / (dB * tB), sigB = Mb * 1e6 * 6 / (tB * dB * dB);
      var sW = Math.min(Math.max(minWeld(Math.max(c.tf, tB)), 5), Math.floor(tB - 1.5));
      var Ip = 2 * (Math.pow(dB, 3) / 12 + dB * Math.pow(lap / 2, 2)), qv = Vb * 1e3 / (2 * dB), qm = Mb * 1e6 * (Math.max(dB, lap) / 2) / Ip, q = Math.sqrt(qv * qv + qm * qm);
      batt = { C: C, n: nsp + 1, d: dB, dEnd: dEnd, t: tB, w: Math.round(P.W), lap: lap, Vb: Vb, Mb: Mb, s: sW, q: q, qd: 0.7 * sW * fwd };
      out.stages.push({ n: 5, title: 'Component between battens', clause: 'cl 7.7.1.?, 7.7.3', rows: [['Batten spacing C (c/c)', C + ' mm (' + (nsp + 1) + ' battens incl. ends)'], ['rmin of component', compR.toFixed(1) + ' mm']],
        checks: [{ name: 'C/rmin ≤ 50', clause: 'cl 7.7.1', demand: lamC, capacity: 50, ratio: lamC / 50 }, { name: 'C/rmin ≤ 0.7 λ (whole)', clause: 'cl 7.7.1', demand: lamC, capacity: 0.7 * lam, ratio: lamC / (0.7 * lam) }] });
      out.stages.push({ n: 6, title: 'Batten plates', clause: 'cl 7.7.2', rows: [['Vt = 2.5 % P', Vt.toFixed(1) + ' kN'], ['Vb = Vt·C/(N·a)', Vb.toFixed(1) + ' kN'], ['Mb = Vt·C/(2N)', Mb.toFixed(2) + ' kNm'],
        ['Intermediate batten (depth × t)', dB + ' × ' + tB + ' mm (≥ ¾a)'], ['End batten depth', dEnd + ' mm (≥ a)'], ['Batten length', batt.w + ' mm, lap ' + lap + ' mm']],
        checks: [{ name: 'Batten shear stress', clause: 'cl 8.4', demand: tauV, capacity: fy / (Math.sqrt(3) * GM0), ratio: tauV / (fy / (Math.sqrt(3) * GM0)) }, { name: 'Batten bending stress', clause: 'cl 8.2', demand: sigB, capacity: fy / GM0, ratio: sigB / (fy / GM0) }] });
      out.stages.push({ n: 7, title: 'Batten welds', clause: 'cl 10.5.7, 10.5.10', rows: [['Fillet size', sW + ' mm, along both vertical edges of each lap + returns'], ['Resultant q / capacity', q.toFixed(0) + ' / ' + (0.7 * sW * fwd).toFixed(0) + ' N/mm']],
        checks: [{ name: 'Weld q ≤ 0.7 s fwd', clause: 'cl 10.5.7', demand: q, capacity: 0.7 * sW * fwd, ratio: q / (0.7 * sW * fwd) }] });
    }
    // ---- stage 9: base & cap plates ----
    var fb = 0.6 * g.fck, Areq = g.P * 1e3 / fb, Lb = up(Math.max(P.H + 150, Math.sqrt(Areq)), 10), Bb = up(Math.max(P.W + 150, Areq / Lb), 10);
    var w = g.P * 1e3 / (Lb * Bb), aa = (Lb - P.H) / 2, bb = (Bb - P.W) / 2;
    var tb = plateT(Math.max(Math.sqrt(2.5 * w * Math.max(aa * aa - 0.3 * bb * bb, 0) * GM0 / fy), c.tf + 2, 12));
    var base = { L: Lb, B: Bb, t: tb, w: w, bolts: 4, d: g.P > 1500 ? 24 : 20, cap: { L: Lb - 50, B: Bb - 50, t: plateT(Math.max(tb * 0.75, 12)) } };
    out.stages.push({ n: 9, title: 'Base & cap plates', clause: 'cl 7.4.1, 7.4.3', rows: [['Bearing 0.6 fck', fb.toFixed(1) + ' MPa → area ≥ ' + (Areq / 1e4).toFixed(0) + ' cm²'], ['Base plate', Lb + ' × ' + Bb + ' × ' + tb + ' mm'],
      ['ts = √(2.5 w (a² − 0.3 b²) γm0/fy)', '≥ ' + Math.sqrt(2.5 * w * Math.max(aa * aa - 0.3 * bb * bb, 0) * GM0 / fy).toFixed(1) + ' mm'], ['Anchor bolts', '4 × M' + base.d + ' Gr 4.6'], ['Cap plate', base.cap.L + ' × ' + base.cap.B + ' × ' + base.cap.t + ' mm']],
      checks: [{ name: 'Bearing pressure ≤ 0.6 fck', clause: 'cl 7.4.1', demand: w, capacity: fb, ratio: w / fb }] });
    out.lace = lace; out.batt = batt; out.base = base; out.Vt = Vt; out.lam = lam; out.Pd = Pd; out.fcd = fcd;
    out.stages.forEach(function (st) { st.util = (st.checks || []).reduce(function (m, k) { return Math.max(m, k.ratio); }, 0); });
    out.util = out.stages.reduce(function (m, st) { return Math.max(m, st.util); }, 0);
    out.allPass = out.util <= 1;
    // ---- BOM ----
    var bom = [];
    function addRow(mark, desc, profile, qty, L, B, unit) { bom.push({ mark: mark, desc: desc, profile: profile, qty: qty, L: Math.round(L), B: B ? Math.round(B) : '', unit: unit, wt: unit * qty }); }
    var Lc = g.L - base.t - base.cap.t;
    addRow('M1', single ? 'Column shaft' : 'Main component', c.name, P.n, Lc, '', c.w * Lc / 1000);
    if (lace) {
      addRow('LA1', 'Lacing angle', lace.sec.name, lace.n, lace.cut, '', lace.sec.w * lace.cut / 1000);
      var ntie = 2 * planes * (g.type === 'ANG4' ? 2 : 1) / 2;
      addRow('TP1', 'End tie plate', 'PL' + lace.tie.T, ntie * 2, lace.tie.D, lace.tie.W, lace.tie.D * lace.tie.W * lace.tie.T * 7.85e-6);
    }
    if (batt) {
      addRow('BT1', 'Intermediate batten', 'PL' + batt.t, (batt.n - 2) * planes, batt.d, batt.w, batt.d * batt.w * batt.t * 7.85e-6);
      addRow('BT2', 'End batten', 'PL' + batt.t, 2 * planes, batt.dEnd, batt.w, batt.dEnd * batt.w * batt.t * 7.85e-6);
    }
    addRow('BP1', 'Base plate (4 holes ' + (base.d + 6) + ' φ)', 'PL' + base.t, 1, base.L, base.B, base.L * base.B * base.t * 7.85e-6);
    addRow('CP1', 'Cap plate', 'PL' + base.cap.t, 1, base.cap.L, base.cap.B, base.cap.L * base.cap.B * base.cap.t * 7.85e-6);
    out.bom = bom; out.Lc = Lc;
    var steel = bom.reduce(function (s2, r) { return s2 + r.wt; }, 0);
    out.summary = { steel: steel, total: steel * g.qty, perM: steel / (g.L / 1000), util: out.util };
    return out;
  }

  /** auto-size: lightest component (and lacing) that passes */
  function optimize(raw) {
    var g = merge(raw), o = Object.assign({}, raw || {}), fam = g.type === 'ANG4' ? 'ISA' : (g.type === 'CH_BB' || g.type === 'CH_FF') ? 'ISMC' : g.type === 'I_TWIN' ? 'ISMB' : (S.get(g.section) || {}).family || 'ISHB';
    var list = S.LIB.filter(function (s) { return s.family === fam && (fam !== 'ISA' || s.b >= 50); }).sort(function (a, b) { return a.w - b.w; });
    var lacs = S.LIB.filter(function (s) { return s.family === 'ISA' && s.b >= 35; }).sort(function (a, b) { return a.w - b.w; });
    var best = null;
    for (var i = 0; i < list.length && !best; i++) {
      o.section = list[i].name;
      for (var j = 0; j < (g.system === 'BATTEN' || g.type === 'SINGLE' ? 1 : lacs.length); j++) {
        if (g.system !== 'BATTEN' && g.type !== 'SINGLE') o.lacing = lacs[j].name;
        var r; try { r = run(o); } catch (e) { r = null; }
        if (r && r.allPass) { best = { inp: Object.assign({}, o), res: r }; break; }
      }
    }
    return best || { inp: o, res: run(o) };
  }

  var SAMPLES = {
    '2 × ISMC 250 back-to-back, single lacing, 6 m, 900 kN': { type: 'CH_BB', system: 'LACE_S', section: 'ISMC 250', L: 6000, ends: 'PP', P: 900, lacing: 'ISA 45x45x5', theta: 45 },
    '2 × ISMC 300 face-to-face, battened, 7 m, 1100 kN': { type: 'CH_FF', system: 'BATTEN', section: 'ISMC 300', L: 7000, ends: 'PP', P: 1100 },
    '2 × ISMB 300 twin, double lacing, 9 m, 1600 kN': { type: 'I_TWIN', system: 'LACE_D', section: 'ISMB 300', L: 9000, ends: 'FP', P: 1600, lacing: 'ISA 50x50x6', theta: 50 },
    '4 × ISA 100x100x10 box, single lacing, 8 m, 1200 kN': { type: 'ANG4', system: 'LACE_S', section: 'ISA 100x100x10', L: 8000, ends: 'PP', P: 1200, lacing: 'ISA 45x45x5', theta: 45 },
    'Single ISHB 350, 5 m, 1000 kN + 40 kNm': { type: 'SINGLE', system: 'LACE_S', section: 'ISHB 350', L: 5000, ends: 'FP', P: 1000, Mx: 40 }
  };

  var api = { run: run, optimize: optimize, props: props, TYPES: TYPES, SYSTEMS: SYSTEMS, ENDS: ENDS, DEFAULTS: DEFAULTS, SAMPLES: SAMPLES, merge: merge };
  if (node) module.exports = api; else root.Column = api;
})(this);
