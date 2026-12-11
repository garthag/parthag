/* 2D frame analysis by the direct stiffness method (linear elastic, first order).
 * Units: kN, m. E in kN/m2, A in m2, I in m4.
 * Member loads are uniformly distributed, given in GLOBAL components per unit
 * member length (qx, qy). Internal-force sign convention:
 *   N > 0 tension, M > 0 sagging (tension on the local -y face).
 */
(function (root) {
  'use strict';

  function solve(K, F) { // Gaussian elimination with partial pivoting
    var n = F.length, A = K.map(function (r, i) { return r.slice().concat([F[i]]); });
    for (var c = 0; c < n; c++) {
      var p = c;
      for (var r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      if (Math.abs(A[p][c]) < 1e-12) throw new Error('Structure is unstable (singular stiffness matrix)');
      var t = A[c]; A[c] = A[p]; A[p] = t;
      for (r = c + 1; r < n; r++) {
        var f = A[r][c] / A[c][c];
        if (f) for (var k = c; k <= n; k++) A[r][k] -= f * A[c][k];
      }
    }
    var x = new Array(n);
    for (var i = n - 1; i >= 0; i--) {
      var s = A[i][n];
      for (var j = i + 1; j < n; j++) s -= A[i][j] * x[j];
      x[i] = s / A[i][i];
    }
    return x;
  }

  function memberGeom(nodes, m) {
    var a = nodes[m.i], b = nodes[m.j];
    var dx = b.x - a.x, dy = b.y - a.y, L = Math.sqrt(dx * dx + dy * dy);
    return { L: L, c: dx / L, s: dy / L };
  }

  function localK(E, A, I, L, pin) {
    var EA = E * A / L, EI = pin ? 0 : E * I;
    var k1 = 12 * EI / Math.pow(L, 3), k2 = 6 * EI / (L * L), k3 = 4 * EI / L, k4 = 2 * EI / L;
    return [
      [EA, 0, 0, -EA, 0, 0],
      [0, k1, k2, 0, -k1, k2],
      [0, k2, k3, 0, -k2, k4],
      [-EA, 0, 0, EA, 0, 0],
      [0, -k1, -k2, 0, k1, -k2],
      [0, k2, k4, 0, -k2, k3]
    ];
  }
  function Tmat(c, s) {
    return [
      [c, s, 0, 0, 0, 0], [-s, c, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0],
      [0, 0, 0, c, s, 0], [0, 0, 0, -s, c, 0], [0, 0, 0, 0, 0, 1]
    ];
  }
  function mul(A, B) {
    return A.map(function (r) { return B[0].map(function (_, j) { var s = 0; for (var k = 0; k < r.length; k++) s += r[k] * B[k][j]; return s; }); });
  }
  function mulv(A, v) { return A.map(function (r) { var s = 0; for (var k = 0; k < v.length; k++) s += r[k] * v[k]; return s; }); }
  function tr(A) { return A[0].map(function (_, j) { return A.map(function (r) { return r[j]; }); }); }

  /**
   * model = { nodes:[{x,y,fix:[bx,by,bz]}], members:[{i,j,E,A,I}] }
   * loadCase = { nodal:[{n,fx,fy,mz}], udl:[{m,qx,qy}] }
   */
  function analyse(model, lc) {
    var nodes = model.nodes, mem = model.members, nd = nodes.length * 3;
    var K = []; for (var i = 0; i < nd; i++) { K.push(new Array(nd).fill(0)); }
    var F = new Array(nd).fill(0);
    var cache = mem.map(function (m) {
      var g = memberGeom(nodes, m), k = localK(m.E, m.A, m.I, g.L, m.pin), T = Tmat(g.c, g.s);
      var kg = mul(tr(T), mul(k, T));
      var dofs = [m.i * 3, m.i * 3 + 1, m.i * 3 + 2, m.j * 3, m.j * 3 + 1, m.j * 3 + 2];
      for (var a = 0; a < 6; a++) for (var b = 0; b < 6; b++) K[dofs[a]][dofs[b]] += kg[a][b];
      return { g: g, k: k, T: T, dofs: dofs, wa: 0, wp: 0, pts: [], feq: [0, 0, 0, 0, 0, 0] };
    });
    (lc.udl || []).forEach(function (u) {
      var C = cache[u.m], g = C.g;
      var wa = u.qx * g.c + u.qy * g.s, wp = -u.qx * g.s + u.qy * g.c;
      C.wa += wa; C.wp += wp;
      var L = g.L, fe = mem[u.m].pin ? [wa * L / 2, wp * L / 2, 0, wa * L / 2, wp * L / 2, 0] :
        [wa * L / 2, wp * L / 2, wp * L * L / 12, wa * L / 2, wp * L / 2, -wp * L * L / 12];
      for (var a = 0; a < 6; a++) C.feq[a] += fe[a];
      var fg = mulv(tr(C.T), fe);
      for (a = 0; a < 6; a++) F[C.dofs[a]] += fg[a];
    });
    // concentrated loads inside a member: {m, a (m from node i), fx, fy (global kN), mz (kNm, ccw)}
    (lc.point || []).forEach(function (p) {
      var C = cache[p.m], g = C.g, L = g.L, a = Math.max(0, Math.min(L, p.a)), x = a / L;
      var fx = p.fx || 0, fy = p.fy || 0, M0 = p.mz || 0;
      var Pa = fx * g.c + fy * g.s, Pp = -fx * g.s + fy * g.c;
      C.pts.push({ a: a, Pa: Pa, Pp: Pp, M: M0 });
      var fe;
      if (mem[p.m].pin) fe = [Pa * (1 - x), Pp * (1 - x) - M0 / L, 0, Pa * x, Pp * x + M0 / L, 0];
      else fe = [Pa * (1 - x),
        Pp * (1 - 3 * x * x + 2 * x * x * x) + M0 * (-6 * x + 6 * x * x) / L,
        Pp * L * (x - 2 * x * x + x * x * x) + M0 * (1 - 4 * x + 3 * x * x),
        Pa * x,
        Pp * (3 * x * x - 2 * x * x * x) + M0 * (6 * x - 6 * x * x) / L,
        Pp * L * (-x * x + x * x * x) + M0 * (-2 * x + 3 * x * x)];
      for (var b = 0; b < 6; b++) C.feq[b] += fe[b];
      var fg = mulv(tr(C.T), fe);
      for (b = 0; b < 6; b++) F[C.dofs[b]] += fg[b];
    });
    (lc.nodal || []).forEach(function (p) {
      F[p.n * 3] += p.fx || 0; F[p.n * 3 + 1] += p.fy || 0; F[p.n * 3 + 2] += p.mz || 0;
    });
    var free = [], hasFrame = nodes.map(function () { return false; });
    mem.forEach(function (m) { if (!m.pin) { hasFrame[m.i] = true; hasFrame[m.j] = true; } });
    nodes.forEach(function (n, idx) { for (var d = 0; d < 3; d++) if (!(n.fix && n.fix[d]) && !(d === 2 && !hasFrame[idx])) free.push(idx * 3 + d); });
    var Kff = free.map(function (r) { return free.map(function (c) { return K[r][c]; }); });
    var Ff = free.map(function (r) { return F[r]; });
    var df = solve(Kff, Ff);
    var D = new Array(nd).fill(0);
    free.forEach(function (r, i) { D[r] = df[i]; });
    // reactions
    var R = new Array(nd).fill(0);
    for (var r = 0; r < nd; r++) { var s = 0; for (var c = 0; c < nd; c++) s += K[r][c] * D[c]; R[r] = s - F[r]; }
    var members = cache.map(function (C, mi) {
      var dl = mulv(C.T, C.dofs.map(function (d) { return D[d]; }));
      var f = mulv(C.k, dl).map(function (v, a) { return v - C.feq[a]; });
      return { L: C.g.L, c: C.g.c, s: C.g.s, f: f, wa: C.wa, wp: C.wp, pts: C.pts, dl: dl };
    });
    return { D: D, R: R, members: members };
  }

  /** internal forces at distance x from member start */
  function forcesAt(mr, x) {
    var f = mr.f, N = -(f[0] + mr.wa * x), V = f[1] + mr.wp * x, M = -f[2] + f[1] * x + mr.wp * x * x / 2;
    (mr.pts || []).forEach(function (p) {
      if (x > p.a + 1e-9) { N -= p.Pa; V += p.Pp; M += p.Pp * (x - p.a) - p.M; }
    });
    return { N: N, V: V, M: M };
  }

  function scalePts(p, fac) { return (p || []).map(function (q) { return { a: q.a, Pa: q.Pa * fac, Pp: q.Pp * fac, M: q.M * fac }; }); }
  /** combine several analysis results with factors */
  function combine(results, factors) {
    var out = null;
    Object.keys(factors).forEach(function (k) {
      var r = results[k], fac = factors[k];
      if (!r || !fac) return;
      if (!out) {
        out = { D: r.D.map(function (v) { return v * fac; }), R: r.R.map(function (v) { return v * fac; }),
          members: r.members.map(function (m) { return { L: m.L, c: m.c, s: m.s, f: m.f.map(function (v) { return v * fac; }), wa: m.wa * fac, wp: m.wp * fac, pts: scalePts(m.pts, fac) }; }) };
      } else {
        r.D.forEach(function (v, i) { out.D[i] += v * fac; });
        r.R.forEach(function (v, i) { out.R[i] += v * fac; });
        r.members.forEach(function (m, i) {
          var o = out.members[i];
          m.f.forEach(function (v, a) { o.f[a] += v * fac; });
          o.wa += m.wa * fac; o.wp += m.wp * fac; o.pts = o.pts.concat(scalePts(m.pts, fac));
        });
      }
    });
    return out;
  }

  var api = { analyse: analyse, forcesAt: forcesAt, combine: combine, solve: solve };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Analysis = api;
})(this);
