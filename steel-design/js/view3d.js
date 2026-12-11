/* Minimal 3D model viewer (Tekla-style): orbit with left-drag, pan with
 * right-drag / shift-drag, zoom with the wheel. Segments: {a:[x,y,z], b:[x,y,z], c:colour, w:width}
 * Model axes: x along member, y up, z out of plane (mm or m – any consistent unit).
 */
(function (root) {
  'use strict';
  function View3D(canvas, segs, opts) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.opts = opts || {};
    this.yaw = -0.6; this.pitch = 0.35; this.zoom = 1; this.pan = [0, 0];
    this.polys = this.opts.polys || [];
    this.set(segs); this.bind(); this.draw();
  }
  View3D.prototype.set = function (segs, polys) {
    this.segs = segs || []; if (polys !== undefined) this.polys = polys || [];
    var mn = [1e18, 1e18, 1e18], mx = [-1e18, -1e18, -1e18], grow = function (p) { for (var k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); } };
    this.segs.forEach(function (s) { grow(s.a); grow(s.b); });
    (this.polys || []).forEach(function (f) { f.p.forEach(grow); });
    this.c = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
    this.r = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2], 1) / 2;
  };
  View3D.prototype.proj = function (p) {
    var x = p[0] - this.c[0], y = p[1] - this.c[1], z = p[2] - this.c[2];
    var cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    var x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
    var y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
    var W = this.cv.width, H = this.cv.height, s = Math.min(W, H) / (2.3 * this.r) * this.zoom;
    return [W / 2 + x1 * s + this.pan[0], H / 2 - y2 * s + this.pan[1], z2];
  };
  View3D.prototype.draw = function () {
    var cv = this.cv, ctx = this.ctx, self = this;
    var dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    var g = ctx.createLinearGradient(0, 0, 0, cv.height); g.addColorStop(0, '#24324a'); g.addColorStop(1, '#0d1219');
    ctx.fillStyle = g; ctx.fillRect(0, 0, cv.width, cv.height);
    // solid faces (extruded section shapes): painter's algorithm, Lambert shading, light from the viewer's upper left
    if (this.polys && this.polys.length) {
      var cyv = Math.cos(this.yaw), syv = Math.sin(this.yaw), cpv = Math.cos(this.pitch), spv = Math.sin(this.pitch);
      var lit = [-0.35, 0.75, 0.56];
      var faces = this.polys.map(function (f) {
        var P = f.p.map(function (q) { return self.proj(q); }), z = 0; P.forEach(function (q) { z += q[2]; });
        var n = f.n, x1 = n[0] * cyv + n[2] * syv, z1 = -n[0] * syv + n[2] * cyv, y2 = n[1] * cpv - z1 * spv, z2 = n[1] * spv + z1 * cpv;
        var d = Math.abs(x1 * lit[0] + y2 * lit[1] + z2 * lit[2]);
        return { P: P, z: z / P.length, k: 0.38 + 0.62 * d, c: f.c };
      });
      faces.sort(function (p, q) { return p.z - q.z; });
      ctx.lineJoin = 'round'; ctx.lineWidth = 0.6 * dpr;
      faces.forEach(function (f) {
        var c = f.c || '#9fc3ff', r = parseInt(c.slice(1, 3), 16), gg = parseInt(c.slice(3, 5), 16), b = parseInt(c.slice(5, 7), 16);
        ctx.fillStyle = 'rgb(' + Math.round(r * f.k) + ',' + Math.round(gg * f.k) + ',' + Math.round(b * f.k) + ')';
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath(); f.P.forEach(function (q, i) { if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }); ctx.closePath(); ctx.fill(); ctx.stroke();
      });
    }
    var list = this.segs.map(function (s) { var a = self.proj(s.a), b = self.proj(s.b); return { a: a, b: b, z: (a[2] + b[2]) / 2, s: s }; });
    list.sort(function (p, q) { return p.z - q.z; });
    ctx.lineCap = 'round';
    list.forEach(function (l) { ctx.strokeStyle = l.s.c || '#9fc3ff'; ctx.lineWidth = (l.s.w || 1.2) * dpr; ctx.beginPath(); ctx.moveTo(l.a[0], l.a[1]); ctx.lineTo(l.b[0], l.b[1]); ctx.stroke(); });
    // axis triad
    var o = [60 * dpr, cv.height - 60 * dpr], ax = [[1, 0, 0, '#ff6b6b', 'X'], [0, 1, 0, '#6bff8e', 'Y'], [0, 0, 1, '#6bb6ff', 'Z']];
    var cyw = Math.cos(this.yaw), syw = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    ax.forEach(function (a) {
      var x1 = a[0] * cyw + a[2] * syw, z1 = -a[0] * syw + a[2] * cyw, y2 = a[1] * cp - z1 * sp;
      ctx.strokeStyle = a[3]; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.moveTo(o[0], o[1]); ctx.lineTo(o[0] + x1 * 34 * dpr, o[1] - y2 * 34 * dpr); ctx.stroke();
      ctx.fillStyle = a[3]; ctx.font = (11 * dpr) + 'px Arial'; ctx.fillText(a[4], o[0] + x1 * 40 * dpr, o[1] - y2 * 40 * dpr);
    });
    if (this.opts.label) { ctx.fillStyle = '#cfe0ff'; ctx.font = (12 * dpr) + 'px Arial'; ctx.fillText(this.opts.label, 12 * dpr, 20 * dpr); }
  };
  View3D.prototype.bind = function () {
    var self = this, cv = this.cv, drag = null;
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    cv.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', function (e) {
      if (!drag) return; var dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
      var dpr = window.devicePixelRatio || 1;
      if (drag.pan) { self.pan[0] += dx * dpr; self.pan[1] += dy * dpr; } else { self.yaw += dx * 0.008; self.pitch = Math.max(-1.5, Math.min(1.5, self.pitch + dy * 0.008)); }
      self.draw();
    });
    cv.addEventListener('pointerup', function () { drag = null; });
    cv.addEventListener('wheel', function (e) { e.preventDefault(); self.zoom *= e.deltaY < 0 ? 1.12 : 1 / 1.12; self.draw(); }, { passive: false });
    window.addEventListener('resize', function () { self.draw(); });
  };
  View3D.prototype.preset = function (name) {
    var p = { iso: [-0.6, 0.35], front: [0, 0], top: [0, 1.5], side: [Math.PI / 2, 0] }[name] || [-0.6, 0.35];
    this.yaw = p[0]; this.pitch = p[1]; this.zoom = 1; this.pan = [0, 0]; this.draw();
  };

  /** 3D segments of the designed building (m) */
  /** faces of a member drawn with its true section: outline (profile coords) swept from pa to pb along frame F.
   *  map(p) converts a model point [x, y, z] (z up) to viewer coordinates. */
  function memberFaces(outline, F, pa, pb, colour, map) {
    var out = [];
    outline.polys.forEach(function (pl) {
      var A = pl.map(function (q) { return map([pa[0] + q[0] * F.x[0] + q[1] * F.y[0], pa[1] + q[0] * F.x[1] + q[1] * F.y[1], pa[2] + q[0] * F.x[2] + q[1] * F.y[2]]); });
      var Bq = pl.map(function (q) { return map([pb[0] + q[0] * F.x[0] + q[1] * F.y[0], pb[1] + q[0] * F.x[1] + q[1] * F.y[1], pb[2] + q[0] * F.x[2] + q[1] * F.y[2]]); });
      for (var i = 0; i < pl.length; i++) {
        var j = (i + 1) % pl.length, ex = [pl[j][0] - pl[i][0], pl[j][1] - pl[i][1]], nl = [ex[1], -ex[0]], ln = Math.hypot(nl[0], nl[1]) || 1;
        var ng = [(nl[0] * F.x[0] + nl[1] * F.y[0]) / ln, (nl[0] * F.x[1] + nl[1] * F.y[1]) / ln, (nl[0] * F.x[2] + nl[1] * F.y[2]) / ln];
        out.push({ p: [A[i], A[j], Bq[j], Bq[i]], n: map(ng, true), c: colour });
      }
      var nz = map(F.z, true); out.push({ p: A, n: nz, c: colour }); out.push({ p: Bq, n: nz, c: colour });
    });
    return out;
  }
  function buildingSegments(R) {
    var g = R.geom, fr = R.frame, segs = [], nodes = fr.model.nodes;
    for (var f = 0; f < g.nFrames; f++) {
      var z = f * g.bay;
      fr.model.members.forEach(function (m) {
        var a = nodes[m.i], b = nodes[m.j];
        var col = m.role === 'COL' ? '#5aa9ff' : m.role === 'RAF' ? '#ffb347' : m.role === 'KB' ? '#ff7b7b' : '#ffd166';
        segs.push({ a: [z, a.y, a.x], b: [z, b.y, b.x], c: col, w: m.role === 'COL' || m.role === 'RAF' ? 2.5 : 1.3 });
      });
    }
    var th = g.theta, c = Math.cos(th), sn = Math.sin(th);
    R.lay.purlinPos.forEach(function (s) {
      [[s * c, g.H + s * sn], [g.W - s * c, g.H + s * sn]].forEach(function (p) { segs.push({ a: [0, p[1], p[0]], b: [g.L, p[1], p[0]], c: '#3ddc97', w: 1 }); });
    });
    R.lay.girtPos.forEach(function (y) { [0, g.W].forEach(function (x) { segs.push({ a: [0, y, x], b: [g.L, y, x], c: '#9be15d', w: 1 }); }); });
    R.lay.bracedBays.forEach(function (b) {
      var z0 = b * g.bay, z1 = z0 + g.bay;
      [0, g.W].forEach(function (x) { segs.push({ a: [z0, 0, x], b: [z1, g.H, x], c: '#ff5d8f', w: 1 }, { a: [z0, g.H, x], b: [z1, 0, x], c: '#ff5d8f', w: 1 }); });
      [[0, g.H], [g.W / 2, g.hRidge], [g.W, g.H]].reduce(function (p, q) { segs.push({ a: [z0, p[1], p[0]], b: [z1, q[1], q[0]], c: '#ff5d8f', w: 1 }, { a: [z1, p[1], p[0]], b: [z0, q[1], q[0]], c: '#ff5d8f', w: 1 }); return q; });
    });
    [0, g.W].forEach(function (x) { segs.push({ a: [0, g.H, x], b: [g.L, g.H, x], c: '#c38bff', w: 1.6 }); });
    for (var k = 1; k < R.lay.nGableSpans; k++) [0, g.L].forEach(function (z) { var x = k * R.lay.gcs, h = g.H + Math.min(x, g.W - x) * Math.tan(th); segs.push({ a: [z, 0, x], b: [z, h, x], c: '#7fd1ff', w: 1.4 }); });
    return segs;
  }

  root.View3D = View3D; root.View3D.buildingSegments = buildingSegments; root.View3D.memberFaces = memberFaces;
})(this);
