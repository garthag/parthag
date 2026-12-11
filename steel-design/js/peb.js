/* PEB (pre-engineered building) system: tapered welded built-up I-sections.
 * Column: tapered (pinned base) or uniform (fixed base). Rafter: tapered from
 * knee depth dK to dM over a taper length Lt = pebTaper x slope length, then
 * uniform to the apex. Plate sizes are chosen from the plate thicknesses in stock.
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var S = node ? require('./sections.js') : root.Sections;
  var DS = node ? require('./design.js') : root.Design;
  var GM0 = 1.10;

  var BF = [150, 180, 200, 220, 250, 280, 300, 350];
  function r50(x) { return Math.round(x / 50) * 50; }
  function plates(stock) {
    var all = S.PLATES.slice(); if (all.indexOf(4) < 0) all.unshift(4);
    return all.filter(function (t) { return !(stock && stock.plates && stock.plates[t] === false); });
  }
  function colDepth(p, H, y) { return p.dB + (p.dT - p.dB) * y / H; }
  function rafDepth(p, Lt, s) { return s < Lt ? p.dK + (p.dM - p.dK) * s / Lt : p.dM; }
  function key(kind, p) { return kind === 'col' ? 'PEB:' + [p.dB, p.dT, p.bf, p.tf, p.tw].join(',') : 'PEB:' + [p.dK, p.dM, p.bf, p.tf, p.tw].join(','); }
  function parse(k) { if (!k || k.indexOf('PEB:') !== 0) return null; var a = k.slice(4).split(',').map(Number); return a.length === 5 ? a : null; }
  function label(kind, p) { return kind === 'col' ? 'BU ' + p.dB + '→' + p.dT + ' × ' + p.bf + ' × ' + p.tf + '/' + p.tw : 'BU ' + p.dK + '→' + p.dM + ' × ' + p.bf + ' × ' + p.tf + '/' + p.tw; }

  /** fast IS 800 beam-column utilisation (same rules as Design.beamColumn) */
  function qUtil(sec, grade, F, L) {
    var fy = S.fyOf(grade, Math.max(sec.tf, sec.tw)), cls = DS.classify(sec, fy);
    if (cls === 'Slender') return 99;
    var bend = DS.bending(sec, fy, L.LLT, cls, false), Mdz = bend.Md;
    var MdzSec = Math.min(bend.betab * sec.Zpz * fy / GM0, 1.2 * sec.Zez * fy / GM0);
    var V = Math.abs(F.V) * 1e3, Vd = DS.shearCap(sec, fy).Vd, u = V / Vd;
    if (V > 0.6 * Vd) { var b = Math.pow(2 * V / Vd - 1, 2); MdzSec *= (1 - b); Mdz = Math.min(Mdz, MdzSec); }
    var M = Math.abs(F.M) * 1e6, N = F.N * 1e3;
    if (N < 0) {
      var P = -N, cz = DS.fcd(fy, L.KLz, sec.rz, 0.34), cy = DS.fcd(fy, L.KLy, sec.ry, 0.49);
      var Pdz = sec.A * cz.fcd, Pdy = sec.A * cy.fcd, ny = P / Pdy, nz = P / Pdz;
      var kz = Math.min(1 + (cz.lambda - 0.2) * nz, 1 + 0.8 * nz);
      var kLT = Math.max(1 - 0.1 * bend.lamLT * ny / 0.65, 1 - 0.1 * ny / 0.65);
      u = Math.max(u, P / (sec.A * fy / GM0) + M / MdzSec, P / Pdy + kLT * M / Mdz, P / Pdz + kz * 0.9 * M / Mdz,
        Math.max(L.KLz / sec.rz, L.KLy / sec.ry) / 180);
    } else u = Math.max(u, N / (sec.A * fy / GM0) + M / MdzSec, M / Mdz);
    return u;
  }

  function candidates(kind, fixedBase, pl, grade) {
    var out = [], eps = Math.sqrt(250 / S.fyOf(grade, 16));
    var TF = pl.filter(function (t) { return t >= 6 && t <= 32; }), TW = pl.filter(function (t) { return t >= 4 && t <= 16; });
    for (var d1 = 300; d1 <= 1500; d1 += 50) {
      var d2s = [];
      if (kind === 'col') d2s = [fixedBase ? d1 : Math.max(250, r50(0.4 * d1))];
      else for (var d2 = Math.max(250, r50(0.4 * d1)); d2 <= d1; d2 += 50) d2s.push(d2);
      d2s.forEach(function (d2) {
        var dmax = Math.max(d1, d2), davg = (d1 + d2) / 2;
        BF.forEach(function (bf) {
          if (bf > 0.6 * dmax + 100) return;
          TF.forEach(function (tf) {
            if ((bf / 2) / tf > 13.6 * eps) return;
            TW.forEach(function (tw) {
              if (tw > tf || (dmax - 2 * tf) / tw > 126 * eps) return;
              var A = 2 * bf * tf + (davg - 2 * tf) * tw;
              out.push(kind === 'col' ? { dB: d2, dT: d1, bf: bf, tf: tf, tw: tw, A: A } : { dK: d1, dM: d2, bf: bf, tf: tf, tw: tw, A: A });
            });
          });
        });
      });
    }
    return out.sort(function (a, b) { return a.A - b.A; });
  }

  function buildModel(inp, g, cp, rp, Lt) {
    var E = 2e8, fix = inp.baseType === 'fixed' ? [1, 1, 1] : [1, 1, 0];
    var nodes = [], members = [], NC = 6;
    var sPos = []; for (var i = 0; i <= 4; i++) sPos.push(Lt * i / 4); for (i = 1; i <= 6; i++) sPos.push(Lt + (g.slopeLen - Lt) * i / 6);
    function add(x, y, f) { nodes.push({ x: x, y: y, fix: f }); return nodes.length - 1; }
    function mem(a, b, d, p, role, side, meta) {
      var sec = S.builtUp(Math.round(d), p.bf, p.tf, p.tw);
      members.push({ i: a, j: b, E: E, A: sec.A * 1e-6, I: sec.Iz * 1e-12, role: role, side: side, w: sec.w, sec: sec, meta: meta });
    }
    var c = Math.cos(g.theta), sn = Math.sin(g.theta);
    var bl = add(0, 0, fix), prev = bl;
    for (i = 1; i <= NC; i++) { var nn = add(0, g.H * i / NC); mem(prev, nn, colDepth(cp, g.H, g.H * (i - 0.5) / NC), cp, 'COL', 'L', { y0: g.H * (i - 1) / NC, y1: g.H * i / NC }); prev = nn; }
    var eaveL = prev;
    for (i = 1; i < sPos.length; i++) { nn = add(sPos[i] * c, g.H + sPos[i] * sn); mem(prev, nn, rafDepth(rp, Lt, (sPos[i - 1] + sPos[i]) / 2), rp, 'RAF', 'L', { s0: sPos[i - 1], s1: sPos[i] }); prev = nn; }
    var apex = prev, apexMem = members.length;
    for (i = sPos.length - 2; i >= 0; i--) {
      nn = i === 0 ? null : add(g.W - sPos[i] * c, g.H + sPos[i] * sn);
      if (nn === null) { nn = add(g.W, g.H); }
      mem(prev, nn, rafDepth(rp, Lt, (sPos[i] + sPos[i + 1]) / 2), rp, 'RAF', 'R', { s0: sPos[i + 1], s1: sPos[i] }); prev = nn;
    }
    var eaveR = prev, br = add(g.W, 0, fix);
    // right column built base -> top
    var colNodes = [br]; for (i = 1; i < NC; i++) colNodes.push(add(g.W, g.H * i / NC)); colNodes.push(eaveR);
    for (i = 1; i <= NC; i++) mem(colNodes[i - 1], colNodes[i], colDepth(cp, g.H, g.H * (i - 0.5) / NC), cp, 'COL', 'R', { y0: g.H * (i - 1) / NC, y1: g.H * i / NC });
    var spliceMem = NC + 4; // first left-rafter member starting at s = Lt
    return { nodes: nodes, members: members, eaveNodes: [eaveL, eaveR], apexNode: apex, supports: [bl, br], kneeMem: NC, apexMem: apexMem, spliceMem: spliceMem, Lt: Lt };
  }

  /** station demands: for each member & station, envelope sets */
  function demands(model, comb, kind) {
    var list = [];
    model.members.forEach(function (m, mi) {
      if (m.role !== kind || m.side !== 'L') return; // symmetric frame: left side + mirrored loads cover both
      var n = comb[0][mi].x.length;
      for (var k = 0; k < n; k++) {
        var bM = null, bN = null, Vm = 0;
        comb.forEach(function (cm, ci) {
          var f = cm[mi]; var M = Math.abs(f.M[k]), N = f.N[k], V = Math.abs(f.V[k]);
          if (!bM || M > Math.abs(bM.M)) bM = { N: N, M: M, V: V, c: ci };
          if (!bN || N < bN.N) bN = { N: N, M: M, V: V, c: ci };
          Vm = Math.max(Vm, V);
        });
        var x = comb[0][mi].x[k], L = Math.hypot(model.nodes[m.j].x - model.nodes[m.i].x, model.nodes[m.j].y - model.nodes[m.i].y);
        var pos = kind === 'COL' ? m.meta.y0 + (m.meta.y1 - m.meta.y0) * x / L : m.meta.s0 + (m.meta.s1 - m.meta.s0) * x / L;
        bM.V = Math.max(bM.V, 0); list.push({ pos: pos, sets: [bM, bN, { N: 0, M: 0, V: Vm, c: bM.c }], mi: mi, k: k });
      }
    });
    list.sort(function (a, b) { return b.sets[0].M - a.sets[0].M; });
    return list;
  }

  function utilOf(kind, p, dem, inp, g, Lt, L, worst) {
    var u = 0, gov = null;
    for (var i = 0; i < dem.length; i++) {
      var d = kind === 'col' ? colDepth(p, g.H, dem[i].pos) : rafDepth(p, Lt, dem[i].pos);
      var sec = S.builtUp(Math.round(d), p.bf, p.tf, p.tw);
      for (var j = 0; j < 3; j++) {
        var x = qUtil(sec, inp.grade, dem[i].sets[j], L);
        if (x > u) { u = x; gov = { i: i, j: j, sec: sec }; }
        if (!worst && u > inp.targetUtil) return { u: u, gov: gov };
      }
    }
    return { u: u, gov: gov };
  }

  function pick(kind, cands, dem, inp, g, Lt, L, minIz, filter) {
    for (var i = 0; i < cands.length; i++) {
      var p = cands[i]; if (filter && !filter(p)) continue;
      var dmax = kind === 'col' ? p.dT : p.dK;
      if (minIz && S.builtUp(dmax, p.bf, p.tf, p.tw).Iz < minIz) continue;
      if (utilOf(kind, p, dem, inp, g, Lt, L, false).u <= inp.targetUtil) return p;
    }
    return null;
  }

  function weightCol(p, g) { return (2 * p.bf * p.tf + ((p.dB + p.dT) / 2 - 2 * p.tf) * p.tw) * 7.85e-3 * g.H; }
  function weightRaf(p, g, Lt) {
    var a1 = 2 * p.bf * p.tf + ((p.dK + p.dM) / 2 - 2 * p.tf) * p.tw, a2 = 2 * p.bf * p.tf + (p.dM - 2 * p.tf) * p.tw;
    return (a1 * Lt + a2 * (g.slopeLen - Lt)) * 7.85e-3;
  }

  function design(ctx, E) {
    var inp = ctx.inp, ld = ctx.ld, g = ctx.g, lay = ctx.lay, combos = ctx.combos, out = ctx.out, ov = ctx.override;
    var pl = plates(ctx.stock), fixed = inp.baseType === 'fixed';
    var Lt = Math.max(1.5, inp.pebTaper * g.slopeLen);
    var CC = candidates('col', fixed, pl, inp.grade), RC = candidates('raf', fixed, pl, inp.grade);
    if (!CC.length || !RC.length) throw new Error('No plate thicknesses available for built-up PEB sections – tick plates in Steel stock.');
    var cr = inp.colRestraint > 0 ? inp.colRestraint : Math.min(g.H, 2 * lay.girtSp);
    var colL = { KLz: (fixed ? 1.2 : 2.0) * g.H * 1000, KLy: cr * 1000, LLT: cr * 1000, slLimit: 180 };
    var rafL = { KLz: g.slopeLen * 1000, KLy: inp.flyBraceEvery * lay.purlinSp * 1000, LLT: inp.flyBraceEvery * lay.purlinSp * 1000, slLimit: 180 };
    var ovC = parse(ov.COL), ovR = parse(ov.RAF);
    var cp = ovC ? { dB: ovC[0], dT: ovC[1], bf: ovC[2], tf: ovC[3], tw: ovC[4] } : { dB: fixed ? 600 : 300, dT: 600, bf: 200, tf: 10, tw: 6 };
    var rp = ovR ? { dK: ovR[0], dM: ovR[1], bf: ovR[2], tf: ovR[3], tw: ovR[4] } : { dK: 600, dM: 400, bf: 200, tf: 10, tw: 6 };
    var minIzC = 0, minIzR = 0, model, an, comb, serv, iter = 0, failed = false;
    function analyse() {
      model = buildModel(inp, g, cp, rp, Lt);
      var fc = E.frameCases(inp, ld, g, lay, model);
      an = E.analyseCases(model, fc.cases, 5);
      comb = combos.map(function (cb) { return E.comboStations(an.st, cb, model.members.length); });
      serv = E.serviceability(inp, ld, g, model, an.res);
      model.fc = fc;
    }
    for (iter = 0; iter < 14; iter++) {
      analyse();
      var dC = demands(model, comb, 'COL'), dR = demands(model, comb, 'RAF');
      var nc = ovC ? cp : pick('col', CC, dC, inp, g, Lt, colL, minIzC), nr = ovR ? rp : pick('raf', RC, dR, inp, g, Lt, rafL, minIzR);
      if (!nc || !nr) { failed = true; if (!nc) cp = CC[CC.length - 1]; if (!nr) rp = RC[RC.length - 1]; analyse(); break; }
      var same = key('col', nc) === key('col', cp) && key('raf', nr) === key('raf', rp);
      cp = nc; rp = nr;
      if (same) {
        var sr = Math.max(serv.swayRatio, serv.apexRatio);
        if (sr <= 1 || (ovC && ovR)) break;
        // stiffen: raise required inertia of the governing member(s)
        var f = Math.min(1.6, sr * 1.03);
        if (serv.swayRatio > 1 && !ovC) minIzC = S.builtUp(cp.dT, cp.bf, cp.tf, cp.tw).Iz * f;
        if (!ovR) minIzR = S.builtUp(rp.dK, rp.bf, rp.tf, rp.tw).Iz * (serv.apexRatio > 1 ? f : Math.sqrt(f));
      }
    }
    analyse();
    // final detailed results at governing stations
    var dC2 = demands(model, comb, 'COL'), dR2 = demands(model, comb, 'RAF');
    function full(kind, p, dem, L) {
      var r = utilOf(kind, p, dem, inp, g, Lt, L, true), d = dem[r.gov.i], set = d.sets[r.gov.j];
      var res = DS.beamColumn(r.gov.sec, inp.grade, { N: set.N, Mz: set.M, My: 0, V: Math.max(set.V, d.sets[2].V) }, L);
      res.combo = combos[set.c].id; res.comboDesc = combos[set.c].desc; res.forces = { N: set.N, Mz: set.M, V: Math.max(set.V, d.sets[2].V) };
      res.at = (kind === 'col' ? 'y = ' : 's = ') + d.pos.toFixed(2) + ' m, depth ' + r.gov.sec.h + ' mm';
      res.util = Math.max(res.util, r.u);
      return res;
    }
    var colRes = full('col', cp, dC2, colL), rafRes = full('raf', rp, dR2, rafL);
    function secObj(kind, p) {
      var d = kind === 'col' ? p.dT : p.dK, s = S.builtUp(d, p.bf, p.tf, p.tw);
      s.name = label(kind, p); s.peb = { kind: kind, p: p, key: key(kind, p), Lt: Lt };
      s.w = Math.round((kind === 'col' ? weightCol(p, g) / g.H : weightRaf(p, g, Lt) / g.slopeLen) * 10) / 10;
      return s;
    }
    var colSec = secObj('col', cp), rafSec = secObj('raf', rp);
    var envelope = comb;
    var util = Math.max(colRes.util, rafRes.util, serv.apexRatio, serv.swayRatio);
    out.frame = { col: colSec, raf: rafSec, colRes: colRes, rafRes: rafRes, serv: serv, util: util, pass: util <= inp.targetUtil + 1e-9 && !failed,
      weightPerFrame: 2 * weightCol(cp, g) + 2 * weightRaf(rp, g, Lt), seismicWeight: model.fc.seismicWeight, Vb: model.fc.Vb, crane: model.fc.crane, colL: colL, rafL: rafL,
      combForces: envelope, model: model, reactions: E.reactionsOf(model, an.res, combos), roles: model.members.map(function (m) { return m.role; }),
      conn: E.connForces(envelope, model.kneeMem, model.apexMem), pebIter: iter };
    // splice at end of taper
    var sp = { M: 0, V: 0, N: 0 };
    envelope.forEach(function (mem) { var a = mem[model.spliceMem]; if (Math.abs(a.M[0]) > sp.M) { sp.M = Math.abs(a.M[0]); sp.N = a.N[0]; } sp.V = Math.max(sp.V, Math.abs(a.V[0])); });
    out.frame.conn.splice = sp;
    out.frameSearch = { pairs: CC.length * RC.length, evaluated: iter + 1, note: 'PEB plate optimisation iterations' };
    if (failed) out.warnings.push('PEB: no built-up section within the plate range passes – increase plate availability or reduce bay spacing.');
    out.groups.COL = { sec: colSec, res: colRes, pass: colRes.util <= inp.targetUtil, overridden: !!ovC };
    out.groups.RAF = { sec: rafSec, res: rafRes, pass: rafRes.util <= inp.targetUtil, overridden: !!ovR };
    // alternatives: lightest frame for each flange width (forces of current analysis)
    var alts = [];
    BF.forEach(function (bf) {
      var fb = function (p) { return p.bf === bf; };
      var a = pick('col', CC, dC2, inp, g, Lt, colL, minIzC, fb), b = pick('raf', RC, dR2, inp, g, Lt, rafL, minIzR, fb);
      if (!a || !b) return;
      var ua = utilOf('col', a, dC2, inp, g, Lt, colL, true).u, ub = utilOf('raf', b, dR2, inp, g, Lt, rafL, true).u;
      alts.push({ label: 'bf ' + bf, parts: [['Column', label('col', a)], ['Rafter', label('raf', b)]], weightPerFrame: 2 * weightCol(a, g) + 2 * weightRaf(b, g, Lt),
        utils: [ua, ub], serv: serv, override: { COL: key('col', a), RAF: key('raf', b) }, current: key('col', a) === key('col', cp) && key('raf', b) === key('raf', rp) });
    });
    out.frameAlts = alts.sort(function (x, y) { return x.weightPerFrame - y.weightPerFrame; });
    out.candidates = out.candidates || {};
    out.candidates.COL = alts.map(function (a) { return a.override.COL; });
    out.candidates.RAF = alts.map(function (a) { return a.override.RAF; });
    out.candLabels = {}; alts.forEach(function (a) { out.candLabels[a.override.COL] = a.parts[0][1]; out.candLabels[a.override.RAF] = a.parts[1][1]; });
    out.candLabels[colSec.peb.key] = colSec.name; out.candLabels[rafSec.peb.key] = rafSec.name;
  }

  var api = { design: design, parse: parse, label: label, colDepth: colDepth, rafDepth: rafDepth };
  if (node) module.exports = api; else root.PEB = api;
})(this);
