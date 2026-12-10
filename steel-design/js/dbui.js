/* Database tab: stock register and cost estimate screens (SQL-backed). */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fx(x, d) { return x === null || x === undefined || isNaN(x) ? '–' : Number(x).toFixed(d === undefined ? 1 : d); }
  function dl(name, text, type) { var bl = new Blob([text], { type: type }), a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 300); }
  function csv(rows) { return rows.map(function (r) { return r.map(function (c) { c = c === null || c === undefined ? '' : String(c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\n'); }
  function projOpts(sel) { return SteelDB.rows('SELECT id, name FROM project ORDER BY modified DESC').map(function (p) { return '<option value="' + p.id + '"' + (+sel === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join(''); }
  var st = { pid: null, plan: null, est: null, filter: '' };

  /* ---------------- stock register ---------------- */
  function stock(el, ctx) {
    var onHand = SteelDB.rows('SELECT * FROM v_stock_on_hand'), items = SteelDB.rows("SELECT * FROM stock_item WHERE qty > 0" + (st.filter ? " AND section LIKE ?" : '') + ' ORDER BY section, length_mm DESC', st.filter ? ['%' + st.filter + '%'] : undefined);
    var tx = SteelDB.rows('SELECT t.*, p.name AS project FROM stock_txn t LEFT JOIN project p ON p.id = t.project_id ORDER BY t.id DESC LIMIT 60');
    var totKg = onHand.reduce(function (a, r) { return a + (r.kg || 0); }, 0), totVal = onHand.reduce(function (a, r) { return a + (r.value_inr || 0); }, 0);
    var secList = Sections.LIB.map(function (s) { return '<option>' + esc(s.name) + '</option>'; }).join('') + Sections.PLATES.map(function (t) { return '<option>PL' + t + '</option>'; }).join('');
    var h = '<div class="card"><h3>📦 Stock register <span class="muted small">' + onHand.length + ' sections · ' + fx(totKg / 1000, 2) + ' t on hand · ' + Estimate.inr(totVal) + '</span></h3>' +
      '<datalist id="secDL">' + secList + '</datalist><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:6px;align-items:end">' +
      [['section', 'Section / plate', 'ISMB 300', 'list="secDL"'], ['grade', 'Grade', 'E250'], ['length_mm', 'Length mm', '12000', 'type="number"'], ['width_mm', 'Width mm (plates)', '', 'type="number"'], ['qty', 'Qty (nos)', '10', 'type="number"'], ['rate_kg', 'Rate ₹/kg', '62', 'type="number"'], ['location', 'Location / bay', 'Yard A'], ['heat_no', 'Heat / TC no.', ''], ['supplier', 'Supplier / GRN', ''], ['received', 'Received', new Date().toISOString().slice(0, 10), 'type="date"']]
        .map(function (f) { return '<div class="field" style="margin:0"><label>' + f[1] + '</label><input data-rc="' + f[0] + '" placeholder="' + esc(f[2]) + '" ' + (f[3] || '') + (f[0] === 'received' || f[0] === 'grade' ? ' value="' + esc(f[2]) + '"' : '') + '></div>'; }).join('') +
      '<button class="primary" id="stRecv">＋ Receive into stock</button></div>' +
      '<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap"><button id="stToBld" title="Mark these sections available (with quantities) in the Building designer steel-stock list">→ Use this stock in Building design</button><button id="stCsv">⬇ Stock CSV</button><label class="btn">⬆ Import CSV<input type="file" id="stImp" accept=".csv" hidden></label><span class="small muted">CSV columns: section, grade, length_mm, width_mm, qty, rate_kg, location, heat_no, supplier</span></div></div>';
    h += '<div class="card"><h3>On hand by section</h3><div class="tablewrap" style="max-height:260px;overflow:auto"><table><tr><th>Section</th><th>Grade</th><th class="num">Lots</th><th class="num">Pieces</th><th class="num">Total m</th><th class="num">kg</th><th class="num">Value</th></tr>' +
      (onHand.length ? onHand.map(function (r) { return '<tr><td><b>' + esc(r.section) + '</b></td><td>' + esc(r.grade) + '</td><td class="num">' + r.lots + '</td><td class="num">' + r.pieces + '</td><td class="num">' + fx(r.total_m, 1) + '</td><td class="num">' + fx(r.kg, 0) + '</td><td class="num">' + Estimate.inr(r.value_inr || 0) + '</td></tr>'; }).join('') : '<tr><td colspan="7" class="muted">Stock is empty – receive material above or import a CSV.</td></tr>') + '</table></div></div>';
    h += '<div class="card"><h3>Stock items <input id="stFilt" placeholder="filter section" value="' + esc(st.filter) + '" style="width:160px;margin-left:8px"></h3><div class="tablewrap" style="max-height:300px;overflow:auto"><table><tr><th>ID</th><th>Section</th><th>Grade</th><th class="num">L mm</th><th class="num">W mm</th><th class="num">Qty</th><th>Location</th><th>Heat no.</th><th>Supplier</th><th>Received</th><th></th><th></th></tr>' +
      items.map(function (i) { return '<tr><td>' + i.id + '</td><td><b>' + esc(i.section) + '</b>' + (i.is_offcut ? ' <span class="pill warn">offcut</span>' : '') + '</td><td>' + esc(i.grade) + '</td><td class="num">' + fx(i.length_mm, 0) + '</td><td class="num">' + (i.width_mm ? fx(i.width_mm, 0) : '') + '</td><td class="num">' + i.qty + '</td><td>' + esc(i.location) + '</td><td class="small">' + esc(i.heat_no) + '</td><td class="small">' + esc(i.supplier) + '</td><td class="small">' + esc(i.received) + '</td>' +
        '<td><input type="number" min="1" max="' + i.qty + '" value="1" style="width:56px" id="iq' + i.id + '"> <select id="ip' + i.id + '" style="width:120px"><option value="">(no project)</option>' + projOpts(st.pid) + '</select> <button class="small" data-iss="' + i.id + '">Issue</button></td><td><button class="small" data-idel="' + i.id + '">✕</button></td></tr>'; }).join('') + '</table></div></div>';
    // allocation
    h += '<div class="card"><h3>✂ Cut project BOM from stock <span class="muted small">best-fit, longest pieces first; offcuts kept in stock</span></h3><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><select id="alP">' + projOpts(st.pid) + '</select>' +
      '<label class="small">kerf <input id="alK" type="number" value="3" style="width:56px"> mm</label><label class="small">keep offcuts ≥ <input id="alO" type="number" value="500" style="width:70px"> mm</label><button class="primary" id="alRun">Plan cutting from stock</button>' + (st.plan ? '<button id="alIss">✔ Issue these bars to the project</button><button id="alCsv">⬇ Plan CSV</button>' : '') + '</div><div id="alOut">' + (st.plan ? planHtml(st.plan) : '<p class="small muted">Save the project in the Projects tab first; its BOM is read from SQL.</p>') + '</div></div>';
    h += '<div class="card"><h3>Transactions <span class="muted small">last 60</span></h3><div class="tablewrap" style="max-height:260px;overflow:auto"><table><tr><th>When</th><th>Type</th><th>Item</th><th>Section</th><th class="num">L mm</th><th class="num">Qty</th><th class="num">kg</th><th>Project</th><th>Ref</th><th>Remarks</th></tr>' +
      tx.map(function (t) { return '<tr><td class="small">' + esc(t.at) + '</td><td><span class="pill ' + (t.type === 'ISSUE' ? 'warn' : t.type === 'RECEIPT' ? 'ok' : 'dw') + '">' + t.type + '</span></td><td>' + (t.item_id || '') + '</td><td>' + esc(t.section || '') + '</td><td class="num">' + fx(t.length_mm, 0) + '</td><td class="num">' + (t.qty || '') + '</td><td class="num">' + fx(t.kg, 1) + '</td><td>' + esc(t.project || '') + '</td><td class="small">' + esc(t.ref || '') + '</td><td class="small" style="max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(t.remarks || '') + '</td></tr>'; }).join('') + '</table></div></div>';
    el.innerHTML = h;
    var redo = function () { stock(el, ctx); };
    $('#stRecv').onclick = function () {
      var it = {}; $$('[data-rc]', el).forEach(function (i) { it[i.getAttribute('data-rc')] = i.value.trim(); });
      if (!it.section) return alert('Enter a section'); if (!(+it.length_mm > 0)) return alert('Enter the length in mm');
      if (!Sections.get(it.section) && !/^PL\d+/i.test(it.section)) { if (!confirm(it.section + ' is not in the section library. Add anyway?')) return; }
      SteelDB.receive(it); ctx.status('✔ Received ' + (it.qty || 1) + ' × ' + it.section + ' L ' + it.length_mm, 'ok'); redo();
    };
    $('#stFilt').onchange = function (e) { st.filter = e.target.value.trim(); redo(); };
    $$('[data-iss]', el).forEach(function (b) { b.onclick = function () { var id = +b.getAttribute('data-iss'); try { SteelDB.issue(id, +$('#iq' + id).value, +$('#ip' + id).value || null, 'manual issue'); redo(); } catch (e) { alert(e.message); } }; });
    $$('[data-idel]', el).forEach(function (b) { b.onclick = function () { if (confirm('Remove stock item ' + b.getAttribute('data-idel') + '?')) { SteelDB.deleteItem(+b.getAttribute('data-idel')); redo(); } }; });
    $('#stCsv').onclick = function () { var r = SteelDB.rows('SELECT id, section, grade, length_mm, width_mm, qty, rate_kg, location, heat_no, supplier, received, is_offcut FROM stock_item WHERE qty > 0 ORDER BY section'); dl('stock_register.csv', csv([['id', 'section', 'grade', 'length_mm', 'width_mm', 'qty', 'rate_kg', 'location', 'heat_no', 'supplier', 'received', 'is_offcut']].concat(r.map(function (x) { return [x.id, x.section, x.grade, x.length_mm, x.width_mm, x.qty, x.rate_kg, x.location, x.heat_no, x.supplier, x.received, x.is_offcut]; }))), 'text/csv'); };
    $('#stImp').onchange = function (e) {
      var f = e.target.files[0]; if (!f) return; var rd = new FileReader();
      rd.onload = function () { var lines = String(rd.result).split(/\r?\n/).filter(function (l) { return l.trim(); }), hd = lines.shift().split(',').map(function (x) { return x.trim().toLowerCase(); }), n = 0;
        lines.forEach(function (l) { var c = l.split(','), it = {}; hd.forEach(function (k, i) { it[k] = (c[i] || '').trim(); }); if (it.section && +it.length_mm > 0) { SteelDB.receive(it); n++; } });
        ctx.status('✔ Imported ' + n + ' stock lines', 'ok'); redo(); };
      rd.readAsText(f);
    };
    $('#stToBld').onclick = function () { var n = ctx.useStock(SteelDB.rows('SELECT section, ROUND(SUM(qty * length_mm) / 1000.0, 1) AS qty, MAX(length_mm) AS L FROM stock_item WHERE qty > 0 GROUP BY section')); ctx.status('✔ ' + n + ' stock sections sent to the Building designer (Steel stock tab, running metres). Re-run Design to use them.', 'ok'); };
    $('#alRun').onclick = function () { st.pid = +$('#alP').value; if (!st.pid) return alert('Save a project first'); st.plan = SteelDB.allocate(st.pid, +$('#alK').value, +$('#alO').value); redo(); };
    if ($('#alIss')) $('#alIss').onclick = function () { if (!confirm('Issue ' + st.plan.used.length + ' bars from stock to this project and record offcuts?')) return; SteelDB.issueAllocation(st.pid, st.plan); st.plan = null; ctx.status('✔ Bars issued; offcuts returned to stock.', 'ok'); redo(); };
    if ($('#alCsv')) $('#alCsv').onclick = function () { var p = st.plan; dl('cutting_from_stock.csv', csv([['stock item', 'section', 'bar L', 'cuts', 'remainder', 'keep']].concat(p.used.map(function (u) { return [u.item, u.section, u.L, u.cuts.join(' '), u.rem, u.keep ? 'offcut' : 'scrap']; })).concat([[], ['TO BUY', 'profile', 'pieces', 'm', 'kg']]).concat(p.buy.map(function (b) { return ['', b.profile, b.pieces, fx(b.m, 2), fx(b.kg, 0)]; }))), 'text/csv'); };
  }
  function planHtml(p) {
    var buyKg = p.buy.reduce(function (a, b) { return a + b.kg; }, 0);
    return '<div class="kpis" style="margin:8px 0">' + kpi(p.pieces, 'pieces in BOM') + kpi(p.used.length, 'stock bars used') + kpi(fx(p.fromStockKg / 1000, 2) + ' t', 'cut from stock') + kpi(fx(buyKg / 1000, 2) + ' t', 'still to buy') + kpi(p.used.filter(function (u) { return u.keep; }).length, 'offcuts returned') + '</div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap"><div style="flex:2;min-width:360px"><b class="small">Bars from stock</b><div class="tablewrap" style="max-height:260px;overflow:auto"><table><tr><th>Item</th><th>Section</th><th class="num">Bar L</th><th>Cuts (mark:length)</th><th class="num">Left</th><th></th></tr>' +
      p.used.map(function (u) { return '<tr><td>' + u.item + '</td><td>' + esc(u.section) + '</td><td class="num">' + u.L + '</td><td class="small">' + esc(u.cuts.join('  ')) + '</td><td class="num">' + u.rem + '</td><td>' + (u.keep ? '<span class="pill ok">offcut</span>' : '<span class="pill">scrap</span>') + '</td></tr>'; }).join('') + '</table></div></div>' +
      '<div style="flex:1;min-width:260px"><b class="small">To buy</b><table><tr><th>Profile</th><th class="num">Pieces</th><th class="num">m</th><th class="num">kg</th></tr>' + (p.buy.length ? p.buy.map(function (b) { return '<tr><td>' + esc(b.profile) + '</td><td class="num">' + b.pieces + '</td><td class="num">' + fx(b.m, 1) + '</td><td class="num">' + fx(b.kg, 0) + '</td></tr>'; }).join('') : '<tr><td colspan="4" class="muted">Nothing – all from stock</td></tr>') + '</table></div></div>';
  }
  function kpi(v, l) { return '<div class="kpi"><div class="v">' + v + '</div><div class="l">' + esc(l) + '</div></div>'; }

  /* ---------------- cost estimate ---------------- */
  function estimate(el, ctx) {
    var R = SteelDB.rates(), pl = SteelDB.rows('SELECT id, name FROM project ORDER BY modified DESC');
    if (!st.pid && pl.length) st.pid = pl[0].id;
    var groups = {}; Estimate.RATES.forEach(function (r) { (groups[r[4]] = groups[r[4]] || []).push(r); });
    var h = '<div class="gwrap"><aside class="gside"><div class="card"><h3>₹ Rates <span class="muted small">stored in SQL table `rate` – set your current local rates</span></h3>' +
      Object.keys(groups).map(function (g) { return '<b class="small">' + g + '</b>' + groups[g].map(function (r) { return '<div class="field" style="margin:2px 0"><label class="small">' + esc(r[1]) + ' <span class="muted">' + esc(r[2]) + '</span></label><input type="number" step="any" data-rate="' + r[0] + '" value="' + (R[r[0]] === undefined ? r[3] : R[r[0]]) + '"></div>'; }).join(''); }).join('') +
      '<button id="rtReset" class="small">Reset to default rates</button></div></aside><section class="gmain">' +
      '<div class="card"><h3>💰 Cost estimate <span class="muted small">quantities from the project’s SQL BOM (building + member designer + 3D modeller)</span></h3><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><select id="esP">' + (pl.length ? projOpts(st.pid) : '<option value="">— no saved projects —</option>') + '</select><button id="esSaveCur">💾 Save current project & estimate it</button>' +
      '<label class="small"><input type="checkbox" id="esFdn"' + (st.fdn !== false ? ' checked' : '') + '> include foundations</label><span id="esMods"></span><button class="primary" id="esStore">Store estimate in SQL</button><button id="esPdf">⬇ Quotation PDF</button><button id="esCsv">⬇ CSV</button></div><div id="esOut"></div></div></section></div>';
    el.innerHTML = h;
    function calc() {
      if (!st.pid) { $('#esOut').innerHTML = '<p class="muted">Save a project first.</p>'; return null; }
      var all = SteelDB.projectBom(st.pid), mods = {}; all.forEach(function (x) { mods[x.module] = 1; }); st.mods = st.mods || {};
      $('#esMods').innerHTML = Object.keys(mods).map(function (m) { return '<label class="chip"><input type="checkbox" data-mod="' + m + '"' + (st.mods[m] === false ? '' : ' checked') + '>' + m + '</label>'; }).join('');
      $$('#esMods [data-mod]').forEach(function (c) { c.onchange = function () { st.mods[c.getAttribute('data-mod')] = c.checked; calc(); }; });
      var bom = all.filter(function (x) { return st.mods[x.module] !== false; }), b = SteelDB.projectInputs(st.pid, 'building'), geo = null, fdn = null;
      if (b && b.inp && st.mods.building !== false) { var i = b.inp; geo = { L: +i.length, W: +i.width, H: +i.eaveHeight, rise: (+i.width / 2) / (+i.slopeRatio || 10) }; if (st.fdn !== false && window.Foundation && window.Engine) { try { fdn = Foundation.quantities(ctx.buildingFoundations(b)); } catch (e) { fdn = null; } } }
      var est = Estimate.estimate(bom, SteelDB.rates(), geo, fdn); st.est = est;
      var grp = null;
      $('#esOut').innerHTML = '<div class="kpis" style="margin:8px 0">' + kpi(fx(est.steelKg / 1000, 2) + ' t', 'steel') + kpi(Estimate.inr(est.basic), 'basic value') + kpi(Estimate.inr(est.total), 'total incl. GST') + kpi('₹ ' + fx(est.perKg, 1), 'per kg steel (basic)') + (est.perM2 ? kpi(Estimate.inr(est.perM2), 'per m² floor (basic)') : '') + '</div>' +
        '<table><tr><th>Group</th><th>Item</th><th class="num">Qty</th><th>Unit</th><th class="num">Rate</th><th class="num">Amount</th></tr>' +
        est.lines.map(function (l) { var g = l.group !== grp ? l.group : ''; grp = l.group; return '<tr><td class="small muted">' + esc(g) + '</td><td>' + esc(l.item) + '</td><td class="num">' + fx(l.qty, l.unit === 'kg' ? 0 : 2) + '</td><td>' + esc(l.unit) + '</td><td class="num">' + fx(l.rate, 2) + '</td><td class="num">' + Estimate.inr(l.amount) + '</td></tr>'; }).join('') +
        est.margins.map(function (m, k) { return '<tr' + (k === est.margins.length - 1 ? ' style="font-weight:700;background:#fff4d6"' : '') + '><td></td><td colspan="4">' + esc(m[0]) + '</td><td class="num">' + Estimate.inr(m[1]) + '</td></tr>'; }).join('') + '</table>' +
        (bom.length ? '' : '<p class="small" style="color:var(--bad)">This project has no BOM lines – run the designs, then save it again.</p>') +
        '<p class="small muted">Indicative estimate only. Material weights from the BOM + wastage; painting area from section perimeters; cladding from the building geometry; foundations from the pad-footing design. Previous estimates: ' + SteelDB.rows('SELECT COUNT(*) n FROM estimate WHERE project_id = ?', [st.pid])[0].n + ' stored.</p>';
      return est;
    }
    $$('[data-rate]', el).forEach(function (i) { i.onchange = function () { SteelDB.setRate(i.getAttribute('data-rate'), i.value); calc(); }; });
    $('#rtReset').onclick = function () { if (!confirm('Reset all rates to defaults?')) return; SteelDB.exec('DELETE FROM rate'); estimate(el, ctx); };
    $('#esP').onchange = function (e) { st.pid = +e.target.value; calc(); };
    $('#esFdn').onchange = function (e) { st.fdn = e.target.checked; calc(); };
    $('#esSaveCur').onclick = function () { st.pid = ctx.saveCurrent(); estimate(el, ctx); };
    $('#esStore').onclick = function () { if (!st.est || !st.pid) return; var id = SteelDB.saveEstimate(st.pid, st.est); ctx.status('✔ Estimate #' + id + ' stored in SQL', 'ok'); calc(); };
    $('#esCsv').onclick = function () { var e = st.est; if (!e) return; dl('estimate.csv', csv([['Group', 'Item', 'Qty', 'Unit', 'Rate', 'Amount']].concat(e.lines.map(function (l) { return [l.group, l.item, fx(l.qty, 2), l.unit, l.rate, Math.round(l.amount)]; })).concat(e.margins.map(function (m) { return ['', m[0], '', '', '', Math.round(m[1])]; }))), 'text/csv'); };
    $('#esPdf').onclick = function () { var e = st.est; if (!e) return; var nm = (pl.filter(function (p) { return p.id === st.pid; })[0] || {}).name || 'Project'; PDFExport.download([quoteSheet(e, nm)], nm.replace(/\W+/g, '_') + '_estimate.pdf', nm + ' estimate'); };
    calc();
  }
  function quoteSheet(e, name) {
    var sh = new Drawings.Sheet({ inp: { projectName: name, jobNo: 'EST' } }, 'EST-01', 'Cost estimate', 'COST ESTIMATE / QUOTATION – ' + name.toUpperCase() + ' – ' + new Date().toLocaleDateString('en-IN'));
    sh.frame();
    var rows = e.lines.map(function (l) { return [l.group, l.item, fx(l.qty, l.unit === 'kg' ? 0 : 2), l.unit, fx(l.rate, 2), Estimate.inr(l.amount).replace('₹ ', 'Rs ')]; });
    e.margins.forEach(function (m) { rows.push(['', m[0], '', '', '', Estimate.inr(m[1]).replace('₹ ', 'Rs ')]); });
    sh.table(20, 26, [{ h: 'Group', w: 26 }, { h: 'Item', w: 110 }, { h: 'Qty', w: 26 }, { h: 'Unit', w: 14 }, { h: 'Rate', w: 22 }, { h: 'Amount', w: 40 }], rows, 4.4);
    sh.text(260, 30, 'STEEL ' + fx(e.steelKg / 1000, 2) + ' t', 3.2, 'start', 'tb');
    sh.text(260, 38, 'BASIC Rs ' + Math.round(e.basic).toLocaleString('en-IN'), 3.2, 'start', 'tb');
    sh.text(260, 46, 'TOTAL incl. GST Rs ' + Math.round(e.total).toLocaleString('en-IN'), 3.2, 'start', 'tb');
    sh.text(260, 54, 'Rs ' + fx(e.perKg, 1) + ' per kg (basic)' + (e.perM2 ? ' · Rs ' + Math.round(e.perM2).toLocaleString('en-IN') + ' per m2 floor' : ''), 2.4);
    Drawings.notes(sh, 260, 70, ['Rates as entered in the rate table on ' + new Date().toLocaleDateString('en-IN') + '. Indicative estimate – not a firm offer.', 'Quantities from the project BOM (net weights) + wastage. Painting area from section perimeters.', 'Excludes civil works other than column foundations, unless stated.', 'Validity, payment terms and taxes as per the covering letter.']);
    return sh;
  }
  /* ---------------- office server (shared database) ---------------- */
  var SKEY = 'is-steel-server';
  function srvCfg(v) {
    if (v) { localStorage.setItem(SKEY, JSON.stringify(v)); return v; }
    try { return Object.assign({ url: location.protocol === 'http:' || location.protocol === 'https:' ? location.origin : 'http://192.168.1.10:8790', user: '', token: '', base: null, auto: false }, JSON.parse(localStorage.getItem(SKEY) || '{}')); }
    catch (e) { return { url: '', user: '', token: '', base: null }; }
  }
  function call(c, method, p, body, hdr) {
    var h = Object.assign({ 'X-User': c.user || 'unknown' }, c.token ? { 'X-Token': c.token } : {}, hdr || {});
    return fetch(c.url.replace(/\/+$/, '') + p, { method: method, headers: h, body: body, cache: 'no-store' }).then(function (r) {
      if (r.headers.get('content-type') && /json/.test(r.headers.get('content-type'))) return r.json().then(function (j) { if (!r.ok) { var e = new Error(j.message || j.error || ('HTTP ' + r.status)); e.status = r.status; e.info = j.info; throw e; } return j; });
      if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
      return r.arrayBuffer().then(function (b) { return { bytes: b, version: +r.headers.get('X-DB-Version') }; });
    });
  }
  function when(t) { return t ? new Date(t).toLocaleString('en-IN') : '–'; }
  function server(el, ctx) {
    var c = srvCfg();
    var h = '<div class="card"><h3>🌐 Office server – shared SQL database for all PCs</h3>' +
      '<p class="small">Run <code>node server/steel-server.js</code> on one office PC (Node.js only, no install). Every designer keeps working offline; <b>Pull</b> fetches the shared database, <b>Push</b> sends your copy back. If someone pushed in between, the push is refused and you pull first – nothing is overwritten silently. The server keeps the last 30 versions.</p>' +
      '<div style="display:grid;grid-template-columns:2fr 1fr 1fr;gap:8px;align-items:end"><div class="field" style="margin:0"><label>Server address</label><input id="svUrl" value="' + esc(c.url) + '" placeholder="http://192.168.1.10:8790"></div>' +
      '<div class="field" style="margin:0"><label>Your name</label><input id="svUser" value="' + esc(c.user) + '" placeholder="e.g. Ravi"></div><div class="field" style="margin:0"><label>Office token (if set)</label><input id="svTok" type="password" value="' + esc(c.token) + '"></div></div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button id="svTest">🔌 Connect / status</button><button class="primary" id="svPull">⬇ Pull shared database</button><button class="primary" id="svPush">⬆ Push my database</button>' +
      '<button id="svLock">🔒 Check out (30 min)</button><button id="svUnlock">🔓 Release</button><button id="svHist">🕘 Versions</button></div>' +
      '<div id="svInfo" class="small" style="margin-top:10px"></div><div id="svOut" style="margin-top:8px"></div></div>' +
      '<div class="card"><h3>How the office works</h3><ol class="small"><li>Server PC: install Node.js, copy the <code>steel-design</code> folder, run <code>node server/steel-server.js --token YourSecret</code>. Firewall: allow TCP 8790 on the private network.</li>' +
      '<li>Other PCs open <code>http://SERVER-IP:8790/</code> in the browser (or the offline HTML file) and enter the address, name and token here.</li>' +
      '<li>Start of work: <b>Pull</b>. Optional: <b>Check out</b> so colleagues see you are editing. End of work: <b>Push</b>.</li>' +
      '<li>Backups: <code>steel-data/steel.sqlite</code> + <code>steel-data/history/</code> on the server PC.</li></ol>' +
      '<p class="small muted">Plain HTTP without a token is meant for a closed office LAN only. Do not expose the port to the internet.</p></div>';
    el.innerHTML = h;
    function save() { c.url = $('#svUrl').value.trim(); c.user = $('#svUser').value.trim(); c.token = $('#svTok').value; srvCfg(c); }
    function show(i) {
      var lk = i.lock;
      $('#svInfo').innerHTML = '<span class="pill ok">connected</span> shared database <b>v' + i.version + '</b> · ' + Math.round(i.size / 1024) + ' KB · last push ' + when(i.modified) + ' by <b>' + esc(i.by || '–') + '</b>' +
        ' · your copy is based on <b>' + (c.base === null || c.base === undefined ? 'nothing (never pulled)' : 'v' + c.base) + '</b>' + (c.base !== null && c.base !== undefined && c.base < i.version ? ' <span class="pill warn">server is newer – pull</span>' : '') +
        (lk ? ' · <span class="pill ' + (lk.user === c.user ? 'ok' : 'warn') + '">🔒 checked out by ' + esc(lk.user) + ' until ' + new Date(lk.until).toLocaleTimeString('en-IN') + '</span>' : '');
    }
    function fail(e) { $('#svInfo').innerHTML = '<span class="pill bad">' + esc(e.message || e) + '</span>' + (e.status ? '' : ' <span class="muted">– check the address, that the server is running and the firewall allows the port.</span>'); }
    function status() { save(); return call(c, 'GET', '/api/info').then(function (i) { show(i); return i; }).catch(fail); }
    $('#svTest').onclick = status;
    $('#svPull').onclick = function () {
      save();
      if (!confirm('Replace your local database with the shared one from the server?\n(Push first if you have unsaved local work.)')) return;
      call(c, 'GET', '/api/db').then(function (r) {
        SteelDB.importBytes(r.bytes); c.base = r.version; srvCfg(c);
        ctx.status('✔ Pulled shared database v' + r.version, 'ok'); status();
      }).catch(fail);
    };
    function push(force) {
      save();
      var bytes = SteelDB.exportBytes();
      call(c, 'PUT', '/api/db', bytes, Object.assign({ 'Content-Type': 'application/x-sqlite3', 'If-Match': String(c.base === null || c.base === undefined ? 0 : c.base) }, force ? { 'X-Force': '1' } : {})).then(function (i) {
        c.base = i.version; srvCfg(c); ctx.status('✔ Pushed – shared database is now v' + i.version, 'ok'); show(i);
      }).catch(function (e) {
        if (e.status === 409 || e.status === 423) {
          $('#svOut').innerHTML = '<div class="card" style="background:var(--warnbg,#fff6e0)"><b>' + esc(e.message) + '</b><br><span class="small">Options: (1) export your database (Projects tab → Export .sqlite) as a backup, Pull, re-save your project and push again; or (2) overwrite the server copy (the old one stays in the server history).</span><br><button id="svForce">Overwrite server anyway</button></div>';
          $('#svForce').onclick = function () { if (confirm('Overwrite the shared database? Colleagues\' changes since v' + c.base + ' will only remain in the server history.')) push(true); };
          if (e.info) show(e.info);
        } else fail(e);
      });
    }
    $('#svPush').onclick = function () { push(false); };
    $('#svLock').onclick = function () { save(); call(c, 'POST', '/api/lock', JSON.stringify({ user: c.user, minutes: 30 }), { 'Content-Type': 'application/json' }).then(show).catch(fail); };
    $('#svUnlock').onclick = function () { save(); call(c, 'POST', '/api/unlock', JSON.stringify({ user: c.user }), { 'Content-Type': 'application/json' }).then(show).catch(fail); };
    $('#svHist').onclick = function () {
      save();
      call(c, 'GET', '/api/history').then(function (list) {
        $('#svOut').innerHTML = '<table><tr><th>Version</th><th class="num">KB</th><th>Saved</th><th></th></tr>' + list.map(function (v) { return '<tr><td>v' + v.version + '</td><td class="num">' + Math.round(v.size / 1024) + '</td><td>' + when(v.saved) + '</td><td><button class="small" data-hv="' + v.version + '">⬇ download</button></td></tr>'; }).join('') + '</table>';
        $$('[data-hv]', el).forEach(function (b) { b.onclick = function () { call(c, 'GET', '/api/history/' + b.getAttribute('data-hv')).then(function (r) { dl('steel_v' + b.getAttribute('data-hv') + '.sqlite', new Uint8Array(r.bytes), 'application/x-sqlite3'); }).catch(fail); }; });
      }).catch(fail);
    };
    if (c.url && c.user) status();
  }

  window.DBUI = { stock: stock, estimate: estimate, server: server };
})();
