/* IS 800:2007 limit-state member checks (N, mm units).
 * Clause references are to IS 800:2007 unless noted.
 */
(function (root) {
  'use strict';
  var S = (typeof module !== 'undefined' && module.exports) ? require('./sections.js') : root.Sections;
  var E = 200000, GM0 = 1.10, GM1 = 1.25;

  function epsOf(fy) { return Math.sqrt(250 / fy); }

  /** Section classification, Table 2 (flange outstand & web in bending) */
  function classify(s, fy) {
    var e = epsOf(fy);
    if (s.type === 'I' || s.type === 'C') {
      var bt = (s.type === 'I' ? (s.b - s.tw) / 2 : s.b) / s.tf, dt = (s.h - 2 * s.tf) / s.tw;
      var f = s.welded ? (bt <= 8.4 * e ? 1 : bt <= 9.4 * e ? 2 : bt <= 13.6 * e ? 3 : 4) :
        (bt <= 9.4 * e ? 1 : bt <= 10.5 * e ? 2 : bt <= 15.7 * e ? 3 : 4);
      var w = dt <= 84 * e ? 1 : dt <= 105 * e ? 2 : dt <= 126 * e ? 3 : 4;
      return ['', 'Plastic', 'Compact', 'Semi-compact', 'Slender'][Math.max(f, w)];
    }
    if (s.type === 'HOLLOW') {
      if (s.family === 'CHS') { var dtc = s.h / s.t; return dtc <= 42 * e * e ? 'Plastic' : dtc <= 52 * e * e ? 'Compact' : dtc <= 146 * e * e ? 'Semi-compact' : 'Slender'; }
      var r = (Math.max(s.h, s.b) - 3 * s.t) / s.t;
      return r <= 29.3 * e ? 'Plastic' : r <= 33.5 * e ? 'Compact' : r <= 42 * e ? 'Semi-compact' : 'Slender';
    }
    if (s.type === 'CF') return 'Semi-compact';
    return 'Semi-compact';
  }

  /** Imperfection factor α for column buckling, Table 7 & 10 */
  function alphaOf(s, axis) {
    if (s.type === 'I' && s.welded) return axis === 'z' ? 0.34 : 0.49; // welded I, Table 10
    if (s.type === 'I') {
      if (s.h / s.b > 1.2) return axis === 'z' ? 0.21 : 0.34;
      return axis === 'z' ? 0.34 : 0.49;
    }
    if (s.type === 'HOLLOW') return 0.34; // IS 4923 cold-formed hollow – class b
    return 0.49; // channels, angles, CF, rods – class c
  }

  /** Design compressive stress fcd, cl 7.1.2.1 */
  function fcd(fy, KL, r, alpha) {
    if (KL <= 0) return fy / GM0;
    var lam = KL / r, fcc = Math.PI * Math.PI * E / (lam * lam);
    var lb = Math.sqrt(fy / fcc);
    var phi = 0.5 * (1 + alpha * (lb - 0.2) + lb * lb);
    var f = (fy / GM0) / (phi + Math.sqrt(phi * phi - lb * lb));
    return { fcd: Math.min(f, fy / GM0), lambda: lb, slender: lam };
  }

  /** Design bending strength with LTB, cl 8.2.1 / 8.2.2 and Annex E */
  function bending(s, fy, LLT, cls, restrained) {
    var bb = (cls === 'Plastic' || cls === 'Compact') ? 1.0 : s.Zez / s.Zpz;
    var Zp = s.Zpz;
    var Mcap = Math.min(bb * Zp * fy / GM0, 1.2 * s.Zez * fy / GM0);
    if (restrained || s.closed || !LLT || s.type === 'ROD' || s.type === 'L') {
      return { Md: Mcap, chi: 1, lamLT: 0, Mcr: Infinity, betab: bb };
    }
    var hf = s.h - s.tf, ry = s.ry;
    var Mcr = Math.PI * Math.PI * E * s.Iy * hf / (2 * LLT * LLT) *
      Math.sqrt(1 + (1 / 20) * Math.pow((LLT / ry) / (hf / s.tf), 2));
    var lamLT = Math.sqrt(bb * Zp * fy / Mcr);
    if (lamLT <= 0.4) return { Md: Mcap, chi: 1, lamLT: lamLT, Mcr: Mcr, betab: bb };
    var aLT = s.rolled ? 0.21 : 0.49;
    var phi = 0.5 * (1 + aLT * (lamLT - 0.2) + lamLT * lamLT);
    var chi = Math.min(1, 1 / (phi + Math.sqrt(phi * phi - lamLT * lamLT)));
    return { Md: Math.min(bb * Zp * chi * fy / GM0, Mcap), chi: chi, lamLT: lamLT, Mcr: Mcr, betab: bb };
  }

  function shearArea(s) {
    if (s.type === 'I' || s.type === 'C' || s.type === 'CF') return s.h * s.tw;
    if (s.type === 'HOLLOW') return s.family === 'CHS' ? 2 * s.A / Math.PI : s.A * s.h / (s.b + s.h);
    return s.A / 2;
  }

  /** Shear capacity incl. simple post-critical web buckling (cl 8.4.2.2 a), no intermediate stiffeners */
  function shearCap(s, fy) {
    var Av = shearArea(s);
    if (s.type !== 'I') return { Vd: Av * fy / (Math.sqrt(3) * GM0), buckling: false };
    var d = s.h - 2 * s.tf, dtw = d / s.tw, e = epsOf(fy);
    if (dtw <= 67 * e) return { Vd: Av * fy / (Math.sqrt(3) * GM0), buckling: false, dtw: dtw };
    var kv = 5.35, tcr = kv * Math.PI * Math.PI * E / (12 * (1 - 0.09) * dtw * dtw);
    var lw = Math.sqrt(fy / (Math.sqrt(3) * tcr));
    var tb = lw <= 0.8 ? fy / Math.sqrt(3) : lw < 1.2 ? (1 - 0.8 * (lw - 0.8)) * fy / Math.sqrt(3) : fy / (Math.sqrt(3) * lw * lw);
    return { Vd: d * s.tw * tb / GM0, buckling: true, dtw: dtw, tb: tb };
  }

  /** Truss member: axial (+ local bending in top chord), cl 6, 7.1, 7.5 */
  function trussMember(s, grade, F, L) {
    // F = {C: max compression kN (>=0), T: max tension kN (>=0), M: local moment kNm}
    // L = {L (mm), KLz, KLy, slC, slT, nb (bolts), wind (compression only from wind)}
    var fy = S.fyOf(grade, s.tf), fu = S.fuOf(grade), checks = [];
    if (F.T > 0) {
      var tr = tensionMember(s.type === '2L' ? s.single : s, grade, F.T / (s.type === '2L' ? 2 : 1), L.L, { n: L.nb || 2, d0: 18, p: 50 });
      tr.checks.forEach(function (c) { if (c.name.indexOf('Slenderness') < 0) { if (s.type === '2L' && c.unit === 'kN') { c.demand *= 2; c.capacity *= 2; } checks.push(c); } });
    }
    var lam = Math.max(L.KLz / s.rz, L.KLy / s.ry);
    if (F.C > 0) {
      var f, note;
      if (s.type === 'L') { // cl 7.5.1.2 single angle loaded through one leg
        var eps = epsOf(fy), base = eps * Math.PI * Math.sqrt(E / 250);
        var lvv = (L.L / s.rmin) / base, lph = (2 * s.b) / (2 * s.t) / base;
        var k = (L.nb || 2) >= 2 ? [0.20, 0.35, 20] : [0.75, 0.35, 20];
        var le = Math.sqrt(k[0] + k[1] * lvv * lvv + k[2] * lph * lph);
        var phi = 0.5 * (1 + 0.49 * (le - 0.2) + le * le);
        f = Math.min((fy / GM0) / (phi + Math.sqrt(phi * phi - le * le)), fy / GM0);
        note = 'λe=' + le.toFixed(2) + ' (cl 7.5.1.2)'; lam = L.L / s.rmin;
      } else {
        var a = alphaOf(s, 'z'), cz = fcd(fy, L.KLz, s.rz, a), cy = fcd(fy, L.KLy, s.ry, alphaOf(s, 'y'));
        f = Math.min(cz.fcd, cy.fcd); note = 'fcd=' + f.toFixed(1) + ' MPa';
      }
      var Pd = s.A * f / 1e3;
      checks.push(chk('Compression', s.type === 'L' ? 'cl 7.5.1.2' : (s.type === '2L' ? 'cl 7.5.2 / 7.1.2' : 'cl 7.1.2'), F.C, Pd, 'kN', note));
      if (F.M > 0) {
        var Md = Math.min(s.Zez * fy / GM0, 1.2 * s.Zez * fy / GM0) / 1e6;
        checks.push(chk('Local bending (purlin between nodes)', 'cl 8.2.1', F.M, Md, 'kNm'));
        checks.push({ name: 'Axial + bending', clause: 'cl 9.3.2.2', ratio: F.C / Pd + F.M / Md, demand: null, capacity: null, unit: '', note: 'P/Pd + M/Md' });
      }
      checks.push(chk('Slenderness KL/r', 'cl 3.8 Table 3', lam, L.wind ? 250 : 180, '', L.wind ? 'compression from wind/EQ only' : ''));
    } else {
      checks.push(chk('Slenderness L/r', 'cl 3.8 Table 3', lam, 350, ''));
    }
    var util = checks.reduce(function (x, c) { return Math.max(x, c.ratio); }, 0);
    return { cls: s.type === '2L' ? 'Double angle' : s.type === 'L' ? 'Single angle' : classify(s, fy), fy: fy, fu: fu, checks: checks, util: util };
  }

  function chk(name, clause, demand, capacity, unit, extra) {
    var ratio = capacity > 0 ? Math.abs(demand) / capacity : (Math.abs(demand) > 0 ? 99 : 0);
    return { name: name, clause: clause, demand: demand, capacity: capacity, unit: unit || '', ratio: ratio, note: extra || '' };
  }

  /**
   * Beam-column check for one set of forces.
   * F = {N (kN, +tension), Mz (kNm), My (kNm), Vz (kN)}
   * L = {KLz, KLy, LLT (mm), restrained (bool), slLimit}
   */
  function beamColumn(s, grade, F, L) {
    var fy = S.fyOf(grade, s.tf), fu = S.fuOf(grade);
    var cls = classify(s, fy);
    var checks = [];
    var Nn = F.N * 1e3, Mz = Math.abs(F.Mz) * 1e6, My = Math.abs(F.My || 0) * 1e6, V = Math.abs(F.V || 0) * 1e3;
    var bend = bending(s, fy, L.LLT, cls, L.restrained);
    var Mdz = bend.Md;
    var MdzSec = Math.min(bend.betab * s.Zpz * fy / GM0, 1.2 * s.Zez * fy / GM0);
    var Mdy = Math.min((bend.betab === 1 ? s.Zpy : s.Zey) * fy / GM0, 1.2 * s.Zey * fy / GM0);
    var sv = shearCap(s, fy), Vd = sv.Vd;
    checks.push(chk('Shear' + (sv.buckling ? ' (web buckling)' : ''), sv.buckling ? 'cl 8.4.2.2(a)' : 'cl 8.4', V / 1e3, Vd / 1e3, 'kN', (sv.buckling ? 'd/tw=' + sv.dtw.toFixed(0) + ', τb=' + sv.tb.toFixed(0) + ' MPa. ' : '') + (V > 0.6 * Vd ? 'High shear – moment capacity reduced per cl 9.2' : '')));
    if (V > 0.6 * Vd) { var beta = Math.pow(2 * V / Vd - 1, 2); MdzSec = MdzSec * (1 - beta); Mdz = Math.min(Mdz, MdzSec); }
    var az = alphaOf(s, 'z'), ay = alphaOf(s, 'y');
    var cz = fcd(fy, L.KLz, s.rz, az), cy = fcd(fy, L.KLy, s.ry, ay);
    var Pdz = s.A * cz.fcd, Pdy = s.A * cy.fcd, Pd = Math.min(Pdz, Pdy);
    var lamMax = Math.max(L.KLz / s.rz, L.KLy / s.ry);
    if (Nn < 0) { // compression
      var P = -Nn;
      checks.push(chk('Compression', 'cl 7.1.2', P / 1e3, Pd / 1e3, 'kN', 'fcd=' + Math.min(cz.fcd, cy.fcd).toFixed(1) + ' MPa'));
      checks.push(chk('Slenderness KL/r', 'cl 3.8 Table 3', lamMax, L.slLimit || 180, ''));
      checks.push(chk('Bending Mz (LTB)', 'cl 8.2.2', Mz / 1e6, Mdz / 1e6, 'kNm', 'χLT=' + bend.chi.toFixed(3) + ', λLT=' + bend.lamLT.toFixed(2)));
      if (My > 0) checks.push(chk('Bending My', 'cl 8.2.1', My / 1e6, Mdy / 1e6, 'kNm'));
      var Nd = s.A * fy / GM0;
      checks.push({ name: 'Section strength N+M', clause: 'cl 9.3.1.1', ratio: P / Nd + Mz / MdzSec + My / Mdy, unit: '', demand: null, capacity: null, note: 'P/Nd + Mz/Mdz + My/Mdy' });
      var nz = P / Pdz, ny = P / Pdy, Cm = 0.9, CmLT = 0.9;
      var kz = Math.min(1 + (cz.lambda - 0.2) * nz, 1 + 0.8 * nz);
      var ky = Math.min(1 + (cy.lambda - 0.2) * ny, 1 + 0.8 * ny);
      var kLT = Math.max(1 - 0.1 * bend.lamLT * ny / (CmLT - 0.25), 1 - 0.1 * ny / (CmLT - 0.25));
      var i1 = P / Pdy + ky * Cm * My / Mdy + kLT * Mz / Mdz;
      var i2 = P / Pdz + 0.6 * ky * Cm * My / Mdy + kz * Cm * Mz / Mdz;
      checks.push({ name: 'Member buckling (y)', clause: 'cl 9.3.2.2 (a)', ratio: i1, demand: null, capacity: null, unit: '', note: 'P/Pdy + ky·Cmy·My/Mdy + KLT·Mz/Mdz' });
      checks.push({ name: 'Member buckling (z)', clause: 'cl 9.3.2.2 (b)', ratio: i2, demand: null, capacity: null, unit: '', note: 'P/Pdz + 0.6ky·Cmy·My/Mdy + kz·Cmz·Mz/Mdz' });
    } else {
      var Td = s.A * fy / GM0;
      checks.push(chk('Tension yielding', 'cl 6.2', Nn / 1e3, Td / 1e3, 'kN'));
      checks.push(chk('Bending Mz (LTB)', 'cl 8.2.2', Mz / 1e6, Mdz / 1e6, 'kNm', 'χLT=' + bend.chi.toFixed(3)));
      if (My > 0) checks.push(chk('Bending My', 'cl 8.2.1', My / 1e6, Mdy / 1e6, 'kNm'));
      checks.push({ name: 'Section strength T+M', clause: 'cl 9.3.1.1', ratio: Nn / Td + Mz / MdzSec + My / Mdy, unit: '', demand: null, capacity: null, note: 'T/Td + Mz/Mdz + My/Mdy' });
      if (L.slLimit) checks.push(chk('Slenderness KL/r', 'cl 3.8 Table 3', lamMax, L.slLimit, ''));
    }
    if (My > 0) checks.push({ name: 'Biaxial bending', clause: 'cl 9.3.1.1', ratio: Mz / Mdz + My / Mdy, demand: null, capacity: null, unit: '', note: 'Mz/Mdz + My/Mdy' });
    var util = checks.reduce(function (a, c) { return Math.max(a, c.ratio); }, 0);
    return { cls: cls, fy: fy, fu: fu, checks: checks, util: util, slenderWarn: cls === 'Slender' };
  }

  /** Tension-only member (rod / angle bracing), cl 6 */
  function tensionMember(s, grade, T, Lmm, conn) {
    var fy = S.fyOf(grade, s.tf), fu = S.fuOf(grade);
    var checks = [], Tn = T * 1e3;
    var Tdg = s.A * fy / GM0;
    checks.push(chk('Gross-section yielding', 'cl 6.2', T, Tdg / 1e3, 'kN'));
    if (s.type === 'ROD') {
      var An = 0.78 * s.A;
      checks.push(chk('Net-section rupture (threads)', 'cl 6.3.1', T, 0.9 * An * fu / GM1 / 1e3, 'kN', 'An = 0.78 Ag'));
    } else if (s.type === 'L') {
      var d0 = (conn && conn.d0) || 18, n = (conn && conn.n) || 2, p = (conn && conn.p) || 50;
      var Anc = (s.b - s.t / 2 - d0) * s.t, Ago = (s.b - s.t / 2) * s.t;
      var w = s.b, bs = w + s.b * 0.55 - s.t, Lc = Math.max((n - 1) * p, p);
      var beta = 1.4 - 0.076 * (w / s.t) * (fy / fu) * (bs / Lc);
      beta = Math.max(0.7, Math.min(beta, fu * GM0 / (fy * GM1)));
      var Tdn = 0.9 * Anc * fu / GM1 + beta * Ago * fy / GM0;
      checks.push(chk('Net-section rupture', 'cl 6.3.3', T, Tdn / 1e3, 'kN', 'β=' + beta.toFixed(2)));
      checks.push(chk('Slenderness L/r (reversal)', 'cl 3.8 Table 3', Lmm / s.rmin, 350, ''));
    } else {
      checks.push(chk('Slenderness L/r', 'cl 3.8 Table 3', Lmm / s.rmin, 400, ''));
    }
    var util = checks.reduce(function (a, c) { return Math.max(a, c.ratio); }, 0);
    return { cls: '-', fy: fy, fu: fu, checks: checks, util: util };
  }

  /** Compression strut, cl 7 */
  function strut(s, grade, P, Lmm, slLimit) {
    var fy = S.fyOf(grade, s.tf);
    var a = alphaOf(s, 'y'), r = s.rmin;
    var c = fcd(fy, Lmm, r, a);
    var Pd = s.A * c.fcd;
    var checks = [chk('Compression', 'cl 7.1.2', P, Pd / 1e3, 'kN', 'fcd=' + c.fcd.toFixed(1) + ' MPa'),
      chk('Slenderness KL/r', 'cl 3.8 Table 3', Lmm / r, slLimit || 250, '')];
    var util = checks.reduce(function (x, k) { return Math.max(x, k.ratio); }, 0);
    return { cls: classify(s, fy), fy: fy, checks: checks, util: util };
  }

  /** Flexural member under biaxial bending (purlins, girts) */
  function flexural(s, grade, cases, L, defl) {
    var fy = S.fyOf(grade, s.tf), cls = classify(s, fy);
    var res = [], worst = null;
    cases.forEach(function (c) {
      var bend = bending(s, fy, c.LLT, cls, c.restrained);
      var bb = bend.betab;
      var Mdy = Math.min((bb === 1 ? s.Zpy : s.Zey) * fy / GM0, 1.2 * s.Zey * fy / GM0);
      var Vd = shearArea(s) * fy / (Math.sqrt(3) * GM0);
      var checks = [
        chk('Bending Mz', c.restrained ? 'cl 8.2.1 (restrained)' : 'cl 8.2.2 (LTB)', c.Mz, bend.Md / 1e6, 'kNm', c.restrained ? 'Compression flange restrained by sheeting' : 'LLT=' + (c.LLT / 1000).toFixed(2) + ' m, χLT=' + bend.chi.toFixed(3)),
        chk('Bending My', 'cl 8.2.1', c.My, Mdy / 1e6, 'kNm'),
        { name: 'Biaxial interaction', clause: 'cl 9.3.1.1', ratio: Math.abs(c.Mz) * 1e6 / bend.Md + Math.abs(c.My) * 1e6 / Mdy, demand: null, capacity: null, unit: '', note: 'Mz/Mdz + My/Mdy ≤ 1.0' },
        chk('Shear', 'cl 8.4', c.V, Vd / 1e3, 'kN')
      ];
      var u = checks.reduce(function (a, k) { return Math.max(a, k.ratio); }, 0);
      var r = { combo: c.name, checks: checks, util: u };
      res.push(r);
      if (!worst || u > worst.util) worst = r;
    });
    var checks = worst.checks.slice();
    if (defl) {
      var d = defl.coef * defl.w * Math.pow(defl.L, 4) / (E * s.Iz); // w N/mm, L mm
      checks.push(chk('Deflection (' + defl.label + ')', 'cl 5.6.1 Table 6', d, defl.L / defl.limit, 'mm', 'span/' + defl.limit));
    }
    var util = checks.reduce(function (a, k) { return Math.max(a, k.ratio); }, 0);
    return { cls: cls, fy: fy, checks: checks, util: util, governing: worst.combo, all: res, slenderWarn: cls === 'Slender' };
  }

  var api = { classify: classify, fcd: fcd, bending: bending, beamColumn: beamColumn, tensionMember: tensionMember,
    strut: strut, flexural: flexural, shearArea: shearArea, shearCap: shearCap, trussMember: trussMember, E: E, GM0: GM0, GM1: GM1 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Design = api;
})(this);
