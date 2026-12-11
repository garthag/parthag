/* Vector PDF writer for Drawings.Sheet primitives (A3 landscape, one page per
 * sheet). No external library: standard Helvetica font, WinAnsi encoding.
 */
(function (root) {
  'use strict';
  var K = 72 / 25.4, PW = 420 * K, PH = 297 * K;
  var STYLE = {
    m: { w: 0.35, c: '0 0 0' }, b: { w: 0.6, c: '0 0 0' }, t: { w: 0.18, c: '0.2 0.2 0.2' },
    h: { w: 0.2, c: '0.33 0.33 0.33', d: [1.5, 1] }, c: { w: 0.18, c: '0.69 0 0.13', d: [5, 1, 1, 1] },
    d: { w: 0.15, c: '0.04 0.35 0.79' }, g: { w: 0.15, c: '0.6 0.6 0.6', d: [3, 1.5] }, r: { w: 0.35, c: '0.8 0.27 0' }, k: { w: 0.4, c: '0 0.47 0.33' }
  };
  var TXT = { tx: '0.07 0.07 0.07', dt: '0.04 0.35 0.79', tb: '0.07 0.07 0.07', th: '0.07 0.07 0.07', tr: '0.8 0.27 0', tg: '0 0.47 0.33' };
  var WIN = { '×': 0xD7, '°': 0xB0, '²': 0xB2, '³': 0xB3, '±': 0xB1, '–': 0x96, '—': 0x97, '½': 0xBD, '¼': 0xBC, '¾': 0xBE, 'φ': 0xF8, 'ø': 0xF8, '·': 0xB7, '’': 0x92, '‘': 0x91, '“': 0x93, '”': 0x94, '•': 0x95, 'µ': 0xB5, 'é': 0xE9, '→': 0xBB };
  function n(x) { return (Math.round(x * 100) / 100).toString(); }
  function X(x) { return x * K; }
  function Y(y) { return PH - y * K; }
  function hex(c) {
    if (!c || c === true) return '0.2 0.2 0.2';
    var m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c); if (!m) return '0.9 0.9 0.9';
    var h = m[1].length === 3 ? m[1].split('').map(function (q) { return q + q; }).join('') : m[1];
    return [0, 2, 4].map(function (i) { return n(parseInt(h.substr(i, 2), 16) / 255); }).join(' ');
  }
  function enc(s) {
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s[i], code = s.charCodeAt(i);
      if (code >= 32 && code < 127) out += (ch === '(' || ch === ')' || ch === '\\') ? '\\' + ch : ch;
      else if (WIN[ch]) out += '\\' + ('00' + WIN[ch].toString(8)).slice(-3);
      else if (ch === '⊿' || ch === '✓' || ch === '✔' || ch === '⚠') out += '';
      else if (GR[ch]) out += GR[ch];
      else out += '?';
    }
    return out;
  }
  var GR = { 'λ': 'lambda', 'χ': 'chi', 'δ': 'delta', 'Δ': 'Delta', 'Σ': 'Sum', 'φ': 'phi', 'Φ': 'dia', 'α': 'alpha', 'β': 'beta', 'γ': 'gamma', 'θ': 'theta', 'σ': 'sigma', 'τ': 'tau', 'ψ': 'psi', 'π': 'pi', 'ε': 'eps', 'η': 'eta', 'ω': 'omega', '√': 'sqrt', '≤': '<=', '≥': '>=', '≈': '~', '→': '->', '←': '<-', '−': '-', '–': '-', '⁴': '^4', '⁶': '^6', '₀': '0', '₁': '1', '₂': '2', '∑': 'Sum', '∞': 'inf', '⌀': 'dia' };
  function textWidth(s, size) { return s.length * size * 0.5; } // Helvetica average

  function page(sheet) {
    var o = [], last = null;
    o.push('1 J 1 j');
    sheet.el.forEach(function (e) {
      if (e.t === 't') {
        var sz = e.sz * K * 1.0, w = textWidth(e.s, sz), dx = e.a === 'middle' ? -w / 2 : e.a === 'end' ? -w : 0;
        var r = -(e.r || 0) * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r);
        var px = X(e.p[0]), py = Y(e.p[1]);
        o.push('BT /' + (e.c === 'tb' || e.c === 'th' ? 'F2' : 'F1') + ' ' + n(sz) + ' Tf ' + (TXT[e.c] || TXT.tx) + ' rg ' + n(cs) + ' ' + n(sn) + ' ' + n(-sn) + ' ' + n(cs) + ' ' + n(px + dx * cs) + ' ' + n(py + dx * sn) + ' Tm (' + enc(e.s) + ') Tj ET');
        return;
      }
      var st = STYLE[e.c] || STYLE.m;
      var key = e.c;
      if (key !== last) { o.push(n(st.w * K) + ' w ' + st.c + ' RG [' + (st.d ? st.d.map(function (v) { return n(v * K); }).join(' ') : '') + '] 0 d'); last = key; }
      if (e.t === 'l') o.push(n(X(e.p[0])) + ' ' + n(Y(e.p[1])) + ' m ' + n(X(e.p[2])) + ' ' + n(Y(e.p[3])) + ' l S');
      else if (e.t === 'p') {
        var path = e.pts.map(function (q, i) { return n(X(q[0])) + ' ' + n(Y(q[1])) + (i ? ' l' : ' m'); }).join(' ');
        if (e.z && e.fill) o.push(hex(e.fill) + ' rg ' + path + ' h B');
        else o.push(path + (e.z ? ' h S' : ' S'));
      } else if (e.t === 'c') {
        var cx = X(e.p[0]), cy = Y(e.p[1]), rr = Math.max(e.p[2], 0.2) * K, kk = 0.5523 * rr;
        o.push(n(cx + rr) + ' ' + n(cy) + ' m ' + n(cx + rr) + ' ' + n(cy + kk) + ' ' + n(cx + kk) + ' ' + n(cy + rr) + ' ' + n(cx) + ' ' + n(cy + rr) + ' c ' +
          n(cx - kk) + ' ' + n(cy + rr) + ' ' + n(cx - rr) + ' ' + n(cy + kk) + ' ' + n(cx - rr) + ' ' + n(cy) + ' c ' + n(cx - rr) + ' ' + n(cy - kk) + ' ' + n(cx - kk) + ' ' + n(cy - rr) + ' ' + n(cx) + ' ' + n(cy - rr) + ' c ' +
          n(cx + kk) + ' ' + n(cy - rr) + ' ' + n(cx + rr) + ' ' + n(cy - kk) + ' ' + n(cx + rr) + ' ' + n(cy) + ' c S');
      }
    });
    return o.join('\n');
  }

  /** returns PDF file contents as a binary string (latin-1) */
  function build(sheets, title) {
    var objs = [], pages = [];
    function add(s) { objs.push(s); return objs.length; }
    var cat = add(''), pagesId = add(''), f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'), f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    sheets.forEach(function (sh) {
      var content = page(sh);
      var cId = add('<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream');
      pages.push(add('<< /Type /Page /Parent ' + pagesId + ' 0 R /MediaBox [0 0 ' + n(PW) + ' ' + n(PH) + '] /Resources << /Font << /F1 ' + f1 + ' 0 R /F2 ' + f2 + ' 0 R >> >> /Contents ' + cId + ' 0 R >>'));
    });
    objs[cat - 1] = '<< /Type /Catalog /Pages ' + pagesId + ' 0 R >>';
    objs[pagesId - 1] = '<< /Type /Pages /Kids [' + pages.map(function (p) { return p + ' 0 R'; }).join(' ') + '] /Count ' + pages.length + ' >>';
    var info = add('<< /Title (' + enc(title || 'Steel drawings') + ') /Producer (IS Steel Designer) >>');
    var out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', offs = [];
    objs.forEach(function (o, i) { offs.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
    var xref = out.length;
    out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map(function (v) { return ('0000000000' + v).slice(-10) + ' 00000 n \n'; }).join('');
    out += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root ' + cat + ' 0 R /Info ' + info + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF';
    return out;
  }
  function toBytes(s) { var b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b; }
  function download(sheets, name, title) {
    var blob = new Blob([toBytes(build(sheets, title))], { type: 'application/pdf' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 400);
  }
  var api = { build: build, download: download, toBytes: toBytes };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PDFExport = api;
})(this);
