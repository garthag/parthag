/* 3D Structure Modeller UI – STAAD / Tekla / AutoCAD-inspired.
 * Tool palette, plan / elevation / 3D views, grid & end/mid snapping,
 * rubber-band placement, select / move / copy / offset / mirror / delete,
 * undo / redo, properties panel, command line, results, BOM, drawings.
 */
(function () {
  'use strict';
  var KEY = 'is-modeller-v1';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fx(x, d) { return (x === null || x === undefined || isNaN(x)) ? '–' : Number(x).toFixed(d === undefined ? 2 : d); }
  var ROLECOL = { column: '#5aa9ff', floor: '#ffb347', tie: '#f6d365', wind: '#c38bff', crossover: '#ff8fab', bracing: '#ff5d8f', strut: '#c38bff', joist: '#ffcf8a', stringer: '#ff9f43', handrail: '#9be15d', hrpost: '#7fc94a', chord: '#ffd166', web: '#ffe8a3', stile: '#ff7b7b', rung: '#ff7b7b', cage: '#ffaaaa', tread: '#ffc078', runway: '#ffa94d', rod: '#ff5d8f' };
  var TOOLS = [
    ['select', '⬚', 'Select (click, Shift = add)'], ['column', '▮', 'Column'], ['beam', '━', 'Floor beam'], ['tie', '┅', 'Tie beam'], ['crossover', '⤫', 'Cross-over beam'], ['bracing', '╲', 'Bracing (draw in elevation)'],
    ['truss', '△', 'Truss'], ['windgirder', '⧖', 'Wind girder'], ['platform', '▦', 'Platform (2 corners)'], ['walkway', '═', 'Walkway'], ['stair', '⫽', 'Staircase (bottom → top)'], ['ladder', '☰', 'Cage ladder'], ['handrail', '╤', 'Handrail (click points, double-click / Enter to finish)'], ['plate', '▭', 'Plate (base / gusset / spacer / stiffener…)'],
    ['rod', '⟋', 'Tie / sag / bracing rod (tension only)'], ['equipment', '⬛', 'Equipment on beams (click centre at support level)'], ['crane', '⇶', 'EOT crane runway (rail A start → end, at the To level)'], ['bridge', '🌉', 'Bridge / gallery (support A → support B, at the To level)'],
    ['move', '✥', 'Move (base point → destination)'], ['copy', '⧉', 'Copy (base point → destination, repeat)'], ['offset', '⇉', 'Offset selected beam'], ['mirror', '⇋', 'Mirror selected about a grid line'], ['delete', '✖', 'Delete selected']
  ];
  var CLICKS = { bridge: 2, rod: 2, equipment: 1, crane: 2, column: 1, ladder: 1, plate: 1, beam: 2, tie: 2, crossover: 2, bracing: 2, truss: 2, windgirder: 2, platform: 2, walkway: 2, stair: 2, move: 2, copy: 2 };

  var model = load(), hist = new Modeller.History(model), sel = [], tool = 'select', picks = [], B = null, BOMR = null, SH = [], curSheet = 0;
  var hrStyle = 'pipe2', ortho = false, lastMouse = null;
  var view = { mode: 'plan', level: 1, axis: 'y', gi: 0, from: 0, to: 1 }, vb = null, colourUtil = false, out = 'res', cmdHist = [], hidx = -1, v3 = null, inited = false, solid = localStorage.getItem('is-mod-solid') !== '0';
  function load() { try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && s.objects) return s; } catch (e) { } return Modeller.sample(); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(model)); } catch (e) { } }
  function commit() { hist.push(model); save(); recompute(); }
  var anaErr = '';
  function recompute() {
    anaErr = '';
    var st = Modeller3D.settings(model);
    if (st.analysis === '3d') { try { B = Modeller3D.analyse3d(model); } catch (e) { anaErr = e.message; B = Modeller.analyse(model); } }
    else B = Modeller.analyse(model);
    BOMR = Modeller.bom(B); markIndex();
  }
  var markOf = {};
  function markIndex() { markOf = {}; BOMR.marks.forEach(function (m) { markOf[m.role + '|' + m.sec + '|' + m.L] = m.mark; }); }
  function mmark(m) { return markOf[m.role + '|' + m.sec + '|' + Math.round(m.L / 5) * 5] || ''; }
  function lvl(i) { return model.levels[Math.max(0, Math.min(model.levels.length - 1, i))]; }

  /* ---------------- layout ---------------- */
  function render() {
    var el = $('#tab-modeller');
    var lvOpts = function (v) { return model.levels.map(function (l, i) { return '<option value="' + i + '"' + (i === v ? ' selected' : '') + '>' + esc(l.name) + ' (' + l.z + ')</option>'; }).join(''); };
    var gOpts = (view.axis === 'y' ? model.grids.ly.map(function (n, i) { return '<option value="' + i + '"' + (i === view.gi ? ' selected' : '') + '>Grid ' + n + ' (y = ' + model.grids.y[i] + ')</option>'; }) : model.grids.lx.map(function (n, i) { return '<option value="' + i + '"' + (i === view.gi ? ' selected' : '') + '>Grid ' + n + ' (x = ' + model.grids.x[i] + ')</option>'; })).join('');
    el.innerHTML = '<div class="mod"><div class="mtool">' + TOOLS.map(function (t, i) { return (t[0] === 'move' ? '<hr>' : '') + '<button title="' + esc(t[2]) + '" data-tool="' + t[0] + '"' + (t[0] === tool ? ' class="on"' : '') + '><span>' + t[1] + '</span><small>' + esc(t[2].split(' (')[0]) + '</small></button>'; }).join('') +
      '<hr><button data-act="undo" title="Undo (Ctrl+Z)"><span>↶</span><small>Undo</small></button><button data-act="redo" title="Redo (Ctrl+Y)"><span>↷</span><small>Redo</small></button></div>' +
      '<div class="mcenter"><div class="cadbar"><button class="small" data-view="plan">Plan</button><button class="small" data-view="elev">Elevation</button><button class="small" data-view="3d">3D</button><span class="sep"></span>' +
      (view.mode === 'plan' ? 'Level <select id="mLevel">' + lvOpts(view.level) + '</select>' : view.mode === 'elev' ? '<select id="mAxis"><option value="y"' + (view.axis === 'y' ? ' selected' : '') + '>Along X (grid A, B…)</option><option value="x"' + (view.axis === 'x' ? ' selected' : '') + '>Along Y (grid 1, 2…)</option></select> <select id="mGrid">' + gOpts + '</select>' : '') +
      '<span class="sep"></span>From <select id="mFrom">' + lvOpts(view.from) + '</select> To <select id="mTo">' + lvOpts(view.to) + '</select><span class="sep"></span>' +
      '<label class="chip" title="F8"><input type="checkbox" id="mOrtho"' + (ortho ? ' checked' : '') + '>ortho</label><label class="chip"><input type="checkbox" id="mUtil"' + (colourUtil ? ' checked' : '') + '>colour by utilisation</label><button class="small" id="mFit">⤢ Extents</button><span style="flex:1"></span><span id="mXY" class="mono">X 0 Y 0 Z 0</span></div>' +
      '<div id="mView" class="mview"></div><div class="cadinfo" id="mPrompt"></div>' +
      '<div class="mcmd"><div id="mLog" class="mlog"></div><input id="mCmd" autocomplete="off" placeholder="Command (HELP): COL A1 GL FL2 ISHB 300 · BEAM A1 A2 FL1 ISMB 300 · STAIR 0,0,0 3000,0,2000 900 · COPY 0,6000 2 · LEVEL FL3 12000"></div></div>' +
      '<div class="mprops" id="mProps"></div></div>' +
      '<div class="subtabs" id="mOut" style="margin-top:12px">' + [['res', 'Analysis & IS 800 checks'], ['ana', '3D analysis: loads, P-Δ, drift'], ['conn', 'Joints & base plates'], ['clash', 'Clash check (' + (B.d3 ? B.d3.clashes.length : 0) + ')'], ['bom', 'BOM & member schedule'], ['dwg', 'Drawings'], ['grid', 'Grids, levels & loads'], ['lib', 'Section & plate library']].map(function (t) { return '<button data-out="' + t[0] + '"' + (t[0] === out ? ' class="active"' : '') + '>' + t[1] + '</button>'; }).join('') + '</div><div id="mOutBody"></div>';
    $$('#tab-modeller [data-tool]').forEach(function (b) { b.onclick = function () { setTool(b.getAttribute('data-tool')); }; });
    $$('#tab-modeller [data-act]').forEach(function (b) { b.onclick = function () { if (b.getAttribute('data-act') === 'undo') undo(); else redo(); }; });
    $$('#tab-modeller [data-view]').forEach(function (b) { b.classList.toggle('primary', b.getAttribute('data-view') === view.mode); b.onclick = function () { view.mode = b.getAttribute('data-view'); vb = null; render(); }; });
    if ($('#mLevel')) $('#mLevel').onchange = function (e) { view.level = +e.target.value; view.to = view.level; draw(); };
    if ($('#mAxis')) $('#mAxis').onchange = function (e) { view.axis = e.target.value; view.gi = 0; vb = null; render(); };
    if ($('#mGrid')) $('#mGrid').onchange = function (e) { view.gi = +e.target.value; draw(); };
    $('#mFrom').onchange = function (e) { view.from = +e.target.value; };
    $('#mTo').onchange = function (e) { view.to = +e.target.value; };
    $('#mUtil').onchange = function (e) { colourUtil = e.target.checked; draw(); };
    $('#mOrtho').onchange = function (e) { ortho = e.target.checked; };
    $('#mFit').onclick = function () { vb = null; draw(); };
    $$('#mOut button').forEach(function (b) { b.onclick = function () { out = b.getAttribute('data-out'); $$('#mOut button').forEach(function (x) { x.classList.toggle('active', x === b); }); outBody(); }; });
    var ci = $('#mCmd');
    ci.onkeydown = function (e) {
      if (e.key === 'Enter') { runCmd(ci.value); ci.value = ''; hidx = -1; }
      else if (e.key === 'ArrowUp') { if (cmdHist.length) { hidx = Math.min(cmdHist.length - 1, hidx + 1); ci.value = cmdHist[cmdHist.length - 1 - hidx]; } e.preventDefault(); }
      else if (e.key === 'ArrowDown') { hidx = Math.max(-1, hidx - 1); ci.value = hidx >= 0 ? cmdHist[cmdHist.length - 1 - hidx] : ''; e.preventDefault(); }
      e.stopPropagation();
    };
    draw(); props(); outBody(); prompt();
  }
  function log(msg) { var l = $('#mLog'); if (!l) return; l.innerHTML += '<div>' + esc(msg) + '</div>'; l.scrollTop = 1e9; }
  function setTool(t) {
    if (t === 'delete') { if (sel.length) { runCmd('DEL'); } return; }
    if (t === 'offset') { if (sel.length !== 1) { log('✖ Select one beam first, then Offset.'); return; } var d = prompt2('Offset distance (mm, + left / − right):', '1000'); if (d !== null) runCmd('OFFSET ' + d); return; }
    if (t === 'mirror') { if (!sel.length) { log('✖ Select objects first.'); return; } var a = prompt2('Mirror about X = (mm)  — or type y=12000', String(model.grids.x[model.grids.x.length - 1] / 2)); if (a === null) return; var ax = /^y=/i.test(a) ? 'y' : 'x'; runCmd('MIRROR ' + ax + ' ' + parseFloat(a.replace(/^[xy]=/i, ''))); return; }
    if ((t === 'move' || t === 'copy') && !sel.length) { log('✖ Select objects first, then ' + t.toUpperCase() + '.'); return; }
    tool = t; picks = []; $$('#tab-modeller [data-tool]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tool') === t); }); prompt(); draw();
  }
  function prompt2(q, d) { return window.prompt(q, d); }
  function prompt() {
    var p = $('#mPrompt'); if (!p) return;
    var t = TOOLS.filter(function (x) { return x[0] === tool; })[0];
    var need = CLICKS[tool] || 0;
    if (tool === 'handrail') { p.innerHTML = '<b>Handrail</b> · style <select id="hrSty">' + Object.keys(Modeller.HR_STYLES).map(function (k) { return '<option value="' + k + '"' + (k === hrStyle ? ' selected' : '') + '>' + esc(Modeller.HR_STYLES[k].name) + '</option>'; }).join('') + '</select> · click points along the edge (' + picks.length + ' picked) · click the last point again or press Enter to finish · Esc cancel'; $('#hrSty').onchange = function (e) { hrStyle = e.target.value; }; return; }
    p.innerHTML = '<b>' + esc(t[2]) + '</b>' + (need ? ' · click ' + (picks.length ? 'point ' + (picks.length + 1) : 'first point') + ' of ' + need + (view.mode === 'plan' ? ' (plan @ ' + esc(lvl(view.level).name) + ')' : '') : ' · click a member to select · Del delete · Esc cancel · wheel zoom · drag pan') +
      ' · selected: <b>' + sel.length + '</b>' + (tool === 'column' || tool === 'ladder' || tool === 'stair' ? ' · from <b>' + esc(lvl(view.from).name) + '</b> to <b>' + esc(lvl(view.to).name) + '</b>' : '');
  }
  function runCmd(line) {
    if (!line.trim()) return;
    cmdHist.push(line); log('› ' + line);
    var U = line.trim().toUpperCase();
    if (U === 'UNDO' || U === 'U') { undo(); return; } if (U === 'REDO') { redo(); return; }
    if (U === 'SAMPLE IND' || U === 'SAMPLE2') { model = Modeller.sampleIndustrial(); sel = []; vb = null; commit(); render(); log('✔ Industrial sample loaded: crane bay with built-up columns, EOT runway, rod bracing, equipment platform'); return; }
    if (U === 'SAMPLE BRIDGE' || U === 'SAMPLE3') { model = Modeller.sampleBridge(); sel = []; vb = null; var rz = Modeller.autoSize(model, function () { recompute(); return B; }); commit(); render(); log('✔ Bridge sample loaded and auto-sized (' + rz.changed + ' section changes, max util ' + fx(B.util) + '): 30 m conveyor gallery on trestles + 18 m pipe bridge on bearings. Select one and open the designer.'); return; }
    if (U === 'SAMPLE') { model = Modeller.sample(); sel = []; commit(); render(); log('✔ Sample structure loaded'); return; }
    if (U === 'NEW') { model = Modeller.newModel(); sel = []; commit(); render(); return; }
    var last = picks.length ? picks[picks.length - 1] : null;
    if (/^\d+(\.\d+)?$/.test(line.trim()) && last && lastMouse && (CLICKS[tool] !== undefined || tool === 'handrail')) {
      var dd = +line.trim(), dir = [lastMouse[0] - last[0], lastMouse[1] - last[1], lastMouse[2] - last[2]], L = Math.hypot(dir[0], dir[1], dir[2]) || 1;
      if (ortho) { var ab = dir.map(Math.abs), mx = ab.indexOf(Math.max.apply(null, ab)); var sg = Math.sign(dir[mx]) || 1; dir = [0, 0, 0]; dir[mx] = sg; L = 1; }
      var np = [last[0] + dir[0] / L * dd, last[1] + dir[1] / L * dd, last[2] + dir[2] / L * dd];
      picks.push(np); log('✔ point at ' + dd + ' mm → ' + np.map(Math.round).join(', '));
      if (tool !== 'handrail' && picks.length >= (CLICKS[tool] || 1)) { place(); picks = []; }
      prompt(); return;
    }
    var msg = Modeller.command(model, line, sel, last);
    log(msg);
    if (msg[0] === '✔') { if (/^(DEL|ERASE|E)\b/i.test(line)) sel = []; commit(); render(); }
  }
  function undo() { model = hist.undo(); sel = []; save(); recompute(); render(); log('↶ Undo'); }
  function redo() { model = hist.redo(); sel = []; save(); recompute(); render(); log('↷ Redo'); }

  /* ---------------- views ---------------- */
  function inView(m) {
    if (view.mode === 'plan') { var z = lvl(view.level).z; return (Math.abs(m.a[2] - z) < 2 && Math.abs(m.b[2] - z) < 2) || (m.role === 'column' && Math.min(m.a[2], m.b[2]) <= z + 1 && Math.max(m.a[2], m.b[2]) >= z - 1); }
    var c = view.axis === 'y' ? model.grids.y[view.gi] : model.grids.x[view.gi], k = view.axis === 'y' ? 1 : 0;
    return Math.abs(m.a[k] - c) < 60 && Math.abs(m.b[k] - c) < 60;
  }
  function proj(p) { return view.mode === 'plan' ? [p[0], -p[1]] : view.axis === 'y' ? [p[0], -p[2]] : [p[1], -p[2]]; }
  function unproj(u, v) {
    if (view.mode === 'plan') return [u, -v, lvl(view.level).z];
    if (view.axis === 'y') return [u, model.grids.y[view.gi], -v];
    return [model.grids.x[view.gi], u, -v];
  }
  function extents() {
    var g = model.grids, xs, ys;
    if (view.mode === 'plan') { xs = g.x; ys = g.y.map(function (v) { return -v; }); }
    else { xs = view.axis === 'y' ? g.x : g.y; ys = model.levels.map(function (l) { return -l.z; }); }
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    var pad = Math.max(x1 - x0, y1 - y0, 4000) * 0.12;
    return [x0 - pad, y0 - pad, (x1 - x0) + 2 * pad, (y1 - y0) + 2 * pad];
  }
  function draw() {
    var host = $('#mView'); if (!host) return;
    if (view.mode === '3d') {
      host.innerHTML = '<div class="cadbar" style="border-radius:0"><button class="small" data-p="iso">Isometric</button><button class="small" data-p="front">Front</button><button class="small" data-p="top">Plan</button><button class="small" data-p="side">Side</button><label class="small" title="Draw members with their true section shape, orientation and offsets (like Tekla rendered view)"><input type="checkbox" id="m3Solid"' + (solid ? ' checked' : '') + '> Solid sections</label><button class="small primary" id="m3Ifc" title="IFC4 BIM model">⬇ IFC (BIM)</button><span class="muted small">left-drag orbit · right/shift-drag pan · wheel zoom · selected objects in cyan</span></div><canvas id="m3d" class="c3d" style="height:560px"></canvas>';
      if ($('#m3Ifc')) $('#m3Ifc').onclick = exportIfc;
      if ($('#m3Solid')) $('#m3Solid').onchange = function () { solid = this.checked; localStorage.setItem('is-mod-solid', solid ? '1' : '0'); var st = v3 && { yaw: v3.yaw, pitch: v3.pitch, zoom: v3.zoom, pan: v3.pan }; draw(); if (st && v3) { v3.yaw = st.yaw; v3.pitch = st.pitch; v3.zoom = st.zoom; v3.pan = st.pan; v3.draw(); } };
      var segs = [], polys = [], vmap = function (p) { return [p[0], p[2], p[1]]; };
      B.members.forEach(function (m) {
        var on = sel.indexOf(m.obj) >= 0, col = on ? '#00e5ff' : colourUtil && m.res ? ucol(m.res.util) : (ROLECOL[m.role] || '#9fc3ff');
        var sx = solid && window.Sections && Sections.get(m.sec), done = false;
        if (sx && Modeller.memberFrame && View3D.memberFaces) {
          try { var ol = Sections.outline(sx), F = Modeller.memberFrame(m), ph = Modeller.memberPhys(m); if (ol && ol.polys && ol.polys.length) { Array.prototype.push.apply(polys, View3D.memberFaces(ol, F, ph.a, ph.b, col, vmap)); done = true; } } catch (e) { done = false; }
        }
        if (!done) segs.push({ a: [m.a[0], m.a[2], m.a[1]], b: [m.b[0], m.b[2], m.b[1]], c: col, w: m.role === 'column' || m.role === 'floor' ? 2.5 : 1.3 });
      });
      B.items.forEach(function (it) {
        var on = sel.indexOf(it.obj) >= 0;
        if (it.kind === 'equip') {
          var c = it.at, x0 = c[0] - it.L / 2, x1 = c[0] + it.L / 2, y0 = c[1] - it.B / 2, y1 = c[1] + it.B / 2, z0 = c[2] + 50, z1 = c[2] + it.H, col = on ? '#00e5ff' : '#8fd3ff';
          var P = function (x, y, z) { return [x, z, y]; }, E = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
          E.forEach(function (p, k) { var q = E[(k + 1) % 4]; segs.push({ a: P(p[0], p[1], z0), b: P(q[0], q[1], z0), c: col, w: 1.2 }, { a: P(p[0], p[1], z1), b: P(q[0], q[1], z1), c: col, w: 1.2 }, { a: P(p[0], p[1], z0), b: P(p[0], p[1], z1), c: col, w: 1.2 }); });
          it.legs.forEach(function (p) { segs.push({ a: P(p[0], p[1], c[2]), b: P(p[0], p[1], z0), c: col, w: 2 }); });
        }
        if (it.kind === 'crane') { // crane bridge parked at mid-runway: two bridge girders + end carriages + crab
          var r = it.rails, sm = r.L / 2, cb = (it.data.c || 3500) / 2, zc = r.A[2] + 150, colc = on ? '#00e5ff' : '#ffd43b';
          var pt = function (s2, off) { return [r.A[0] + r.u[0] * s2 + r.n[0] * off, zc, r.A[1] + r.u[1] * s2 + r.n[1] * off]; };
          [-cb * 0.4, cb * 0.4].forEach(function (d) { segs.push({ a: pt(sm + d, 0), b: pt(sm + d, r.span), c: colc, w: 2.2 }); });
          [0, r.span].forEach(function (off) { segs.push({ a: pt(sm - cb, off), b: pt(sm + cb, off), c: colc, w: 2.2 }); });
          var cr = r.span * 0.35; segs.push({ a: pt(sm - cb * 0.5, cr), b: pt(sm + cb * 0.5, cr), c: '#ff6b6b', w: 3 });
          var hk = pt(sm, cr); segs.push({ a: hk, b: [hk[0], hk[1] - 2500, hk[2]], c: '#ff6b6b', w: 1 });
        }
      });
      v3 = new View3D($('#m3d'), segs, { polys: polys, label: model.name + ' – ' + B.members.length + ' members, ' + fx(BOMR.total / 1000, 2) + ' t' });
      $$('#mView [data-p]').forEach(function (x) { x.onclick = function () { v3.preset(x.getAttribute('data-p')); }; });
      return;
    }
    if (!vb) vb = extents();
    var g = model.grids, th = vb[2] / 70, s = ['<svg xmlns="http://www.w3.org/2000/svg" id="mSvg" viewBox="' + vb.join(' ') + '" preserveAspectRatio="xMidYMid meet"><rect x="-1e7" y="-1e7" width="2e7" height="2e7" fill="#10151d"/>'];
    var gl = 'stroke="#7a2a3a" stroke-width="1" vector-effect="non-scaling-stroke" stroke-dasharray="12 4 2 4"';
    if (view.mode === 'plan') {
      var Y0 = Math.min.apply(null, g.y), Y1 = Math.max.apply(null, g.y), X0 = Math.min.apply(null, g.x), X1 = Math.max.apply(null, g.x), ext = (X1 - X0 + Y1 - Y0) * 0.05 + 800;
      g.x.forEach(function (x, i) { s.push('<line x1="' + x + '" y1="' + (-Y0 + ext) + '" x2="' + x + '" y2="' + (-Y1 - ext) + '" ' + gl + '/><circle cx="' + x + '" cy="' + (-Y1 - ext - th) + '" r="' + th + '" fill="#1b2433" stroke="#e05a6e" vector-effect="non-scaling-stroke"/><text x="' + x + '" y="' + (-Y1 - ext - th * 0.65) + '" font-size="' + th + '" fill="#ffb3c0" text-anchor="middle">' + esc(g.lx[i]) + '</text>'); });
      g.y.forEach(function (y, i) { s.push('<line x1="' + (X0 - ext) + '" y1="' + (-y) + '" x2="' + (X1 + ext) + '" y2="' + (-y) + '" ' + gl + '/><circle cx="' + (X0 - ext - th) + '" cy="' + (-y) + '" r="' + th + '" fill="#1b2433" stroke="#e05a6e" vector-effect="non-scaling-stroke"/><text x="' + (X0 - ext - th) + '" y="' + (-y + th * 0.35) + '" font-size="' + th + '" fill="#ffb3c0" text-anchor="middle">' + esc(g.ly[i]) + '</text>'); });
    } else {
      var hs = view.axis === 'y' ? g.x : g.y, hl = view.axis === 'y' ? g.lx : g.ly, z0 = model.levels[0].z, z1 = model.levels[model.levels.length - 1].z;
      hs.forEach(function (x, i) { s.push('<line x1="' + x + '" y1="' + (-z0 + th * 2) + '" x2="' + x + '" y2="' + (-z1 - th * 2) + '" ' + gl + '/><text x="' + x + '" y="' + (-z0 + th * 3.6) + '" font-size="' + th + '" fill="#ffb3c0" text-anchor="middle">' + esc(hl[i]) + '</text>'); });
      model.levels.forEach(function (l) { s.push('<line x1="' + (hs[0] - th * 3) + '" y1="' + (-l.z) + '" x2="' + (hs[hs.length - 1] + th * 3) + '" y2="' + (-l.z) + '" stroke="#2f6b5a" stroke-width="1" vector-effect="non-scaling-stroke" stroke-dasharray="6 6"/><text x="' + (hs[hs.length - 1] + th * 3.2) + '" y="' + (-l.z + th * 0.3) + '" font-size="' + th * 0.8 + '" fill="#7fe0c0">' + esc(l.name) + ' ' + l.z + '</text>'); });
    }
    // members
    B.members.forEach(function (m) {
      if (!inView(m)) return;
      var on = sel.indexOf(m.obj) >= 0, col = on ? '#00e5ff' : colourUtil && m.res ? ucol(m.res.util) : (ROLECOL[m.role] || '#9fc3ff');
      if (view.mode === 'plan' && m.role === 'column') {
        var sc = Sections.get(m.sec) || { h: 300, b: 250 }; s.push('<rect data-obj="' + m.obj + '" x="' + (m.a[0] - sc.b / 2) + '" y="' + (-m.a[1] - sc.h / 2) + '" width="' + sc.b + '" height="' + sc.h + '" fill="' + col + '" stroke="#fff" stroke-width="1" vector-effect="non-scaling-stroke"/>');
        return;
      }
      var a = proj(m.a), b = proj(m.b), w = m.role === 'column' || m.role === 'floor' || m.role === 'chord' ? 3.5 : m.role === 'handrail' || m.role === 'rung' ? 1 : 2;
      s.push('<line data-obj="' + m.obj + '" x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="' + col + '" stroke-width="' + (on ? w + 2 : w) + '" vector-effect="non-scaling-stroke" stroke-linecap="round"/>');
    });
    // equipment footprints (plan) / outlines (elevation)
    B.items.forEach(function (it) {
      if (it.kind !== 'equip') return;
      var on = sel.indexOf(it.obj) >= 0, c = it.at, col = on ? '#00e5ff' : '#8fd3ff';
      if (view.mode === 'plan') { if (Math.abs(c[2] - lvl(view.level).z) > 2) return; s.push('<rect data-obj="' + it.obj + '" x="' + (c[0] - it.L / 2) + '" y="' + (-c[1] - it.B / 2) + '" width="' + it.L + '" height="' + it.B + '" fill="rgba(143,211,255,.18)" stroke="' + col + '" stroke-width="2" vector-effect="non-scaling-stroke"/>'); it.legs.forEach(function (p) { s.push('<circle cx="' + p[0] + '" cy="' + (-p[1]) + '" r="' + th * 0.5 + '" fill="' + col + '"/>'); }); s.push('<text x="' + c[0] + '" y="' + (-c[1]) + '" font-size="' + th + '" fill="#cfe9ff" text-anchor="middle">' + esc((model.objects.filter(function (o) { return o.id === it.obj; })[0] || {}).name || 'EQ') + '</text>'); }
      else { var k = view.axis === 'y' ? 1 : 0, cc = view.axis === 'y' ? model.grids.y[view.gi] : model.grids.x[view.gi], half = (k ? it.B : it.L) / 2; if (Math.abs(c[k] - cc) > half + 3000) return; var u0 = k ? c[0] - it.L / 2 : c[1] - it.B / 2, w0 = k ? it.L : it.B; s.push('<rect data-obj="' + it.obj + '" x="' + u0 + '" y="' + (-c[2] - it.H) + '" width="' + w0 + '" height="' + it.H + '" fill="rgba(143,211,255,.12)" stroke="' + col + '" stroke-dasharray="10 6" vector-effect="non-scaling-stroke"/>'); }
    });
    // marks
    var shown = {};
    B.members.forEach(function (m) {
      if (!inView(m) || m.role === 'handrail' || m.role === 'hrpost' || m.role === 'rung' || m.role === 'web' || m.role === 'cage') return;
      var a = proj(m.a), b = proj(m.b), mk = mmark(m), key = Math.round((a[0] + b[0]) / 2) + ',' + Math.round((a[1] + b[1]) / 2);
      if (!mk || shown[key]) return; shown[key] = 1;
      s.push('<text x="' + ((a[0] + b[0]) / 2) + '" y="' + ((a[1] + b[1]) / 2 - th * 0.3) + '" font-size="' + th * 1.15 + '" fill="#ffe9a8" text-anchor="middle" font-weight="bold">' + mk + '</text>');
    });
    s.push('<g id="mTemp"></g></svg>');
    host.innerHTML = s.join('');
    bindView();
  }
  function ucol(u) { return u > 1 ? '#ff4d4d' : u > 0.9 ? '#ffb020' : u > 0.5 ? '#3ddc97' : '#4fa3ff'; }

  /* ---------------- mouse ---------------- */
  function svgPt(e) { var svg = $('#mSvg'), p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; var q = p.matrixTransform(svg.getScreenCTM().inverse()); return [q.x, q.y]; }
  function snapPts() {
    var pts = [], g = model.grids;
    if (view.mode === 'plan') g.x.forEach(function (x) { g.y.forEach(function (y) { pts.push([x, -y]); }); });
    else (view.axis === 'y' ? g.x : g.y).forEach(function (x) { model.levels.forEach(function (l) { pts.push([x, -l.z]); }); });
    B.members.forEach(function (m) { if (!inView(m)) return; var a = proj(m.a), b = proj(m.b); pts.push(a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); });
    return pts;
  }
  function snap(pt) {
    if (ortho && picks.length) { var lp = proj(picks[picks.length - 1]); if (Math.abs(pt[0] - lp[0]) > Math.abs(pt[1] - lp[1])) pt = [pt[0], lp[1]]; else pt = [lp[0], pt[1]]; }
    var tol = vb[2] / 55, best = null;
    snapPts().forEach(function (p) { if (ortho && picks.length) { var lp2 = proj(picks[picks.length - 1]); if (Math.abs(p[0] - lp2[0]) > 1 && Math.abs(p[1] - lp2[1]) > 1) return; } var d = Math.hypot(p[0] - pt[0], p[1] - pt[1]); if (d < tol && (!best || d < best.d)) best = { d: d, p: p }; });
    return best ? best.p : [Math.round(pt[0] / 50) * 50, Math.round(pt[1] / 50) * 50];
  }
  function bindView() {
    var svg = $('#mSvg'), drag = null, moved = false;
    svg.addEventListener('wheel', function (e) { e.preventDefault(); var p = svgPt(e), f = e.deltaY < 0 ? 1 / 1.2 : 1.2; vb = [p[0] - (p[0] - vb[0]) * f, p[1] - (p[1] - vb[1]) * f, vb[2] * f, vb[3] * f]; svg.setAttribute('viewBox', vb.join(' ')); }, { passive: false });
    svg.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    svg.addEventListener('pointerdown', function (e) { var p0 = svgPt(e); drag = { x: e.clientX, y: e.clientY, vb: vb.slice(), box: tool === 'select' && e.button === 0 && !e.altKey, p0: p0, shift: e.shiftKey }; moved = false; });
    svg.addEventListener('pointermove', function (e) {
      var p = svgPt(e), sp = snap(p), w = unproj(sp[0], sp[1]);
      $('#mXY').textContent = 'X ' + Math.round(w[0]) + '  Y ' + Math.round(w[1]) + '  Z ' + Math.round(w[2]);
      lastMouse = w;
      if (drag) {
        var dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
        if (moved && drag.box) { var x0 = Math.min(drag.p0[0], p[0]), y0 = Math.min(drag.p0[1], p[1]), cr = p[0] < drag.p0[0]; $('#mTemp').innerHTML = '<rect x="' + x0 + '" y="' + y0 + '" width="' + Math.abs(p[0] - drag.p0[0]) + '" height="' + Math.abs(p[1] - drag.p0[1]) + '" fill="' + (cr ? 'rgba(61,220,151,.12)' : 'rgba(79,163,255,.12)') + '" stroke="' + (cr ? '#3ddc97' : '#4fa3ff') + '" stroke-dasharray="' + (cr ? '8 5' : '0') + '" vector-effect="non-scaling-stroke"/>'; return; }
        if (moved) { var k = drag.vb[2] / svg.clientWidth; vb[0] = drag.vb[0] - dx * k; vb[1] = drag.vb[1] - dy * k; svg.setAttribute('viewBox', vb.join(' ')); }
        return;
      }
      var t = $('#mTemp'), r = vb[2] / 160;
      t.innerHTML = '<circle cx="' + sp[0] + '" cy="' + sp[1] + '" r="' + r + '" fill="none" stroke="#00e5ff" stroke-width="2" vector-effect="non-scaling-stroke"/>' +
        (picks.length ? (function () { var a = proj(picks[0]); return tool === 'platform' ? '<rect x="' + Math.min(a[0], sp[0]) + '" y="' + Math.min(a[1], sp[1]) + '" width="' + Math.abs(sp[0] - a[0]) + '" height="' + Math.abs(sp[1] - a[1]) + '" fill="rgba(61,220,151,.15)" stroke="#3ddc97" vector-effect="non-scaling-stroke"/>' : '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + sp[0] + '" y2="' + sp[1] + '" stroke="#00e5ff" stroke-width="2" stroke-dasharray="8 6" vector-effect="non-scaling-stroke"/><text x="' + sp[0] + '" y="' + (sp[1] - r * 2) + '" font-size="' + vb[2] / 90 + '" fill="#00e5ff">' + Math.round(Math.hypot(sp[0] - a[0], sp[1] - a[1])) + ' mm</text>'; })() : '');
    });
    svg.addEventListener('pointerup', function (e) {
      var was = moved, dg = drag; drag = null;
      if (was && dg && dg.box) { boxSelect(dg.p0, svgPt(e), dg.shift); return; }
      if (was) return;
      if (e.button !== 0) return;
      var p = svgPt(e);
      if (tool === 'select') { pick(p, e.shiftKey); return; }
      var sp = snap(p), w = unproj(sp[0], sp[1]);
      if (tool === 'handrail') {
        if (picks.length && Math.hypot(w[0] - picks[picks.length - 1][0], w[1] - picks[picks.length - 1][1], w[2] - picks[picks.length - 1][2]) < 1) { if (picks.length >= 2) { place(); picks = []; } }
        else picks.push(w);
        prompt(); return;
      }
      picks.push(w);
      if (picks.length >= (CLICKS[tool] || 1)) { place(); picks = []; }
      prompt();
    });
  }
  function boxSelect(p0, p1, add) {
    var x0 = Math.min(p0[0], p1[0]), x1 = Math.max(p0[0], p1[0]), y0 = Math.min(p0[1], p1[1]), y1 = Math.max(p0[1], p1[1]), crossing = p1[0] < p0[0], ids = {};
    function inside(q) { return q[0] >= x0 && q[0] <= x1 && q[1] >= y0 && q[1] <= y1; }
    var byObj = {};
    B.members.forEach(function (m) { if (!inView(m)) return; var a = proj(m.a), b = proj(m.b), ins = inside(a) && inside(b), touch = inside(a) || inside(b) || inside([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); (byObj[m.obj] = byObj[m.obj] || []).push(crossing ? touch : ins); });
    Object.keys(byObj).forEach(function (k) { var arr = byObj[k]; if (crossing ? arr.some(Boolean) : arr.every(Boolean)) ids[k] = 1; });
    if (!add) sel = [];
    Object.keys(ids).forEach(function (k) { if (sel.indexOf(+k) < 0) sel.push(+k); });
    log('⬚ ' + (crossing ? 'Crossing' : 'Window') + ' selection: ' + Object.keys(ids).length + ' objects');
    draw(); props(); prompt();
  }
  function pick(p, add) {
    var best = null, tol = vb[2] / 70;
    B.members.forEach(function (m) {
      if (!inView(m)) return;
      var a = proj(m.a), b = proj(m.b), d;
      if (view.mode === 'plan' && m.role === 'column') d = Math.hypot(p[0] - a[0], p[1] - a[1]) * 0.6;
      else { var dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0; d = Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
      if (d < tol && (!best || d < best.d)) best = { d: d, m: m };
    });
    if (!best && view.mode === 'plan') B.items.forEach(function (it) { // equipment footprint
      if (it.kind !== 'equip' || Math.abs(it.at[2] - lvl(view.level).z) > 2) return;
      if (Math.abs(p[0] - it.at[0]) <= it.L / 2 && Math.abs(-p[1] - it.at[1]) <= it.B / 2) best = { d: 0, m: { obj: it.obj } };
    });
    if (!best) { if (!add) sel = []; }
    else { var id = best.m.obj, i = sel.indexOf(id); if (add) { if (i >= 0) sel.splice(i, 1); else sel.push(id); } else sel = [id]; }
    draw(); props(); prompt();
  }
  function place() {
    var a = picks[0], b = picks[1], zf = lvl(view.from).z, zt = lvl(view.to).z, o = null;
    switch (tool) {
      case 'column': o = { type: 'column', a: [a[0], a[1], view.mode === 'plan' ? zf : a[2]], b: [a[0], a[1], view.mode === 'plan' ? zt : a[2] + (zt - zf || 4000)] }; break;
      case 'beam': case 'tie': case 'crossover': case 'bracing': o = { type: 'beam', a: a, b: b, role: { beam: 'floor', tie: 'tie', crossover: 'crossover', bracing: 'bracing' }[tool], sec: tool === 'tie' ? 'ISMC 150' : tool === 'bracing' ? 'ISA 75x75x6' : tool === 'crossover' ? 'ISMB 250' : 'ISMB 300' }; break;
      case 'truss': o = { type: 'truss', a: a, b: b, depth: 1500 }; break;
      case 'windgirder': o = { type: 'windgirder', a: a, b: b, width: 1500, web: 'ISA 65x65x6' }; break;
      case 'platform': o = { type: 'platform', a: a, b: [b[0], b[1], a[2]], joist: 1000, joistSec: 'ISMB 200' }; break;
      case 'walkway': o = { type: 'walkway', a: a, b: b, width: 1000, span: 6000 }; break;
      case 'stair': o = { type: 'stair', a: [a[0], a[1], view.mode === 'plan' ? zf : a[2]], b: [b[0], b[1], view.mode === 'plan' ? zt : b[2]], width: 900 }; break;
      case 'ladder': o = { type: 'ladder', a: [a[0], a[1], zf], b: [a[0], a[1], zt], dir: 0 }; break;
      case 'plate': o = { type: 'plate', a: a, plate: 'gusset', L: 300, B: 200, t: 10 }; break;
      case 'rod': o = { type: 'rod', a: a, b: b, sec: 'ROD 20 dia' }; break;
      case 'equipment': o = { type: 'equipment', a: [a[0], a[1], view.mode === 'plan' ? lvl(view.level).z : a[2]], L: 2000, B: 1500, H: 1500, W: 20, Wop: 10, dyn: 1, name: 'Equipment', support: 'legs4' }; break;
      case 'crane': { var zr = view.mode === 'plan' ? zt : a[2]; o = { type: 'crane', a: [a[0], a[1], zr], b: [b[0], b[1], zr], span: 15000, cap: 10, wheelBase: 3500, hook: 1000, railKg: 30, sec: 'ISMB 500' }; break; }
      case 'bridge': { var zb = view.mode === 'plan' ? zt : a[2], zb2 = view.mode === 'plan' ? zt : b[2]; o = { type: 'bridge', a: [a[0], a[1], zb], b: [b[0], b[1], zb2], use: 'foot', support: 'bearing', secs: {}, ori: {} }; break; }
      case 'handrail': o = { type: 'handrail', a: picks[0], b: picks[picks.length - 1], pts: picks.slice(), hrStyle: hrStyle }; break;
      case 'move': case 'copy': {
        var d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        if (tool === 'move') model.objects.forEach(function (x) { if (sel.indexOf(x.id) >= 0) Modeller.moveObj(x, d); });
        else Modeller.copyObjs(model, sel, d, 1);
        log('✔ ' + tool + ' by ' + d.map(Math.round).join(', ')); commit(); draw(); props(); return;
      }
    }
    if (o) { Modeller.addObj(model, o); sel = [o.id]; log('✔ ' + Modeller.TYPES[o.type].name + ' ' + o.id + ' placed'); commit(); draw(); props(); if (o.type === 'bridge') bridgeDesigner(o); }
  }

  /* ---------------- bridge / gallery designer ---------------- */
  function hull2(P) {
    P = P.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    if (P.length < 3) return P;
    var cr = function (o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }, lo = [], up = [];
    P.forEach(function (p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); });
    for (var i = P.length - 1; i >= 0; i--) { var p = P[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    up.pop(); lo.pop(); return lo.concat(up);
  }
  var GRPCOL = { tc: '#ffd166', bc: '#ffd166', ep: '#f4a261', vt: '#ffe8a3', dg: '#ffe8a3', xb: '#ffb347', xt: '#c38bff', bb: '#ff5d8f', bt: '#ff5d8f', st: '#ff9f43', mg: '#ffb347', tr: '#5aa9ff' };
  /** true-to-scale end view (cross-section) of a bridge at mid-span: cut members drawn with their real profile, in-plane members as silhouettes */
  function bridgeSection(o) {
    var G = Modeller.bridgeGeom(o), np = G.np, sc = Math.round(np / 2) * G.p, u = G.u, n = G.n, polys = [], tol = Math.max(5, G.p * 0.02);
    var org = [o.a[0] + u[0] * sc, o.a[1] + u[1] * sc, o.a[2] + u[2] * sc];
    var pr = function (P) { var d = [P[0] - org[0], P[1] - org[1], P[2] - org[2]]; return [d[0] * n[0] + d[1] * n[1], d[2]]; };
    var st = function (P) { return (P[0] - o.a[0]) * u[0] + (P[1] - o.a[1]) * u[1] + (P[2] - o.a[2]) * u[2]; };
    B.members.filter(function (m) { return m.obj === o.id && !m.trestle && m.grp !== 'tr'; }).forEach(function (m) {
      var s = Sections.get(m.sec); if (!s) return;
      var ol = Sections.outline(s), F = Modeller.memberFrame(m), ph = Modeller.memberPhys(m), along = Math.abs(F.z[0] * u[0] + F.z[1] * u[1] + F.z[2] * u[2]);
      var sa = st(ph.a), sb = st(ph.b), lo = Math.min(sa, sb), hi = Math.max(sa, sb), col = GRPCOL[m.grp] || '#9fc3ff';
      var at = function (base, q) { return [base[0] + q[0] * F.x[0] + q[1] * F.y[0], base[1] + q[0] * F.x[1] + q[1] * F.y[1], base[2] + q[0] * F.x[2] + q[1] * F.y[2]]; };
      if (along > 0.95) {
        if (!(lo <= sc + 0.5 && hi > sc + 0.5)) return;                                  // longitudinal member cut by the section plane
        var t = (sc - sa) / ((sb - sa) || 1), base = [ph.a[0] + (ph.b[0] - ph.a[0]) * t, ph.a[1] + (ph.b[1] - ph.a[1]) * t, ph.a[2] + (ph.b[2] - ph.a[2]) * t];
        ol.polys.forEach(function (pl) { polys.push({ pts: pl.map(function (q) { return pr(at(base, q)); }), c: col, cut: true, g: m.grp, sec: m.sec }); });
      } else if (along < 0.2 && Math.abs((sa + sb) / 2 - sc) < tol + 400) {             // member lying in the section plane: silhouette
        ol.polys.forEach(function (pl) { var P = []; pl.forEach(function (q) { P.push(pr(at(ph.a, q))); P.push(pr(at(ph.b, q))); }); polys.push({ pts: hull2(P), c: col, cut: false, g: m.grp, sec: m.sec }); });
      }
    });
    if (!polys.length) return '<p class="muted small">No section to draw.</p>';
    var mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9;
    polys.forEach(function (p) { p.pts.forEach(function (q) { mnx = Math.min(mnx, q[0]); mxx = Math.max(mxx, q[0]); mny = Math.min(mny, q[1]); mxy = Math.max(mxy, q[1]); }); });
    var deckTop = -1e9; polys.forEach(function (p) { if (p.g === 'st' || p.g === 'xb' || p.g === 'mg') p.pts.forEach(function (q) { if (Math.abs(q[0]) < G.W / 2 - 50 || p.g === 'st') deckTop = Math.max(deckTop, q[1]); }); });
    var useD = Modeller.BRIDGE_USES[o.use || 'foot'] || Modeller.BRIDGE_USES.foot, hr = o.hr !== undefined ? o.hr : useD.hr, roof = o.roof !== undefined ? o.roof : useD.roof, clad = o.clad !== undefined ? o.clad : useD.clad;
    if (hr && G.form !== 'GIRDER') mxy = Math.max(mxy, deckTop + 1100);
    var pad = Math.max(mxx - mnx, mxy - mny) * 0.16 + 300, vx = mnx - pad, vy = -(mxy + pad), vw = mxx - mnx + 2 * pad, vh = mxy - mny + 2 * pad, fs = Math.max(vw, vh) / 42;
    var h = ['<svg class="bd-sec" viewBox="' + [vx, vy, vw, vh].map(Math.round).join(' ') + '" xmlns="http://www.w3.org/2000/svg"><rect x="' + vx + '" y="' + vy + '" width="' + vw + '" height="' + vh + '" fill="#0d1218"/>'];
    h.push('<line x1="' + vx + '" y1="0" x2="' + (vx + vw) + '" y2="0" stroke="#2f6b5a" stroke-dasharray="' + fs + ' ' + fs / 2 + '" vector-effect="non-scaling-stroke"/><line x1="0" y1="' + vy + '" x2="0" y2="' + (vy + vh) + '" stroke="#7a2a3a" stroke-dasharray="' + fs * 1.5 + ' ' + fs / 3 + ' ' + fs / 4 + ' ' + fs / 3 + '" vector-effect="non-scaling-stroke"/>');
    polys.sort(function (a, b) { return (a.cut ? 1 : 0) - (b.cut ? 1 : 0); }).forEach(function (p) {
      h.push('<polygon points="' + p.pts.map(function (q) { return q[0].toFixed(1) + ',' + (-q[1]).toFixed(1); }).join(' ') + '" fill="' + (p.cut ? p.c : p.c + '40') + '" stroke="' + p.c + '" stroke-width="1" vector-effect="non-scaling-stroke"><title>' + esc(p.g + ' – ' + p.sec) + '</title></polygon>');
    });
    if (deckTop > -1e8 && ((o.use || 'foot') !== 'pipe' || +o.nStr > 0)) { h.push('<rect x="' + (-G.W / 2 + 80) + '" y="' + (-deckTop - 30) + '" width="' + (G.W - 160) + '" height="30" fill="#6b7280" stroke="#9aa3ad" vector-effect="non-scaling-stroke"><title>Grating / deck 30</title></rect>'); }
    if (hr && G.form !== 'GIRDER') [-1, 1].forEach(function (sd) { var x = sd * (G.W / 2 - 120); h.push('<path d="M' + x + ' ' + (-deckTop) + ' V' + (-deckTop - 1100) + ' M' + (x - sd * 60) + ' ' + (-deckTop - 1100) + ' H' + (x + sd * 0) + ' M' + x + ' ' + (-deckTop - 550) + ' h' + (-sd * 40) + '" stroke="#9be15d" stroke-width="2" fill="none" vector-effect="non-scaling-stroke"><title>Handrail 1100 (IS 3696)</title></path>'); });
    if ((roof || clad) && G.form !== 'GIRDER') h.push('<path d="M' + (-G.W / 2 - 150) + ' ' + (-G.D - 250) + ' L0 ' + (-G.D - 250 - G.W * 0.05) + ' L' + (G.W / 2 + 150) + ' ' + (-G.D - 250) + '" stroke="#8fd3ff" stroke-width="2" fill="none" vector-effect="non-scaling-stroke"><title>Roof sheeting</title></path>');
    if (clad && G.form !== 'GIRDER') [-1, 1].forEach(function (sd) { var x = sd * (Math.max(mxx, -mnx) + 40); h.push('<line x1="' + x + '" y1="' + (-G.D - 250) + '" x2="' + x + '" y2="' + (-mny + 0) + '" stroke="#8fd3ff" stroke-dasharray="' + fs / 2 + ' ' + fs / 3 + '" vector-effect="non-scaling-stroke"><title>Side cladding</title></line>'); });
    // dimensions: W (work lines) and D
    var dy = -(mny - pad * 0.45), tk = fs * 0.4;
    h.push('<g stroke="#ffb3c0" fill="#ffb3c0" font-size="' + fs + '" text-anchor="middle"><line x1="' + (-G.W / 2) + '" y1="' + dy + '" x2="' + (G.W / 2) + '" y2="' + dy + '" vector-effect="non-scaling-stroke"/>' +
      [-G.W / 2, G.W / 2].map(function (x) { return '<line x1="' + (x - tk) + '" y1="' + (dy + tk) + '" x2="' + (x + tk) + '" y2="' + (dy - tk) + '" vector-effect="non-scaling-stroke"/>'; }).join('') +
      '<text class="dk" data-dk="' + esc(JSON.stringify({ k: 'W', v: G.W, t: 'Bridge width W (work lines)' })) + '" x="0" y="' + (dy + fs * 1.2) + '" stroke="none">W = ' + Math.round(G.W) + ' (work lines)</text>');
    if (G.form !== 'GIRDER') { var dx = mxx + pad * 0.45; h.push('<line x1="' + dx + '" y1="0" x2="' + dx + '" y2="' + (-G.D) + '" vector-effect="non-scaling-stroke"/>' + [0, -G.D].map(function (y) { return '<line x1="' + (dx - tk) + '" y1="' + (y + tk) + '" x2="' + (dx + tk) + '" y2="' + (y - tk) + '" vector-effect="non-scaling-stroke"/>'; }).join('') + '<text class="dk" data-dk="' + esc(JSON.stringify({ k: 'D', v: G.D, t: 'Truss depth D (chord work lines)' })) + '" x="' + (dx + fs * 0.4) + '" y="' + (-G.D / 2) + '" stroke="none" transform="rotate(-90 ' + (dx + fs * 0.4) + ' ' + (-G.D / 2) + ')">D = ' + Math.round(G.D) + '</text>'); }
    h.push('</g><text x="' + (vx + fs * 0.5) + '" y="' + (vy + fs * 1.3) + '" font-size="' + fs * 0.9 + '" fill="#9fb0c3">Section at mid-span (s = ' + Math.round(sc) + ') · looking along the bridge · cut members solid</text></svg>');
    return h.join('');
  }
  function bridgeDesigner(o) {
    var old = document.getElementById('bdBack'); if (old && old.parentNode) old.parentNode.removeChild(old);
    var back = document.createElement('div'); back.id = 'bdBack'; back.className = 'bd-back';
    document.body.appendChild(back);
    back.addEventListener('mousedown', function (e) { if (e.target === back) close(); });
    function close() { if (back.parentNode) back.parentNode.removeChild(back); document.removeEventListener('keydown', onKey); }
    function onKey(e) { if (e.key === 'Escape' && !document.querySelector('.ux-back')) close(); }
    document.addEventListener('keydown', onKey);
    function upd() { commit(); draw(); props(); paint(); }
    function paint() {
      o = model.objects.filter(function (x) { return x.id === o.id; })[0] || o;
      var U = Modeller.BRIDGE_USES, FM = Modeller.BRIDGE_FORMS, use = o.use || 'foot', ud = U[use] || U.foot, G = Modeller.bridgeGeom(o);
      var mems = B.members.filter(function (m) { return m.obj === o.id; }), br = B.d3 && B.d3.bridges ? B.d3.bridges.filter(function (q) { return q.obj === o.id; })[0] : null;
      var wt = mems.reduce(function (a, m) { return a + (m.wt || 0); }, 0), worst = mems.reduce(function (a, m) { return Math.max(a, m.res ? m.res.util : 0); }, 0);
      var ph = function (k) { return ud[k] !== undefined && typeof ud[k] !== 'object' ? String(ud[k]) : ''; };
      var num = function (k, label, unit) { return '<div class="field"><label>' + label + (unit ? ' <span class="muted">(' + unit + ')</span>' : '') + '</label><input type="number" data-bk="' + k + '" value="' + (o[k] === undefined ? '' : esc(o[k])) + '" placeholder="' + esc(ph(k)) + '"></div>'; };
      var yn = function (k, label) { var v = o[k] === undefined ? '' : String(!!o[k]); return '<div class="field"><label>' + label + '</label><select data-bk="' + k + '" data-bool="1"><option value=""' + (v === '' ? ' selected' : '') + '>default (' + (ud[k] ? 'yes' : 'no') + ')</option><option value="true"' + (v === 'true' ? ' selected' : '') + '>Yes</option><option value="false"' + (v === 'false' ? ' selected' : '') + '>No</option></select></div>'; };
      var h = '<div class="bd-win" role="dialog" aria-label="Bridge / gallery designer"><div class="bd-head"><b>🌉 Bridge / gallery designer</b> <span class="muted">#' + o.id + ' · span ' + fx(G.L / 1000, 2) + ' m · ' + G.np + ' panels @ ' + Math.round(G.p) + '</span><span style="flex:1"></span><button class="small" id="bdAuto" title="Analyse and size every member group to IS 800">⚡ Auto-size</button><button class="small" id="bd3d">View 3D</button><button class="small" id="bdX" title="Close (Esc)">✕</button></div><div class="bd-body"><div class="bd-left">';
      h += '<h4>1 · Use</h4><div class="bd-cards">' + Object.keys(U).map(function (k) { var ic = k === 'foot' ? '🚶' : k === 'conveyor' ? '⛓' : '🛢'; return '<button class="bd-card' + (k === use ? ' on' : '') + '" data-use="' + k + '"><span class="bd-ic">' + ic + '</span><b>' + esc(U[k].name) + '</b><span class="small muted">' + (U[k].W / 1000) + ' × ' + (U[k].D / 1000) + ' m · LL ' + U[k].ll + ' kN/m²' + (U[k].clad ? ' · clad' : '') + '</span></button>'; }).join('') + '</div>';
      h += '<h4>2 · Type</h4><div class="bd-forms">' + Object.keys(FM).map(function (k) { return '<button class="bd-form' + (k === G.form ? ' on' : '') + '" data-form="' + k + '" title="' + esc(FM[k].name) + '"><svg viewBox="0 0 80 60"><path d="' + FM[k].ico + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg><span>' + esc(FM[k].name) + '</span></button>'; }).join('') + '</div>';
      h += '<h4>3 · Geometry & supports</h4><div class="row3">' + num('W', 'Width W', 'mm') + num('D', 'Depth D', 'mm') + '<div class="field"><label>Panels <span class="muted">(blank = auto ' + G.np + ')</span></label><input type="number" data-bk="panels" value="' + (o.panels || '') + '"></div></div>' +
        '<div class="row3"><div class="field"><label>Supports</label><select data-bk="support"><option value="bearing"' + ((o.support || 'bearing') === 'bearing' ? ' selected' : '') + '>Bearings (fixed + sliding)</option><option value="trestle"' + (o.support === 'trestle' ? ' selected' : '') + '>Trestles (2 columns per end)</option></select></div>' + (o.support === 'trestle' ? num('gl', 'Trestle base level', 'mm') : '<div></div>') + num('nStr', 'Deck stringers', 'no.') + '</div>' +
        '<div class="row3">' + yn('topBr', 'Top plan bracing') .replace('default (no)', 'default (yes)') + yn('roof', 'Roof') + yn('clad', 'Side cladding') + '</div><div class="row3">' + yn('hr', 'Handrail') + '<div></div><div></div></div>';
      h += '<h4>4 · Loads</h4><div class="row3">' + num('ll', 'Walkway LL', 'kN/m²') + num('nConv', 'Conveyors', 'no.') + num('conv', 'Conveyor DL', 'kN/m each') + '</div><div class="row3">' + num('convLL', 'Material LL', 'kN/m each') + num('pipeB', 'Pipes on bottom tier', 'kN/m') + num('pipeT', 'Pipes on top tier', 'kN/m') + '</div>';
      h += '<h4>5 · Member groups – section & orientation</h4>' + secList() + '<table class="bd-grp"><thead><tr><th>Group</th><th>Section</th><th>Orientation (first = standard)</th><th class="num">No.</th><th class="num">kg</th><th>Util</th></tr></thead><tbody>';
      Modeller.BRIDGE_GROUPS.forEach(function (g) {
        var gm = mems.filter(function (m) { return m.grp === g[0]; }); if (!gm.length) return;
        var sec = Modeller.bridgeSec(o, g[0]), opts = Modeller.oriOptions(g[0], sec, G.form), cur = (o.ori || {})[g[0]] || opts[0][0];
        var ut = gm.reduce(function (a, m) { return Math.max(a, m.res ? m.res.util : 0); }, 0), kg = gm.reduce(function (a, m) { return a + (m.wt || 0); }, 0);
        h += '<tr><td><span class="bd-sw" style="background:' + (GRPCOL[g[0]] || '#9fc3ff') + '"></span>' + esc(g[1]) + '</td><td><input data-bs="' + g[0] + '" list="mSecs" value="' + esc(sec) + '"' + ((o.secs || {})[g[0]] ? '' : ' class="bd-def" title="default for this use – type to override"') + '></td><td><select data-bo="' + g[0] + '"' + (opts.length < 2 ? ' disabled' : '') + '>' + opts.map(function (q) { return '<option value="' + q[0] + '"' + (q[0] === cur ? ' selected' : '') + '>' + esc(q[1]) + '</option>'; }).join('') + '</select></td><td class="num">' + gm.length + '</td><td class="num">' + fx(kg, 0) + '</td><td><div class="bd-bar" title="' + fx(ut) + '"><i style="width:' + Math.min(100, ut * 100) + '%;background:' + ucol(ut) + '"></i><span>' + (ut ? fx(ut) : '–') + '</span></div></td></tr>';
      });
      h += '</tbody></table></div><div class="bd-right"><h4>Cross-section (true profiles & positions) <span class="dimhint">✎ click W or D to change</span></h4>' + bridgeSection(o) +
        '<div class="bd-sum"><div><span>Steel</span><b>' + fx(wt / 1000, 2) + ' t</b></div><div><span>Max util</span><b style="color:' + ucol(worst) + '">' + fx(worst) + '</b></div>' +
        (br ? '<div><span>LL deflection</span><b style="color:' + (br.dLL > br.lim ? 'var(--bad)' : 'inherit') + '">' + fx(br.dLL, 1) + ' / ' + fx(br.lim, 1) + ' mm</b></div><div><span>Camber (DL+LL)</span><b>' + br.camber + ' mm</b></div>' : '<div><span>3D analysis</span><b class="muted">off</b></div>') + '</div>' +
        '<p class="small muted">Work lines pass through the section centroids. Cross girders sit flush with the bottom-chord top, stringers are seated on the cross girders, top struts are flush with the top-chord top and plan bracing is fixed under the flanges. Channels and angles face outward as standard; change the orientation per group on the left. Checks: IS 800 member design, LL deflection L/600, pony-truss U-frame (KL = 2.5 panel), gallery wind IS 875-3.</p></div></div></div>';
      back.innerHTML = h;
      $('#bdX', back).onclick = close;
      $('#bd3d', back).onclick = function () { close(); view.mode = '3d'; render(); };
      $('#bdAuto', back).onclick = function () { autoSize(); paint(); };
      $$('[data-use]', back).forEach(function (b) { b.onclick = function () { o.use = b.getAttribute('data-use'); ['W', 'D', 'form'].forEach(function (k) { delete o[k]; }); o.secs = {}; upd(); }; });
      $$('[data-form]', back).forEach(function (b) { b.onclick = function () { o.form = b.getAttribute('data-form'); delete o.panels; upd(); }; });
      $$('[data-bk]', back).forEach(function (e) { e.onchange = function () { var k = e.getAttribute('data-bk'), v = e.value; if (v === '') delete o[k]; else o[k] = e.getAttribute('data-bool') ? v === 'true' : e.type === 'number' ? +v : v; upd(); }; });
      $$('[data-bs]', back).forEach(function (e) { e.onchange = function () { var g = e.getAttribute('data-bs'), v = e.value.trim(); if (v && !Sections.get(v)) { log('✖ Unknown section ' + v); e.style.borderColor = 'var(--bad)'; return; } o.secs = o.secs || {}; if (v) o.secs[g] = v; else delete o.secs[g]; upd(); }; });
      $$('[data-bo]', back).forEach(function (e) { e.onchange = function () { o.ori = o.ori || {}; o.ori[e.getAttribute('data-bo')] = e.value; upd(); }; });
      if (window.SmartUI && SmartUI.decorate) SmartUI.decorate(back);
      if (Drawings.editable) Drawings.editable($('.bd-right', back), function (b, v) { if (v < 800 || v > 12000) return 'Use 800 – 12 000 mm.'; o[b.k] = Math.round(v); upd(); });
    }
    paint();
    return { close: close };
  }

  /* ---------------- properties ---------------- */
  function secList() { return '<datalist id="mSecs">' + Sections.LIB.map(function (s) { return '<option value="' + esc(s.name) + '">'; }).join('') + '</datalist>'; }
  function props() {
    var p = $('#mProps'); if (!p) return;
    if (!sel.length) {
      p.innerHTML = '<h3>Model</h3><table><tr><td>Objects</td><td class="num">' + model.objects.length + '</td></tr><tr><td>Members</td><td class="num">' + B.members.length + '</td></tr><tr><td>Steel (approx.)</td><td class="num">' + fx(BOMR.total / 1000, 2) + ' t</td></tr><tr><td>Max utilisation</td><td class="num" style="color:' + (B.util > 1 ? 'var(--bad)' : 'inherit') + '">' + fx(B.util) + '</td></tr></table>' +
        '<h4>Quick start</h4><ul class="small"><li>Pick a tool on the left, click on grid points (snaps to grids, member ends & mid-points).</li><li>Columns / ladders / stairs use the <b>From → To</b> levels.</li><li>Draw bracing in an <b>Elevation</b> view.</li><li>Select (Shift-click to add) → Move / Copy / Offset / Mirror / Delete.</li><li>Type commands below, e.g. <code>COPY 0,6000 3</code>.</li></ul><button class="small" id="mSample">Load sample structure</button> <button class="small" id="mSample2">Industrial sample (crane + equipment + BU + rods)</button> <button class="small" id="mSample3">Bridge sample (conveyor gallery + pipe bridge)</button> <button class="small" id="mNew">New empty model</button>';
      $('#mSample').onclick = function () { runCmd('SAMPLE'); }; $('#mSample2').onclick = function () { runCmd('SAMPLE IND'); }; $('#mSample3').onclick = function () { runCmd('SAMPLE BRIDGE'); }; $('#mNew').onclick = function () { if (confirm('Start a new empty model?')) runCmd('NEW'); };
      return;
    }
    if (sel.length > 1) {
      p.innerHTML = '<h3>' + sel.length + ' objects selected</h3>' + secList() + '<div class="field"><label>Set section for all</label><input id="mSecAll" list="mSecs" placeholder="e.g. ISMB 350"></div><button class="small" id="mApply">Apply</button> <button class="small" id="mDel">Delete</button> <button class="small" id="mHrAll">＋ Handrail on selected beams</button><div class="field" style="margin-top:8px"><label>Copy / array: dx,dy,dz and count</label><input id="mArr" value="0,6000,0 1"></div><button class="small" id="mArrGo">Copy</button>';
      $('#mApply').onclick = function () { runCmd('SECTION ' + $('#mSecAll').value); };
      $('#mDel').onclick = function () { runCmd('DEL'); };
      $('#mHrAll').onclick = function () { var n = Modeller.handrailOnBeams(model, sel, hrStyle); log('✔ Handrail on ' + n + ' beam(s)'); commit(); draw(); props(); };
      $('#mArrGo').onclick = function () { runCmd('COPY ' + $('#mArr').value); };
      return;
    }
    var o = model.objects.filter(function (x) { return x.id === sel[0]; })[0]; if (!o) { sel = []; props(); return; }
    var mems = B.members.filter(function (m) { return m.obj === o.id; }), worst = mems.reduce(function (a, m) { return m.res && (!a || m.res.util > a.res.util) ? m : a; }, null);
    function f(k, label, type, opts) {
      var v = o[k] === undefined ? '' : o[k];
      if (type === 'sel') return '<div class="field"><label>' + label + '</label><select data-pk="' + k + '">' + opts.map(function (q) { return '<option value="' + q[0] + '"' + (String(v) === String(q[0]) ? ' selected' : '') + '>' + esc(q[1]) + '</option>'; }).join('') + '</select></div>';
      if (type === 'sec') return '<div class="field"><label>' + label + '</label><input data-pk="' + k + '" list="mSecs" value="' + esc(v) + '"></div>';
      return '<div class="field"><label>' + label + '</label><input data-pk="' + k + '" type="' + (type || 'number') + '" value="' + esc(v) + '"></div>';
    }
    function pt(k, label) { if (!o[k]) return ''; return '<div class="field"><label>' + label + ' (x, y, z mm)</label><div class="row3">' + [0, 1, 2].map(function (i) { return '<input data-pp="' + k + '|' + i + '" type="number" value="' + Math.round(o[k][i]) + '">'; }).join('') + '</div></div>'; }
    var h = '<h3>' + esc(Modeller.TYPES[o.type].name) + ' #' + o.id + '</h3>' + secList();
    if (o.type === 'bridge') { var bg = Modeller.bridgeGeom(o); h += '<p class="small"><b>' + esc((Modeller.BRIDGE_USES[o.use || 'foot'] || {}).name || '') + '</b> · ' + esc(Modeller.BRIDGE_FORMS[bg.form].name) + ' · span ' + fx(bg.L / 1000, 2) + ' m · W ' + bg.W + ' · D ' + bg.D + ' · ' + bg.np + ' panels · ' + esc(o.support || 'bearing') + '</p><button class="primary" id="mpBridge">🌉 Open bridge / gallery designer</button>'; }
    if (o.type !== 'plate' && o.type !== 'ladder' && o.type !== 'equipment' && o.type !== 'bridge') h += f('sec', o.type === 'platform' ? 'Edge beam section' : o.type === 'walkway' || o.type === 'stair' ? 'Stringer section' : o.type === 'truss' || o.type === 'windgirder' ? 'Chord section' : o.type === 'crane' ? 'Runway girder section (rolled or BU d×bf×tf/tw)' : o.type === 'rod' ? 'Rod (ROD xx dia)' : 'Section (rolled, or BU d×bf×tf/tw built-up)', 'sec');
    if (o.type === 'beam') h += f('role', 'Role', 'sel', ['floor', 'tie', 'wind', 'crossover', 'bracing', 'strut'].map(function (k) { return [k, Modeller.ROLES[k]]; }));
    if (o.type === 'column') h += f('rot', 'Web orientation (rotation °)', 'sel', [['0', '0° – strong axis resists X'], ['90', '90° – strong axis resists Y']]);
    if (o.type === 'rod') h += f('turnbuckle', 'Turnbuckle', 'sel', [['', 'auto (> 3 m)'], ['true', 'Yes'], ['false', 'No']]) + '<p class="small muted">Rods act in tension only: a rod that goes into compression under a wind / seismic / surge case is removed and that case re-solved.</p>';
    if (o.type === 'equipment') {
      h += f('name', 'Name / tag', 'text') + '<div class="row3">' + f('L', 'L along X (mm)') + f('B', 'B along Y (mm)') + f('H', 'Height (mm)') + '</div>' +
        '<div class="row2">' + f('legX', 'Leg spacing X (blank = L)') + f('legY', 'Leg spacing Y (blank = B)') + '</div>' +
        f('support', 'Support', 'sel', [['legs4', '4 legs / skid corners'], ['legs3', '3 legs']]) +
        '<div class="row2">' + f('W', 'Empty weight (kN)') + f('Wop', 'Operating contents (kN)') + '</div>' +
        f('dyn', 'Dynamic factor', 'sel', [['1', '1.00 static (tank, vessel)'], ['1.1', '1.10 light rotating (fan, motor)'], ['1.25', '1.25 pumps, compressors (rotary)'], ['1.5', '1.50 reciprocating / crushers'], ['2', '2.00 heavy impact (do a dynamic analysis)']]);
      var eq = B.d3 && B.d3.equipment ? B.d3.equipment.filter(function (q) { return q.obj === o.id; })[0] : null;
      h += '<p class="small">Loads: empty weight → DL, contents + (dynamic − 1) × total → LL, wind on L/B × H face, seismic Ah × (W + 0.5 Wop) at mid-height (overturning goes to the legs as ± vertical loads).' + (eq ? ' Legs on beams: <b>' + eq.legsOnBeams + ' / ' + eq.legs + '</b>' + (eq.legsOnBeams < eq.legs ? ' <span class="pill bad">add beams under legs</span>' : ' <span class="pill ok">OK</span>') : '') + '</p>';
    }
    if (o.type === 'crane') {
      h += '<div class="row2">' + f('cap', 'Capacity (t)') + f('span', 'Crane span (mm, rail A → rail B)') + '</div><div class="row2">' + f('wheelBase', 'Wheel base (mm)') + f('hook', 'Min. hook approach (mm)') + '</div>' +
        '<div class="row3">' + f('Wb', 'Bridge wt kN (blank = typical)') + f('Wc', 'Crab wt kN (blank = 0.3 W)') + f('impact', 'Impact (0.25 EOT)') + '</div>' + f('railKg', 'Rail (kg/m)') + f('bay', 'Girder span if no grid lines cross (mm)');
      var cd = Modeller.craneData(o);
      h += '<p class="small">Wheel load max ' + fx(cd.Pmax, 1) + ' kN (+impact ' + fx(cd.PmaxI, 1) + ') · min ' + fx(cd.Pmin, 1) + ' kN · surge ' + fx(cd.H, 2) + ' kN/wheel · braking ' + fx(cd.Hl, 2) + ' kN/wheel. Rail B is ' + (o.span || 15000) + ' mm to the left of A→B. Girders are simply supported between grid lines; cases CRnV1–V4 (max moment / max reaction, max on rail A / B) and CRnS (surge + braking) with IS 800 Table 4 crane combinations. Size the girder in detail (fatigue, weld) in Member designer → Gantry girder.</p>';
    }
    h += pt('a', o.type === 'column' ? 'Base' : o.type === 'platform' ? 'Corner 1' : 'Start') + pt('b', o.type === 'column' ? 'Top' : o.type === 'platform' ? 'Corner 2' : 'End');
    if (o.type === 'truss') h += f('depth', 'Depth (mm)') + f('panels', 'Panels') + f('web', 'Web section', 'sec');
    if (o.type === 'windgirder') h += f('width', 'Width (mm)') + f('web', 'Diagonal / strut section', 'sec');
    if (o.type === 'platform') h += f('joist', 'Joist spacing (mm)') + f('joistSec', 'Joist section', 'sec');
    if (o.type === 'walkway') h += f('width', 'Width (mm)') + f('span', 'Support spacing (mm)') + f('crossSec', 'Cross member', 'sec');
    if (o.type === 'stair') h += f('width', 'Width (mm)') + f('span', 'Stringer support spacing (mm)');
    if (o.type === 'ladder') h += f('stile', 'Stile section', 'sec');
    if (o.type === 'plate') h += f('plate', 'Plate type', 'sel', Object.keys(Modeller.PLATES).map(function (k) { return [k, Modeller.PLATES[k]]; })) + '<div class="row3">' + f('L', 'L') + f('B', 'B') + f('t', 't') + '</div>';
    var hrOpts = Object.keys(Modeller.HR_STYLES).map(function (k) { return [k, Modeller.HR_STYLES[k].name]; });
    if (o.type === 'platform' || o.type === 'walkway' || o.type === 'stair') h += f('handrail', 'Handrail (IS 3696)', 'sel', [['true', 'Yes'], ['false', 'No']]) + (o.handrail !== false ? f('hrStyle', 'Handrail style', 'sel', hrOpts) : '');
    if (o.type === 'handrail') h += f('hrStyle', 'Style', 'sel', hrOpts) + '<div class="row2">' + f('hrHeight', 'Top rail height (mm)') + f('postSpacing', 'Post spacing (≤1500)') + '</div>' + f('railSec', 'Rail section (blank = style)', 'sec') + f('postSec', 'Post section (blank = style)', 'sec') + f('toe', 'Toe plate 100×6', 'sel', [['true', 'Yes'], ['false', 'No']]) + '<p class="small muted">' + (o.pts ? o.pts.length : 2) + ' points · IS 3696-1: top rail 1000–1100, posts ≤ 1500 c/c, toe plate, mid rail.</p>';
    if (o.type === 'beam') h += '<button class="small" id="mpHr">＋ Handrail along this beam</button> ';
    if (o.type === 'beam' || o.type === 'platform' || o.type === 'walkway') h += f('udl', 'UDL override (kN/m, blank = IS 875-2 default)');
    var it = B.items.filter(function (x) { return x.obj === o.id && x.kind === 'tread'; })[0];
    if (it) h += '<p class="small">Rise <b>' + fx(it.rise, 0) + '</b> mm · going <b>' + fx(it.going, 0) + '</b> mm · pitch <b>' + fx(it.pitch, 1) + '°</b> ' + (it.rise <= 190 && it.pitch <= 45 ? '<span class="pill ok">IS 3696-1 OK</span>' : '<span class="pill warn">check IS 3696-1</span>') + '</p>';
    h += '<p class="small">' + mems.length + ' members · ' + fx(mems.reduce(function (a, m) { return a + m.wt; }, 0), 1) + ' kg' + (worst ? ' · max util <b style="color:' + (worst.res.util > 1 ? 'var(--bad)' : 'inherit') + '">' + fx(worst.res.util) + '</b> (' + esc(worst.role) + ')' : '') + (o.type === 'column' && mems[0] ? ' · P = ' + fx(mems[0].P, 1) + ' kN' : '') + '</p>';
    h += '<div style="display:flex;gap:6px;flex-wrap:wrap"><button class="small" id="mpCopy">Copy +grid</button><button class="small" id="mpOff">Offset</button><button class="small" id="mpDel">Delete</button></div>';
    p.innerHTML = h;
    $$('#mProps [data-pk]').forEach(function (e) { e.onchange = function () { var k = e.getAttribute('data-pk'), v = e.value; o[k] = (e.type === 'number') ? (v === '' ? undefined : +v) : (v === 'true' ? true : v === 'false' ? false : v); if (k === 'sec' && !Sections.get(v)) { log('✖ Unknown section ' + v); return; } commit(); draw(); props(); }; });
    $$('#mProps [data-pp]').forEach(function (e) { e.onchange = function () { var q = e.getAttribute('data-pp').split('|'); o[q[0]][+q[1]] = +e.value; commit(); draw(); props(); }; });
    $('#mpDel').onclick = function () { runCmd('DEL'); };
    if ($('#mpBridge')) $('#mpBridge').onclick = function () { bridgeDesigner(o); };
    if ($('#mpHr')) $('#mpHr').onclick = function () { var n = Modeller.handrailOnBeams(model, sel, hrStyle); log('✔ Handrail on ' + n + ' beam(s)'); commit(); draw(); props(); };
    $('#mpOff').onclick = function () { setTool('offset'); };
    $('#mpCopy').onclick = function () { var dy = model.grids.y[1] - model.grids.y[0] || 6000; runCmd('COPY 0,' + dy); };
  }

  /** associative dimension edited on a modeller drawing: move the grid line / level, everything attached follows */
  function dimChange(b, v) {
    var ax = b.k === 'gx' ? 'x' : b.k === 'gy' ? 'y' : b.k === 'lv' ? 'z' : null; if (!ax) return 'This dimension is not editable.';
    if (v < 100 || v > 100000) return 'Use 100 – 100 000 mm.';
    var no = SH[curSheet] && SH[curSheet].no, d = Modeller.setSpacing(model, ax, b.i, v);
    commit(); vb = null; draw(); props();
    out = 'dwg'; outBody();
    var idx = SH.map(function (s) { return s.no; }).indexOf(no); if (idx >= 0 && idx !== curSheet) { curSheet = idx; outBody(); }
    log('✎ ' + (b.t || b.k) + ' ' + Math.round(b.v) + ' → ' + Math.round(v) + ' mm (' + (d > 0 ? '+' : '') + Math.round(d) + '): grid, levels and objects moved, re-analysed, drawings updated.');
  }
  /* ---------------- lower panels ---------------- */
  function outBody() {
    var b = $('#mOutBody'); if (!b) return;
    if (out === 'res') {
      var rows = B.members.filter(function (m) { return m.res; }).sort(function (x, y) { return y.res.util - x.res.util; });
      var cols = B.members.filter(function (m) { return m.role === 'column'; });
      b.innerHTML = '<div class="kpis"><div class="kpi"><div class="v">' + B.members.length + '</div><div class="l">members</div></div><div class="kpi"><div class="v">' + fx(BOMR.total / 1000, 2) + ' t</div><div class="l">steel (incl. grating, plates)</div></div><div class="kpi"><div class="v" style="color:' + (B.util > 1 ? 'var(--bad)' : 'var(--ok)') + '">' + fx(B.util) + '</div><div class="l">max utilisation</div></div><div class="kpi"><div class="v">' + rows.filter(function (m) { return m.res.util > 1; }).length + '</div><div class="l">failing members</div></div></div>' +
        '<div class="card"><button class="primary" id="mAuto">⚡ Auto-size failing members (lightest passing, same family)</button> <span class="muted small">Loads: floors ' + model.loads.floorLL + ' + ' + model.loads.floorDL + ' kN/m², walkways ' + model.loads.walkLL + ', stairs ' + model.loads.stairLL + ' kN/m² (IS 875-2); beam reactions taken down to columns at coincident points; IS 800 bending/shear/deflection & column axial checks.</span></div>' +
        '<div class="card"><h3>Members (worst first)</h3><div class="tablewrap"><table><tr><th>Mark</th><th>Role</th><th>Section</th><th class="num">L (mm)</th><th class="num">Span</th><th class="num">UDL kN/m</th><th class="num">Mu kNm</th><th class="num">Vu kN</th><th>Governing</th><th>Util</th></tr>' +
        rows.slice(0, 200).map(function (m) { return '<tr data-sel="' + m.obj + '" style="cursor:pointer"><td>' + mmark(m) + '</td><td>' + esc(m.role) + '</td><td>' + esc(m.sec) + '</td><td class="num">' + fx(m.L, 0) + '</td><td class="num">' + fx(m.span, 0) + '</td><td class="num">' + fx(m.udl, 2) + '</td><td class="num">' + fx(m.Mu, 1) + '</td><td class="num">' + fx(m.Vu, 1) + '</td><td class="small">' + esc(m.res.combo || '') + '</td><td>' + ubar(m.res.util) + '</td></tr>'; }).join('') + '</table></div></div>' +
        '<div class="card"><h3>Columns – load take-down</h3><div class="tablewrap"><table><tr><th>Mark</th><th>Section</th><th class="num">Base (x, y)</th><th class="num">Height</th><th class="num">Pu (kN)</th><th class="num">Beams framing</th><th>Util</th></tr>' +
        cols.map(function (m) { return '<tr data-sel="' + m.obj + '" style="cursor:pointer"><td>' + mmark(m) + '</td><td>' + esc(m.sec) + '</td><td class="num">' + Math.round(m.a[0]) + ', ' + Math.round(m.a[1]) + '</td><td class="num">' + fx(m.L, 0) + '</td><td class="num">' + fx(m.P, 1) + '</td><td class="num">' + m.feeds.length + '</td><td>' + ubar(m.res ? m.res.util : 0) + '</td></tr>'; }).join('') + '</table></div></div>';
      $('#mAuto').onclick = autoSize;
      $$('#mOutBody [data-sel]').forEach(function (r) { r.onclick = function () { sel = [+r.getAttribute('data-sel')]; draw(); props(); window.scrollTo({ top: 0, behavior: 'smooth' }); }; });
    } else if (out === 'ana') {
      var st = Modeller3D.settings(model), d3 = B.d3;
      var sel2 = function (id, v, opts) { return '<select id="' + id + '">' + opts.map(function (q) { return '<option value="' + q[0] + '"' + (String(v) === String(q[0]) ? ' selected' : '') + '>' + q[1] + '</option>'; }).join('') + '</select>'; };
      var h = (anaErr ? '<div class="card" style="background:var(--badbg);color:var(--bad)">3D analysis failed: ' + esc(anaErr) + ' – simple take-down results shown.</div>' : '') +
        '<div class="grid"><div class="card"><h3>Analysis settings</h3><table>' +
        '<tr><td>Analysis</td><td>' + sel2('sA', st.analysis, [['3d', '3D space frame (all combos)'], ['simple', 'Simple take-down']]) + '</td></tr>' +
        '<tr><td>Column bases</td><td>' + sel2('sB', st.base, [['fixed', 'Fixed'], ['pinned', 'Pinned']]) + '</td></tr>' +
        '<tr><td>Beam–column joints</td><td>' + sel2('sJ', st.joints, [['rigid', 'Rigid (moment)'], ['pinned', 'Pinned (shear)']]) + '</td></tr>' +
        '<tr><td>Column K (with amplified sway)</td><td><input id="sK" type="number" step="0.05" value="' + st.K + '"></td></tr></table></div>' +
        '<div class="card"><h3>Wind – IS 875 (Part 3):2015</h3><table><tr><td>Apply</td><td>' + sel2('wOn', st.wind.on, [['true', 'Yes'], ['false', 'No']]) + '</td></tr><tr><td>Vb (m/s)</td><td><input id="wVb" type="number" value="' + st.wind.Vb + '"></td></tr><tr><td>Terrain</td><td>' + sel2('wT', st.wind.terrain, [[1, '1'], [2, '2'], [3, '3'], [4, '4']]) + '</td></tr>' +
        '<tr><td>Structure</td><td>' + sel2('wM', st.wind.mode, [['open', 'Open frame (force coeff. on members)'], ['clad', 'Clad (pressure on perimeter columns)']]) + '</td></tr><tr><td>Cf / shielding η</td><td><input id="wCf" type="number" step="0.1" value="' + st.wind.Cf + '" style="width:45%"> <input id="wSh" type="number" step="0.05" value="' + st.wind.shield + '" style="width:45%"></td></tr></table></div>' +
        '<div class="card"><h3>Earthquake – IS 1893 (Part 1):2016</h3><table><tr><td>Apply</td><td>' + sel2('eOn', st.eq.on, [['true', 'Yes'], ['false', 'No']]) + '</td></tr><tr><td>Zone</td><td>' + sel2('eZ', st.eq.zone, [['II', 'II'], ['III', 'III'], ['IV', 'IV'], ['V', 'V']]) + '</td></tr><tr><td>Soil</td><td>' + sel2('eS', st.eq.soil, [['I', 'I'], ['II', 'II'], ['III', 'III']]) + '</td></tr><tr><td>I / R</td><td><input id="eI" type="number" step="0.1" value="' + st.eq.I + '" style="width:45%"> <input id="eR" type="number" step="0.5" value="' + st.eq.R + '" style="width:45%"></td></tr></table></div></div>' +
        '<div class="card"><button class="primary" id="sApply">Apply settings & re-analyse</button></div>';
      if (d3) {
        h += '<div class="kpis"><div class="kpi"><div class="v">' + d3.nodes + ' / ' + d3.elems + '</div><div class="l">nodes / elements</div></div><div class="kpi"><div class="v">' + d3.combos.length + '</div><div class="l">load combinations</div></div><div class="kpi"><div class="v">' + fx(d3.seismic.Ah, 4) + '</div><div class="l">Ah (T = ' + fx(d3.seismic.T, 3) + ' s)</div></div><div class="kpi"><div class="v">' + fx(d3.seismic.VB, 1) + ' kN</div><div class="l">seismic base shear (W ' + fx(d3.seismic.W, 0) + ' kN)</div></div>' +
          ['X', 'Y'].map(function (k) { var p = d3.pdelta[k]; return '<div class="kpi"><div class="v" style="color:' + (p.lcr < 4 ? 'var(--bad)' : p.lcr < 10 ? 'var(--warn)' : 'var(--ok)') + '">λcr ' + (isFinite(p.lcr) ? fx(p.lcr, 1) : '∞') + '</div><div class="l">P-Δ ' + k + ' (amplifier ' + fx(p.amp, 2) + ')</div></div>'; }).join('') + '</div>';
        if (d3.warnings.length) h += '<div class="card" style="background:var(--warnbg);color:var(--warn)">⚠ ' + d3.warnings.map(esc).join('<br>⚠ ') + '</div>';
        h += '<div class="card"><h3>Storey drift</h3><table><tr><th>Case</th><th>Storey</th><th class="num">Drift (mm)</th><th class="num">Limit</th><th>Ratio</th></tr>' + Object.keys(d3.drift).map(function (c) { return d3.drift[c].map(function (x) { return '<tr><td>' + c + (c[0] === 'E' ? ' (× R, 0.004h, IS 1893 cl 7.11.1)' : ' (h/300)') + '</td><td>' + x.z0 + ' – ' + x.z1 + '</td><td class="num">' + fx(x.d, 1) + '</td><td class="num">' + fx(x.lim, 1) + '</td><td>' + ubar(x.ratio) + '</td></tr>'; }).join(''); }).join('') + '</table></div>';
        h += '<div class="card"><h3>Load combinations (IS 800 Table 4 · IS 1893 cl 6.3)</h3><p class="small">' + d3.combos.map(function (c) { return c.id + ': ' + esc(c.d); }).join(' · ') + '</p><p class="small muted">Lateral cases include the P-Δ amplifier where λcr &lt; 10. Seismic storey forces: ' + Object.keys(d3.seismic.Q).map(function (z) { return 'z ' + z + ': ' + fx(d3.seismic.Q[z], 1) + ' kN'; }).join(', ') + '.</p></div>';
      }
      b.innerHTML = h;
      $('#sApply').onclick = function () { st.analysis = $('#sA').value; st.base = $('#sB').value; st.joints = $('#sJ').value; st.K = +$('#sK').value || 1;
        st.wind = { on: $('#wOn').value === 'true', Vb: +$('#wVb').value, terrain: +$('#wT').value, mode: $('#wM').value, Cf: +$('#wCf').value, shield: +$('#wSh').value };
        st.eq = { on: $('#eOn').value === 'true', zone: $('#eZ').value, soil: $('#eS').value, I: +$('#eI').value, R: +$('#eR').value }; commit(); render(); out = 'ana'; outBody(); log('✔ Re-analysed (' + (B.d3 ? B.d3.combos.length + ' combinations' : 'simple') + ')'); };
    } else if (out === 'conn') {
      var d3c = B.d3;
      if (!d3c) { b.innerHTML = '<div class="card">Switch analysis to 3D (3D analysis tab) to design joints and base plates.</div>'; return; }
      b.innerHTML = '<div class="card"><h3>Beam-to-column joint types (IS 800 cl 10)</h3><div class="tablewrap"><table><tr><th>Mark</th><th>Type</th><th>Beam → column</th><th class="num">Nos</th><th class="num">V (kN)</th><th class="num">M (kNm)</th><th>Bolts</th><th>Plate</th><th>Welds</th><th>Column stiffeners</th><th>Util</th></tr>' +
        d3c.jointTypes.map(function (j) { return '<tr><td><b>' + j.mark + '</b></td><td>' + esc(j.type) + '</td><td>' + esc(j.beam) + ' → ' + esc(j.col) + '</td><td class="num">' + j.n + '</td><td class="num">' + fx(j.V, 1) + '</td><td class="num">' + fx(j.M, 1) + '</td><td>' + esc(j.bolts) + '</td><td>' + esc(j.plate) + '</td><td class="small">' + esc(j.weld) + '</td><td class="small">' + esc(j.stiff) + '</td><td>' + ubar(j.inter || 0) + '</td></tr>'; }).join('') + '</table></div></div>' +
        '<div class="card"><h3>Base plates & anchor bolts (IS 800 cl 7.4)</h3><div class="tablewrap"><table><tr><th>Location (x, y)</th><th>Column</th><th class="num">P (kN)</th><th class="num">Uplift</th><th class="num">H (kN)</th><th class="num">M (kNm)</th><th>Plate L × B × t</th><th>Anchors</th><th class="num">Bearing (MPa)</th><th>Shear key</th></tr>' +
        d3c.bases.map(function (p) { return '<tr><td>' + p.at[0] + ', ' + p.at[1] + '</td><td>' + esc(p.col) + '</td><td class="num">' + fx(p.P, 1) + '</td><td class="num">' + fx(p.T, 1) + '</td><td class="num">' + fx(p.H, 1) + '</td><td class="num">' + fx(p.M, 1) + '</td><td>' + p.L + ' × ' + p.B + ' × ' + p.t + '</td><td>4 × M' + p.d + ' Gr 4.6</td><td class="num">' + fx(p.pressure, 2) + '</td><td>' + (p.shearKey ? '<span class="pill warn">ISMB 100 key</span>' : '—') + '</td></tr>'; }).join('') + '</table></div></div>';
    } else if (out === 'clash') {
      var cl = B.d3 ? B.d3.clashes : [];
      b.innerHTML = '<div class="card"><h3>Clash check – members that overlap without being connected</h3>' + (cl.length ? '<table><tr><th>#</th><th>Member A</th><th>Member B</th><th class="num">Axis distance (mm)</th><th>Location (x, y, z)</th><th></th></tr>' +
        cl.map(function (c, i) { return '<tr><td>' + (i + 1) + '</td><td>' + esc(c.a.role + ' ' + c.a.sec) + ' (#' + c.a.obj + ')</td><td>' + esc(c.b.role + ' ' + c.b.sec) + ' (#' + c.b.obj + ')</td><td class="num">' + fx(c.d, 0) + '</td><td>' + c.at.map(Math.round).join(', ') + '</td><td><button class="small" data-cl="' + i + '">select</button></td></tr>'; }).join('') + '</table>' : '<p><span class="pill ok">No clashes found</span></p>') + '</div>';
      $$('[data-cl]').forEach(function (x) { x.onclick = function () { var c = cl[+x.getAttribute('data-cl')]; sel = [c.a.obj, c.b.obj]; draw(); props(); window.scrollTo({ top: 0, behavior: 'smooth' }); }; });
    } else if (out === 'bom') {
      var M = BOMR;
      b.innerHTML = '<div class="card"><button id="mCsv">⬇ BOM (CSV)</button></div><div class="grid"><div class="card"><h3>Sections</h3><table><tr><th>Section</th><th class="num">Pieces</th><th class="num">Length (m)</th><th class="num">kg</th></tr>' + M.sections.map(function (s) { return '<tr><td>' + esc(s.sec) + '</td><td class="num">' + s.n + '</td><td class="num">' + fx(s.len, 1) + '</td><td class="num">' + fx(s.wt, 0) + '</td></tr>'; }).join('') + '</table></div>' +
        '<div class="card"><h3>Plates & accessories</h3><table>' + M.plates.map(function (p) { return '<tr><td>' + esc(p.desc) + '</td><td class="num">' + fx(p.wt, 1) + ' kg</td></tr>'; }).join('') +
        (M.misc.grating ? '<tr><td>Grating / chequered plate</td><td class="num">' + fx(M.misc.grating, 1) + ' m²</td></tr>' : '') + (M.misc.hr ? '<tr><td>Handrail (all styles)</td><td class="num">' + fx(M.misc.hr, 1) + ' m, ' + M.misc.hrPosts + ' posts</td></tr>' : '') + (M.misc.toe ? '<tr><td>Toe plate 100×6</td><td class="num">' + fx(M.misc.toe, 1) + ' m</td></tr>' : '') + (M.misc.treads ? '<tr><td>Stair treads</td><td class="num">' + M.misc.treads + ' nos</td></tr>' : '') + (M.misc.hoops ? '<tr><td>Ladder cage hoops</td><td class="num">' + M.misc.hoops + ' nos</td></tr>' : '') + (M.misc.gussets ? '<tr><td>Truss gussets</td><td class="num">' + M.misc.gussets + ' nos</td></tr>' : '') +
        '<tr><th>Total (approx.)</th><th class="num">' + fx(M.total, 0) + ' kg</th></tr></table></div></div>' +
        '<div class="card"><h3>Member schedule (piece marks)</h3><div class="tablewrap"><table><tr><th>Mark</th><th>Role</th><th>Section</th><th class="num">Length</th><th class="num">Qty</th><th class="num">kg each</th><th class="num">kg total</th></tr>' + M.marks.map(function (x) { return '<tr><td><b>' + x.mark + '</b></td><td>' + esc(x.role) + '</td><td>' + esc(x.sec) + '</td><td class="num">' + x.L + '</td><td class="num">' + x.qty + '</td><td class="num">' + fx(x.wt, 1) + '</td><td class="num">' + fx(x.wt * x.qty, 0) + '</td></tr>'; }).join('') + '</table></div></div>';
      $('#mCsv').onclick = function () { var r = [['Mark', 'Role', 'Section', 'Length mm', 'Qty', 'kg each', 'kg total']].concat(M.marks.map(function (x) { return [x.mark, x.role, x.sec, x.L, x.qty, fx(x.wt, 2), fx(x.wt * x.qty, 1)]; })); dl('structure_BOM.csv', r.map(function (q) { return q.join(','); }).join('\n'), 'text/csv'); };
    } else if (out === 'dwg') {
      SH = sheets();
      if (curSheet >= SH.length) curSheet = 0;
      b.innerHTML = '<div class="viewer"><div class="bar"><button class="small" id="mdPrev">◀</button><b id="mdName"></b><button class="small" id="mdNext">▶</button><span class="dimhint">✎ click a grid / storey dimension to change it – objects move with the grid</span><span style="flex:1"></span><button class="small primary" id="mdPdf">⬇ PDF</button><button class="small" id="mdDxf">⬇ DXF (all)</button><button class="small" id="mdSvg">⬇ SVG</button><button class="small primary" id="mdIfc" title="IFC4 BIM model for Tekla / Revit / Navisworks / BIM viewers">⬇ IFC (BIM)</button></div><div id="mdView"></div></div><div class="sheetlist">' + SH.map(function (s, i) { return '<div class="thumb" data-ms="' + i + '">' + s.svg() + '<div class="cap"><b>' + esc(s.no) + '</b><span class="muted">' + esc(s.title) + '</span></div></div>'; }).join('') + '</div>';
      var show = function () { $('#mdView').innerHTML = SH[curSheet].svg(); $('#mdName').textContent = SH[curSheet].no + ' – ' + SH[curSheet].title; };
      if (Drawings.editable) Drawings.editable($('#mdView'), dimChange);
      show();
      $('#mdPrev').onclick = function () { curSheet = (curSheet + SH.length - 1) % SH.length; show(); };
      $('#mdNext').onclick = function () { curSheet = (curSheet + 1) % SH.length; show(); };
      $('#mdPdf').onclick = function () { PDFExport.download(SH, 'structure_drawings.pdf', model.name); };
      $('#mdDxf').onclick = function () { dl('structure_drawings.dxf', Drawings.dxfAll(SH), 'application/dxf'); };
      $('#mdIfc').onclick = exportIfc;
      $('#mdSvg').onclick = function () { dl(SH[curSheet].no + '.svg', SH[curSheet].svg({ width: '420mm', height: '297mm' }), 'image/svg+xml'); };
      $$('[data-ms]').forEach(function (x) { x.onclick = function () { curSheet = +x.getAttribute('data-ms'); show(); }; });
    } else if (out === 'grid') {
      var g = model.grids, sp = function (a) { return [a[0]].concat(a.slice(1).map(function (v, i) { return v - a[i]; })).join(' '); };
      b.innerHTML = '<div class="grid"><div class="card"><h3>Grids</h3><div class="field"><label>X grids (1, 2, …): first position then spacings (mm)</label><input id="gX" value="' + sp(g.x) + '"></div><div class="field"><label>Y grids (A, B, …): first position then spacings (mm)</label><input id="gY" value="' + sp(g.y) + '"></div><button class="small" id="gApply">Apply grids</button></div>' +
        '<div class="card"><h3>Levels / elevations</h3><div class="field"><label>name z, name z, … (mm)</label><input id="gL" value="' + model.levels.map(function (l) { return l.name + ' ' + l.z; }).join(', ') + '"></div><button class="small" id="lApply">Apply levels</button></div>' +
        '<div class="card"><h3>Imposed loads (IS 875 Part 2)</h3><div class="row2"><div class="field"><label>Floor / platform LL (kN/m²)</label><input id="ldF" type="number" value="' + model.loads.floorLL + '"></div><div class="field"><label>Floor DL (kN/m²)</label><input id="ldD" type="number" value="' + model.loads.floorDL + '"></div></div><div class="row2"><div class="field"><label>Walkway LL</label><input id="ldW" type="number" value="' + model.loads.walkLL + '"></div><div class="field"><label>Stair LL</label><input id="ldS" type="number" value="' + model.loads.stairLL + '"></div></div><button class="small" id="ldApply">Apply loads</button></div>' +
        '<div class="card"><h3>Model</h3><div class="field"><label>Model name</label><input id="mName" value="' + esc(model.name) + '"></div><button class="small" id="mSaveJ">⬇ Save model (JSON)</button> <label class="btn small">⬆ Open model<input type="file" id="mOpenJ" accept=".json" hidden></label></div></div>';
      $('#gApply').onclick = function () { runCmd('GRID X ' + $('#gX').value); runCmd('GRID Y ' + $('#gY').value); };
      $('#lApply').onclick = function () { var l = $('#gL').value.split(',').map(function (q) { var t = q.trim().split(/\s+/); return { name: t[0], z: +t[1] }; }).filter(function (q) { return q.name && !isNaN(q.z); }); if (l.length) { model.levels = l.sort(function (a, c) { return a.z - c.z; }); view.level = Math.min(view.level, l.length - 1); commit(); render(); } };
      $('#ldApply').onclick = function () { model.loads = { floorLL: +$('#ldF').value, floorDL: +$('#ldD').value, walkLL: +$('#ldW').value, stairLL: +$('#ldS').value }; commit(); render(); };
      $('#mName').onchange = function (e) { model.name = e.target.value; commit(); };
      $('#mSaveJ').onclick = function () { dl((model.name || 'model').replace(/\W+/g, '_') + '.model.json', JSON.stringify(model, null, 1), 'application/json'); };
      $('#mOpenJ').onchange = function (e) { var f = e.target.files[0]; if (!f) return; var rd = new FileReader(); rd.onload = function () { try { var d = JSON.parse(rd.result); if (!d.objects) throw new Error('not a model file'); model = d; sel = []; commit(); render(); } catch (er) { alert(er.message); } }; rd.readAsText(f); };
    } else if (out === 'lib') {
      var fams = Sections.FAMILIES;
      b.innerHTML = '<div class="card"><h3>Section library (IS 808 / IS 4923 / IS 811 / IS 1161)</h3><p class="small muted">Type any of these names in a section box or a command. Plates: base, cap, gusset, stiffener, spacer/packing, end, splice, fin plates – place with the Plate tool or <code>PLATE x,y,z spacer 200 100 10</code>.</p>' +
        fams.map(function (f) { var list = Sections.LIB.filter(function (s) { return s.family === f.id; }); return '<details class="stockfam"><summary><span>' + esc(f.label) + ' <span class="muted small">' + esc(f.code) + '</span></span><span class="muted small">' + list.length + '</span></summary><div style="padding:0 12px 10px"><table><tr><th>Section</th><th class="num">kg/m</th><th class="num">A cm²</th><th class="num">Iz cm⁴</th><th class="num">Iy cm⁴</th><th class="num">rz / ry mm</th></tr>' + list.map(function (s) { return '<tr><td>' + esc(s.name) + '</td><td class="num">' + fx(s.w, 1) + '</td><td class="num">' + fx(s.A / 100, 1) + '</td><td class="num">' + fx(s.Iz / 1e4, 0) + '</td><td class="num">' + fx(s.Iy / 1e4, 0) + '</td><td class="num">' + fx(s.rz, 1) + ' / ' + fx(s.ry, 1) + '</td></tr>'; }).join('') + '</table></div></details>'; }).join('') +
        '<h4>Plates</h4><table><tr><th>Type</th><th>Typical use</th></tr>' + Object.keys(Modeller.PLATES).map(function (k) { return '<tr><td>' + esc(Modeller.PLATES[k]) + '</td><td class="small">' + ({ base: 'column base, IS 800 cl 7.4 (auto-sized at column feet)', cap: 'column top bearing', gusset: 'bracing / truss joints', stiffener: 'web stiffeners at connections, cl 8.7', spacer: 'packing between back-to-back members (spacer / tack plates)', end: 'moment & shear end plates', splice: 'flange / web splices', fin: 'beam-to-column fin / cleat connection' }[k]) + '</td></tr>'; }).join('') + '</table></div>';
    }
  }
  function ubar(r) { var p = Math.min(r, 1.2) / 1.2 * 100; return '<div style="display:flex;gap:6px;align-items:center"><div class="ubar ' + (r > 1 ? 'over' : r > 0.9 ? 'hi' : '') + '" style="flex:1;min-width:70px"><i style="width:' + p + '%"></i></div><b style="min-width:34px;text-align:right">' + fx(r) + '</b></div>'; }
  function autoSize() {
    var res0 = Modeller.autoSize(model, function () { recompute(); return B; });
    hist.push(model); save(); render(); log('⚡ Auto-size: ' + res0.changed + ' section changes, max util now ' + fx(B.util));
  }
  function autoSizeOld() {
    var changed = 0;
    for (var it = 0; it < 40; it++) {
      var bad = {}; B.members.forEach(function (m) { if (m.res && m.res.util > 1) bad[m.obj] = m.role === 'joist' ? 'joistSec' : m.role === 'web' || m.role === 'strut' ? 'web' : 'sec'; });
      var ids = Object.keys(bad); if (!ids.length) break;
      ids.forEach(function (id) {
        var o = model.objects.filter(function (x) { return x.id === +id; })[0], k = bad[id], cur = Sections.get(o[k] || o.sec); if (!cur) return;
        var list = Sections.LIB.filter(function (s) { return s.family === cur.family && s.w > cur.w; }).sort(function (a, b) { return a.w - b.w; });
        if (!list.length && cur.family === 'ISMC') list = Sections.LIB.filter(function (s) { return s.family === 'ISMB' && s.w > cur.w; }).sort(function (a, b) { return a.w - b.w; });
        if (list.length) { o[k] = list[0].name; changed++; }
      });
      recompute();
    }
    hist.push(model); save(); render(); log('⚡ Auto-size: ' + changed + ' section changes, max util now ' + fx(B.util));
  }

  /* ---------------- drawings ---------------- */
  function sheets() {
    var out2 = [], g = model.grids, proj2 = { inp: { projectName: model.name, jobNo: 'MODEL', drawingPrefix: 'ST' } };
    function sheet(no, title, sub) { var s = new Drawings.Sheet(proj2, no, title, sub); s.frame(); return s; }
    function fit(x0, y0, x1, y1) { var bx = { x: 30, y: 28, w: 360, h: 180 }, s = Math.min(bx.w / (x1 - x0), bx.h / (y1 - y0)), ox = bx.x + (bx.w - (x1 - x0) * s) / 2, oy = bx.y + (bx.h - (y1 - y0) * s) / 2; return { X: function (x) { return ox + (x - x0) * s; }, Y: function (y) { return oy + (y1 - y) * s; }, s: s }; }
    var X0 = Math.min.apply(null, g.x), X1 = Math.max.apply(null, g.x), Y0 = Math.min.apply(null, g.y), Y1 = Math.max.apply(null, g.y);
    // plans
    model.levels.forEach(function (l, li) {
      var mem = B.members.filter(function (m) { return (Math.abs(m.a[2] - l.z) < 2 && Math.abs(m.b[2] - l.z) < 2) || (m.role === 'column' && Math.min(m.a[2], m.b[2]) <= l.z && Math.max(m.a[2], m.b[2]) > l.z); });
      if (!mem.length) return;
      var pad = 2500, v = fit(X0 - pad, Y0 - pad, X1 + pad, Y1 + pad), sh = sheet('ST-P' + (li + 1), 'Framing plan @ ' + l.name, 'FRAMING PLAN AT ' + l.name + ' (EL ' + (l.z >= 0 ? '+' : '') + (l.z / 1000).toFixed(3) + ')');
      g.x.forEach(function (x, i) { sh.line(v.X(x), v.Y(Y0 - pad * 0.7), v.X(x), v.Y(Y1 + pad * 0.7), 'c'); sh.circ(v.X(x), v.Y(Y1 + pad * 0.7) - 3.5, 3.2, 'm'); sh.text(v.X(x), v.Y(Y1 + pad * 0.7) - 2.6, g.lx[i], 2.6, 'middle', 'tb'); });
      g.y.forEach(function (y, i) { sh.line(v.X(X0 - pad * 0.7), v.Y(y), v.X(X1 + pad * 0.7), v.Y(y), 'c'); sh.circ(v.X(X0 - pad * 0.7) - 3.5, v.Y(y), 3.2, 'm'); sh.text(v.X(X0 - pad * 0.7) - 3.5, v.Y(y) + 1, g.ly[i], 2.6, 'middle', 'tb'); });
      for (var i = 1; i < g.x.length; i++) sh.dim(v.X(g.x[i - 1]), v.Y(Y0 - pad * 0.8), v.X(g.x[i]), v.Y(Y0 - pad * 0.8), -2, String(g.x[i] - g.x[i - 1]), 0, { k: 'gx', i: i, v: g.x[i] - g.x[i - 1], t: 'Grid spacing ' + g.lx[i - 1] + ' – ' + g.lx[i] });
      for (i = 1; i < g.y.length; i++) sh.dim(v.X(X1 + pad * 0.8), v.Y(g.y[i - 1]), v.X(X1 + pad * 0.8), v.Y(g.y[i]), -2, String(g.y[i] - g.y[i - 1]), 0, { k: 'gy', i: i, v: g.y[i] - g.y[i - 1], t: 'Grid spacing ' + g.ly[i - 1] + ' – ' + g.ly[i] });
      var lab = {};
      mem.forEach(function (m) {
        if (m.role === 'column') { var s2 = Sections.get(m.sec) || { b: 250, h: 300 }; sh.rect(v.X(m.a[0] - s2.b / 2), v.Y(m.a[1] + s2.h / 2), Math.max(s2.b * v.s, 1.2), Math.max(s2.h * v.s, 1.2), 'm', '#5a7fb8'); var k = 'c' + Math.round(m.a[0]) + Math.round(m.a[1]); if (!lab[k]) { lab[k] = 1; sh.text(v.X(m.a[0]) + 2, v.Y(m.a[1]) - 2, mmark(m), 1.7, 'start', 'tr'); } return; }
        sh.line(v.X(m.a[0]), v.Y(m.a[1]), v.X(m.b[0]), v.Y(m.b[1]), m.role === 'handrail' || m.role === 'rung' ? 't' : m.role === 'bracing' || m.role === 'web' ? 'r' : m.role === 'joist' || m.role === 'tie' ? 'k' : 'b');
        if (m.role === 'handrail' || m.role === 'rung' || m.role === 'web') return;
        var mx = (m.a[0] + m.b[0]) / 2, my = (m.a[1] + m.b[1]) / 2, kk = Math.round(mx) + ',' + Math.round(my);
        if (lab[kk]) return; lab[kk] = 1;
        var ang = Math.atan2(-(m.b[1] - m.a[1]), m.b[0] - m.a[0]) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
        sh.text(v.X(mx), v.Y(my) - 0.8, mmark(m) + ' ' + m.sec, 1.6, 'middle', 'tx', ang);
      });
      Drawings.notes(sh, 20, 222, ['All dimensions in mm. Levels in m. Steel IS 2062 E250, sections IS 808.', 'Marks per member schedule ST-B1. Beam tops at level unless noted.', 'Connections, base plates, stiffeners per connection details; welding IS 816.']);
      out2.push(sh);
    });
    // elevations on grid lines with members
    [['y', g.y, g.ly], ['x', g.x, g.lx]].forEach(function (ax) {
      ax[1].forEach(function (c, gi) {
        var k = ax[0] === 'y' ? 1 : 0, mem = B.members.filter(function (m) { return Math.abs(m.a[k] - c) < 60 && Math.abs(m.b[k] - c) < 60; });
        if (mem.filter(function (m) { return m.role !== 'handrail'; }).length < 2) return;
        var hs = ax[0] === 'y' ? g.x : g.y, hl = ax[0] === 'y' ? g.lx : g.ly, H0 = Math.min.apply(null, hs), H1 = Math.max.apply(null, hs), z0 = model.levels[0].z, z1 = Math.max.apply(null, mem.map(function (m) { return Math.max(m.a[2], m.b[2]); }).concat(model.levels.map(function (l) { return l.z; })));
        var pad = 1800, v = fit(H0 - pad, z0 - pad, H1 + pad, z1 + pad), sh = sheet('ST-E' + ax[2][gi], 'Elevation on grid ' + ax[2][gi], 'ELEVATION ON GRID ' + ax[2][gi] + ' (' + (ax[0] === 'y' ? 'y' : 'x') + ' = ' + c + ')');
        var u = ax[0] === 'y' ? 0 : 1;
        hs.forEach(function (x, i) { sh.line(v.X(x), v.Y(z0 - pad * 0.6), v.X(x), v.Y(z1 + pad * 0.5), 'c'); sh.text(v.X(x), v.Y(z0 - pad * 0.6) + 4, hl[i], 2.6, 'middle', 'tb'); });
        model.levels.forEach(function (l) { sh.line(v.X(H0 - pad * 0.6), v.Y(l.z), v.X(H1 + pad * 0.6), v.Y(l.z), 'g'); sh.text(v.X(H1 + pad * 0.62), v.Y(l.z) + 1, l.name + ' EL ' + (l.z / 1000).toFixed(3), 2, 'start'); });
        var lab = {};
        mem.forEach(function (m) {
          sh.line(v.X(m.a[u]), v.Y(m.a[2]), v.X(m.b[u]), v.Y(m.b[2]), m.role === 'column' || m.role === 'floor' || m.role === 'chord' ? 'b' : m.role === 'bracing' || m.role === 'web' ? 'r' : 't');
          if (m.role === 'handrail' || m.role === 'rung' || m.role === 'web' || m.role === 'cage') return;
          var mx = (m.a[u] + m.b[u]) / 2, mz = (m.a[2] + m.b[2]) / 2, kk = Math.round(mx) + ',' + Math.round(mz); if (lab[kk]) return; lab[kk] = 1;
          var ang = Math.atan2(-(m.b[2] - m.a[2]), m.b[u] - m.a[u]) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
          sh.text(v.X(mx), v.Y(mz) - 0.8, mmark(m) + ' ' + m.sec, 1.6, 'middle', 'tx', ang);
        });
        for (var i = 1; i < hs.length; i++) sh.dim(v.X(hs[i - 1]), v.Y(z0 - pad * 0.85), v.X(hs[i]), v.Y(z0 - pad * 0.85), -2, String(hs[i] - hs[i - 1]), 0, { k: ax[0] === 'y' ? 'gx' : 'gy', i: i, v: hs[i] - hs[i - 1], t: 'Grid spacing ' + hl[i - 1] + ' – ' + hl[i] });
        for (i = 1; i < model.levels.length; i++) { var lz0 = model.levels[i - 1].z, lz1 = model.levels[i].z; if (lz1 > z1 + 1) break; sh.dim(v.X(H0 - pad * 0.45), v.Y(lz0), v.X(H0 - pad * 0.45), v.Y(lz1), 2, String(lz1 - lz0), 0, { k: 'lv', i: i, v: lz1 - lz0, t: 'Storey height ' + model.levels[i - 1].name + ' – ' + model.levels[i].name }); }
        Drawings.notes(sh, 20, 222, ['All dimensions in mm. Steel IS 2062 E250.', 'Bracing, handrails (IS 3696) and stairs shown in elevation where they lie on the grid line.']);
        out2.push(sh);
      });
    });
    // isometric
    var iso = sheet('ST-ISO', 'Isometric view', 'ISOMETRIC VIEW – ' + model.name.toUpperCase());
    var c30 = Math.cos(Math.PI / 6), s30 = Math.sin(Math.PI / 6), P2 = function (p) { return [(p[0] - p[1]) * c30, p[2] + (p[0] + p[1]) * s30]; };
    var pts = []; B.members.forEach(function (m) { pts.push(P2(m.a), P2(m.b)); });
    var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
    if (pts.length) {
      var vi = fit(Math.min.apply(null, xs) - 1000, Math.min.apply(null, ys) - 1000, Math.max.apply(null, xs) + 1000, Math.max.apply(null, ys) + 1000);
      B.members.forEach(function (m) { var a = P2(m.a), b2 = P2(m.b); iso.line(vi.X(a[0]), vi.Y(a[1]), vi.X(b2[0]), vi.Y(b2[1]), m.role === 'column' || m.role === 'floor' ? 'b' : m.role === 'handrail' || m.role === 'rung' ? 't' : m.role === 'bracing' || m.role === 'web' ? 'r' : 'm'); });
    }
    out2.push(iso);
    if (B.d3) {
      var js = sheet('ST-J1', 'Joint & base plate details', 'TYPICAL JOINT DETAILS AND BASE PLATE SCHEDULE (FROM 3D ANALYSIS)');
      B.d3.jointTypes.slice(0, 4).forEach(function (j, i) {
        var cx = 40 + i * 95, cy = 70, sb = Sections.get(j.beam) || { h: 300, b: 140 }, sc2 = Sections.get(j.col) || { h: 300, b: 250 }, k = 55 / Math.max(sb.h + 200, 400), mom = j.type.indexOf('end plate') >= 0;
        js.text(cx - 25, 30, j.mark + ' – ' + j.type, 2.3, 'start', 'tb');
        js.rect(cx - 25, 38, Math.max(sc2.h * k, 6), 80, 'm', '#c9d6ea');
        var bx = cx - 25 + Math.max(sc2.h * k, 6) + (mom ? 2 : 0);
        if (mom) js.rect(bx - 2, cy - (sb.h / 2 + 60) * k, 2, (sb.h + 120) * k, 'm', '#777'); else js.rect(bx, cy - sb.h * 0.3 * k, 22, sb.h * 0.6 * k, 't', '#f3e7c9');
        js.rect(bx + (mom ? 0 : 8), cy - sb.h / 2 * k, 40, sb.h * k, 'm', '#dde4ee');
        if (mom && j.stiff.indexOf('stiffeners PL') >= 0) { js.line(cx - 25, cy - sb.h / 2 * k, bx - 2, cy - sb.h / 2 * k, 'b'); js.line(cx - 25, cy + sb.h / 2 * k, bx - 2, cy + sb.h / 2 * k, 'b'); }
        js.text(cx - 25, 125, j.beam + ' → ' + j.col + ' (' + j.n + ' nos)', 2, 'start'); js.text(cx - 25, 129, j.bolts, 2, 'start'); js.text(cx - 25, 133, 'Plate ' + j.plate, 2, 'start'); js.text(cx - 25, 137, j.stiff.slice(0, 48), 1.8, 'start');
      });
      js.text(20, 148, 'BASE PLATE SCHEDULE', 2.5, 'start', 'tb');
      js.table(20, 150, [{ h: 'Grid x,y', w: 28 }, { h: 'Column', w: 26 }, { h: 'P kN', w: 14 }, { h: 'M kNm', w: 14 }, { h: 'H kN', w: 14 }, { h: 'Plate', w: 30 }, { h: 'Anchors', w: 22 }], B.d3.bases.slice(0, 14).map(function (p) { return [p.at[0] + ',' + p.at[1], p.col, fx(p.P, 0), fx(p.M, 1), fx(p.H, 1), p.L + '×' + p.B + '×' + p.t, '4×M' + p.d]; }), 3.8);
      Drawings.notes(js, 230, 150, ['Bolts Gr 8.8 (IS 1367 / IS 4000) for joints; anchors Gr 4.6.', 'End plates & stiffeners IS 2062 E250; fillet welds IS 816.', 'Joint forces: envelope of all IS 800 / IS 1893 combinations.']);
      out2.push(js);
    }
    // schedule
    var bs = sheet('ST-B1', 'Member schedule & BOM', 'MEMBER SCHEDULE AND BILL OF MATERIALS');
    var rows = BOMR.marks.map(function (x) { return [x.mark, x.role, x.sec, x.L, x.qty, fx(x.wt, 1), fx(x.wt * x.qty, 0)]; });
    var half = Math.ceil(rows.length / 2);
    bs.table(20, 24, [{ h: 'Mark', w: 14 }, { h: 'Role', w: 22 }, { h: 'Section', w: 34 }, { h: 'L', w: 15 }, { h: 'Qty', w: 10 }, { h: 'kg/ea', w: 15 }, { h: 'kg', w: 16 }], rows.slice(0, Math.min(half, 44)), 4.0);
    if (rows.length > half) bs.table(215, 24, [{ h: 'Mark', w: 14 }, { h: 'Role', w: 22 }, { h: 'Section', w: 34 }, { h: 'L', w: 15 }, { h: 'Qty', w: 10 }, { h: 'kg/ea', w: 15 }, { h: 'kg', w: 16 }], rows.slice(half, half + 44), 4.0);
    bs.text(20, 226, 'TOTAL STEEL (approx., incl. grating, plates, accessories): ' + fx(BOMR.total, 0) + ' kg', 2.6, 'start', 'tb');
    out2.push(bs);
    return out2;
  }
  function exportIfc() {
    if (!B) recompute();
    try { var f = IFC.fromModeller(model, B, { marks: BOMR ? BOMR.marks : [] }); dl(f.fileName, f.text, 'application/x-step'); log('IFC4 exported: ' + Object.keys(f.counts).map(function (k) { return f.counts[k] + ' ' + k.replace('IFC', '').toLowerCase(); }).join(', ')); }
    catch (e) { alert('IFC export failed: ' + e.message); }
  }
  function dl(name, text, type) { var bl = new Blob([text], { type: type }), a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 300); }

  document.addEventListener('keydown', function (e) {
    if (!$('#tab-modeller') || !$('#tab-modeller').classList.contains('active') || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if (e.key === 'Escape') { picks = []; tool = 'select'; render(); }
    else if (e.key === 'Enter' && tool === 'handrail' && picks.length >= 2) { place(); picks = []; prompt(); }
    else if (e.key === 'Delete') { if (sel.length) runCmd('DEL'); }
    else if (e.key === 'F8') { e.preventDefault(); ortho = !ortho; if ($('#mOrtho')) $('#mOrtho').checked = ortho; log('Ortho ' + (ortho ? 'ON' : 'OFF')); }
    else if (e.ctrlKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
    else if (e.ctrlKey && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
  });

  window.ModellerUI = { init: function () { if (!inited) { inited = true; recompute(); } render(); },
    TOOLS: TOOLS,
    setTool: function (t) { setTool(t); },
    cmd: function (line) { runCmd(line); },
    selected: function () { return sel.length; },
    openBridge: function () { var o = model.objects.filter(function (x) { return x.type === 'bridge' && sel.indexOf(x.id) >= 0; })[0] || model.objects.filter(function (x) { return x.type === 'bridge'; })[0]; if (!o) return false; sel = [o.id]; draw(); props(); bridgeDesigner(o); return true; },
    applySection: function (name) { var n = 0; model.objects.forEach(function (o) { if (sel.indexOf(o.id) >= 0 && o.sec !== undefined) { o.sec = name; n++; } }); if (n) { commit(); render(); } return n; },
    snapshot: function () { if (!B) recompute(); var sh = SH; try { if (!sh || !sh.length) sh = sheets(); } catch (e) { sh = []; } return { model: model, B: B, BOMR: BOMR, SH: sh || [] }; } };
})();
