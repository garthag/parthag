/* Validation pack – runs the solvers and code formulae of this app live on
 * textbook problems with known closed-form answers, so the engineer can see
 * that the numbers can be trusted. Units N, mm unless stated.
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var A2, A3, DS, GT, E = 2e5;
  function load() { A2 = node ? require('./analysis.js') : root.Analysis; A3 = node ? require('./analysis3d.js') : root.Analysis3D; DS = node ? require('./design.js') : root.Design; GT = node ? require('./gantry.js') : root.Gantry; }
  function rec(group, name, ref, expected, got, unit, tol) { var err = Math.abs(got - expected) / Math.max(Math.abs(expected), 1e-9); return { group: group, name: name, ref: ref, expected: expected, got: got, unit: unit, err: err, pass: err <= (tol || 0.005) }; }

  function run() {
    load();
    var out = [];
    // 1. 3D cantilever – tip deflection PL³/3EI in both planes
    var L = 3000, I = 1e8, P = 1e4;
    var m1 = { nodes: [[0, 0, 0], [L / 2, 0, 0], [L, 0, 0]], fix: { 0: [1, 1, 1, 1, 1, 1] }, elems: [{ i: 0, j: 1, A: 5000, Iy: I, Iz: I, J: 1e6, rot: 0 }, { i: 1, j: 2, A: 5000, Iy: I, Iz: I, J: 1e6, rot: 0 }] };
    var r1 = A3.analyse(m1, { V: { nodal: [{ n: 2, f: [0, 0, -P, 0, 0, 0] }] }, H: { nodal: [{ n: 2, f: [0, P, 0, 0, 0, 0] }] } });
    var d1 = P * L * L * L / (3 * E * I);
    out.push(rec('3D frame solver', 'Cantilever 3 m, 10 kN tip – vertical deflection', 'δ = PL³/3EI', d1, -r1.V.disp[2][2], 'mm'));
    out.push(rec('3D frame solver', 'Cantilever 3 m, 10 kN tip – lateral deflection', 'δ = PL³/3EI', d1, r1.H.disp[2][1], 'mm'));
    out.push(rec('3D frame solver', 'Cantilever – fixed-end moment', 'M = PL', P * L / 1e6, Math.abs(r1.V.reac[0][4] || r1.V.reac[0][3]) / 1e6, 'kNm'));
    // 2. simply supported beam, UDL – midspan moment and deflection
    var Ls = 6000, q = 10;
    var m2 = { nodes: [[0, 0, 0], [Ls / 2, 0, 0], [Ls, 0, 0]], fix: { 0: [1, 1, 1, 1, 0, 0], 2: [0, 1, 1, 0, 0, 0] }, elems: [{ i: 0, j: 1, A: 5000, Iy: I, Iz: I, J: 1e6, rot: 0 }, { i: 1, j: 2, A: 5000, Iy: I, Iz: I, J: 1e6, rot: 0 }] };
    var r2 = A3.analyse(m2, { Q: { udl: [{ e: 0, q: [0, 0, -q] }, { e: 1, q: [0, 0, -q] }] } });
    var fm = A3.forcesAt(r2.Q.elems[0], m2.elems[0], Ls / 2);
    out.push(rec('3D frame solver', 'Simply supported 6 m, 10 kN/m – midspan moment', 'M = wL²/8', q * Ls * Ls / 8 / 1e6, Math.max(Math.abs(fm.Mz), Math.abs(fm.My)) / 1e6, 'kNm'));
    out.push(rec('3D frame solver', 'Simply supported 6 m, 10 kN/m – midspan deflection', 'δ = 5wL⁴/384EI', 5 * q * Math.pow(Ls, 4) / (384 * E * I), -r2.Q.disp[1][2], 'mm'));
    out.push(rec('3D frame solver', 'Simply supported – support reaction', 'R = wL/2', q * Ls / 2 / 1e3, r2.Q.reac[0][2] / 1e3, 'kN'));
    // 3. 2D fixed-fixed beam – end moment wL²/12
    var r3 = A2.analyse({ nodes: [{ x: 0, y: 0, fix: [1, 1, 1] }, { x: Ls, y: 0, fix: [1, 1, 1] }], members: [{ i: 0, j: 1, E: E, A: 5000, I: I }] }, { udl: [{ m: 0, qx: 0, qy: -q }] });
    out.push(rec('2D frame solver', 'Fixed-fixed 6 m, 10 kN/m – end moment', 'M = wL²/12', q * Ls * Ls / 12 / 1e6, Math.abs(r3.members[0].f[2]) / 1e6, 'kNm'));
    // 4. propped cantilever – reaction at prop 3wL/8
    var r4 = A2.analyse({ nodes: [{ x: 0, y: 0, fix: [1, 1, 1] }, { x: Ls, y: 0, fix: [0, 1, 0] }], members: [{ i: 0, j: 1, E: E, A: 5000, I: I }] }, { udl: [{ m: 0, qx: 0, qy: -q }] });
    out.push(rec('2D frame solver', 'Propped cantilever – prop reaction', 'R = 3wL/8', 3 * q * Ls / 8 / 1e3, r4.R[4] / 1e3, 'kN'));
    // 5. two-bar truss at 45° – bar force P/(2 sin45)
    var r5 = A2.analyse({ nodes: [{ x: 0, y: 0, fix: [1, 1, 0] }, { x: 4000, y: 0, fix: [1, 1, 0] }, { x: 2000, y: 2000, fix: [0, 0, 0] }], members: [{ i: 0, j: 2, E: E, A: 1000, I: 0, pin: true }, { i: 1, j: 2, E: E, A: 1000, I: 0, pin: true }] }, { nodal: [{ n: 2, fx: 0, fy: -P }] });
    out.push(rec('2D frame solver', 'Two-bar truss 45°, 10 kN apex – bar force', 'N = P / (2 sin 45°)', P / (2 * Math.SQRT1_2) / 1e3, Math.abs(r5.members[0].f[0]) / 1e3, 'kN'));
    // 6. portal frame sway – 2D vs 3D solver must agree
    var h = 4000, sp = 6000, H = 1e4;
    var p2 = A2.analyse({ nodes: [{ x: 0, y: 0, fix: [1, 1, 1] }, { x: 0, y: h }, { x: sp, y: h }, { x: sp, y: 0, fix: [1, 1, 1] }], members: [{ i: 0, j: 1, E: E, A: 5000, I: I }, { i: 1, j: 2, E: E, A: 5000, I: I }, { i: 2, j: 3, E: E, A: 5000, I: I }] }, { nodal: [{ n: 1, fx: H, fy: 0 }] });
    var f3 = [1, 1, 1, 1, 1, 1];
    var p3 = A3.analyse({ nodes: [[0, 0, 0], [0, 0, h], [sp, 0, h], [sp, 0, 0]], fix: { 0: f3, 3: f3 }, elems: [{ i: 0, j: 1, A: 5000, Iy: I, Iz: I, J: 1e6, rot: 0 }, { i: 1, j: 2, A: 5000, Iy: I, Iz: I, J: 1e6, rot: 0 }, { i: 2, j: 3, A: 5000, Iy: I, Iz: I, J: 1e6, rot: 0 }] }, { H: { nodal: [{ n: 1, f: [H, 0, 0, 0, 0, 0] }] } });
    out.push(rec('Cross-check', 'Fixed portal 6 × 4 m, 10 kN sway – 3D vs 2D solver', '2D solver result', p2.D[3], p3.H.disp[1][0], 'mm'));
    // 7. IS 800 Table 9(c): fy 250, KL/r = 100 → fcd = 107 MPa; Table 9(b): KL/r 50 → 205 MPa
    out.push(rec('IS 800 compression', 'fcd, fy 250, KL/r 100, curve c', 'IS 800 Table 9(c): 107 MPa', 107, DS.fcd(250, 100, 1, 0.49).fcd, 'MPa', 0.01));
    function hand(fy, sl, al) { var fcc = Math.PI * Math.PI * E / (sl * sl), lam = Math.sqrt(fy / fcc), ph = 0.5 * (1 + al * (lam - 0.2) + lam * lam); return Math.min(fy / 1.1, fy / 1.1 / (ph + Math.sqrt(ph * ph - lam * lam))); }
    [[250, 50, 0.34, 'b'], [250, 150, 0.21, 'a'], [350, 80, 0.76, 'd']].forEach(function (t) { out.push(rec('IS 800 compression', 'fcd, fy ' + t[0] + ', KL/r ' + t[1] + ', curve ' + t[3], 'hand calc cl 7.1.2.1 (Perry-Robertson)', hand(t[0], t[1], t[2]), DS.fcd(t[0], t[1], 1, t[2]).fcd, 'MPa', 0.002)); });
    // 8. gantry moving loads – formula vs brute-force scan
    if (GT) {
      var Pw = 150, c = 3.5, Lg = 6, best = 0;
      for (var x = 0; x <= Lg; x += 0.001) { // left wheel at x, right wheel at x + c (if on span)
        var loads = [[x, Pw]]; if (x + c <= Lg) loads.push([x + c, Pw]);
        var Ra = loads.reduce(function (s, l) { return s + l[1] * (Lg - l[0]) / Lg; }, 0);
        loads.forEach(function (l) { var M = Ra * l[0] - loads.reduce(function (s, k) { return s + (k[0] < l[0] ? k[1] * (l[0] - k[0]) : 0); }, 0); if (M > best) best = M; });
      }
      out.push(rec('Crane gantry', 'Two wheels 150 kN @ 3.5 m on 6 m – absolute max BM', 'influence-line scan (1 mm steps)', best, GT.moving(Pw, c, Lg).M, 'kNm', 0.002));
    }
    return out;
  }
  var api = { run: run };
  if (node) module.exports = api; else root.Validate = api;
})(this);
