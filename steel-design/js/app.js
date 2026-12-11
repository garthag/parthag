/* UI controller */
(function () {
  'use strict';
  var KEY = 'is-steel-designer-v1';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fx(x, d) { if (x === null || x === undefined || isNaN(x)) return '–'; return Number(x).toFixed(d === undefined ? 2 : d); }
  function kg(x) { return Math.round(x).toLocaleString('en-IN'); }
  function t(x) { return (x / 1000).toFixed(2); }

  var CITIES = {
    '': null, 'Mumbai': [44, 'III'], 'Delhi': [47, 'IV'], 'Chennai': [50, 'III'], 'Kolkata': [50, 'III'], 'Bengaluru': [33, 'II'],
    'Hyderabad': [44, 'II'], 'Ahmedabad': [39, 'III'], 'Pune': [39, 'III'], 'Jaipur': [47, 'II'], 'Lucknow': [47, 'III'],
    'Patna': [47, 'IV'], 'Bhubaneswar': [50, 'III'], 'Guwahati': [50, 'V'], 'Nagpur': [44, 'II'], 'Surat': [44, 'III'],
    'Visakhapatnam': [50, 'II'], 'Kochi': [39, 'III'], 'Chandigarh': [47, 'IV'], 'Coimbatore': [39, 'III'], 'Raipur': [39, 'II']
  };

  var FIELDS = [
    { sec: 'Project', items: [
      ['projectName', 'Name of the project', 'text'], ['client', 'Client', 'text'], ['location', 'Location / site', 'text'],
      ['jobNo', 'Job no.', 'text'], ['drawingPrefix', 'Drawing no. prefix', 'text'],
      ['designer', 'Designed / drawn by', 'text'], ['checker', 'Checked by', 'text'], ['approver', 'Approved by', 'text']] },
    { sec: 'Frame geometry', items: [
      ['eaveHeight', 'Eave height (top of column)', 'num', 'm'], ['slopeRatio', 'Roof slope 1 : n  (n =)', 'num', '', '1:10 ≈ 5.7°'],
      ['baySpacing', 'Target bay spacing', 'num', 'm', 'Frames are spaced equally to suit the length'],
      ['baseType', 'Column base', 'sel', '', '', [['pinned', 'Pinned'], ['fixed', 'Fixed (moment)']]],
      ['haunch', 'Eave haunch', 'sel', '', 'Haunch length ≈ span/10', [['true', 'Yes'], ['false', 'No']]],
      ['purlinSpacing', 'Max purlin spacing (along slope)', 'num', 'm'], ['girtSpacing', 'Max girt spacing', 'num', 'm'],
      ['brickWall', 'Brick dado wall height', 'num', 'm'], ['gableColSpacing', 'Target gable-column spacing', 'num', 'm'],
      ['flyBraceEvery', 'Fly brace at every n-th purlin', 'num', ''], ['colRestraint', 'Column out-of-plane restraint spacing', 'num', 'm', '0 = auto (2 × girt spacing)']] },
    { sec: 'Material (IS 2062 / IS 1367)', items: [
      ['grade', 'Structural steel grade', 'sel', '', '', [['E250', 'E250 (fy 250)'], ['E300', 'E300'], ['E350', 'E350 (fy 350)'], ['E410', 'E410'], ['E450', 'E450']]],
      ['boltGrade', 'Moment-connection bolts', 'sel', '', '', [['8.8', 'Gr 8.8'], ['10.9', 'Gr 10.9'], ['4.6', 'Gr 4.6']]],
      ['anchorGrade', 'Anchor bolts', 'sel', '', '', [['4.6', 'Gr 4.6'], ['8.8', 'Gr 8.8']]],
      ['fck', 'Pedestal / footing concrete', 'sel', '', '', [['20', 'M20'], ['25', 'M25'], ['30', 'M30'], ['35', 'M35']]],
      ['sbc', 'Safe bearing capacity of soil', 'num', 'kN/m²', 'From soil report (IS 1904 / IS 6403)'], ['foundDepth', 'Founding depth below GL', 'num', 'm']] },
    { sec: 'Dead, imposed & snow (IS 875 Parts 1, 2, 4)', items: [
      ['roofSheetDL', 'Roof sheeting', 'num', 'kN/m²'], ['purlinDL', 'Purlins + sag rods (frame load)', 'num', 'kN/m²'],
      ['collateralDL', 'Collateral (services, lights)', 'num', 'kN/m²'], ['wallCladDL', 'Wall cladding + girts', 'num', 'kN/m²'],
      ['roofLL', 'Roof imposed load', 'num', 'kN/m²', '0 = auto per IS 875-2 Table 2'], ['snowS0', 'Ground snow load s0', 'num', 'kN/m²', '0 if no snow']] },
    { sec: 'EOT crane (IS 875-2 cl 6.3, IS 800 Table 4)', items: [
      ['craneCap', 'Crane capacity', 'num', 't', '0 = no crane. Two gantry lines, one crane per bay'],
      ['craneRail', 'Rail / bracket level', 'num', 'm', '0 = auto (eave − 1.5 m)'],
      ['craneEcc', 'Bracket eccentricity from column centre', 'num', 'm'],
      ['craneWheelBase', 'Crane wheel base', 'num', 'm'], ['craneHookApp', 'Minimum hook approach', 'num', 'm']] },
    { sec: 'Wind (IS 875 Part 3:2015)', items: [
      ['Vb', 'Basic wind speed Vb', 'sel', 'm/s', 'IS 875-3 Annex A', [['33', '33'], ['39', '39'], ['44', '44'], ['47', '47'], ['50', '50'], ['55', '55']]],
      ['terrain', 'Terrain category', 'sel', '', '', [['1', '1 – open sea/flat'], ['2', '2 – open, scattered'], ['3', '3 – suburban'], ['4', '4 – city centre']]],
      ['k1', 'k1 risk coefficient', 'num', '', '1.0 general (50 yr)'], ['k3', 'k3 topography', 'num', ''], ['k4', 'k4 importance (cyclonic)', 'num', '', '1.0 / 1.15 / 1.30'],
      ['permeability', 'Wall openings (Cpi)', 'sel', '', '', [['low', '< 5 % (±0.2)'], ['medium', '5–20 % (±0.5)'], ['high', '> 20 % (±0.7)']]]] },
    { sec: 'Earthquake (IS 1893 Part 1:2016)', items: [
      ['seismicZone', 'Seismic zone', 'sel', '', '', [['II', 'II (Z 0.10)'], ['III', 'III (Z 0.16)'], ['IV', 'IV (Z 0.24)'], ['V', 'V (Z 0.36)']]],
      ['soilType', 'Soil type', 'sel', '', '', [['I', 'I – rock / hard'], ['II', 'II – medium'], ['III', 'III – soft']]],
      ['importance', 'Importance factor I', 'sel', '', '', [['1', '1.0'], ['1.2', '1.2'], ['1.5', '1.5']]],
      ['R', 'Response reduction R', 'sel', '', 'SMRF needs IS 18168 detailing', [['3', '3 – OMRF'], ['5', '5 – SMRF']]]] },
    { sec: 'Design options', items: [
      ['targetUtil', 'Max utilisation ratio allowed', 'num', '', '1.00 = full IS 800 capacity'],
      ['cladding', 'Cladding type (deflection limits)', 'sel', '', 'IS 800 Table 6', [['elastic', 'Metal sheeting (elastic)'], ['brittle', 'Brittle cladding']]],
      ['purlinContinuity', 'Purlin / girt system', 'sel', '', '', [['simple', 'Simple span (cleat bolted)'], ['continuous', 'Lapped continuous']]],
      ['sagRods', 'Sag-rod lines per bay', 'sel', '', '', [['1', '1'], ['2', '2']]],
      ['respectStock', 'Use only sections with enough stock qty', 'sel', '', 'Uses the quantities entered in Steel stock', [['false', 'No'], ['true', 'Yes']]],
      ['stockLength', 'Mill / stock bar length', 'num', 'm', 'For cutting plan'], ['wastagePct', 'Fabrication wastage allowance', 'num', '%']] }
  ];

  var USES = {
    industrial: { name: 'Industrial shed / factory', set: { collateralDL: 0.15, importance: 1, permeability: 'medium' }, ico: 'M10 60 L10 30 L40 15 L70 30 L70 60 Z M22 60 L22 42 L34 42 L34 60 M48 38 h12 v8 h-12z M60 15 v-8 h5 v12' },
    warehouse: { name: 'Warehouse / godown', set: { collateralDL: 0.10, importance: 1, permeability: 'medium' }, ico: 'M8 60 L8 32 L40 14 L72 32 L72 60 Z M20 60 V40 H60 V60 M20 47 H60 M20 53 H60' },
    workshop: { name: 'Workshop / heavy industry', set: { collateralDL: 0.25, importance: 1, permeability: 'high' }, ico: 'M8 60 V30 L28 22 V30 L48 22 V30 L72 20 V60 Z M18 60 V44 H30 V60 M44 46 h18 v8 h-18z' },
    cold: { name: 'Cold storage / closed shed', set: { collateralDL: 0.20, importance: 1.2, permeability: 'low' }, ico: 'M10 60 V30 L40 16 L70 30 V60 Z M30 38 L50 52 M50 38 L30 52 M40 34 V56' },
    hangar: { name: 'Hangar / open shed', set: { collateralDL: 0.10, importance: 1, permeability: 'high' }, ico: 'M6 60 Q40 6 74 60 Z M20 60 V48 H60 V60' }
  };
  var SYSTEMS = {
    PORTAL: { name: 'Portal frame (hot-rolled)', ico: 'M10 62 V28 L40 14 L70 28 V62 M14 62 V31 L40 19 L66 31 V62' },
    PEB: { name: 'PEB – tapered built-up', ico: 'M8 62 L12 28 L40 14 L68 28 L72 62 M16 62 L18 33 L40 22 L62 33 L64 62' },
    TRUSS: { name: 'Roof truss on columns', ico: 'M10 62 V30 M70 62 V30 M10 30 L40 14 L70 30 Z M25 30 L25 22 M40 30 V14 M55 30 V22 M25 22 L40 30 L55 22' }
  };
  var TRUSSES = {
    PRATT: { name: 'Pratt', ico: 'M6 50 L40 22 L74 50 Z M17 50 V41 M28 50 V32 M40 50 V22 M52 50 V32 M63 50 V41 M17 41 L28 50 M28 32 L40 50 M52 32 L40 50 M63 41 L52 50' },
    HOWE: { name: 'Howe', ico: 'M6 50 L40 22 L74 50 Z M17 50 V41 M28 50 V32 M40 50 V22 M52 50 V32 M63 50 V41 M17 50 L28 32 M28 50 L40 22 M52 50 L40 22 M63 50 L52 32' },
    FINK: { name: 'Fink (W)', ico: 'M6 50 L40 22 L74 50 Z M29 50 L23 36 M29 50 L40 22 M51 50 L40 22 M51 50 L57 36' },
    FAN: { name: 'Fan', ico: 'M6 50 L40 22 L74 50 Z M29 50 L17 41 M29 50 L28 32 M29 50 L40 22 M51 50 L63 41 M51 50 L52 32 M51 50 L40 22' },
    WARREN: { name: 'Warren', ico: 'M6 50 L40 22 L74 50 Z M12 50 L17 41 L23 50 L28 32 L34 50 L40 22 L46 50 L52 32 L57 50 L63 41 L68 50' },
    PARALLEL: { name: 'Parallel chord', ico: 'M6 30 L40 24 L74 30 M6 48 L40 42 L74 48 M6 30 V48 M17 28 V46 M28 26 V44 M40 24 V42 M52 26 V44 M63 28 V46 M74 30 V48 M6 30 L17 46 M17 28 L28 44 M28 26 L40 42 M74 30 L63 46 M63 28 L52 44 M52 26 L40 42' }
  };
  function gal(key, defs, cur) {
    return '<div class="gallery">' + Object.keys(defs).map(function (k) { return '<div class="gcard' + (String(cur) === k ? ' on' : '') + '" data-gal="' + key + '|' + k + '"><svg viewBox="0 0 80 70"><path d="' + defs[k].ico + '" fill="none" stroke="#0b5cad" stroke-width="2.2" stroke-linejoin="round"/></svg><b>' + esc(defs[k].name) + '</b></div>'; }).join('') + '</div>';
  }
  function galleries() {
    var h = '<div class="card"><h3>Building use</h3>' + gal('use', USES, state.inp.use) + '</div>';
    h += '<div class="card"><h3>Structural system</h3>' + gal('system', SYSTEMS, state.inp.system) + '</div>';
    if (state.inp.system === 'TRUSS') h += '<div class="card"><h3>Type of truss</h3>' + gal('trussType', TRUSSES, state.inp.trussType) +
      '<div class="row3" style="margin-top:10px">' + fieldHtml(['kneeBrace', 'Knee braces', 'sel', '', 'Portal action column–truss', [['true', 'Yes'], ['false', 'No']]]) + fieldHtml(['trussConn', 'Truss joints', 'sel', '', '', [['bolted', 'Bolted (gusset)'], ['welded', 'Welded (gusset)']]]) + fieldHtml(['bcRestraint', 'Bottom-chord tie spacing', 'num', 'm', '0 = span/3']) + '</div></div>';
    if (state.inp.system === 'PEB') h += '<div class="card"><h3>PEB options</h3><div class="row3">' + fieldHtml(['pebTaper', 'Rafter taper length / slope length', 'num', '', 'typ. 0.3–0.4']) + fieldHtml(['baseType', 'Column base', 'sel', '', 'pinned → tapered column', [['pinned', 'Pinned'], ['fixed', 'Fixed']]]) + '</div></div>';
    return h;
  }
  var state = load();
  function defaults() { var d = JSON.parse(JSON.stringify(Engine.DEFAULTS)); d.city = ''; return { inp: d, stock: { items: {}, families: {} }, override: {} }; }
  function load() {
    try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && s.inp) { var d = defaults(); Object.keys(d.inp).forEach(function (k) { if (s.inp[k] === undefined) s.inp[k] = d.inp[k]; }); s.stock = s.stock || d.stock; s.override = s.override || {}; return s; } } catch (e) { }
    return defaults();
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ inp: state.inp, stock: state.stock, override: state.override })); } catch (e) { } }
  function inputs() {
    var o = {};
    Object.keys(state.inp).forEach(function (k) {
      var v = state.inp[k], d = Engine.DEFAULTS[k];
      if (typeof d === 'number') o[k] = parseFloat(v);
      else if (typeof d === 'boolean') o[k] = v === true || v === 'true';
      else o[k] = v;
      if (typeof d === 'number' && isNaN(o[k])) o[k] = d;
    });
    return o;
  }

  var CKEY0 = 'is-steel-company';
  var FDN = null;
  var R = null, DET = null, SHEETS = [], curSheet = 0, curCombo = 0, curKind = 'BMD', openGroup = null;

  function status(msg, kind) {
    $('#status').innerHTML = msg ? '<div class="bar" style="background:' + (kind === 'bad' ? 'var(--badbg);color:var(--bad)' : kind === 'warn' ? 'var(--warnbg);color:var(--warn)' : 'var(--okbg);color:var(--ok)') + '">' + msg + '</div>' : '';
  }

  function run() {
    var t0 = performance.now();
    try {
      var inp = inputs();
      if (!(inp.length > 0 && inp.width > 0)) { status('Enter the building length and width.', 'warn'); return; }
      if (inp.width > 60 || inp.width < 4) status('Span ' + inp.width + ' m is outside the usual 4–60 m range for single-span portal frames.', 'warn');
      R = Engine.run(inp, state.stock, state.override);
      DET = Detailing.detail(R, state.stock);
      SHEETS = Drawings.all(R, DET);
      try { FDN = Foundation.forBuilding(R, DET); SHEETS.push(Foundation.sheet(FDN)); } catch (fe) { FDN = null; console.warn(fe); }
      if (curSheet >= SHEETS.length) curSheet = 0;
      var ms = Math.round(performance.now() - t0);
      var msg = (R.allPass ? '✔ All members and connections pass IS 800 checks.' : '✖ Some members fail – see Design tab.') +
        ' Total steel ' + t(DET.bom.summary.netWt) + ' t (' + fx(DET.bom.summary.perM2, 1) + ' kg/m²). ' +
        R.frameSearch.evaluated + ' frame section combinations analysed in ' + ms + ' ms.';
      var warns = R.warnings.concat(DET.notes);
      status(msg + (warns.length ? '<br>⚠ ' + warns.map(esc).join('<br>⚠ ') : ''), R.allPass && !warns.length ? 'ok' : (R.allPass ? 'warn' : 'bad'));
      $('#hdrTitle').textContent = inp.projectName || 'Design of Steel Structure';
      renderAnalysis(); renderDesign(); renderDetail(); renderBOM(); renderDrawings(); renderReport();
      if ($('#tab-model3d').classList.contains('active')) render3D(); else m3dDirty = true;
    } catch (e) {
      console.error(e); status('Error: ' + esc(e.message), 'bad');
    }
  }
  var timer = null;
  function schedule() { clearTimeout(timer); timer = setTimeout(run, 500); }

  /* ---------------- 1. Building inputs ---------------- */
  function fieldHtml(f) {
    var k = f[0], v = state.inp[k], u = f[3] ? ' <span class="muted">(' + f[3] + ')</span>' : '';
    var hint = f[4] ? '<span class="hint">' + esc(f[4]) + '</span>' : '';
    if (f[2] === 'sel') {
      return '<div class="field"><label>' + esc(f[1]) + u + '</label><select data-k="' + k + '">' + f[5].map(function (o) { return '<option value="' + o[0] + '"' + (String(v) === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>' + hint + '</div>';
    }
    if (f[2] === 'city') {
      return '<div class="field"><label>' + esc(f[1]) + '</label><select data-k="city">' + Object.keys(CITIES).map(function (c) { return '<option' + (state.inp.city === c ? ' selected' : '') + ' value="' + c + '">' + (c || '— choose —') + (CITIES[c] ? ' (Vb ' + CITIES[c][0] + ', Zone ' + CITIES[c][1] + ')' : '') + '</option>'; }).join('') + '</select><span class="hint">Verify against IS 875-3 Annex A and IS 1893 zone map</span></div>';
    }
    return '<div class="field"><label>' + esc(f[1]) + u + '</label><input data-k="' + k + '" type="' + (f[2] === 'num' ? 'number' : 'text') + '" step="any" value="' + esc(v) + '">' + hint + '</div>';
  }
  function renderInput() {
    var loc = Locations.find(state.inp.location);
    var h = '<div class="card"><h3>Basic data – the only values you must enter</h3><div class="hero hero4">' +
      '<div class="field"><label>Length of building (m) – along the ridge</label><input data-k="length" type="number" step="any" value="' + esc(state.inp.length) + '"></div>' +
      '<div class="field"><label>Width / span (m) – column c/c</label><input data-k="width" type="number" step="any" value="' + esc(state.inp.width) + '"></div>' +
      '<div class="field"><label>Eave height (m)</label><input data-k="eaveHeight" type="number" step="any" value="' + esc(state.inp.eaveHeight) + '"></div>' +
      '<div class="field"><label>Location (town / city)</label><input data-k="location" list="locList" value="' + esc(state.inp.location) + '" placeholder="e.g. Bokaro, Salem, Erode"><datalist id="locList">' + Locations.LIST.map(function (l) { return '<option value="' + esc(l.name) + '">' + esc(l.state) + '</option>'; }).join('') + '</datalist>' +
      '<div class="locinfo">' + (loc ? '<span class="pill ok">' + esc(loc.name) + ', ' + esc(loc.state) + '</span> Vb <b>' + loc.Vb + ' m/s</b> · seismic zone <b>' + loc.zone + '</b> <span class="muted">(indicative – verify IS 875-3 Fig 1 / IS 1893 Fig 1)</span>' : (state.inp.location ? '<span class="pill warn">not in list</span> set Vb & zone manually below' : '<span class="muted">Type a town to set wind speed & seismic zone automatically</span>')) + '</div></div></div>' +
      '<p class="muted small">Everything else has sensible IS-code defaults. Press <b>▶ Design</b> (or just change a value) – the app analyses the frame, designs every member to IS 800 from your available steel, then details connections, cut lengths, BOM and shop drawings.</p></div>';
    h += galleries();
    h += '<details class="adv"><summary>Advanced inputs (all have IS-code defaults)</summary><div class="grid">';
    FIELDS.forEach(function (s, i) {
      h += '<div class="card"><h3>' + esc(s.sec) + '</h3>' + s.items.map(fieldHtml).join('') + '</div>';
    });
    h += '</div></details>';
    $('#tab-input').innerHTML = h;
    $$('#tab-input [data-gal]').forEach(function (el) {
      el.addEventListener('click', function () {
        var p = el.getAttribute('data-gal').split('|'); state.inp[p[0]] = p[1];
        if (p[0] === 'system') { state.override = {}; if (p[1] === 'TRUSS' && +state.inp.slopeRatio > 6) state.inp.slopeRatio = 4; if (p[1] !== 'TRUSS' && +state.inp.slopeRatio < 6) state.inp.slopeRatio = 10; if (p[1] === 'PEB') state.inp.baseType = 'pinned'; }
        if (p[0] === 'trussType') { state.override = {}; if (p[1] === 'PARALLEL') state.inp.slopeRatio = 10; else if (+state.inp.slopeRatio > 6) state.inp.slopeRatio = 4; }
        if (p[0] === 'use') { var u = USES[p[1]]; Object.keys(u.set).forEach(function (k) { state.inp[k] = u.set[k]; }); }
        save(); renderInput(); renderStock(); run();
      });
    });
    $$('#tab-input [data-k]').forEach(function (el) {
      el.addEventListener('change', function () {
        var k = el.getAttribute('data-k');
        state.inp[k] = el.value;
        if (k === 'location') { var lc = Locations.find(el.value); if (lc) { state.inp.location = lc.name; state.inp.Vb = lc.Vb; state.inp.seismicZone = lc.zone; } renderInput(); }
        save(); schedule();
      });
    });
  }

  /* ---------------- 2. Steel stock ---------------- */
  function allGroups() { var seen = {}, out = []; Engine.groupDefs(state.inp.system, { kneeBrace: true, trussType: 'PRATT' }).forEach(function (g) { if (!seen[g.id]) { seen[g.id] = 1; out.push(g); } }); return out; }
  function renderStock() {
    var st = state.stock;
    var plates = Sections.PLATES.concat(Sections.PLATES.indexOf(4) < 0 ? [4] : []).sort(function (a, b) { return a - b; });
    var h = '<div class="card"><h3>Plates available (thickness, mm)</h3>' + plates.map(function (t) { return '<label class="chip"><input type="checkbox" data-pl="' + t + '"' + (st.plates && st.plates[t] === false ? '' : ' checked') + '>' + t + '</label>'; }).join('') + '<p class="muted small">Used for PEB built-up members, end plates, gussets and base plates.</p></div>';
    h += '<div class="card"><h3>Steel available with you</h3><p class="muted small">Untick any section you do not have. Enter the quantity in stock (running metres) to compare with the BOM; turn on “Use only sections with enough stock qty” in Building → Design options to make the optimiser respect it. The design picks the lightest passing section from what is ticked.</p>';
    h += '<h4>Section families allowed for each member group</h4><div class="tablewrap" style="max-height:none"><table><tr><th>Member group</th><th>Families</th></tr>';
    allGroups().forEach(function (g) {
      var allowed = (st.families && st.families[g.id]) || g.fam;
      if (g.id === 'COL' && state.inp.system === 'PEB') return;
      var opts = g.id === 'SAG' ? ['ROD'] : (g.id === 'RBR' || g.id === 'WBR') ? ['ROD', 'ISA'] : (g.id === 'STR') ? ['SHS', 'RHS', 'CHS', 'ISA'] : (g.id === 'PUR' || g.id === 'GRT') ? ['CF-Z', 'CF-C', 'ISMC'] : (g.id === 'TC' || g.id === 'BC' || g.id === 'WEB' || g.id === 'KB') ? ['2ISA', 'ISA', 'SHS', 'CHS'] : ['ISMB', 'ISWB', 'ISHB', 'ISMC'];
      h += '<tr><td>' + esc(g.label) + '</td><td>' + opts.map(function (f) { return '<label class="chip"><input type="checkbox" data-gf="' + g.id + '|' + f + '"' + (allowed.indexOf(f) >= 0 ? ' checked' : '') + '>' + f + '</label>'; }).join('') + '</td></tr>';
    });
    h += '</table></div></div>';
    Sections.FAMILIES.forEach(function (fam) {
      var secs = Sections.LIB.filter(function (s) { return s.family === fam.id; });
      var on = secs.filter(function (s) { return !(st.items[s.name] && st.items[s.name].on === false); }).length;
      h += '<details class="stockfam"><summary><span>' + esc(fam.label) + ' <span class="muted small">' + esc(fam.code) + '</span></span><span class="muted small">' + on + ' / ' + secs.length + ' available</span></summary>' +
        '<div style="padding:0 12px 10px"><button class="small" data-all="' + fam.id + '|1">Tick all</button> <button class="small" data-all="' + fam.id + '|0">Untick all</button>' +
        '<table style="margin-top:6px"><tr><th>Use</th><th>Section</th><th class="num">kg/m</th><th class="num">A (cm²)</th><th class="num">Iz (cm⁴)</th><th class="num">Zez (cm³)</th><th>Qty in stock (m)</th></tr>' +
        secs.map(function (s) {
          var it = st.items[s.name] || {};
          return '<tr><td><input type="checkbox" data-sec="' + esc(s.name) + '"' + (it.on === false ? '' : ' checked') + '></td><td>' + esc(s.name) + '</td><td class="num">' + fx(s.w, 1) + '</td><td class="num">' + fx(s.A / 100, 1) + '</td><td class="num">' + fx(s.Iz / 1e4, 1) + '</td><td class="num">' + fx(s.Zez / 1e3, 1) + '</td><td><input type="number" min="0" step="any" data-qty="' + esc(s.name) + '" value="' + (it.qty || '') + '" placeholder="unlimited"></td></tr>';
        }).join('') + '</table></div></details>';
    });
    $('#tab-stock').innerHTML = h;
    $$('#tab-stock [data-gf]').forEach(function (el) {
      el.addEventListener('change', function () {
        var p = el.getAttribute('data-gf').split('|'), g = allGroups().filter(function (x) { return x.id === p[0]; })[0];
        var cur = (st.families[p[0]] || g.fam).slice();
        if (el.checked && cur.indexOf(p[1]) < 0) cur.push(p[1]);
        if (!el.checked) cur = cur.filter(function (f) { return f !== p[1]; });
        st.families[p[0]] = cur; delete state.override[p[0]]; save(); schedule();
      });
    });
    $$('#tab-stock [data-pl]').forEach(function (el) { el.addEventListener('change', function () { st.plates = st.plates || {}; st.plates[el.getAttribute('data-pl')] = el.checked; save(); schedule(); }); });
    $$('#tab-stock [data-sec]').forEach(function (el) {
      el.addEventListener('change', function () { var n = el.getAttribute('data-sec'); st.items[n] = st.items[n] || {}; st.items[n].on = el.checked; state.override = {}; save(); schedule(); });
    });
    $$('#tab-stock [data-qty]').forEach(function (el) {
      el.addEventListener('change', function () { var n = el.getAttribute('data-qty'); st.items[n] = st.items[n] || {}; st.items[n].qty = parseFloat(el.value) || 0; save(); schedule(); });
    });
    $$('#tab-stock [data-all]').forEach(function (el) {
      el.addEventListener('click', function () {
        var p = el.getAttribute('data-all').split('|');
        Sections.LIB.filter(function (s) { return s.family === p[0]; }).forEach(function (s) { st.items[s.name] = st.items[s.name] || {}; st.items[s.name].on = p[1] === '1'; });
        state.override = {}; save(); renderStock(); var d = $$('#tab-stock details').filter(function (x) { return x.innerHTML.indexOf('data-all="' + p[0]) >= 0; })[0]; if (d) d.open = true; schedule();
      });
    });
  }

  /* ---------------- 3. Loads & analysis ---------------- */
  function renderAnalysis() {
    var L = R.loads, g = R.geom, w = L.wind, se = L.seismic, fr = R.frame;
    var h = '<div class="kpis">' +
      kpi(g.nFrames + ' frames', g.nBays + ' bays @ ' + fx(g.bay, 3) + ' m') + kpi(fx(g.thetaDeg, 2) + '°', 'roof slope, ridge ' + fx(g.hRidge, 3) + ' m') +
      kpi(fx(w.Vz, 1) + ' m/s', 'design wind speed Vz') + kpi(fx(w.pd, 3) + ' kN/m²', 'design wind pressure pd (frames)') +
      kpi(fx(se.Ah, 4), 'Ah (zone ' + se.zone + ')') + kpi(fx(fr.Vb, 2) + ' kN', 'seismic base shear / frame') + '</div>';
    h += '<div class="grid"><div class="card"><h3>Gravity loads (IS 875 Parts 1, 2, 4)</h3><table>' +
      tr('Roof sheeting', fx(L.dead.sheet, 3) + ' kN/m²') + tr('Purlins + sag rods', fx(L.dead.purlin, 3) + ' kN/m²') + tr('Collateral', fx(L.dead.collateral, 3) + ' kN/m²') +
      tr('<b>Total roof DL</b>', '<b>' + fx(L.dead.roof, 3) + ' kN/m²</b>') + tr('Wall cladding', fx(L.dead.wall, 3) + ' kN/m²') +
      tr('Roof imposed (Table 2 value ' + fx(L.live.codeValue, 3) + ')', fx(L.live.roof, 3) + ' kN/m²') + tr('Snow μ1·s0', fx(L.snow.s, 3) + ' kN/m²') + '</table>' + (L.notes.length ? '<p class="small muted">' + L.notes.map(esc).join('<br>') + '</p>' : '') + '</div>';
    h += '<div class="card"><h3>Wind – IS 875 (Part 3):2015</h3><table>' +
      tr('Vb', w.Vb + ' m/s') + tr('k1 · k2 · k3 · k4', fx(w.k1) + ' · ' + fx(w.k2, 3) + ' · ' + fx(w.k3) + ' · ' + fx(w.k4)) + tr('Vz = Vb k1 k2 k3 k4', fx(w.Vz, 2) + ' m/s (z = ' + fx(w.z, 2) + ' m)') +
      tr('pz = 0.6 Vz²', fx(w.pz, 3) + ' kN/m²') + tr('Kd · Ka · Kc', w.Kd + ' · ' + fx(w.Ka, 3) + ' · ' + w.Kc) + tr('pd (frames) ≥ 0.7 pz', fx(w.pd, 3) + ' kN/m²') +
      tr('pd (purlins / girts, Ka = Kc = 1)', fx(w.pdLocal, 3) + ' kN/m²') + tr('h/w, l/w', fx(w.hw, 2) + ', ' + fx(w.lw, 2)) + tr('Cpi', '±' + w.cpi) +
      tr('Roof uplift on purlins', fx(w.roofUplift, 3) + ' kN/m²') + tr('Wall pressure on girts', fx(w.wallPress, 3) + ' kN/m²') + '</table></div>';
    h += '<div class="card"><h3>Earthquake – IS 1893 (Part 1):2016</h3><table>' +
      tr('Zone / Z', se.zone + ' / ' + se.Z) + tr('Importance I', se.I) + tr('Response reduction R', se.R + (se.R >= 5 ? ' <span class="pill warn">IS 18168 detailing</span>' : '')) +
      tr('Ta = 0.085 h^0.75', fx(se.Ta, 3) + ' s') + tr('Sa/g (soil ' + se.soil + ')', fx(se.Sa, 3)) + tr('Ah = Z/2 · Sa/g · I/R (≥ min)', fx(se.Ah, 4)) +
      tr('Seismic weight / frame', fx(fr.seismicWeight, 1) + ' kN') + tr('Base shear / frame VB', fx(fr.Vb, 2) + ' kN') + '</table></div></div>';
    if (fr.crane) {
      var cr = fr.crane;
      h += '<div class="card"><h3>EOT crane loads on the frame – IS 875 (Part 2) cl 6.3</h3><div class="grid2"><table>' +
        tr('Capacity W', cr.cap + ' t = ' + fx(cr.W, 1) + ' kN') + tr('Crab Wc (≈ 0.3 W)', fx(cr.Wc, 1) + ' kN') + tr('Bridge Wb (typical)', fx(cr.Wb, 1) + ' kN') +
        tr('Crane span Lc / hook approach', fx(cr.Lc, 2) + ' m / ' + fx(cr.a, 2) + ' m') + tr('Wheel base c', fx(cr.c, 2) + ' m') +
        tr('Max / min wheel load (static)', fx(cr.Pw, 1) + ' / ' + fx(cr.Pw2, 1) + ' kN') + '</table><table>' +
        tr('Bracket reaction Rmax (25 % impact + gantry SW)', fx(cr.Rmax, 1) + ' kN') + tr('Bracket reaction Rmin', fx(cr.Rmin, 1) + ' kN') +
        tr('Rail level / eccentricity e', fx(cr.hr, 2) + ' m / ' + fx(cr.e, 2) + ' m') + tr('Bracket moment Rmax·e', fx(cr.Rmax * cr.e, 1) + ' kNm') +
        tr('Surge per column (10 % of W + Wc)', fx(cr.H, 2) + ' kN at rail level') +
        tr('Cases', 'CRL / CRR (max on left / right), SU / SUn (surge ±)') + '</table></div>' +
        '<p class="small muted">Crane weights are typical values for Indian EOT cranes — replace with the manufacturer\'s data sheet. Size the gantry girder and check fatigue in Girders → Gantry girder. Longitudinal surge (5 % of wheel loads) goes to the column bracing.</p></div>';
    }
    h += '<div class="card"><h3>Wind load cases on frame (net p = (Cpe − Cpi)·pd)</h3><div class="tablewrap" style="max-height:none"><table><tr><th>Case</th><th>Description</th><th class="num">Windward wall</th><th class="num">Leeward wall</th><th class="num">Windward roof</th><th class="num">Leeward roof</th><th class="num">Cpi</th></tr>' +
      L.windCases.map(function (c) { return '<tr><td>' + c.id + '</td><td>' + esc(c.desc) + '</td><td class="num">' + fx(c.lw) + ' → ' + fx((c.lw - c.cpi) * w.pd, 3) + '</td><td class="num">' + fx(c.rw) + ' → ' + fx((c.rw - c.cpi) * w.pd, 3) + '</td><td class="num">' + fx(c.lr) + ' → ' + fx((c.lr - c.cpi) * w.pd, 3) + '</td><td class="num">' + fx(c.rr) + ' → ' + fx((c.rr - c.cpi) * w.pd, 3) + '</td><td class="num">' + (c.cpi > 0 ? '+' : '') + c.cpi + '</td></tr>'; }).join('') +
      '</table></div><p class="small muted">Values shown as Cpe → net pressure (kN/m², + towards surface). Frame loads = net pressure × bay spacing.</p></div>';
    h += '<div class="card"><h3>Frame analysis results (2D direct-stiffness, linear elastic)</h3><div class="row3"><div class="field"><label>Load combination</label><select id="selCombo">' +
      R.combos.map(function (c, i) { return '<option value="' + i + '"' + (i === curCombo ? ' selected' : '') + '>' + c.id + ' – ' + esc(c.desc) + '</option>'; }).join('') +
      '</select></div><div class="field"><label>Diagram</label><select id="selKind"><option value="BMD">Bending moment</option><option value="SFD">Shear force</option><option value="AFD">Axial force</option></select></div></div>' +
      '<div id="diag" class="svgwrap"></div><div id="reac"></div></div>';
    var s = fr.serv;
    h += '<div class="card"><h3>Serviceability – IS 800 Table 6 (unfactored)</h3><table><tr><th>Check</th><th class="num">Value (mm)</th><th class="num">Limit (mm)</th><th>Ratio</th></tr>' +
      '<tr><td>Vertical deflection at apex (LL)</td><td class="num">' + fx(s.apex, 1) + '</td><td class="num">' + fx(s.apexLim, 1) + ' (span/' + (s.apexDiv || 180) + ')</td><td>' + ubar(s.apexRatio) + '</td></tr>' +
      '<tr><td>Column top sway (' + s.swayCase + ')</td><td class="num">' + fx(s.sway, 1) + '</td><td class="num">' + fx(s.swayLim, 1) + ' (H/' + (R.inp.cladding === 'brittle' ? 240 : 150) + ')</td><td>' + ubar(s.swayRatio) + '</td></tr></table></div>';
    h += '<div class="card"><h3>Load combinations – IS 800 Table 4 / IS 1893 cl 6.3</h3><div class="tablewrap"><table><tr><th>ID</th><th>Combination</th></tr>' + R.combos.map(function (c) { return '<tr><td>' + c.id + '</td><td>' + esc(c.desc) + '</td></tr>'; }).join('') + '</table></div></div>';
    $('#tab-analysis').innerHTML = h;
    $('#selKind').value = curKind;
    function draw() {
      $('#diag').innerHTML = Drawings.frameDiagram(R, curCombo, curKind);
      var rc = R.frame.reactions[curCombo];
      $('#reac').innerHTML = '<table style="max-width:640px"><tr><th>Support reaction</th><th class="num">H (kN)</th><th class="num">V (kN)</th><th class="num">M (kNm)</th></tr><tr><td>Left base (A)</td><td class="num">' + fx(rc.left.H) + '</td><td class="num">' + fx(rc.left.V) + '</td><td class="num">' + fx(rc.left.M) + '</td></tr><tr><td>Right base (B)</td><td class="num">' + fx(rc.right.H) + '</td><td class="num">' + fx(rc.right.V) + '</td><td class="num">' + fx(rc.right.M) + '</td></tr></table>';
    }
    draw();
    $('#selCombo').addEventListener('change', function (e) { curCombo = +e.target.value; draw(); });
    $('#selKind').addEventListener('change', function (e) { curKind = e.target.value; draw(); });
  }
  function kpi(v, l) { return '<div class="kpi"><div class="v">' + v + '</div><div class="l">' + esc(l) + '</div></div>'; }
  function tr(a, b) { return '<tr><td>' + a + '</td><td class="num">' + b + '</td></tr>'; }
  function ubar(r) { var p = Math.min(r, 1.2) / 1.2 * 100; return '<div style="display:flex;gap:6px;align-items:center"><div class="ubar ' + (r > 1 ? 'over' : r > 0.9 ? 'hi' : '') + '" style="flex:1"><i style="width:' + p + '%"></i></div><b style="min-width:38px;text-align:right;color:' + (r > 1 ? 'var(--bad)' : 'inherit') + '">' + fx(r) + '</b></div>'; }

  /* ---------------- 4. Design & combos ---------------- */
  function renderDesign() {
    var sum = DET.bom.summary, G = R.groups;
    var h = '<div class="kpis">' + kpi(t(sum.netWt) + ' t', 'total steel (net)') + kpi(fx(sum.perM2, 1) + ' kg/m²', 'steel per floor area') +
      kpi(R.frame.col.name, 'columns') + kpi(R.frame.raf ? R.frame.raf.name : (R.groups.TC.sec.name), R.frame.raf ? 'rafters' : 'truss top chord') + kpi(R.allPass ? '<span style="color:var(--ok)">PASS</span>' : '<span style="color:var(--bad)">CHECK</span>', 'IS 800 status') + '</div>';
    h += '<div class="card"><h3>Member design summary – pick any section from your stock to change the design</h3><div class="tablewrap" style="max-height:none"><table><tr><th>Group</th><th>Section (from stock)</th><th class="num">kg/m</th><th>Class</th><th style="min-width:160px">Utilisation</th><th>Status</th><th>Governing</th><th></th></tr>';
    R.groupDefs.forEach(function (gr) {
      var x = G[gr.id]; if (!x) { h += '<tr><td>' + esc(gr.label) + '</td><td colspan="7" class="muted">No section family enabled</td></tr>'; return; }
      var cand = R.candidates[gr.id] || [];
      var utilMap = {}; (x.all || []).forEach(function (a) { utilMap[a.name] = a; });
      var sel = '<select data-ov="' + gr.id + '"><option value="">Auto (lightest passing)</option>' + cand.map(function (n) {
        var u = utilMap[n]; return '<option value="' + esc(n) + '"' + (state.override[gr.id] === n ? ' selected' : '') + '>' + esc((R.candLabels && R.candLabels[n]) || n) + (u ? ' – ' + fx(u.util) + (u.pass ? '' : ' ✖') : '') + '</option>';
      }).join('') + '</select>';
      var gov = x.res.combo ? x.res.combo + ' ' + esc(x.res.comboDesc || '') : esc(x.res.governing || '');
      h += '<tr><td><b>' + esc(gr.label) + '</b><br><span class="muted small">' + gr.mark + ' · ' + esc(x.sec.name) + '</span></td><td>' + sel + '</td><td class="num">' + fx(x.sec.w, 1) + '</td><td>' + esc(x.res.cls) + '</td><td>' + ubar(x.res.util) + '</td><td>' + (x.pass ? '<span class="pill ok">OK</span>' : '<span class="pill bad">FAIL</span>') + (x.overridden || state.override[gr.id] ? ' <span class="pill warn">manual</span>' : '') + '</td><td class="small">' + gov + '</td><td><button class="small" data-open="' + gr.id + '">Checks</button></td></tr>';
    });
    h += '</table></div><div id="checks"></div></div>';
    var altTitle = { PORTAL: 'Section combinations for the main frame (every column × rafter pair from stock, lightest first)', PEB: 'PEB plate combinations (lightest frame for each flange width)', TRUSS: 'Truss member schemes (angles, double angles, SHS, CHS)' }[R.system];
    h += '<div class="card"><h3>' + altTitle + '</h3><p class="muted small">Each option is checked to IS 800 (strength' + (R.system === 'TRUSS' ? '' : ' + sway + deflection') + '). Click <b>Use</b> to adopt it.</p><div class="tablewrap"><table><tr><th>#</th><th>Option</th><th>Members</th><th class="num">kg / frame</th><th class="num">All frames (t)</th><th>Max util.</th><th>Sway</th><th>Deflection</th><th></th></tr>';
    R.frameAlts.forEach(function (a, i) {
      h += '<tr' + (a.current ? ' style="background:#eef6ff"' : '') + '><td>' + (i + 1) + '</td><td>' + esc(a.label) + '</td><td class="small">' + a.parts.map(function (p) { return esc(p[0]) + ': <b>' + esc(p[1]) + '</b>'; }).join('<br>') + '</td><td class="num">' + kg(a.weightPerFrame) + '</td><td class="num">' + t(a.weightPerFrame * R.geom.nFrames) + '</td><td>' + ubar(Math.max.apply(null, a.utils)) + '</td><td>' + ubar(a.serv.swayRatio) + '</td><td>' + ubar(a.serv.apexRatio) + '</td><td>' + (a.current ? '<span class="pill ok">in use</span>' : '<button class="small" data-use="' + i + '">Use</button>') + '</td></tr>';
    });
    if (!R.frameAlts.length) h += '<tr><td colspan="9" class="muted">No passing option in stock – enable heavier sections.</td></tr>';
    h += '</table></div><p class="small muted">' + R.frameSearch.evaluated + (R.frameSearch.note ? ' ' + R.frameSearch.note : ' of ' + R.frameSearch.pairs + ' possible pairs evaluated') + '.</p></div>';
    h += '<div class="card"><h3>Design parameters used</h3><table>' +
      tr('Column KLz (in-plane, ' + R.inp.baseType + ' base)', fx(R.frame.colL.KLz / 1000, 2) + ' m') + tr('Column KLy = LLT (girt / fly-brace restraint)', fx(R.frame.colL.KLy / 1000, 2) + ' m') +
      (R.system === 'TRUSS' ? tr('Truss members', 'pin-jointed; chords KL = panel (in-plane), webs 0.85 L; bottom chord out-of-plane = tie spacing') : tr('Rafter KLz', fx(R.frame.rafL.KLz / 1000, 2) + ' m') + tr('Rafter KLy = LLT (fly brace every ' + R.inp.flyBraceEvery + ' purlins)', fx(R.frame.rafL.LLT / 1000, 2) + ' m')) +
      tr('Partial safety factors γm0 / γm1', '1.10 / 1.25') + tr('Steel', R.inp.grade + ', E = 200 000 MPa') + '</table></div>';
    $('#tab-design').innerHTML = h;
    $$('#tab-design [data-ov]').forEach(function (el) {
      el.addEventListener('change', function () { var k = el.getAttribute('data-ov'); if (el.value) state.override[k] = el.value; else delete state.override[k]; save(); run(); });
    });
    $$('#tab-design [data-use]').forEach(function (el) {
      el.addEventListener('click', function () { var a = R.frameAlts[+el.getAttribute('data-use')]; Object.keys(a.override).forEach(function (k) { state.override[k] = a.override[k]; }); save(); run(); });
    });
    $$('#tab-design [data-open]').forEach(function (el) { el.addEventListener('click', function () { openGroup = el.getAttribute('data-open'); showChecks(); }); });
    if (openGroup) showChecks();
  }
  function checksTable(res) {
    return '<table class="checks"><tr><th>Check</th><th>IS 800 clause</th><th class="num">Demand</th><th class="num">Capacity</th><th>Unit</th><th style="min-width:150px">Ratio</th><th>Note</th></tr>' +
      res.checks.map(function (c) { return '<tr><td>' + esc(c.name) + '</td><td>' + esc(c.clause) + '</td><td class="num">' + (c.demand === null ? '' : fx(c.demand)) + '</td><td class="num">' + (c.capacity === null ? '' : fx(c.capacity)) + '</td><td>' + esc(c.unit) + '</td><td>' + ubar(c.ratio) + '</td><td class="small muted">' + esc(c.note) + '</td></tr>'; }).join('') + '</table>';
  }
  function showChecks() {
    var x = R.groups[openGroup]; if (!x) return;
    var gr = R.groupDefs.filter(function (g) { return g.id === openGroup; })[0];
    var extra = '';
    if (x.res.forces) extra = '<p class="small">Design forces (' + x.res.combo + (x.res.at ? ', ' + esc(x.res.at) : '') + '): ' + (x.res.forces.N !== undefined ? 'N = ' + fx(x.res.forces.N) + ' kN, Mz = ' + fx(x.res.forces.Mz) + ' kNm, V = ' + fx(x.res.forces.V) + ' kN' : 'compression ' + fx(x.res.forces.C) + ' kN, tension ' + fx(x.res.forces.T) + ' kN') + ' · fy = ' + x.res.fy + ' MPa · ' + esc(x.res.cls) + '</p>';
    if (x.res.all) extra = '<p class="small">Load cases checked: ' + x.res.all.map(function (a) { return esc(a.combo) + ' (' + fx(a.util) + ')'; }).join(', ') + '</p>';
    $('#checks').innerHTML = '<h4>' + esc(gr.label) + ' – ' + esc(x.sec.name) + '</h4>' + extra + checksTable(x.res);
  }

  /* ---------------- 5. Detailing ---------------- */
  function renderDetail() {
    var c = DET.conns, k = c.knee, a = c.apex, b = c.base, inp = R.inp;
    var h = '<div class="grid">';
    h += '<div class="card"><h3>BP1 – Column base plate & anchor bolts (cl 7.4)</h3><table>' +
      tr('Factored compression / uplift', fx(b.Pu, 1) + ' / ' + fx(b.Tu, 1) + ' kN') + tr('Horizontal shear' + (b.fixed ? ' / moment' : ''), fx(b.Hu, 1) + (b.fixed ? ' kN / ' + fx(b.Mu, 1) + ' kNm' : ' kN')) +
      tr('Plate size', '<b>' + b.L + ' × ' + b.B + ' × ' + b.t + ' thk</b>') + tr('Bearing pressure / 0.6 fck', fx(b.pressure, 2) + ' / ' + fx(b.fb, 1) + ' MPa') +
      tr('ts = √(2.5 w (a² − 0.3 b²) γm0 / fy)', fx(b.ts1, 1) + ' mm') + tr('Anchor bolts', '<b>' + b.nb + ' × M' + b.d + ' Gr ' + b.grade + '</b>') +
      tr('Bolt gauge (x × y)', b.gx + ' × ' + b.gy) + tr('Tension per bolt / Tdb', fx(b.Tb, 1) + ' / ' + fx(b.Tdb, 1) + ' kN') + tr('Shear per bolt / Vdsb', fx(b.Vb, 1) + ' / ' + fx(b.Vdsb, 1) + ' kN') +
      tr('(V/Vd)² + (T/Td)²', ubar(b.inter)) + tr('Anchorage length Ld', b.Ld + ' mm') + tr('Column-to-plate weld', b.weld + ' mm fillet all round') + '</table></div>';
    if (c.bearing) h += '<div class="card"><h3>Truss bearing on column cap</h3><table>' + tr('Shear / uplift at seat', fx(c.bearing.V, 1) + ' / ' + fx(c.bearing.T, 1) + ' kN') + tr('Cap plate', c.bearing.L + ' × ' + c.bearing.B + ' × ' + c.bearing.t) + tr('Bolts', c.bearing.n + ' × M20 Gr 4.6 (slotted one end)') + tr('(V/Vd)² + (T/Td)²', ubar(c.bearing.inter)) + '</table></div>';
    if (c.kneeBrace) h += '<div class="card"><h3>Knee brace KB1</h3><table>' + tr('Axial force (envelope)', fx(c.kneeBrace.F, 1) + ' kN') + tr('Bolts each end', c.kneeBrace.n + ' × M16 Gr 4.6') + tr('Brace drop below truss seat', fx(c.kneeBrace.kb * 1000, 0) + ' mm') + '</table></div>';
    if (DET.truss) h += '<div class="card"><h3>Truss gussets (' + DET.truss.gmarks.length + ' marks)</h3><div class="tablewrap" style="max-height:260px"><table><tr><th>Mark</th><th>Size</th><th>t</th><th>Holes</th><th>Qty/truss</th><th>F max</th></tr>' + DET.truss.gmarks.map(function (m) { return '<tr><td>' + m.mark + '</td><td>' + m.gs.L + ' × ' + m.gs.B + '</td><td>' + m.gs.t + '</td><td>' + m.gs.holes.length + '</td><td>' + m.qty + '</td><td>' + fx(m.gs.Fmax, 0) + ' kN</td></tr>'; }).join('') + '</table></div></div>';
    if (c.webWeld) h += '<div class="card"><h3>PEB web-to-flange weld</h3><table>' + tr('Shear flow q', fx(c.webWeld.q, 1) + ' N/mm') + tr('Fillet size', c.webWeld.s + ' mm ' + esc(c.webWeld.note)) + '</table></div>';
    [['EP1 – Knee (eave) moment connection', k], ['EP2 – Apex (ridge) moment connection', a], ['SP1 – PEB rafter splice', c.splice]].forEach(function (p) {
      var e = p[1]; if (!e) return;
      h += '<div class="card"><h3>' + p[0] + '</h3><table>' + tr('Design M / V / N', fx(e.M, 1) + ' kNm / ' + fx(e.V, 1) + ' kN / ' + fx(e.N, 1) + ' kN') +
        tr('Depth at joint / lever arm', fx(e.depth, 0) + ' / ' + fx(e.z, 0) + ' mm') + tr('Flange force Ft = M/z + N/2', fx(e.Ft, 1) + ' kN') +
        tr('Bolts', '<b>' + e.nBolts + ' × M' + e.d + ' Gr ' + e.grade + '</b> (' + e.nTensionRows + ' tension rows)') + tr('Tension per bolt (incl. 20 % prying) / Tdb', fx(e.Tb, 1) + ' / ' + fx(e.Tdb, 1) + ' kN') +
        tr('Shear per bolt / Vdb', fx(e.Vb, 1) + ' / ' + fx(e.Vdb, 1) + ' kN') + tr('(V/Vd)² + (T/Td)² ≤ 1 (cl 10.3.6)', ubar(e.inter)) +
        tr('End plate', '<b>' + e.Bw + ' × ' + e.H + ' × ' + e.tp + ' thk</b>') + tr('Gauge / pitch / edge', e.gauge + ' / ' + e.pitch + ' / ' + e.edge + ' mm') +
        tr('Bolt rows from top of plate', e.rows.join(', ')) + tr('Flange weld', esc(e.flangeWeld)) + tr('Web weld', esc(e.webWeld)) + '</table></div>';
    });
    [c.rbGusset, c.wbGusset].forEach(function (gp, i) {
      h += '<div class="card"><h3>' + gp.mark + ' – ' + (i ? 'Wall' : 'Roof') + ' bracing gusset</h3><table>' + tr('Factored bracing force', fx(gp.T, 1) + ' kN') +
        tr('Gusset plate dimension', '<b>' + gp.L + ' × ' + gp.B + ' × ' + gp.t + ' thk</b>') +
        (gp.type === 'rod' ? tr('Rod connection', 'Hole ' + gp.hole + ' φ, ' + esc(gp.note)) : tr('Bolts', gp.n + ' × M' + gp.d + ' Gr 4.6 @ ' + gp.pitch + ' pitch, edge ' + gp.edge) + tr('Bolt capacity Vdb', fx(gp.Vdb, 1) + ' kN') + tr('Block shear Tdb (cl 6.4)', fx(gp.block, 1) + ' kN')) +
        tr('Weld to frame', esc(gp.weld)) + '</table></div>';
    });
    [c.purlinCleat, c.girtCleat].forEach(function (cl, i) {
      h += '<div class="card"><h3>' + cl.mark + ' – ' + (i ? 'Girt' : 'Purlin') + ' cleat</h3><table>' + tr('End reaction (factored)', fx(cl.R, 2) + ' kN') + tr('Cleat plate', cl.h + ' × ' + cl.w + ' × ' + cl.t + ' thk') + tr('Bolts per member end', cl.n + ' × M' + cl.d + ' Gr 4.6, holes ' + cl.hole + ' φ') + tr('Weld', '6 mm fillet both sides to rafter/column flange') + '</table></div>';
    });
    if (c.stiffener) h += '<div class="card"><h3>ST1 – Column web stiffeners</h3><table>' + tr('Plate', c.stiffener.t + ' × ' + c.stiffener.w + ' × ' + fx(c.stiffener.h, 0)) + tr('Nos per column', c.stiffener.n) + tr('Location', 'Opposite rafter top flange and haunch bottom flange') + '</table></div>';
    h += '</div>';
    h += '<div class="card"><h3>Assembly marks – cut lengths & fabrication schedule</h3><div class="tablewrap"><table><tr><th>Mark</th><th>Description</th><th>Profile</th><th class="num">Nos</th><th class="num">Cut length (mm)</th><th>Parts</th><th class="num">Wt each (kg)</th><th class="num">Total (kg)</th></tr>' +
      DET.marks.map(function (m) { return '<tr><td><b>' + m.mark + '</b></td><td>' + esc(m.desc) + '</td><td>' + esc(m.sec ? m.sec.name : 'built-up / assembly') + '</td><td class="num">' + m.qty + '</td><td class="num">' + m.L + '</td><td class="small">' + m.parts.slice(m.sec ? 1 : 0, 14).map(function (p) { return p.qty + '× ' + esc(p.desc) + ' ' + esc(p.profile) + (p.B ? ' ' + p.L + '×' + p.B : ''); }).join('<br>') + '</td><td class="num">' + fx(m.wEach, 1) + '</td><td class="num">' + kg(m.wTotal) + '</td></tr>'; }).join('') +
      '</table></div>' + (DET.marks.some(function (m) { return m.cutAngle; }) ? '<p class="small muted">Rafter ends are plumb cut at ' + fx(90 - R.geom.thetaDeg, 2) + '° to the member axis.</p>' : '') + '</div>';
    if (FDN) h += '<div class="card"><h3>Foundations – isolated pad footings (IS 456:2000) <span class="muted small">SBC ' + FDN.list[0].sbc + ' kN/m² at ' + FDN.list[0].Df + ' m · M' + FDN.list[0].fck + ' / Fe ' + FDN.list[0].fy + ' · drawing ' + (inp.drawingPrefix || 'SD') + '-FD-01</span></h3><table><tr><th>Mark</th><th class="num">Nos</th><th>L × B × D (mm)</th><th>Pedestal</th><th>Bottom steel (both ways)</th><th class="num">q max / SBC</th><th>Checks</th><th style="min-width:130px">Utilisation</th></tr>' +
      FDN.list.map(function (f) { return '<tr><td><b>' + f.mark + '</b></td><td class="num">' + f.count + '</td><td>' + Math.round(f.L * 1000) + ' × ' + Math.round(f.B * 1000) + ' × ' + Math.round(f.D * 1000) + '</td><td>' + Math.round(f.a0 * 1000) + ' × ' + Math.round(f.b0 * 1000) + '</td><td>T' + f.bar + ' @ ' + f.sL + ' / ' + f.sB + '</td><td class="num">' + fx(f.q.max, 0) + ' / ' + f.sbc + '</td><td class="small">' + f.checks.map(function (c) { return esc(c.name) + ' ' + fx(c.ratio, 2); }).join('<br>') + '</td><td>' + ubar(f.util) + '</td></tr>'; }).join('') +
      '</table><p class="small muted">Quantities: concrete ' + fx(Foundation.quantities(FDN).concrete, 1) + ' m³, reinforcement ' + fx(Foundation.quantities(FDN).rebar, 0) + ' kg, excavation ' + fx(Foundation.quantities(FDN).excavation, 0) + ' m³. Service loads = factored / 1.5.</p></div>';
    $('#tab-detail').innerHTML = h;
  }

  /* ---------------- 6. BOM & cutting ---------------- */
  function renderBOM() {
    var B = DET.bom, s = B.summary;
    var h = '<div class="kpis">' + kpi(t(s.secWt) + ' t', 'rolled / CF sections') + kpi(t(s.plWt) + ' t', 'plates') + kpi(kg(s.boltWt) + ' kg', 'bolts (incl. 5 % spare)') +
      kpi(t(s.netWt) + ' t', 'net steel') + kpi(t(s.grossWt) + ' t', 'with ' + R.inp.wastagePct + ' % wastage') + kpi(t(s.buyWt) + ' t', 'to procure (cutting plan)') + kpi(kg(s.paint) + ' m²', 'painting area') + '</div>';
    h += '<div class="card"><button data-csv="bom">⬇ BOM (CSV)</button> <button data-csv="proc">⬇ Procurement list (CSV)</button> <button data-csv="bolts">⬇ Bolt list (CSV)</button> <button data-csv="cut">⬇ Cutting plan (CSV)</button> <button id="ncZip" class="primary">⬇ CNC files – DSTV .nc1 (ZIP)</button> <button id="bIfc" class="primary" title="IFC4 BIM model for Tekla / Revit / Navisworks / BIM viewers">⬇ BIM model – IFC4 (.ifc)</button></div>';
    if (window.NC) {
      var nopt = Drawings.nestOpt || { sheetW: 2500, sheetL: 6300, kerf: 4, edge: 10 }, nres = NC.nest(NC.buildingPlates(DET, R.inp), nopt);
      h += '<div class="card"><h3>Plate nesting (CNC profile cutting) <span class="muted small">drawings ' + (R.inp.drawingPrefix || 'SD') + '-NS-xx</span></h3>' +
        '<div style="display:flex;gap:10px;align-items:end;flex-wrap:wrap;margin-bottom:6px"><label class="small">Sheet width <input id="nsW" type="number" value="' + nopt.sheetW + '" style="width:80px"></label><label class="small">Sheet length <input id="nsL" type="number" value="' + nopt.sheetL + '" style="width:80px"></label>' +
        '<label class="small">Kerf <input id="nsK" type="number" value="' + nopt.kerf + '" style="width:60px"></label><label class="small">Edge trim <input id="nsE" type="number" value="' + nopt.edge + '" style="width:60px"></label><button id="nsGo">Re-nest</button></div>' +
        '<table><tr><th>Plate</th><th class="num">Parts</th><th class="num">Sheets</th><th class="num">Net (kg)</th><th class="num">Full sheets (kg)</th><th class="num">Utilisation</th><th>Remnant (last sheet)</th></tr>' +
        nres.map(function (g) { return '<tr><td>PL' + g.t + ' ' + g.grade + '</td><td class="num">' + g.pieces + '</td><td class="num">' + g.sheets.length + '</td><td class="num">' + kg(g.netKg) + '</td><td class="num">' + kg(g.buyKg) + '</td><td class="num">' + Math.round(g.util * 100) + ' %</td><td class="small">' + (g.remnant && g.remnant.L > 500 ? g.remnant.W + ' × ' + Math.round(g.remnant.L) + ' → stock' : '–') + (g.tooBig.length ? ' <span class="pill bad">' + g.tooBig.length + ' too big for sheet</span>' : '') + '</td></tr>'; }).join('') + '</table></div>';
    }
    h += '<div class="card"><h3>Member BOM</h3><div class="tablewrap"><table><tr><th>Mark</th><th>Description</th><th>Section</th><th class="num">kg/m</th><th class="num">Nos</th><th class="num">Length (mm)</th><th class="num">Wt each (kg)</th><th class="num">Total (kg)</th></tr>' +
      B.members.map(function (m) { return '<tr><td>' + m.mark + '</td><td>' + esc(m.desc) + '</td><td>' + esc(m.sec) + '</td><td class="num">' + fx(m.kgm, 1) + '</td><td class="num">' + m.qty + '</td><td class="num">' + m.L + '</td><td class="num">' + fx(m.wEach, 1) + '</td><td class="num">' + kg(m.wTotal) + '</td></tr>'; }).join('') +
      '<tr><th colspan="7">Total (incl. fittings)</th><th class="num">' + kg(B.members.reduce(function (a, m) { return a + m.wTotal; }, 0)) + '</th></tr></table></div></div>';
    h += '<div class="card"><h3>Section-wise requirement, stock check & cutting plan (stock length ' + R.inp.stockLength + ' m)</h3><div class="tablewrap" style="max-height:none"><table><tr><th>Section</th><th class="num">kg/m</th><th class="num">Pieces</th><th class="num">Net length (m)</th><th class="num">Net wt (kg)</th><th class="num">Bars to buy</th><th class="num">Buy wt (kg)</th><th class="num">Offcut %</th><th class="num">In stock (m)</th><th>Status</th></tr>' +
      B.sections.map(function (x, i) {
        var stockCell = x.avail === null ? '<span class="muted">not entered</span>' : (x.short > 0 ? '<span class="pill bad">short ' + fx(x.short, 1) + ' m</span>' : '<span class="pill ok">available</span>');
        return '<tr><td><b>' + esc(x.name) + '</b>' + (x.plan ? ' <button class="small" data-plan="' + i + '">plan</button>' : '') + '</td><td class="num">' + fx(x.kgm, 1) + '</td><td class="num">' + x.nPieces + '</td><td class="num">' + fx(x.len, 1) + '</td><td class="num">' + kg(x.wt) + '</td><td class="num">' + (x.coldFormed ? 'roll-formed' : x.bars) + '</td><td class="num">' + kg(x.buyWt) + '</td><td class="num">' + fx(x.wastePct, 1) + '</td><td class="num">' + (x.avail === null ? '–' : fx(x.avail, 1)) + '</td><td>' + stockCell + '</td></tr>';
      }).join('') + '</table></div><div id="plan"></div></div>';
    h += '<div class="grid"><div class="card"><h3>Plates</h3><table><tr><th>Plate</th><th class="num">Pieces</th><th class="num">Area (m²)</th><th class="num">Wt (kg)</th></tr>' +
      B.plates.map(function (p) { return '<tr><td>' + esc(p.name) + '</td><td class="num">' + p.pieces + '</td><td class="num">' + fx(p.area, 2) + '</td><td class="num">' + kg(p.wt) + '</td></tr>'; }).join('') + '</table></div>';
    h += '<div class="card"><h3>Bolts, nuts & washers (IS 1367)</h3><table><tr><th>Bolt</th><th>Used at</th><th class="num">Net</th><th class="num">+5 % spare</th></tr>' +
      DET.bolts.map(function (b) { return '<tr><td>' + esc(b.key) + '</td><td class="small">' + esc(b.use.join(', ')) + '</td><td class="num">' + b.qty + '</td><td class="num">' + b.qtySpare + '</td></tr>'; }).join('') +
      '<tr><td>Anchor M' + DET.anchors.d + ' × ' + DET.anchors.L + ' Gr ' + DET.anchors.grade + '</td><td class="small">' + esc(DET.anchors.note) + '</td><td class="num">' + DET.anchors.qty + '</td><td class="num">' + Math.ceil(DET.anchors.qty * 1.05) + '</td></tr></table></div></div>';
    $('#tab-bom').innerHTML = h;
    $$('#tab-bom [data-plan]').forEach(function (el) {
      el.addEventListener('click', function () {
        var x = B.sections[+el.getAttribute('data-plan')], L = R.inp.stockLength * 1000;
        $('#plan').innerHTML = '<h4>Cutting plan – ' + esc(x.name) + ' (' + x.bars + ' bars × ' + R.inp.stockLength + ' m)</h4>' + x.plan.map(function (bar, i) {
          var used = bar.cuts.reduce(function (a, c) { return a + c; }, 0);
          return '<div style="display:flex;gap:8px;align-items:center;margin:3px 0"><span class="small" style="width:52px">Bar ' + (i + 1) + '</span><div style="flex:1;display:flex;height:20px;border:1px solid #c9d1dd;border-radius:3px;overflow:hidden;background:repeating-linear-gradient(45deg,#f5f5f5,#f5f5f5 4px,#e9e9e9 4px,#e9e9e9 8px)">' +
            bar.cuts.map(function (c) { return '<div title="' + c + ' mm" style="width:' + (c / L * 100) + '%;background:#9fc2ea;border-right:2px solid #fff;font-size:10px;text-align:center;line-height:20px;overflow:hidden">' + c + '</div>'; }).join('') + '</div><span class="small" style="width:120px">offcut ' + Math.max(0, L - used - 3 * bar.cuts.length) + ' mm</span></div>';
        }).join('');
      });
    });
    $$('#tab-bom [data-csv]').forEach(function (el) { el.addEventListener('click', function () { exportCSV(el.getAttribute('data-csv')); }); });
    if ($('#ncZip')) $('#ncZip').addEventListener('click', function () {
      downloadBytes(fileBase() + '_DSTV_NC1.zip', NC.zip(NC.buildingFiles(DET, R.inp)), 'application/zip');
    });
    if ($('#bIfc')) $('#bIfc').addEventListener('click', exportIfc);
    if ($('#nsGo')) $('#nsGo').addEventListener('click', function () {
      Drawings.nestOpt = { sheetW: +$('#nsW').value || 2500, sheetL: +$('#nsL').value || 6300, kerf: +$('#nsK').value || 0, edge: +$('#nsE').value || 0 };
      run();
    });
  }
  function exportIfc() { try { var f = IFC.fromBuilding(R, DET); download(fileBase() + '_BIM.ifc', f.text, 'application/x-step'); status('IFC4 BIM model exported – ' + Object.keys(f.counts).map(function (k) { return f.counts[k] + ' ' + k.replace('IFC', '').toLowerCase(); }).join(', '), 'ok'); } catch (e) { alert('IFC export failed: ' + e.message); } }
  function downloadBytes(name, bytes, type) { download(name, bytes, type); }
  function csv(rows) { return rows.map(function (r) { return r.map(function (c) { c = String(c === undefined ? '' : c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\n'); }
  function download(name, text, type) {
    var b = new Blob([text], { type: type || 'text/plain' }), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function fileBase() { return (R.inp.jobNo || 'steel') .replace(/[^\w-]+/g, '_'); }
  function exportCSV(kind) {
    var B = DET.bom, rows;
    if (kind === 'bom') {
      rows = [['Mark', 'Part', 'Description', 'Profile', 'Qty per assy', 'Assemblies', 'Total qty', 'L (mm)', 'B (mm)', 'Wt each (kg)', 'Total wt (kg)']];
      DET.marks.forEach(function (m) { m.parts.forEach(function (p) { rows.push([m.mark, p.part, p.desc, p.profile, p.qty, m.qty, p.qty * m.qty, p.L, p.B, fx(p.unitWt, 2), fx(p.wt * m.qty, 1)]); }); });
    } else if (kind === 'proc') {
      rows = [['Item', 'kg/m', 'Pieces', 'Net length (m)', 'Net wt (kg)', 'Bars', 'Buy wt (kg)', 'In stock (m)', 'Shortfall (m)']];
      B.sections.forEach(function (x) { rows.push([x.name, x.kgm, x.nPieces, fx(x.len, 2), fx(x.wt, 1), x.coldFormed ? 'roll-formed' : x.bars, fx(x.buyWt, 1), x.avail === null ? '' : x.avail, x.short === null ? '' : fx(x.short, 2)]); });
      B.plates.forEach(function (p) { rows.push([p.name, '', p.pieces, 'area ' + fx(p.area, 2) + ' m2', fx(p.wt, 1), '', '', '', '']); });
    } else if (kind === 'bolts') {
      rows = [['Bolt', 'Grade', 'Used at', 'Net qty', 'Qty with 5% spare']];
      DET.bolts.forEach(function (b) { rows.push([b.key, b.grade, b.use.join('; '), b.qty, b.qtySpare]); });
      rows.push(['Anchor M' + DET.anchors.d + ' x ' + DET.anchors.L, DET.anchors.grade, 'Foundation', DET.anchors.qty, Math.ceil(DET.anchors.qty * 1.05)]);
    } else {
      rows = [['Section', 'Bar no', 'Cuts (mm)', 'Offcut (mm)']];
      B.sections.forEach(function (x) { (x.plan || []).forEach(function (bar, i) { rows.push([x.name, i + 1, bar.cuts.join(' + '), Math.max(0, R.inp.stockLength * 1000 - bar.cuts.reduce(function (a, c) { return a + c + 3; }, 0))]); }); });
    }
    download(fileBase() + '_' + kind + '.csv', csv(rows), 'text/csv');
  }

  /* ---------------- 7. Drawings ---------------- */
  /** associative dimension edited on a drawing: change the building input it comes from, re-design, redraw */
  function dimChange(b, v) {
    var inp = state.inp, W = +inp.width * 1000, H = +inp.eaveHeight * 1000, ch = {}, m = v / 1000;
    if (b.k === 'width') { if (v < 3000 || v > 80000) return 'Span must be 3 000 – 80 000 mm.'; ch.width = m; }
    else if (b.k === 'eaveHeight') { if (v < 2000 || v > 40000) return 'Eave height must be 2 000 – 40 000 mm.'; ch.eaveHeight = m; }
    else if (b.k === 'ridge' || b.k === 'rise') { var rise = b.k === 'ridge' ? v - H : v; if (rise <= 0) return 'The ridge must be above the eave (' + H + ' mm).'; var n = W / 2 / rise; if (n < 1.5 || n > 60) return 'That gives a slope of 1:' + n.toFixed(1) + ' – keep it between 1:1.5 and 1:60.'; ch.slopeRatio = Math.round(n * 100) / 100; }
    else if (b.k === 'bay') { var nb = R && R.geom ? R.geom.nBays : Math.round(+inp.length / +inp.baySpacing); if (v < 2000 || v > 15000) return 'Bay spacing must be 2 000 – 15 000 mm.'; ch.baySpacing = m; ch.length = Math.round(nb * v) / 1000; }
    else if (b.k === 'length') { if (v < 3000) return 'Length must be at least 3 000 mm.'; ch.length = m; }
    else if (b.k === 'gableColSpacing') { if (v < 2000 || v > 12000) return 'Gable column spacing must be 2 000 – 12 000 mm.'; ch.gableColSpacing = m; }
    else return 'This dimension is not editable.';
    var no = SHEETS[curSheet] && SHEETS[curSheet].no;
    Object.keys(ch).forEach(function (k) { state.inp[k] = ch[k]; }); state.override = {}; save(); renderInput(); renderStock(); run();
    var idx = SHEETS.map(function (s) { return s.no; }).indexOf(no); if (idx >= 0 && idx !== curSheet) { curSheet = idx; renderDrawings(); }
    status2('✎ ' + Object.keys(ch).map(function (k) { return k + ' = ' + ch[k]; }).join(', ') + ' – re-designed and all drawings updated.');
  }
  function status2(msg) { var el = $('#status'); if (el && el.firstChild) el.firstChild.innerHTML = msg + '<br>' + el.firstChild.innerHTML; }

  function renderDrawings() {
    var h = '<div class="viewer"><div class="bar"><button class="small" id="dPrev">◀</button><b id="dName"></b><button class="small" id="dNext">▶</button><span class="dimhint">✎ click an underlined dimension to change it</span><span style="flex:1"></span>' +
      '<button class="small primary" id="dPdf">⬇ PDF (all sheets)</button><button class="small" id="dSvg">⬇ SVG</button><button class="small" id="dDxf">⬇ DXF (this sheet)</button><button class="small" id="dDxfAll">⬇ DXF (all sheets)</button><button class="small" id="dIfc">⬇ IFC (BIM)</button><button class="small primary" id="dPrint">🖨 Print / PDF all (A3)</button></div><div id="dView"></div></div>';
    h += '<div class="sheetlist">' + SHEETS.map(function (s, i) { return '<div class="thumb" data-sh="' + i + '">' + s.svg() + '<div class="cap"><b>' + esc(s.no) + '</b><span class="muted">' + esc(s.title.replace('Fabrication drawing – ', 'Fab ')) + '</span></div></div>'; }).join('') + '</div>';
    $('#tab-drawings').innerHTML = h;
    function show() { $('#dView').innerHTML = SHEETS[curSheet].svg(); $('#dName').textContent = SHEETS[curSheet].no + ' – ' + SHEETS[curSheet].title + '  (' + (curSheet + 1) + '/' + SHEETS.length + ')'; }
    show();
    if (Drawings.editable) Drawings.editable($('#dView'), dimChange);
    $('#dPrev').onclick = function () { curSheet = (curSheet + SHEETS.length - 1) % SHEETS.length; show(); };
    $('#dNext').onclick = function () { curSheet = (curSheet + 1) % SHEETS.length; show(); };
    $('#dSvg').onclick = function () { download(SHEETS[curSheet].no + '.svg', SHEETS[curSheet].svg({ width: '420mm', height: '297mm' }), 'image/svg+xml'); };
    $('#dDxf').onclick = function () { download(SHEETS[curSheet].no + '.dxf', SHEETS[curSheet].dxf(), 'application/dxf'); };
    $('#dIfc').onclick = exportIfc;
    $('#dDxfAll').onclick = function () { download(fileBase() + '_all_drawings.dxf', Drawings.dxfAll(SHEETS), 'application/dxf'); };
    $('#dPrint').onclick = function () { printSheets(); };
    $('#dPdf').onclick = function () { PDFExport.download(SHEETS, fileBase() + '_drawings.pdf', R.inp.projectName); };
    $$('#tab-drawings [data-sh]').forEach(function (el) { el.addEventListener('click', function () { curSheet = +el.getAttribute('data-sh'); show(); window.scrollTo({ top: 0, behavior: 'smooth' }); }); });
  }
  function printSheets() {
    $('#printArea').innerHTML = SHEETS.map(function (s) { return '<div class="psheet">' + s.svg({ width: '420mm', height: '296mm' }) + '</div>'; }).join('');
    setTimeout(function () { window.print(); }, 50);
  }

  /* ---------------- 8. Report ---------------- */
  function renderReport() {
    var inp = R.inp, g = R.geom, L = R.loads, G = R.groups, s = DET.bom.summary, c = DET.conns;
    var h = '<div style="margin-bottom:10px"><button class="primary" id="rPrint">🖨 Print / save PDF</button> <button id="rHtml">⬇ Download report (HTML)</button></div><div class="report" id="reportBody">';
    h += '<h1>' + esc(inp.projectName) + '</h1><div class="muted">Structural design report – steel portal-frame building · Job ' + esc(inp.jobNo) + ' · ' + new Date().toLocaleDateString('en-IN') + '</div>';
    h += '<table style="margin-top:10px">' + tr('Client', esc(inp.client || '–')) + tr('Location', esc(inp.location || '–')) + tr('Designed / Checked / Approved', esc((inp.designer || '–') + ' / ' + (inp.checker || '–') + ' / ' + (inp.approver || '–'))) + '</table>';
    h += '<h2>1. Building data</h2><table>' + tr('Length × width (span)', fx(g.L, 3) + ' m × ' + fx(g.W, 3) + ' m') + tr('Eave / ridge height', fx(g.H, 3) + ' / ' + fx(g.hRidge, 3) + ' m') +
      tr('Roof slope', '1:' + inp.slopeRatio + ' (' + fx(g.thetaDeg, 2) + '°)') + tr('Frames', g.nFrames + ' nos @ ' + fx(g.bay, 3) + ' m') + tr('Column base', inp.baseType) + tr('Steel', inp.grade + ' to IS 2062') + '</table>';
    h += '<h2>2. Loads</h2><table>' + tr('Roof dead load (IS 875-1)', fx(L.dead.roof, 3) + ' kN/m²') + tr('Roof imposed load (IS 875-2)', fx(L.live.roof, 3) + ' kN/m²') +
      tr('Vb, Vz, pz, pd (IS 875-3)', L.wind.Vb + ' m/s, ' + fx(L.wind.Vz, 2) + ' m/s, ' + fx(L.wind.pz, 3) + ', ' + fx(L.wind.pd, 3) + ' kN/m²') +
      tr('Seismic Z, I, R, Sa/g, Ah (IS 1893)', L.seismic.Z + ', ' + L.seismic.I + ', ' + L.seismic.R + ', ' + fx(L.seismic.Sa, 3) + ', ' + fx(L.seismic.Ah, 4)) + '</table>';
    h += '<h2>3. Load combinations</h2><p class="small">' + R.combos.map(function (x) { return x.id + ': ' + esc(x.desc); }).join(' · ') + '</p>';
    h += '<h2>4. Frame analysis</h2><div class="svgwrap">' + Drawings.frameDiagram(R, R.combos.findIndex(function (x) { return x.id === R.frame.rafRes.combo; }), 'BMD') + '</div>';
    h += '<table>' + tr('Apex deflection (LL) / limit', fx(R.frame.serv.apex, 1) + ' / ' + fx(R.frame.serv.apexLim, 1) + ' mm') + tr('Eave sway (WL) / limit', fx(R.frame.serv.sway, 1) + ' / ' + fx(R.frame.serv.swayLim, 1) + ' mm') + '</table>';
    h += '<h2>5. Member design (IS 800:2007)</h2>';
    R.groupDefs.forEach(function (gr) {
      var x = G[gr.id]; if (!x) return;
      h += '<h3 style="font-size:14px;margin:14px 0 4px">' + esc(gr.label) + ' – ' + esc(x.sec.name) + ' – utilisation ' + fx(x.res.util) + ' ' + (x.pass ? '<span class="pill ok">OK</span>' : '<span class="pill bad">FAIL</span>') + '</h3>' + checksTable(x.res);
    });
    h += '<h2>6. Connections</h2><table>' + tr('Base plate BP1', c.base.L + ' × ' + c.base.B + ' × ' + c.base.t + ', ' + c.base.nb + ' × M' + c.base.d + ' Gr ' + c.base.grade + ', Ld ' + c.base.Ld) +
      (c.knee ? tr('Knee EP1', c.knee.Bw + ' × ' + c.knee.H + ' × ' + c.knee.tp + ', ' + c.knee.nBolts + ' × M' + c.knee.d + ' Gr ' + c.knee.grade + ' (interaction ' + fx(c.knee.inter) + ')') +
      tr('Apex EP2', c.apex.Bw + ' × ' + c.apex.H + ' × ' + c.apex.tp + ', ' + c.apex.nBolts + ' × M' + c.apex.d + ' Gr ' + c.apex.grade + ' (interaction ' + fx(c.apex.inter) + ')') : '') + (c.bearing ? tr('Truss bearing', c.bearing.L + ' × ' + c.bearing.B + ' × ' + c.bearing.t + ', ' + c.bearing.n + ' × M20') + tr('Truss gussets', DET.truss.gmarks.length + ' marks, PL ' + DET.truss.gmarks.map(function (m) { return m.gs.t; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join('/') + ' mm') : '') + (c.splice ? tr('PEB splice SP1', c.splice.Bw + ' × ' + c.splice.H + ' × ' + c.splice.tp + ', ' + c.splice.nBolts + ' × M' + c.splice.d) : '') +
      tr('Roof bracing gusset GP1', c.rbGusset.L + ' × ' + c.rbGusset.B + ' × ' + c.rbGusset.t) + tr('Wall bracing gusset GP2', c.wbGusset.L + ' × ' + c.wbGusset.B + ' × ' + c.wbGusset.t) + '</table>';
    h += '<h2>7. Quantities</h2><table>' + tr('Sections', kg(s.secWt) + ' kg') + tr('Plates', kg(s.plWt) + ' kg') + tr('Bolts', kg(s.boltWt) + ' kg') + tr('<b>Net steel</b>', '<b>' + kg(s.netWt) + ' kg (' + fx(s.perM2, 1) + ' kg/m²)</b>') + tr('Procurement incl. offcuts', kg(s.buyWt) + ' kg') + '</table>';
    h += '<h2>8. Codes referred</h2><p class="small">' + Codes.CODES.map(function (grp) { return grp.items.map(function (i) { return esc(i[0]); }).join(', '); }).join('; ') + '. BIS may issue amendments or revisions – verify the applicable edition before use.</p>';
    h += '<h2>9. Limitations</h2><ul class="small"><li>Linear-elastic first-order analysis of a typical interior frame; second-order (P-Δ) effects are covered through effective-length design – confirm λcr for slender frames.</li><li>Cold-formed purlins/girts are checked on gross elastic properties; verify effective section per IS 801 / manufacturer tables.</li><li>No crane, mezzanine or special loads. Foundations are not designed.</li><li>Section properties of ISMB/ISWB/ISHB/ISMC are from IS 808 tables; others are computed from nominal dimensions.</li><li>This is a design aid – all output must be checked and signed by a qualified structural engineer.</li></ul>';
    h += '</div>';
    $('#tab-report').innerHTML = h;
    $('#rPrint').onclick = function () { $('#printArea').innerHTML = '<div class="preport">' + $('#reportBody').outerHTML + '</div>'; setTimeout(function () { window.print(); }, 50); };
    $('#rHtml').onclick = function () {
      var css = Array.prototype.map.call(document.styleSheets, function (ss) { try { return Array.prototype.map.call(ss.cssRules, function (r) { return r.cssText; }).join('\n'); } catch (e) { return ''; } }).join('\n');
      download(fileBase() + '_design_report.html', '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(inp.projectName) + ' – design report</title><style>' + css + '</style></head><body>' + $('#reportBody').outerHTML + '</body></html>', 'text/html');
    };
  }

  /* ---------------- Codes ---------------- */
  function renderCodes() {
    var lbl = { applied: '<span class="pill ok">applied</span>', drawings: '<span class="pill dw">on drawings</span>', reference: '<span class="pill ref">reference</span>' };
    var h = '<div class="card"><h3>Indian Standard codes and SP references for structural steel buildings</h3><p class="muted small">“applied” = implemented in the calculations; “on drawings” = used for fabrication / erection notes; “reference” = cited but not computed in this version. BIS may issue amendments or revisions, so verify the applicable edition before using a code for design. SP 6 is a reference handbook series; current section properties come from IS 808 and members are designed to IS 800.</p></div>';
    Codes.CODES.forEach(function (grp) {
      h += '<div class="card codegrp"><h3>' + esc(grp.group) + '</h3><table><tr><th style="width:170px">Code</th><th style="width:28%">Title</th><th style="width:100px">Use</th><th>How it is used in this app</th></tr>' +
        grp.items.map(function (i) { return '<tr><td><b>' + esc(i[0]) + '</b></td><td>' + esc(i[1]) + '</td><td>' + lbl[i[2]] + '</td><td class="small">' + esc(i[3]) + '</td></tr>'; }).join('') + '</table></div>';
    });
    if (window.Validate) {
      var vr = Validate.run(), np = vr.filter(function (r) { return r.pass; }).length;
      h = '<div class="card"><h3>✅ Validation pack <span class="muted small">run live on every start – solver & code formulae vs closed-form answers</span> <span class="pill ' + (np === vr.length ? 'ok' : 'bad') + '">' + np + ' / ' + vr.length + ' pass</span></h3><table><tr><th>Group</th><th>Problem</th><th>Reference</th><th class="num">Expected</th><th class="num">This app</th><th>Unit</th><th class="num">Error</th><th></th></tr>' +
        vr.map(function (r) { return '<tr><td class="small">' + esc(r.group) + '</td><td>' + esc(r.name) + '</td><td class="small muted">' + esc(r.ref) + '</td><td class="num">' + r.expected.toFixed(3) + '</td><td class="num">' + r.got.toFixed(3) + '</td><td>' + esc(r.unit) + '</td><td class="num">' + (r.err * 100).toFixed(2) + ' %</td><td>' + (r.pass ? '<span class="pill ok">PASS</span>' : '<span class="pill bad">FAIL</span>') + '</td></tr>'; }).join('') + '</table></div>' + h;
    }
    $('#tab-codes').innerHTML = h;
  }

  /* ---------------- wiring ---------------- */
  var m3dDirty = true, v3 = null, girderInit = false;
  function render3D() {
    if (!R) return; m3dDirty = false;
    $('#tab-model3d').innerHTML = '<div class="cadbar"><button class="small" data-p="iso">Isometric</button><button class="small" data-p="front">Front</button><button class="small" data-p="top">Plan</button><button class="small" data-p="side">Gable end</button><span class="muted small">left-drag orbit · right/shift-drag pan · wheel zoom · colours: columns blue, rafters/trusses orange, purlins green, bracing pink</span></div><canvas id="b3d" class="c3d" style="height:640px"></canvas>';
    v3 = new View3D($('#b3d'), View3D.buildingSegments(R), { label: (R.inp.projectName || '') + ' – ' + { PORTAL: 'portal frame', PEB: 'PEB', TRUSS: 'truss' }[R.system] + ' building ' + R.geom.L + ' × ' + R.geom.W + ' m' });
    $$('#tab-model3d [data-p]').forEach(function (x) { x.onclick = function () { v3.preset(x.getAttribute('data-p')); }; });
  }
  $$('#tabs button').forEach(function (b) {
    b.addEventListener('click', function () {
      $$('#tabs button').forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active');
      $$('.tab').forEach(function (x) { x.classList.remove('active'); }); $('#tab-' + b.getAttribute('data-tab')).classList.add('active');
      var tb = b.getAttribute('data-tab');
      if (tb === 'girder' && !girderInit) { girderInit = true; GirderUI.init(); }
      if (tb === 'modeller') ModellerUI.init();
      if (tb === 'db') renderDB();
      if (tb === 'handbook') HandbookUI.init();
      if (tb === 'model3d') { if (m3dDirty || !v3) render3D(); else v3.draw(); }
      $('#status').style.display = tb === 'girder' || tb === 'modeller' || tb === 'handbook' || tb === 'home' ? 'none' : '';
    });
  });
  $('#btnRun').onclick = run;
  $('#btnSave').onclick = function () { download(((state.inp.jobNo || 'project') + '').replace(/[^\w-]+/g, '_') + '.steel.json', JSON.stringify({ inp: state.inp, stock: state.stock, override: state.override }, null, 1), 'application/json'); };
  $('#fileOpen').onchange = function (e) {
    var f = e.target.files[0]; if (!f) return; var rd = new FileReader();
    rd.onload = function () { try { var s = JSON.parse(rd.result); var d = defaults(); state = { inp: Object.assign(d.inp, s.inp || {}), stock: s.stock || d.stock, override: s.override || {} }; save(); renderInput(); renderStock(); run(); } catch (err) { status('Could not open file: ' + esc(err.message), 'bad'); } };
    rd.readAsText(f);
  };
  $('#btnReset').onclick = function () { if (confirm('Reset all inputs and stock to defaults?')) { state = defaults(); save(); renderInput(); renderStock(); run(); } };

  /* ---------------- SQL project database (SQLite, stored on this PC) ---------------- */
  function snapshot(name) {
    var mem = window.GirderUI && GirderUI.snapshot ? GirderUI.snapshot() : null, mod = window.ModellerUI && ModellerUI.snapshot ? ModellerUI.snapshot() : null;
    return { name: name, client: state.inp.client, location: state.inp.location, jobNo: state.inp.jobNo, system: state.inp.system,
      building: { inp: state.inp, stock: state.stock, override: state.override },
      member: mem ? mem.state : JSON.parse(localStorage.getItem('is-girder-v1') || 'null'), modeller: mod ? mod.model : JSON.parse(localStorage.getItem('is-modeller-v1') || 'null'),
      results: { building: { R: R, DET: DET, SHEETS: SHEETS }, member: mem, modeller: mod } };
  }
  function dbErr(e) { status('Database: ' + esc(e.message || e), 'bad'); console.error(e); }
  var lastQ = null;
  function renderDB() {
    var el = $('#tab-db');
    if (!window.SteelDB) { el.innerHTML = '<div class="card">SQLite engine not loaded.</div>'; return; }
    if (!SteelDB.isReady()) { el.innerHTML = '<div class="card">Opening SQL database…</div>'; SteelDB.init().then(renderDB).catch(dbErr); return; }
    var bar = '<div class="subtabs" id="dbSubs" style="margin-bottom:10px">' + [['proj', '🗄 Projects & SQL console'], ['stock', '📦 Stock register'], ['est', '💰 Cost estimate'], ['srv', '🌐 Office server (multi-user)']].map(function (t) { return '<button data-dbs="' + t[0] + '"' + (t[0] === dbSub ? ' class="active"' : '') + '>' + t[1] + '</button>'; }).join('') + '</div>';
    function bindSubs() { $$('#dbSubs [data-dbs]').forEach(function (b) { b.onclick = function () { dbSub = b.getAttribute('data-dbs'); renderDB(); }; }); }
    if (dbSub !== 'proj') {
      el.innerHTML = bar + '<div id="dbBody"></div>'; bindSubs();
      var fn = { stock: DBUI.stock, est: DBUI.estimate, srv: DBUI.server }[dbSub];
      try { fn($('#dbBody'), dbCtx); } catch (e) { dbErr(e); }
      return;
    }
    var pl = SteelDB.listProjects(), tb = SteelDB.tables();
    var h = bar + '<div class="card"><h3>🗄 Project database <span class="muted small">SQLite 3 · ' + SteelDB.sizeKB() + ' KB · stored on this PC (nothing uploaded) · ' + pl.length + ' projects</span></h3>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><input id="dbName" placeholder="Project name" value="' + esc(state.inp.projectName || '') + '" style="flex:1;min-width:220px"><button class="primary" id="dbSave">💾 Save current project to database</button>' +
      '<button id="dbExport" title="Download the whole database as a .sqlite file – opens in DB Browser for SQLite, DBeaver, sqlite3, Excel/Access via ODBC">⬇ Export .sqlite</button><label class="btn" title="Open a .sqlite database file (replaces the current database)">⬆ Open .sqlite<input type="file" id="dbImport" accept=".sqlite,.db,.sqlite3" hidden></label></div>' +
      '<p class="small muted">Saving stores the inputs of all three modules plus the results: member list with utilisation, BOM lines, drawing register and stock. Use the SQL console below to query across projects.</p>' +
      '<table><tr><th>ID</th><th>Name</th><th>Client</th><th>Location</th><th>System</th><th class="num">Steel (t)</th><th class="num">Members</th><th class="num">Max util</th><th class="num">Sheets</th><th>Modified</th><th></th></tr>' +
      (pl.length ? pl.map(function (p) { return '<tr><td>' + p.id + '</td><td><b>' + esc(p.name) + '</b></td><td>' + esc(p.client || '') + '</td><td>' + esc(p.location || '') + '</td><td>' + esc(p.system || '') + '</td><td class="num">' + (p.steel_t === null ? '–' : fmt(p.steel_t, 2)) + '</td><td class="num">' + p.members + '</td><td class="num">' + (p.max_util === null ? '–' : fmt(p.max_util, 2)) + '</td><td class="num">' + p.sheets + '</td><td class="small">' + esc(p.modified) + '</td><td><button class="small" data-dbo="' + p.id + '">Open</button> <button class="small" data-dbq="' + p.id + '">BOM</button> <button class="small" data-dbd="' + p.id + '">Delete</button></td></tr>'; }).join('') : '<tr><td colspan="11" class="muted">No projects yet – click “Save current project”.</td></tr>') + '</table></div>' +
      '<div class="card"><h3>SQL console <span class="muted small">any SQLite statement · Ctrl+Enter runs</span></h3><div style="display:flex;gap:10px;flex-wrap:wrap"><div style="min-width:220px"><b class="small">Tables & views</b><div class="small">' +
      tb.map(function (t) { return '<div><a href="#" data-dbt="' + esc(t.name) + '">' + (t.type === 'view' ? '👁 ' : '▦ ') + esc(t.name) + '</a> <span class="muted">' + t.rows + '</span></div>'; }).join('') + '</div></div>' +
      '<div style="flex:1;min-width:320px"><select id="dbSample"><option value="">— example queries —</option>' + SteelDB.SAMPLES.map(function (q, i) { return '<option value="' + i + '">' + esc(q[0]) + '</option>'; }).join('') + '</select>' +
      '<textarea id="dbSql" class="mono" style="width:100%;height:110px;margin-top:6px">' + esc(lastQ || SteelDB.SAMPLES[0][1]) + '</textarea><div style="display:flex;gap:6px;margin:6px 0"><button class="primary" id="dbRun">▶ Run SQL</button><button id="dbCsv">⬇ Result as CSV</button><span id="dbMsg" class="small muted"></span></div><div id="dbRes" class="tablewrap" style="max-height:420px;overflow:auto"></div></div></div></div>';
    el.innerHTML = h; bindSubs();
    var last = null;
    function runQ() {
      var q = $('#dbSql').value; lastQ = q; var t0 = performance.now();
      try {
        var res = SteelDB.exec(q), r0 = res[res.length - 1]; last = r0;
        $('#dbMsg').textContent = (r0 ? r0.values.length + ' rows' : 'OK – statement executed') + ' · ' + Math.round(performance.now() - t0) + ' ms';
        $('#dbRes').innerHTML = r0 ? '<table><tr>' + r0.columns.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr>' + r0.values.slice(0, 2000).map(function (v) { return '<tr>' + v.map(function (x) { return '<td' + (typeof x === 'number' ? ' class="num"' : '') + '>' + esc(x === null ? 'NULL' : typeof x === 'number' && x % 1 ? Math.round(x * 1000) / 1000 : x) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>' : '';
      } catch (e) { $('#dbMsg').innerHTML = '<span style="color:var(--bad)">' + esc(e.message) + '</span>'; $('#dbRes').innerHTML = ''; }
    }
    $('#dbRun').onclick = runQ;
    $('#dbSql').onkeydown = function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runQ(); } };
    $('#dbSample').onchange = function (e) { if (e.target.value === '') return; $('#dbSql').value = SteelDB.SAMPLES[+e.target.value][1]; runQ(); };
    $('#dbCsv').onclick = function () { if (!last) return; var rows = [last.columns].concat(last.values); download('query.csv', rows.map(function (r) { return r.map(function (c) { c = c === null ? '' : String(c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\n'), 'text/csv'); };
    $$('[data-dbt]').forEach(function (a) { a.onclick = function (e) { e.preventDefault(); $('#dbSql').value = 'SELECT * FROM "' + a.getAttribute('data-dbt') + '" LIMIT 200;'; runQ(); }; });
    $$('[data-dbq]').forEach(function (b) { b.onclick = function () { $('#dbSql').value = 'SELECT module, mark, description, profile, qty, length_mm, width_mm, ROUND(unit_kg,2) AS kg_each, ROUND(total_kg,1) AS kg FROM bom WHERE project_id = ' + (+b.getAttribute('data-dbq')) + ' ORDER BY module, mark;'; runQ(); }; });
    $('#dbSave').onclick = function () {
      var nm = $('#dbName').value.trim() || state.inp.projectName || 'Project';
      try { var id = SteelDB.saveProject(snapshot(nm)); status('✔ Saved “' + esc(nm) + '” to the SQL database (project id ' + id + ').', 'ok'); renderDB(); } catch (e) { dbErr(e); }
    };
    $$('[data-dbo]').forEach(function (b) { b.onclick = function () {
      var p = SteelDB.loadProject(+b.getAttribute('data-dbo'));
      if (!confirm('Open “' + (p.project && p.project.name) + '”? Current unsaved inputs will be replaced.')) return;
      if (p.building) localStorage.setItem(KEY, JSON.stringify(p.building));
      if (p.member) localStorage.setItem('is-girder-v1', JSON.stringify(p.member));
      if (p.modeller) localStorage.setItem('is-modeller-v1', JSON.stringify(p.modeller));
      setTimeout(function () { location.reload(); }, 300);
    }; });
    $$('[data-dbd]').forEach(function (b) { b.onclick = function () { if (!confirm('Delete this project from the database?')) return; SteelDB.deleteProject(+b.getAttribute('data-dbd')); renderDB(); }; });
    $('#dbExport').onclick = function () { var bl = new Blob([SteelDB.exportBytes()], { type: 'application/x-sqlite3' }), a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = 'steel_projects_' + new Date().toISOString().slice(0, 10) + '.sqlite'; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 300); };
    $('#dbImport').onchange = function (e) { var f = e.target.files[0]; if (!f) return; if (!confirm('Replace the current database with ' + f.name + '? Export a backup first if needed.')) return; var rd = new FileReader(); rd.onload = function () { try { SteelDB.importBytes(rd.result); status('✔ Database ' + esc(f.name) + ' opened.', 'ok'); renderDB(); } catch (er) { dbErr(er); } }; rd.readAsArrayBuffer(f); };
  }
  function fmt(x, d) { return Number(x).toFixed(d); }
  var dbSub = 'proj';
  var dbCtx = {
    status: function (m, k) { status(m, k); },
    useStock: function (rows) { var n = 0; state.stock = state.stock || { items: {}, families: {} }; state.stock.items = state.stock.items || {}; rows.forEach(function (r) { if (!Sections.get(r.section)) return; state.stock.items[r.section] = Object.assign({}, state.stock.items[r.section] || {}, { on: true, qty: r.qty, L: r.L }); n++; }); save(); renderStock(); return n; },
    saveCurrent: function () { var nm = state.inp.projectName || 'Project'; var id = SteelDB.saveProject(snapshot(nm)); status('✔ Saved “' + esc(nm) + '” (project id ' + id + ')', 'ok'); return id; },
    buildingFoundations: function (b) { var R2 = Engine.run(b.inp, b.stock, b.override), D2 = Detailing.detail(R2, b.stock); return Foundation.forBuilding(R2, D2); }
  };
  function showProjects() { var b = document.querySelector('#tabs button[data-tab=db]'); if (b) b.click(); }
  $('#btnProj').onclick = showProjects;
  if (window.SteelDB) SteelDB.init().then(function () { var c = SteelDB.setting('company'); if (c && !localStorage.getItem(CKEY0)) { localStorage.setItem(CKEY0, c); Drawings.company = JSON.parse(c); } }).catch(function (e) { console.warn(e); });
  /* ---------------- company / report template title block ---------------- */
  var CKEY = CKEY0;
  function loadCo() { try { Drawings.company = JSON.parse(localStorage.getItem(CKEY)) || null; } catch (e) { Drawings.company = null; } }
  loadCo();
  $('#btnCo').onclick = function () {
    var c = Drawings.company || {}, m = $('#projModal');
    var fl = [['name', 'Company / consultant name', 'e.g. ABC Structural Consultants'], ['logo', 'Logo initials (up to 4 letters)', 'ABC'], ['address', 'Address line', 'Plot 12, Industrial Area, Bokaro'], ['client', 'Default client', ''], ['designer', 'Drawn / designed by', ''], ['checker', 'Checked by', ''], ['approver', 'Approved by', ''], ['rev', 'Revision', '0'], ['note', 'Footer note (e.g. confidentiality)', 'Do not scale. All dimensions in mm.']];
    m.innerHTML = '<div class="mbox"><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">🏢 Drawing title block / report template</h3><button id="coClose">✕</button></div><p class="small muted">Printed on every A3 sheet (PDF, SVG, DXF, print) of the building, member designer and 3D modeller. Stored on this PC.</p><div class="row2">' +
      fl.map(function (f) { return '<div class="field"><label>' + f[1] + '</label><input data-co="' + f[0] + '" value="' + esc(c[f[0]] || '') + '" placeholder="' + esc(f[2]) + '"></div>'; }).join('') +
      '</div><div style="display:flex;gap:6px;margin-top:8px"><button class="primary" id="coSave">Save & redraw</button><button id="coClear">Clear</button></div></div>';
    m.hidden = false;
    $('#coClose').onclick = function () { m.hidden = true; };
    $('#coClear').onclick = function () { localStorage.removeItem(CKEY); if (window.SteelDB && SteelDB.isReady()) SteelDB.setting('company', null); loadCo(); m.hidden = true; run(); };
    $('#coSave').onclick = function () { var o = {}; $$('#projModal [data-co]').forEach(function (e) { if (e.value.trim()) o[e.getAttribute('data-co')] = e.value.trim(); }); localStorage.setItem(CKEY, JSON.stringify(o)); if (window.SteelDB && SteelDB.isReady()) SteelDB.setting('company', JSON.stringify(o)); loadCo(); m.hidden = true; run(); if (window.GirderUI && GirderUI.refresh) GirderUI.refresh(); };
  };
  window.AppAPI = { setInputs: function (o) { Object.keys(o).forEach(function (k) { state.inp[k] = o[k]; }); state.override = {}; save(); renderInput(); renderStock(); run(); },
    selectTruss: function (tt) {
    state.inp.system = 'TRUSS'; state.inp.trussType = tt; state.override = {}; state.inp.slopeRatio = tt === 'PARALLEL' ? 10 : 4;
    save(); renderInput(); renderStock(); run(); var b = document.querySelector('#tabs button[data-tab=input]'); if (b) b.click(); window.scrollTo(0, 0);
  } };
  renderInput(); renderStock(); renderCodes(); run();
})();
