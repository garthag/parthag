/* Loads: IS 875 (Parts 1–5) and IS 1893 (Part 1):2016 for a single-span
 * pitched-roof portal-frame building.
 */
(function (root) {
  'use strict';

  function interp(x, xs, ys) {
    if (x <= xs[0]) return ys[0];
    for (var i = 1; i < xs.length; i++) {
      if (x <= xs[i]) return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
    }
    return ys[ys.length - 1];
  }

  // IS 875 (Part 3):2015 Table 2 – k2 for terrain categories 1..4
  var K2_H = [10, 15, 20, 30, 50, 100];
  var K2 = {
    1: [1.05, 1.09, 1.12, 1.15, 1.20, 1.26],
    2: [1.00, 1.05, 1.07, 1.12, 1.17, 1.24],
    3: [0.91, 0.97, 1.01, 1.06, 1.12, 1.20],
    4: [0.80, 0.80, 0.80, 0.97, 1.10, 1.20]
  };

  // IS 875-3 Table 6: pitched roof Cpe. [alpha, EF(windward), GH(leeward)] for theta=0;
  // [alpha, EG, FH] for theta=90
  var ROOF_LOW = { // h/w <= 1/2
    a: [0, 5, 10, 20, 30, 45, 60],
    w0: [-0.8, -0.9, -1.2, -0.4, 0.0, 0.3, 0.7], l0: [-0.4, -0.4, -0.4, -0.4, -0.4, -0.5, -0.6],
    w90: [-0.8, -0.8, -0.8, -0.7, -0.7, -0.7, -0.7], l90: [-0.4, -0.4, -0.6, -0.6, -0.6, -0.6, -0.6]
  };
  var ROOF_MID = { // 1/2 < h/w <= 3/2
    a: [0, 5, 10, 20, 30, 45, 60],
    w0: [-0.8, -0.9, -1.1, -0.7, -0.2, 0.2, 0.6], l0: [-0.6, -0.6, -0.6, -0.5, -0.5, -0.5, -0.5],
    w90: [-0.8, -0.8, -0.8, -0.8, -0.8, -0.8, -0.8], l90: [-0.6, -0.6, -0.6, -0.6, -0.8, -0.8, -0.8]
  };

  var ZONE = { II: 0.10, III: 0.16, IV: 0.24, V: 0.36 };
  var MIN_AH = { II: 0.007, III: 0.011, IV: 0.016, V: 0.024 }; // IS 1893:2016 cl 7.2.2

  function saByG(T, soil) {
    if (T < 0.1) return 1 + 15 * T;
    if (soil === 'I') return T <= 0.4 ? 2.5 : Math.max(1 / T, 0.25);
    if (soil === 'II') return T <= 0.55 ? 2.5 : Math.max(1.36 / T, 0.34);
    return T <= 0.67 ? 2.5 : Math.max(1.67 / T, 0.42);
  }

  /** Compute all derived load intensities from the input object. */
  function compute(inp) {
    var g = {}; // geometry
    g.W = inp.width; g.L = inp.length; g.H = inp.eaveHeight;
    g.theta = Math.atan(1 / inp.slopeRatio); // slope 1:n
    g.thetaDeg = g.theta * 180 / Math.PI;
    g.rise = g.W / 2 * Math.tan(g.theta);
    g.hRidge = g.H + g.rise;
    g.nBays = Math.max(1, Math.round(g.L / inp.baySpacing));
    g.bay = g.L / g.nBays;
    g.nFrames = g.nBays + 1;
    g.slopeLen = g.W / 2 / Math.cos(g.theta);
    g.hMean = (g.H + g.hRidge) / 2;

    var out = { geom: g, notes: [] };

    // ---------- IS 875 Part 1 & 2 ----------
    out.dead = {
      sheet: inp.roofSheetDL, purlin: inp.purlinDL, collateral: inp.collateralDL,
      roof: inp.roofSheetDL + inp.purlinDL + inp.collateralDL, wall: inp.wallCladDL
    };
    var a = g.thetaDeg;
    var ll = a <= 10 ? 0.75 : Math.max(0.40, 0.75 - 0.02 * (a - 10));
    out.live = { roof: inp.roofLL > 0 ? inp.roofLL : ll, codeValue: ll };
    // IS 875 Part 4 snow
    var mu = a <= 30 ? 0.8 : (a < 60 ? 0.8 * (60 - a) / 30 : 0);
    out.snow = { s0: inp.snowS0 || 0, mu: mu, s: (inp.snowS0 || 0) * mu };
    if (out.snow.s > out.live.roof) {
      out.notes.push('Snow load (' + out.snow.s.toFixed(2) + ' kN/m²) governs over roof imposed load – used as imposed load.');
      out.live.roof = out.snow.s;
    }

    // ---------- IS 875 Part 3 wind ----------
    var z = g.hRidge;
    var k2 = interp(Math.max(z, 10), K2_H, K2[inp.terrain] || K2[2]);
    var Vz = inp.Vb * inp.k1 * k2 * inp.k3 * inp.k4;
    var pz = 0.6 * Vz * Vz / 1000; // kN/m2
    var tribArea = g.bay * g.slopeLen;
    var Ka = tribArea <= 10 ? 1.0 : tribArea <= 25 ? 1.0 - 0.1 * (tribArea - 10) / 15 :
      tribArea <= 100 ? 0.9 - 0.1 * (tribArea - 25) / 75 : 0.8;
    var Kd = 0.9, Kc = 0.9;
    var pd = Math.max(Kd * Ka * Kc * pz, 0.7 * pz);
    var pdLocal = Math.max(Kd * pz, 0.7 * pz); // cladding / purlins: Ka = Kc = 1
    var hw = g.H / g.W, lw = Math.max(g.L, g.W) / Math.min(g.L, g.W);
    var wall = hw <= 0.5 ?
      (lw <= 1.5 ? { A0: 0.7, B0: -0.2, side90: -0.5, C90: 0.7, D90: -0.2 } :
        { A0: 0.7, B0: -0.25, side90: -0.6, C90: 0.7, D90: -0.1 }) :
      (lw <= 1.5 ? { A0: 0.7, B0: -0.25, side90: -0.6, C90: 0.7, D90: -0.25 } :
        { A0: 0.7, B0: -0.3, side90: -0.7, C90: 0.7, D90: -0.1 });
    var tab = hw <= 0.5 ? ROOF_LOW : ROOF_MID;
    var roof = {
      w0: interp(a, tab.a, tab.w0), l0: interp(a, tab.a, tab.l0),
      w90: interp(a, tab.a, tab.w90), l90: interp(a, tab.a, tab.l90)
    };
    var cpi = { low: 0.2, medium: 0.5, high: 0.7 }[inp.permeability] || 0.5;
    out.wind = {
      Vb: inp.Vb, k1: inp.k1, k2: k2, k3: inp.k3, k4: inp.k4, Vz: Vz, pz: pz,
      Ka: Ka, Kd: Kd, Kc: Kc, pd: pd, pdLocal: pdLocal, hw: hw, lw: lw,
      wall: wall, roof: roof, cpi: cpi, z: z
    };
    // load cases on an interior frame (Cpe, Cpi). Net p = (Cpe - Cpi)*pd ; + = towards surface
    out.windCases = [
      { id: 'WL1', desc: 'Wind ⟂ ridge (0°), +Cpi', lw: wall.A0, rw: wall.B0, lr: roof.w0, rr: roof.l0, cpi: +cpi },
      { id: 'WL2', desc: 'Wind ⟂ ridge (0°), −Cpi', lw: wall.A0, rw: wall.B0, lr: roof.w0, rr: roof.l0, cpi: -cpi },
      { id: 'WL3', desc: 'Wind ∥ ridge (90°), +Cpi', lw: wall.side90, rw: wall.side90, lr: roof.w90, rr: roof.w90, cpi: +cpi },
      { id: 'WL4', desc: 'Wind ∥ ridge (90°), −Cpi', lw: wall.side90, rw: wall.side90, lr: roof.w90, rr: roof.w90, cpi: -cpi }
    ];
    // purlin / girt design pressures (local)
    var roofSuction = Math.min(roof.w0, roof.l0, roof.w90, roof.l90) - cpi; // most negative net
    out.wind.roofUplift = -roofSuction * pdLocal; // kN/m2 upward (positive)
    out.wind.wallPress = Math.max(wall.A0 + cpi, -(Math.min(wall.B0, wall.side90) - cpi)) * pdLocal;
    out.wind.gableNet = (wall.C90 - wall.D90) * pd; // for longitudinal bracing

    // ---------- IS 1893 (Part 1):2016 ----------
    var Z = ZONE[inp.seismicZone] || 0.16;
    var Ta = 0.085 * Math.pow(g.H, 0.75); // steel moment frame, cl 7.6.2
    var Sa = saByG(Ta, inp.soilType);
    var Ah = Math.max(Z / 2 * Sa * inp.importance / inp.R, MIN_AH[inp.seismicZone] || 0.011);
    out.seismic = { Z: Z, I: inp.importance, R: inp.R, Ta: Ta, Sa: Sa, Ah: Ah, soil: inp.soilType, zone: inp.seismicZone };
    return out;
  }

  /** Load combinations, IS 800:2007 Table 4 and IS 1893 (Part 1):2016 cl 6.3 */
  function combinations(windIds, crane) {
    var c = [];
    c.push({ id: 'LC1', f: { DL: 1.5, LL: 1.5 }, desc: '1.5 DL + 1.5 LL' });
    var n = 2;
    windIds.forEach(function (w) {
      c.push({ id: 'LC' + n++, f: { DL: 1.2, LL: 1.2, [w]: 0.6 }, desc: '1.2 DL + 1.2 LL + 0.6 ' + w });
      c.push({ id: 'LC' + n++, f: { DL: 1.2, LL: 0.53, [w]: 1.2 }, desc: '1.2 DL + 0.53 LL + 1.2 ' + w });
      c.push({ id: 'LC' + n++, f: { DL: 1.5, [w]: 1.5 }, desc: '1.5 DL + 1.5 ' + w });
      c.push({ id: 'LC' + n++, f: { DL: 0.9, [w]: 1.5 }, desc: '0.9 DL + 1.5 ' + w + ' (uplift)' });
    });
    ['EL', 'ELn'].forEach(function (e) {
      var s = e === 'EL' ? '+EL' : '−EL';
      c.push({ id: 'LC' + n++, f: { DL: 1.2, [e]: 1.2 }, desc: '1.2 DL ' + s.replace('EL', ' 1.2 EL') + ' (roof IL = 0, IS 1893 cl 7.3.5)' });
      c.push({ id: 'LC' + n++, f: { DL: 1.5, [e]: 1.5 }, desc: '1.5 DL ' + s.replace('EL', ' 1.5 EL') });
      c.push({ id: 'LC' + n++, f: { DL: 0.9, [e]: 1.5 }, desc: '0.9 DL ' + s.replace('EL', ' 1.5 EL') });
    });
    if (crane) {
      // IS 800 Table 4 with crane load (CL = vertical CRL/CRR + surge SU/SUn)
      [['CRL', 'SU'], ['CRL', 'SUn'], ['CRR', 'SU'], ['CRR', 'SUn']].forEach(function (p) {
        var t = p[0] + '+' + p[1];
        var f1 = { DL: 1.5 }; f1[p[0]] = 1.5; f1[p[1]] = 1.5;
        c.push({ id: 'LC' + n++, f: f1, desc: '1.5 DL + 1.5 CL (' + t + ')' });
        var f2 = { DL: 1.2, LL: 1.05 }; f2[p[0]] = 1.2; f2[p[1]] = 1.2;
        c.push({ id: 'LC' + n++, f: f2, desc: '1.2 DL + 1.05 LL + 1.2 CL (' + t + ')' });
        windIds.forEach(function (w) {
          var f3 = { DL: 1.2 }; f3[p[0]] = 1.05; f3[p[1]] = 1.05; f3[w] = 1.2;
          c.push({ id: 'LC' + n++, f: f3, desc: '1.2 DL + 1.05 CL (' + t + ') + 1.2 ' + w });
        });
      });
    }
    return c;
  }

  var api = { compute: compute, combinations: combinations, interp: interp, saByG: saByG, ZONE: ZONE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Loads = api;
})(this);
