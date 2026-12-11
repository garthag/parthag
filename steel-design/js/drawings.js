/* Drawing generator: general-arrangement and fabrication (shop) drawings on
 * A3 sheets. Every sheet is held as primitives so it can be rendered as SVG
 * or exported as an AutoCAD R12 DXF.
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var S = node ? require('./sections.js') : root.Sections;

  var W = 420, H = 297; // A3 landscape, mm
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function f0(x) { return Math.round(x); }
  function f1(x) { return (Math.round(x * 10) / 10).toString(); }

  function Sheet(o, no, title, sub) {
    this.o = o; this.no = no; this.title = title; this.sub = sub || ''; this.el = [];
  }
  Sheet.prototype = {
    line: function (x1, y1, x2, y2, c) { this.el.push({ t: 'l', p: [x1, y1, x2, y2], c: c || 'm' }); return this; },
    pl: function (pts, c, closed, fill) { this.el.push({ t: 'p', pts: pts, c: c || 'm', z: !!closed, fill: fill }); return this; },
    rect: function (x, y, w, h, c, fill) { return this.pl([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], c, true, fill); },
    circ: function (x, y, r, c) { this.el.push({ t: 'c', p: [x, y, r], c: c || 'm' }); return this; },
    text: function (x, y, s, sz, anchor, c, rot) { this.el.push({ t: 't', p: [x, y], s: String(s), sz: sz || 2.5, a: anchor || 'start', c: c || 'tx', r: rot || 0 }); return this; },
    // dimension between sheet points (x1,y1)-(x2,y2), offset (sheet mm) perpendicular, label
    // bind (optional) = { k: key, v: value in mm, ...extra } makes the dimension editable: the viewer lets the user
    // click it and type a new value, and the drawing is regenerated from the changed model (associative dimension).
    dim: function (x1, y1, x2, y2, off, label, c, bind) {
      var dx = x2 - x1, dy = y2 - y1, L = Math.sqrt(dx * dx + dy * dy); if (L < 0.01) return this;
      var nx = -dy / L, ny = dx / L;
      var a1 = [x1 + nx * off, y1 + ny * off], a2 = [x2 + nx * off, y2 + ny * off];
      var ext = off > 0 ? 1.5 : -1.5;
      this.line(x1 + nx * 1, y1 + ny * 1, a1[0] + nx * ext, a1[1] + ny * ext, 'd');
      this.line(x2 + nx * 1, y2 + ny * 1, a2[0] + nx * ext, a2[1] + ny * ext, 'd');
      this.line(a1[0], a1[1], a2[0], a2[1], 'd');
      var tk = 1.2, ux = dx / L, uy = dy / L;
      [a1, a2].forEach(function (a) { this.line(a[0] - (ux + nx) * tk / 1.4, a[1] - (uy + ny) * tk / 1.4, a[0] + (ux + nx) * tk / 1.4, a[1] + (uy + ny) * tk / 1.4, 'd'); }, this);
      var ang = Math.atan2(dy, dx) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang <= -90) ang += 180;
      var up = 1.0, tw = String(label).length * 1.25;
      if (L < tw + 1) { this._stag = (this._stag || 0) + 1; up += (this._stag % 2 ? 2.6 : 5.2); } else this._stag = 0;
      var ar = ang * Math.PI / 180;
      var tx = (a1[0] + a2[0]) / 2 + Math.sin(ar) * up, ty = (a1[1] + a2[1]) / 2 - Math.cos(ar) * up;
      this.text(tx, ty, label, 2.2, 'middle', 'dt', ang);
      if (bind && bind.k) this.el[this.el.length - 1].bind = bind;
      return this;
    },
    leader: function (x1, y1, x2, y2, label, sz) {
      this.line(x1, y1, x2, y2, 't'); this.circ(x1, y1, 0.5, 't');
      var right = x2 >= x1; this.line(x2, y2, x2 + (right ? 1 : -1) * Math.max(8, label.length * 1.3), y2, 't');
      this.text(x2 + (right ? 1 : -1), y2 - 0.8, label, sz || 2.2, right ? 'start' : 'end');
      return this;
    },
    bubble: function (x, y, s) { this.circ(x, y, 3.2, 'm'); this.text(x, y + 1, s, 2.6, 'middle', 'tx'); return this; },
    weld: function (x, y, x2, y2, label, allRound) {
      this.line(x, y, x2, y2, 't'); this.line(x2, y2, x2 + 14, y2, 't');
      this.pl([[x2 + 4, y2], [x2 + 7, y2], [x2 + 4, y2 - 3]], 't', true);
      if (allRound) this.circ(x2, y2, 1.2, 't');
      this.text(x2 + 8, y2 - 1, label, 2, 'start');
      var a = Math.atan2(y - y2, x - x2); this.pl([[x, y], [x - 2 * Math.cos(a - 0.3), y - 2 * Math.sin(a - 0.3)], [x - 2 * Math.cos(a + 0.3), y - 2 * Math.sin(a + 0.3)]], 't', true, true);
      return this;
    },
    table: function (x, y, cols, rows, rh) {
      rh = rh || 4.5; var tw = cols.reduce(function (a, c) { return a + c.w; }, 0);
      this.rect(x, y, tw, rh * (rows.length + 1), 'm');
      var cx = x; cols.forEach(function (c, i) {
        if (i) this.line(cx, y, cx, y + rh * (rows.length + 1), 't');
        this.text(cx + 1, y + rh - 1.3, c.h, 2.1, 'start', 'th'); cx += c.w;
      }, this);
      rows.forEach(function (r, ri) {
        var yy = y + rh * (ri + 1); this.line(x, yy, x + tw, yy, 't');
        var cx2 = x; cols.forEach(function (c, ci) { this.text(cx2 + 1, yy + rh - 1.3, r[ci] === undefined ? '' : r[ci], 2.0, 'start'); cx2 += c.w; }, this);
      }, this);
      return y + rh * (rows.length + 1);
    },
    frame: function () {
      var o = this.o, inp = Object.assign({}, o.inp), C = api.company || {};
      ['designer', 'checker', 'approver', 'client'].forEach(function (k) { if (!inp[k] && C[k]) inp[k] = C[k]; });
      this.rect(5, 5, W - 10, H - 10, 'b'); this.rect(15, 8, W - 23, H - 16, 'm');
      var tx = W - 8 - 150, ty = H - 8 - 42;
      this.rect(tx, ty, 150, 42, 'b');
      [8, 16, 24, 33].forEach(function (d) { this.line(tx, ty + d, tx + 150, ty + d, 't'); }, this);
      this.line(tx + 75, ty + 24, tx + 75, ty + 42, 't'); this.line(tx + 112, ty + 33, tx + 112, ty + 42, 't');
      this.text(tx + 2, ty + 5.5, (inp.projectName || 'Design of Steel Structure').toUpperCase(), 3, 'start', 'tb');
      this.text(tx + 2, ty + 13.5, 'CLIENT: ' + (inp.client || '-') + '   LOCATION: ' + (inp.location || '-'), 2.3);
      this.text(tx + 2, ty + 21.5, this.title.toUpperCase(), 3, 'start', 'tb');
      this.text(tx + 2, ty + 29, 'DRG NO: ' + this.no, 2.6, 'start', 'tb');
      this.text(tx + 77, ty + 29, 'REV: ' + (C.rev || '0') + '   SCALE: NTS   SIZE: A3', 2.3);
      if (C.name) {
        this.rect(tx, ty - 13, 150, 13, 'b', C.color || '#eef3fa');
        if (C.logo) { this.rect(tx + 2, ty - 11.5, 16, 10, 'm', '#dbe8f7'); this.text(tx + 10, ty - 4.8, String(C.logo).slice(0, 4).toUpperCase(), 3.6, 'middle', 'tb'); }
        var cx = tx + (C.logo ? 21 : 2);
        this.text(cx, ty - 7.2, String(C.name).toUpperCase(), 3.2, 'start', 'tb');
        if (C.address) this.text(cx, ty - 2.6, C.address, 1.9);
      }
      if (C.note) this.text(tx - 3, H - 10, C.note, 1.8, 'end');
      this.text(tx + 2, ty + 39, 'DRAWN: ' + (inp.designer || '-') + '  CHKD: ' + (inp.checker || '-'), 2.1);
      this.text(tx + 77, ty + 39, 'APPD: ' + (inp.approver || '-'), 2.1);
      this.text(tx + 114, ty + 39, 'JOB: ' + (inp.jobNo || '-'), 2.1);
      this.text(tx + 148, ty + 5.5, 'IS 800:2007', 2.1, 'end');
      if (this.sub) this.text(20, 15, this.sub, 2.4, 'start', 'tb');
    },
    svg: function (opts) {
      opts = opts || {};
      var out = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + (opts.width || '100%') + '" ' + (opts.height ? 'height="' + opts.height + '"' : '') + ' class="sheet" font-family="Arial, Helvetica, sans-serif">'];
      out.push('<style>.sheet .m{stroke:#111;stroke-width:.35;fill:none}.sheet .b{stroke:#111;stroke-width:.6;fill:none}.sheet .t{stroke:#333;stroke-width:.18;fill:none}.sheet .h{stroke:#555;stroke-width:.2;fill:none;stroke-dasharray:1.5 1}.sheet .c{stroke:#b02;stroke-width:.18;fill:none;stroke-dasharray:5 1 1 1}.sheet .d{stroke:#0a58ca;stroke-width:.15;fill:none}.sheet .g{stroke:#999;stroke-width:.15;fill:none;stroke-dasharray:3 1.5}.sheet .r{stroke:#c40;stroke-width:.35;fill:none}.sheet .k{stroke:#0a7;stroke-width:.4;fill:none}.sheet text{fill:#111}.sheet .dt{fill:#0a58ca}.sheet .tb{font-weight:bold}.sheet .th{font-weight:bold}.sheet .tr{fill:#c40}.sheet .tg{fill:#0a7}</style>');
      out.push('<rect width="' + W + '" height="' + H + '" fill="#fff"/>');
      this.el.forEach(function (e) {
        if (e.t === 'l') out.push('<line x1="' + f1(e.p[0]) + '" y1="' + f1(e.p[1]) + '" x2="' + f1(e.p[2]) + '" y2="' + f1(e.p[3]) + '" class="' + e.c + '"/>');
        else if (e.t === 'p') out.push('<' + (e.z ? 'polygon' : 'polyline') + ' points="' + e.pts.map(function (p) { return f1(p[0]) + ',' + f1(p[1]); }).join(' ') + '" class="' + e.c + '"' + (e.fill ? ' style="fill:' + (e.fill === true ? '#333' : e.fill) + '"' : '') + '/>');
        else if (e.t === 'c') out.push('<circle cx="' + f1(e.p[0]) + '" cy="' + f1(e.p[1]) + '" r="' + f1(Math.max(e.p[2], 0.2)) + '" class="' + e.c + '"/>');
        else if (e.t === 't') out.push('<text x="' + f1(e.p[0]) + '" y="' + f1(e.p[1]) + '" font-size="' + e.sz + '" text-anchor="' + e.a + '" class="' + e.c + (e.bind && !opts.plain && !opts.height ? ' dk" data-dk="' + esc(JSON.stringify(e.bind)).replace(/"/g, '&quot;') + '"' : '"') + (e.r ? ' transform="rotate(' + f1(e.r) + ' ' + f1(e.p[0]) + ' ' + f1(e.p[1]) + ')"' : '') + '>' + esc(e.s) + '</text>');
      });
      out.push('</svg>');
      return out.join('');
    },
    dxf: function () { return dxfWrap(this.dxfEntities(0)); },
    dxfEntities: function (dx) {
      var L = { m: 'OBJECT', b: 'BORDER', t: 'THIN', h: 'HIDDEN', c: 'CENTER', d: 'DIMS', g: 'GRID', r: 'BRACING', k: 'SECONDARY', tx: 'TEXT', dt: 'DIMS', tb: 'TEXT', th: 'TEXT', tr: 'TEXT', tg: 'TEXT' };
            var o = [];
      function Y(y) { return (H - y).toFixed(3); }
      function Xf(x) { return (x + dx).toFixed(3); }
      this.el.forEach(function (e) {
        var ly = L[e.c] || 'OBJECT';
        if (e.t === 'l') o.push('0', 'LINE', '8', ly, '10', Xf(e.p[0]), '20', Y(e.p[1]), '11', Xf(e.p[2]), '21', Y(e.p[3]));
        else if (e.t === 'p') {
          var pts = e.pts.concat(e.z ? [e.pts[0]] : []);
          for (var i = 0; i < pts.length - 1; i++) o.push('0', 'LINE', '8', ly, '10', Xf(pts[i][0]), '20', Y(pts[i][1]), '11', Xf(pts[i + 1][0]), '21', Y(pts[i + 1][1]));
        } else if (e.t === 'c') o.push('0', 'CIRCLE', '8', ly, '10', Xf(e.p[0]), '20', Y(e.p[1]), '40', e.p[2].toFixed(3));
        else if (e.t === 't') {
          var h = e.a === 'middle' ? '1' : e.a === 'end' ? '2' : '0';
          o.push('0', 'TEXT', '8', ly, '10', Xf(e.p[0]), '20', Y(e.p[1]), '40', (e.sz * 0.72).toFixed(2), '1', e.s.replace(/[^\x20-\x7E]/g, function (ch) { return { '×': 'x', '°': '%%d', 'φ': '%%c', 'ø': '%%c', '–': '-', '−': '-', '≤': '<=' }[ch] || '?'; }), '50', String(-(e.r || 0)), '72', h, '11', Xf(e.p[0]), '21', Y(e.p[1]));
        }
      });
      return o;
    }
  };
  var DXF_COL = { OBJECT: 7, BORDER: 7, THIN: 8, HIDDEN: 8, CENTER: 1, DIMS: 5, GRID: 9, BRACING: 30, SECONDARY: 3, TEXT: 7 };
  function dxfWrap(ents) {
    var o = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC',
      '0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LTYPE', '70', '1',
      '0', 'LTYPE', '2', 'CONTINUOUS', '70', '0', '3', 'Solid line', '72', '65', '73', '0', '40', '0.0', '0', 'ENDTAB',
      '0', 'TABLE', '2', 'LAYER', '70', String(Object.keys(DXF_COL).length)];
    Object.keys(DXF_COL).forEach(function (n) { o.push('0', 'LAYER', '2', n, '70', '0', '62', String(DXF_COL[n]), '6', 'CONTINUOUS'); });
    o.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');
    return o.concat(ents, ['0', 'ENDSEC', '0', 'EOF']).join('\n');
  }
  function dxfAll(sheets) { var e = []; sheets.forEach(function (sh, i) { e = e.concat(sh.dxfEntities(i * (W + 30))); }); return dxfWrap(e); }

  /** fit model box into sheet box; returns mapping (model y up) */
  function view(box, mb, opts) {
    opts = opts || {};
    var mw = mb.x1 - mb.x0, mh = mb.y1 - mb.y0;
    var sx = box.w / mw, sy = box.h / mh;
    if (!opts.free) { sx = sy = Math.min(sx, sy); }
    else { sy = Math.min(sy, opts.maxSy || sy); sx = Math.min(sx, opts.maxSx || sx); if (opts.minSy) sy = Math.max(sy, Math.min(opts.minSy, box.h / mh)); }
    var ox = box.x + (box.w - mw * sx) / 2, oy = box.y + (box.h - mh * sy) / 2;
    return { X: function (x) { return ox + (x - mb.x0) * sx; }, Y: function (y) { return oy + (mb.y1 - y) * sy; }, sx: sx, sy: sy };
  }

  function ishape(sh, cx, cy, s, sc, rot) { // section outline (I/C/Z/L/hollow) at sheet point, sc = mm->sheet
    var h = s.h * sc, b = s.b * sc, tf = Math.max(s.tf * sc, 0.4), tw = Math.max(s.tw * sc, 0.4);
    if (s.type === 'I') {
      sh.pl([[cx - b / 2, cy - h / 2], [cx + b / 2, cy - h / 2], [cx + b / 2, cy - h / 2 + tf], [cx + tw / 2, cy - h / 2 + tf], [cx + tw / 2, cy + h / 2 - tf], [cx + b / 2, cy + h / 2 - tf], [cx + b / 2, cy + h / 2], [cx - b / 2, cy + h / 2], [cx - b / 2, cy + h / 2 - tf], [cx - tw / 2, cy + h / 2 - tf], [cx - tw / 2, cy - h / 2 + tf], [cx - b / 2, cy - h / 2 + tf]], 'm', true, '#dde4ee');
    } else if (s.type === 'C' || (s.type === 'CF' && s.family === 'CF-C')) {
      var lp = s.lip ? s.lip * sc : 0;
      var x0 = cx - b / 2;
      var pts = [[x0 + b, cy - h / 2 + lp], [x0 + b, cy - h / 2], [x0, cy - h / 2], [x0, cy + h / 2], [x0 + b, cy + h / 2], [x0 + b, cy + h / 2 - lp]];
      if (!lp) pts = [[x0 + b, cy - h / 2], [x0, cy - h / 2], [x0, cy + h / 2], [x0 + b, cy + h / 2]];
      sh.pl(pts, 'b');
    } else if (s.type === 'CF') { // Z
      var l2 = s.lip * sc;
      sh.pl([[cx + b, cy - h / 2 + l2], [cx + b, cy - h / 2], [cx, cy - h / 2], [cx, cy + h / 2], [cx - b, cy + h / 2], [cx - b, cy + h / 2 - l2]], 'b');
    } else if (s.type === 'L') {
      sh.pl([[cx, cy - h / 2], [cx, cy + h / 2], [cx + b, cy + h / 2], [cx + b, cy + h / 2 - tf], [cx + tf, cy + h / 2 - tf], [cx + tf, cy - h / 2]], 'm', true, '#dde4ee');
    } else if (s.type === 'HOLLOW') {
      if (s.family === 'CHS') { sh.circ(cx, cy, h / 2, 'm'); sh.circ(cx, cy, h / 2 - tf, 'm'); }
      else { sh.rect(cx - b / 2, cy - h / 2, b, h, 'm'); sh.rect(cx - b / 2 + tf, cy - h / 2 + tf, b - 2 * tf, h - 2 * tf, 'm'); }
    } else if (s.type === 'ROD') { sh.circ(cx, cy, Math.max(h / 2, 1), 'm'); }
  }

  function partTable(sh, m, x, y, grade) {
    var rows = m.parts.map(function (p) {
      return [p.pmark || '', p.desc, p.profile + (p.isPlate && p.B ? ' × ' + p.B : ''), p.qty, p.L, grade || 'E250', p.unitWt.toFixed(1), (p.wt).toFixed(1)];
    });
    rows.push(['', 'ASSEMBLY ' + m.mark + ' – weight each (kg)', '', '', '', '', '', m.wEach.toFixed(1)]);
    sh.text(x, y - 1.5, 'ASSEMBLY BILL OF MATERIAL – ' + m.mark + '   (No. off: ' + m.qty + ')', 2.6, 'start', 'tb');
    return sh.table(x, y, [{ h: 'Pos', w: 10 }, { h: 'Description', w: 46 }, { h: 'Profile', w: 34 }, { h: 'Qty', w: 9 }, { h: 'L (mm)', w: 14 }, { h: 'Material', w: 15 }, { h: 'Wt/ea', w: 13 }, { h: 'Wt kg', w: 14 }], rows, 4.0);
  }
  function balloon(sh, x, y, tx, ty, label) {
    sh.line(x, y, tx, ty, 't'); sh.circ(x, y, 0.45, 't');
    var w = Math.max(6, label.length * 1.6 + 2);
    sh.rect(tx - w / 2, ty - 2.4, w, 4.8, 'm', '#fffbe6'); sh.text(tx, ty + 0.9, label, 2.3, 'middle', 'tb');
  }
  function mainLabel(o) { return o.system === 'TRUSS' ? 'T1/T2 trusses (' + o.groups.TC.sec.name + ' chords)' : 'Rafters ' + o.groups.RAF.sec.name; }

  function notes(sh, x, y, list) {
    sh.text(x, y, 'NOTES', 2.6, 'start', 'tb');
    list.forEach(function (n, i) { sh.text(x, y + 4 + i * 3.6, (i + 1) + '. ' + n, 2.0); });
  }

  function stdNotes(o) {
    var inp = o.inp;
    return [
      'All dimensions in mm unless noted. Do not scale.',
      'Structural steel to IS 2062 ' + inp.grade + ' (BR); sections to IS 808 / IS 4923 / IS 811.',
      'Welding by SMAW/MIG to IS 816 & IS 9595, electrodes to IS 814. Min. fillet per IS 800 Table 21.',
      'Bolts: Gr ' + inp.boltGrade + ' (moment conn.) & Gr 4.6 (secondary) to IS 1367; HSFG to IS 4000 where noted.',
      'Holes drilled/punched to IS 800 Table 19 clearances. Fabrication tolerance to IS 7215.',
      'Erection tolerance to IS 12843. Surface prep. SA 2½; 1 coat zinc phosphate primer + 2 coats enamel.'
    ];
  }

  /* ============================ GA SHEETS ============================ */
  function gaFrame(o, det) {
    if (o.system === 'PEB') return gaFramePEB(o, det);
    if (o.system === 'TRUSS') return gaFrameTruss(o, det);
    var g = o.geom, inp = o.inp, col = o.groups.COL.sec, raf = o.groups.RAF.sec;
    var sh = new Sheet(o, inp.drawingPrefix + '-GA-01', 'Typical portal frame elevation', 'TYPICAL FRAME ELEVATION  (FRAMES ON GRID 1 TO ' + g.nFrames + ')');
    sh.frame();
    var Wm = g.W * 1000, Hm = g.H * 1000, Hr = g.hRidge * 1000, th = g.theta;
    var v = view({ x: 35, y: 28, w: 340, h: 175 }, { x0: -1500, y0: -900, x1: Wm + 1500, y1: Hr + 900 });
    var X = v.X, Y = v.Y, sc = v.sx;
    // grid
    [0, Wm].forEach(function (x, i) { sh.line(X(x), Y(-700), X(x), Y(Hr + 600), 'c'); sh.circ(X(x), Y(-700) + 4, 3.5, 'm'); sh.text(X(x), Y(-700) + 5, i ? 'B' : 'A', 3, 'middle', 'tb'); });
    sh.line(X(-1200), Y(0), X(Wm + 1200), Y(0), 't'); sh.text(X(-1200), Y(0) - 1, '±0.000 FFL', 2.2);
    // columns
    [0, Wm].forEach(function (x) {
      sh.rect(X(x - col.h / 2), Y(Hm), col.h * sc, (Hm) * sc, 'm', '#e8edf5');
      var bp = det.conns.base; sh.rect(X(x - bp.L / 2), Y(0), bp.L * sc, Math.max(bp.t * sc, 0.6), 'm', '#555');
    });
    // rafters (top line from column outer top to apex)
    var ext = det.conns.knee.ext;
    function rafPts(side) {
      var s = side, xo = side < 0 ? 0 : Wm, xa = Wm / 2;
      var yTop = Hm - ext; // at column face
      var xi = xo - s * col.h / 2;
      var yTopAtOuter = yTop - (col.h / 2) * Math.tan(th) * 1; // continue line to outer face
      var dv = raf.h / Math.cos(th);
      var topA = Hm - ext + (Wm / 2 - col.h / 2) * Math.tan(th);
      return [[xi, yTop], [xa, topA], [xa, topA - dv], [xi, yTop - dv]];
    }
    [-1, 1].forEach(function (s) {
      var p = rafPts(s);
      sh.pl(p.map(function (q) { return [X(q[0]), Y(q[1])]; }), 'm', true, '#e8edf5');
      if (inp.haunch) {
        var xi = p[0][0], Lh = o.lay.haunchLen * 1000, dv = raf.h / Math.cos(th);
        var xe = xi - s * Lh, yb = p[3][1] + (Lh) * Math.tan(th);
        sh.pl([[X(xi), Y(p[3][1])], [X(xi), Y(p[3][1] - raf.h)], [X(xe), Y(yb)]], 'm', true, '#d7dfeb');
      }
    });
    // purlins
    o.lay.purlinPos.forEach(function (s) {
      [-1, 1].forEach(function (sd) {
        var xh = s * Math.cos(th) * 1000, x = sd < 0 ? xh : Wm - xh, y = Hm - ext + (xh - col.h / 2 * 0) * Math.tan(th) - col.h / 2 * Math.tan(th) + 0;
        sh.rect(X(x) - 0.8, Y(y + 10) - 2.2, 1.6, 2.2, 'k');
      });
    });
    // girts
    o.lay.girtPos.forEach(function (y) { [0, Wm].forEach(function (x, i) { sh.rect(X(x + (i ? 1 : -1) * col.h / 2) + (i ? 0 : -1.8), Y(y * 1000) - 0.8, 1.8, 1.6, 'k'); }); });
    // dims
    sh.dim(X(0), Y(-900), X(Wm), Y(-900), 6, 'SPAN ' + f0(Wm) + ' (c/c of columns)', 0, { k: 'width', v: Wm });
    sh.dim(X(-1300), Y(0), X(-1300), Y(Hm), 6, 'EAVE ' + f0(Hm), 0, { k: 'eaveHeight', v: Hm });
    sh.dim(X(Wm + 1300), Y(0), X(Wm + 1300), Y(Hr), -6, 'RIDGE ' + f0(Hr), 0, { k: 'ridge', v: Hr });
    sh.text(X(Wm * 0.25), Y(Hm + Wm * 0.25 * Math.tan(th)) - 10, 'SLOPE 1:' + inp.slopeRatio + ' (' + g.thetaDeg.toFixed(2) + '°)', 2.4, 'middle');
    // marks
    sh.leader(X(0), Y(Hm * 0.45), X(0) - 18, Y(Hm * 0.45) - 8, 'C1/C2 ' + col.name);
    sh.leader(X(Wm * 0.32), Y(Hm + Wm * 0.32 * Math.tan(th) - raf.h), X(Wm * 0.32) + 6, Y(Hm) + 14, 'R1/R2 ' + raf.name);
    sh.leader(X(Wm), Y(0), X(Wm) + 14, Y(0) + 9, 'BP1 ' + det.conns.base.L + '×' + det.conns.base.B + '×' + det.conns.base.t);
    sh.leader(X(col.h / 2 + 10), Y(Hm - 100), X(0) + 22, Y(Hm) + 24, 'EP1 knee conn. ' + det.conns.knee.nBolts + '-M' + det.conns.knee.d + ' Gr ' + inp.boltGrade);
    sh.leader(X(Wm / 2), Y(Hr - ext - 50), X(Wm / 2) + 10, Y(Hr) - 12, 'EP2 apex conn. ' + det.conns.apex.nBolts + '-M' + det.conns.apex.d);
    sh.leader(X(Wm * 0.15), Y(Hm + Wm * 0.15 * Math.tan(th) + 40), X(Wm * 0.15) - 6, Y(Hm) - 26, 'P1 purlin ' + o.groups.PUR.sec.name + ' @ ' + f0(o.lay.purlinSp * 1000) + ' c/c');
    sh.leader(X(Wm) + 1, Y(o.lay.girtPos[2] * 1000), X(Wm) + 14, Y(o.lay.girtPos[2] * 1000) - 6, 'G1 girt ' + o.groups.GRT.sec.name);
    notes(sh, 20, 222, ['Base: ' + (inp.baseType === 'fixed' ? 'FIXED (moment) base' : 'PINNED base') + '. Haunch: ' + (inp.haunch ? 'yes, ' + f0(o.lay.haunchLen * 1000) + ' long' : 'none') + '.',
      'Frames: ' + g.nFrames + ' nos @ ' + f0(g.bay * 1000) + ' c/c. Building ' + f0(g.L * 1000) + ' × ' + f0(Wm) + '.',
      'Fly braces FB1 at every ' + inp.flyBraceEvery + 'nd purlin / alternate girt to inner flange.',
      'Steel ' + inp.grade + ' to IS 2062. Design to IS 800:2007, loads IS 875 (1–5), IS 1893:2016.'].concat([]));
    return sh;
  }

  function gaRoof(o, det) {
    var g = o.geom, inp = o.inp, lay = o.lay;
    var sh = new Sheet(o, inp.drawingPrefix + '-GA-02', 'Roof framing plan', 'ROOF FRAMING PLAN – PURLINS, ROOF BRACING, SAG RODS');
    sh.frame();
    var Lm = g.L * 1000, Wm = g.W * 1000;
    var v = view({ x: 35, y: 26, w: 340, h: 180 }, { x0: -2500, y0: -3200, x1: Lm + 2500, y1: Wm + 2200 });
    var X = v.X, Y = v.Y;
    for (var i = 0; i < g.nFrames; i++) {
      var x = i * g.bay * 1000; sh.line(X(x), Y(-1500), X(x), Y(Wm + 1500), 'c');
      sh.circ(X(x), Y(Wm + 1500) - 3.5, 3.2, 'm'); sh.text(X(x), Y(Wm + 1500) - 2.6, String(i + 1), 2.6, 'middle', 'tb');
      sh.line(X(x), Y(0), X(x), Y(Wm), 'm');
    }
    [0, Wm].forEach(function (y, k) { sh.line(X(-1500), Y(y), X(Lm + 1500), Y(y), 'c'); sh.circ(X(-1500) - 3.5, Y(y), 3.2, 'm'); sh.text(X(-1500) - 3.5, Y(y) + 1, k ? 'B' : 'A', 2.6, 'middle', 'tb'); });
    sh.line(X(0), Y(Wm / 2), X(Lm), Y(Wm / 2), 'h'); sh.text(X(Lm) + 2, Y(Wm / 2) + 1, 'RIDGE', 2.2);
    var cos = Math.cos(g.theta);
    lay.purlinPos.forEach(function (s) {
      [s * cos * 1000, Wm - s * cos * 1000].forEach(function (y) { sh.line(X(0), Y(y), X(Lm), Y(y), 'k'); });
    });
    // sag rods
    for (var b = 0; b < g.nBays; b++) {
      for (var k = 1; k <= inp.sagRods; k++) {
        var xs = (b + k / (inp.sagRods + 1)) * g.bay * 1000;
        var y0 = lay.purlinPos[0] * cos * 1000, y1 = lay.purlinPos[lay.purlinPos.length - 1] * cos * 1000;
        sh.line(X(xs), Y(y0), X(xs), Y(y1), 'g'); sh.line(X(xs), Y(Wm - y0), X(xs), Y(Wm - y1), 'g');
      }
    }
    // bracing
    lay.bracedBays.forEach(function (b) {
      var x0 = b * g.bay * 1000, x1 = x0 + g.bay * 1000;
      for (var p = 0; p < lay.npSlope; p++) {
        [[p, p + 1], [2 * lay.npSlope - p - 1, 2 * lay.npSlope - p]].forEach(function (pp) {
          var ya = pp[0] * lay.panel * cos * 1000, yb = pp[1] * lay.panel * cos * 1000;
          sh.line(X(x0), Y(ya), X(x1), Y(yb), 'r'); sh.line(X(x0), Y(yb), X(x1), Y(ya), 'r');
        });
      }
      sh.text(X((x0 + x1) / 2), Y(Wm * 0.25) - 1, 'RB1', 2.4, 'middle', 'tr');
    });
    // eave struts
    sh.line(X(0), Y(0) + 0.8, X(Lm), Y(0) + 0.8, 'b'); sh.line(X(0), Y(Wm) - 0.8, X(Lm), Y(Wm) - 0.8, 'b');
    sh.text(X(Lm * 0.5), Y(0) + 4.5, 'ES1 eave strut ' + o.groups.STR.sec.name, 2.2, 'middle');
    // dims
    var xx = 0; for (i = 0; i < g.nBays; i++) { sh.dim(X(xx), Y(-1500), X(xx + g.bay * 1000), Y(-1500), -2, f0(g.bay * 1000), 0, { k: 'bay', v: g.bay * 1000, i: i }); xx += g.bay * 1000; }
    sh.dim(X(0), Y(-2600), X(Lm), Y(-2600), -3, 'OVERALL ' + f0(Lm), 0, { k: 'length', v: Lm });
    sh.dim(X(Lm + 1900), Y(0), X(Lm + 1900), Y(Wm), -4, f0(Wm), 0, { k: 'width', v: Wm });
    sh.text(20, 222, 'LEGEND', 2.6, 'start', 'tb');
    sh.line(20, 227, 32, 227, 'k'); sh.text(34, 228, 'P1 purlin ' + o.groups.PUR.sec.name + ' (' + lay.nPurlinLines + ' lines / slope @ ' + f0(lay.purlinSp * 1000) + ' along slope)', 2.1);
    sh.line(20, 231, 32, 231, 'r'); sh.text(34, 232, 'RB1 roof X-bracing ' + o.groups.RBR.sec.name + ' (tension only) – end bays', 2.1);
    sh.line(20, 235, 32, 235, 'g'); sh.text(34, 236, 'SR1 sag rod ' + o.groups.SAG.sec.name + ' – ' + inp.sagRods + ' line(s) per bay', 2.1);
    sh.line(20, 239, 32, 239, 'b'); sh.text(34, 240, 'ES1 eave strut ' + o.groups.STR.sec.name, 2.1);
    sh.line(20, 243, 32, 243, 'm'); sh.text(34, 244, mainLabel(o) + ' on grids 1–' + g.nFrames, 2.1);
    return sh;
  }

  function gaWalls(o, det) {
    var g = o.geom, inp = o.inp, lay = o.lay;
    var sh = new Sheet(o, inp.drawingPrefix + '-GA-03', 'Side & gable wall elevations', 'SIDE WALL ELEVATION (GRID A / B)                                          GABLE END ELEVATION (GRID 1 / ' + g.nFrames + ')');
    sh.frame();
    var Lm = g.L * 1000, Hm = g.H * 1000, Wm = g.W * 1000, Hr = g.hRidge * 1000;
    var v = view({ x: 22, y: 30, w: 230, h: 150 }, { x0: -1500, y0: -1500, x1: Lm + 1000, y1: Hm + 1200 });
    var X = v.X, Y = v.Y;
    for (var i = 0; i < g.nFrames; i++) {
      var x = i * g.bay * 1000; sh.line(X(x), Y(0), X(x), Y(Hm), 'm'); sh.line(X(x), Y(-500), X(x), Y(Hm + 900), 'c');
      sh.text(X(x), Y(Hm + 900) - 1, String(i + 1), 2.4, 'middle', 'tb');
    }
    sh.line(X(0), Y(Hm), X(Lm), Y(Hm), 'b');
    lay.girtPos.forEach(function (y) { sh.line(X(0), Y(y * 1000), X(Lm), Y(y * 1000), 'k'); });
    lay.bracedBays.forEach(function (b) {
      var x0 = b * g.bay * 1000, x1 = x0 + g.bay * 1000, h = Hm / lay.wbTiers;
      for (var t = 0; t < lay.wbTiers; t++) { sh.line(X(x0), Y(t * h), X(x1), Y((t + 1) * h), 'r'); sh.line(X(x0), Y((t + 1) * h), X(x1), Y(t * h), 'r'); }
      sh.text(X((x0 + x1) / 2), Y(Hm / 2) - 2, 'WB1', 2.4, 'middle', 'tr');
    });
    sh.line(X(-800), Y(0), X(Lm + 800), Y(0), 't');
    sh.dim(X(0), Y(-1100), X(Lm), Y(-1100), -3, f0(Lm), 0, { k: 'length', v: Lm });
    sh.dim(X(-1100), Y(0), X(-1100), Y(Hm), 3, f0(Hm), 0, { k: 'eaveHeight', v: Hm });
    var gy = lay.girtPos.map(function (y) { return y * 1000; });
    for (i = 0; i < gy.length; i++) sh.dim(X(Lm + 400), Y(i ? gy[i - 1] : 0), X(Lm + 400), Y(gy[i]), -2, f0(gy[i] - (i ? gy[i - 1] : 0)));
    // gable
    var v2 = view({ x: 262, y: 30, w: 140, h: 150 }, { x0: -1200, y0: -1500, x1: Wm + 1200, y1: Hr + 1000 });
    var X2 = v2.X, Y2 = v2.Y;
    sh.pl([[X2(0), Y2(0)], [X2(0), Y2(Hm)], [X2(Wm / 2), Y2(Hr)], [X2(Wm), Y2(Hm)], [X2(Wm), Y2(0)]], 'm');
    for (i = 1; i < lay.nGableSpans; i++) {
      var xg = i * lay.gcs * 1000, hg = Hm + Math.min(xg, Wm - xg) * Math.tan(g.theta);
      sh.line(X2(xg), Y2(0), X2(xg), Y2(hg), 'm'); sh.text(X2(xg) + 1, Y2(hg * 0.5), 'GC' + Math.min(i, lay.nGableSpans - i), 2, 'start');
    }
    gy.forEach(function (y) { sh.line(X2(0), Y2(y), X2(Wm), Y2(y), 'k'); });
    for (i = 0; i < lay.nGableSpans; i++) sh.dim(X2(i * lay.gcs * 1000), Y2(-900), X2((i + 1) * lay.gcs * 1000), Y2(-900), -3, f0(lay.gcs * 1000), 0, { k: 'gableColSpacing', v: lay.gcs * 1000 });
    sh.text(X2(Wm / 2), Y2(Hr) - 4, 'GABLE COLUMNS ' + o.groups.GCL.sec.name, 2.2, 'middle');
    notes(sh, 20, 222, [
      'G1 side girts ' + o.groups.GRT.sec.name + ', ' + lay.nGirtRows + ' rows @ ' + f0(lay.girtSp * 1000) + ' c/c; first girt at ' + f0(lay.girtPos[0] * 1000) + ' above FFL.',
      'WB1 wall bracing ' + o.groups.WBR.sec.name + ' in braced bays (' + lay.bracedBays.map(function (b) { return (b + 1) + '–' + (b + 2); }).join(', ') + '), ' + lay.wbTiers + ' tier(s).',
      'Gable columns connected to rafter with vertical slotted holes (no vertical load transfer).',
      'Brick/masonry dado up to ' + f0(inp.brickWall * 1000) + ' mm (by others).']);
    return sh;
  }

  function gaAnchor(o, det) {
    var g = o.geom, inp = o.inp, bp = det.conns.base, col = bp.col || o.groups.COL.sec;
    var sh = new Sheet(o, inp.drawingPrefix + '-GA-04', 'Anchor bolt layout & base plate', 'ANCHOR BOLT LAYOUT PLAN                                              BASE PLATE BP1 – PLAN & SECTION');
    sh.frame();
    var Lm = g.L * 1000, Wm = g.W * 1000;
    var v = view({ x: 25, y: 28, w: 220, h: 170 }, { x0: -2000, y0: -2000, x1: Lm + 2000, y1: Wm + 2000 });
    var X = v.X, Y = v.Y;
    for (var i = 0; i < g.nFrames; i++) {
      var x = i * g.bay * 1000; sh.line(X(x), Y(-1500), X(x), Y(Wm + 1500), 'c'); sh.text(X(x), Y(Wm + 1500) - 1.5, String(i + 1), 2.4, 'middle', 'tb');
      [0, Wm].forEach(function (y) { sh.rect(X(x) - 1.6, Y(y) - 1.2, 3.2, 2.4, 'm', '#bbb'); });
    }
    [0, Wm].forEach(function (y, k) { sh.line(X(-1500), Y(y), X(Lm + 1500), Y(y), 'c'); sh.text(X(-1500) - 2, Y(y) + 1, k ? 'B' : 'A', 2.4, 'end', 'tb'); });
    for (i = 1; i < o.lay.nGableSpans; i++) [0, Lm].forEach(function (x) { sh.rect(X(x) - 1, Y(i * o.lay.gcs * 1000) - 1, 2, 2, 't', '#ddd'); });
    sh.dim(X(0), Y(-1700), X(Lm), Y(-1700), -3, f0(Lm), 0, { k: 'length', v: Lm }); sh.dim(X(Lm + 1600), Y(0), X(Lm + 1600), Y(Wm), -3, f0(Wm), 0, { k: 'width', v: Wm });
    // base plate detail
    var sc = Math.min(120 / bp.L, 80 / bp.B, 0.25);
    var cx = 330, cy = 75;
    sh.rect(cx - bp.L * sc / 2, cy - bp.B * sc / 2, bp.L * sc, bp.B * sc, 'b');
    // column outline (plan): I-section with depth along x
    var hh = col.h * sc, bb = col.b * sc, tf = col.tf * sc, tw = col.tw * sc;
    sh.pl([[cx - hh / 2, cy - bb / 2], [cx - hh / 2 + tf, cy - bb / 2], [cx - hh / 2 + tf, cy - tw / 2], [cx + hh / 2 - tf, cy - tw / 2], [cx + hh / 2 - tf, cy - bb / 2], [cx + hh / 2, cy - bb / 2], [cx + hh / 2, cy + bb / 2], [cx + hh / 2 - tf, cy + bb / 2], [cx + hh / 2 - tf, cy + tw / 2], [cx - hh / 2 + tf, cy + tw / 2], [cx - hh / 2 + tf, cy + bb / 2], [cx - hh / 2, cy + bb / 2]], 'h', true);
    var bx = [-bp.gx / 2, bp.gx / 2], by = bp.nb > 4 ? [-bp.gy / 2, 0, bp.gy / 2] : [-bp.gy / 2, bp.gy / 2];
    if (bp.nb > 4 && !bp.fixed) by = [-bp.gy / 2, bp.gy / 2];
    var holes = []; bx.forEach(function (a) { by.forEach(function (b) { holes.push([a, b]); }); });
    holes = holes.slice(0, bp.nb);
    holes.forEach(function (p) { sh.circ(cx + p[0] * sc, cy + p[1] * sc, bp.hole * sc / 2, 'm'); sh.line(cx + p[0] * sc - 2, cy + p[1] * sc, cx + p[0] * sc + 2, cy + p[1] * sc, 'c'); });
    sh.dim(cx - bp.L * sc / 2, cy + bp.B * sc / 2, cx + bp.L * sc / 2, cy + bp.B * sc / 2, -6, f0(bp.L));
    sh.dim(cx + bp.L * sc / 2, cy - bp.B * sc / 2, cx + bp.L * sc / 2, cy + bp.B * sc / 2, -6, f0(bp.B));
    sh.dim(cx - bp.gx * sc / 2, cy - bp.B * sc / 2, cx + bp.gx * sc / 2, cy - bp.B * sc / 2, 5, f0(bp.gx));
    sh.dim(cx - bp.L * sc / 2, cy - bp.gy * sc / 2, cx - bp.L * sc / 2, cy + bp.gy * sc / 2, 6, f0(bp.gy));
    sh.text(cx, cy - bp.B * sc / 2 - 12, 'BP1 – PLAN', 2.6, 'middle', 'tb');
    // section
    var sy = 140, ssc = Math.min(sc, 70 / (bp.Ld + 300));
    var px = cx - bp.L * ssc / 2;
    sh.rect(px, sy, bp.L * ssc, Math.max(bp.t * ssc, 0.8), 'm', '#555');
    sh.rect(px - 4, sy + bp.t * ssc, bp.L * ssc + 8, bp.grout * ssc, 't', '#eee');
    sh.line(px - 12, sy + (bp.t + bp.grout) * ssc, px + bp.L * ssc + 12, sy + (bp.t + bp.grout) * ssc, 'm');
    sh.text(px + bp.L * ssc + 13, sy + (bp.t + bp.grout) * ssc + 1, 'TOP OF PEDESTAL', 1.9);
    sh.rect(cx - col.h * ssc / 2, sy - 18, col.h * ssc, 18, 'm');
    [-bp.gx / 2, bp.gx / 2].forEach(function (a) {
      var x0 = cx + a * ssc; sh.line(x0, sy - 4, x0, sy + (bp.t + bp.grout + bp.Ld) * ssc, 'b');
      sh.line(x0, sy + (bp.t + bp.grout + bp.Ld) * ssc, x0 + 4, sy + (bp.t + bp.grout + bp.Ld) * ssc, 'b');
      sh.rect(x0 - 2, sy - 3, 4, 2, 'm', '#777');
    });
    sh.dim(cx + bp.gx * ssc / 2, sy + (bp.t + bp.grout) * ssc, cx + bp.gx * ssc / 2, sy + (bp.t + bp.grout + bp.Ld) * ssc, -8, 'Ld ' + bp.Ld);
    sh.text(cx, sy - 21, 'BP1 – SECTION', 2.6, 'middle', 'tb');
    sh.weld(cx - col.h * ssc / 2, sy - 1, cx - col.h * ssc / 2 - 16, sy - 12, bp.weld + ' ALL ROUND', true);
    notes(sh, 20, 215, [
      'Base plate BP1: ' + bp.L + ' × ' + bp.B + ' × ' + bp.t + ' thk, ' + inp.grade + '. Qty ' + 2 * g.nFrames + ' nos.',
      'Anchor bolts: ' + bp.nb + ' nos M' + bp.d + ' Gr ' + bp.grade + ' per column, embedment Ld = ' + bp.Ld + ' mm (J-hook / plate).',
      'Non-shrink grout ' + bp.grout + ' mm under base plate, min 1.5 × fck of pedestal (M' + inp.fck + ').',
      'Hole in base plate ' + bp.hole + ' dia (oversize) with 6 thk plate washer welded after alignment.',
      'Design: Pu = ' + bp.Pu.toFixed(1) + ' kN, Tu = ' + bp.Tu.toFixed(1) + ' kN, Hu = ' + bp.Hu.toFixed(1) + ' kN' + (bp.fixed ? ', Mu = ' + bp.Mu.toFixed(1) + ' kNm' : '') + ' (IS 800 cl 7.4).']);
    return sh;
  }

  /* ============================ FABRICATION SHEETS ============================ */
  function fabColumn(o, det, m) {
    var inp = o.inp, s = m.sec || m.colTop, knee = m.knee, L = m.L, bpT = m.bpT, tcap = m.tcap, pb = m.peb;
    var sh = new Sheet(o, inp.drawingPrefix + '-FB-' + m.mark, 'Fabrication drawing – ' + m.mark, 'ASSEMBLY ' + m.mark + ' – ' + m.desc.toUpperCase() + '  (' + m.qty + ' NOS)   ' + (pb ? 'BUILT-UP ' + pb.dB + '→' + pb.dT + ' × ' + pb.bf + ' × ' + pb.tf + ' / ' + pb.tw : 'PROFILE ' + s.name));
    sh.frame();
    var bp = det.conns.base, tot = bpT + L + tcap;
    var v = view({ x: 30, y: 40, w: 300, h: 70 }, { x0: -200, y0: -bp.L / 2 - 120, x1: tot + 100, y1: bp.L / 2 + 120 }, { free: true, minSy: 0.09 });
    var X = v.X, Y = v.Y;
    // base plate (at x 0..bpT), member (bpT..bpT+L), cap (..)
    sh.rect(X(0), Y(bp.L / 2), (bpT) * v.sx + 0.6, bp.L * v.sy, 'm', '#666');
    if (pb) { // tapered: outer flange straight (top edge), inner flange inclined
      var d0 = pb.dB, d1 = pb.dT;
      sh.pl([[X(bpT), Y(s.h / 2)], [X(bpT + L), Y(s.h / 2)], [X(bpT + L), Y(s.h / 2 - d1)], [X(bpT), Y(s.h / 2 - d0)]], 'm', true, '#eef2f8');
      sh.line(X(bpT), Y(s.h / 2 - pb.tf), X(bpT + L), Y(s.h / 2 - pb.tf), 'h');
      sh.line(X(bpT), Y(s.h / 2 - d0 + pb.tf), X(bpT + L), Y(s.h / 2 - d1 + pb.tf), 'h');
      sh.dim(X(bpT), Y(s.h / 2), X(bpT), Y(s.h / 2 - d0), -8, f0(d0));
      sh.dim(X(bpT + L), Y(s.h / 2), X(bpT + L), Y(s.h / 2 - d1), 8, f0(d1));
      sh.text(X(bpT + L * 0.45), Y(s.h / 2 - (d0 + d1) / 4) + 1, 'WEB PL ' + pb.tw + ' (TAPERED)   FLANGES PL ' + pb.tf + ' × ' + pb.bf, 2.1, 'middle');
    } else {
      sh.rect(X(bpT), Y(s.h / 2), L * v.sx, s.h * v.sy, 'm', '#eef2f8');
      sh.line(X(bpT), Y(s.h / 2 - s.tf), X(bpT + L), Y(s.h / 2 - s.tf), 'h');
      sh.line(X(bpT), Y(-s.h / 2 + s.tf), X(bpT + L), Y(-s.h / 2 + s.tf), 'h');
    }
    sh.rect(X(bpT + L), Y(s.h / 2), tcap * v.sx + 0.6, s.h * v.sy, 'm', '#666');
    sh.line(X(-150), Y(0), X(tot + 80), Y(0), 'c');
    sh.text(X(tot + 80), Y(0) + 4, 'TOP', 2, 'end');
    // knee bolt holes (inner flange = bottom edge in this view); rows measured from top
    var top = tot;
    var stLv = knee ? [knee.ext + 10, knee.H - 25 - 10] : [];
    if (knee) {
      knee.rows.forEach(function (r) { var x = X(top - r); sh.line(x, Y(-s.h / 2) - 1.5, x, Y(-s.h / 2) + 1.5, 'm'); sh.circ(x, Y(-s.h / 2) + 3.2, 0.9, 'm'); });
      stLv.forEach(function (r) { sh.rect(X(top - r) - 0.4, Y(s.h / 2 - s.tf), 0.8, (s.h - 2 * s.tf) * v.sy, 'm', '#999'); });
    }
    if (m.kbLevel) { var xk = X(bpT + m.kbLevel); sh.rect(xk - 2, Y(-s.h / 2), 4, 5, 'm', '#bbb'); sh.text(xk, Y(-s.h / 2) + 9, 'KNEE-BRACE GUSSET @ ' + (bpT + m.kbLevel), 2, 'middle'); }
    if (m.truss) sh.text(X(tot) - 2, Y(s.h / 2) - 12, 'CAP / BEARING PLATE ' + det.conns.bearing.L + '×' + det.conns.bearing.B + '×' + tcap + ', ' + det.conns.bearing.n + ' HOLES 22φ', 2, 'end');
    // girt cleats (outer flange = top edge)
    m.girtLevels.forEach(function (gl) { var x = X(bpT + gl); sh.rect(x - 0.8, Y(s.h / 2) - 4, 1.6, 4, 'k'); });
    // dimensions (running from bottom of base plate)
    var rd = [0].concat(m.girtLevels.map(function (v2) { return bpT + v2; })), y0 = Y(s.h / 2) - 7;
    rd.forEach(function (d, i) { if (i) sh.dim(X(rd[i - 1]), y0, X(d), y0, 0.01, f0(d - rd[i - 1])); });
    sh.text(X(0), y0 - 4, 'GIRT CLEATS CL2 (outer flange) – running dims from U/S of base plate', 2.0);
    sh.dim(X(0), Y(-bp.L / 2) + 10, X(tot), Y(-bp.L / 2) + 10, -6, 'OVERALL ' + f0(tot) + '  (member cut length ' + f0(L) + ')');
    if (knee) {
    var kd = knee.rows.map(function (r) { return top - r; }).sort(function (a, b) { return a - b; });
    var yk = Y(-s.h / 2) + 8;
    for (var i = 1; i < kd.length; i++) sh.dim(X(kd[i - 1]), yk, X(kd[i]), yk, -0.01, f0(kd[i] - kd[i - 1]));
    sh.dim(X(kd[kd.length - 1]), yk, X(top), yk, -0.01, f0(top - kd[kd.length - 1]));
    sh.text(X(kd[0]) - 2, yk + 6, knee.nBolts + ' HOLES ' + knee.hole + ' φ IN INNER FLANGE @ ' + knee.gauge + ' GAUGE FOR EP1 (M' + knee.d + ' Gr ' + inp.boltGrade + ')', 2.0, 'start');
    sh.leader(X(bpT + L) + 0.3, Y(0), X(bpT + L) + 10, Y(s.h / 2) - 14, 'CP 10 THK');
    if (stLv.length) sh.leader(X(top - stLv[0]), Y(0), X(top - stLv[0]) - 30, Y(s.h / 2) - 14, 'ST1 ' + det.conns.stiffener.t + ' THK (pair)');
    }
    sh.weld(X(bpT), Y(s.h / 4), X(bpT) + 12, Y(s.h / 2) - 16, det.conns.base.weld + ' ALL ROUND', true);
    // section A-A
    var sc = Math.min(40 / s.h, 40 / s.b);
    ishape(sh, 370, 70, s, sc); sh.text(370, 70 - s.h * sc / 2 - 4, 'SECTION', 2.4, 'middle', 'tb');
    sh.text(370, 70 + s.h * sc / 2 + 5, s.name, 2.2, 'middle');
    partTable(sh, m, 20, 140, o.inp.grade);
    notes(sh, 20, 215, stdNotes(o).concat(['Mill column end square for full bearing on base plate.']));
    return sh;
  }

  function fabRafter(o, det, m) {
    var inp = o.inp, s = m.sec, L = m.L, th = o.geom.theta, tn = Math.tan(th);
    var knee = m.knee, apex = m.apex;
    var sh = new Sheet(o, inp.drawingPrefix + '-FB-' + m.mark, 'Fabrication drawing – ' + m.mark, 'ASSEMBLY ' + m.mark + ' – ' + m.desc.toUpperCase() + '  (' + m.qty + ' NOS)   PROFILE ' + s.name);
    sh.frame();
    var dh = inp.haunch ? s.h : 0;
    var v = view({ x: 30, y: 42, w: 300, h: 72 }, { x0: -knee.tp - 300, y0: -s.h / 2 - dh - 260, x1: L + apex.tp + 300, y1: s.h / 2 + 220 }, { free: true, minSy: 0.08 });
    var X = v.X, Y = v.Y, sk = s.h * tn; // plumb-cut skew over depth
    // member parallelogram: bottom-left at (0,-h/2); top-left at (sk, h/2)
    var p = [[0, -s.h / 2], [sk, s.h / 2], [L + sk, s.h / 2], [L, -s.h / 2]];
    sh.pl(p.map(function (q) { return [X(q[0]), Y(q[1])]; }), 'm', true, '#eef2f8');
    sh.line(X(sk * 0.97), Y(s.h / 2 - s.tf), X(L + sk), Y(s.h / 2 - s.tf), 'h');
    sh.line(X(0), Y(-s.h / 2 + s.tf), X(L), Y(-s.h / 2 + s.tf), 'h');
    sh.line(X(-200), Y(0), X(L + 200), Y(0), 'c');
    // knee end plate (left) skewed
    var kt = knee.tp, ex = knee.ext;
    sh.pl([[X(-kt + (s.h / 2 + ex) * tn), Y(s.h / 2 + ex)], [X((s.h / 2 + ex) * tn + 0), Y(s.h / 2 + ex)], [X(-(s.h / 2 + dh + 25) * tn + sk / 2 - sk / 2), Y(-s.h / 2 - dh - 25)], [X(-kt - (s.h / 2 + dh + 25) * tn), Y(-s.h / 2 - dh - 25)]], 'm', true, '#777');
    // apex end plate (right)
    var at = apex.tp, ea = apex.ext;
    sh.pl([[X(L + sk + ea * tn), Y(s.h / 2 + ea)], [X(L + sk + at + ea * tn), Y(s.h / 2 + ea)], [X(L + at - ea * tn), Y(-s.h / 2 - ea)], [X(L - ea * tn), Y(-s.h / 2 - ea)]], 'm', true, '#777');
    // haunch
    if (inp.haunch) {
      var Lh = m.haunchLen;
      sh.pl([[X(0), Y(-s.h / 2)], [X(-dh * tn), Y(-s.h / 2 - dh)], [X(Lh), Y(-s.h / 2)]], 'm', true, '#dde4ee');
      sh.dim(X(0), Y(-s.h / 2 - dh - 25), X(Lh), Y(-s.h / 2 - dh - 25), -5, 'HAUNCH ' + f0(Lh));
    }
    // purlin cleats on top flange
    m.purlinPos.forEach(function (x) { if (x > 0 && x < L) sh.rect(X(x + sk) - 0.7, Y(s.h / 2) - 4, 1.4, 4, 'k'); });
    var pd = [0].concat(m.purlinPos.filter(function (x) { return x > 0 && x < L; })), yy = Y(s.h / 2) - 8;
    for (var i = 1; i < pd.length; i++) sh.dim(X(pd[i - 1] + sk), yy, X(pd[i] + sk), yy, 0.01, f0(pd[i] - pd[i - 1]));
    sh.text(X(sk), yy - 4.5, 'PURLIN CLEATS CL1 – running dims along top flange from knee end', 2.0);
    // fly-brace cleats on bottom flange
    m.purlinPos.forEach(function (x, k) { if (k % inp.flyBraceEvery === 0 && x > 0 && x < L) sh.rect(X(x) - 0.6, Y(-s.h / 2), 1.2, 2.5, 't', '#aaa'); });
    if (m.mark === 'R2') {
      var lay = o.lay, cos = Math.cos(th);
      for (var k = 0; k <= lay.npSlope; k++) {
        var xg = Math.max(400, Math.min(L - 400, k * lay.panel * 1000 - 0));
        sh.rect(X(xg) - 2, Y(s.h * 0.2), 4, s.h * 0.4 * v.sy, 'r');
      }
      sh.text(X(L * 0.5), Y(0) + 1, 'GP1 ROOF-BRACING GUSSETS ON WEB (' + (lay.npSlope + 1) + ' NOS) AT PANEL POINTS', 2, 'middle', 'tr');
    }
    sh.dim(X(sk), Y(s.h / 2) - 13, X(L + sk), Y(s.h / 2) - 13, 0.01, 'CUT LENGTH ' + f0(L) + ' (along top flange)');
    sh.text(X(0) - 2, Y(-s.h / 2 - dh) + 12, 'KNEE END – PLUMB CUT ' + m.cutAngle.toFixed(2) + '° TO AXIS', 2.0, 'start');
    sh.text(X(L) + 2, Y(-s.h / 2) + 12, 'APEX END – PLUMB CUT ' + m.cutAngle.toFixed(2) + '°', 2.0, 'end');
    sh.leader(X(-kt / 2), Y(-s.h / 4), X(0) + 30, Y(-s.h / 2 - dh) + 20, 'EP1 ' + knee.Bw + '×' + knee.H + '×' + knee.tp + ' – ' + knee.nBolts + ' holes ' + knee.hole + 'φ');
    sh.leader(X(L + at / 2), Y(s.h / 4), X(L) - 14, Y(s.h / 2) - 22, 'EP2 ' + apex.Bw + '×' + apex.H + '×' + apex.tp + ' – ' + apex.nBolts + ' holes ' + apex.hole + 'φ');
    sh.weld(X(sk * 0.5 + 2), Y(s.h / 2 - 2), X(sk) + 18, Y(s.h / 2) - 24, 'FLG: ' + knee.flangeWeld + ' / WEB: ' + knee.webWeld);
    var sc = Math.min(40 / s.h, 40 / s.b);
    ishape(sh, 372, 75, s, sc); sh.text(372, 75 - s.h * sc / 2 - 4, 'SECTION', 2.4, 'middle', 'tb'); sh.text(372, 75 + s.h * sc / 2 + 5, s.name, 2.2, 'middle');
    partTable(sh, m, 20, 140, o.inp.grade);
    notes(sh, 20, 215, stdNotes(o).concat(['Rafters are L & R hand (mirror). Mark hand on web: ' + m.mark + '-L / ' + m.mark + '-R.']));
    return sh;
  }

  function fabLinear(o, det, m) {
    // purlins, girts, bracing, struts, sag rods, gable columns, fly braces
    var inp = o.inp, s = m.sec, L = m.L;
    var sh = new Sheet(o, inp.drawingPrefix + '-FB-' + m.mark, 'Fabrication drawing – ' + m.mark, 'ASSEMBLY ' + m.mark + ' – ' + m.desc.toUpperCase() + '  (' + m.qty + ' NOS)   PROFILE ' + s.name);
    sh.frame();
    var hv = s.type === 'ROD' ? Math.max(s.h, 40) : s.h;
    var v = view({ x: 30, y: 45, w: 300, h: 60 }, { x0: -150, y0: -hv / 2 - 160, x1: L + 150, y1: hv / 2 + 160 }, { free: true, minSy: 0.12 });
    var X = v.X, Y = v.Y;
    if (s.type === 'ROD') {
      sh.rect(X(0), Y(s.d / 2) - 0.6, L * v.sx, Math.max(s.d * v.sy, 1.2), 'm', '#ccd');
      var th = m.group === 'SAG' ? 50 : 150;
      [0, L - th].forEach(function (x) { sh.rect(X(x), Y(s.d / 2) - 1.2, th * v.sx, Math.max(s.d * v.sy, 1.2) + 1.2, 'h'); });
      sh.text(X(th / 2), Y(s.d / 2) - 4, 'THREAD ' + th, 2, 'middle');
      sh.text(X(L - th / 2), Y(s.d / 2) - 4, 'THREAD ' + th, 2, 'middle');
      if (m.group !== 'SAG') sh.text(X(L / 2), Y(-s.d / 2) + 8, 'WITH TURNBUCKLE AT MID-LENGTH FOR PRE-TENSIONING; HILLSIDE WASHER + 2 NUTS EACH END', 2, 'middle');
    } else {
      sh.rect(X(0), Y(s.h / 2), L * v.sx, s.h * v.sy, 'm', '#eef2f8');
      if (s.type !== 'HOLLOW') { sh.line(X(0), Y(s.h / 2 - s.tf), X(L), Y(s.h / 2 - s.tf), 'h'); if (s.type !== 'L') sh.line(X(0), Y(-s.h / 2 + s.tf), X(L), Y(-s.h / 2 + s.tf), 'h'); }
      var cl = m.cleat, gus = m.gus;
      var holeSets = [];
      if (cl) {
        var ys = []; for (var i = 0; i < cl.n; i++) ys.push(-((cl.n - 1) * cl.pitch) / 2 + i * cl.pitch);
        [35, L - 35].forEach(function (x) { ys.forEach(function (y) { holeSets.push([x, y, cl.hole]); }); });
        if (m.sag) for (var k = 1; k <= m.sag; k++) holeSets.push([L * k / (m.sag + 1), s.h / 2 - 40, o.groups.SAG.sec.d + 2]);
      } else if (gus && !m.rod) {
        for (i = 0; i < gus.n; i++) { holeSets.push([gus.edge + i * gus.pitch, 0, gus.hole]); holeSets.push([L - gus.edge - i * gus.pitch, 0, gus.hole]); }
      } else if (m.group === 'STR') {
        sh.rect(X(0) - 0.8, Y(s.h / 2 + 30), 0.8, (s.h + 60) * v.sy, 'm', '#777'); sh.rect(X(L), Y(s.h / 2 + 30), 0.8, (s.h + 60) * v.sy, 'm', '#777');
        sh.text(X(L) + 2, Y(s.h / 2 + 30) - 1, 'PL1 END PLATE 10 THK, 4 HOLES 18φ', 2, 'end');
      } else if (m.group === 'GCL') {
        sh.rect(X(0) - 0.8, Y(s.h / 2 + 50), 0.8, (s.h + 100) * v.sy, 'm', '#777');
        m.girtLevels.forEach(function (gl) { if (gl < L) sh.rect(X(gl) - 0.8, Y(s.h / 2) - 4, 1.6, 4, 'k'); });
        sh.text(X(L) - 2, Y(-s.h / 2) + 8, 'TOP CLEAT WITH 2 VERTICAL SLOTTED HOLES 18 × 40 (ALLOW RAFTER DEFLECTION)', 2, 'end');
      }
      holeSets.forEach(function (h) { sh.circ(X(h[0]), Y(h[1]), Math.max(h[2] * v.sy / 2, 0.6), 'm'); });
      var xs = holeSets.map(function (h) { return h[0]; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort(function (a, b) { return a - b; });
      if (xs.length) {
        var all = [0].concat(xs, [L]), yy = Y(s.h / 2) - 6;
        for (i = 1; i < all.length; i++) sh.dim(X(all[i - 1]), yy, X(all[i]), yy, 0.01, f0(all[i] - all[i - 1]));
        if (cl) sh.text(X(0), Y(-s.h / 2) + 7, 'END HOLES ' + cl.n + ' × ' + cl.hole + 'φ EACH END @ ' + f0(cl.pitch) + ' PITCH (M' + cl.d + ' Gr 4.6)' + (m.sag ? '; SAG-ROD HOLE ' + (o.groups.SAG.sec.d + 2) + 'φ' : ''), 2.0);
      }
    }
    sh.dim(X(0), Y(-hv / 2) + 13, X(L), Y(-hv / 2) + 13, -0.01, 'CUT LENGTH ' + f0(L));
    var sc = Math.min(40 / Math.max(s.h, 60), 40 / Math.max(s.b, 60));
    ishape(sh, 372, 75, s, sc); sh.text(372, 48, 'SECTION', 2.4, 'middle', 'tb'); sh.text(372, 104, s.name, 2.2, 'middle');
    partTable(sh, m, 20, 140, o.inp.grade);
    notes(sh, 20, 215, stdNotes(o).concat(s.coldFormed ? ['Cold-formed sections roll-formed to length, pre-galvanised / primed (IS 811).'] : []));
    return sh;
  }

  function connSheet(o, det) {
    var inp = o.inp, c = det.conns, raf = o.groups.RAF.sec;
    var sh = new Sheet(o, inp.drawingPrefix + '-FB-CN', 'Connection plate details', 'CONNECTION PLATE DETAILS – END PLATES, GUSSETS, CLEATS');
    sh.frame();
    function plate(x, y, title, P, holes, sc) {
      sh.text(x + P.B * sc / 2, y - 3, title, 2.4, 'middle', 'tb');
      sh.rect(x, y, P.B * sc, P.H * sc, 'b', '#f3f5f9');
      holes.forEach(function (h) { sh.circ(x + h[0] * sc, y + h[1] * sc, Math.max(h[2] * sc / 2, 0.6), 'm'); });
      sh.dim(x, y + P.H * sc, x + P.B * sc, y + P.H * sc, -4, f0(P.B));
      sh.dim(x + P.B * sc, y, x + P.B * sc, y + P.H * sc, -4, f0(P.H));
      var ys = holes.map(function (h) { return h[1]; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).sort(function (a, b) { return a - b; });
      var all = [0].concat(ys, [P.H]);
      for (var i = 1; i < all.length; i++) sh.dim(x, y + all[i - 1] * sc, x, y + all[i] * sc, 3, f0(all[i] - all[i - 1]));
      sh.text(x + P.B * sc / 2, y + P.H * sc + 9, P.note, 2, 'middle');
    }
    var k = c.knee, a = c.apex;
    var sc1 = Math.min(115 / Math.max(k.H, a.H), 0.15);
    function eph(ep) { var hs = []; ep.rows.forEach(function (r) { hs.push([ep.Bw / 2 - ep.gauge / 2, r, ep.hole]); hs.push([ep.Bw / 2 + ep.gauge / 2, r, ep.hole]); }); return hs; }
    plate(40, 35, 'EP1 – KNEE END PLATE', { B: k.Bw, H: k.H, note: 'PL ' + k.tp + ' THK, ' + k.nBolts + ' HOLES ' + k.hole + 'φ, GAUGE ' + k.gauge + ', M' + k.d + ' Gr ' + inp.boltGrade }, eph(k), sc1);
    if (c.splice) plate(165, 35, 'SP1 – SPLICE PLATE', { B: c.splice.Bw, H: c.splice.H, note: 'PL ' + c.splice.tp + ', ' + c.splice.nBolts + ' × M' + c.splice.d }, eph(c.splice), sc1);
    plate(120, 35, 'EP2 – APEX END PLATE', { B: a.Bw, H: a.H, note: 'PL ' + a.tp + ' THK, ' + a.nBolts + ' HOLES ' + a.hole + 'φ, M' + a.d + ' Gr ' + inp.boltGrade }, eph(a), sc1);
    // gussets
    [c.rbGusset, c.wbGusset].forEach(function (gp, i) {
      if (c.splice && i === 0) return;
      var hs = gp.type === 'rod' ? [[gp.B / 2, gp.L / 2, gp.hole]] : (function () { var r = []; for (var j = 0; j < gp.n; j++) r.push([gp.gaugeLine, gp.edge + j * gp.pitch, gp.hole]); return r; })();
      plate(205 + i * 60, 35, gp.mark + ' – ' + (i ? 'WALL' : 'ROOF') + ' BRACING GUSSET', { B: gp.B, H: gp.L, note: 'PL ' + gp.t + ' THK, T = ' + gp.T.toFixed(1) + ' kN' }, hs, Math.min(0.3, 90 / gp.L));
      sh.text(205 + i * 60, 35 + gp.L * Math.min(0.3, 90 / gp.L) + 14, 'WELD: ' + gp.weld, 1.8);
    });
    [c.purlinCleat, c.girtCleat].forEach(function (cl, i) {
      var hs = []; for (var j = 0; j < cl.n; j++) hs.push([65, cl.edge + j * cl.pitch, cl.hole]);
      plate(335 + i * 32, 35, cl.mark + (i ? ' GIRT' : ' PURLIN') + ' CLEAT', { B: cl.w, H: cl.h, note: 'PL ' + cl.t + ', M' + cl.d }, hs, 0.22);
    });
    var st = c.stiffener;
    sh.text(335, 110, 'ST1 – COLUMN WEB STIFFENER', 2.4, 'start', 'tb');
    sh.text(335, 115, 'PL ' + st.t + ' × ' + st.w + ' × ' + st.h + ', ' + st.n + ' nos per column', 2.1);
    sh.text(335, 119, 'Fit to bear on flanges; 6 mm fillet both sides', 2.1);
    var rows = [
      ['EP1 Knee', k.M.toFixed(1), k.V.toFixed(1), 'M' + k.d + ' ' + inp.boltGrade, k.nBolts, k.Tb.toFixed(1) + ' / ' + k.Tdb.toFixed(1), k.inter.toFixed(2), k.tp, k.flangeWeld],
      ['EP2 Apex', a.M.toFixed(1), a.V.toFixed(1), 'M' + a.d + ' ' + inp.boltGrade, a.nBolts, a.Tb.toFixed(1) + ' / ' + a.Tdb.toFixed(1), a.inter.toFixed(2), a.tp, a.flangeWeld]
    ];
    sh.text(20, 170, 'MOMENT CONNECTION DESIGN SUMMARY (IS 800 cl 10.3, 10.4, 10.5)', 2.6, 'start', 'tb');
    sh.table(20, 172, [{ h: 'Joint', w: 22 }, { h: 'M kNm', w: 16 }, { h: 'V kN', w: 14 }, { h: 'Bolt', w: 22 }, { h: 'Nos', w: 10 }, { h: 'Tb/Tdb kN', w: 26 }, { h: '(V/Vd)²+(T/Td)²', w: 28 }, { h: 'tp mm', w: 13 }, { h: 'Flange weld', w: 55 }], rows, 4.5);
    notes(sh, 20, 215, stdNotes(o));
    return sh;
  }

  /* ============================ PEB & TRUSS GA ============================ */
  function memberOutline(sh, X, Y, a, b, d0, d1, fill, flipOuter) {
    // quadrilateral of depth d0 at a, d1 at b, centred on the workline a-b (model mm)
    var dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
    sh.pl([[X(a.x + nx * d0 / 2), Y(a.y + ny * d0 / 2)], [X(b.x + nx * d1 / 2), Y(b.y + ny * d1 / 2)], [X(b.x - nx * d1 / 2), Y(b.y - ny * d1 / 2)], [X(a.x - nx * d0 / 2), Y(a.y - ny * d0 / 2)]], 'm', true, fill || '#e8edf5');
  }
  function gridAB(sh, X, Y, Wm, y0, y1) {
    [0, Wm].forEach(function (x, i) { sh.line(X(x), Y(y0), X(x), Y(y1), 'c'); sh.circ(X(x), Y(y0) + 4, 3.5, 'm'); sh.text(X(x), Y(y0) + 5, i ? 'B' : 'A', 3, 'middle', 'tb'); });
  }
  function gaFramePEB(o, det) {
    var g = o.geom, inp = o.inp, fr = o.frame, model = fr.model, cp = o.groups.COL.sec.peb.p, rp = o.groups.RAF.sec.peb.p, Lt = o.groups.RAF.sec.peb.Lt;
    var sh = new Sheet(o, inp.drawingPrefix + '-GA-01', 'Typical PEB frame elevation', 'TYPICAL PEB FRAME ELEVATION – TAPERED BUILT-UP MEMBERS (GRIDS 1 TO ' + g.nFrames + ')');
    sh.frame();
    var Wm = g.W * 1000, Hm = g.H * 1000, Hr = g.hRidge * 1000;
    var v = view({ x: 35, y: 28, w: 340, h: 172 }, { x0: -1500, y0: -900, x1: Wm + 1500, y1: Hr + 900 }), X = v.X, Y = v.Y;
    gridAB(sh, X, Y, Wm, -700, Hr + 600);
    sh.line(X(-1200), Y(0), X(Wm + 1200), Y(0), 't'); sh.text(X(-1200), Y(0) - 1, '±0.000 FFL', 2.2);
    var P = (window_peb());
    model.members.forEach(function (m) {
      var a = model.nodes[m.i], b = model.nodes[m.j], d0, d1;
      if (m.role === 'COL') { d0 = P.colDepth(cp, g.H, m.meta.y0); d1 = P.colDepth(cp, g.H, m.meta.y1); }
      else { d0 = P.rafDepth(rp, Lt, m.meta.s0); d1 = P.rafDepth(rp, Lt, m.meta.s1); }
      memberOutline(sh, X, Y, { x: a.x * 1000, y: a.y * 1000 }, { x: b.x * 1000, y: b.y * 1000 }, d0, d1);
    });
    var bp = det.conns.base; [0, Wm].forEach(function (x) { sh.rect(X(x - bp.L / 2), Y(0), bp.L * v.sx, Math.max(bp.t * v.sx, 0.6), 'm', '#555'); });
    // splice marks
    var c = Math.cos(g.theta), sn = Math.sin(g.theta);
    [[Lt * c * 1000, 1], [Wm - Lt * c * 1000, -1]].forEach(function (q) { var y = Hm + Lt * sn * 1000; sh.circ(X(q[0]), Y(y), 1.2, 'r'); sh.text(X(q[0]), Y(y) - 4, 'SP1 SPLICE', 2, 'middle', 'tr'); });
    o.lay.purlinPos.forEach(function (s) { [s * c * 1000, Wm - s * c * 1000].forEach(function (x) { sh.rect(X(x) - 0.8, Y(Hm + Math.min(x, Wm - x) * Math.tan(g.theta) + rp.dK / 2 / c) - 2.2, 1.6, 2.2, 'k'); }); });
    sh.dim(X(0), Y(-900), X(Wm), Y(-900), 6, 'SPAN ' + f0(Wm) + ' (c/c of columns)', 0, { k: 'width', v: Wm });
    sh.dim(X(-1300), Y(0), X(-1300), Y(Hm), 6, 'EAVE ' + f0(Hm), 0, { k: 'eaveHeight', v: Hm });
    sh.dim(X(Wm + 1300), Y(0), X(Wm + 1300), Y(Hr), -6, 'RIDGE ' + f0(Hr), 0, { k: 'ridge', v: Hr });
    sh.dim(X(0), Y(Hm + 1800), X(Lt * c * 1000), Y(Hm + Lt * sn * 1000 + 1800), -3, 'TAPER ' + f0(Lt * 1000) + ' (along slope)');
    sh.leader(X(0), Y(Hm * 0.4), X(0) + 25, Y(Hm * 0.4) - 10, 'C1/C2 ' + o.groups.COL.sec.name);
    sh.leader(X(Wm * 0.22), Y(Hm + Wm * 0.22 * Math.tan(g.theta)), X(Wm * 0.22) + 4, Y(Hm) + 18, 'RK1/RK2 ' + o.groups.RAF.sec.name);
    sh.leader(X(Wm * 0.4), Y(Hm + Wm * 0.4 * Math.tan(g.theta)), X(Wm * 0.4) + 8, Y(Hm) + 30, 'RM1/RM2 BU ' + rp.dM + ' × ' + rp.bf + ' × ' + rp.tf + '/' + rp.tw);
    sh.leader(X(Wm), Y(0), X(Wm) + 14, Y(0) + 9, 'BP1 ' + bp.L + '×' + bp.B + '×' + bp.t);
    sh.leader(X(cp.dT / 2), Y(Hm - 150), X(0) + 30, Y(Hm) + 46, 'EP1 knee ' + det.conns.knee.nBolts + '-M' + det.conns.knee.d + ' Gr ' + inp.boltGrade);
    sh.leader(X(Wm / 2), Y(Hr - 100), X(Wm / 2) + 10, Y(Hr) - 12, 'EP2 apex ' + det.conns.apex.nBolts + '-M' + det.conns.apex.d);
    notes(sh, 20, 222, ['Built-up members: flanges & webs from IS 2062 ' + inp.grade + ' plates, web-flange weld ' + det.conns.webWeld.s + ' mm continuous fillet both sides (SAW).',
      'Column ' + (inp.baseType === 'fixed' ? 'uniform (fixed base)' : 'tapered ' + cp.dB + ' → ' + cp.dT + ' (pinned base)') + '; rafter tapered ' + rp.dK + ' → ' + rp.dM + ' over ' + f0(Lt * 1000) + ' mm.',
      'Rafter shipped in 2 pieces per half: RK (knee) + RM (apex), bolted splice SP1 ' + det.conns.splice.nBolts + '-M' + det.conns.splice.d + '.',
      'Frames: ' + g.nFrames + ' nos @ ' + f0(g.bay * 1000) + ' c/c. Design to IS 800:2007, loads IS 875 (1–5), IS 1893:2016.']);
    return sh;
  }
  function window_peb() { return node ? require('./peb.js') : root.PEB; }

  function gaFrameTruss(o, det) {
    var g = o.geom, inp = o.inp, fr = o.frame, model = fr.model, col = o.groups.COL.sec;
    var sh = new Sheet(o, inp.drawingPrefix + '-GA-01', 'Typical truss frame elevation', 'TYPICAL ' + (det.marks.filter(function (m) { return m.mark === 'T1' || m.mark === 'T2'; })[0] || { desc: 'TRUSS' }).desc.toUpperCase() + ' ON COLUMNS (GRIDS 1 TO ' + g.nFrames + ')');
    sh.frame();
    var Wm = g.W * 1000, Hm = g.H * 1000, Hr = g.hRidge * 1000;
    var v = view({ x: 35, y: 28, w: 340, h: 172 }, { x0: -1500, y0: -900, x1: Wm + 1500, y1: Hr + 900 }), X = v.X, Y = v.Y;
    gridAB(sh, X, Y, Wm, -700, Hr + 600);
    sh.line(X(-1200), Y(0), X(Wm + 1200), Y(0), 't'); sh.text(X(-1200), Y(0) - 1, '±0.000 FFL', 2.2);
    model.members.forEach(function (m) {
      var a = model.nodes[m.i], b = model.nodes[m.j];
      if (m.role === 'COL') memberOutline(sh, X, Y, { x: a.x * 1000, y: a.y * 1000 }, { x: b.x * 1000, y: b.y * 1000 }, col.h, col.h);
      else sh.line(X(a.x * 1000), Y(a.y * 1000), X(b.x * 1000), Y(b.y * 1000), m.role === 'WEB' ? 'm' : m.role === 'KB' ? 'r' : 'b');
    });
    model.nodes.forEach(function (n, i) { if (!n.fix && model.members.some(function (m) { return m.pin && (m.i === i || m.j === i); })) sh.circ(X(n.x * 1000), Y(n.y * 1000), 0.7, 'm'); });
    var bp = det.conns.base; [0, Wm].forEach(function (x) { sh.rect(X(x - bp.L / 2), Y(0), bp.L * v.sx, Math.max(bp.t * v.sx, 0.6), 'm', '#555'); });
    // member axial forces (envelope) on the left half
    var env = fr.axial;
    model.members.forEach(function (m, mi) {
      if (!m.pin) return; var a = model.nodes[m.i], b = model.nodes[m.j]; if ((a.x + b.x) / 2 > g.W / 2 + 1e-6) return;
      var e = env[mi], lab = (e.T >= e.C ? '+' + e.T.toFixed(0) : '−' + e.C.toFixed(0));
      sh.text(X((a.x + b.x) / 2 * 1000), Y((a.y + b.y) / 2 * 1000) - 0.8, lab, 1.7, 'middle', e.T >= e.C ? 'tg' : 'tr');
    });
    var tg = model.tg;
    var bx = tg.bottom.map(function (n) { return model.nodes[n].x * 1000; }).sort(function (a, b) { return a - b; }).filter(function (x, i, arr) { return i === 0 || x - arr[i - 1] > 1; });
    for (var i = 1; i < bx.length; i++) sh.dim(X(bx[i - 1]), Y(-450), X(bx[i]), Y(-450), -2, f0(bx[i] - bx[i - 1]));
    sh.dim(X(0), Y(-900), X(Wm), Y(-900), 6, 'SPAN ' + f0(Wm) + ' (c/c of columns)', 0, { k: 'width', v: Wm });
    sh.dim(X(-1300), Y(0), X(-1300), Y(Hm), 6, 'EAVE (TRUSS SEAT) ' + f0(Hm), 0, { k: 'eaveHeight', v: Hm });
    sh.dim(X(Wm + 1300), Y(Hm), X(Wm + 1300), Y(Hr), -6, 'RISE ' + f0(Hr - Hm), 0, { k: 'rise', v: Hr - Hm });
    sh.text(X(Wm * 0.25), Y(Hr + 500), 'SLOPE 1:' + inp.slopeRatio + ' (' + g.thetaDeg.toFixed(2) + '°)   AXIAL FORCE ENVELOPE (kN): + TENSION / − COMPRESSION', 2.2, 'start');
    sh.leader(X(0), Y(Hm * 0.4), X(0) - 20, Y(Hm * 0.4) - 10, 'C1/C2 ' + col.name);
    notes(sh, 20, 222, [
      'Top chord ' + o.groups.TC.sec.name + ', bottom chord ' + o.groups.BC.sec.name + ', webs ' + o.groups.WEB.sec.name + (o.groups.KB ? ', knee brace ' + o.groups.KB.sec.name : '') + '.',
      'Truss connections: ' + (det.truss.bolted ? 'bolted Gr 4.6 through gusset plates (see SD-FB-T1, gusset sheets)' : 'welded to gusset plates') + '. Purlins at panel points.',
      'Bottom-chord longitudinal ties BT1 at ≈ ' + f0((inp.bcRestraint > 0 ? inp.bcRestraint : g.W / 3) * 1000) + ' mm c/c (restraint against uplift).',
      'Column base ' + inp.baseType + '; truss seated on cap plate with ' + det.conns.bearing.n + '-M20 (slotted at one end for expansion).']);
    return sh;
  }

  /* ============================ PEB RAFTER SEGMENTS ============================ */
  function fabPebRafter(o, det, m) {
    var inp = o.inp, rp = m.peb, L = m.L, th = o.geom.theta, tn = Math.tan(th), A = m.seg === 'A';
    var d0 = A ? rp.dK : rp.dM, d1 = rp.dM;
    var sh = new Sheet(o, inp.drawingPrefix + '-FB-' + m.mark, 'Fabrication drawing – ' + m.mark, 'ASSEMBLY ' + m.mark + ' – ' + m.desc.toUpperCase() + '  (' + m.qty + ' NOS)   BUILT-UP ' + d0 + (A ? '→' + d1 : '') + ' × ' + rp.bf + ' × ' + rp.tf + ' / ' + rp.tw);
    sh.frame();
    var v = view({ x: 30, y: 42, w: 300, h: 72 }, { x0: -300, y0: -Math.max(d0, d1) - 250, x1: L + 300, y1: 250 }, { free: true, minSy: 0.07 }), X = v.X, Y = v.Y;
    // top flange straight at y=0, bottom inclined; start end plumb (A: knee) or square (B: splice)
    var sk0 = A ? d0 * tn : 0, sk1 = A ? 0 : d1 * tn;
    sh.pl([[X(0), Y(-d0)], [X(sk0), Y(0)], [X(L + 0), Y(0)], [X(L - sk1), Y(-d1)]], 'm', true, '#eef2f8');
    sh.line(X(sk0), Y(-rp.tf), X(L), Y(-rp.tf), 'h'); sh.line(X(0), Y(-d0 + rp.tf), X(L - sk1), Y(-d1 + rp.tf), 'h');
    var ep0 = A ? m.knee : m.splice, ep1 = A ? m.splice : m.apex;
    sh.rect(X(0) - 1.2, Y(ep0.ext * 0.3), 1.2, (d0 + ep0.ext * 0.6) * v.sy, 'm', '#777');
    sh.rect(X(L), Y(ep1.ext * 0.3), 1.2, (d1 + ep1.ext * 0.6) * v.sy, 'm', '#777');
    m.purlinPos.forEach(function (x) { if (x > 0 && x < L) sh.rect(X(x) - 0.7, Y(0) - 4, 1.4, 4, 'k'); });
    var pd = [0].concat(m.purlinPos.filter(function (x) { return x > 0 && x < L; })), yy = Y(0) - 8;
    for (var i = 1; i < pd.length; i++) sh.dim(X(pd[i - 1]), yy, X(pd[i]), yy, 0.01, f0(pd[i] - pd[i - 1]));
    sh.dim(X(0), Y(0) - 14, X(L), Y(0) - 14, 0.01, 'CUT LENGTH ' + f0(L) + ' (top flange)');
    sh.dim(X(-150), Y(0), X(-150), Y(-d0), -6, f0(d0)); sh.dim(X(L + 150), Y(0), X(L + 150), Y(-d1), 6, f0(d1));
    balloon(sh, X(L * 0.3), Y(-rp.tf / 2), X(L * 0.3) + 6, Y(0) - 22, (m.parts[0] || {}).pmark || 'p');
    balloon(sh, X(L * 0.5), Y(-(d0 + d1) / 4), X(L * 0.5) + 8, Y(-Math.max(d0, d1)) + 16, (m.parts[1] || {}).pmark || 'p');
    sh.text(X(0), Y(-Math.max(d0, d1)) + 24, (A ? 'KNEE END: EP1 ' + ep0.Bw + '×' + ep0.H + '×' + ep0.tp + ' (plumb ' + m.cutAngle.toFixed(2) + '°)' : 'SPLICE END: SP1 ' + ep0.Bw + '×' + ep0.H + '×' + ep0.tp) +
      '    ' + (A ? 'SPLICE END: SP1 ' + ep1.Bw + '×' + ep1.H + '×' + ep1.tp + ' (square)' : 'APEX END: EP2 ' + ep1.Bw + '×' + ep1.H + '×' + ep1.tp + ' (plumb)'), 2.1);
    sh.weld(X(L * 0.6), Y(-rp.tf), X(L * 0.6) + 10, Y(0) - 28, 'WEB–FLANGE ' + det.conns.webWeld.s + ' mm CONT. BOTH SIDES (SAW)');
    var sc = Math.min(40 / d0, 40 / rp.bf); ishape(sh, 372, 75, S.builtUp(d0, rp.bf, rp.tf, rp.tw), sc); sh.text(372, 75 - d0 * sc / 2 - 4, 'SECTION', 2.4, 'middle', 'tb');
    partTable(sh, m, 20, 140, inp.grade);
    notes(sh, 20, 215, stdNotes(o).concat(['Rafter segments are L & R hand (mirror). Match-mark splice plates before dispatch.']));
    return sh;
  }

  /* ============================ TRUSS ASSEMBLY ============================ */
  function fabTruss(o, det, m) {
    var inp = o.inp, T = m.truss, model = T.model, nodes = model.nodes;
    var sh = new Sheet(o, inp.drawingPrefix + '-FB-' + m.mark, 'Fabrication drawing – ' + m.mark, 'ASSEMBLY ' + m.mark + ' – ' + m.desc.toUpperCase() + '  (' + m.qty + ' NOS)');
    sh.frame();
    var Wm = T.span, ys = nodes.filter(function (n) { return !n.fix; }).map(function (n) { return n.y * 1000; });
    var y0 = Math.min.apply(null, model.tg.bottom.map(function (b) { return nodes[b].y * 1000; })), y1 = Math.max.apply(null, ys);
    var v = view({ x: 25, y: 30, w: 370, h: 95 }, { x0: -300, y0: y0 - 500, x1: Wm + 300, y1: y1 + 400 }), X = v.X, Y = v.Y;
    // gussets
    T.gussets.forEach(function (gs) { sh.pl(gs.poly.map(function (q) { return [X(gs.x + q[0]), Y(gs.y + q[1])]; }), 't', true, '#f3e7c9'); });
    model.members.forEach(function (mm, mi) {
      if (!mm.pin || mm.role === 'KB') return;
      var a = nodes[mm.i], b = nodes[mm.j], s = mm.sec, w = (s.leg || s.h);
      var e = T.memEnd[mi] || {}, sa = e[mm.i] ? e[mm.i].setback : 0, sb = e[mm.j] ? e[mm.j].setback : 0;
      var ax = a.x * 1000, ay = a.y * 1000, bx = b.x * 1000, by = b.y * 1000, L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L;
      memberOutline(sh, X, Y, { x: ax + ux * sa, y: ay + uy * sa }, { x: bx - ux * sb, y: by - uy * sb }, w, w, mm.role === 'WEB' ? '#dde4ee' : '#c9d6ea');
      if (mm.role === 'WEB' && (a.x + b.x) / 2 <= Wm / 2000 + 1e-6) balloon(sh, X((ax + bx) / 2), Y((ay + by) / 2), X((ax + bx) / 2) + 3, Y((ay + by) / 2) + 6, mm.partMark || 'w');
    });
    T.gussets.forEach(function (gs) { gs.holes.forEach(function (h) { sh.circ(X(gs.x + h[0]), Y(gs.y + h[1]), 0.45, 'm'); }); if (gs.x <= Wm / 2 + 1) sh.text(X(gs.x), Y(gs.y) + (gs.y > y0 + 1 ? -3.5 : 6), gs.mark, 1.9, 'middle', 'tr'); });
    // dims
    var bx = model.tg.bottom.map(function (n) { return nodes[n].x * 1000; }).sort(function (a, b) { return a - b; }).filter(function (x, i, arr) { return i === 0 || x - arr[i - 1] > 1; });
    for (var i = 1; i < bx.length; i++) sh.dim(X(bx[i - 1]), Y(y0 - 300), X(bx[i]), Y(y0 - 300), -2, f0(bx[i] - bx[i - 1]));
    sh.dim(X(0), Y(y0 - 480), X(Wm), Y(y0 - 480), -2, 'SPAN (WORK POINTS) ' + f0(Wm), 0, { k: 'width', v: Wm });
    var apex = nodes[model.apexNode];
    sh.dim(X(Wm + 150), Y(y0), X(Wm + 150), Y(apex.y * 1000), -5, f0(apex.y * 1000 - y0));
    sh.text(X(Wm / 2), Y(y1 + 300), 'TOP CHORD ' + o.groups.TC.sec.name + ' (CONT. ' + T.tcCut + ' EACH SIDE)   BOTTOM CHORD ' + o.groups.BC.sec.name, 2.1, 'middle');
    // member schedule
    var rows = T.webs.map(function (w) { return [w.mark, w.sec.name, w.qty, w.L, (w.sec.w * w.L / 1000).toFixed(1)]; });
    sh.text(20, 136, 'WEB MEMBER SCHEDULE (cut lengths after setbacks)', 2.4, 'start', 'tb');
    sh.table(20, 138, [{ h: 'Mark', w: 12 }, { h: 'Profile', w: 30 }, { h: 'Qty', w: 9 }, { h: 'L (mm)', w: 14 }, { h: 'Wt/ea', w: 13 }], rows.slice(0, 16), 3.8);
    var grow = T.gmarks.map(function (k) { return [k.mark, 'PL ' + k.gs.t, k.gs.L + ' × ' + k.gs.B, k.qty, k.gs.holes.length + ' × ' + (k.gs.holes[0] ? k.gs.holes[0][2] + 'φ' : '-'), k.gs.Fmax.toFixed(0)]; });
    sh.text(110, 136, 'GUSSET SCHEDULE', 2.4, 'start', 'tb');
    sh.table(110, 138, [{ h: 'Mark', w: 12 }, { h: 'Plate', w: 13 }, { h: 'Size', w: 22 }, { h: 'Qty', w: 9 }, { h: 'Holes', w: 18 }, { h: 'Fmax kN', w: 15 }], grow.slice(0, 16), 3.8);
    sh.text(210, 136, 'ASSEMBLY BILL OF MATERIAL – ' + m.mark + ' (No. off ' + m.qty + ')', 2.4, 'start', 'tb');
    var prow = m.parts.filter(function (p) { return !/^tg/.test(p.part); }).map(function (p) { return [/^w\d/.test(p.part) ? p.part : (p.pmark || ''), p.desc.slice(0, 28), p.profile, p.qty, p.L, p.wt.toFixed(1)]; });
    prow.push(['', 'Gusset plates (see schedule)', '', T.gmarks.reduce(function (a, k) { return a + k.qty; }, 0), '', m.parts.filter(function (p) { return /^tg/.test(p.part); }).reduce(function (a, p) { return a + p.wt; }, 0).toFixed(1)]);
    prow.push(['', 'TOTAL per truss (kg)', '', '', '', m.wEach.toFixed(1)]);
    sh.table(210, 138, [{ h: 'Pos', w: 10 }, { h: 'Description', w: 52 }, { h: 'Profile', w: 30 }, { h: 'Qty', w: 8 }, { h: 'L', w: 12 }, { h: 'Wt kg', w: 13 }], prow.slice(0, 18), 3.8);
    notes(sh, 20, 222, ['Dimensions to work points (WP) of member gauge lines. Setbacks per gusset sheet.',
      (T.bolted ? 'Bolts M16/M20 Gr 4.6 (IS 1367), min 2 per member; double angles in double shear with 10 mm gusset gap & tack bolts @ ≤ 600.' : 'All joints shop-welded, 6 mm fillet, weld lengths per gusset sheet.'),
      'Assemble on jig flat; check diagonals; camber nil for span ≤ 20 m.', 'Steel IS 2062 ' + inp.grade + '; welding IS 816/IS 9595; tolerance IS 7215; erection IS 12843.']);
    return sh;
  }

  /* gusset sheets: each distinct truss gusset with hole setting-out */
  function gussetSheets(o, det) {
    var T = det.truss, out = [], per = 6, inp = o.inp;
    for (var s0 = 0; s0 < T.gmarks.length; s0 += per) {
      var sh = new Sheet(o, inp.drawingPrefix + '-FB-TG' + (s0 / per + 1), 'Truss gusset details ' + (s0 / per + 1), 'TRUSS GUSSET PLATES – SINGLE-PART DRAWINGS (HOLES FROM BOTTOM-LEFT OF PLATE)');
      sh.frame();
      T.gmarks.slice(s0, s0 + per).forEach(function (k, i) {
        var gs = k.gs, cx = 25 + (i % 3) * 128, cy = 28 + Math.floor(i / 3) * 92, sc = Math.min(95 / gs.L, 60 / gs.B, 0.25);
        var X = function (x) { return cx + (x - gs.bb.x0) * sc; }, Y = function (y) { return cy + 70 - (y - gs.bb.y0) * sc; };
        sh.text(cx, cy, k.mark + ' – PL ' + gs.t + ' × ' + gs.L + ' × ' + gs.B + '  QTY ' + k.qty + ' / TRUSS' + (k.mid ? '' : ' (L & R)'), 2.3, 'start', 'tb');
        sh.pl(gs.poly.map(function (q) { return [X(q[0]), Y(q[1])]; }), 'b', true, '#f3f5f9');
        sh.line(X(0) - 2, Y(0), X(0) + 2, Y(0), 'c'); sh.line(X(0), Y(0) - 2, X(0), Y(0) + 2, 'c');
        gs.holes.forEach(function (h) { sh.circ(X(h[0]), Y(h[1]), Math.max(h[2] * sc / 2, 0.5), 'm'); });
        sh.dim(X(gs.bb.x0), Y(gs.bb.y0), X(gs.bb.x1), Y(gs.bb.y0), -3, f0(gs.L));
        sh.dim(X(gs.bb.x1), Y(gs.bb.y0), X(gs.bb.x1), Y(gs.bb.y1), -3, f0(gs.B));
        var rows = gs.holes.slice(0, 8).map(function (h, j) { return ['H' + (j + 1), f0(h[0] - gs.bb.x0), f0(h[1] - gs.bb.y0), h[2]]; });
        if (rows.length) sh.table(cx + 74, cy + 74, [{ h: 'Hole', w: 9 }, { h: 'X', w: 10 }, { h: 'Y', w: 10 }, { h: 'φ', w: 7 }], rows.slice(0, 3), 3.0);
        sh.text(cx, cy + 76, 'Vertices (X,Y): ' + gs.poly.slice(0, 5).map(function (q) { return '(' + f0(q[0] - gs.bb.x0) + ',' + f0(q[1] - gs.bb.y0) + ')'; }).join(' '), 1.6);
        sh.text(cx, cy + 82, gs.holes.length + ' holes; F max ' + gs.Fmax.toFixed(0) + ' kN' + (gs.support ? ' – SUPPORT (seats on SH1)' : gs.apex ? ' – APEX' : ''), 1.8);
      });
      notes(sh, 20, 222, ['Cut plates by CNC/profile cutting from the vertex coordinates; drill holes from the hole table / template.', 'Plates IS 2062 ' + inp.grade + '. Edge distances ≥ 1.7 × hole dia (IS 800 Table 15).']);
      out.push(sh);
    }
    return out;
  }

  /* plate nesting sheets (guillotine shelf nest from NC.nest) */
  function nestSheets(o, det) {
    var NCm = node ? require('./nc.js') : root.NC;
    if (!NCm) return [];
    var inp = o.inp, res = NCm.nest(NCm.buildingPlates(det, inp), api.nestOpt || {}), out = [], pages = [];
    res.forEach(function (g) { g.sheets.forEach(function (sh, i) { pages.push({ g: g, sh: sh, i: i }); }); });
    for (var k = 0; k < pages.length; k += 2) {
      var dr = new Sheet(o, inp.drawingPrefix + '-NS-' + (k / 2 + 1), 'Plate nesting ' + (k / 2 + 1), 'PLATE NESTING – CNC PROFILE CUTTING (STOCK SHEETS)');
      dr.frame();
      pages.slice(k, k + 2).forEach(function (pg, j) {
        var sh = pg.sh, sc = Math.min(370 / sh.L, 95 / sh.W), x0 = 24, y0 = 26 + j * 120;
        dr.text(x0, y0 - 3, 'PL' + pg.g.t + '  ' + pg.g.grade + '  –  sheet ' + (pg.i + 1) + ' of ' + pg.g.sheets.length + '  (' + sh.W + ' × ' + sh.L + ')   ' + sh.items.length + ' parts   utilisation ' + Math.round(sh.util * 100) + ' %', 2.4, 'start', 'tb');
        dr.rect(x0, y0, sh.L * sc, sh.W * sc, 'b', '#fafafa');
        sh.items.forEach(function (it) {
          dr.rect(x0 + it.x * sc, y0 + it.y * sc, it.w * sc, it.h * sc, 'm', '#cfe0f5');
          if (it.w * sc > 6 && it.h * sc > 3) dr.text(x0 + (it.x + it.w / 2) * sc, y0 + (it.y + it.h / 2) * sc + 0.8, it.mark, Math.min(2.2, it.h * sc * 0.6), 'middle');
        });
        dr.dim(x0, y0 + sh.W * sc, x0 + sh.L * sc, y0 + sh.W * sc, 4, f0(sh.L)); dr.dim(x0 + sh.L * sc, y0, x0 + sh.L * sc, y0 + sh.W * sc, -4, f0(sh.W));
      });
      notes(dr, 20, 256, ['Shelf nest with ' + ((api.nestOpt || {}).kerf || 4) + ' mm kerf and ' + ((api.nestOpt || {}).edge || 10) + ' mm edge trim. Marks refer to single-part drawings (SP sheets) and DSTV .nc1 files.',
        'Re-nest on the cutting-table software for production; remnants larger than 500 × 500 go back to the stock register.']);
      out.push(dr);
    }
    return out;
  }

  /* single-part (plate) drawings – Tekla style */
  function partSheets(o, det) {
    var inp = o.inp, plates = det.singleParts.filter(function (sp) { return sp.part.isPlate && !/^tg/.test(sp.part.part); }), out = [], per = 8;
    for (var s0 = 0; s0 < plates.length; s0 += per) {
      var sh = new Sheet(o, inp.drawingPrefix + '-SP-' + (s0 / per + 1), 'Single-part drawings ' + (s0 / per + 1), 'SINGLE-PART DRAWINGS – PLATES (DIMENSIONS FROM BOTTOM-LEFT CORNER)');
      sh.frame();
      plates.slice(s0, s0 + per).forEach(function (sp, i) {
        var p = sp.part, gm = p.geom || { w: p.B, h: p.L, holes: [] };
        var w = gm.w || p.B, h = gm.h || p.L, cx = 22 + (i % 4) * 98, cy = 24 + Math.floor(i / 4) * 96, sc = Math.min(70 / w, 62 / h, 0.5);
        var X = function (x) { return cx + 6 + x * sc; }, Y = function (y) { return cy + 70 - y * sc; };
        sh.text(cx, cy, sp.mark + ' – ' + p.desc.slice(0, 30), 2.2, 'start', 'tb');
        sh.text(cx, cy + 3.6, p.profile + ' × ' + Math.round(w) + ' × ' + Math.round(h) + '  ' + inp.grade + '  QTY ' + sp.qty + '  ' + p.unitWt.toFixed(1) + ' kg', 1.9);
        if (gm.poly) {
          var poly = gm.poly, isWeb = /web/i.test(p.desc) && poly.length === 4 && poly[1][0] > poly[2][1];
          var pts = poly.map(function (q) { return isWeb ? [q[1], q[0]] : q; });
          var mx = Math.max.apply(null, pts.map(function (q) { return q[0]; })), my = Math.max.apply(null, pts.map(function (q) { return q[1]; }));
          sc = Math.min(70 / mx, 62 / my, 0.5);
          sh.pl(pts.map(function (q) { return [cx + 6 + q[0] * sc, cy + 70 - q[1] * sc]; }), 'b', true, '#f3f5f9');
          sh.dim(cx + 6, cy + 70, cx + 6 + mx * sc, cy + 70, -3, f0(mx)); sh.dim(cx + 6 + mx * sc, cy + 70, cx + 6 + mx * sc, cy + 70 - my * sc, -3, f0(my));
        } else {
          sh.rect(X(0), Y(h), w * sc, h * sc, 'b', '#f3f5f9');
          (gm.holes || []).forEach(function (hh) { sh.circ(X(hh[0]), Y(hh[1]), Math.max(hh[2] * sc / 2, 0.45), 'm'); });
          sh.dim(X(0), Y(0), X(w), Y(0), -3, f0(w)); sh.dim(X(w), Y(0), X(w), Y(h), -3, f0(h));
          var hx = (gm.holes || []).map(function (q) { return Math.round(q[0]); }).filter(function (v, k, a) { return a.indexOf(v) === k; }).sort(function (a, b) { return a - b; });
          var hy = (gm.holes || []).map(function (q) { return Math.round(q[1]); }).filter(function (v, k, a) { return a.indexOf(v) === k; }).sort(function (a, b) { return a - b; });
          if (hx.length && hx.length <= 6) { var ax = [0].concat(hx); for (var k = 1; k < ax.length; k++) sh.dim(X(ax[k - 1]), Y(h), X(ax[k]), Y(h), 2.5, f0(ax[k] - ax[k - 1])); }
          if (hy.length && hy.length <= 10) { var ay = [0].concat(hy); for (k = 1; k < ay.length; k++) sh.dim(X(0), Y(ay[k - 1]), X(0), Y(ay[k]), 2.5, f0(ay[k] - ay[k - 1])); }
          if ((gm.holes || []).length) sh.text(cx, cy + 82, (gm.holes || []).length + ' HOLES ' + gm.holes[0][2] + 'φ', 1.9);
        }
        sh.text(cx, cy + 86, 'Used in: ' + sp.used.join(', '), 1.7);
      });
      notes(sh, 20, 222, ['Plates IS 2062 ' + inp.grade + '. Holes drilled to IS 800 Table 19. Burrs removed. Tolerance IS 7215.']);
      out.push(sh);
    }
    return out;
  }

  function connSheetTruss(o, det) {
    var inp = o.inp, c = det.conns;
    var sh = new Sheet(o, inp.drawingPrefix + '-FB-CN', 'Connection details', 'CONNECTION DETAILS – TRUSS BEARING, KNEE BRACE, BRACING GUSSETS, CLEATS');
    sh.frame();
    var b = c.bearing;
    sh.text(25, 30, 'TRUSS BEARING ON COLUMN CAP', 2.6, 'start', 'tb');
    sh.rect(40, 60, 60, 5, 'm', '#777'); sh.rect(45, 65, 50, 40, 'm', '#eef2f8'); sh.text(70, 88, 'COLUMN ' + o.groups.COL.sec.name, 2, 'middle');
    sh.rect(48, 52, 44, 8, 'm', '#f3e7c9'); sh.line(30, 52, 110, 40, 'b'); sh.line(30, 52, 110, 52, 'b');
    sh.text(25, 115, 'Cap plate ' + b.L + ' × ' + b.B + ' × ' + b.t + '; shoe SH1 12 thk; ' + b.n + ' × M20 Gr 4.6 (slotted holes 22×40 at one end).', 2);
    sh.text(25, 120, 'Design: V = ' + b.V.toFixed(1) + ' kN, uplift T = ' + b.T.toFixed(1) + ' kN; (V/Vd)² + (T/Td)² = ' + b.inter.toFixed(2), 2);
    if (c.kneeBrace) sh.text(25, 128, 'KNEE BRACE KB1: F = ' + c.kneeBrace.F.toFixed(1) + ' kN, ' + c.kneeBrace.n + ' × M16 Gr 4.6 each end; brace ' + f0(c.kneeBrace.kb * 1000) + ' below truss seat.', 2);
    [c.rbGusset, c.wbGusset].forEach(function (gp, i) { sh.text(170, 30 + i * 12, gp.mark + ' – ' + (i ? 'WALL' : 'ROOF') + ' BRACING GUSSET  PL ' + gp.t + ' × ' + gp.L + ' × ' + gp.B + ', T = ' + gp.T.toFixed(1) + ' kN', 2.2, 'start', 'tb'); sh.text(170, 35 + i * 12, 'Weld: ' + gp.weld, 2); });
    [c.purlinCleat, c.girtCleat].forEach(function (cl, i) { sh.text(170, 60 + i * 8, cl.mark + (i ? ' GIRT' : ' PURLIN') + ' CLEAT PL ' + cl.t + ' × ' + cl.w + ' × ' + cl.h + ', ' + cl.n + ' × M' + cl.d, 2.2); });
    var bp = c.base; sh.text(170, 84, 'BP1 BASE PLATE ' + bp.L + ' × ' + bp.B + ' × ' + bp.t + ', ' + bp.nb + ' × M' + bp.d + ' Gr ' + bp.grade + ', Ld ' + bp.Ld, 2.2, 'start', 'tb');
    notes(sh, 20, 215, stdNotes(o));
    return sh;
  }

  function register(o, sheets) {
    var inp = o.inp;
    var sh = new Sheet(o, inp.drawingPrefix + '-000', 'Drawing register', 'DRAWING REGISTER / INDEX – ' + (inp.projectName || '').toUpperCase());
    sh.frame();
    var rows = [[inp.drawingPrefix + '-000', 'Drawing register', '0', 'A3']].concat(sheets.map(function (s) { return [s.no, s.title, '0', 'A3']; }));
    var half = Math.ceil(rows.length / 2);
    sh.table(20, 24, [{ h: 'Drawing no.', w: 34 }, { h: 'Title', w: 120 }, { h: 'Rev', w: 10 }, { h: 'Size', w: 12 }], rows.slice(0, Math.min(half, 40)), 4.4);
    if (rows.length > half) sh.table(215, 24, [{ h: 'Drawing no.', w: 34 }, { h: 'Title', w: 120 }, { h: 'Rev', w: 10 }, { h: 'Size', w: 12 }], rows.slice(half, half + 40), 4.4);
    sh.text(20, 226, 'STRUCTURAL SYSTEM: ' + ({ PORTAL: 'Hot-rolled portal frame', PEB: 'Pre-engineered building (tapered built-up frames)', TRUSS: 'Roof trusses on columns' }[o.system]) + '   ·   ' +
      (o.inp.location ? 'SITE: ' + o.inp.location + '   ·   ' : '') + 'Vb ' + o.loads.wind.Vb + ' m/s, seismic zone ' + o.loads.seismic.zone, 2.3, 'start', 'tb');
    sh.text(20, 232, 'REVISION TABLE: Rev 0 – Issued for fabrication (' + new Date().toLocaleDateString('en-IN') + ')', 2.1);
    return sh;
  }

  function all(o, det) {
    var out = [gaFrame(o, det), gaRoof(o, det), gaWalls(o, det), gaAnchor(o, det), o.system === 'TRUSS' ? connSheetTruss(o, det) : connSheet(o, det)];
    det.marks.forEach(function (m) {
      if (m.group === 'COL') out.push(fabColumn(o, det, m));
      else if (m.group === 'TRUSS') { if (m.mark === 'T1' || !det.marks.some(function (x) { return x.mark === 'T1'; })) out.push(fabTruss(o, det, m)); }
      else if (m.group === 'RAF' && m.peb) out.push(fabPebRafter(o, det, m));
      else if (m.group === 'RAF') out.push(fabRafter(o, det, m));
      else out.push(fabLinear(o, det, m));
    });
    if (det.truss) out = out.concat(gussetSheets(o, det));
    out = out.concat(partSheets(o, det));
    try { out = out.concat(nestSheets(o, det)); } catch (e) { /* nesting is optional */ }
    return [register(o, out)].concat(out);
  }

  /* ============ analysis diagram (BMD/SFD/AFD) for UI ============ */
  function frameDiagram(o, comboIdx, kind) {
    var g = o.geom, fr = o.frame, mem = fr.combForces[comboIdx];
    var Wm = g.W, Hm = g.H, Hr = g.hRidge;
    var w = 640, h = 380, pad = 60;
    var sc = Math.min((w - 2 * pad) / Wm, (h - 2 * pad) / Hr);
    var ox = (w - Wm * sc) / 2, oy = h - pad + 10;
    function P(x, y) { return [ox + x * sc, oy - y * sc]; }
    var nodes = fr.model.nodes, conn = fr.model.members;
    var key = kind === 'SFD' ? 'V' : kind === 'AFD' ? 'N' : 'M';
    var maxv = 0; mem.forEach(function (m) { m[key].forEach(function (v) { maxv = Math.max(maxv, Math.abs(v)); }); });
    var dsc = maxv > 0 ? 55 / maxv : 0;
    var s = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" class="diagram">'];
    conn.forEach(function (c, mi) {
      var a = nodes[c.i], b = nodes[c.j], pa = P(a.x, a.y), pb = P(b.x, b.y);
      var L = Math.hypot(b.x - a.x, b.y - a.y), ux = (pb[0] - pa[0]) / (L * sc), uy = (pb[1] - pa[1]) / (L * sc);
      var nx = -uy, ny = ux; // sheet normal
      var m = mem[mi], pts = [pa], labels = [];
      var sign = 1; // moments plotted on the tension side
      m[key].forEach(function (v, k) {
        var t = k / (m[key].length - 1), x = pa[0] + (pb[0] - pa[0]) * t, y = pa[1] + (pb[1] - pa[1]) * t;
        pts.push([x + nx * v * dsc * sign, y + ny * v * dsc * sign]);
      });
      pts.push(pb);
      s.push('<polygon points="' + pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '" fill="' + (kind === 'BMD' ? 'rgba(220,60,60,.25)' : kind === 'SFD' ? 'rgba(40,120,220,.25)' : 'rgba(30,160,90,.25)') + '" stroke="' + (kind === 'BMD' ? '#c33' : kind === 'SFD' ? '#2878dc' : '#1a9a5a') + '" stroke-width="1"/>');
      s.push('<line x1="' + pa[0] + '" y1="' + pa[1] + '" x2="' + pb[0] + '" y2="' + pb[1] + '" stroke="#222" stroke-width="2.5"/>');
      var many = conn.length > 6, pin = conn[mi].pin;
      if (pin && kind !== 'AFD') return;
      [0, m[key].length - 1, Math.floor(m[key].length / 2)].forEach(function (k) {
        var v = m[key][k]; if (Math.abs(v) < maxv * (many ? (pin ? 0.15 : 0.45) : 0.05)) return;
        if (many && pin && k !== Math.floor(m[key].length / 2)) return;
        var t = k / (m[key].length - 1), x = pa[0] + (pb[0] - pa[0]) * t + nx * v * dsc * sign, y = pa[1] + (pb[1] - pa[1]) * t + ny * v * dsc * sign;
        s.push('<text x="' + x.toFixed(1) + '" y="' + (y - 3).toFixed(1) + '" font-size="11" text-anchor="middle" fill="#111">' + (kind === 'BMD' ? Math.abs(v) : v).toFixed(1) + '</text>');
      });
    });
    (fr.model.supports || [0, 4]).forEach(function (n) { var p = P(nodes[n].x, nodes[n].y); s.push('<path d="M' + (p[0] - 9) + ' ' + (p[1] + 12) + ' L' + p[0] + ' ' + p[1] + ' L' + (p[0] + 9) + ' ' + (p[1] + 12) + ' Z" fill="none" stroke="#222"/>'); if (o.inp.baseType === 'fixed') s.push('<line x1="' + (p[0] - 14) + '" y1="' + (p[1] + 12) + '" x2="' + (p[0] + 14) + '" y2="' + (p[1] + 12) + '" stroke="#222" stroke-width="3"/>'); });
    s.push('<text x="10" y="18" font-size="13" font-weight="bold">' + (kind === 'BMD' ? 'Bending moment (kNm)' : kind === 'SFD' ? 'Shear force (kN)' : 'Axial force (kN, + tension)') + ' – ' + o.combos[comboIdx].id + ': ' + esc(o.combos[comboIdx].desc) + '</text>');
    s.push('</svg>');
    return s.join('');
  }

  /* ---------- associative (editable) dimensions in the on-screen viewer ----------
   * editable(host, fn): clicking a dimension drawn with a bind opens a small box; the new value is passed to
   * fn(bind, newValue). fn changes the model and regenerates the drawings; it may return an error text. */
  var DIM_NAMES = { width: 'Span / width', eaveHeight: 'Eave height', ridge: 'Ridge height', rise: 'Roof rise', bay: 'Bay spacing (all bays, length follows)', length: 'Overall length', gableColSpacing: 'Gable column spacing',
    gx: 'Grid spacing (X)', gy: 'Grid spacing (Y)', lv: 'Storey height', L: 'Length / span', D: 'Depth', spacing: 'Panel spacing', S: 'Overall width (chord spacing)', W: 'Width', H: 'Height' };
  function editable(host, fn) {
    if (!host || typeof document === 'undefined') return;
    host._dimFn = fn;
    if (host._dimBound) return; host._dimBound = true;
    host.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-dk]') : null; if (!t) return;
      var b; try { b = JSON.parse(t.getAttribute('data-dk')); } catch (er) { return; }
      e.preventDefault(); e.stopPropagation(); openBox(b, e.clientX, e.clientY, host);
    });
  }
  function openBox(b, x, y, host) {
    var old = document.getElementById('dimBox'); if (old) old.parentNode.removeChild(old);
    var d = document.createElement('div'); d.id = 'dimBox'; d.className = 'dimbox';
    var name = b.t || DIM_NAMES[b.k] || b.k, v = Math.round(b.v);
    d.innerHTML = '<div class="dimbox-h">✎ ' + esc(name) + '</div><div class="dimbox-r"><input type="number" step="any" value="' + v + '"><span>mm</span><button class="small primary" data-ok>Apply</button><button class="small" data-x>✕</button></div><div class="dimbox-n">Now ' + v + ' mm · Enter = apply · Esc = cancel. The model, design and all drawings update.</div><div class="dimbox-e"></div>';
    document.body.appendChild(d);
    var W = window.innerWidth, H = window.innerHeight; d.style.left = Math.max(8, Math.min(x + 8, W - 330)) + 'px'; d.style.top = Math.max(8, Math.min(y + 8, H - 130)) + 'px';
    var inp = d.querySelector('input'), close = function () { if (d.parentNode) d.parentNode.removeChild(d); document.removeEventListener('mousedown', outside, true); };
    var outside = function (ev) { if (!d.contains(ev.target)) close(); };
    setTimeout(function () { document.addEventListener('mousedown', outside, true); }, 0);
    var apply = function () {
      var nv = +inp.value; if (!(nv > 0)) { d.querySelector('.dimbox-e').textContent = 'Enter a positive value.'; return; }
      if (Math.abs(nv - b.v) < 0.5) { close(); return; }
      var err; try { err = host._dimFn && host._dimFn(b, nv); } catch (ex) { err = ex.message; }
      if (err) { d.querySelector('.dimbox-e').textContent = err; return; }
      close();
    };
    d.querySelector('[data-ok]').onclick = apply; d.querySelector('[data-x]').onclick = close;
    inp.onkeydown = function (ev) { if (ev.key === 'Enter') apply(); if (ev.key === 'Escape') close(); };
    inp.focus(); inp.select();
  }
  var api = { company: null, all: all, editable: editable, Sheet: Sheet, frameDiagram: frameDiagram, ishape: ishape, dxfAll: dxfAll, view: view, partTable: partTable, notes: notes };
  if (node) module.exports = api; else root.Drawings = api;
})(this);
