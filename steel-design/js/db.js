/* SteelDB – embedded SQL database (SQLite 3 compiled to WebAssembly, sql.js).
 * Runs fully offline inside the app. The whole database is kept in the
 * browser's IndexedDB on this PC and can be exported / imported as a standard
 * .sqlite file (opens in DB Browser for SQLite, DBeaver, sqlite3, Excel ODBC…).
 *
 * Tables
 *   project(id, name, client, location, job_no, system, created, modified, notes)
 *   project_data(project_id, module, json)            exact inputs for restore
 *   member(project_id, module, mark, role, section, qty, length_mm, util, status)
 *   bom(project_id, module, mark, description, profile, qty, length_mm, width_mm, unit_kg, total_kg)
 *   drawing(project_id, module, sheet_no, title)
 *   stock(project_id, section, length_mm, qty)
 *   section(name, family, type, kg_m, area_mm2, h, b, tf, tw, Iz_cm4, Iy_cm4, rz, ry)   IS 808 / 12778 / 4923 library
 *   setting(key, value)                                company title block etc.
 *   audit_log(id, at, project_id, action, detail)
 *   stock_item / stock_txn                             stock register (receipts, issues, offcuts)
 *   rate, estimate, estimate_line                      cost estimate
 */
(function (root) {
  'use strict';
  var SQL = null, db = null, ready = null, IDB = 'is-steel-sql', STORE = 'db', VERSION = 1, saveT = null;
  var SCHEMA = [
    'CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT)',
    'CREATE TABLE IF NOT EXISTS project(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE NOT NULL, client TEXT, location TEXT, job_no TEXT, system TEXT, created TEXT, modified TEXT, notes TEXT)',
    'CREATE TABLE IF NOT EXISTS project_data(project_id INTEGER REFERENCES project(id) ON DELETE CASCADE, module TEXT, json TEXT, PRIMARY KEY(project_id, module))',
    'CREATE TABLE IF NOT EXISTS member(project_id INTEGER REFERENCES project(id) ON DELETE CASCADE, module TEXT, mark TEXT, role TEXT, section TEXT, qty INTEGER, length_mm REAL, util REAL, status TEXT)',
    'CREATE TABLE IF NOT EXISTS bom(project_id INTEGER REFERENCES project(id) ON DELETE CASCADE, module TEXT, mark TEXT, description TEXT, profile TEXT, qty REAL, length_mm REAL, width_mm REAL, unit_kg REAL, total_kg REAL)',
    'CREATE TABLE IF NOT EXISTS drawing(project_id INTEGER REFERENCES project(id) ON DELETE CASCADE, module TEXT, sheet_no TEXT, title TEXT)',
    'CREATE TABLE IF NOT EXISTS stock(project_id INTEGER REFERENCES project(id) ON DELETE CASCADE, section TEXT, length_mm REAL, qty INTEGER)',
    'CREATE TABLE IF NOT EXISTS section(name TEXT PRIMARY KEY, family TEXT, type TEXT, kg_m REAL, area_mm2 REAL, h REAL, b REAL, tf REAL, tw REAL, Iz_cm4 REAL, Iy_cm4 REAL, rz REAL, ry REAL)',
    'CREATE TABLE IF NOT EXISTS setting(key TEXT PRIMARY KEY, value TEXT)',
    'CREATE TABLE IF NOT EXISTS audit_log(id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT, project_id INTEGER, action TEXT, detail TEXT)',
    'CREATE TABLE IF NOT EXISTS stock_item(id INTEGER PRIMARY KEY AUTOINCREMENT, section TEXT NOT NULL, grade TEXT, length_mm REAL, width_mm REAL, qty INTEGER, location TEXT, heat_no TEXT, supplier TEXT, rate_kg REAL, received TEXT, is_offcut INTEGER DEFAULT 0, remarks TEXT)',
    'CREATE TABLE IF NOT EXISTS stock_txn(id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT, type TEXT, item_id INTEGER, section TEXT, length_mm REAL, qty INTEGER, kg REAL, project_id INTEGER, ref TEXT, remarks TEXT)',
    'CREATE TABLE IF NOT EXISTS rate(key TEXT PRIMARY KEY, label TEXT, unit TEXT, value REAL, grp TEXT)',
    'CREATE TABLE IF NOT EXISTS estimate(id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER, at TEXT, steel_kg REAL, direct REAL, basic REAL, total REAL, per_kg REAL, per_m2 REAL, json TEXT)',
    'CREATE TABLE IF NOT EXISTS estimate_line(estimate_id INTEGER REFERENCES estimate(id) ON DELETE CASCADE, grp TEXT, item TEXT, qty REAL, unit TEXT, rate REAL, amount REAL)',
    'CREATE INDEX IF NOT EXISTS ix_member_p ON member(project_id)', 'CREATE INDEX IF NOT EXISTS ix_bom_p ON bom(project_id)',
    'CREATE VIEW IF NOT EXISTS v_project_summary AS SELECT p.id, p.name, p.client, p.location, p.system, p.modified, (SELECT ROUND(SUM(total_kg)/1000.0,3) FROM bom b WHERE b.project_id=p.id) AS steel_t, (SELECT COUNT(*) FROM member m WHERE m.project_id=p.id) AS members, (SELECT MAX(util) FROM member m WHERE m.project_id=p.id) AS max_util, (SELECT COUNT(*) FROM drawing d WHERE d.project_id=p.id) AS sheets FROM project p',
    "CREATE VIEW IF NOT EXISTS v_stock_on_hand AS SELECT i.section, i.grade, COUNT(*) AS lots, SUM(i.qty) AS pieces, ROUND(SUM(i.qty * i.length_mm) / 1000.0, 2) AS total_m, ROUND(SUM(i.qty * i.length_mm / 1000.0 * COALESCE(s.kg_m, 0)), 1) AS kg, ROUND(SUM(i.qty * i.length_mm / 1000.0 * COALESCE(s.kg_m, 0) * COALESCE(i.rate_kg, 0)), 0) AS value_inr FROM stock_item i LEFT JOIN section s ON s.name = i.section WHERE i.qty > 0 GROUP BY i.section, i.grade ORDER BY i.section",
    'CREATE VIEW IF NOT EXISTS v_steel_by_profile AS SELECT profile, COUNT(*) AS lines, ROUND(SUM(total_kg),1) AS kg FROM bom GROUP BY profile ORDER BY kg DESC'
  ];
  var SAMPLES = [
    ['Project summary (view)', 'SELECT * FROM v_project_summary ORDER BY modified DESC;'],
    ['Steel by profile – all projects', 'SELECT * FROM v_steel_by_profile;'],
    ['BOM of one project', "SELECT module, mark, description, profile, qty, length_mm, ROUND(total_kg,1) AS kg FROM bom WHERE project_id = (SELECT id FROM project ORDER BY modified DESC LIMIT 1) ORDER BY module, mark;"],
    ['Members over 90 % utilisation', 'SELECT p.name, m.module, m.mark, m.section, ROUND(m.util,2) AS util FROM member m JOIN project p ON p.id = m.project_id WHERE m.util > 0.9 ORDER BY m.util DESC;'],
    ['Purchase list (section × length)', "SELECT profile, length_mm, SUM(qty) AS nos, ROUND(SUM(total_kg),1) AS kg FROM bom WHERE profile NOT LIKE 'PL%' GROUP BY profile, length_mm ORDER BY profile, length_mm DESC;"],
    ['Plates (kg by thickness)', "SELECT profile, ROUND(SUM(total_kg),1) AS kg FROM bom WHERE profile LIKE 'PL%' GROUP BY profile ORDER BY CAST(SUBSTR(profile,3) AS INTEGER);"],
    ['Drawing register', 'SELECT p.name, d.module, d.sheet_no, d.title FROM drawing d JOIN project p ON p.id = d.project_id ORDER BY p.name, d.module, d.sheet_no;'],
    ['Section library – ISMB lighter than 40 kg/m', "SELECT name, kg_m, h, b, Iz_cm4, rz FROM section WHERE family = 'ISMB' AND kg_m < 40 ORDER BY kg_m;"],
    ['Stock on hand (view)', 'SELECT * FROM v_stock_on_hand;'],
    ['Stock transactions', 'SELECT t.at, t.type, t.section, t.length_mm, t.qty, ROUND(t.kg,1) kg, p.name AS project, t.ref FROM stock_txn t LEFT JOIN project p ON p.id = t.project_id ORDER BY t.id DESC LIMIT 200;'],
    ['Offcuts available', 'SELECT id, section, length_mm, qty, location FROM stock_item WHERE is_offcut = 1 AND qty > 0 ORDER BY section, length_mm DESC;'],
    ['Estimates (latest per project)', 'SELECT p.name, e.at, ROUND(e.steel_kg/1000,2) AS steel_t, ROUND(e.basic) AS basic_inr, ROUND(e.total) AS total_inr, ROUND(e.per_kg,1) AS inr_per_kg FROM estimate e JOIN project p ON p.id = e.project_id ORDER BY e.id DESC;'],
    ['Steel to buy vs stock (latest project)', "SELECT b.profile, ROUND(SUM(b.total_kg)) AS need_kg, (SELECT kg FROM v_stock_on_hand v WHERE v.section = b.profile) AS stock_kg FROM bom b WHERE b.project_id = (SELECT id FROM project ORDER BY modified DESC LIMIT 1) AND b.profile NOT LIKE 'PL%' AND b.profile NOT LIKE 'BOLT%' GROUP BY b.profile ORDER BY need_kg DESC;"],
    ['Audit log', 'SELECT * FROM audit_log ORDER BY id DESC LIMIT 100;']
  ];

  function b64ToBytes(b64) { var bin = atob(b64), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  function idb() { return new Promise(function (res, rej) { if (!root.indexedDB) return rej(new Error('IndexedDB not available')); var r = indexedDB.open(IDB, 1); r.onupgradeneeded = function () { r.result.createObjectStore(STORE); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
  function idbGet() { return idb().then(function (d) { return new Promise(function (res) { var t = d.transaction(STORE, 'readonly').objectStore(STORE).get('main'); t.onsuccess = function () { res(t.result || null); }; t.onerror = function () { res(null); }; }); }).catch(function () { return null; }); }
  function idbPut(bytes) { return idb().then(function (d) { return new Promise(function (res, rej) { var tx = d.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(bytes, 'main'); tx.oncomplete = function () { res(); }; tx.onerror = function () { rej(tx.error); }; }); }); }

  function init() {
    if (ready) return ready;
    ready = (root.initSqlJs ? root.initSqlJs({ wasmBinary: b64ToBytes(root.SQL_WASM_B64).buffer }) : Promise.reject(new Error('SQLite engine not loaded')))
      .then(function (S) { SQL = S; return idbGet(); })
      .then(function (bytes) {
        db = bytes ? new SQL.Database(bytes) : new SQL.Database();
        migrate();
        return api;
      });
    return ready;
  }
  function migrate() {
    db.run('PRAGMA foreign_keys = ON');
    SCHEMA.forEach(function (s) { db.run(s); });
    var v = scalar("SELECT value FROM meta WHERE key='schema'");
    if (!v) { db.run("INSERT OR REPLACE INTO meta VALUES('schema', ?)", [String(VERSION)]); db.run("INSERT OR REPLACE INTO meta VALUES('created', ?)", [now()]); }
    seedSections();
    importLegacy();
    persist();
  }
  function seedSections() {
    if (!root.Sections) return;
    var n = scalar('SELECT COUNT(*) FROM section');
    if (n >= root.Sections.LIB.length) return;
    db.run('BEGIN');
    var st = db.prepare('INSERT OR REPLACE INTO section VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)');
    root.Sections.LIB.forEach(function (s) { st.run([s.name, s.family, s.type, r(s.w, 2), r(s.A, 1), s.h || s.d || null, s.b || null, s.tf || s.t || null, s.tw || s.t || null, s.Iz ? r(s.Iz / 1e4, 1) : null, s.Iy ? r(s.Iy / 1e4, 1) : null, s.rz ? r(s.rz, 1) : null, s.ry ? r(s.ry, 1) : null]); });
    st.free(); db.run('COMMIT');
  }
  /* bring over projects saved by the older JSON project list */
  function importLegacy() {
    var raw; try { raw = JSON.parse(localStorage.getItem('is-steel-projects')); } catch (e) { raw = null; }
    if (!raw || !raw.length || scalar("SELECT value FROM meta WHERE key='legacy_imported'")) return;
    raw.slice().reverse().forEach(function (p) { try { saveProject({ name: p.name, building: p.data.building, member: p.data.member }, true); } catch (e) { } });
    db.run("INSERT OR REPLACE INTO meta VALUES('legacy_imported', ?)", [now()]);
  }
  function r(x, d) { return x === undefined || x === null || isNaN(x) ? null : Math.round(x * Math.pow(10, d)) / Math.pow(10, d); }
  function now() { return new Date().toISOString().replace('T', ' ').slice(0, 19); }
  function scalar(sql, p) { var st = db.prepare(sql); if (p) st.bind(p); var v = st.step() ? st.get()[0] : null; st.free(); return v; }
  function rows(sql, p) { var st = db.prepare(sql), out = []; if (p) st.bind(p); while (st.step()) out.push(st.getAsObject()); st.free(); return out; }
  function persist() { clearTimeout(saveT); saveT = setTimeout(function () { idbPut(db.export()).catch(function (e) { console.warn('DB save failed', e); }); }, 150); }
  function log(pid, action, detail) { db.run('INSERT INTO audit_log(at, project_id, action, detail) VALUES (?,?,?,?)', [now(), pid, action, detail || '']); }

  /**
   * snap = { name, client, location, jobNo, system, notes,
   *          building: {inp, stock, override}, member: {...girderui state}, modeller: model,
   *          results: { building: {R, DET, SHEETS}, member: {mode, inp, R, SH}, modeller: {B, BOMR, SH} } }
   */
  function saveProject(snap, quiet) {
    var name = (snap.name || 'Project').trim(), t = now(), b = snap.building && snap.building.inp || {};
    db.run('BEGIN');
    try {
      var id = scalar('SELECT id FROM project WHERE name = ?', [name]);
      if (id) db.run('UPDATE project SET client=?, location=?, job_no=?, system=?, modified=?, notes=COALESCE(?, notes) WHERE id=?', [snap.client || b.client || '', snap.location || b.location || '', snap.jobNo || b.jobNo || '', snap.system || b.system || 'PORTAL', t, snap.notes || null, id]);
      else { db.run('INSERT INTO project(name, client, location, job_no, system, created, modified, notes) VALUES (?,?,?,?,?,?,?,?)', [name, snap.client || b.client || '', snap.location || b.location || '', snap.jobNo || b.jobNo || '', snap.system || b.system || 'PORTAL', t, t, snap.notes || '']); id = scalar('SELECT last_insert_rowid()'); }
      ['project_data', 'member', 'bom', 'drawing', 'stock'].forEach(function (tb) { db.run('DELETE FROM ' + tb + ' WHERE project_id = ?', [id]); });
      ['building', 'member', 'modeller'].forEach(function (m) { if (snap[m]) db.run('INSERT INTO project_data VALUES (?,?,?)', [id, m, JSON.stringify(snap[m])]); });
      var its = snap.building && snap.building.stock && snap.building.stock.items || {};
      Object.keys(its).forEach(function (k) { var v = its[k]; if (!v || v.on === false) return; db.run('INSERT INTO stock VALUES (?,?,?,?)', [id, k, (v && v.L) || null, (v && v.qty) || null]); });
      var res = snap.results || {};
      writeBuilding(id, res.building); writeMember(id, res.member); writeModeller(id, res.modeller);
      log(id, quiet ? 'import' : 'save', name);
      db.run('COMMIT');
    } catch (e) { db.run('ROLLBACK'); throw e; }
    persist();
    return id;
  }
  function ins(tb, vals) { db.run('INSERT INTO ' + tb + ' VALUES (' + vals.map(function () { return '?'; }).join(',') + ')', vals.map(function (v) { return v === undefined || (typeof v === 'number' && isNaN(v)) ? null : v; })); }
  function writeBuilding(id, x) {
    if (!x || !x.R) return;
    var R = x.R, D = x.DET;
    Object.keys(R.groups || {}).forEach(function (k) { var g = R.groups[k]; if (!g || !g.sec) return; var u = g.res ? (g.res.util !== undefined ? g.res.util : g.res.ratio) : null; ins('member', [id, 'building', k, ((R.groupDefs || []).filter(function (d) { return d.id === k; })[0] || {}).label || k, g.sec.name || g.sec, null, null, u, g.pass === false ? 'FAIL' : 'PASS']); });
    if (D && D.bom) {
      (D.bom.members || []).forEach(function (m) { ins('bom', [id, 'building', m.mark, m.desc, m.sec, m.qty, m.L, null, m.wEach, m.wTotal]); });
      (D.bom.plates || []).forEach(function (p) { ins('bom', [id, 'building', p.name, 'Plates (' + p.pieces + ' pieces, ' + r(p.area, 2) + ' m²)', p.name, p.pieces, null, null, null, p.wt]); });
      (D.bolts || []).forEach(function (bt, i) { ins('bom', [id, 'building', 'BT' + (i + 1), bt.key + ' (' + (bt.use || []).join(', ') + ')', 'BOLT M' + bt.d + 'x' + bt.L + ' ' + bt.grade, bt.qtySpare || bt.qty, bt.L, null, bt.wtEach, (bt.qtySpare || bt.qty) * (bt.wtEach || 0)]); });
      if (D.anchors) { var an = D.anchors, aw = Math.PI * an.d * an.d / 4 * an.L * 7.85e-6 * 1.15; ins('bom', [id, 'building', 'AB1', 'Anchor bolts M' + an.d + ' Gr ' + an.grade + ' with nuts & plate washers', 'ANCHOR M' + an.d + ' ' + an.grade, an.qty, an.L, null, aw, aw * an.qty]); }
    }
    (x.SHEETS || []).forEach(function (s) { ins('drawing', [id, 'building', s.no, s.title]); });
  }
  function writeMember(id, x) {
    if (!x || !x.R) return;
    var R = x.R, mod = x.mode || 'girder', q = (x.inp && +x.inp.qty) || 1;
    if (R.groups && R.groups.forEach) R.groups.forEach(function (g) { ins('member', [id, mod, g.id || g.label, g.label, g.sec && g.sec.name, null, g.w && g.w.L, g.util, g.util <= 1 ? 'PASS' : 'FAIL']); });
    else (R.stages || []).forEach(function (s) { if (s.checks) ins('member', [id, mod, 'Stage ' + s.n, s.title, '', null, null, s.util, s.util <= 1 ? 'PASS' : 'FAIL']); });
    (R.bom || []).forEach(function (b) { ins('bom', [id, mod, b.mark, b.desc, b.profile, (b.qty || 0) * q, b.L, b.B || null, b.unit, (b.wt || 0) * q]); });
    (x.SH || []).forEach(function (s) { ins('drawing', [id, mod, s.no, s.title]); });
  }
  function writeModeller(id, x) {
    if (!x || !x.B) return;
    var marks = {};
    (x.BOMR && x.BOMR.marks || []).forEach(function (m) { marks[m.role + '|' + m.sec + '|' + m.L] = m.mark; ins('bom', [id, 'modeller', m.mark, m.role, m.sec, m.qty, m.L, null, m.wt, m.wt * m.qty]); });
    (x.BOMR && x.BOMR.plates || []).forEach(function (p, i) { ins('bom', [id, 'modeller', 'PL' + (i + 1), p.desc, 'PL' + (p.t || ''), 1, p.L, p.B, p.wt, p.wt]); });
    var mx = {};
    (x.B.members || []).forEach(function (m) { var k = marks[m.role + '|' + m.sec + '|' + Math.round(m.L / 5) * 5] || m.role; var u = m.res ? m.res.util : null; if (!mx[k] || (u || 0) > (mx[k].u || 0)) mx[k] = { role: m.role, sec: m.sec, L: m.L, u: u, n: (mx[k] ? mx[k].n : 0) + 1 }; else mx[k].n++; });
    Object.keys(mx).forEach(function (k) { var m = mx[k]; ins('member', [id, 'modeller', k, m.role, m.sec, m.n, r(m.L, 0), m.u, m.u > 1 ? 'FAIL' : 'PASS']); });
    (x.SH || []).forEach(function (s) { ins('drawing', [id, 'modeller', s.no, s.title]); });
  }
  function loadProject(id) {
    var out = { id: id, project: rows('SELECT * FROM project WHERE id = ?', [id])[0] };
    rows('SELECT module, json FROM project_data WHERE project_id = ?', [id]).forEach(function (r2) { try { out[r2.module] = JSON.parse(r2.json); } catch (e) { } });
    log(id, 'open', out.project && out.project.name); persist();
    return out;
  }
  function deleteProject(id) { var nm = scalar('SELECT name FROM project WHERE id=?', [id]); ['project_data', 'member', 'bom', 'drawing', 'stock'].forEach(function (tb) { db.run('DELETE FROM ' + tb + ' WHERE project_id = ?', [id]); }); db.run('DELETE FROM estimate_line WHERE estimate_id IN (SELECT id FROM estimate WHERE project_id = ?)', [id]); db.run('DELETE FROM estimate WHERE project_id = ?', [id]); db.run('DELETE FROM project WHERE id = ?', [id]); log(id, 'delete', nm); persist(); }
  function listProjects() { return rows('SELECT * FROM v_project_summary ORDER BY modified DESC'); }
  /** run any SQL – returns [{columns, values}] like sqlite3 */
  function exec(sql) { var res = db.exec(sql); if (/\b(insert|update|delete|create|drop|alter|replace)\b/i.test(sql)) persist(); return res; }
  function exportBytes() { return db.export(); }
  function importBytes(bytes) { var nd = new SQL.Database(new Uint8Array(bytes)); nd.exec('SELECT COUNT(*) FROM sqlite_master'); db.close(); db = nd; migrate(); persist(); return api; }
  function setting(k, v) { if (v === undefined) return scalar('SELECT value FROM setting WHERE key=?', [k]); if (v === null) db.run('DELETE FROM setting WHERE key=?', [k]); else db.run('INSERT OR REPLACE INTO setting VALUES (?,?)', [k, v]); persist(); }
  function tables() { return rows("SELECT name, type FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY type, name").map(function (t) { t.rows = scalar('SELECT COUNT(*) FROM "' + t.name + '"'); return t; }); }
  function sizeKB() { return Math.round(db.export().length / 1024); }

  /* ---------------- stock register ---------------- */
  function kgm(section) { var s = root.Sections && root.Sections.get(section); if (s) return s.w; var m = /^PL\s*(\d+)/i.exec(section || ''); return m ? null : null; }
  function itemKg(it, qty) { var w = kgm(it.section); if (w) return w * (it.length_mm || 0) / 1000 * qty; var m = /^PL\s*(\d+)/i.exec(it.section || ''); return m ? (+m[1]) * (it.length_mm || 0) * (it.width_mm || 0) * 7.85e-6 * qty : 0; }
  function receive(it) {
    db.run('INSERT INTO stock_item(section, grade, length_mm, width_mm, qty, location, heat_no, supplier, rate_kg, received, is_offcut, remarks) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      [it.section, it.grade || 'E250', +it.length_mm || null, +it.width_mm || null, +it.qty || 1, it.location || '', it.heat_no || '', it.supplier || '', +it.rate_kg || null, it.received || now().slice(0, 10), it.is_offcut ? 1 : 0, it.remarks || '']);
    var id = scalar('SELECT last_insert_rowid()');
    db.run('INSERT INTO stock_txn(at, type, item_id, section, length_mm, qty, kg, project_id, ref, remarks) VALUES (?,?,?,?,?,?,?,?,?,?)', [now(), it.is_offcut ? 'OFFCUT' : 'RECEIPT', id, it.section, +it.length_mm || null, +it.qty || 1, itemKg(it, +it.qty || 1), it.project_id || null, it.ref || it.supplier || '', it.remarks || '']);
    persist(); return id;
  }
  function issue(itemId, qty, projectId, ref, remarks) {
    var it = rows('SELECT * FROM stock_item WHERE id = ?', [itemId])[0]; if (!it) throw new Error('Stock item ' + itemId + ' not found');
    qty = Math.min(+qty || 1, it.qty); if (qty <= 0) throw new Error('No pieces left in stock item ' + itemId);
    db.run('UPDATE stock_item SET qty = qty - ? WHERE id = ?', [qty, itemId]);
    db.run('INSERT INTO stock_txn(at, type, item_id, section, length_mm, qty, kg, project_id, ref, remarks) VALUES (?,?,?,?,?,?,?,?,?,?)', [now(), 'ISSUE', itemId, it.section, it.length_mm, qty, itemKg(it, qty), projectId || null, ref || '', remarks || '']);
    persist(); return it;
  }
  function deleteItem(id) { db.run('DELETE FROM stock_item WHERE id = ?', [id]); db.run("INSERT INTO stock_txn(at, type, item_id, remarks) VALUES (?, 'DELETE', ?, 'item removed')", [now(), id]); persist(); }
  /** best-fit allocation of a project's BOM members to stock bars (rolled & hollow sections), offcuts ≥ minOff kept */
  function allocate(projectId, kerf, minOff) {
    kerf = kerf === undefined ? 3 : kerf; minOff = minOff === undefined ? 500 : minOff;
    var need = rows("SELECT mark, profile, qty, length_mm FROM bom WHERE project_id = ? AND length_mm > 0 AND profile NOT LIKE 'PL%' AND profile NOT LIKE 'BOLT%' AND profile NOT LIKE 'ANCHOR%' ORDER BY profile", [projectId]);
    var bars = {}, pieces = [];
    rows('SELECT * FROM stock_item WHERE qty > 0 AND length_mm > 0 ORDER BY length_mm').forEach(function (it) { (bars[it.section] = bars[it.section] || []); for (var k = 0; k < Math.min(it.qty, 500); k++) bars[it.section].push({ item: it.id, L: it.length_mm, rem: it.length_mm, cuts: [], offcut: !!it.is_offcut, loc: it.location }); });
    need.forEach(function (b) { for (var k = 0; k < Math.min(b.qty || 0, 2000); k++) pieces.push({ mark: b.mark, profile: b.profile, L: b.length_mm }); });
    pieces.sort(function (a, b2) { return a.profile < b2.profile ? -1 : a.profile > b2.profile ? 1 : b2.L - a.L; });
    var buy = {};
    pieces.forEach(function (p) {
      var best = null; (bars[p.profile] || []).forEach(function (br) { if (br.rem >= p.L + (br.cuts.length ? kerf : 0) && (!best || br.rem < best.rem)) best = br; });
      if (best) { best.rem -= p.L + (best.cuts.length ? kerf : 0); best.cuts.push(p.mark + ':' + Math.round(p.L)); }
      else { var k2 = p.profile; buy[k2] = buy[k2] || { profile: k2, pieces: 0, m: 0, kg: 0 }; buy[k2].pieces++; buy[k2].m += p.L / 1000; buy[k2].kg += (kgm(k2) || 0) * p.L / 1000; }
    });
    var used = []; Object.keys(bars).forEach(function (sec) { bars[sec].forEach(function (br) { if (br.cuts.length) used.push({ item: br.item, section: sec, L: br.L, cuts: br.cuts, rem: Math.round(br.rem), keep: br.rem >= minOff, offcut: br.offcut, loc: br.loc }); }); });
    var fromStockKg = used.reduce(function (a, u) { return a + (kgm(u.section) || 0) * (u.L - u.rem) / 1000; }, 0);
    return { used: used, buy: Object.keys(buy).map(function (k3) { return buy[k3]; }), pieces: pieces.length, fromStockKg: fromStockKg, kerf: kerf, minOff: minOff };
  }
  function issueAllocation(projectId, plan) {
    db.run('BEGIN');
    try {
      plan.used.forEach(function (u) {
        var it = rows('SELECT * FROM stock_item WHERE id = ?', [u.item])[0]; if (!it || it.qty < 1) return;
        db.run('UPDATE stock_item SET qty = qty - 1 WHERE id = ?', [u.item]);
        db.run('INSERT INTO stock_txn(at, type, item_id, section, length_mm, qty, kg, project_id, ref, remarks) VALUES (?,?,?,?,?,?,?,?,?,?)', [now(), 'ISSUE', u.item, u.section, u.L, 1, itemKg(it, 1), projectId, 'cutting plan', u.cuts.join(' ')]);
        if (u.keep) { db.run('INSERT INTO stock_item(section, grade, length_mm, qty, location, heat_no, supplier, rate_kg, received, is_offcut, remarks) VALUES (?,?,?,?,?,?,?,?,?,1,?)', [u.section, it.grade, u.rem, 1, it.location, it.heat_no, it.supplier, it.rate_kg, now().slice(0, 10), 'offcut of item ' + u.item]);
          db.run('INSERT INTO stock_txn(at, type, item_id, section, length_mm, qty, kg, project_id, ref, remarks) VALUES (?,?,?,?,?,?,?,?,?,?)', [now(), 'OFFCUT', scalar('SELECT last_insert_rowid()'), u.section, u.rem, 1, itemKg({ section: u.section, length_mm: u.rem }, 1), projectId, 'from item ' + u.item, '']); }
      });
      log(projectId, 'issue', plan.used.length + ' bars issued from stock');
      db.run('COMMIT');
    } catch (e) { db.run('ROLLBACK'); throw e; }
    persist();
  }
  /* ---------------- rates & estimates ---------------- */
  function rates() {
    var E = root.Estimate; if (!E) return {};
    if (!scalar('SELECT COUNT(*) FROM rate')) E.RATES.forEach(function (r2) { db.run('INSERT OR IGNORE INTO rate VALUES (?,?,?,?,?)', [r2[0], r2[1], r2[2], r2[3], r2[4]]); });
    else E.RATES.forEach(function (r2) { db.run('INSERT OR IGNORE INTO rate VALUES (?,?,?,?,?)', [r2[0], r2[1], r2[2], r2[3], r2[4]]); });
    var o = {}; rows('SELECT key, value FROM rate').forEach(function (x) { o[x.key] = x.value; }); return o;
  }
  function setRate(k, v) { db.run('UPDATE rate SET value = ? WHERE key = ?', [+v, k]); persist(); }
  function projectBom(pid) { return rows('SELECT * FROM bom WHERE project_id = ?', [pid]); }
  function projectInputs(pid, module) { var j = scalar('SELECT json FROM project_data WHERE project_id = ? AND module = ?', [pid, module]); try { return j ? JSON.parse(j) : null; } catch (e) { return null; } }
  function saveEstimate(pid, est) {
    db.run('INSERT INTO estimate(project_id, at, steel_kg, direct, basic, total, per_kg, per_m2, json) VALUES (?,?,?,?,?,?,?,?,?)', [pid, now(), est.steelKg, est.direct, est.basic, est.total, est.perKg, est.perM2, JSON.stringify({ rates: est.rates, margins: est.margins })]);
    var eid = scalar('SELECT last_insert_rowid()');
    est.lines.forEach(function (l) { db.run('INSERT INTO estimate_line VALUES (?,?,?,?,?,?,?)', [eid, l.group, l.item, l.qty, l.unit, l.rate, l.amount]); });
    log(pid, 'estimate', 'total ' + Math.round(est.total)); persist(); return eid;
  }

  var api = { receive: receive, issue: issue, deleteItem: deleteItem, allocate: allocate, issueAllocation: issueAllocation, rates: rates, setRate: setRate, projectBom: projectBom, projectInputs: projectInputs, saveEstimate: saveEstimate, init: init, saveProject: saveProject, loadProject: loadProject, deleteProject: deleteProject, listProjects: listProjects, exec: exec, rows: function (s, p) { return rows(s, p); },
    exportBytes: exportBytes, importBytes: importBytes, setting: setting, tables: tables, sizeKB: sizeKB, SAMPLES: SAMPLES, isReady: function () { return !!db; } };
  root.SteelDB = api;
})(this);
