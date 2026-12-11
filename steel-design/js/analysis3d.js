/* 3D space-frame analysis (direct stiffness, 6 DOF per node), linear elastic.
 * Units: N, mm. Elements: 'frame' (rigid ends) or 'pin' (moment-released both
 * ends → axial only; transverse loads go to the ends as simple reactions).
 * Banded LDLᵀ solver with reverse Cuthill–McKee node ordering; several load
 * cases share one factorisation.
 * Internal force sign convention (local axes): N + tension, Mz from
 * bending in the local x–y plane, My in the x–z plane.
 */
(function (root) {
  'use strict';
  var E = 2.0e5, G = 76923;

  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function norm(a) { var l = Math.sqrt(dot(a, a)); return [a[0] / l, a[1] / l, a[2] / l]; }

  /** local axes: x along member; for non-vertical members local y is the
   *  vertical component (major-axis bending under gravity); for vertical
   *  members local y = global X rotated by `rot` (radians) about Z. */
  function axes(a, b, rot, yref) {
    var x = norm(sub(b, a)), y;
    if (yref) { var dd = dot(yref, x); y = [yref[0] - dd * x[0], yref[1] - dd * x[1], yref[2] - dd * x[2]]; if (Math.sqrt(dot(y, y)) < 1e-6) yref = null; else y = norm(y); }
    if (yref) { /* given section depth direction */ }
    else if (Math.abs(x[2]) > 0.999) y = [Math.cos(rot || 0), Math.sin(rot || 0), 0];
    else { var Z = [0, 0, 1], d = dot(Z, x); y = norm([Z[0] - d * x[0], Z[1] - d * x[1], Z[2] - d * x[2]]); }
    var z = cross(x, y);
    y = cross(z, x);
    return [x, y, z];
  }

  function kLocal(el) {
    var L = el.L, A = el.A, Iy = el.Iy, Iz = el.Iz, J = el.J, k = [];
    for (var i = 0; i < 12; i++) { k.push(new Array(12).fill(0)); }
    var ea = E * A / L; k[0][0] = ea; k[0][6] = -ea; k[6][0] = -ea; k[6][6] = ea;
    if (el.pin) return k;
    var gj = G * J / L; k[3][3] = gj; k[3][9] = -gj; k[9][3] = -gj; k[9][9] = gj;
    var a = 12 * E * Iz / Math.pow(L, 3), b = 6 * E * Iz / (L * L), c = 4 * E * Iz / L, d = 2 * E * Iz / L; // bending in x-y (about z): v, θz
    [[1, 1, a], [1, 5, b], [1, 7, -a], [1, 11, b], [5, 5, c], [5, 7, -b], [5, 11, d], [7, 7, a], [7, 11, -b], [11, 11, c]].forEach(function (t) { k[t[0]][t[1]] = t[2]; k[t[1]][t[0]] = t[2]; });
    a = 12 * E * Iy / Math.pow(L, 3); b = 6 * E * Iy / (L * L); c = 4 * E * Iy / L; d = 2 * E * Iy / L;      // bending in x-z (about y): w, θy
    [[2, 2, a], [2, 4, -b], [2, 8, -a], [2, 10, -b], [4, 4, c], [4, 8, b], [4, 10, d], [8, 8, a], [8, 10, b], [10, 10, c]].forEach(function (t) { k[t[0]][t[1]] = t[2]; k[t[1]][t[0]] = t[2]; });
    return release(el, k);
  }
  /** moment releases (hinges) at end i and/or j: static condensation of the bending rotations
   *  k* = Kaa − Kar Krr⁻¹ Kra ; equivalent loads are condensed the same way (condFe). */
  function release(el, k) {
    var r = []; if (el.rel && el.rel.i) r.push(4, 5); if (el.rel && el.rel.j) r.push(10, 11);
    if (!r.length) return k;
    var m = r.length, Krr = r.map(function (p) { return r.map(function (q) { return k[p][q]; }); }), inv = r.map(function (p, i) { return r.map(function (q, j) { return i === j ? 1 : 0; }); });
    for (var c = 0; c < m; c++) { // Gauss–Jordan
      var piv = Krr[c][c]; if (Math.abs(piv) < 1e-12) return k;
      for (var j = 0; j < m; j++) { Krr[c][j] /= piv; inv[c][j] /= piv; }
      for (var i = 0; i < m; i++) if (i !== c) { var f = Krr[i][c]; for (j = 0; j < m; j++) { Krr[i][j] -= f * Krr[c][j]; inv[i][j] -= f * inv[c][j]; } }
    }
    var C = []; // C = Kar Krr⁻¹  (12 × m)
    for (var p = 0; p < 12; p++) { var row = []; for (var b2 = 0; b2 < m; b2++) { var s = 0; for (var a2 = 0; a2 < m; a2++) s += k[p][r[a2]] * inv[a2][b2]; row.push(s); } C.push(row); }
    var ks = [];
    for (p = 0; p < 12; p++) { ks.push(new Array(12).fill(0)); for (var q = 0; q < 12; q++) { var t = k[p][q]; for (var a3 = 0; a3 < m; a3++) t -= C[p][a3] * k[r[a3]][q]; ks[p][q] = t; } }
    r.forEach(function (p2) { for (var q2 = 0; q2 < 12; q2++) { ks[p2][q2] = 0; ks[q2][p2] = 0; } });
    el.cond = { r: r, C: C };
    return ks;
  }
  function condFe(el, f) {
    if (!el.cond) return f; var r = el.cond.r, C = el.cond.C, g = f.slice();
    for (var p = 0; p < 12; p++) { var s = 0; for (var a = 0; a < r.length; a++) s += C[p][a] * f[r[a]]; g[p] -= s; }
    r.forEach(function (p2) { g[p2] = 0; });
    return g;
  }
  /** equivalent nodal loads (local) for a uniform local load q = [qx, qy, qz] (N/mm) */
  function feq(el, q) {
    var L = el.L, f = new Array(12).fill(0);
    f[0] = f[6] = q[0] * L / 2; f[1] = f[7] = q[1] * L / 2; f[2] = f[8] = q[2] * L / 2;
    if (!el.pin) { f[5] = q[1] * L * L / 12; f[11] = -q[1] * L * L / 12; f[4] = -q[2] * L * L / 12; f[10] = q[2] * L * L / 12; }
    return condFe(el, f);
  }
  /** equivalent nodal loads (local) for a concentrated local force p = [px, py, pz] (N) at distance a from end i */
  function feqP(el, p, a) {
    var L = el.L, f = new Array(12).fill(0); a = Math.max(0, Math.min(L, a)); var b = L - a;
    f[0] = p[0] * b / L; f[6] = p[0] * a / L;
    if (el.pin) { f[1] = p[1] * b / L; f[7] = p[1] * a / L; f[2] = p[2] * b / L; f[8] = p[2] * a / L; return f; }
    var L3 = L * L * L, L2 = L * L;
    f[1] = p[1] * b * b * (3 * a + b) / L3; f[7] = p[1] * a * a * (a + 3 * b) / L3; f[5] = p[1] * a * b * b / L2; f[11] = -p[1] * a * a * b / L2;
    f[2] = p[2] * b * b * (3 * a + b) / L3; f[8] = p[2] * a * a * (a + 3 * b) / L3; f[4] = -p[2] * a * b * b / L2; f[10] = p[2] * a * a * b / L2;
    return condFe(el, f);
  }
  function toLocal(T, v) { return [dot(T[0], v), dot(T[1], v), dot(T[2], v)]; }

  /* reverse Cuthill–McKee ordering */
  function rcm(nN, adj) {
    var order = [], seen = new Array(nN).fill(false), deg = adj.map(function (a) { return a.length; });
    for (;;) {
      var start = -1; for (var i = 0; i < nN; i++) if (!seen[i] && (start < 0 || deg[i] < deg[start])) start = i;
      if (start < 0) break;
      var q = [start]; seen[start] = true;
      while (q.length) { var v = q.shift(); order.push(v); adj[v].slice().sort(function (a, b) { return deg[a] - deg[b]; }).forEach(function (w) { if (!seen[w]) { seen[w] = true; q.push(w); } }); }
    }
    order.reverse();
    var pos = new Array(nN); order.forEach(function (n, i) { pos[n] = i; });
    return pos;
  }

  /**
   * model = { nodes: [[x,y,z]], fix: {node: [6 bools]}, elems: [{i, j, A, Iy, Iz, J, rot, pin}] }
   * cases = { name: { udl: [{e, q:[gx,gy,gz]}] (global N/mm), nodal: [{n, f:[Fx,Fy,Fz,Mx,My,Mz]}] } }
   */
  function analyse(model, cases) {
    var nN = model.nodes.length, adj = [], i;
    for (i = 0; i < nN; i++) adj.push([]);
    var hasRot = new Array(nN).fill(false);
    model.elems.forEach(function (el) {
      var a = model.nodes[el.i], b = model.nodes[el.j]; el.L = Math.sqrt(dot(sub(b, a), sub(b, a))); el.T = axes(a, b, el.rot, el.yref); el.k = kLocal(el);
      adj[el.i].push(el.j); adj[el.j].push(el.i); if (!el.pin) { hasRot[el.i] = true; hasRot[el.j] = true; }
    });
    var pos = rcm(nN, adj), n = nN * 6, dofOf = function (node, d) { return pos[node] * 6 + d; };
    var fixed = new Array(n).fill(false);
    for (i = 0; i < nN; i++) { var f = model.fix[i]; for (var d = 0; d < 6; d++) if ((f && f[d]) || (d >= 3 && !hasRot[i])) fixed[dofOf(i, d)] = true; }
    // bandwidth
    var bw = 0; model.elems.forEach(function (el) { bw = Math.max(bw, Math.abs(pos[el.i] - pos[el.j]) * 6 + 6); });
    var K = []; for (i = 0; i < n; i++) K.push(new Float64Array(bw)); // K[i][j-i], j>=i
    function addK(r, c, v) { if (c < r) { var t = r; r = c; c = t; } K[r][c - r] += v; }
    model.elems.forEach(function (el) {
      var T = el.T, kl = el.k, R = [];
      for (var a = 0; a < 12; a++) { R.push(new Array(12).fill(0)); }
      for (var blk = 0; blk < 4; blk++) for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) R[blk * 3 + r][blk * 3 + c] = T[r][c];
      el.R = R;
      // kg = Rᵀ k R
      var kR = [], p, q, s;
      for (p = 0; p < 12; p++) { kR.push(new Array(12).fill(0)); for (q = 0; q < 12; q++) { s = 0; for (var m = 0; m < 12; m++) s += kl[p][m] * R[m][q]; kR[p][q] = s; } }
      var dofs = []; for (p = 0; p < 6; p++) dofs.push(dofOf(el.i, p)); for (p = 0; p < 6; p++) dofs.push(dofOf(el.j, p));
      for (p = 0; p < 12; p++) for (q = 0; q < 12; q++) { if (dofs[q] < dofs[p]) continue; s = 0; for (var m2 = 0; m2 < 12; m2++) s += R[m2][p] * kR[m2][q]; if (s) addK(dofs[p], dofs[q], s); }
      el.dofs = dofs;
    });
    // rotations with no stiffness at all (only hinged / pinned members meet there): restrain them
    for (i = 0; i < nN; i++) for (var d4 = 3; d4 < 6; d4++) { var q4 = dofOf(i, d4); if (!fixed[q4] && Math.abs(K[q4][0]) < 1e-6) fixed[q4] = true; }
    // impose supports: zero rows/cols, unit diagonal
    for (i = 0; i < n; i++) if (fixed[i]) { for (var j = 0; j < bw; j++) K[i][j] = 0; for (var r2 = Math.max(0, i - bw + 1); r2 < i; r2++) K[r2][i - r2] = 0; K[i][0] = 1; }
    // LDLᵀ (banded, in place: K[i][0] = D, K[i][j-i] = L(j,i) stored by row i)
    for (i = 0; i < n; i++) {
      var di = K[i][0];
      if (Math.abs(di) < 1e-9) throw new Error('Structure is unstable – add bracing, fixed bases or rigid joints (singular at DOF ' + i + ').');
      for (var jj = 1; jj < bw && i + jj < n; jj++) {
        var lij = K[i][jj]; if (!lij) continue;
        var fct = lij / di;
        for (var kk = jj; kk < bw && i + kk < n; kk++) { var v = K[i][kk]; if (v) K[i + jj][kk - jj] -= fct * v; }
        K[i][jj] = fct;
      }
    }
    function solve(F) {
      var y = Float64Array.from(F), ii, jjj;
      for (ii = 0; ii < n; ii++) { var v = y[ii]; if (!v) continue; for (jjj = 1; jjj < bw && ii + jjj < n; jjj++) if (K[ii][jjj]) y[ii + jjj] -= K[ii][jjj] * v; }
      for (ii = 0; ii < n; ii++) y[ii] /= K[ii][0];
      for (ii = n - 1; ii >= 0; ii--) { var s2 = y[ii]; for (jjj = 1; jjj < bw && ii + jjj < n; jjj++) if (K[ii][jjj]) s2 -= K[ii][jjj] * y[ii + jjj]; y[ii] = s2; }
      return y;
    }
    var out = {};
    Object.keys(cases).forEach(function (name) {
      var lc = cases[name], F = new Float64Array(n), elLoad = model.elems.map(function () { return null; }), elPts = model.elems.map(function () { return null; });
      (lc.point || []).forEach(function (pp) {
        var el = model.elems[pp.e], pl = toLocal(el.T, pp.f), fl = feqP(el, pl, pp.a);
        (elPts[pp.e] = elPts[pp.e] || []).push({ a: pp.a, p: pl, fe: fl });
        for (var p = 0; p < 12; p++) { var sum = 0; for (var m = 0; m < 12; m++) sum += el.R[m][p] * fl[m]; F[el.dofs[p]] += sum; }
      });
      (lc.udl || []).forEach(function (u) {
        var el = model.elems[u.e], ql = toLocal(el.T, u.q);
        var prev = elLoad[u.e] || [0, 0, 0]; elLoad[u.e] = [prev[0] + ql[0], prev[1] + ql[1], prev[2] + ql[2]];
        var fl = feq(el, ql);
        for (var p = 0; p < 12; p++) { var sum = 0; for (var m = 0; m < 12; m++) sum += el.R[m][p] * fl[m]; F[el.dofs[p]] += sum; }
      });
      (lc.nodal || []).forEach(function (nl) { for (var d2 = 0; d2 < 6; d2++) F[dofOf(nl.n, d2)] += nl.f[d2] || 0; });
      var Fs = Float64Array.from(F);
      for (var z = 0; z < n; z++) if (fixed[z]) F[z] = 0;
      var D = solve(F);
      var disp = []; for (var nd = 0; nd < nN; nd++) { var row = []; for (var d3 = 0; d3 < 6; d3++) row.push(D[dofOf(nd, d3)]); disp.push(row); }
      var reac = {}, elems = model.elems.map(function (el, ei) {
        var dg = el.dofs.map(function (dd) { return D[dd]; }), dl = new Array(12).fill(0), p, m;
        for (p = 0; p < 12; p++) { var s3 = 0; for (m = 0; m < 12; m++) s3 += el.R[p][m] * dg[m]; dl[p] = s3; }
        var q = elLoad[ei] || [0, 0, 0], fe = feq(el, q), fl = new Array(12).fill(0), pts = elPts[ei];
        if (pts) pts.forEach(function (pp) { for (var c0 = 0; c0 < 12; c0++) fe[c0] += pp.fe[c0]; });
        for (p = 0; p < 12; p++) { var s4 = 0; for (m = 0; m < 12; m++) s4 += el.k[p][m] * dl[m]; fl[p] = s4 - fe[p]; }
        // global end forces for reactions
        [el.i, el.j].forEach(function (nd2, end) {
          if (!model.fix[nd2]) return;
          var r = reac[nd2] || [0, 0, 0, 0, 0, 0];
          for (var c = 0; c < 6; c++) { var g = 0; for (var mm = 0; mm < 6; mm++) g += el.R[end * 6 + mm][end * 6 + c] * fl[end * 6 + mm]; r[c] += g; }
          reac[nd2] = r;
        });
        return { f: fl, q: q, L: el.L, pts: pts ? pts.map(function (pp) { return { a: pp.a, p: pp.p }; }) : null };
      });
      // subtract applied nodal loads at supports from reactions (reaction = Σ end forces − applied)
      (lc.nodal || []).forEach(function (nl) { if (reac[nl.n]) for (var c2 = 0; c2 < 6; c2++) reac[nl.n][c2] -= nl.f[c2] || 0; });
      out[name] = { disp: disp, elems: elems, reac: reac };
    });
    out._bw = bw; out._n = n;
    return out;
  }

  /** internal forces at x along an element (local axes) */
  function forcesAt(er, el, x) {
    var f = er.f, q = er.q, dN = 0, dVy = 0, dVz = 0, dMz = 0, dMy = 0;
    (er.pts || []).forEach(function (pp) { if (x > pp.a + 1e-6) { dN += pp.p[0]; dVy += pp.p[1]; dVz += pp.p[2]; dMz += pp.p[1] * (x - pp.a); dMy += pp.p[2] * (x - pp.a); } });
    if (el.pin) { // simply supported transverse action, axial from ends
      return { N: -(f[0] + q[0] * x + dN), Vy: f[1] + q[1] * x + dVy, Vz: f[2] + q[2] * x + dVz, Mz: f[1] * x + q[1] * x * x / 2 + dMz, My: -(f[2] * x + q[2] * x * x / 2 + dMy), T: 0 };
    }
    return { N: -(f[0] + q[0] * x + dN), Vy: f[1] + q[1] * x + dVy, Vz: f[2] + q[2] * x + dVz, Mz: -f[5] + f[1] * x + q[1] * x * x / 2 + dMz, My: f[4] + f[2] * x + q[2] * x * x / 2 + dMy, T: -f[3] };
  }

  var api = { analyse: analyse, forcesAt: forcesAt, axes: axes, E: E, G: G };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Analysis3D = api;
})(this);
