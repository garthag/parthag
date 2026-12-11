#!/usr/bin/env node
/* IS Steel Designer – office server (multi-user shared SQL database).
 *
 *   node server/steel-server.js            (port 8790, data in ./steel-data)
 *   node server/steel-server.js --port 9000 --data D:\SteelData --token MySecret
 *
 * No npm packages needed – Node.js 14 or newer only.
 *
 * What it does
 *   • Holds ONE shared SQLite database file (steel.sqlite) for the whole office.
 *   • Every PC runs the normal offline app; in Database → Office server it pulls the
 *     shared file, works locally, and pushes it back.
 *   • Optimistic locking: every push carries the version it was based on. If somebody
 *     else pushed in between, the push is refused (HTTP 409) and the user pulls first.
 *   • Optional advisory check-out lock ("Ravi is editing – 25 min left").
 *   • Keeps the last 30 versions in steel-data/history for roll-back.
 *   • Also serves the app itself: open http://SERVER-PC:8790/ on any PC on the LAN.
 *
 * Endpoints
 *   GET  /api/info            → { version, size, modified, by, lock }
 *   GET  /api/db              → database bytes (header X-DB-Version)
 *   PUT  /api/db              → body = database bytes; headers If-Match: <base version>, X-User
 *   POST /api/lock            → { user, minutes }   (take / renew lock)
 *   POST /api/unlock          → { user }
 *   GET  /api/history         → list of stored versions
 *   GET  /api/history/<n>     → bytes of version n
 *   GET  /                    → dist/SteelDesigner.html (if built)
 */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path');

function arg(name, def) { var i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : (process.env['STEEL_' + name.toUpperCase()] || def); }
var PORT = +arg('port', 8790), DATA = path.resolve(arg('data', path.join(process.cwd(), 'steel-data'))), TOKEN = arg('token', ''), KEEP = 30;
var DBF = path.join(DATA, 'steel.sqlite'), META = path.join(DATA, 'meta.json'), HIST = path.join(DATA, 'history');
var APP = path.join(__dirname, '..', 'dist', 'SteelDesigner.html');
fs.mkdirSync(HIST, { recursive: true });

var meta = { version: 0, modified: null, by: null, lock: null };
try { meta = Object.assign(meta, JSON.parse(fs.readFileSync(META, 'utf8'))); } catch (e) { /* first run */ }
function saveMeta() { fs.writeFileSync(META + '.tmp', JSON.stringify(meta, null, 1)); fs.renameSync(META + '.tmp', META); }
function lockInfo() { if (meta.lock && meta.lock.until < Date.now()) meta.lock = null; return meta.lock; }
function info() { var sz = 0; try { sz = fs.statSync(DBF).size; } catch (e) { } return { version: meta.version, size: sz, modified: meta.modified, by: meta.by, lock: lockInfo(), server: 'IS Steel Designer office server 1.0' }; }

