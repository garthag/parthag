/* Section handbook – SP 6 (1/2/3) style tables computed to IS 800:2007.
 *   SP 6(1) → section dimensions & properties (IS 808 / IS 12778 / IS 4923 / IS 1161 / IS 811)
 *   SP 6(2) → beams: moment & shear capacity, safe uniformly distributed loads vs span
 *   SP 6(3) → columns & struts: axial capacity vs effective length
 * Two methods:
 *   LSM – limit state (IS 800 Sections 6–9; γm0 = 1.10), factored capacities
 *   WSM – working stress / permissible stress (IS 800:2007 Section 11):
 *         σat = 0.6 fy, σac = 0.6 fcd (γm0 = 1), σbc = 0.66 fy (plastic/compact, restrained)
 *         or 0.6 fy, LTB 0.6 fbd (γm0 = 1), τva = 0.4 fy – service-load capacities
 * Units: N, mm internally; results in kN, kNm, kN/m.
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var S = node ? require('./sections.js') : root.Sections;
  var DS = node ? require('./design.js') : root.Design;
  var E = 2e5, GM0 = 1.10;
  var KLS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 12];
  var SPANS = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 9, 10, 12];

  function alpha(s, axis) {
    if (s.type === 'I' && s.welded) return axis === 'z' ? 0.34 : 0.49;
    if (s.type === 'I') return s.h / s.b > 1.2 ? (axis === 'z' ? 0.21 : 0.34) : (axis === 'z' ? 0.34 : 0.49);
    if (s.type === 'HOLLOW') return s.family === 'CHS' ? 0.21 : 0.34;
    return 0.49;
  }
  function chi(fy, lam, a) { if (lam <= 0) return 1; var fcc = Math.PI * Math.PI * E / (lam * lam), lb = Math.sqrt(fy / fcc), ph = 0.5 * (1 + a * (lb - 0.2) + lb * lb); return Math.min(1, 1 / (ph + Math.sqrt(ph * ph - lb * lb))); }
  function radii(s) {
    if (s.type === 'L') return { z: s.rz, y: s.ry, v: s.rmin };
    if (s.type === '2L') return { z: s.rz, y: s.ry };
    return { z: s.rz, y: s.ry };
  }
  function isBeam(s) { return s.type === 'I' || s.type === 'C' || s.type === 'CF' || (s.type === 'HOLLOW'); }

  /**
   * capacity(section, grade, method) → full SP-6-style table set
   */
  function capacity(s, grade, method) {
    var wsm = method === 'WSM', fy = S.fyOf(grade || 'E250', Math.max(s.tf || s.t || 0, s.tw || 0)), fu = S.fuOf(grade || 'E250');
    var cls = DS.classify(s, fy), rr = radii(s), Av = DS.shearArea(s), out = { s: s, fy: fy, fu: fu, cls: cls, method: wsm ? 'WSM' : 'LSM', grade: grade };
    var plasticOK = cls === 'Plastic' || cls === 'Compact';
    // tension (gross yielding; rupture/block shear depend on the connection)
    out.T = wsm ? 0.6 * fy * s.A / 1e3 : s.A * fy / GM0 / 1e3;
    // shear
    out.V = isBeam(s) || s.type === 'L' ? (wsm ? 0.4 * fy * Av / 1e3 : DS.shearCap(s, fy).Vd / 1e3) : null;
    // bending, laterally restrained
    if (s.type !== 'ROD') {
      var Zz = plasticOK && !wsm ? s.Zpz : s.Zez, Zy = plasticOK && !wsm ? (s.Zpy || s.Zey) : s.Zey;
      if (wsm) { var fb = plasticOK ? 0.66 * fy : 0.6 * fy; out.Mz = fb * s.Zez / 1e6; out.My = fb * s.Zey / 1e6; }
      else { out.Mz = Math.min(Zz * fy / GM0, 1.2 * s.Zez * fy / GM0) / 1e6; out.My = Math.min(Zy * fy / GM0, 1.2 * s.Zey * fy / GM0) / 1e6; if (s.coldFormed) { out.Mz = s.Zez * fy / GM0 / 1e6; out.My = s.Zey * fy / GM0 / 1e6; } }
    }
    // axial compression vs effective length (minor axis governs; both shown)
    var axes = s.type === 'L' ? [['v', rr.v, 0.49], ['z', rr.z, 0.49]] : [['z', rr.z, alpha(s, 'z')], ['y', rr.y, alpha(s, 'y')]];
    out.P = KLS.map(function (KL) {
      var row = { KL: KL };
      axes.forEach(function (ax) { var lam = KL * 1000 / ax[1], c = chi(fy, lam, ax[2]); row[ax[0]] = lam > 250 ? null : (wsm ? 0.6 * c * fy * s.A : c * fy / GM0 * s.A) / 1e3; row['lam' + ax[0]] = lam; });
      return row;
    });
    out.axes = axes.map(function (a) { return a[0]; });
    // bending with LTB vs unbraced length (I and channel sections)
    if (s.type === 'I' || s.type === 'C') {
      out.MLT = KLS.map(function (L) {
        var b = DS.bending(s, fy, L * 1000, cls, false), c = b.chi === undefined ? 1 : b.chi;
        var M = wsm ? 0.6 * c * fy * s.Zez / 1e6 : b.Md / 1e6;
        if (wsm && c >= 1) M = out.Mz;
        return { L: L, M: Math.min(M, out.Mz), chi: c, lamLT: b.lamLT };
      });
    }
    // safe service UDL (kN/m) on simply supported span: restrained / unrestrained, deflection span/300
    if (s.type === 'I' || s.type === 'C' || s.type === 'HOLLOW' || s.type === 'CF') {
      out.UDL = SPANS.map(function (L) {
        var Lm = L * 1000, sw = s.w * 9.81e-3; // kN/m self weight
        var fac = wsm ? 1 : 1.5; // LSM capacities are factored → divide by γf 1.5 for service load
        var wM = 8 * out.Mz / (L * L) / fac, wV = out.V ? 2 * out.V / L / fac : Infinity;
        var Mlt = s.type === 'I' || s.type === 'C' ? (wsm ? 0.6 * chi_lt(s, fy, cls, Lm) * fy * s.Zez / 1e6 : DS.bending(s, fy, Lm, cls, false).Md / 1e6) : out.Mz;
        var wLT = 8 * Math.min(Mlt, out.Mz) / (L * L) / fac;
        var wD = 384 * E * s.Iz * (Lm / 300) / (5 * Math.pow(Lm, 4)); // N/mm = kN/m
        var r = { L: L, restrained: Math.max(0, Math.min(wM, wV) - sw), unrestrained: Math.max(0, Math.min(wLT, wV) - sw), defl: wD, gov: '' };
        r.safe = Math.min(r.restrained, wD); r.gov = r.safe === wD ? 'δ' : (wV < wM ? 'V' : 'M');
        return r;
      });
    }
    return out;
  }
  function chi_lt(s, fy, cls, L) { var b = DS.bending(s, fy, L, cls, false); return b.chi === undefined ? 1 : b.chi; }

  /** property rows (SP 6(1) layout) */
  function props(s) {
    var R = [];
    function p(l, v, u, d) { if (v === undefined || v === null || isNaN(v)) return; R.push([l, (+v).toFixed(d === undefined ? 1 : d), u]); }
    p('Mass per metre', s.w, 'kg/m', 1); p('Sectional area A', s.A / 100, 'cm²', 2);
    p('Depth h', s.h, 'mm'); p('Flange width b', s.b, 'mm'); if (s.type !== 'L' && s.type !== 'HOLLOW' && s.type !== 'ROD') { p('Flange thickness tf', s.tf, 'mm'); p('Web thickness tw', s.tw, 'mm'); } else if (s.t) p('Thickness t', s.t, 'mm');
    if (s.lip) p('Lip', s.lip, 'mm');
    p('Moment of inertia Iz (major)', s.Iz / 1e4, 'cm⁴'); p('Moment of inertia Iy (minor)', s.Iy / 1e4, 'cm⁴');
    if (s.Iu) { p('Iu (principal max)', s.Iu / 1e4, 'cm⁴'); p('Iv (principal min)', s.Iv / 1e4, 'cm⁴'); }
    p('Radius of gyration rz', s.rz / 10, 'cm', 2); p('Radius of gyration ry', s.ry / 10, 'cm', 2);
    if (s.type === 'L') p('Radius of gyration rv (min)', s.rmin / 10, 'cm', 2);
    p('Elastic modulus Zez', s.Zez / 1e3, 'cm³'); p('Elastic modulus Zey', s.Zey / 1e3, 'cm³');
    p('Plastic modulus Zpz', s.Zpz / 1e3, 'cm³'); p('Plastic modulus Zpy', s.Zpy / 1e3, 'cm³');
    if (s.cy !== undefined && s.type !== '2L') p(s.type === 'C' ? 'Centroid cy (from web back)' : 'Centroid c (from heel)', s.cy / 10, 'cm', 2);
    if (s.cx !== undefined) p('Centroid cx (short leg)', s.cx / 10, 'cm', 2);
    if (s.tanAlpha !== undefined) p('tan α (principal axis)', Math.abs(s.tanAlpha), '', 3);
    p('Torsion constant It', s.It / 1e4, 'cm⁴', 2); if (s.Iw) p('Warping constant Iw', s.Iw / 1e12, 'dm⁶', 3);
    p('Surface area (painting)', s.perim / 1000, 'm²/m', 3);
    return R;
  }

  var SP6 = [
    ['SP 6 (1):1964', 'Handbook for structural engineers – Structural steel sections', 'Section dimensions and properties (built into this tab from IS 808:2021, IS 12778, IS 4923, IS 1161, IS 811). Old SP 6(1) designations (e.g. ISMB, ISLB, ISJB, ISMC, ISLC, ISJC, ISA) are retained by IS 808.'],
    ['SP 6 (2):1962', 'Steel beams and plate girders', 'Beam capacity and safe-load tables in this tab, recomputed to IS 800:2007 (LSM and Section 11 permissible stresses) instead of the old IS 800:1962 stresses.'],
    ['SP 6 (3):1962', 'Steel columns and struts', 'Axial capacity vs effective length tables in this tab, recomputed with IS 800:2007 buckling curves (cl 7.1.2, Tables 7–10).'],
    ['SP 6 (4):1969', 'Use of high-strength friction-grip bolts', 'HSFG bolt notes; bolt design to IS 800:2007 cl 10.4 with IS 4000 / IS 3757.'],
    ['SP 6 (5):1980', 'Cold-formed light-gauge steel structures', 'Z / C purlins checked on elastic properties (IS 801 / IS 811).'],
    ['SP 6 (6):1972', 'Application of plastic theory in design of steel structures', 'Plastic moduli Zp tabulated; plastic / compact classification per IS 800:2007 Table 2.'],
    ['SP 6 (7):1972', 'Simple welded girders', 'Built-up (BU) welded sections for PEB and girders; welds to IS 800:2007 cl 10.5.']
  ];
  var CHANGES = [
    'Design method: SP 6 tables used working stresses of IS 800:1962/1984. IS 800:2007 is limit-state design (Section 11 keeps a working-stress option). Both are shown here, LSM governs for new design.',
    'Column buckling: one Merchant–Rankine curve (IS 800:1984) replaced by four buckling curves a, b, c, d with imperfection factors 0.21 / 0.34 / 0.49 / 0.76 (IS 800:2007 Tables 7, 10).',
    'Bending: lateral-torsional buckling by Mcr and χLT (Annex E) instead of the old σbc tables; section classification (plastic / compact / semi-compact / slender, Table 2) added.',
    'Shear: τ = 0.4 fy (WSM) → Vd = Av fy / (√3 γm0) with web-buckling check when d/tw > 67ε (cl 8.4).',
    'Steel: IS 226 / IS 2062:1984 grades replaced by IS 2062:2011 E250 … E450 (fy reduces with thickness: ≤20 mm, 20–40, > 40).',
    'Sections: IS 808:2021 retains ISJB/ISLB/ISMB/ISWB/ISHB, ISJC/ISLC/ISMC, ISA series; parallel-flange NPB/WPB (IS 12778) and hollow sections (IS 4923) are additional.',
    'Slenderness limits (IS 800:2007 Table 3): 180 for members carrying DL + LL, 250 for wind/seismic-only compression, 350 for compression-flange or tension members subject to reversal, 400 for tension-only.',
    'Deflection limits (Table 6) – e.g. span/300 (floor, elastic cladding), span/240, span/180 (purlins, brittle cladding differs), crane girders span/750–1000.'
  ];
  var api = { capacity: capacity, props: props, KLS: KLS, SPANS: SPANS, SP6: SP6, CHANGES: CHANGES, alpha: alpha };
  if (node) module.exports = api; else root.Handbook = api;
})(this);
