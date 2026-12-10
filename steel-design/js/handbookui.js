/* Section handbook tab – SP 6 / IS 808 tables, capacity & safe-load tables (LSM + WSM). */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fx(x, d) { return x === null || x === undefined || isNaN(x) ? '–' : Number(x).toFixed(d === undefined ? 1 : d); }
  var st = { fam: 'ISMB', sel: 'ISMB 300', grade: 'E250', method: 'LSM', q: '', sort: null, view: 'props' };
  try { Object.assign(st, JSON.parse(localStorage.getItem('is-handbook-v1')) || {}); } catch (e) { }
  function save() { try { localStorage.setItem('is-handbook-v1', JSON.stringify(st)); } catch (e) { } }

  function famSecs() {
    var q = st.q.trim().toUpperCase();
    var l = Sections.LIB.filter(function (s) { return q ? s.name.toUpperCase().indexOf(q) >= 0 : s.family === st.fam; });
    if (st.sort) { var k = st.sort; l = l.slice().sort(function (a, b) { return (a[k] || 0) - (b[k] || 0); }); }
    return l;
  }
  /* small dimensioned sketch */
  function sketch(s) {
    var W = 200, H = 200, sc = 150 / Math.max(s.h || 1, s.b || 1), cx = W / 2, cy = H / 2, P = [];
    function poly(pts) { P.push('<polygon points="' + pts.map(function (p) { return (cx + p[0] * sc).toFixed(1) + ',' + (cy - p[1] * sc).toFixed(1); }).join(' ') + '" fill="#c9d6ea" stroke="#0b3d78" stroke-width="1.4"/>'); }
    var h = s.h, b = s.b, tf = s.tf, tw = s.tw, t = s.t;
    if (s.type === 'I') poly([[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, -h / 2 + tf], [tw / 2, -h / 2 + tf], [tw / 2, h / 2 - tf], [b / 2, h / 2 - tf], [b / 2, h / 2], [-b / 2, h / 2], [-b / 2, h / 2 - tf], [-tw / 2, h / 2 - tf], [-tw / 2, -h / 2 + tf], [-b / 2, -h / 2 + tf]]);
    else if (s.type === 'C') poly([[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, -h / 2 + tf], [-b / 2 + tw, -h / 2 + tf], [-b / 2 + tw, h / 2 - tf], [b / 2, h / 2 - tf], [b / 2, h / 2], [-b / 2, h / 2]]);
    else if (s.type === 'L') poly([[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, -h / 2 + t], [-b / 2 + t, -h / 2 + t], [-b / 2 + t, h / 2], [-b / 2, h / 2]]);
    else if (s.type === '2L') { var a = s.leg, g = s.gap; sc = 150 / Math.max(a, 2 * a + g); poly([[-g / 2, -a / 2], [-g / 2 - a, -a / 2], [-g / 2 - a, -a / 2 + t], [-g / 2 - t, -a / 2 + t], [-g / 2 - t, a / 2], [-g / 2, a / 2]]); poly([[g / 2, -a / 2], [g / 2 + a, -a / 2], [g / 2 + a, -a / 2 + t], [g / 2 + t, -a / 2 + t], [g / 2 + t, a / 2], [g / 2, a / 2]]); }
    else if (s.family === 'CHS' || s.type === 'ROD') { P.push('<circle cx="' + cx + '" cy="' + cy + '" r="' + (h / 2 * sc) + '" fill="#c9d6ea" stroke="#0b3d78" stroke-width="1.4"/>'); if (s.family === 'CHS') P.push('<circle cx="' + cx + '" cy="' + cy + '" r="' + ((h / 2 - t) * sc) + '" fill="#fff" stroke="#0b3d78" stroke-width="1.4"/>'); }
    else if (s.type === 'HOLLOW') { poly([[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, h / 2], [-b / 2, h / 2]]); P.push('<rect x="' + (cx - (b / 2 - t) * sc) + '" y="' + (cy - (h / 2 - t) * sc) + '" width="' + ((b - 2 * t) * sc) + '" height="' + ((h - 2 * t) * sc) + '" fill="#fff" stroke="#0b3d78" stroke-width="1.4"/>'); }
    else if (s.type === 'CF') { var c = s.lip, pts = s.family === 'CF-Z' ? [[-b, -h / 2 + c], [-b, -h / 2], [0, -h / 2], [0, h / 2], [b, h / 2], [b, h / 2 - c]] : [[b / 2, -h / 2 + c], [b / 2, -h / 2], [-b / 2, -h / 2], [-b / 2, h / 2], [b / 2, h / 2], [b / 2, h / 2 - c]]; sc = 150 / Math.max(h, 2 * b); P.push('<polyline points="' + pts.map(function (p) { return (cx + p[0] * sc).toFixed(1) + ',' + (cy - p[1] * sc).toFixed(1); }).join(' ') + '" fill="none" stroke="#0b3d78" stroke-width="2.5"/>'); }
    P.push('<line x1="10" y1="' + cy + '" x2="' + (W - 10) + '" y2="' + cy + '" stroke="#d65db1" stroke-dasharray="6 3 1 3"/><line x1="' + cx + '" y1="10" x2="' + cx + '" y2="' + (H - 10) + '" stroke="#d65db1" stroke-dasharray="6 3 1 3"/>');
    P.push('<text x="' + (W - 12) + '" y="' + (cy - 4) + '" font-size="11" text-anchor="end">z</text><text x="' + (cx + 4) + '" y="20" font-size="11">y</text>');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="200" height="200" style="background:#fff;border:1px solid var(--line);border-radius:8px">' + P.join('') + '</svg>';
  }

  function render() {
    var el = $('#tab-handbook'); if (!el) return;
    var famCounts = {}; Sections.LIB.forEach(function (s) { famCounts[s.family] = (famCounts[s.family] || 0) + 1; });
    var h = '<div class="gwrap"><aside class="gside"><div class="card"><h3>📘 Section handbook <span class="muted small">SP 6 · IS 808 · IS 800:2007</span></h3>' +
      '<div class="field"><label>Search any section</label><input id="hbQ" placeholder="e.g. ISMB 3, 75x50, SHS" value="' + esc(st.q) + '"></div>' +
      '<div class="row2"><div class="field"><label>Steel grade (IS 2062)</label><select id="hbGrade">' + Object.keys(Sections.GRADES).map(function (g) { return '<option' + (g === st.grade ? ' selected' : '') + '>' + g + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>Design method</label><select id="hbMeth"><option value="LSM"' + (st.method === 'LSM' ? ' selected' : '') + '>Limit state (factored)</option><option value="WSM"' + (st.method === 'WSM' ? ' selected' : '') + '>Permissible stress (Sec 11)</option></select></div></div>' +
      '<div class="small muted">' + Sections.LIB.length + ' sections in ' + Sections.FAMILIES.length + ' series</div></div>' +
      '<div class="card"><h3>Series</h3>' + Sections.FAMILIES.map(function (f) { return '<div class="hbfam' + (f.id === st.fam && !st.q ? ' on' : '') + '" data-fam="' + f.id + '"><b>' + esc(f.label) + '</b><span class="muted small"> ' + esc(f.code) + ' · ' + (famCounts[f.id] || 0) + '</span></div>'; }).join('') + '</div>' +
      '<div class="card"><h3>SP 6 handbooks & what changed</h3><div class="subtabs"><button data-hv="props"' + (st.view === 'props' ? ' class="active"' : '') + '>Tables</button><button data-hv="sp6"' + (st.view === 'sp6' ? ' class="active"' : '') + '>SP 6 parts</button><button data-hv="chg"' + (st.view === 'chg' ? ' class="active"' : '') + '>IS 800 changes</button></div></div></aside>' +
      '<section class="gmain" id="hbMain"></section></div>';
    el.innerHTML = h;
    $('#hbQ').oninput = function (e) { st.q = e.target.value; save(); main(); $$('.hbfam').forEach(function (x) { x.classList.toggle('on', !st.q && x.getAttribute('data-fam') === st.fam); }); };
    $('#hbGrade').onchange = function (e) { st.grade = e.target.value; save(); main(); };
    $('#hbMeth').onchange = function (e) { st.method = e.target.value; save(); main(); };
    $$('.hbfam').forEach(function (x) { x.onclick = function () { st.fam = x.getAttribute('data-fam'); st.q = ''; $('#hbQ').value = ''; var f = famSecs(); if (f.length && f.every(function (s) { return s.name !== st.sel; })) st.sel = f[Math.min(f.length - 1, Math.floor(f.length / 2))].name; save(); render(); }; });
    $$('[data-hv]').forEach(function (b) { b.onclick = function () { st.view = b.getAttribute('data-hv'); save(); render(); }; });
    main();
  }
  function main() {
    var m = $('#hbMain'); if (!m) return;
    if (st.view === 'sp6') { m.innerHTML = '<div class="card"><h3>SP 6 – Handbook for structural engineers (BIS)</h3><table><tr><th>Part</th><th>Title</th><th>How this app uses it</th></tr>' + Handbook.SP6.map(function (r) { return '<tr><td><b>' + esc(r[0]) + '</b></td><td>' + esc(r[1]) + '</td><td class="small">' + esc(r[2]) + '</td></tr>'; }).join('') + '</table><p class="small muted">SP 6 handbooks were prepared for the working-stress IS 800 of their time. Their section designations continue in IS 808:2021; capacities here are recomputed to IS 800:2007. Verify the edition and amendments in force before use.</p></div>'; return; }
    if (st.view === 'chg') { m.innerHTML = '<div class="card"><h3>Changes from SP 6 / IS 800:1984 to IS 800:2007 that affect these tables</h3><ol>' + Handbook.CHANGES.map(function (c) { return '<li style="margin-bottom:6px">' + esc(c) + '</li>'; }).join('') + '</ol></div>'; return; }
    var L = famSecs(), s = Sections.get(st.sel) || L[0];
    if (L.length && L.indexOf(s) < 0 && !st.q) s = L[0];
    var cols = [['name', 'Designation'], ['w', 'kg/m', 1], ['A', 'A cm²', 2, 100], ['h', 'h', 0], ['b', 'b', 0], ['tf', 'tf', 1], ['tw', 'tw', 1], ['Iz', 'Iz cm⁴', 1, 1e4], ['Iy', 'Iy cm⁴', 1, 1e4], ['rz', 'rz cm', 2, 10], ['ry', 'ry cm', 2, 10], ['rmin', 'rmin cm', 2, 10], ['Zez', 'Zez cm³', 1, 1e3], ['Zey', 'Zey cm³', 1, 1e3], ['Zpz', 'Zpz cm³', 1, 1e3]];
    var fy = function (x) { return Sections.fyOf(st.grade, Math.max(x.tf || x.t || 0, x.tw || 0)); };
    var h = '<div class="card"><h3>' + esc(st.q ? 'Search: ' + st.q : (Sections.FAMILIES.filter(function (f) { return f.id === st.fam; })[0] || {}).label) + ' <span class="muted small">' + L.length + ' sections · click a row for design tables · click a heading to sort</span> <button class="small" id="hbCsv">⬇ CSV</button></h3><div class="tablewrap" style="max-height:330px;overflow:auto"><table class="hbt"><tr>' +
      cols.map(function (c) { return '<th' + (c[0] === 'name' ? '' : ' class="num" data-sort="' + c[0] + '"') + ' style="cursor:pointer">' + c[1] + '</th>'; }).join('') + '<th>Class (' + st.grade + ')</th></tr>' +
      L.map(function (x) { return '<tr data-sec="' + esc(x.name) + '"' + (s && x.name === s.name ? ' class="sel"' : '') + ' style="cursor:pointer">' + cols.map(function (c) { var v = x[c[0]]; return c[0] === 'name' ? '<td><b>' + esc(v) + '</b></td>' : '<td class="num">' + fx(v === undefined ? null : v / (c[3] || 1), c[2]) + '</td>'; }).join('') + '<td class="small">' + esc(Design.classify(x, fy(x))) + '</td></tr>'; }).join('') + '</table></div></div>';
    if (s) h += detail(s);
    m.innerHTML = h;
    $$('#hbMain [data-sec]').forEach(function (r) { r.onclick = function () { st.sel = r.getAttribute('data-sec'); save(); main(); }; });
    $$('#hbMain [data-sort]').forEach(function (th) { th.onclick = function () { st.sort = st.sort === th.getAttribute('data-sort') ? null : th.getAttribute('data-sort'); save(); main(); }; });
    $('#hbCsv').onclick = function () { var rows = [cols.map(function (c) { return c[1]; }).concat(['Class'])].concat(L.map(function (x) { return cols.map(function (c) { var v = x[c[0]]; return c[0] === 'name' ? v : fx(v === undefined ? null : v / (c[3] || 1), c[2]); }).concat([Design.classify(x, fy(x))]); })); dl((st.q || st.fam) + '_sections.csv', rows.map(function (r) { return r.join(','); }).join('\n'), 'text/csv'); };
    var pb = $('#hbPdf'); if (pb) pb.onclick = function () { PDFExport.download([sheet(s)], s.name.replace(/\s+/g, '_') + '_' + st.method + '.pdf', s.name); };
    var cp = $('#hbCopy'); if (cp) cp.onclick = function () { try { navigator.clipboard.writeText(s.name); cp.textContent = '✔ copied'; } catch (e) { } };
  }
  function detail(s) {
    var c = Handbook.capacity(s, st.grade, st.method), wsm = c.method === 'WSM', u = wsm ? 'permissible (service)' : 'design (factored)';
    var fam = Sections.FAMILIES.filter(function (f) { return f.id === s.family; })[0] || {};
    var h = '<div class="card"><h3>' + esc(s.name) + ' <span class="muted small">' + esc(fam.code || '') + ' · ' + st.grade + ' fy ' + c.fy + ' / fu ' + c.fu + ' MPa · ' + esc(c.cls) + ' · ' + (wsm ? 'IS 800:2007 Section 11 – permissible stresses' : 'IS 800:2007 limit state, γm0 = 1.10') + '</span> <button class="small" id="hbPdf">⬇ PDF sheet</button> <button class="small" id="hbCopy">Copy name</button></h3>' +
      '<div style="display:flex;gap:16px;flex-wrap:wrap"><div>' + sketch(s) + '</div><div style="flex:1;min-width:260px"><table>' + Handbook.props(s).map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td class="num">' + r[1] + '</td><td class="small muted">' + esc(r[2]) + '</td></tr>'; }).join('') + '</table></div>' +
      '<div style="flex:1;min-width:260px"><table><tr><th colspan="2">Member capacities – ' + u + '</th></tr>' +
      '<tr><td>Tension (gross yield, cl 6.2' + (wsm ? ' / 11.2' : '') + ')</td><td class="num"><b>' + fx(c.T, 0) + '</b> kN</td></tr>' +
      (c.V !== null ? '<tr><td>Shear (cl 8.4' + (wsm ? ' / 11.4.2' : '') + ')</td><td class="num"><b>' + fx(c.V, 0) + '</b> kN</td></tr>' : '') +
      (c.Mz !== undefined ? '<tr><td>Moment Mz, laterally restrained (cl 8.2.1' + (wsm ? ' / 11.4.1' : '') + ')</td><td class="num"><b>' + fx(c.Mz, 1) + '</b> kNm</td></tr><tr><td>Moment My (minor axis)</td><td class="num"><b>' + fx(c.My, 1) + '</b> kNm</td></tr>' : '') +
      '</table><p class="small muted">' + (wsm ? 'σat = 0.6fy, σac = 0.6fcd (γm0 = 1), σbc = ' + (c.cls === 'Plastic' || c.cls === 'Compact' ? '0.66' : '0.60') + 'fy, τ = 0.4fy. Compare with service loads.' : 'Compare with factored loads (γf per IS 800 Table 4). Tension rupture and block shear depend on the end connection (cl 6.3, 6.4).') + '</p></div></div></div>';
    // axial
    var ax = c.axes, lbl = { z: 'z-z (major)', y: 'y-y (minor)', v: 'v-v (min. principal)' };
    h += '<div class="card"><h3>Axial compression capacity vs effective length KL <span class="muted small">SP 6(3) style · IS 800 cl 7.1.2 · ' + u + ' · buckling class ' + ax.map(function (a) { return a + ': α ' + (s.type === 'L' ? 0.49 : Handbook.alpha(s, a)); }).join(', ') + ' · grey = KL/r > 180 (Table 3), – = KL/r > 250</span></h3><div class="tablewrap"><table><tr><th>KL (m)</th>' + c.P.map(function (r) { return '<th class="num">' + r.KL + '</th>'; }).join('') + '</tr>' +
      ax.map(function (a) { return '<tr><td>' + lbl[a] + ' (kN)</td>' + c.P.map(function (r) { var v = r[a]; return '<td class="num"' + (r['lam' + a] > 180 ? ' style="color:#9aa5b4"' : '') + '>' + (v === null ? '–' : fx(v, 0)) + '</td>'; }).join('') + '</tr><tr><td class="small muted">KL/r ' + a + '</td>' + c.P.map(function (r) { return '<td class="num small muted">' + fx(r['lam' + a], 0) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div></div>';
    if (c.MLT) h += '<div class="card"><h3>Bending capacity Mz vs unbraced length LLT <span class="muted small">IS 800 cl 8.2.2, Annex E · simply supported, no destabilising load · ' + u + '</span></h3><div class="tablewrap"><table><tr><th>LLT (m)</th>' + c.MLT.map(function (r) { return '<th class="num">' + r.L + '</th>'; }).join('') + '</tr><tr><td>Mz (kNm)</td>' + c.MLT.map(function (r) { return '<td class="num">' + fx(r.M, 1) + '</td>'; }).join('') + '</tr><tr><td class="small muted">χLT</td>' + c.MLT.map(function (r) { return '<td class="num small muted">' + fx(r.chi, 2) + '</td>'; }).join('') + '</tr></table></div></div>';
    if (c.UDL) h += '<div class="card"><h3>Safe uniformly distributed service load (kN/m) on a simply supported span <span class="muted small">SP 6(2) style · self-weight deducted · ' + (wsm ? 'permissible stresses' : 'LSM capacity ÷ γf 1.5') + ' · deflection span/300 (Table 6)</span></h3><div class="tablewrap"><table><tr><th>Span (m)</th>' + c.UDL.map(function (r) { return '<th class="num">' + r.L + '</th>'; }).join('') + '</tr>' +
      '<tr><td>Compression flange restrained – strength</td>' + c.UDL.map(function (r) { return '<td class="num">' + fx(r.restrained, 1) + '</td>'; }).join('') + '</tr>' +
      '<tr><td>Compression flange unrestrained – strength (LTB)</td>' + c.UDL.map(function (r) { return '<td class="num">' + fx(r.unrestrained, 1) + '</td>'; }).join('') + '</tr>' +
      '<tr><td>Deflection limit span/300</td>' + c.UDL.map(function (r) { return '<td class="num">' + fx(r.defl, 1) + '</td>'; }).join('') + '</tr>' +
      '<tr><th>Safe load, restrained (governing)</th>' + c.UDL.map(function (r) { return '<th class="num">' + fx(r.safe, 1) + ' <span class="small muted">' + r.gov + '</span></th>'; }).join('') + '</tr></table></div><p class="small muted">M = moment, V = shear, δ = deflection governs. For unrestrained beams use the smaller of the LTB row and the deflection row.</p></div>';
    return h;
  }
  function sheet(s) {
    var c = Handbook.capacity(s, st.grade, st.method), sh = new Drawings.Sheet({ inp: { projectName: 'Section handbook – ' + s.name, jobNo: 'SP6' } }, 'HB-' + s.name.replace(/\s+/g, ''), 'Section data & capacity tables', s.name + ' – ' + st.grade + ' – ' + (c.method === 'WSM' ? 'IS 800:2007 SECTION 11 PERMISSIBLE STRESS' : 'IS 800:2007 LIMIT STATE'));
    sh.frame();
    sh.table(20, 24, [{ h: 'Property', w: 60 }, { h: 'Value', w: 22 }, { h: 'Unit', w: 16 }], Handbook.props(s), 4);
    var rows = [['Section class', c.cls], ['Tension (kN)', fx(c.T, 0)], ['Shear (kN)', fx(c.V, 0)], ['Mz restrained (kNm)', fx(c.Mz, 1)], ['My (kNm)', fx(c.My, 1)]];
    sh.table(130, 24, [{ h: 'Capacity', w: 50 }, { h: 'Value', w: 25 }], rows, 4);
    var kc = [{ h: 'KL m', w: 14 }].concat(c.axes.map(function (a) { return { h: 'P ' + a + ' kN', w: 20 }; }));
    sh.text(220, 22, 'AXIAL CAPACITY vs KL', 2.4, 'start', 'tb');
    sh.table(220, 24, kc, c.P.map(function (r) { return [r.KL].concat(c.axes.map(function (a) { return r[a] === null ? '-' : fx(r[a], 0); })); }), 4);
    if (c.MLT) { sh.text(290, 22, 'Mz vs LLT', 2.4, 'start', 'tb'); sh.table(290, 24, [{ h: 'LLT m', w: 14 }, { h: 'Mz kNm', w: 20 }], c.MLT.map(function (r) { return [r.L, fx(r.M, 1)]; }), 4); }
    if (c.UDL) { sh.text(340, 22, 'SAFE UDL kN/m', 2.4, 'start', 'tb'); sh.table(340, 24, [{ h: 'Span', w: 12 }, { h: 'Restr.', w: 16 }, { h: 'Unrestr.', w: 16 }, { h: 'Safe', w: 14 }], c.UDL.map(function (r) { return [r.L, fx(r.restrained, 1), fx(r.unrestrained, 1), fx(r.safe, 1) + ' ' + r.gov]; }), 4); }
    Drawings.notes(sh, 20, 120, ['Section properties to IS 808:2021 / IS 12778 / IS 4923 (SP 6(1) designations). Angles and hollow sections computed from nominal dimensions without root radius.', 'Capacities to IS 800:2007 – ' + (c.method === 'WSM' ? 'Section 11 permissible stresses (compare with service loads).' : 'limit state, γm0 = 1.10 (compare with factored loads).'), 'Safe UDL: simply supported, self-weight deducted, deflection span/300.', 'Verify the edition and amendments of the codes in force before use.']);
    return sh;
  }
  function dl(name, text, type) { var bl = new Blob([text], { type: type }), a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 300); }
  window.HandbookUI = { init: render };
})();