function send(res, code, body, type, extra) {
  var h = Object.assign({ 'Content-Type': type || 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'X-DB-Version', 'Cache-Control': 'no-store' }, extra || {});
  res.writeHead(code, h); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function readBody(req, max, cb) {
  var chunks = [], n = 0, dead = false;
  req.on('data', function (c) { n += c.length; if (n > max) { dead = true; req.destroy(); return; } chunks.push(c); });
  req.on('end', function () { if (!dead) cb(Buffer.concat(chunks)); });
}
function isSqlite(buf) { return buf.length >= 100 && buf.slice(0, 16).toString('latin1') === 'SQLite format 3\u0000'; }
function log() { console.log(new Date().toISOString().replace('T', ' ').slice(0, 19), Array.prototype.join.call(arguments, ' ')); }

var server = http.createServer(function (req, res) {
  var url = req.url.split('?')[0], user = String(req.headers['x-user'] || 'unknown').slice(0, 40), ip = req.socket.remoteAddress;
  if (req.method === 'OPTIONS') return send(res, 204, '', 'text/plain', { 'Access-Control-Allow-Methods': 'GET,PUT,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,If-Match,X-User,X-Token', 'Access-Control-Max-Age': '600' });
  if ((url === '/' || url === '/index.html') && req.method === 'GET') {
    if (fs.existsSync(APP)) return send(res, 200, fs.readFileSync(APP), 'text/html; charset=utf-8');
    return send(res, 404, 'Build the app first: node build.js', 'text/plain');
  }
  if (url.indexOf('/api/') !== 0) return send(res, 404, { error: 'not found' });
  if (TOKEN && req.headers['x-token'] !== TOKEN) return send(res, 401, { error: 'wrong or missing office token' });

  if (url === '/api/info' && req.method === 'GET') return send(res, 200, info());
  if (url === '/api/db' && req.method === 'GET') {
    if (!fs.existsSync(DBF)) return send(res, 404, { error: 'no shared database yet – push one from any PC' });
    log('pull v' + meta.version, user, ip);
    return send(res, 200, fs.readFileSync(DBF), 'application/x-sqlite3', { 'X-DB-Version': String(meta.version) });
  }
  if (url === '/api/db' && req.method === 'PUT') {
    var base = req.headers['if-match'], force = req.headers['x-force'] === '1';
    if (!force && String(base) !== String(meta.version)) return send(res, 409, { error: 'conflict', message: 'The shared database changed (now v' + meta.version + ' by ' + meta.by + '). Pull first.', info: info() });
    var lk = lockInfo();
    if (lk && lk.user !== user && !force) return send(res, 423, { error: 'locked', message: lk.user + ' has the database checked out', info: info() });
    return readBody(req, 512 * 1024 * 1024, function (buf) {
      if (!isSqlite(buf)) return send(res, 400, { error: 'not an SQLite database' });
      if (fs.existsSync(DBF)) fs.copyFileSync(DBF, path.join(HIST, 'v' + String(meta.version).padStart(5, '0') + '.sqlite'));
      fs.writeFileSync(DBF + '.tmp', buf); fs.renameSync(DBF + '.tmp', DBF);
      meta.version++; meta.modified = new Date().toISOString(); meta.by = user; saveMeta();
      var old = fs.readdirSync(HIST).filter(function (f) { return /^v\d+\.sqlite$/.test(f); }).sort();
      old.slice(0, Math.max(0, old.length - KEEP)).forEach(function (f) { fs.unlinkSync(path.join(HIST, f)); });
      log('push v' + meta.version, user, ip, Math.round(buf.length / 1024) + ' KB' + (force ? ' (forced)' : ''));
      send(res, 200, info(), null, { 'X-DB-Version': String(meta.version) });
    });
  }
  if (url === '/api/lock' && req.method === 'POST') return readBody(req, 4096, function (b) {
    var o = {}; try { o = JSON.parse(b.toString() || '{}'); } catch (e) { }
    var lk = lockInfo(), who = String(o.user || user).slice(0, 40);
    if (lk && lk.user !== who) return send(res, 423, { error: 'locked', info: info() });
    meta.lock = { user: who, since: lk ? lk.since : new Date().toISOString(), until: Date.now() + Math.min(240, Math.max(5, +o.minutes || 30)) * 60000 }; saveMeta();
    log('lock', who, ip); send(res, 200, info());
  });
  if (url === '/api/unlock' && req.method === 'POST') return readBody(req, 4096, function (b) {
    var o = {}; try { o = JSON.parse(b.toString() || '{}'); } catch (e) { }
    var lk = lockInfo(), who = String(o.user || user);
    if (lk && lk.user !== who && !o.force) return send(res, 423, { error: 'locked by ' + lk.user, info: info() });
    meta.lock = null; saveMeta(); log('unlock', who, ip); send(res, 200, info());
  });
  if (url === '/api/history' && req.method === 'GET') {
    return send(res, 200, fs.readdirSync(HIST).filter(function (f) { return /^v\d+\.sqlite$/.test(f); }).sort().reverse().map(function (f) { var s = fs.statSync(path.join(HIST, f)); return { version: +f.slice(1, 6), size: s.size, saved: s.mtime }; }));
  }
  var m = /^\/api\/history\/(\d+)$/.exec(url);
  if (m && req.method === 'GET') {
    var f = path.join(HIST, 'v' + String(+m[1]).padStart(5, '0') + '.sqlite');
    if (!fs.existsSync(f)) return send(res, 404, { error: 'no such version' });
    return send(res, 200, fs.readFileSync(f), 'application/x-sqlite3', { 'X-DB-Version': m[1] });
  }
  send(res, 404, { error: 'not found' });
});

if (require.main === module) {
  server.listen(PORT, function () {
    var ips = []; var ni = require('os').networkInterfaces();
    Object.keys(ni).forEach(function (k) { ni[k].forEach(function (a) { if (a.family === 'IPv4' && !a.internal) ips.push(a.address); }); });
    log('IS Steel Designer office server on port ' + PORT + ' · data ' + DATA + (TOKEN ? ' · token required' : ' · no token (LAN only!)'));
    ips.forEach(function (ip) { log('  other PCs: http://' + ip + ':' + PORT + '/'); });
  });
}
module.exports = server;
