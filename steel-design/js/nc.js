/* CNC output: DSTV NC1 files (one per single part) and rectangular plate nesting.
 *
 * DSTV NC1 ("Standard Description for Steel Structures", Deutscher Stahlbau-Verband)
 * is read by drilling lines, saws, plasma / oxy tables and by Tekla, Peddinghaus,
 * Voortman, Ficep, Kaltenbach, etc.  Blocks written: ST (header), AK (outer contour,
 * plates), BO (holes), EN.  Profiles are written with straight cuts and no holes,
 * because hole positions are only modelled for plates.
 *
 * Nesting: guillotine shelf ("first-fit decreasing height") per thickness + grade,
 * with 90° rotation and kerf allowance.  Good enough for quotation and plate buying;
 * the CNC table software re-nests for production.
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var S = node ? require('./sections.js') : root.Sections;

  function n2(v) { v = (+v || 0).toFixed(2); return ('          ' + v).slice(-10); }
  function line(s) { return '  ' + s; }

  function profileCode(sec) {
    if (!sec) return 'SO';
    var t = sec.type;
    if (t === 'I') return 'I';
    if (t === 'C') return sec.coldFormed ? 'C' : 'U';
    if (t === 'L' || t === '2L') return 'L';
    if (t === 'CHS' || t === 'PIPE') return 'RO';
    if (t === 'RHS' || t === 'SHS') return 'M';
    if (t === 'ROD') return 'RU';
    if (t === 'T') return 'T';
    return 'SO';
  }

  /** NC1 text for one single part {mark, part, qty} (from Detailing singleParts) */
  function nc1(sp, o) {
    o = o || {};
    var p = sp.part, plate = !!p.isPlate, L, Hh, B = 0, tf = 0, tw = 0, r = 0, kgm = 0, paint = 0, code;
    if (plate) {
      var gm = p.geom || { w: p.B, h: p.L, holes: [] };
      var t = +p.t || +(String(p.profile).replace(/\D/g, '')) || 0;
      L = gm.poly ? Math.max.apply(null, gm.poly.map(function (q) { return q[0]; })) : (gm.w || p.B);
      Hh = gm.poly ? Math.max.apply(null, gm.poly.map(function (q) { return q[1]; })) : (gm.h || p.L);
      code = 'B'; tf = t; tw = t; kgm = Hh * t * 7.85e-3; paint = 2 * Hh / 1000;
    } else {
      var sec = S.get(p.profile);
      if (sec && sec.type === '2L') sec = sec.single;
      code = profileCode(sec); L = p.L;
      if (sec) { Hh = sec.h || sec.D || sec.d || 0; B = sec.b || Hh; tf = sec.tf || sec.t || 0; tw = sec.tw || sec.t || 0; r = sec.r1 || 0; kgm = sec.w || 0; paint = (sec.perim || 0) / 1000; }
      else Hh = 0;
    }
    var out = ['ST', '** ' + (o.project || 'IS Steel Designer') + ' – ' + (p.desc || '').replace(/[\r\n]/g, ' ').slice(0, 60),
      line(o.order || '1'), line(o.drawing || sp.mark), line(o.phase || '1'), line(sp.mark), line(o.grade || 'E250'), line(String(sp.qty)),
      line(p.profile), line(code),
      n2(L), n2(L), n2(Hh), n2(B), n2(tf), n2(tw), n2(r), n2(kgm), n2(paint),
      n2(0), n2(0), n2(0), n2(0),
      line((p.desc || '-').slice(0, 30)), line('USED ' + (sp.used || []).join(' ').slice(0, 40)), line('IS 2062 ' + (o.grade || '')), line('-')];
    if (plate) {
      var g2 = p.geom || { w: p.B, h: p.L, holes: [] };
      var poly = g2.poly ? g2.poly.slice() : [[0, 0], [L, 0], [L, Hh], [0, Hh]];
      poly.push(poly[0]);
      out.push('AK');
      poly.forEach(function (q, i) { out.push('  ' + (i === 0 ? 'v' : ' ') + n2(q[0]) + 'u' + n2(q[1]) + n2(0)); });
      if ((g2.holes || []).length) {
        out.push('BO');
        g2.holes.forEach(function (h, i) { out.push('  ' + (i === 0 ? 'v' : ' ') + n2(h[0]) + 'u' + n2(h[1]) + n2(h[2])); });
      }
    }
    out.push('EN');
    return out.join('\r\n') + '\r\n';
  }

  /* ---------- minimal ZIP writer (store, no compression) ---------- */
  var CRC = (function () { var t = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function utf8(s) { if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s); return Uint8Array.from(Buffer.from(s, 'utf8')); }
  /** files: [{name, text|bytes}] → Uint8Array */
  function zip(files) {
    var parts = [], central = [], off = 0;
    function u16(v) { return [v & 255, (v >>> 8) & 255]; }
    function u32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
    files.forEach(function (f) {
      var data = f.bytes || utf8(f.text), name = utf8(f.name), crc = crc32(data);
      var hdr = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0));
      parts.push(Uint8Array.from(hdr), name, data);
      central.push([].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off)), name);
      off += hdr.length + name.length + data.length;
    });
    var cdStart = off, cdLen = 0;
    central.forEach(function (c, i) { if (i % 2 === 0) { parts.push(Uint8Array.from(c)); cdLen += c.length; } else { parts.push(c); cdLen += c.length; } });
    parts.push(Uint8Array.from([].concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(cdLen), u32(cdStart), u16(0))));
    var tot = parts.reduce(function (a, p) { return a + p.length; }, 0), out = new Uint8Array(tot), o = 0;
    parts.forEach(function (p) { out.set(p, o); o += p.length; });
    return out;
  }

  /** NC1 files for all single parts of a building detail; returns [{name, text}] */
  function buildingFiles(det, inp) {
    var o = { project: inp.projectName, order: inp.jobNo, grade: inp.grade };
    var files = [], list = [];
    det.singleParts.forEach(function (sp) {
      if (sp.part.profile === 'RAIL' || /^tg/.test(sp.part.part)) return;
      var nm = (sp.mark + '_' + String(sp.part.profile).replace(/[^\w.-]+/g, '')).slice(0, 40) + '.nc1';
      files.push({ name: nm, text: nc1(sp, Object.assign({ drawing: (inp.drawingPrefix || 'SD') + '-' + (sp.used[0] || '') }, o)) });
      list.push([sp.mark, sp.part.profile, sp.part.isPlate ? 'plate' : 'profile', sp.part.L, sp.part.B, sp.qty, sp.used.join(' '), nm]);
    });
    files.push({ name: 'PARTLIST.csv', text: 'Part,Profile,Type,Length,Width,Qty,Used in,File\r\n' + list.map(function (r) { return r.join(','); }).join('\r\n') });
    return files;
  }

  /* ---------- plate nesting ---------- */
  /**
   * plates: [{mark, t, grade, w, h, qty}]  (mm)
   * opt: {sheetW: 2500, sheetL: 6300, kerf: 4, edge: 10}
   * returns per thickness: { t, grade, sheets: [{W, L, items:[{mark,x,y,w,h,rot}], used}], area, util }
   */
  function nest(plates, opt) {
    opt = opt || {};
    var SW = opt.sheetW || 2500, SL = opt.sheetL || 6300, k = opt.kerf === undefined ? 4 : opt.kerf, e = opt.edge === undefined ? 10 : opt.edge;
    var groups = {};
    plates.forEach(function (p) { var key = p.grade + '|' + p.t; (groups[key] = groups[key] || []); for (var i = 0; i < p.qty; i++) groups[key].push({ mark: p.mark, w: p.w, h: p.h }); });
    return Object.keys(groups).sort(function (a, b) { return (+a.split('|')[1]) - (+b.split('|')[1]); }).map(function (key) {
      var items = groups[key], t = +key.split('|')[1], grade = key.split('|')[0];
      // orient each piece long side along sheet length, sort by width (shelf height) desc
      items.forEach(function (it) { if (it.w < it.h) { var q = it.w; it.w = it.h; it.h = q; it.rot = true; } });
      items.sort(function (a, b) { return b.h - a.h || b.w - a.w; });
      var sheets = [], tooBig = [];
      var UW = SL - 2 * e, UH = SW - 2 * e; // x along length, y along width
      items.forEach(function (it) {
        if (it.w > UW || it.h > UH) {
          if (it.h <= UW && it.w <= UH) { var q = it.w; it.w = it.h; it.h = q; it.rot = !it.rot; }
          else { tooBig.push(it); return; }
        }
        var placed = false;
        for (var s = 0; s < sheets.length && !placed; s++) {
          var sh = sheets[s];
          for (var r = 0; r < sh.shelves.length && !placed; r++) {
            var row = sh.shelves[r];
            if (it.h <= row.h && row.x + it.w <= UW) { sh.items.push({ mark: it.mark, x: e + row.x, y: e + row.y, w: it.w, h: it.h, rot: !!it.rot }); row.x += it.w + k; placed = true; }
          }
          if (!placed && sh.top + it.h <= UH) {
            var nr = { y: sh.top, h: it.h, x: it.w + k }; sh.shelves.push(nr); sh.top += it.h + k;
            sh.items.push({ mark: it.mark, x: e, y: e + nr.y, w: it.w, h: it.h, rot: !!it.rot }); placed = true;
          }
        }
        if (!placed) {
          var ns = { W: SW, L: SL, items: [{ mark: it.mark, x: e, y: e, w: it.w, h: it.h, rot: !!it.rot }], shelves: [{ y: 0, h: it.h, x: it.w + k }], top: it.h + k };
          sheets.push(ns);
        }
      });
      var area = 0;
      sheets.forEach(function (sh) { sh.used = sh.items.reduce(function (a, i) { return a + i.w * i.h; }, 0); area += sh.used; sh.util = sh.used / (SW * SL); delete sh.shelves; delete sh.top; });
      // last sheet: report only the length actually consumed (remnant goes back to stock)
      var last = sheets[sheets.length - 1], lastL = last ? Math.max.apply(null, last.items.map(function (i) { return i.x + i.w; })) + e : 0;
      var buyKg = sheets.length * SW * SL * t * 7.85e-6, netKg = area * t * 7.85e-6;
      return { t: t, grade: grade, sheets: sheets, pieces: items.length, netKg: netKg, buyKg: buyKg, util: sheets.length ? area / (sheets.length * SW * SL) : 0,
        remnant: last ? { L: SL - lastL, W: SW } : null, tooBig: tooBig };
    });
  }

  /** plates list from building singleParts */
  function buildingPlates(det, inp) {
    return det.singleParts.filter(function (sp) { return sp.part.isPlate && !/^tg/.test(sp.part.part); }).map(function (sp) {
      var p = sp.part, gm = p.geom || {}, w = gm.poly ? Math.max.apply(null, gm.poly.map(function (q) { return q[0]; })) : (gm.w || +p.B || 0);
      var h = gm.poly ? Math.max.apply(null, gm.poly.map(function (q) { return q[1]; })) : (gm.h || +p.L || 0);
      return { mark: sp.mark, t: +p.t || +(String(p.profile).replace(/\D/g, '')) || 0, grade: inp.grade, w: Math.round(w), h: Math.round(h), qty: sp.qty };
    }).filter(function (p) { return p.w > 0 && p.h > 0 && p.t > 0; });
  }

  var api = { nc1: nc1, zip: zip, crc32: crc32, buildingFiles: buildingFiles, nest: nest, buildingPlates: buildingPlates, profileCode: profileCode };
  if (node) module.exports = api; else root.NC = api;
})(this);
