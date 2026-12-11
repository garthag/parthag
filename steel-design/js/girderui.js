/* Girder designer workspace: inputs (mm), CAD model view with pan / zoom /
 * measure / layers / selection, 3D view, results, welds & gussets, BOM and
 * auto-generated fabrication drawings. Updates live as inputs change.
 */
(function () {
  'use strict';
  var KEY = 'is-girder-v1';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fx(x, d) { return (x === null || x === undefined || isNaN(x)) ? '–' : Number(x).toFixed(d === undefined ? 2 : d); }
  function ubar(r) { var p = Math.min(r, 1.2) / 1.2 * 100; return '<div style="display:flex;gap:6px;align-items:center"><div class="ubar ' + (r > 1 ? 'over' : r > 0.9 ? 'hi' : '') + '" style="flex:1"><i style="width:' + p + '%"></i></div><b style="min-width:36px;text-align:right;color:' + (r > 1 ? 'var(--bad)' : 'inherit') + '">' + fx(r) + '</b></div>'; }

  var ST = loadAll(), mode = ST.mode || 'girder', gInp = ST.g, cInp = ST.c, yInp = ST.y, inp = mode === 'column' ? cInp : mode === 'gantry' ? yInp : gInp;
  var R = null, SH = [], cur = 0, sub = 'cad', layers = {}, tool = 'select', view3d = null, cad = null, libCat = mode === 'column' ? 'col' : mode === 'gantry' ? 'gan' : 'gir';
  function loadAll() {
    var d = { mode: 'girder', g: Object.assign({}, Girder.DEFAULTS, Girder.SAMPLES[Object.keys(Girder.SAMPLES)[0]]), c: Object.assign({}, Column.DEFAULTS, Column.SAMPLES[Object.keys(Column.SAMPLES)[0]]), y: Object.assign({}, Gantry.DEFAULTS) };
    try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && s.g) { d.mode = s.mode || 'girder'; d.g = Object.assign({}, Girder.DEFAULTS, s.g); d.c = Object.assign({}, Column.DEFAULTS, s.c || {}); d.y = Object.assign({}, Gantry.DEFAULTS, s.y || {}); } } catch (e) { }
    return d;
  }
  function save() { if (mode === 'column') cInp = inp; else if (mode === 'gantry') yInp = inp; else gInp = inp; try { localStorage.setItem(KEY, JSON.stringify({ mode: mode, g: gInp, c: cInp, y: yInp })); } catch (e) { } }
  function MOD() { return mode === 'column' ? { eng: Column, drw: ColumnDraw } : mode === 'gantry' ? { eng: Gantry, drw: GantryDraw } : { eng: Girder, drw: GirderDraw }; }
  var LIB = {
    gir: { name: 'Girders', items: [
      ['girder', { type: 'BOX', pattern: 'WARREN' }, 'Box girder – Warren lacing', 'M4 18 H76 M4 52 H76 M4 18 V52 M76 18 V52 M4 52 L12 18 L20 52 L28 18 L36 52 L44 18 L52 52 L60 18 L68 52 L76 18'],
      ['girder', { type: 'LATTICE', pattern: 'WARREN' }, 'Lattice girder – Warren', 'M4 20 H76 M4 50 H76 M4 50 L14 20 L24 50 L34 20 L44 50 L54 20 L64 50 L74 20'],
      ['girder', { type: 'LATTICE', pattern: 'PRATT' }, 'N-girder (Pratt)', 'M4 20 H76 M4 50 H76 M4 20 V50 M16 20 V50 M28 20 V50 M40 20 V50 M52 20 V50 M64 20 V50 M76 20 V50 M4 20 L16 50 M16 20 L28 50 M28 20 L40 50 M52 50 L64 20 M64 50 L76 20 M40 50 L52 20'],
      ['girder', { type: 'BOX', pattern: 'XDOUBLE' }, 'Box girder – double (X) lacing', 'M4 20 H76 M4 50 H76 M4 20 V50 M76 20 V50 M4 20 L22 50 M4 50 L22 20 M22 20 L40 50 M22 50 L40 20 M40 20 L58 50 M40 50 L58 20 M58 20 L76 50 M58 50 L76 20']] },
    col: { name: 'Columns', items: [
      ['column', { type: 'SINGLE' }, 'Single rolled section', 'M28 10 H52 M28 60 H52 M40 10 V60 M28 14 H52 M28 56 H52'],
      ['column', { type: 'CH_BB', system: 'LACE_S' }, '2 channels back-to-back – laced', 'M36 10 V60 M44 10 V60 M36 10 H24 M36 60 H24 M44 10 H56 M44 60 H56 M24 20 L56 30 L24 40 L56 50'],
      ['column', { type: 'CH_FF', system: 'BATTEN' }, '2 channels face-to-face – battened', 'M20 10 V60 M60 10 V60 M20 10 H32 M20 60 H32 M60 10 H48 M60 60 H48 M18 22 H62 M18 26 H62 M18 44 H62 M18 48 H62'],
      ['column', { type: 'CH_BB', system: 'BATTEN' }, '2 channels back-to-back – battened', 'M36 10 V60 M44 10 V60 M36 10 H24 M36 60 H24 M44 10 H56 M44 60 H56 M22 24 H58 M22 28 H58 M22 44 H58 M22 48 H58'],
      ['column', { type: 'I_TWIN', system: 'LACE_D' }, 'Twin I-sections – double laced', 'M18 10 V60 M62 10 V60 M12 10 H24 M12 60 H24 M56 10 H68 M56 60 H68 M18 18 L62 38 M18 38 L62 18 M18 40 L62 60 M18 60 L62 40'],
      ['column', { type: 'ANG4', system: 'LACE_S' }, '4 angles box – laced', 'M18 12 H62 V58 H18 Z M18 12 H28 M18 12 V22 M62 58 H52 M62 58 V48 M18 58 V48 M62 12 V22 M18 22 L62 32 L18 42 L62 52']] },
    gan: { name: 'Crane gantry', items: [
      ['gantry', { W: 100, Wc: 30, Wb: 160, Lc: 20000, a: 1000, c: 3500, L: 6000, rail: 30, I: 'ISWB 500', C: 'ISMC 250' }, 'EOT 10 t – I + top channel', 'M14 50 H66 M14 22 H66 M40 22 V50 M14 22 V16 H66 V22 M36 16 V10 H44 V16'],
      ['gantry', { W: 50, Wc: 15, Wb: 90, Lc: 15000, a: 900, c: 3000, L: 6000, rail: 22, I: 'ISMB 400', C: 'ISMC 200' }, 'Light EOT 5 t', 'M6 46 H74 M6 34 H74 M6 34 V46 M74 34 V46 M26 30 a4 4 0 1 0 0.1 0 M54 30 a4 4 0 1 0 0.1 0 M40 34 V14'],
      ['gantry', { W: 200, Wc: 60, Wb: 280, Lc: 24000, a: 1200, c: 3800, L: 7500, rail: 40, I: 'WPB 590x300x177.8', C: 'ISMC 300' }, 'Medium EOT 20 t', 'M6 48 H74 M6 32 H74 M6 32 V48 M74 32 V48 M22 28 a5 5 0 1 0 0.1 0 M58 28 a5 5 0 1 0 0.1 0 M40 32 V10 M34 10 H46']] },
    tru: { name: 'Trusses', items: [
      ['truss', 'PRATT', 'Pratt roof truss', 'M6 50 L40 22 L74 50 Z M17 50 V41 M28 50 V32 M40 50 V22 M52 50 V32 M63 50 V41 M17 41 L28 50 M28 32 L40 50 M52 32 L40 50 M63 41 L52 50'],
      ['truss', 'HOWE', 'Howe roof truss', 'M6 50 L40 22 L74 50 Z M17 50 V41 M28 50 V32 M40 50 V22 M52 50 V32 M63 50 V41 M17 50 L28 32 M28 50 L40 22 M52 50 L40 22 M63 50 L52 32'],
      ['truss', 'FINK', 'Fink (W) truss', 'M6 50 L40 22 L74 50 Z M29 50 L23 36 M29 50 L40 22 M51 50 L40 22 M51 50 L57 36'],
      ['truss', 'FAN', 'Fan truss', 'M6 50 L40 22 L74 50 Z M29 50 L17 41 M29 50 L28 32 M29 50 L40 22 M51 50 L63 41 M51 50 L52 32 M51 50 L40 22'],
      ['truss', 'WARREN', 'Warren roof truss', 'M6 50 L40 22 L74 50 Z M12 50 L17 41 L23 50 L28 32 L34 50 L40 22 L46 50 L52 32 L57 50 L63 41 L68 50'],
      ['truss', 'PARALLEL', 'Parallel-chord truss', 'M6 30 L74 30 M6 48 L74 48 M6 30 V48 M17 30 V48 M28 30 V48 M40 30 V48 M52 30 V48 M63 30 V48 M74 30 V48 M6 30 L17 48 M17 30 L28 48 M28 30 L40 48 M74 30 L63 48 M63 30 L52 48 M52 30 L40 48']] }
  };
  function library() {
    var cat = LIB[libCat];
    return '<div class="card"><h3>Model library <span class="muted small">select a model, then give dimensions</span></h3><div class="subtabs">' + Object.keys(LIB).map(function (k) { return '<button data-cat="' + k + '"' + (k === libCat ? ' class="active"' : '') + '>' + LIB[k].name + '</button>'; }).join('') + '</div>' +
      '<div class="gallery mini">' + cat.items.map(function (it, i) {
        var on = it[0] === mode && it[0] !== 'truss' && Object.keys(it[1]).every(function (k) { return String(inp[k]) === String(it[1][k]); });
        return '<div class="gcard' + (on ? ' on' : '') + '" data-lib="' + libCat + '|' + i + '"><svg viewBox="0 0 80 70"><path d="' + it[3] + '" fill="none" stroke="#0b5cad" stroke-width="2.2" stroke-linejoin="round"/></svg><b>' + esc(it[2]) + '</b></div>';
      }).join('') + '</div>' + (libCat === 'tru' ? '<p class="small muted">Roof trusses are designed with their columns, wind & seismic loads in the Building tab – clicking a truss opens it there.</p>' : '') + '</div>';
  }

  function secOpts(fams, val) {
    return Sections.LIB.filter(function (s) { return fams.indexOf(s.family) >= 0; }).map(function (s) { return '<option' + (s.name === val ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('');
  }
  function F(k, label, unit, type, opts, hint) {
    var v = inp[k], u = unit ? ' <span class="muted">(' + unit + ')</span>' : '', h = hint ? '<span class="hint">' + hint + '</span>' : '';
    if (type === 'sel') return '<div class="field"><label>' + label + u + '</label><select data-g="' + k + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (String(v) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>' + h + '</div>';
    if (type === 'sec') return '<div class="field"><label>' + label + '</label><select data-g="' + k + '">' + opts + '</select>' + h + '</div>';
    return '<div class="field"><label>' + label + u + '</label><input data-g="' + k + '" type="' + (type || 'number') + '" step="any" value="' + esc(v) + '">' + h + '</div>';
  }

  function render() {
    var el = $('#tab-girder'); if (!el) return;
    var chordF = ['ISMB', 'ISWB', 'ISHB', 'ISMC', '2ISA', 'SHS', 'RHS'], lacF = ['ISA'];
    var samples = Object.keys(MOD().eng.SAMPLES);
    var h = '<div class="gwrap"><aside class="gside">' + library() +
      '<div class="card"><h3>' + (mode === 'column' ? 'Column designer' : mode === 'gantry' ? 'Crane gantry girder designer' : 'Girder designer') + ' <span class="muted small">units: mm, kN</span></h3>' +
      '<div class="field"><label>Load a sample</label><select id="gSample"><option value="">— choose a sample —</option>' + samples.map(function (s) { return '<option>' + esc(s) + '</option>'; }).join('') + '</select></div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap"><button class="primary" id="gAuto">⚡ Auto-size (lightest passing)</button><button id="gSave">Save</button><label class="btn">Open<input type="file" id="gOpen" accept=".json" hidden></label></div></div>' +
      (mode === 'column' ? columnInputs() : mode === 'gantry' ? gantryInputs() : girderInputs(chordF, lacF)) + '</aside>' +

      '<section class="gmain"><div id="gKpi" class="kpis"></div><div class="subtabs" id="gSub">' +
      [['cad', 'Model (CAD)'], ['3d', '3D view'], ['res', 'Design checks'], ['weld', 'Welds & gussets'], ['bom', 'BOM'], ['dwg', 'Fabrication drawings']].map(function (t) { return '<button data-s="' + t[0] + '"' + (t[0] === sub ? ' class="active"' : '') + '>' + t[1] + '</button>'; }).join('') +
      '</div><div id="gBody"></div></section></div>';
    el.innerHTML = h;
    $$('#tab-girder [data-g]').forEach(function (e) { e.addEventListener('change', function () { var kk = e.getAttribute('data-g'); inp[kk] = e.value; save(); if (['type', 'system', 'spacingMode', 'pattern', 'lacingType'].indexOf(kk) >= 0) { if (mode === 'column' && kk === 'type') { var need = inp.type === 'ANG4' ? 'ISA 100x100x10' : (inp.type === 'CH_BB' || inp.type === 'CH_FF') ? 'ISMC 250' : inp.type === 'I_TWIN' ? 'ISMB 300' : 'ISHB 300'; inp.section = need; save(); } render(); } run(); }); e.addEventListener('input', function () { if (e.type === 'number') { inp[e.getAttribute('data-g')] = e.value; schedule(); } }); });
    $$('#tab-girder [data-cat]').forEach(function (b) { b.onclick = function () { libCat = b.getAttribute('data-cat'); render(); run(); }; });
    $$('#tab-girder [data-lib]').forEach(function (c) { c.onclick = function () {
      var p = c.getAttribute('data-lib').split('|'), it = LIB[p[0]].items[+p[1]];
      if (it[0] === 'truss') { if (window.AppAPI) window.AppAPI.selectTruss(it[1]); return; }
      if (it[0] !== mode) { save(); mode = it[0]; inp = mode === 'column' ? cInp : mode === 'gantry' ? yInp : gInp; }
      Object.keys(it[1]).forEach(function (k) { inp[k] = it[1][k]; });
      if (mode === 'column') { var cs = Sections.get(inp.section); var need = inp.type === 'ANG4' ? 'L' : (inp.type === 'CH_BB' || inp.type === 'CH_FF') ? 'C' : 'I'; if (!cs || (inp.type !== 'SINGLE' && cs.type !== need)) inp.section = need === 'L' ? 'ISA 100x100x10' : need === 'C' ? 'ISMC 250' : 'ISMB 300'; if (inp.type === 'SINGLE' && cs && cs.type !== 'I') inp.section = 'ISHB 300'; }
      save(); render(); run(); }; });
    $('#gSample').onchange = function (e) { if (!e.target.value) return; inp = Object.assign({}, MOD().eng.DEFAULTS, MOD().eng.SAMPLES[e.target.value]); save(); render(); run(); };
    $('#gAuto').onclick = function () { var z = MOD().eng.optimize(inp); if (z.res) { inp = Object.assign({}, inp, z.inp); save(); render(); run(); } };
    $('#gSave').onclick = function () { dl((inp.mark || mode) + '.' + mode + '.json', JSON.stringify(Object.assign({ _model: mode }, inp), null, 1), 'application/json'); };
    $('#gOpen').onchange = function (e) { var f = e.target.files[0]; if (!f) return; var rd = new FileReader(); rd.onload = function () { try { var d = JSON.parse(rd.result); save(); mode = d._model === 'column' || d._model === 'gantry' ? d._model : 'girder'; inp = Object.assign({}, MOD().eng.DEFAULTS, d); delete inp._model; save(); render(); run(); } catch (er) { alert(er.message); } }; rd.readAsText(f); };
    $$('#gSub button').forEach(function (b) { b.onclick = function () { sub = b.getAttribute('data-s'); $$('#gSub button').forEach(function (x) { x.classList.toggle('active', x === b); }); body(); }; });
  }
  function girderInputs(chordF, lacF) {
    return '<div class="card"><h3>1 · Type & geometry</h3>' +
      F('mark', 'Girder mark', '', 'text') + F('title', 'Title', '', 'text') +
      F('type', 'Girder type', '', 'sel', [['BOX', 'Box girder – lacing both faces'], ['LATTICE', 'Lattice girder – single plane + gussets']]) +
      F('pattern', 'Lacing pattern', '', 'sel', [['WARREN', 'Warren (single lacing)'], ['PRATT', 'N-type / Pratt (verticals + diagonals)'], ['XDOUBLE', 'Double lacing (X)']]) +
      '<div class="row2">' + F('L', 'Total length L', 'mm') + F('D', 'Depth D (c/c chords)', 'mm') + '</div>' +
      F('spacingMode', 'Set lacing by', '', 'sel', [['spacing', 'Panel spacing (mm)'], ['angle', 'Lacing angle (°)']]) +
      '<div class="row2">' + F('spacing', 'Lacing spacing', 'mm') + F('angleDeg', 'Lacing angle', '°') + '</div><div id="gGeoInfo" class="small muted"></div>' +
      F('support', 'Bearing at', '', 'sel', [['bottom', 'Bottom chord ends'], ['top', 'Top chord ends']]) + '</div>' +
      '<div class="card"><h3>2 · Sections (IS 808)</h3>' +
      F('topChord', 'Top chord', '', 'sec', secOpts(chordF, inp.topChord)) + F('botChord', 'Bottom chord', '', 'sec', secOpts(chordF, inp.botChord)) +
      F('lacingType', 'Lacing angle type', '', 'sel', [['single', 'Single angle'], ['double', 'Double angle (back-to-back)']]) +
      F('lacing', 'Lacing angle', '', 'sec', secOpts(lacF, inp.lacing)) + F('vertical', 'Verticals / end posts', '', 'sec', secOpts(lacF, inp.vertical)) + '</div>' +
      '<div class="card"><h3>3 · Loads & restraints</h3><div class="row2">' + F('udl', 'UDL on top chord', 'kN/m') + F('loadFactor', 'Load factor', '') + '</div>' +
      '<div class="row2">' + F('p1x', 'Point load 1 at x', 'mm') + F('p1', 'P1', 'kN') + '</div><div class="row2">' + F('p2x', 'Point load 2 at x', 'mm') + F('p2', 'P2', 'kN') + '</div>' +
      F('selfWeight', 'Include self-weight', '', 'sel', [['true', 'Yes'], ['false', 'No']]) +
      '<div class="row2">' + F('topRestraint', 'Top chord lateral restraint', 'mm') + F('botRestraint', 'Bottom chord restraint', 'mm') + '</div>' +
      '<div class="row2">' + F('deflLimit', 'Deflection limit L /', '') + F('qty', 'No. of girders', '') + '</div></div>' +
      '<div class="card"><h3>4 · Connections & material</h3>' +
      F('conn', 'Lacing connection', '', 'sel', [['auto', 'Auto (direct weld, gusset if needed)'], ['direct', 'Direct weld to chord'], ['gusset', 'Gusset plates']]) +
      '<div class="row2">' + F('weldSize', 'Fillet size', 'mm', 'number', null, '0 = auto (IS 800 Table 21)') + F('grade', 'Steel', '', 'sel', [['E250', 'E250'], ['E350', 'E350'], ['E410', 'E410']]) + '</div>' +
      F('stockLength', 'Stock length', 'mm') + '</div>';
  }
  function columnInputs() {
    var cf = inp.type === 'ANG4' ? ['ISA'] : (inp.type === 'CH_BB' || inp.type === 'CH_FF') ? ['ISMC'] : inp.type === 'I_TWIN' ? ['ISMB', 'ISWB'] : ['ISHB', 'ISMB', 'ISWB', 'SHS', 'CHS'];
    return '<div class="card"><h3>1 · Column type & dimensions</h3>' + F('mark', 'Column mark', '', 'text') + F('title', 'Title', '', 'text') +
      F('type', 'Column type', '', 'sel', Object.keys(Column.TYPES).map(function (k) { return [k, Column.TYPES[k]]; })) +
      (inp.type !== 'SINGLE' ? F('system', 'Connection system', '', 'sel', Object.keys(Column.SYSTEMS).map(function (k) { return [k, Column.SYSTEMS[k]]; })) : '') +
      F('section', 'Component section', '', 'sec', secOpts(cf, inp.section)) +
      '<div class="row2">' + F('L', 'Height L', 'mm') + F('ends', 'End condition', '', 'sel', Object.keys(Column.ENDS).map(function (k) { return [k, Column.ENDS[k][0] + ' (K ' + Column.ENDS[k][1] + ')']; })) + '</div>' +
      (inp.type !== 'SINGLE' ? '<div class="row2">' + F('spacingMode', 'Spacing S', '', 'sel', [['auto', 'Auto (ry ≥ 1.1 rx)'], ['manual', 'Manual']]) + F('S', inp.type === 'CH_BB' ? 'Gap back-to-back' : inp.type === 'CH_FF' ? 'Overall width (face-to-face)' : inp.type === 'I_TWIN' ? 'c/c of I-sections' : 'Box size', 'mm') + '</div><div id="gGeoInfo" class="small muted"></div>' : '<div id="gGeoInfo"></div>') + '</div>' +
      '<div class="card"><h3>2 · Loads (factored)</h3><div class="row3">' + F('P', 'Axial P', 'kN') + F('Mx', 'Mx', 'kNm') + F('My', 'My', 'kNm') + '</div>' + F('qty', 'No. of columns', '') + '</div>' +
      (inp.type !== 'SINGLE' ? '<div class="card"><h3>3 · ' + (inp.system === 'BATTEN' ? 'Battens' : 'Lacing') + '</h3>' + (inp.system === 'BATTEN' ? F('battenT', 'Batten thickness', 'mm', 'number', null, '0 = auto (≥ 1/50 of weld distance)') :
        F('lacing', 'Lacing angle', '', 'sec', secOpts(['ISA'], inp.lacing)) + F('theta', 'Lacing inclination θ', '°', 'number', null, 'IS 800 cl 7.6.4: 40°–70°')) +
        '<div class="row2">' + F('weldSize', 'Fillet size', 'mm', 'number', null, '0 = auto') + F('grade', 'Steel', '', 'sel', [['E250', 'E250'], ['E350', 'E350'], ['E410', 'E410']]) + '</div></div>' : '') +
      '<div class="card"><h3>4 · Base</h3>' + F('fck', 'Pedestal concrete fck', 'MPa', 'sel', [[20, 'M20'], [25, 'M25'], [30, 'M30'], [35, 'M35']]) + '</div>';
  }
  var timer = null; function schedule() { clearTimeout(timer); timer = setTimeout(run, 450); }

  function run() {
    try {
      R = MOD().eng.run(inp);
      R.ctx = { client: '', location: '', designer: '', checker: '', jobNo: inp.mark };
      SH = MOD().drw.sheets(R); if (cur >= SH.length) cur = 0;
      if (mode === 'column') { runColumnKpi(); body(); return; }
      if (mode === 'gantry') { runGantryKpi(); body(); return; }
      var s = R.summary;
      $('#gGeoInfo').innerHTML = '→ ' + s.n + ' panels @ <b>' + fx(s.panel, 1) + ' mm</b>, lacing angle <b>' + fx(s.thetaDeg, 1) + '°</b>' + (s.thetaDeg < 40 || s.thetaDeg > 70 ? ' <span class="pill warn">outside 40–70°</span>' : ' <span class="pill ok">40–70° OK</span>');
      var umax = Math.max.apply(null, R.groups.map(function (x) { return x.util; }));
      $('#gKpi').innerHTML = k(fx(s.steel, 0) + ' kg', 'steel per girder (' + fx(s.perM, 1) + ' kg/m)') + k(fx(umax), 'max utilisation') + k(fx(R.serv.defl, 1) + ' / ' + fx(R.serv.lim, 0) + ' mm', 'deflection (service)') +
        k(fx(R.reactions.left, 1) + ' kN', 'factored reaction each end') + k(R.useGusset ? 'Gussets' : 'Direct weld', 'lacing connection') +
        k(R.allPass ? '<span style="color:var(--ok)">PASS</span>' : '<span style="color:var(--bad)">CHECK</span>', 'IS 800 status');
      body();
    } catch (e) { console.error(e); $('#gBody').innerHTML = '<div class="bar" style="background:var(--badbg);color:var(--bad);padding:10px;border-radius:8px">Error: ' + esc(e.message) + '</div>'; }
  }
  /** associative dimension edited on a member drawing: change the input, re-design, redraw the same sheet */
  function dimChange(b, v) {
    var ch = {};
    if (b.k === 'L') { if (v < 1000 || v > 60000) return 'Use 1 000 – 60 000 mm.'; ch.L = Math.round(v); }
    else if (b.k === 'D') { if (v < 200 || v > 6000) return 'Use 200 – 6 000 mm.'; ch.D = Math.round(v); }
    else if (b.k === 'spacing') { var cur = R && R.summary && R.summary.panel ? R.summary.panel : +inp.spacing; ch.spacingMode = 'spacing'; ch.spacing = Math.round(cur * v / b.v); if (ch.spacing < 150) return 'Panel too short.'; }
    else if (b.k === 'W') { var S2 = Math.round(v - (b.dS || 0)); if (S2 < 0) return 'Too narrow for the chosen section (min ' + Math.round(b.dS) + ' mm).'; ch.spacingMode = 'manual'; ch.S = S2; }
    else return 'This dimension is not editable.';
    var no = SH[cur] && SH[cur].no;
    Object.keys(ch).forEach(function (k) { inp[k] = ch[k]; }); save(); render(); run();
    var idx = SH.map(function (s) { return s.no; }).indexOf(no); if (idx >= 0 && idx !== cur) { cur = idx; body(); }
  }
  function gantryInputs() {
    return '<div class="card"><h3>1 · Crane data <span class="muted small">IS 875-2 / IS 807</span></h3>' + F('mark', 'Girder mark', '', 'text') + F('title', 'Title', '', 'text') +
      '<div class="row3">' + F('W', 'Crane capacity W', 'kN') + F('Wc', 'Crab / trolley', 'kN') + F('Wb', 'Crane bridge', 'kN') + '</div>' +
      '<div class="row3">' + F('Lc', 'Crane span Lc', 'mm') + F('a', 'Hook approach a', 'mm', 'number', null, 'min. distance of hook to rail') + F('c', 'Wheel base c', 'mm') + '</div>' +
      '<div class="row3">' + F('impactV', 'Impact vertical', '×', 'number', null, '0.25 EOT, 0.10 hand') + F('impactH', 'Lateral surge', '×') + F('impactL', 'Longitudinal', '×') + '</div>' +
      '<div class="row2">' + F('Nsc', 'Fatigue cycles Nsc', '', 'sel', [['100000', '1×10⁵ – light (M3)'], ['500000', '5×10⁵ – medium (M4–M5)'], ['2000000', '2×10⁶ – heavy (M6–M7)'], ['5000000', '5×10⁶ – very heavy (M8)']]) +
      F('gmft', 'γmft (Table 26)', '', 'sel', [['1', '1.00 fail-safe, low'], ['1.15', '1.15 good access'], ['1.25', '1.25 poor access'], ['1.35', '1.35 non-fail-safe, high']]) + '</div>' +
      '<div class="row3">' + F('fatCat', 'Detail – top weld', 'MPa', 'number', null, 'IS 800 Table 27; 92 continuous fillet') + F('fatCatB', 'Detail – bottom', 'MPa', 'number', null, '118 rolled; 71 if stiffeners welded') + F('fatShear', 'Detail – shear', 'MPa') + '</div></div>' +
      '<div class="card"><h3>2 · Girder</h3>' + '<div class="row2">' + F('L', 'Girder span L (bay)', 'mm') + F('qty', 'No. of girders', '') + '</div>' +
      F('I', 'Main I-section', '', 'sec', secOpts(['ISMB', 'ISWB', 'NPB', 'WPB', 'ISHB'], inp.I)) + F('C', 'Top cap channel', '', 'sec', secOpts(['ISMC'], inp.C)) +
      '<div class="row2">' + F('rail', 'Rail', 'kg/m') + F('grade', 'Steel', '', 'sel', [['E250', 'E250'], ['E350', 'E350'], ['E410', 'E410']]) + '</div><div id="gGeoInfo" class="small muted"></div></div>';
  }
  function runGantryKpi() {
    if ($('#gGeoInfo')) $('#gGeoInfo').innerHTML = '→ wheel load ' + fx(R.Rmax, 1) + ' kN (+impact ' + fx(R.Pv, 1) + '), N.A. ' + fx(R.comp.ybar, 0) + ' mm from bottom';
    $('#gKpi').innerHTML = k(fx(R.summary.steel, 0) + ' kg', 'per girder incl. rail (' + fx(R.summary.perM, 1) + ' kg/m)') + k(fx(R.util), 'max utilisation') + k(fx(R.Mz, 0) + ' kNm', 'factored Mz (vertical)') + k(fx(R.My, 1) + ' kNm', 'factored My (surge)') + k(fx(R.Vz, 0) + ' kN', 'factored shear') +
      k(R.allPass ? '<span style="color:var(--ok)">PASS</span>' : '<span style="color:var(--bad)">CHECK</span>', 'IS 800 status');
  }
  function runColumnKpi() {
    var P = R.props;
    if ($('#gGeoInfo')) $('#gGeoInfo').innerHTML = inp.type === 'SINGLE' ? '' : '→ S = <b>' + R.S + ' mm</b>, overall <b>' + Math.round(P.W) + ' × ' + Math.round(P.H) + ' mm</b>, rx ' + P.rx.toFixed(1) + ' / ry ' + P.ry.toFixed(1) + ' mm' + (R.lace ? ', lacing pitch ' + Math.round(R.lace.L0 / 2) + ' mm' : R.batt ? ', battens @ ' + R.batt.C + ' c/c' : '');
    $('#gKpi').innerHTML = k(fx(R.summary.steel, 0) + ' kg', 'steel per column (' + fx(R.summary.perM, 1) + ' kg/m)') + k(fx(R.util), 'max utilisation') + k(fx(R.Pd, 0) + ' kN', 'design strength Pd (P = ' + inp.P + ')') +
      k(fx(R.lam, 1), 'governing slenderness λ') + k(Math.round(P.W) + ' × ' + Math.round(P.H), 'overall size (mm)') + k(R.allPass ? '<span style="color:var(--ok)">PASS</span>' : '<span style="color:var(--bad)">CHECK</span>', 'IS 800 status');
  }
  function k(v, l) { return '<div class="kpi"><div class="v">' + v + '</div><div class="l">' + esc(l) + '</div></div>'; }

  function body() {
    var b = $('#gBody'); if (!R) return;
    var warn = R.warnings.length ? '<div class="card" style="background:var(--warnbg);color:var(--warn)">⚠ ' + R.warnings.map(esc).join('<br>⚠ ') + '</div>' : '';
    if (sub === 'cad') {
      b.innerHTML = warn + '<div class="cadbar"><button data-t="select" class="small">⬚ Select</button><button data-t="measure" class="small">📏 Measure</button><button id="cadFit" class="small">⤢ Zoom extents</button><button id="cadIn" class="small">＋</button><button id="cadOut" class="small">－</button><span class="sep"></span>' +
        (mode === 'column' ? ['member', 'plate', 'lacing', 'weld', 'workline', 'hidden', 'text', 'dim'] : mode === 'gantry' ? ['member', 'plate', 'rail', 'stiff', 'weld', 'workline', 'hidden', 'text', 'dim'] : ['chord', 'lacing', 'gusset', 'weld', 'workline', 'node', 'text', 'dim', 'hidden', 'grid']).map(function (l) { return '<label class="chip"><input type="checkbox" data-l="' + l + '"' + (layers[l] === false ? '' : ' checked') + '>' + l + '</label>'; }).join('') +
        '<span style="flex:1"></span><span id="cadXY" class="mono">X 0  Y 0</span></div><div class="cadwrap" id="cadWrap"></div><div class="cadinfo" id="cadInfo">Click a member to see its properties · wheel = zoom · drag = pan · Measure snaps to nodes & corners</div>';
      var c = MOD().drw.cadSVG(R, layers); $('#cadWrap').innerHTML = c.svg; cad = { svg: $('#cadWrap svg'), vb: c.viewBox.slice(), base: c.viewBox.slice(), model: c.model, pts: [] };
      bindCad();
      $$('.cadbar [data-t]').forEach(function (x) { x.classList.toggle('primary', x.getAttribute('data-t') === tool); x.onclick = function () { tool = x.getAttribute('data-t'); cad.pts = []; $$('.cadbar [data-t]').forEach(function (y) { y.classList.toggle('primary', y === x); }); }; });
      $$('.cadbar [data-l]').forEach(function (x) { x.onchange = function () { layers[x.getAttribute('data-l')] = x.checked; var g = cad.svg.querySelector('[data-lyr="' + x.getAttribute('data-l') + '"]'); if (g) g.classList.toggle('lyr-hidden', !x.checked); }; });
      $('#cadFit').onclick = function () { cad.vb = cad.base.slice(); applyVB(); };
      $('#cadIn').onclick = function () { zoomAt(cad.vb[0] + cad.vb[2] / 2, cad.vb[1] + cad.vb[3] / 2, 1 / 1.4); };
      $('#cadOut').onclick = function () { zoomAt(cad.vb[0] + cad.vb[2] / 2, cad.vb[1] + cad.vb[3] / 2, 1.4); };
    } else if (sub === '3d') {
      b.innerHTML = warn + '<div class="cadbar"><button class="small" data-p="iso">Isometric</button><button class="small" data-p="front">Front</button><button class="small" data-p="top">Top</button><button class="small" data-p="side">End</button><span class="muted small">left-drag orbit · right/shift-drag pan · wheel zoom</span></div><canvas id="g3d" class="c3d"></canvas>';
      view3d = new View3D($('#g3d'), MOD().drw.segments3d(R), { label: inp.mark + ' – ' + (mode === 'column' ? Column.TYPES[inp.type] + ', L ' + inp.L + ' mm' : mode === 'gantry' ? 'gantry girder ' + inp.I + ' + ' + inp.C + ', span ' + inp.L + ' mm' : (inp.type === 'BOX' ? 'box' : 'lattice') + ' girder ' + inp.L + ' mm') });
      $$('[data-p]').forEach(function (x) { x.onclick = function () { view3d.preset(x.getAttribute('data-p')); }; });
    } else if (sub === 'res' && mode !== 'girder') {
      b.innerHTML = warn + R.stages.map(function (st) {
        return '<div class="card"><h3>Stage ' + st.n + ' – ' + esc(st.title) + ' <span class="muted small">' + esc(st.clause) + '</span> ' + (st.checks ? (st.util <= 1 ? '<span class="pill ok">OK ' + fx(st.util) + '</span>' : '<span class="pill bad">FAIL ' + fx(st.util) + '</span>') : '') + '</h3><table>' +
          st.rows.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td class="num">' + esc(r[1]) + '</td></tr>'; }).join('') +
          (st.checks || []).map(function (c) { return '<tr><td>✓ ' + esc(c.name) + ' <span class="muted small">' + esc(c.clause) + '</span></td><td>' + ubar(c.ratio) + '</td></tr>'; }).join('') + '</table></div>';
      }).join('');
    } else if (sub === 'weld' && mode !== 'girder') {
      var st7 = R.stages.filter(function (s2) { return mode === 'gantry' ? s2.n === 8 || s2.n === 6 : s2.n === 7 || s2.n === 8 || s2.n === 6; });
      b.innerHTML = warn + (st7.length ? st7.map(function (st) { return '<div class="card"><h3>' + esc(st.title) + ' <span class="muted small">' + esc(st.clause) + '</span></h3><table>' + st.rows.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td class="num">' + esc(r[1]) + '</td></tr>'; }).join('') + '</table></div>'; }).join('') : '<div class="card">Single rolled section – no lacing / batten welds. Column-to-base-plate weld: 6 mm fillet all round (ends milled for bearing).</div>');
    } else if (sub === 'res') {
      var h = warn + '<div class="card"><h3>Member groups (IS 800:2007)</h3><table><tr><th>Group</th><th>Section</th><th>Governing member</th><th>Forces</th><th style="min-width:150px">Utilisation</th><th></th></tr>';
      R.groups.forEach(function (x, i) {
        var f = x.w.res.forces || {};
        h += '<tr><td><b>' + esc(x.label) + '</b></td><td>' + esc(x.sec.name) + '</td><td>' + esc(x.w.mark || x.id) + ' (L ' + fx(x.w.L, 0) + ' mm)</td><td class="small">' + (f.N !== undefined ? 'N ' + fx(f.N, 1) + ' kN, M ' + fx(f.Mz || f.My, 2) + ' kNm' : 'C ' + fx(f.C, 1) + ' / T ' + fx(f.T, 1) + ' kN per plane') + '</td><td>' + ubar(x.util) + '</td><td><button class="small" data-c="' + i + '">Checks</button></td></tr>';
      });
      h += '</table><div id="gChecks"></div></div>';
      h += '<div class="card"><h3>All members</h3><div class="tablewrap"><table><tr><th>#</th><th>Mark</th><th>Role</th><th>Section</th><th class="num">L wp (mm)</th><th class="num">N (kN)</th><th class="num">M (kNm)</th><th class="num">Cut (mm)</th><th>Util</th></tr>' +
        R.members.map(function (x, i) { return '<tr><td>' + (i + 1) + '</td><td>' + esc(x.mark || (x.role === 'TC' ? 'TC1' : x.role === 'BC' ? 'BC1' : '')) + '</td><td>' + x.role + '</td><td>' + esc(x.sec.name) + '</td><td class="num">' + fx(x.L, 0) + '</td><td class="num">' + fx(x.N, 1) + '</td><td class="num">' + fx(x.M, 2) + '</td><td class="num">' + (x.cut || '–') + '</td><td>' + ubar(x.res.util) + '</td></tr>'; }).join('') + '</table></div></div>';
      h += '<div class="card"><h3>Load summary</h3><table><tr><td>Self-weight (chords + lacing + 10 %)</td><td class="num">' + fx(R.loads.sw, 3) + ' kN/m</td></tr><tr><td>Total service load</td><td class="num">' + fx(R.loads.total, 1) + ' kN</td></tr><tr><td>Total factored load</td><td class="num">' + fx(R.loads.factored, 1) + ' kN</td></tr><tr><td>Mid-span moment: truss (chord force × D) / beam wL²/8</td><td class="num">' + fx(R.loads.Mmax, 1) + ' / ' + fx(R.loads.Mbeam, 1) + ' kNm</td></tr></table></div>';
      b.innerHTML = h;
      $$('[data-c]').forEach(function (x) { x.onclick = function () { var gr = R.groups[+x.getAttribute('data-c')]; $('#gChecks').innerHTML = '<h4>' + esc(gr.label) + ' – ' + esc(gr.sec.name) + '</h4><table><tr><th>Check</th><th>Clause</th><th class="num">Demand</th><th class="num">Capacity</th><th>Unit</th><th>Ratio</th><th>Note</th></tr>' + gr.w.res.checks.map(function (c) { return '<tr><td>' + esc(c.name) + '</td><td>' + esc(c.clause) + '</td><td class="num">' + (c.demand === null ? '' : fx(c.demand)) + '</td><td class="num">' + (c.capacity === null ? '' : fx(c.capacity)) + '</td><td>' + esc(c.unit) + '</td><td>' + ubar(c.ratio) + '</td><td class="small muted">' + esc(c.note) + '</td></tr>'; }).join('') + '</table>'; }; });
    } else if (sub === 'weld') {
      var w = warn + '<div class="card"><h3>Weld design – balanced fillet welds for angles (IS 800 cl 10.5.7)</h3><p class="small muted">fwd = fu / (√3 × γmw) = 410 / (1.732 × 1.25) = 189.4 MPa · throat = 0.7 s · weld lengths include 2s end returns · heel/toe split about the angle centroid so the weld group is balanced.</p><table><tr><th>Mark</th><th>Member</th><th class="num">Force / angle (kN)</th><th class="num">Fillet s (mm)</th><th class="num">Lw req (mm)</th><th class="num">Heel run</th><th class="num">Toe run</th><th class="num">Overlap available</th><th>Fits</th><th class="num">Weld ends</th></tr>';
      var seen = {};
      R.members.forEach(function (x) { if (!x.weld || seen[x.mark]) return; seen[x.mark] = 1; var q = x.weld; w += '<tr><td><b>' + esc(x.mark) + '</b></td><td>' + esc(x.sec.name) + '</td><td class="num">' + fx(q.F, 1) + '</td><td class="num">' + q.s + '</td><td class="num">' + fx(q.Lw, 0) + '</td><td class="num">' + q.heel + '</td><td class="num">' + q.toe + '</td><td class="num">' + q.overlap + '</td><td>' + (q.fits ? '<span class="pill ok">direct OK</span>' : '<span class="pill warn">gusset</span>') + '</td><td class="num">' + (R.welds.filter(function (y) { return y.mark === x.mark; })[0] || {}).ends + '</td></tr>'; });
      w += '</table></div>';
      if (R.useGusset) {
        w += '<div class="card"><h3>Gusset plates (auto-designed)</h3><table><tr><th>Mark</th><th>Location</th><th class="num">Size L × H (mm)</th><th class="num">t (mm)</th><th class="num">Qty</th><th class="num">F max (kN)</th><th>Gusset → chord weld</th></tr>' +
          R.gussetMarks.map(function (m) { var g = m.gs; return '<tr><td><b>' + m.mark + '</b></td><td>' + (g.top ? 'Top' : 'Bottom') + ' chord</td><td class="num">' + g.L + ' × ' + g.H + '</td><td class="num">' + g.t + '</td><td class="num">' + m.qty + '</td><td class="num">' + fx(g.Fmax, 1) + '</td><td>' + g.chordWeld.s + ' mm both sides, need ' + g.chordWeld.need + ' ≤ ' + g.chordWeld.avail + ' mm ' + (g.chordWeld.ok ? '<span class="pill ok">OK</span>' : '<span class="pill bad">FAIL</span>') + '</td></tr>'; }).join('') + '</table><p class="small muted">Thickness = max(lacing t + 2, 8 mm, F·γm0 / (Whitmore width × fy)); outline = envelope of the weld zones of all members at the node.</p></div>';
      }
      w += '<div class="card"><h3>Weld totals</h3><table><tr><th>Fillet</th><th class="num">Length (m)</th><th class="num">Weld metal (kg)</th></tr>' + R.weldTotals.map(function (x) { return '<tr><td>' + x.s + ' mm</td><td class="num">' + fx(x.m, 2) + '</td><td class="num">' + fx(x.kg, 2) + '</td></tr>'; }).join('') + '<tr><th>Electrodes (approx. × 1.6)</th><th></th><th class="num">' + fx(R.summary.electrodesKg, 1) + ' kg</th></tr></table></div>';
      b.innerHTML = w;
    } else if (sub === 'bom') {
      var t = warn + '<div class="card"><button id="gCsv">⬇ BOM (CSV)</button></div><div class="card"><h3>Bill of materials – ' + esc(inp.mark) + ' (No. off ' + inp.qty + ')</h3><table><tr><th>Mark</th><th>Description</th><th>Profile</th><th class="num">Qty</th><th class="num">L (mm)</th><th class="num">B (mm)</th><th class="num">kg each</th><th class="num">kg / girder</th><th class="num">kg total</th></tr>' +
        R.bom.map(function (x) { return '<tr><td><b>' + esc(x.mark) + '</b></td><td>' + esc(x.desc) + '</td><td>' + esc(x.profile) + '</td><td class="num">' + x.qty + '</td><td class="num">' + x.L + '</td><td class="num">' + (x.B || '') + '</td><td class="num">' + fx(x.unit, 2) + '</td><td class="num">' + fx(x.wt, 1) + '</td><td class="num">' + fx(x.wt * inp.qty, 1) + '</td></tr>'; }).join('') +
        '<tr><th colspan="7">Total steel</th><th class="num">' + fx(R.summary.steel, 1) + '</th><th class="num">' + fx(R.summary.total, 1) + '</th></tr></table><p class="small muted">Painting area ' + fx(R.summary.paint, 2) + ' m² per girder. Weld metal ' + fx(R.summary.weldMetal, 2) + ' kg.</p></div>';
      b.innerHTML = t;
      $('#gCsv').onclick = function () { var rows = [['Mark', 'Description', 'Profile', 'Qty', 'L mm', 'B mm', 'kg each', 'kg/girder', 'kg total']].concat(R.bom.map(function (x) { return [x.mark, x.desc, x.profile, x.qty, x.L, x.B || '', fx(x.unit, 2), fx(x.wt, 1), fx(x.wt * inp.qty, 1)]; })); dl(inp.mark + '_BOM.csv', rows.map(function (r) { return r.map(function (c) { c = String(c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\n'), 'text/csv'); };
    } else if (sub === 'dwg') {
      b.innerHTML = '<div class="viewer"><div class="bar"><button class="small" id="gdPrev">◀</button><b id="gdName"></b><button class="small" id="gdNext">▶</button><span class="dimhint">✎ click an underlined dimension to change it</span><span style="flex:1"></span><button class="small primary" id="gdPdf">⬇ PDF</button><button class="small" id="gdSvg">⬇ SVG</button><button class="small" id="gdDxf">⬇ DXF</button><button class="small" id="gdDxfAll">⬇ DXF (all)</button><button class="small primary" id="gdIfc" title="IFC4 BIM model">⬇ IFC (BIM)</button><button class="small primary" id="gdPrint">🖨 Print / PDF (A3)</button></div><div id="gdView"></div></div><div class="sheetlist">' +
        SH.map(function (s, i) { return '<div class="thumb" data-gs="' + i + '">' + s.svg() + '<div class="cap"><b>' + esc(s.no) + '</b><span class="muted">' + esc(s.title) + '</span></div></div>'; }).join('') + '</div>';
      function show() { $('#gdView').innerHTML = SH[cur].svg(); $('#gdName').textContent = SH[cur].no + ' – ' + SH[cur].title + ' (' + (cur + 1) + '/' + SH.length + ')'; }
      show();
      if (Drawings.editable) Drawings.editable($('#gdView'), dimChange);
      $('#gdPrev').onclick = function () { cur = (cur + SH.length - 1) % SH.length; show(); };
      $('#gdNext').onclick = function () { cur = (cur + 1) % SH.length; show(); };
      $('#gdPdf').onclick = function () { PDFExport.download(SH, (inp.mark || mode) + '_drawings.pdf', inp.title + ' ' + inp.mark); };
      $('#gdSvg').onclick = function () { dl(SH[cur].no + '.svg', SH[cur].svg({ width: '420mm', height: '297mm' }), 'image/svg+xml'); };
      $('#gdDxf').onclick = function () { dl(SH[cur].no + '.dxf', SH[cur].dxf(), 'application/dxf'); };
      $('#gdIfc').onclick = function () { try { var f = IFC.fromMember(mode, R, inp); dl(f.fileName, f.text, 'application/x-step'); } catch (e) { alert('IFC export failed: ' + e.message); } };
      $('#gdDxfAll').onclick = function () { dl(inp.mark + '_drawings.dxf', Drawings.dxfAll(SH), 'application/dxf'); };
      $('#gdPrint').onclick = function () { $('#printArea').innerHTML = SH.map(function (s) { return '<div class="psheet">' + s.svg({ width: '420mm', height: '296mm' }) + '</div>'; }).join(''); setTimeout(function () { window.print(); }, 50); };
      $$('[data-gs]').forEach(function (x) { x.onclick = function () { cur = +x.getAttribute('data-gs'); show(); }; });
    }
  }

  /* ---------------- CAD interaction ---------------- */
  function applyVB() { cad.svg.setAttribute('viewBox', cad.vb.join(' ')); }
  function toModel(e) { var p = cad.svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; var q = p.matrixTransform(cad.svg.getScreenCTM().inverse()); return [q.x, q.y]; }
  function zoomAt(x, y, f) { cad.vb = [x - (x - cad.vb[0]) * f, y - (y - cad.vb[1]) * f, cad.vb[2] * f, cad.vb[3] * f]; applyVB(); }
  function snap(pt) {
    var best = null, tol = cad.vb[2] / 60;
    cad.model.snaps.forEach(function (s) { var d = Math.hypot(s[0] - pt[0], -s[1] - pt[1]); if (d < tol && (!best || d < best.d)) best = { d: d, p: [s[0], -s[1]] }; });
    return best ? best.p : pt;
  }
  function bindCad() {
    var svg = cad.svg, drag = null, moved = false;
    svg.addEventListener('wheel', function (e) { e.preventDefault(); var p = toModel(e); zoomAt(p[0], p[1], e.deltaY < 0 ? 1 / 1.2 : 1.2); }, { passive: false });
    svg.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, vb: cad.vb.slice() }; moved = false; });
    svg.addEventListener('pointermove', function (e) {
      var p = toModel(e); $('#cadXY').textContent = 'X ' + Math.round(p[0]) + '   Y ' + Math.round(-p[1]) + ' mm';
      if (drag) {
        var dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
        if (moved) { var s = cad.vb[2] / svg.clientWidth; cad.vb[0] = drag.vb[0] - dx * s * (drag.vb[2] / cad.vb[2]); cad.vb[1] = drag.vb[1] - dy * s * (drag.vb[2] / cad.vb[2]); applyVB(); }
      }
      if (tool === 'measure' && cad.pts.length === 1) drawMeasure(cad.pts[0], snap(p), true);
    });
    svg.addEventListener('pointerup', function (e) {
      var wasDrag = moved; drag = null; if (wasDrag) return;
      var p = toModel(e);
      if (tool === 'measure') {
        var sp = snap(p); cad.pts.push(sp);
        if (cad.pts.length === 2) { drawMeasure(cad.pts[0], cad.pts[1], false); cad.pts = []; }
        return;
      }
      var t = e.target, info = '';
      if (t.hasAttribute && t.hasAttribute('data-info')) { info = esc(t.getAttribute('data-info')); $$('#cadWrap .ent').forEach(function (z) { z.classList.remove('sel'); }); t.classList.add('sel'); }
      else if (t.hasAttribute && t.hasAttribute('data-mi')) {
        var x = R.members[+t.getAttribute('data-mi')], q = x.weld || {};
        info = '<b>' + esc(x.mark) + '</b> · ' + esc(x.sec.name) + ' · ' + x.role + ' · work-point length ' + fx(x.L, 0) + ' mm · cut length <b>' + x.cut + ' mm</b> · angle ' + fx(x.res.angle, 1) + '° · force N = ' + fx(x.N, 1) + ' kN (per plane ' + fx(x.N / R.summary.planes, 1) + ') · utilisation <b>' + fx(x.res.util) + '</b> · weld ' + q.s + ' mm: heel ' + q.heel + ' / toe ' + q.toe + ' mm';
        $$('#cadWrap .ent').forEach(function (z) { z.classList.remove('sel'); }); t.classList.add('sel');
      } else if (t.hasAttribute && t.hasAttribute('data-gp')) {
        var gm = R.gussetMarks.filter(function (m) { return m.mark === t.getAttribute('data-gp'); })[0];
        info = '<b>' + gm.mark + '</b> · gusset PL ' + gm.gs.t + ' × ' + gm.gs.L + ' × ' + gm.gs.H + ' · qty ' + gm.qty + ' · weld to chord ' + gm.gs.chordWeld.s + ' mm both sides';
      } else if (t.hasAttribute && t.hasAttribute('data-ch')) {
        var mk = t.getAttribute('data-ch'), sec = Sections.get(mk === 'TC1' ? inp.topChord : inp.botChord), gr = R.groups.filter(function (g) { return g.id === (mk === 'TC1' ? 'TC' : 'BC'); })[0];
        info = '<b>' + mk + '</b> · ' + esc(sec.name) + ' · length ' + inp.L + ' mm · ' + fx(sec.w, 1) + ' kg/m · max utilisation ' + fx(gr.util) + ' (governing panel N = ' + fx(gr.w.N, 1) + ' kN)';
      }
      if (info) $('#cadInfo').innerHTML = info;
    });
  }
  function drawMeasure(a, b, temp) {
    var ov = cad.svg.querySelector('#cadOverlay'), d = Math.hypot(b[0] - a[0], b[1] - a[1]), th = cad.vb[2] / 90;
    var dx = Math.abs(b[0] - a[0]), dy = Math.abs(b[1] - a[1]), ang = Math.atan2(dy, dx) * 180 / Math.PI;
    var html = '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="#00e5ff" stroke-width="' + (th / 6) + '" stroke-dasharray="' + th / 2 + ' ' + th / 4 + '"/>' +
      '<circle cx="' + a[0] + '" cy="' + a[1] + '" r="' + th / 3 + '" fill="#00e5ff"/><circle cx="' + b[0] + '" cy="' + b[1] + '" r="' + th / 3 + '" fill="#00e5ff"/>' +
      '<text x="' + (a[0] + b[0]) / 2 + '" y="' + ((a[1] + b[1]) / 2 - th / 2) + '" font-size="' + th + '" fill="#00e5ff" text-anchor="middle" stroke="#10151d" stroke-width="' + th / 6 + '" paint-order="stroke">' + Math.round(d) + ' mm</text>';
    if (temp) { var t = ov.querySelector('.tmp'); if (!t) { t = document.createElementNS('http://www.w3.org/2000/svg', 'g'); t.setAttribute('class', 'tmp'); ov.appendChild(t); } t.innerHTML = html; }
    else { var tt = ov.querySelector('.tmp'); if (tt) tt.remove(); var gg = document.createElementNS('http://www.w3.org/2000/svg', 'g'); gg.innerHTML = html; ov.appendChild(gg); $('#cadInfo').innerHTML = '📏 Distance <b>' + Math.round(d) + ' mm</b> · ΔX ' + Math.round(dx) + ' · ΔY ' + Math.round(dy) + ' · angle ' + ang.toFixed(1) + '°'; }
  }
  function dl(name, text, type) { var bl = new Blob([text], { type: type }), a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 300); }

  window.GirderUI = { init: function () { render(); run(); }, LIB: LIB,
    pick: function (cat, i) { libCat = cat; render(); var c = document.querySelector('#tab-girder [data-lib="' + cat + '|' + i + '"]'); if (c) c.click(); }, snapshot: function () { if (!R) { try { R = MOD().eng.run(inp); SH = MOD().drw.sheets(R); } catch (e) { } } return { mode: mode, inp: inp, R: R, SH: SH, state: { mode: mode, g: gInp, c: cInp, y: yInp } }; }, refresh: function () { if ($('#tab-girder') && $('#tab-girder').innerHTML) run(); } };
})();
