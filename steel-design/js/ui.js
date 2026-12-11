/* Smart UI layer – search, click and design.
 *
 *   • Global search palette (Ctrl+K or "/"): modules, actions, model library, building systems,
 *     modeller tools & templates, every IS section, input fields on screen and IS codes –
 *     type a few letters, press Enter or click.
 *   • Visual section picker: shape filters with drawings (I, BU, channel, angle, double angle,
 *     CHS, SHS/RHS, rod, cold-formed Z/C), search, sort, favourites, recent – attached
 *     automatically to every section field in the app (🔍 button next to it).
 *   • Section card: scaled drawing with dimensions, properties, IS 800 class and live
 *     capacities (axial vs KL, moment vs unbraced length, safe UDL vs span – sliders).
 *   • Built-up (BU) section builder with sliders, compare up to 4 sections side by side.
 *   • Start screen with "What do you want to design?" tiles and keyboard shortcuts (?).
 */
(function () {
  'use strict';
  var S = window.Sections, H = window.Handbook, DS = window.Design;
  function $(q, el) { return (el || document).querySelector(q); }
  function $$(q, el) { return Array.prototype.slice.call((el || document).querySelectorAll(q)); }
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fx(v, d) { return v === null || v === undefined || isNaN(v) ? '–' : (+v).toFixed(d === undefined ? 1 : d); }
  var LS = { get: function (k, d) { try { var v = JSON.parse(localStorage.getItem('is-ui-' + k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } }, set: function (k, v) { try { localStorage.setItem('is-ui-' + k, JSON.stringify(v)); } catch (e) { } } };

  /* ================= shapes ================= */
  var KINDS = [
    ['all', 'All', null], ['I', 'Beams (I)', 'I'], ['H', 'Columns (H / WPB)', 'H'], ['BU', 'Built-up I', 'BU'], ['C', 'Channels', 'C'], ['L', 'Angles', 'L'], ['2L', 'Double angles', '2L'],
    ['CHS', 'Pipes (CHS)', 'CHS'], ['SHS', 'SHS / RHS', 'SHS'], ['ROD', 'Rods', 'ROD'], ['CF', 'Cold-formed Z / C', 'CFZ'], ['fav', '★ Favourites', null], ['recent', '🕘 Recent', null]];
  function kindOf(s) {
    if (!s) return 'I';
    if (s.family === 'BU') return 'BU';
    if (s.type === 'I') return /ISHB|WPB/.test(s.family) ? 'H' : 'I';
    if (s.type === 'C') return 'C';
    if (s.type === 'L') return 'L';
    if (s.type === '2L') return '2L';
    if (s.type === 'ROD') return 'ROD';
    if (s.type === 'HOLLOW') return s.family === 'CHS' ? 'CHS' : 'SHS';
    if (s.type === 'CF') return 'CF';
    return 'I';
  }
  var ICON = { // generic 24×24 icons
    I: 'M5 4h14M5 20h14M12 4v16', H: 'M4 4h16M4 20h16M12 4v16M4 7h16M4 17h16', BU: 'M4 4h16M4 20h16M12 4v16M4 5h16M4 19h16', C: 'M18 4H7v16h11', L: 'M6 4v16h14', '2L': 'M10 4v16H3M14 4v16h7',
    CHS: 'M12 3a9 9 0 1 0 .01 0M12 6a6 6 0 1 0 .01 0', SHS: 'M4 4h16v16H4zM7 7h10v10H7z', ROD: 'M12 4a8 8 0 1 0 .01 0', CF: 'M8 3h-3M8 3v18h9v-3M5 3v3', CFZ: 'M3 6V3h8v18h9v-3'
  };
  function icon(k, sz) { var p = ICON[k] || ICON.I; return '<svg class="ico" width="' + (sz || 18) + '" height="' + (sz || 18) + '" viewBox="0 0 24 24"><path d="' + p + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>'; }

  /** scaled cross-section drawing; opts.dims adds dimension lines */
  function shapeSVG(s, px, opts) {
    opts = opts || {};
    var h = s.h || s.d || 50, b = s.b || h, tf = s.tf || s.t || 3, tw = s.tw || s.t || 3, t = s.t || tf, k = kindOf(s);
    var pad = opts.dims ? 0.32 : 0.1, W = Math.max(h, b) * (1 + 2 * pad), ox = (W - b) / 2, oy = (W - h) / 2, P = [], f = 'var(--shape,#0b5cad)';
    var poly = function (pts) { return '<path d="M' + pts.map(function (p) { return (ox + p[0]).toFixed(2) + ' ' + (oy + p[1]).toFixed(2); }).join('L') + 'Z" fill="' + f + '" fill-opacity=".85" stroke="#06325f" stroke-width="' + (W / 250).toFixed(2) + '"/>'; };
    if (k === 'I' || k === 'H' || k === 'BU') P.push(poly([[0, 0], [b, 0], [b, tf], [b / 2 + tw / 2, tf], [b / 2 + tw / 2, h - tf], [b, h - tf], [b, h], [0, h], [0, h - tf], [b / 2 - tw / 2, h - tf], [b / 2 - tw / 2, tf], [0, tf]]));
    else if (k === 'C') P.push(poly([[0, 0], [b, 0], [b, tf], [tw, tf], [tw, h - tf], [b, h - tf], [b, h], [0, h]]));
    else if (k === 'L') P.push(poly([[0, 0], [t, 0], [t, h - t], [b, h - t], [b, h], [0, h]]));
    else if (k === '2L') { var one = (b - (s.gap || 10)) / 2; P.push(poly([[0, h - t], [one - t, h - t], [one - t, 0], [one, 0], [one, h], [0, h]])); P.push(poly([[b - one, 0], [b - one + t, 0], [b - one + t, h - t], [b, h - t], [b, h], [b - one, h]])); }
    else if (k === 'CHS' || k === 'ROD') { var r = h / 2; P.push('<circle cx="' + (ox + b / 2) + '" cy="' + (oy + h / 2) + '" r="' + (k === 'ROD' ? r : r - t / 2) + '" fill="' + (k === 'ROD' ? f : 'none') + '" fill-opacity=".85" stroke="' + (k === 'ROD' ? '#06325f' : f) + '" stroke-width="' + (k === 'ROD' ? W / 250 : t) + '"/>'); }
    else if (k === 'SHS') P.push('<path d="M' + ox + ' ' + oy + 'h' + b + 'v' + h + 'h' + (-b) + 'Z M' + (ox + t) + ' ' + (oy + t) + 'v' + (h - 2 * t) + 'h' + (b - 2 * t) + 'v' + (-(h - 2 * t)) + 'Z" fill="' + f + '" fill-opacity=".85" fill-rule="evenodd" stroke="#06325f" stroke-width="' + (W / 250).toFixed(2) + '"/>');
    else if (k === 'CF') {
      var lip = s.lip || 15, z = /Z/.test(s.family);
      var pts = z ? [[b, h - lip], [b, h], [b / 2, h], [b / 2, 0], [0, 0], [0, lip]] : [[b, lip], [b, 0], [t, 0], [t, h], [b, h], [b, h - lip]];
      if (z) pts = [[0, lip], [0, 0], [b / 2, 0], [b / 2, h], [b, h], [b, h - lip]];
      P.push('<path d="M' + pts.map(function (p) { return (ox + p[0]) + ' ' + (oy + p[1]); }).join('L') + '" fill="none" stroke="' + f + '" stroke-width="' + Math.max(t, W / 120) + '" stroke-linejoin="miter"/>');
    }
    var D = '';
    if (opts.dims) {
      var fs = W / 22, sw = W / 400, c = '#5b6778', g = W * 0.06;
      var dim = function (x1, y1, x2, y2, txt, vert) {
        var mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + c + '" stroke-width="' + sw + '" marker-start="url(#ar)" marker-end="url(#ar)"/>' +
          '<text x="' + (vert ? mx - fs * 0.5 : mx) + '" y="' + (vert ? my : my - fs * 0.4) + '" font-size="' + fs + '" fill="#16202e" text-anchor="middle"' + (vert ? ' transform="rotate(-90 ' + (mx - fs * 0.5) + ' ' + my + ')"' : '') + '>' + txt + '</text>';
      };
      D += '<defs><marker id="ar" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="' + c + '"/></marker></defs>';
      D += dim(ox - g, oy, ox - g, oy + h, (k === 'ROD' ? 'Ø ' : 'h ') + fx(h, 1), true);
      if (k !== 'ROD' && k !== 'CHS') D += dim(ox, oy + h + g, ox + b, oy + h + g, 'b ' + fx(b, 1));
      if (k === 'I' || k === 'H' || k === 'BU' || k === 'C') D += '<text x="' + (ox + b + g * 0.4) + '" y="' + (oy + tf + fs * 0.3) + '" font-size="' + fs + '" fill="#16202e">tf ' + fx(tf, 1) + '</text><text x="' + (ox + (k === 'C' ? tw : b / 2 + tw / 2) + g * 0.3) + '" y="' + (oy + h / 2) + '" font-size="' + fs + '" fill="#16202e">tw ' + fx(tw, 1) + '</text>';
      else if (k !== 'ROD') D += '<text x="' + (ox + b + g * 0.3) + '" y="' + (oy + h / 2) + '" font-size="' + fs + '" fill="#16202e">t ' + fx(t, 1) + '</text>';
    }
    return '<svg viewBox="0 0 ' + W.toFixed(1) + ' ' + W.toFixed(1) + '" width="' + px + '" height="' + px + '" class="shape">' + D + P.join('') + '</svg>';
  }

  /* ================= capacities ================= */
  function interp(rows, x, key, get) { var v = null; for (var i = 0; i < rows.length; i++) { var a = rows[i], b = rows[i + 1]; if (x <= a[key]) return get(a); if (b && x <= b[key]) { var ga = get(a), gb = get(b); if (ga === null || gb === null) return null; return ga + (gb - ga) * (x - a[key]) / (b[key] - a[key]); } v = get(a); } return v; }
  function caps(s, grade) { try { return H.capacity(s, grade || 'E250', 'LSM'); } catch (e) { return null; } }
  function Pd(c, KL) { return interp(c.P, KL, 'KL', function (r) { var m = null; c.axes.forEach(function (a) { if (r[a] === null) m = null; else if (m === null || r[a] < m) m = r[a]; }); c.axes.forEach(function (a) { if (r[a] === null) m = null; }); return m; }); }
  function Md(c, L) { return c.MLT ? interp(c.MLT, L, 'L', function (r) { return r.M; }) : c.Mz; }
  function UDL(c, L) { return c.UDL ? interp(c.UDL, L, 'L', function (r) { return r.safe; }) : null; }

  /* ================= modal ================= */
  function modal(html, cls) {
    closeModal();
    var m = document.createElement('div'); m.className = 'ux-back'; m.id = 'uxModal';
    m.innerHTML = '<div class="ux-modal ' + (cls || '') + '">' + html + '</div>';
    m.addEventListener('mousedown', function (e) { if (e.target === m) closeModal(); });
    document.body.appendChild(m);
    return m.firstChild;
  }
  function closeModal() { var m = $('#uxModal'); if (m) m.parentNode.removeChild(m); }
  function toast(msg) {
    var t = document.createElement('div'); t.className = 'ux-toast'; t.textContent = msg; document.body.appendChild(t);
    setTimeout(function () { t.classList.add('out'); }, 2200); setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2700);
  }

  /* ================= section card ================= */
  var cmp = LS.get('compare', []), favs = LS.get('favs', []), recent = LS.get('recentSecs', []);
  function addRecent(n) { recent = [n].concat(recent.filter(function (x) { return x !== n; })).slice(0, 16); LS.set('recentSecs', recent); }
  function cardHTML(s, opt) {
    opt = opt || {};
    var grade = LS.get('grade', 'E250'), c = caps(s, grade), fy = S.fyOf(grade, Math.max(s.tf || s.t || 0, s.tw || 0)), cls = c ? c.cls : '';
    var KL = LS.get('KL', 3), Lb = LS.get('Lb', 3), Sp = LS.get('Sp', 6), fav = favs.indexOf(s.name) >= 0, inCmp = cmp.indexOf(s.name) >= 0;
    var row = function (a, b, u) { return '<tr><td>' + a + '</td><td class="num"><b>' + b + '</b> <span class="muted">' + (u || '') + '</span></td></tr>'; };
    var h = '<div class="ux-card" data-sec="' + esc(s.name) + '">' +
      '<div class="ux-cardhead"><div><div class="ux-secname">' + esc(s.name) + '</div><div class="muted small">' + esc((S.FAMILIES.filter(function (f) { return f.id === s.family; })[0] || { label: s.family === 'BU' ? 'Built-up welded I-section' : s.family }).label) + '</div></div>' +
      '<button class="small ux-fav' + (fav ? ' on' : '') + '" data-ux="fav" title="Favourite">' + (fav ? '★' : '☆') + '</button></div>' +
      '<div class="ux-cardbody"><div class="ux-draw">' + shapeSVG(s, 200, { dims: true }) + '</div><table class="ux-props">' +
      row('Weight', fx(s.w, 2), 'kg/m') + row('Area A', fx(s.A / 100, 2), 'cm²') + row('I<sub>z</sub> / I<sub>y</sub>', fx(s.Iz / 1e4, 0) + ' / ' + fx(s.Iy / 1e4, 0), 'cm⁴') +
      row('Z<sub>e,z</sub> / Z<sub>p,z</sub>', fx((s.Zez || 0) / 1e3, 1) + ' / ' + fx((s.Zpz || 0) / 1e3, 1), 'cm³') + row('r<sub>z</sub> / r<sub>y</sub>', fx(s.rz, 1) + ' / ' + fx(s.ry, 1), 'mm') +
      row('Class (IS 800 Table 2)', esc(cls || '–'), 'fy ' + fy) + '</table></div>';
    if (c) {
      h += '<div class="ux-caps"><div class="ux-caphead">IS 800:2007 design capacity <select data-ux="grade">' + Object.keys(S.GRADES).map(function (g) { return '<option' + (g === grade ? ' selected' : '') + '>' + g + '</option>'; }).join('') + '</select> <span class="muted small">limit state, γm0 1.10</span></div>' +
        '<div class="ux-capgrid"><div><span>Tension T<sub>dg</sub></span><b>' + fx(c.T, 0) + ' kN</b></div>' + (c.V ? '<div><span>Shear V<sub>d</sub></span><b>' + fx(c.V, 0) + ' kN</b></div>' : '') + (c.Mz ? '<div><span>Moment M<sub>dz</sub> (restrained)</span><b>' + fx(c.Mz, 1) + ' kNm</b></div>' : '') + '</div>' +
        slider('KL', 'Compression P<sub>d</sub> at KL', KL, 0.5, 12, 0.5, 'm', fx(Pd(c, KL), 0) + ' kN') +
        (c.MLT ? slider('Lb', 'Moment M<sub>d</sub> unbraced length', Lb, 0.5, 12, 0.5, 'm', fx(Md(c, Lb), 1) + ' kNm') : '') +
        (c.UDL ? slider('Sp', 'Safe UDL (service) on simple span', Sp, 1, 12, 0.5, 'm', fx(UDL(c, Sp), 1) + ' kN/m') : '') + '</div>';
    }
    h += '<div class="ux-actions">' + (opt.use ? '<button class="primary" data-ux="use">✔ Use ' + esc(s.name) + '</button>' : '') +
      (window.ModellerUI && ModellerUI.selected && ModellerUI.selected() ? '<button data-ux="apply">Apply to ' + ModellerUI.selected() + ' selected member(s)</button>' : '') +
      '<button data-ux="cmp">' + (inCmp ? '✓ In compare' : '＋ Compare') + '</button><button data-ux="hb">📘 Handbook tables</button><button data-ux="copy">⧉ Copy name</button></div></div>';
    return h;
  }
  function slider(k, label, v, mn, mx, st, u, out) { return '<div class="ux-slider"><label>' + label + ' <b data-out="' + k + '">' + v + ' ' + u + '</b></label><input type="range" data-sl="' + k + '" min="' + mn + '" max="' + mx + '" step="' + st + '" value="' + v + '"><output data-res="' + k + '">' + out + '</output></div>'; }
  function wireCard(host, s, onUse, rerender) {
    var c = caps(s, LS.get('grade', 'E250'));
    $$('[data-sl]', host).forEach(function (r) {
      r.oninput = function () {
        var k = r.getAttribute('data-sl'), v = +r.value; LS.set(k, v);
        $('[data-out="' + k + '"]', host).textContent = v + ' m';
        $('[data-res="' + k + '"]', host).textContent = k === 'KL' ? fx(Pd(c, v), 0) + ' kN' : k === 'Lb' ? fx(Md(c, v), 1) + ' kNm' : fx(UDL(c, v), 1) + ' kN/m';
      };
    });
    var on = function (a, f) { var b = $('[data-ux="' + a + '"]', host); if (b) b.onclick = f; };
    var g = $('[data-ux="grade"]', host); if (g) g.onchange = function () { LS.set('grade', g.value); rerender(); };
    on('use', function () { addRecent(s.name); onUse(s.name); });
    on('apply', function () { var n = ModellerUI.applySection(s.name); addRecent(s.name); toast(s.name + ' applied to ' + n + ' member(s)'); rerender(); });
    on('fav', function () { var i = favs.indexOf(s.name); if (i >= 0) favs.splice(i, 1); else favs.push(s.name); LS.set('favs', favs); rerender(); });
    on('cmp', function () { var i = cmp.indexOf(s.name); if (i >= 0) cmp.splice(i, 1); else { cmp.push(s.name); if (cmp.length > 4) cmp.shift(); } LS.set('compare', cmp); rerender(); updateTray(); });
    on('copy', function () { try { navigator.clipboard.writeText(s.name); } catch (e) { } toast('Copied ' + s.name); });
    on('hb', function () { closeModal(); goTab('handbook'); setTimeout(function () { var q = $('#hbQ'); if (q) { q.value = s.name; q.dispatchEvent(new Event('input', { bubbles: true })); q.dispatchEvent(new Event('change', { bubbles: true })); } }, 150); });
  }
  function openCard(name) {
    var s = S.get(name); if (!s) { toast('Unknown section ' + name); return; }
    addRecent(s.name);
    var render = function () { var m = modal('<button class="ux-x" data-ux="close">✕</button>' + cardHTML(s), 'narrow'); $('[data-ux="close"]', m).onclick = closeModal; wireCard(m, s, function () { }, render); };
    render();
  }

  /* ================= section picker ================= */
  /** opts: { value, allowed: [names] | null, onPick(name), title } */
  function picker(opts) {
    opts = opts || {};
    var allowed = opts.allowed, st = { kind: LS.get('pkKind', 'all'), q: '', sort: LS.get('pkSort', 'w'), sel: opts.value && S.get(opts.value) ? S.get(opts.value).name : null };
    var base = allowed ? allowed.map(function (n) { return S.get(n); }).filter(Boolean) : S.LIB.slice();
    if (allowed && st.kind !== 'all' && !base.some(function (s) { return kindOf(s) === st.kind; })) st.kind = 'all';
    var bu = LS.get('bu', { h: 600, b: 250, tf: 16, tw: 10 });
    var m = modal('<div class="ux-pk"><div class="ux-pkhead"><b>' + esc(opts.title || 'Choose a section') + '</b><input id="uxQ" placeholder="Search: ISMB 3, 75x50, pipe, 2-ISA, 600x…" autocomplete="off"><select id="uxSort"><option value="w">Sort: lightest first</option><option value="h">Sort: depth</option><option value="Iz">Sort: stiffness Iz</option><option value="name">Sort: name</option></select><button class="ux-x" data-ux="close">✕</button></div>' +
      '<div class="ux-chips" id="uxChips"></div><div class="ux-pkbody"><div class="ux-list" id="uxList"></div><div class="ux-side" id="uxSide"></div></div><div class="ux-tray" id="uxTray"></div></div>', 'wide');
    $('[data-ux="close"]', m).onclick = closeModal;
    $('#uxSort').value = st.sort;
    function chips() {
      $('#uxChips').innerHTML = KINDS.filter(function (k) { return k[0] === 'all' || k[0] === 'fav' || k[0] === 'recent' || (k[0] === 'BU' && !allowed) || base.some(function (s) { return kindOf(s) === k[0]; }); })
        .map(function (k) { return '<button class="ux-chip' + (st.kind === k[0] ? ' on' : '') + '" data-k="' + k[0] + '">' + (k[2] ? icon(k[2], 16) : '') + esc(k[1]) + '</button>'; }).join('');
      $$('#uxChips [data-k]').forEach(function (b) { b.onclick = function () { st.kind = b.getAttribute('data-k'); LS.set('pkKind', st.kind); chips(); list(); }; });
    }
    function match(s, q) {
      if (!q) return true;
      var n = s.name.toUpperCase(), words = q.toUpperCase().replace(/PIPE|TUBE/, 'CHS').replace(/BOX/, 'SHS').split(/\s+/).filter(Boolean);
      return words.every(function (w) { return n.indexOf(w) >= 0 || (/^\d+$/.test(w) && Math.abs((s.h || 0) - +w) < 0.5); });
    }
    function filtered() {
      var L = base;
      if (st.kind === 'fav') L = favs.map(function (n) { return S.get(n); }).filter(Boolean);
      else if (st.kind === 'recent') L = recent.map(function (n) { return S.get(n); }).filter(Boolean);
      else if (st.kind !== 'all') L = L.filter(function (s) { return kindOf(s) === st.kind; });
      if (allowed) L = L.filter(function (s) { return allowed.indexOf(s.name) >= 0; });
      L = L.filter(function (s) { return match(s, st.q); });
      if (st.kind !== 'recent') L = L.slice().sort(function (a, b) { return st.sort === 'name' ? a.name.localeCompare(b.name, undefined, { numeric: true }) : (a[st.sort] || 0) - (b[st.sort] || 0); });
      return L;
    }
    function list() {
      if (st.kind === 'BU') { buBuilder(); return; }
      var L = filtered(), more = L.length > 240;
      $('#uxList').innerHTML = (L.length ? '' : '<p class="muted" style="padding:20px">No section matches. Try fewer letters, e.g. “ISMB 3” or “65x”.</p>') + L.slice(0, 240).map(function (s) {
        return '<div class="ux-tile' + (s.name === st.sel ? ' on' : '') + '" data-n="' + esc(s.name) + '" tabindex="0">' + shapeSVG(s, 46) + '<div><b>' + esc(s.name) + '</b><span>' + fx(s.w, 1) + ' kg/m · ' + fx(s.h, 0) + (s.type === 'ROD' || s.family === 'CHS' ? '' : '×' + fx(s.b, 0)) + '</span></div>' + (favs.indexOf(s.name) >= 0 ? '<i>★</i>' : '') + '</div>';
      }).join('') + (more ? '<p class="muted small" style="grid-column:1/-1;padding:6px">Showing 240 of ' + L.length + ' – type to narrow down.</p>' : '');
      $$('#uxList .ux-tile').forEach(function (t) {
        t.onclick = function () { st.sel = t.getAttribute('data-n'); $$('#uxList .ux-tile').forEach(function (x) { x.classList.toggle('on', x === t); }); side(); };
        t.ondblclick = function () { if (opts.onPick) { addRecent(t.getAttribute('data-n')); opts.onPick(t.getAttribute('data-n')); closeModal(); } };
        t.onkeydown = function (e) { if (e.key === 'Enter') t.ondblclick(); };
      });
      if (!st.sel && L[0]) st.sel = L[0].name;
      side();
    }
    function side() {
      var s = st.sel && S.get(st.sel);
      if (!s) { $('#uxSide').innerHTML = '<p class="muted">Click a section to see its drawing, properties and capacities.</p>'; return; }
      $('#uxSide').innerHTML = cardHTML(s, { use: !!opts.onPick });
      wireCard($('#uxSide'), s, function (n) { if (opts.onPick) opts.onPick(n); closeModal(); }, function () { side(); if (st.kind === 'fav') list(); });
    }
    function buBuilder() {
      var f = function (k, l, mn, mx, stp) { return '<div class="ux-slider"><label>' + l + ' <b data-bo="' + k + '">' + bu[k] + ' mm</b></label><input type="range" data-bu="' + k + '" min="' + mn + '" max="' + mx + '" step="' + stp + '" value="' + bu[k] + '"></div>'; };
      $('#uxList').innerHTML = '<div class="ux-bu"><h3>Built-up welded I-section</h3><p class="muted small">Drag the sliders – the section, properties and capacities update live. Plate sizes in mm (IS 2062 plates).</p>' +
        f('h', 'Overall depth h', 200, 1500, 10) + f('b', 'Flange width b', 100, 600, 10) + f('tf', 'Flange thickness tf', 6, 40, 1) + f('tw', 'Web thickness tw', 5, 25, 1) +
        '<div class="muted small" id="uxBuChk"></div></div>';
      var upd = function () {
        var name = 'BU ' + bu.h + 'x' + bu.b + 'x' + bu.tf + '/' + bu.tw; st.sel = name; LS.set('bu', bu);
        var dw = (bu.h - 2 * bu.tf) / bu.tw, bf = (bu.b / 2) / bu.tf, eps = Math.sqrt(250 / 250);
        $('#uxBuChk').innerHTML = 'Web d/tw = ' + fx(dw, 0) + (dw > 200 * eps ? ' <b style="color:var(--bad)">> 200ε – needs stiffeners (cl 8.6)</b>' : dw > 84 * eps ? ' (slender web for bending, > 84ε)' : ' (plastic web)') + ' · flange b/tf = ' + fx(bf, 1) + (bf > 13.6 ? ' (slender)' : bf > 9.4 ? ' (semi-compact)' : bf > 8.4 ? ' (compact)' : ' (plastic)');
        side();
      };
      $$('[data-bu]').forEach(function (r) { r.oninput = function () { bu[r.getAttribute('data-bu')] = +r.value; $('[data-bo="' + r.getAttribute('data-bu') + '"]').textContent = r.value + ' mm'; upd(); }; });
      upd();
    }
    var qi = $('#uxQ');
    qi.oninput = function () { st.q = qi.value.trim(); if (st.kind === 'BU' || st.kind === 'fav' || st.kind === 'recent') { st.kind = 'all'; chips(); } list(); };
    qi.onkeydown = function (e) { if (e.key === 'Enter') { var t = $('#uxList .ux-tile'); if (t) t.ondblclick(); } if (e.key === 'ArrowDown') { var f = $('#uxList .ux-tile'); if (f) { e.preventDefault(); f.focus(); f.click(); } } };
    $('#uxSort').onchange = function () { st.sort = this.value; LS.set('pkSort', st.sort); list(); };
    chips(); list(); updateTray(); setTimeout(function () { qi.focus(); }, 30);
    if (st.sel) { var el = $('#uxList .ux-tile.on'); if (el) el.scrollIntoView({ block: 'center' }); }
  }
  function updateTray() {
    var t = $('#uxTray'); if (!t) return;
    t.innerHTML = cmp.length ? '<span class="muted small">Compare:</span>' + cmp.map(function (n) { return '<span class="ux-pill">' + esc(n) + ' <a data-rm="' + esc(n) + '">✕</a></span>'; }).join('') + (cmp.length > 1 ? '<button class="small primary" data-ux="docmp">Compare ' + cmp.length + ' sections</button>' : '<span class="muted small">add one more to compare</span>') : '';
    $$('[data-rm]', t).forEach(function (a) { a.onclick = function () { cmp = cmp.filter(function (x) { return x !== a.getAttribute('data-rm'); }); LS.set('compare', cmp); updateTray(); }; });
    var d = $('[data-ux="docmp"]', t); if (d) d.onclick = compare;
  }
  function compare() {
    var L = cmp.map(function (n) { return S.get(n); }).filter(Boolean), g = LS.get('grade', 'E250'), C = L.map(function (s) { return caps(s, g); }), KL = LS.get('KL', 3), Lb = LS.get('Lb', 3), Sp = LS.get('Sp', 6);
    var best = function (vals, hi) { var v = vals.filter(function (x) { return x !== null && !isNaN(x); }); var b = hi ? Math.max.apply(null, v) : Math.min.apply(null, v); return function (x) { return x === b && v.length > 1 ? ' class="num ux-best"' : ' class="num"'; }; };
    var rows = [['Weight kg/m', L.map(function (s) { return s.w; }), false, 2], ['Area cm²', L.map(function (s) { return s.A / 100; }), true, 1], ['Iz cm⁴', L.map(function (s) { return s.Iz / 1e4; }), true, 0], ['Iy cm⁴', L.map(function (s) { return s.Iy / 1e4; }), true, 0],
      ['Zp,z cm³', L.map(function (s) { return (s.Zpz || 0) / 1e3; }), true, 1], ['ry mm', L.map(function (s) { return s.ry; }), true, 1],
      ['Pd at KL ' + KL + ' m (kN)', C.map(function (c) { return c ? Pd(c, KL) : null; }), true, 0], ['Md at Lb ' + Lb + ' m (kNm)', C.map(function (c) { return c ? Md(c, Lb) : null; }), true, 1],
      ['Safe UDL span ' + Sp + ' m (kN/m)', C.map(function (c) { return c ? UDL(c, Sp) : null; }), true, 1],
      ['Md per kg/m (efficiency)', C.map(function (c, i) { return c && c.Mz ? c.Mz / L[i].w : null; }), true, 2]];
    var m = modal('<button class="ux-x" data-ux="close">✕</button><h3>Compare sections <span class="muted small">grade ' + g + ' · IS 800 limit state · best value in green</span></h3><table class="ux-cmp"><tr><th></th>' + L.map(function (s) { return '<th>' + shapeSVG(s, 70) + '<br>' + esc(s.name) + '</th>'; }).join('') + '</tr>' +
      rows.map(function (r) { var bf = best(r[1], r[2]); return '<tr><td>' + r[0] + '</td>' + r[1].map(function (v) { return '<td' + bf(v) + '>' + fx(v, r[3]) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table><p class="muted small">Slider values (KL, Lb, span) are the ones last used in a section card.</p>', 'wide');
    $('[data-ux="close"]', m).onclick = closeModal;
  }

  /* ---------- attach the picker to every section field ---------- */
  function isSecSelect(el) {
    if (el.tagName !== 'SELECT' || el.options.length < 3) return false;
    var n = 0; for (var i = 0; i < el.options.length && i < 12; i++) if (S.get(el.options[i].value || el.options[i].text)) n++;
    return n >= Math.min(el.options.length, 12) * 0.7;
  }
  function decorate(root) {
    $$('select, input[list]', root || document).forEach(function (el) {
      if (el.getAttribute('data-uxpk') || el.closest('.ux-modal')) return;
      var isList = el.tagName === 'INPUT' && /Secs|sec/i.test(el.getAttribute('list') || '');
      if (!isList && !isSecSelect(el)) return;
      el.setAttribute('data-uxpk', '1');
      var b = document.createElement('button'); b.type = 'button'; b.className = 'ux-pkbtn'; b.title = 'Browse sections (drawing, properties, capacity)'; b.innerHTML = icon(kindOf(S.get(el.value)), 15);
      var wrap = document.createElement('span'); wrap.className = 'ux-pkwrap'; el.parentNode.insertBefore(wrap, el); wrap.appendChild(el); wrap.appendChild(b);
      b.onclick = function (e) {
        e.preventDefault();
        var allowed = el.tagName === 'SELECT' ? Array.prototype.map.call(el.options, function (o) { return o.value || o.text; }).filter(function (n) { return S.get(n); }) : null;
        var lbl = el.closest('.field') && $('label', el.closest('.field'));
        picker({ value: el.value, allowed: allowed, title: lbl ? lbl.textContent : 'Choose a section', onPick: function (n) {
          if (el.tagName === 'SELECT') { var o = Array.prototype.filter.call(el.options, function (o) { return (o.value || o.text) === n; })[0]; if (o) el.value = o.value || o.text; } else el.value = n;
          el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
          var ky = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }); if (el.tagName === 'INPUT') el.dispatchEvent(ky);
          toast('Section ' + n + ' selected');
        } });
      };
    });
  }

  /* ================= navigation helpers ================= */
  function goTab(t) { var b = $('#tabs button[data-tab="' + t + '"]'); if (b) b.click(); window.scrollTo(0, 0); }
  function later(f, ms) { setTimeout(f, ms || 120); }
  function clickSel(sel) { var e = $(sel); if (e) e.click(); return !!e; }
  function setField(k, v) { var e = $('[data-k="' + k + '"]'); if (!e) return; e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }

  /* ================= search palette ================= */
  var TABDESC = {
    home: ['🏠', 'Start', 'tiles, search, recent'], modeller: ['⬢', '3D Structure modeller', 'platforms, frames, cranes, equipment, stairs, ladders · 3D analysis · IFC'], girder: ['▦', 'Member designer', 'box / lattice girders · built-up columns · crane gantry girders'],
    input: ['1', 'Building inputs', 'size, location, wind, seismic, crane, system'], stock: ['2', 'Steel stock', 'sections available in your yard'], analysis: ['3', 'Loads & analysis', 'IS 875 loads, BMD/SFD, deflection'], design: ['4', 'Design & combos', 'IS 800 checks, utilisation'],
    detail: ['5', 'Detailing', 'connections, base plates, bolts'], bom: ['6', 'BOM & cutting', 'bill of materials, cutting plan, nesting, NC files'], drawings: ['7', 'Drawings', 'GA, frames, connections – PDF / DXF'], model3d: ['◆', '3D model', 'building in 3D'],
    report: ['8', 'Design report', 'printable calculation report'], handbook: ['📘', 'Section handbook', 'SP 6 / IS 808 tables, capacities'], db: ['🗄', 'Database (SQL)', 'projects, stock register, cost estimate, office server'], codes: ['§', 'Codes', 'IS codes, validation pack']
  };
  function actions() {
    var A = [];
    var add = function (grp, ico, title, sub, run, kw) { A.push({ g: grp, i: ico, t: title, s: sub || '', run: run, k: (title + ' ' + (sub || '') + ' ' + (kw || '')).toLowerCase() }); };
    Object.keys(TABDESC).forEach(function (t) { var d = TABDESC[t]; if ($('#tabs button[data-tab="' + t + '"]')) add('Go to', d[0], d[1], d[2], function () { goTab(t); }, 'tab module open'); });
    add('Action', '▶', 'Design the building', 'run analysis + IS 800 design', function () { clickSel('#btnRun'); goTab('design'); }, 'run calculate');
    add('Action', '⬇', 'Export building BIM model (IFC4)', 'Tekla / Revit / Navisworks', function () { goTab('bom'); later(function () { clickSel('#bIfc'); }, 300); }, 'ifc bim export download');
    add('Action', '⬇', 'Export modeller BIM model (IFC4)', '3D modeller structure', function () { goTab('modeller'); later(function () { if (!clickSel('#m3Ifc')) { clickSel('#tab-modeller [data-view="3d"]'); later(function () { clickSel('#m3Ifc'); }, 600); } }, 400); }, 'ifc bim export');
    add('Action', '⬇', 'Download drawings PDF', 'building drawings, A3', function () { goTab('drawings'); later(function () { clickSel('#dPdf'); }, 400); }, 'pdf print');
    add('Action', '⬇', 'Download drawings DXF (AutoCAD)', 'all sheets', function () { goTab('drawings'); later(function () { clickSel('#dDxfAll'); }, 400); }, 'dxf dwg autocad');
    add('Action', '⬇', 'Download CNC files (DSTV NC1)', 'ZIP for CNC saw / drill', function () { goTab('bom'); later(function () { clickSel('#ncZip'); }, 300); }, 'nc dstv cnc');
    add('Action', '🏢', 'Title block / company', 'name, logo, signatories', function () { clickSel('#btnCo'); });
    add('Action', '💾', 'Save project file', '.json', function () { clickSel('#btnSave'); });
    add('Action', '🗄', 'Projects database', 'save / open projects in SQL', function () { clickSel('#btnProj'); });
    add('Action', '🔍', 'Section browser', 'all IS sections with drawings & capacities', function () { picker({ title: 'Section browser' }); }, 'section library catalogue');
    add('Action', '⬚', 'Built-up section builder', 'welded I from plates, sliders', function () { LS.set('pkKind', 'BU'); picker({ title: 'Built-up section builder' }); }, 'bu plate girder welded');
    add('Action', '⚖', 'Compare sections', cmp.length ? cmp.join(', ') : 'add sections with ＋ Compare', function () { if (cmp.length > 1) compare(); else picker({ title: 'Pick sections to compare (＋ Compare)' }); }, 'compare');
    add('Action', '⌨', 'Keyboard shortcuts', 'Ctrl+K, ?, Esc …', shortcuts, 'help keys');
    // building systems
    [['PORTAL', 'Portal frame shed', 'hot-rolled portal frame building'], ['PEB', 'PEB building', 'pre-engineered tapered frames'], ['TRUSS', 'Truss roof building', 'roof truss on columns']].forEach(function (x) {
      add('Design', '🏭', x[1], x[2], function () { goTab('input'); later(function () { clickSel('[data-gal="system|' + x[0] + '"]'); }); }, 'building shed');
    });
    add('Design', '🏗', 'Industrial shed with EOT crane', 'building with 10 t crane', function () { goTab('input'); later(function () { setField('craneCap', 10); if (!($('[data-k="craneRail"]') || {}).value || +$('[data-k="craneRail"]').value === 0) setField('craneRail', 6); toast('10 t EOT crane added – see Loads & analysis'); }); }, 'crane eot gantry');
    if (window.GirderUI && GirderUI.LIB) Object.keys(GirderUI.LIB).forEach(function (cat) {
      GirderUI.LIB[cat].items.forEach(function (it, i) {
        add('Design', cat === 'col' ? '▮' : cat === 'gan' ? '⇶' : cat === 'tru' ? '△' : '▦', it[2], GirderUI.LIB[cat].name, function () {
          if (it[0] === 'truss') { if (window.AppAPI) AppAPI.selectTruss(it[1]); return; }
          goTab('girder'); later(function () { GirderUI.pick(cat, i); }, 200);
        }, 'member designer ' + it[0]);
      });
    });
    // modeller
    add('Modeller', '🌉', 'Bridge / gallery sample', 'conveyor gallery on trestles + pipe bridge – Warren, Pratt, Howe, K, Vierendeel, girder', function () { goTab('modeller'); later(function () { ModellerUI.cmd('SAMPLE BRIDGE'); }, 300); }, 'bridge gallery conveyor pipe rack foot over bridge truss example demo');
    add('Modeller', '🌉', 'Bridge / gallery designer', 'type, sections, orientation and cross-section of the selected bridge', function () { goTab('modeller'); later(function () { if (!ModellerUI.openBridge()) { ModellerUI.cmd('SAMPLE BRIDGE'); later(function () { ModellerUI.openBridge(); }, 200); } }, 300); }, 'bridge gallery conveyor pipe foot truss designer orientation');
    add('Modeller', '⬢', 'Industrial sample', 'crane bay + equipment platform + BU + rods', function () { goTab('modeller'); later(function () { ModellerUI.cmd('SAMPLE IND'); }, 300); }, 'example demo');
    add('Modeller', '⬢', 'Platform sample structure', 'columns, beams, stair, ladder, handrail', function () { goTab('modeller'); later(function () { ModellerUI.cmd('SAMPLE'); }, 300); }, 'example demo');
    add('Modeller', '⬢', 'New empty 3D model', 'start from grids', function () { goTab('modeller'); later(function () { ModellerUI.cmd('NEW'); }, 300); });
    if (window.ModellerUI && ModellerUI.TOOLS) ModellerUI.TOOLS.forEach(function (t) {
      if (t[0] === 'select') return;
      add('Modeller tool', t[1], t[2].split(' (')[0], 'draw in the 3D modeller' + (t[2].indexOf('(') > 0 ? ' – ' + t[2].slice(t[2].indexOf('(') + 1, -1) : ''), function () { goTab('modeller'); later(function () { ModellerUI.setTool(t[0]); toast('Tool: ' + t[2]); }, 250); }, 'draw insert add');
    });
    // codes
    if (window.Codes) Codes.CODES.forEach(function (g) { g.items.forEach(function (c) { add('IS code', '§', c[0] + ' – ' + c[1], c[2] === 'applied' ? 'applied in calculations' : c[2], function () { goTab('codes'); later(function () { findText('#tab-codes', c[0]); }, 200); }, c[3]); }); });
    return A;
  }
  function fields() {
    var F = [];
    $$('main .tab').forEach(function (tab) {
      var id = tab.id.replace('tab-', '');
      $$('.field', tab).forEach(function (f) {
        var l = $('label', f), inp = $('input,select', f); if (!l || !inp) return;
        var txt = l.textContent.trim(); if (!txt || txt.length > 90) return;
        F.push({ g: 'Input field', i: '✎', t: txt, s: (TABDESC[id] || ['', id])[1] + (inp.value ? ' · now: ' + String(inp.tagName === 'SELECT' && inp.selectedOptions[0] ? inp.selectedOptions[0].text : inp.value).slice(0, 30) : ''), k: (txt + ' ' + id).toLowerCase(), run: function () { goTab(id); later(function () { var d = inp.closest('details'); if (d) d.open = true; inp.scrollIntoView({ block: 'center' }); inp.focus(); f.classList.add('ux-flash'); setTimeout(function () { f.classList.remove('ux-flash'); }, 1800); }, 150); } });
      });
    });
    return F;
  }
  function findText(sel, txt) {
    var root = $(sel); if (!root) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) if (n.nodeValue.indexOf(txt) >= 0) { var el = n.parentNode; el.scrollIntoView({ block: 'center' }); el.classList.add('ux-flash'); setTimeout(function () { el.classList.remove('ux-flash'); }, 1800); return; }
  }
  function score(item, q) {
    if (!q) return 1;
    var k = item.k, t = item.t.toLowerCase(), words = q.toLowerCase().split(/\s+/).filter(Boolean), sc = 0;
    for (var i = 0; i < words.length; i++) { var w = words[i], p = k.indexOf(w); if (p < 0) return 0; sc += t.indexOf(w) === 0 ? 30 : t.indexOf(w) > 0 ? 18 : 6; if (p === 0) sc += 4; }
    return sc + (item.g === 'Go to' ? 3 : 0) - t.length / 60;
  }
  var recentAct = LS.get('recentAct', []);
  function palette(initial) {
    var A = actions(), F = fields(), sel = 0, items = [];
    var m = modal('<div class="ux-pal"><div class="ux-palin">🔍<input id="uxPal" placeholder="Search modules, tools, models, sections (ISMB 300), fields (wind speed), codes, actions…" autocomplete="off"><kbd>Esc</kbd></div><div class="ux-res" id="uxRes"></div><div class="ux-palfoot muted small">↑ ↓ to move · Enter to open · type a section name to see its drawing · <b>?</b> shortcuts</div></div>', 'pal');
    var inp = $('#uxPal'); inp.value = initial || '';
    function secItems(q) {
      if (!q || q.length < 2) return [];
      var Q = q.toUpperCase(), words = Q.split(/\s+/);
      var L = S.LIB.filter(function (s) { var n = s.name.toUpperCase(); return words.every(function (w) { return n.indexOf(w) >= 0; }); }).slice(0, 8);
      var bm = /^BU\s*(\d+)\s*X\s*(\d+)\s*X\s*(\d+)\s*\/\s*(\d+)$/.exec(Q); if (bm) { var nm = 'BU ' + bm[1] + 'x' + bm[2] + 'x' + bm[3] + '/' + bm[4]; if (S.get(nm)) L.unshift(S.get(nm)); }
      return L.map(function (s) { return { g: 'Section', i: '', ico: icon(kindOf(s), 18), t: s.name, s: fx(s.w, 1) + ' kg/m · ' + (S.FAMILIES.filter(function (f) { return f.id === s.family; })[0] || { label: 'built-up' }).label, run: function () { openCard(s.name); } }; });
    }
    function render() {
      var q = inp.value.trim();
      if (!q) {
        var rec = recentAct.map(function (t) { return A.filter(function (a) { return a.t === t; })[0]; }).filter(Boolean).map(function (a) { return Object.assign({}, a, { g: 'Recent' }); });
        items = rec.concat(A.filter(function (a) { return a.g === 'Go to' || a.g === 'Action'; }));
      } else {
        var sc = A.concat(F).map(function (a) { return { a: a, s: score(a, q) }; }).filter(function (x) { return x.s > 0; }).sort(function (x, y) { return y.s - x.s; });
        var secs = secItems(q);
        items = sc.slice(0, 40).map(function (x) { return x.a; });
        if (secs.length && /\d/.test(q)) items = secs.concat(items); else items = items.concat(secs);
      }
      if (sel >= items.length) sel = Math.max(0, items.length - 1);
      var last = '', h = '';
      items.forEach(function (it, i) { if (it.g !== last) { h += '<div class="ux-grp">' + esc(it.g) + '</div>'; last = it.g; } h += '<div class="ux-item' + (i === sel ? ' on' : '') + '" data-i="' + i + '"><span class="ux-ico">' + (it.ico || esc(it.i)) + '</span><span class="ux-t">' + esc(it.t) + '</span><span class="ux-s">' + esc(it.s) + '</span></div>'; });
      $('#uxRes').innerHTML = h || '<p class="muted" style="padding:18px">Nothing found for “' + esc(q) + '”. Try: crane, ISMB 300, wind, IFC, column, platform, PEB, bolt…</p>';
      $$('#uxRes .ux-item').forEach(function (el) { el.onclick = function () { go(+el.getAttribute('data-i')); }; el.onmousemove = function () { if (sel !== +el.getAttribute('data-i')) { sel = +el.getAttribute('data-i'); hi(); } }; });
    }
    function hi() { $$('#uxRes .ux-item').forEach(function (el) { el.classList.toggle('on', +el.getAttribute('data-i') === sel); }); var on = $('#uxRes .ux-item.on'); if (on) on.scrollIntoView({ block: 'nearest' }); }
    function go(i) { var it = items[i]; if (!it) return; if (it.g !== 'Section' && it.g !== 'Input field') { recentAct = [it.t].concat(recentAct.filter(function (x) { return x !== it.t; })).slice(0, 5); LS.set('recentAct', recentAct); } closeModal(); it.run(); }
    inp.oninput = function () { sel = 0; render(); };
    inp.onkeydown = function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); hi(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); hi(); }
      else if (e.key === 'Enter') { e.preventDefault(); go(sel); }
    };
    render(); setTimeout(function () { inp.focus(); }, 20);
  }

  function shortcuts() {
    var K = [['Ctrl + K  or  /', 'Search everything (modules, tools, sections, fields, codes)'], ['?', 'This help'], ['Esc', 'Close a window / cancel a modeller command'], ['🔍 next to a section box', 'Visual section picker with drawings and capacities'],
      ['Double-click a section tile', 'Use that section'], ['Ctrl + Z / Ctrl + Y', 'Undo / redo in the 3D modeller'], ['F8', 'Ortho on / off in the modeller'], ['Del', 'Delete selected modeller objects'], ['Alt + 1 … 9', 'Jump to tab 1 … 9'], ['Alt + H', 'Start screen']];
    var m = modal('<button class="ux-x" data-ux="close">✕</button><h3>Keyboard shortcuts</h3><table>' + K.map(function (k) { return '<tr><td><kbd>' + esc(k[0]) + '</kbd></td><td>' + esc(k[1]) + '</td></tr>'; }).join('') + '</table>', 'narrow');
    $('[data-ux="close"]', m).onclick = closeModal;
  }

  /* ================= start screen ================= */
  var TILES = [
    ['Industrial shed + EOT crane', 'Portal frame with crane, gantry loads, IS 800 design, drawings', 'M6 60 V24 L40 8 L74 24 V60 M6 34 H74 M12 34 V40 M68 34 V40 M30 34 V44 M30 44 L26 50 H34 Z', function () { goTab('input'); later(function () { clickSel('[data-gal="system|PORTAL"]'); later(function () { setField('craneCap', 10); if (+(($('[data-k="craneRail"]') || {}).value || 0) === 0) setField('craneRail', 6); }, 300); }); }],
    ['PEB building', 'Tapered built-up frames, purlins, girts, bracing', 'M8 60 L12 26 L40 10 L68 26 L72 60 M16 60 L18 31 L40 18 L62 31 L64 60', function () { goTab('input'); later(function () { clickSel('[data-gal="system|PEB"]'); }); }],
    ['Truss roof building', 'Pratt / Howe / Fink trusses on columns', 'M10 60 V30 M70 60 V30 M10 30 L40 12 L70 30 Z M25 30 V21 M40 30 V12 M55 30 V21 M25 21 L40 30 L55 21', function () { goTab('input'); later(function () { clickSel('[data-gal="system|TRUSS"]'); }); }],
    ['3D structure / platform', 'Columns, beams, platforms, stairs, ladders, handrails – STAAD-style', 'M10 58 V26 L30 14 L70 22 V54 M10 26 L50 34 L70 22 M50 34 V66 M30 14 V46', function () { goTab('modeller'); }],
    ['Steel bridge / gallery', 'foot bridge, conveyor gallery, pipe bridge – pick type, sections, orientation', 'M4 52 H76 M4 30 H76 M4 30 V52 M76 30 V52 M18 30 L4 52 M18 30 V52 M32 30 L18 52 M32 30 V52 M48 30 L62 52 M48 30 V52 M62 30 L76 52 M62 30 V52 M32 30 L48 52', function () { goTab('modeller'); later(function () { ModellerUI.cmd('SAMPLE BRIDGE'); later(function () { ModellerUI.openBridge(); }, 200); }, 300); }],
    ['Industrial crane bay + equipment', 'EOT crane runway, pump skid on platform, BU columns, tie rods', 'M8 62 V14 M72 62 V14 M8 14 H72 M8 28 H72 M40 28 V40 M36 40 H44 M24 50 H56 V62 H24 Z M8 62 L28 40 M72 62 L52 40', function () { goTab('modeller'); later(function () { ModellerUI.cmd('SAMPLE IND'); }, 300); }],
    ['Box / lattice girder', 'Warren, Pratt, double lacing – chords, gussets, welds', 'M4 20 H76 M4 50 H76 M4 50 L14 20 L24 50 L34 20 L44 50 L54 20 L64 50 L74 20', function () { goTab('girder'); later(function () { GirderUI.pick('gir', 1); }, 200); }],
    ['Built-up column', 'Laced / battened channels, angles, twin I (cl 7.6 / 7.7)', 'M30 8 V62 M50 8 V62 M24 8 H36 M24 62 H36 M44 8 H56 M44 62 H56 M30 14 L50 24 L30 34 L50 44 L30 54', function () { goTab('girder'); later(function () { GirderUI.pick('col', 1); }, 200); }],
    ['Crane gantry girder', 'I + top channel, wheel loads, fatigue (IS 800 Sec 13)', 'M6 46 H74 M6 34 H74 M40 34 V46 M30 30 H50 M34 26 H46 V30 M20 18 a4 4 0 1 0 .1 0 M60 18 a4 4 0 1 0 .1 0', function () { goTab('girder'); later(function () { GirderUI.pick('gan', 0); }, 200); }],
    ['Section browser', 'All IS 808 / IS 4923 / IS 811 sections with drawings & capacities', 'M24 12 H56 M24 58 H56 M40 12 V58 M24 16 H56 M24 54 H56', function () { picker({ title: 'Section browser' }); }],
    ['Built-up section builder', 'Design a welded I from plates with sliders', 'M20 10 H60 M20 60 H60 M40 10 V60 M20 14 H60 M20 56 H60 M66 10 V60 M63 10 H69 M63 60 H69', function () { LS.set('pkKind', 'BU'); picker({ title: 'Built-up section builder' }); }],
    ['Projects & stock (SQL)', 'Saved projects, stock register, cost estimate, office server', 'M20 16 a20 6 0 1 0 40 0 a20 6 0 1 0 -40 0 V54 a20 6 0 0 0 40 0 V16 M20 30 a20 6 0 0 0 40 0 M20 42 a20 6 0 0 0 40 0', function () { goTab('db'); }],
    ['IS codes & validation', 'Codes used, clauses, 15 closed-form validation checks', 'M22 8 H52 L60 16 V62 H22 Z M30 26 H52 M30 36 H52 M30 46 H46', function () { goTab('codes'); }]
  ];
  function renderHome() {
    var el = $('#tab-home'); if (!el) return;
    el.innerHTML = '<div class="ux-hero"><h1>What do you want to design today?</h1><p>Steel structures to IS 800:2007 · IS 875 · IS 1893 · SP 6 – search anything, click and design.</p>' +
      '<div class="ux-bigsearch" id="uxBig">🔍 <span>Search modules, sections (ISMB 300), tools (crane, ladder), fields (wind speed), codes…</span><kbd>Ctrl K</kbd></div>' +
      '<div class="ux-quick">' + ['ISMB 300', 'crane', 'platform', 'wind speed', 'IFC', 'PEB', 'base plate', 'compare'].map(function (q) { return '<button class="ux-chip" data-q="' + esc(q) + '">' + esc(q) + '</button>'; }).join('') + '</div></div>' +
      '<div class="ux-tiles">' + TILES.map(function (t, i) { return '<div class="ux-tilebig" data-t="' + i + '" tabindex="0"><svg viewBox="0 0 80 70"><path d="' + t[2] + '" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/></svg><b>' + esc(t[0]) + '</b><span>' + esc(t[1]) + '</span></div>'; }).join('') + '</div>' +
      '<div class="grid" style="margin-top:14px"><div class="card"><h3>🕘 Recent sections</h3><div class="ux-recent" id="uxRecent"></div></div><div class="card"><h3>💡 Tips</h3><ul class="small"><li>Press <kbd>Ctrl K</kbd> or <kbd>/</kbd> anywhere to search; <kbd>?</kbd> for shortcuts.</li><li>Every section box has a ' + icon('I', 14) + ' button: browse sections by shape with drawings, properties and IS 800 capacities.</li><li>In the modeller, select members, open a section card and press <b>Apply</b>.</li><li>Use <b>＋ Compare</b> on up to 4 sections to find the lightest one that works.</li></ul></div></div>';
    $('#uxBig').onclick = function () { palette(''); };
    $$('#tab-home [data-q]').forEach(function (b) { b.onclick = function () { palette(b.getAttribute('data-q')); }; });
    $$('#tab-home [data-t]').forEach(function (t) { t.onclick = function () { TILES[+t.getAttribute('data-t')][3](); }; t.onkeydown = function (e) { if (e.key === 'Enter') t.onclick(); }; });
    $('#uxRecent').innerHTML = recent.length ? recent.slice(0, 10).map(function (n) { var s = S.get(n); return s ? '<button class="ux-chip" data-sec="' + esc(n) + '">' + icon(kindOf(s), 16) + esc(n) + '</button>' : ''; }).join('') : '<span class="muted small">Sections you open appear here.</span>';
    $$('#uxRecent [data-sec]').forEach(function (b) { b.onclick = function () { openCard(b.getAttribute('data-sec')); }; });
  }

  /* ================= boot ================= */
  function boot() {
    // header search button
    var act = $('.topbar .actions');
    if (act && !$('#btnSearch')) { var b = document.createElement('button'); b.id = 'btnSearch'; b.className = 'ux-searchbtn'; b.innerHTML = '🔍 Search <kbd>Ctrl K</kbd>'; b.title = 'Search everything'; b.onclick = function () { palette(''); }; act.insertBefore(b, act.firstChild); }
    // start tab
    var nav = $('#tabs');
    if (nav && !$('#tabs button[data-tab=home]')) {
      var hb = document.createElement('button'); hb.setAttribute('data-tab', 'home'); hb.className = 'gtab'; hb.textContent = '🏠 Start'; nav.insertBefore(hb, nav.firstChild);
      var sec = document.createElement('section'); sec.id = 'tab-home'; sec.className = 'tab'; $('main').insertBefore(sec, $('main').firstChild);
      hb.addEventListener('click', function () {
        $$('#tabs button').forEach(function (x) { x.classList.toggle('active', x === hb); });
        $$('.tab').forEach(function (x) { x.classList.toggle('active', x === sec); });
        $('#status').style.display = 'none'; renderHome();
      });
    }
    // remember the last tab; first visit opens the start screen
    $$('#tabs button').forEach(function (b) { b.addEventListener('click', function () { LS.set('lastTab', b.getAttribute('data-tab')); }); });
    var last = LS.get('lastTab', 'home');
    if (last === 'home') $('#tabs button[data-tab=home]').click();
    // decorate section fields now and whenever the UI re-renders
    decorate();
    var pend = null;
    new MutationObserver(function () { if (pend) return; pend = setTimeout(function () { pend = null; decorate(); }, 60); }).observe($('main'), { childList: true, subtree: true });
    // keys
    document.addEventListener('keydown', function (e) {
      var tag = (e.target.tagName || '').toLowerCase(), typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); palette(''); return; }
      if (e.key === 'Escape' && $('#uxModal')) { closeModal(); e.stopPropagation(); return; }
      if (typing || $('#uxModal')) return;
      if (e.key === '/') { e.preventDefault(); palette(''); }
      else if (e.key === '?') { e.preventDefault(); shortcuts(); }
      else if (e.altKey && /^[1-9]$/.test(e.key)) { var bs = $$('#tabs button'); if (bs[+e.key]) { e.preventDefault(); bs[+e.key].click(); } }
      else if (e.altKey && e.key.toLowerCase() === 'h') { e.preventDefault(); goTab('home'); }
    }, true);
  }
  window.SmartUI = { palette: palette, picker: picker, openCard: openCard, compare: compare, shapeSVG: shapeSVG, kindOf: kindOf, decorate: decorate, goTab: goTab };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
