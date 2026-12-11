/* Cost estimate from BOM lines (SQL bom table rows or module BOMs).
 * Rates are editable (stored in the SQL `rate` table). Indicative Indian
 * market rates in ₹ – the user must set current local rates.
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var S = node ? require('./sections.js') : root.Sections;
  // key, label, unit, default rate, group
  var RATES = [
    ['steel_rolled', 'Structural steel – rolled sections (IS 2062 E250)', '₹/kg', 62, 'Material'],
    ['steel_plate', 'Steel plates (IS 2062)', '₹/kg', 64, 'Material'],
    ['steel_hollow', 'Hollow sections SHS/RHS/CHS (IS 4923 / IS 1161)', '₹/kg', 72, 'Material'],
    ['steel_cf', 'Cold-formed Z/C purlins & girts (galvanised)', '₹/kg', 82, 'Material'],
    ['bolt_hs', 'HS bolts Gr 8.8 / 10.9 with nuts & washers', '₹/kg', 165, 'Material'],
    ['bolt_ms', 'Bolts Gr 4.6 & anchor bolts', '₹/kg', 115, 'Material'],
    ['wastage', 'Cutting wastage on material', '%', 3, 'Material'],
    ['fab_main', 'Fabrication – main members & plates', '₹/kg', 18, 'Fabrication'],
    ['fab_secondary', 'Fabrication – purlins, girts, bracing', '₹/kg', 10, 'Fabrication'],
    ['paint', 'Surface prep (Sa 2½) + primer + 2 coats enamel', '₹/m²', 220, 'Fabrication'],
    ['erection', 'Erection incl. crane, alignment, bolting', '₹/kg', 9, 'Site'],
    ['transport', 'Transport to site', '₹/t', 1800, 'Site'],
    ['roof_sheet', 'Roof sheeting 0.50 mm TCT incl. fixing', '₹/m²', 620, 'Cladding'],
    ['wall_sheet', 'Wall cladding 0.45 mm TCT incl. fixing', '₹/m²', 560, 'Cladding'],
    ['clad_on', 'Include cladding (1 = yes, 0 = no)', '', 1, 'Cladding'],
    ['concrete', 'Foundation concrete M25 incl. formwork', '₹/m³', 7800, 'Foundation'],
    ['rebar', 'Reinforcement Fe 500 incl. bending', '₹/kg', 78, 'Foundation'],
    ['excavation', 'Excavation & backfill', '₹/m³', 450, 'Foundation'],
    ['design', 'Design, drawings & detailing (lump sum)', '₹', 0, 'Other'],
    ['overhead', 'Overheads', '%', 8, 'Margins'],
    ['profit', 'Profit', '%', 10, 'Margins'],
    ['contingency', 'Contingency', '%', 3, 'Margins'],
    ['gst', 'GST', '%', 18, 'Margins']
  ];
  function defaults() { var o = {}; RATES.forEach(function (r) { o[r[0]] = r[3]; }); return o; }
  function cat(profile) {
    var p = String(profile || '').toUpperCase();
    if (/^PL/.test(p) || /PLATE/.test(p)) return 'plate';
    if (/^BOLT|^M\d+/.test(p)) return /8\.8|10\.9/.test(p) ? 'bolt_hs' : 'bolt_ms';
    if (/^ANCHOR/.test(p)) return 'bolt_ms';
    if (/^RAIL/.test(p)) return 'rolled';
    var s = S.get(profile);
    if (s) { if (s.coldFormed) return 'cf'; if (s.type === 'HOLLOW') return 'hollow'; return 'rolled'; }
    if (/^[ZC] \d/.test(p)) return 'cf';
    if (/^(SHS|RHS|CHS)/.test(p)) return 'hollow';
    return 'rolled';
  }
  function secondary(desc, profile) { var d = String(desc || '').toLowerCase(); return /purlin|girt|brac|sag|tie rod|handrail|grating|tread|ladder|rung|hoop|toe/.test(d) || cat(profile) === 'cf'; }
  /** paint area of a BOM line in m² */
  function paintArea(b) {
    var s = S.get(b.profile), q = +b.qty || 0;
    if (s && s.perim && b.length_mm) return s.perim * b.length_mm * q / 1e6;
    var c = cat(b.profile);
    if (c === 'plate') { var t = parseFloat(String(b.profile).replace(/[^\d.]/g, '')) || 10; return 2 * (+b.total_kg || 0) / (7.85 * t); } // m² both faces
    return (+b.total_kg || 0) / 25; // ≈ 25 kg/m² fallback
  }
  /**
   * bom: [{module, mark, description, profile, qty, length_mm, total_kg}]
   * geo: {L, W, H, rise} metres (optional, for cladding)  · fdn: {concrete m³, rebar kg, excavation m³} (optional)
   */
  function estimate(bom, rates, geo, fdn) {
    var r = Object.assign(defaults(), rates || {}), kg = { rolled: 0, plate: 0, hollow: 0, cf: 0, bolt_hs: 0, bolt_ms: 0 }, fabMain = 0, fabSec = 0, paint = 0, steel = 0;
    (bom || []).forEach(function (b) {
      var w = +b.total_kg || 0, c = cat(b.profile); if (!w) return;
      kg[c] += w;
      if (c !== 'bolt_hs' && c !== 'bolt_ms') { steel += w; if (secondary(b.description, b.profile)) fabSec += w; else fabMain += w; if (!/^RAIL/i.test(b.profile)) paint += c === 'cf' ? 0 : paintArea(b); }
    });
    var L = [], wf = 1 + r.wastage / 100;
    function add(group, item, qty, unit, rate) { if (!qty || !rate) return; L.push({ group: group, item: item, qty: qty, unit: unit, rate: rate, amount: qty * rate }); }
    add('Material', 'Rolled sections (+' + r.wastage + ' % wastage)', kg.rolled * wf, 'kg', r.steel_rolled);
    add('Material', 'Plates (+' + r.wastage + ' % wastage)', kg.plate * wf, 'kg', r.steel_plate);
    add('Material', 'Hollow sections (+' + r.wastage + ' % wastage)', kg.hollow * wf, 'kg', r.steel_hollow);
    add('Material', 'Cold-formed purlins / girts', kg.cf * wf, 'kg', r.steel_cf);
    add('Material', 'HS bolts', kg.bolt_hs, 'kg', r.bolt_hs);
    add('Material', 'Bolts Gr 4.6 / anchor bolts', kg.bolt_ms, 'kg', r.bolt_ms);
    add('Fabrication', 'Fabrication – main members', fabMain, 'kg', r.fab_main);
    add('Fabrication', 'Fabrication – secondary members', fabSec, 'kg', r.fab_secondary);
    add('Fabrication', 'Blasting & painting', paint, 'm²', r.paint);
    add('Site', 'Erection', steel + kg.bolt_hs + kg.bolt_ms, 'kg', r.erection);
    add('Site', 'Transport', (steel + kg.bolt_hs + kg.bolt_ms) / 1000, 't', r.transport);
    if (geo && geo.L && r.clad_on) {
      var slope = Math.sqrt(Math.pow(geo.W / 2, 2) + Math.pow(geo.rise || 0, 2));
      add('Cladding', 'Roof sheeting', 2 * slope * geo.L * 1.05, 'm²', r.roof_sheet);
      add('Cladding', 'Wall cladding', (2 * geo.L * geo.H + 2 * (geo.W * geo.H + geo.W * (geo.rise || 0) / 2)) * 1.05, 'm²', r.wall_sheet);
    }
    if (fdn) { add('Foundation', 'Excavation & backfill', fdn.excavation, 'm³', r.excavation); add('Foundation', 'Concrete M25', fdn.concrete, 'm³', r.concrete); add('Foundation', 'Reinforcement', fdn.rebar, 'kg', r.rebar); }
    add('Other', 'Design, drawings & detailing', 1, 'LS', r.design);
    var direct = L.reduce(function (a, x) { return a + x.amount; }, 0), M = [];
    var oh = direct * r.overhead / 100, pr = (direct + oh) * r.profit / 100, ct = (direct + oh + pr) * r.contingency / 100, basic = direct + oh + pr + ct, gst = basic * r.gst / 100;
    M.push(['Direct cost', direct], ['Overheads ' + r.overhead + ' %', oh], ['Profit ' + r.profit + ' %', pr], ['Contingency ' + r.contingency + ' %', ct], ['Basic value', basic], ['GST ' + r.gst + ' %', gst], ['TOTAL (incl. GST)', basic + gst]);
    var area = geo && geo.L ? geo.L * geo.W : 0;
    return { lines: L, margins: M, direct: direct, total: basic + gst, basic: basic, steelKg: steel, kg: kg, paint: paint, perKg: steel ? basic / steel : 0, perM2: area ? basic / area : 0, area: area, rates: r };
  }
  function inr(x) { var n = Math.round(x), s = String(Math.abs(n)), last3 = s.slice(-3), rest = s.slice(0, -3); if (rest) last3 = ',' + last3; return (n < 0 ? '-' : '') + '₹ ' + rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + last3; }
  var api = { RATES: RATES, defaults: defaults, estimate: estimate, cat: cat, inr: inr, paintArea: paintArea };
  if (node) module.exports = api; else root.Estimate = api;
})(this);
