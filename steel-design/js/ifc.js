/* IFC 4 (ISO 16739) export – BIM model of the steel structure.
 *
 * Writes an IFC STEP file (.ifc) that Tekla Structures, Revit, Navisworks, Solibri,
 * BIMcollab, Trimble Connect, BricsCAD BIM, ArchiCAD and the free BIM viewers open.
 *
 *   • spatial structure: IfcProject → IfcSite → IfcBuilding → IfcBuildingStorey (levels)
 *   • members as IfcColumn / IfcBeam / IfcMember / IfcPlate / IfcBuildingElementProxy
 *     with parametric IFC profiles: IfcIShapeProfileDef (rolled and built-up I),
 *     IfcUShapeProfileDef (ISMC), IfcLShapeProfileDef (ISA), IfcCompositeProfileDef
 *     (double angles), IfcCircleHollowProfileDef (CHS), IfcRectangleHollowProfileDef
 *     (SHS/RHS), IfcCircleProfileDef (rods), IfcCShapeProfileDef / IfcZShapeProfileDef
 *     (cold-formed), IfcArbitraryClosedProfileDef (any outline), IfcRectangleProfileDef (plates)
 *   • material IS 2062 grade, Pset_*Common (Reference = mark, LoadBearing) and a
 *     property set "ISSD_Design" with section, length, weight and IS 800 utilisation
 *   • stable GUIDs (derived from the project and member keys) so re-exports update
 *     the same objects in a federated model.
 *
 * Units: millimetre, kilogram, radian.
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var S = node ? require('./sections.js') : root.Sections;

  /* ---------- helpers ---------- */
  var B64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
  function hash32(str, seed) { var h = seed >>> 0; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0; h ^= h >>> 15; return h >>> 0; }
  /** 22-character IFC GlobalId from a key (deterministic) */
  function guid(key) {
    var w = [hash32(key, 2166136261), hash32(key, 0x9747b28c), hash32(key, 0x85ebca6b), hash32(key, 0xc2b2ae35)];
    var bits = ''; w.forEach(function (x) { bits += ('00000000000000000000000000000000' + x.toString(2)).slice(-32); });
    var out = B64[parseInt(bits.slice(0, 2), 2)];
    for (var i = 2; i < 128; i += 6) out += B64[parseInt(bits.slice(i, i + 6), 2)];
    return out;
  }
  function str(s) {
    if (s === undefined || s === null) return '$';
    s = String(s).replace(/\\/g, '\\\\').replace(/'/g, "''");
    var o = '';
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); o += c < 32 ? ' ' : c > 126 ? '\\X2\\' + ('0000' + c.toString(16).toUpperCase()).slice(-4) + '\\X0\\' : s[i]; }
    return "'" + o + "'";
  }
  function r(v) { v = +v || 0; if (Math.abs(v) < 1e-9) v = 0; var t = Math.abs(v) >= 1e15 || (Math.abs(v) < 1e-4 && v !== 0) ? v.toExponential(6).replace('e', 'E') : String(+v.toFixed(5)); return /[.E]/.test(t) ? t : t + '.'; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function nrm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function rotAbout(v, k, ang) { // Rodrigues
    var c = Math.cos(ang), s = Math.sin(ang), d = k[0] * v[0] + k[1] * v[1] + k[2] * v[2], x = cross(k, v);
    return [v[0] * c + x[0] * s + k[0] * d * (1 - c), v[1] * c + x[1] * s + k[1] * d * (1 - c), v[2] * c + x[2] * s + k[2] * d * (1 - c)];
  }

  /* ---------- STEP writer ---------- */
  function Writer() { this.n = 0; this.lines = []; this.cache = {}; }
  Writer.prototype.add = function (s) { var id = '#' + (++this.n); this.lines.push(id + '=' + s + ';'); return id; };
  Writer.prototype.once = function (key, s) { if (!this.cache[key]) this.cache[key] = this.add(s); return this.cache[key]; };
  Writer.prototype.pt = function (p) { return p.length === 2 ? this.add('IFCCARTESIANPOINT((' + r(p[0]) + ',' + r(p[1]) + '))') : this.add('IFCCARTESIANPOINT((' + r(p[0]) + ',' + r(p[1]) + ',' + r(p[2]) + '))'); };
  Writer.prototype.dir = function (d) { var k = 'd' + d.map(function (v) { return Math.round(v * 1e6); }).join(','); return this.once(k, d.length === 2 ? 'IFCDIRECTION((' + r(d[0]) + ',' + r(d[1]) + '))' : 'IFCDIRECTION((' + r(d[0]) + ',' + r(d[1]) + ',' + r(d[2]) + '))'); };
  Writer.prototype.ax3 = function (o, z, x) { return this.add('IFCAXIS2PLACEMENT3D(' + this.pt(o) + ',' + (z ? this.dir(z) : '$') + ',' + (x ? this.dir(x) : '$') + ')'); };
  Writer.prototype.ax2 = function (o, x) { return this.add('IFCAXIS2PLACEMENT2D(' + this.pt(o || [0, 0]) + ',' + (x ? this.dir(x) : '$') + ')'); };

  /** IFC profile for a section (object or name). Returns entity id (cached per section). */
  function profile(w, s, nameOverride) {
    if (typeof s === 'string') s = S.get(s);
    if (!s) return null;
    var key = 'prof|' + (nameOverride || s.name) + '|' + [s.h, s.b, s.tf, s.tw, s.t].join(',');
    if (w.cache[key]) return w.cache[key];
    var nm = str(nameOverride || s.name), id, P = function () { return w.ax2([0, 0]); };
    var t = s.type, fam = s.family || '';
    if (t === 'I') id = w.add('IFCISHAPEPROFILEDEF(.AREA.,' + nm + ',' + P() + ',' + r(s.b) + ',' + r(s.h) + ',' + r(s.tw) + ',' + r(s.tf) + ',' + (s.r1 ? r(s.r1) : '$') + ',$,$)');
    else if (t === 'C' && !s.coldFormed) id = w.add('IFCUSHAPEPROFILEDEF(.AREA.,' + nm + ',' + P() + ',' + r(s.h) + ',' + r(s.b) + ',' + r(s.tw) + ',' + r(s.tf) + ',$,$,$)');
    else if (t === 'L') id = w.add('IFCLSHAPEPROFILEDEF(.AREA.,' + nm + ',' + P() + ',' + r(s.h) + ',' + r(s.b) + ',' + r(s.t || s.tf) + ',$,$,$)');
    else if (t === '2L') { // back-to-back angles: two mirrored L outlines (a rotated IfcLShapeProfileDef cannot mirror)
      var ol = S.outline(s), parts = ol.polys.map(function (pl, k) { return polyProfile(w, (s.single ? s.single.name : s.name) + (k ? ' (R)' : ' (L)'), pl); });
      id = w.add('IFCCOMPOSITEPROFILEDEF(.AREA.,' + nm + ',(' + parts.join(',') + '),' + str('back-to-back, gap ' + (s.gap || 10)) + ')');
    }
    else if (t === 'ROD') id = w.add('IFCCIRCLEPROFILEDEF(.AREA.,' + nm + ',' + P() + ',' + r((s.d || s.h) / 2) + ')');
    else if (t === 'HOLLOW' && fam === 'CHS') id = w.add('IFCCIRCLEHOLLOWPROFILEDEF(.AREA.,' + nm + ',' + P() + ',' + r(s.h / 2) + ',' + r(s.t) + ')');
    else if (t === 'HOLLOW') id = w.add('IFCRECTANGLEHOLLOWPROFILEDEF(.AREA.,' + nm + ',' + P() + ',' + r(s.b) + ',' + r(s.h) + ',' + r(s.t) + ',$,$)');
    else if (t === 'CF' && /Z/.test(fam)) id = w.add('IFCZSHAPEPROFILEDEF(.AREA.,' + nm + ',' + P() + ',' + r(s.h) + ',' + r(s.b) + ',' + r(s.t) + ',' + r(s.t) + ',$,$)');
    else if (t === 'CF') id = w.add('IFCCSHAPEPROFILEDEF(.AREA.,' + nm + ',' + P() + ',' + r(s.h) + ',' + r(s.b) + ',' + r(s.t) + ',' + r(s.lip || 15) + ',$)');
    else if (t === 'C') id = w.add('IFCUSHAPEPROFILEDEF(.AREA.,' + nm + ',' + P() + ',' + r(s.h) + ',' + r(s.b) + ',' + r(s.tw) + ',' + r(s.tf) + ',$,$,$)');
    else id = w.add('IFCRECTANGLEPROFILEDEF(.AREA.,' + nm + ',' + P() + ',' + r(s.b || s.h || 50) + ',' + r(s.h || 50) + ')');
    w.cache[key] = id;
    return id;
  }
  function polyProfile(w, name, pts) {
    var ps = pts.map(function (p) { return w.pt([p[0], p[1]]); }); ps.push(ps[0]);
    return w.add('IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,' + str(name) + ',' + w.add('IFCPOLYLINE((' + ps.join(',') + '))') + ')');
  }

  var CLS = { column: ['IFCCOLUMN', 'COLUMN'], beam: ['IFCBEAM', 'BEAM'], member: ['IFCMEMBER', 'MEMBER'], plate: ['IFCPLATE', 'SHEET'], proxy: ['IFCBUILDINGELEMENTPROXY', 'ELEMENT'], railing: ['IFCRAILING', 'HANDRAIL'] };
  var PSET = { IFCCOLUMN: 'Pset_ColumnCommon', IFCBEAM: 'Pset_BeamCommon', IFCMEMBER: 'Pset_MemberCommon', IFCPLATE: 'Pset_PlateCommon', IFCBUILDINGELEMENTPROXY: 'Pset_BuildingElementProxyCommon', IFCRAILING: 'Pset_RailingCommon' };

  /**
   * Build the IFC file.
   * spec = { name, project, site, building, grade, author, org, storeys: [{name, z}],
   *          elements: [ {cls: 'column'|'beam'|'member'|'plate'|'proxy', ptype, otype, name, tag, key,
   *                       a, b (mm, global), sec (name/object) | poly: [[x,y]] (profile outline),
   *                       roll (deg about the axis), yAxis (profile depth direction, optional),
   *                       box: {L, B, H} (plate / proxy, placed at a = centre of the bottom face),
   *                       props: {k: v}} ] }
   */
  function build(spec) {
    var w = new Writer(), pid = spec.key || spec.name || 'project';
    var G = function (k) { return str(guid(pid + '|' + k)); };
    // units & context
    var units = [
      w.add('IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)'), w.add('IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)'), w.add('IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)'),
      w.add('IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)'), w.add('IFCSIUNIT(*,.MASSUNIT.,.KILO.,.GRAM.)'), w.add('IFCSIUNIT(*,.FORCEUNIT.,.KILO.,.NEWTON.)')];
    var ua = w.add('IFCUNITASSIGNMENT((' + units.join(',') + '))');
    var wcs = w.ax3([0, 0, 0]), ctx = w.add('IFCGEOMETRICREPRESENTATIONCONTEXT($,' + str('Model') + ',3,1.E-05,' + wcs + ',' + w.dir([0, 1]) + ')');
    var body = w.add('IFCGEOMETRICREPRESENTATIONSUBCONTEXT(' + str('Body') + ',' + str('Model') + ',*,*,*,*,' + ctx + ',$,.MODEL_VIEW.,$)');
    var axisCtx = w.add('IFCGEOMETRICREPRESENTATIONSUBCONTEXT(' + str('Axis') + ',' + str('Model') + ',*,*,*,*,' + ctx + ',$,.GRAPH_VIEW.,$)');
    var proj = w.add('IFCPROJECT(' + G('project') + ',$,' + str(spec.project || spec.name || 'Steel structure') + ',' + str('IS 800:2007 steel structure – IS Steel Designer') + ',$,$,$,(' + ctx + '),' + ua + ')');
    var sitePl = w.add('IFCLOCALPLACEMENT($,' + w.ax3([0, 0, 0]) + ')');
    var site = w.add('IFCSITE(' + G('site') + ',$,' + str(spec.site || 'Site') + ',$,$,' + sitePl + ',$,$,.ELEMENT.,$,$,$,$,$)');
    var bldPl = w.add('IFCLOCALPLACEMENT(' + sitePl + ',' + w.ax3([0, 0, 0]) + ')');
    var bld = w.add('IFCBUILDING(' + G('building') + ',$,' + str(spec.building || spec.name || 'Building') + ',$,$,' + bldPl + ',$,$,.ELEMENT.,$,$,$)');
    w.add('IFCRELAGGREGATES(' + G('agg-site') + ',$,$,$,' + proj + ',(' + site + '))');
    w.add('IFCRELAGGREGATES(' + G('agg-bld') + ',$,$,$,' + site + ',(' + bld + '))');
    var storeys = (spec.storeys && spec.storeys.length ? spec.storeys : [{ name: 'GL', z: 0 }]).slice().sort(function (a, b) { return a.z - b.z; });
    storeys.forEach(function (st) {
      st.pl = w.add('IFCLOCALPLACEMENT(' + bldPl + ',' + w.ax3([0, 0, st.z]) + ')');
      st.id = w.add('IFCBUILDINGSTOREY(' + G('storey|' + st.name + '|' + st.z) + ',$,' + str(st.name) + ',$,$,' + st.pl + ',$,$,.ELEMENT.,' + r(st.z) + ')');
      st.els = [];
    });
    w.add('IFCRELAGGREGATES(' + G('agg-st') + ',$,$,$,' + bld + ',(' + storeys.map(function (s) { return s.id; }).join(',') + '))');
    function storeyFor(z) { var best = storeys[0]; storeys.forEach(function (s) { if (s.z <= z + 1) best = s; }); return best; }
    var mats = {};
    function material(grade) {
      if (!mats[grade]) { mats[grade] = { id: w.add('IFCMATERIAL(' + str('Steel ' + grade + ' (IS 2062)') + ',' + str('Structural steel, IS 2062 ' + grade) + ',' + str('Steel') + ')'), els: [] }; }
      return mats[grade];
    }
    var zDir = [0, 0, 1], count = {};
    (spec.elements || []).forEach(function (e, idx) {
      var C = CLS[e.cls] || CLS.member, st, pl, rep, a = e.a, prof, depth, solids = [];
      var key = e.key || (e.cls + '|' + idx);
      if (e.box) { // plate / proxy: rectangle extruded vertically (or along e.b - e.a when given)
        st = storeyFor(a[2]);
        var zx = e.b ? nrm(sub(e.b, a)) : zDir, xx = e.xAxis || (Math.abs(zx[2]) > 0.9 ? [1, 0, 0] : nrm(cross([0, 0, 1], zx)));
        pl = w.add('IFCLOCALPLACEMENT(' + st.pl + ',' + w.ax3([a[0], a[1], a[2] - st.z], zx, xx) + ')');
        prof = w.add('IFCRECTANGLEPROFILEDEF(.AREA.,' + str(e.profName || (e.box.L + 'x' + e.box.B)) + ',' + w.ax2([0, 0]) + ',' + r(e.box.L) + ',' + r(e.box.B) + ')');
        depth = e.box.H;
        solids.push(w.add('IFCEXTRUDEDAREASOLID(' + prof + ',' + w.ax3([0, 0, 0]) + ',' + w.dir(zDir) + ',' + r(depth) + ')'));
      } else {
        var d = sub(e.b, a), L = Math.hypot(d[0], d[1], d[2]);
        if (L < 1) return;
        var z = nrm(d), up = e.yAxis ? nrm(e.yAxis) : (Math.abs(z[2]) > 0.999 ? [1, 0, 0] : [0, 0, 1]);
        var x = nrm(cross(up, z));
        if (Math.abs(z[2]) > 0.999 && !e.yAxis) { var ro = (e.rot || 0) * Math.PI / 180; var yv = [Math.cos(ro), Math.sin(ro), 0]; x = nrm(cross(yv, z)); }
        if (e.xAxis) x = nrm(e.xAxis);
        if (e.roll) x = nrm(rotAbout(x, z, e.roll * Math.PI / 180));
        st = storeyFor(Math.min(a[2], e.b[2]));
        pl = w.add('IFCLOCALPLACEMENT(' + st.pl + ',' + w.ax3([a[0], a[1], a[2] - st.z], z, x) + ')');
        prof = e.poly ? polyProfile(w, e.profName || 'outline', e.poly) : profile(w, e.sec);
        if (!prof) prof = w.add('IFCRECTANGLEPROFILEDEF(.AREA.,' + str(String(e.sec || 'unknown')) + ',' + w.ax2([0, 0]) + ',50.,50.)');
        depth = L;
        if (e.sec2 && !e.poly) { // tapered (PEB)
          var p2 = profile(w, e.sec2);
          solids.push(w.add('IFCEXTRUDEDAREASOLIDTAPERED(' + prof + ',' + w.ax3([0, 0, 0]) + ',' + w.dir(zDir) + ',' + r(L) + ',' + p2 + ')'));
        } else solids.push(w.add('IFCEXTRUDEDAREASOLID(' + prof + ',' + w.ax3([0, 0, 0]) + ',' + w.dir(zDir) + ',' + r(L) + ')'));
      }
      var reps = [w.add('IFCSHAPEREPRESENTATION(' + body + ',' + str('Body') + ',' + str(e.sec2 ? 'AdvancedSweptSolid' : 'SweptSolid') + ',(' + solids.join(',') + '))')];
      if (!e.box) reps.unshift(w.add('IFCSHAPEREPRESENTATION(' + axisCtx + ',' + str('Axis') + ',' + str('Curve3D') + ',(' + w.add('IFCPOLYLINE((' + w.pt([0, 0, 0]) + ',' + w.pt([0, 0, depth]) + '))') + '))'));
      rep = w.add('IFCPRODUCTDEFINITIONSHAPE($,$,(' + reps.join(',') + '))');
      var ptype = e.ptype || C[1], cls = C[0];
      var el = w.add(cls + '(' + G('el|' + key) + ',$,' + str(e.name || cls) + ',' + str(e.desc || null) + ',' + str(e.otype || (ptype === 'USERDEFINED' ? 'USERDEFINED' : null)) + ',' + pl + ',' + rep + ',' + str(e.tag || null) + ',.' + ptype + '.)');
      st.els.push(el);
      count[cls] = (count[cls] || 0) + 1;
      if (cls !== 'IFCBUILDINGELEMENTPROXY') material(e.grade || spec.grade || 'E250').els.push(el);
      // property sets
      var common = [w.add('IFCPROPERTYSINGLEVALUE(' + str('Reference') + ',$,IFCIDENTIFIER(' + str(e.tag || e.name || '') + '),$)')];
      if (cls !== 'IFCBUILDINGELEMENTPROXY') common.push(w.add('IFCPROPERTYSINGLEVALUE(' + str('LoadBearing') + ',$,IFCBOOLEAN(' + (e.loadBearing === false ? '.F.' : '.T.') + '),$)'));
      common.push(w.add('IFCPROPERTYSINGLEVALUE(' + str('IsExternal') + ',$,IFCBOOLEAN(.F.),$)'));
      var ps1 = w.add('IFCPROPERTYSET(' + G('pc|' + key) + ',$,' + str(PSET[cls]) + ',$,(' + common.join(',') + '))');
      w.add('IFCRELDEFINESBYPROPERTIES(' + G('rpc|' + key) + ',$,$,$,(' + el + '),' + ps1 + ')');
      var pr = e.props || {}, list = [];
      Object.keys(pr).forEach(function (k) {
        var v = pr[k]; if (v === undefined || v === null || v === '') return;
        var val = typeof v === 'number' ? (/kg/i.test(k) ? 'IFCMASSMEASURE(' + r(v) + ')' : /mm|Length/i.test(k) ? 'IFCLENGTHMEASURE(' + r(v) + ')' : 'IFCREAL(' + r(v) + ')') : typeof v === 'boolean' ? 'IFCBOOLEAN(' + (v ? '.T.' : '.F.') + ')' : 'IFCLABEL(' + str(v) + ')';
        list.push(w.add('IFCPROPERTYSINGLEVALUE(' + str(k) + ',$,' + val + ',$)'));
      });
      if (list.length) { var ps2 = w.add('IFCPROPERTYSET(' + G('pd|' + key) + ',$,' + str('ISSD_Design') + ',' + str('IS Steel Designer – design data') + ',(' + list.join(',') + '))'); w.add('IFCRELDEFINESBYPROPERTIES(' + G('rpd|' + key) + ',$,$,$,(' + el + '),' + ps2 + ')'); }
    });
    storeys.forEach(function (st) { if (st.els.length) w.add('IFCRELCONTAINEDINSPATIALSTRUCTURE(' + G('cont|' + st.name + '|' + st.z) + ',$,$,$,(' + st.els.join(',') + '),' + st.id + ')'); });
    Object.keys(mats).forEach(function (g) { var m = mats[g]; if (m.els.length) w.add('IFCRELASSOCIATESMATERIAL(' + G('mat|' + g) + ',$,$,$,(' + m.els.join(',') + '),' + m.id + ')'); });
    var now = new Date().toISOString().slice(0, 19), fn = (spec.name || 'model').replace(/[^\w.-]+/g, '_') + '.ifc';
    var head = ['ISO-10303-21;', 'HEADER;', "FILE_DESCRIPTION(('ViewDefinition [ReferenceView_V1.2]'),'2;1');",
      'FILE_NAME(' + str(fn) + ',' + str(now) + ',(' + str(spec.author || '') + '),(' + str(spec.org || '') + '),' + str('IS Steel Designer') + ',' + str('IS Steel Designer IFC4 export') + ',' + str('') + ');',
      "FILE_SCHEMA(('IFC4'));", 'ENDSEC;', 'DATA;'];
    var text = head.concat(w.lines, ['ENDSEC;', 'END-ISO-10303-21;']).join('\n') + '\n';
    return { text: text, counts: count, entities: w.n, fileName: fn };
  }

  /* ================= sources ================= */
  function secOf(x) { return typeof x === 'string' ? S.get(x) : x; }
  function kgOf(sec, L) { var s = secOf(sec); return s && s.w ? s.w * L / 1000 : 0; }

  /** 3D structure modeller: B = Modeller.analyse / Modeller3D.analyse3d result */
  function fromModeller(model, B, opts) {
    opts = opts || {};
    var objById = {}; model.objects.forEach(function (o) { objById[o.id] = o; });
    var CL = { column: ['column', 'COLUMN'], floor: ['beam', 'BEAM'], tie: ['beam', 'BEAM'], wind: ['beam', 'BEAM'], crossover: ['beam', 'BEAM'], joist: ['beam', 'JOIST'], runway: ['beam', 'USERDEFINED', 'CRANE RUNWAY GIRDER'],
      bracing: ['member', 'BRACE'], rod: ['member', 'USERDEFINED', 'TIE ROD'], strut: ['member', 'STRUT'], chord: ['member', 'CHORD'], web: ['member', 'MEMBER'], stringer: ['member', 'STRINGER'],
      handrail: ['railing', 'HANDRAIL'], hrpost: ['member', 'POST'], stile: ['member', 'MEMBER'], rung: ['member', 'MEMBER'], cage: ['member', 'MEMBER'], tread: ['member', 'MEMBER'] };
    var MOD = node ? require('./modeller.js') : root.Modeller;
    var GRP = { tc: ['member', 'CHORD', null, 'Top chord'], bc: ['member', 'CHORD', null, 'Bottom chord'], ep: ['member', 'POST', null, 'End post'], vt: ['member', 'POST', null, 'Vertical'], dg: ['member', 'BRACE', null, 'Diagonal'],
      xb: ['beam', 'BEAM', null, 'Cross girder'], xt: ['member', 'STRUT', null, 'Top cross strut'], bb: ['member', 'BRACE', null, 'Plan bracing'], bt: ['member', 'BRACE', null, 'Plan bracing'], st: ['beam', 'JOIST', null, 'Deck stringer'], mg: ['beam', 'BEAM', null, 'Main girder'], tr: ['column', 'COLUMN', null, 'Trestle column'] };
    var marks = {}; (opts.marks || []).forEach(function (m) { marks[m.role + '|' + m.sec + '|' + m.L] = m.mark; });
    var els = [], hasD3Base = !!(B.d3 && B.d3.bases && B.d3.bases.length);
    function colRot(at) { var r0 = 0; model.objects.forEach(function (o) { if (o.type === 'column' && o.a && Math.abs(o.a[0] - at[0]) < 1 && Math.abs(o.a[1] - at[1]) < 1) r0 = o.rot || 0; }); return r0; }
    function plan(at, L, Bw) { return Math.abs(colRot(at) % 180) === 90 ? { L: Bw, B: L } : { L: L, B: Bw }; }
    B.members.forEach(function (m, i) {
      var c = (m.grp && GRP[m.grp]) || CL[m.role] || ['member', 'MEMBER'], o = objById[m.obj] || {}, mk = marks[(m.grp || m.role) + '|' + m.sec + '|' + Math.round(m.L / 5) * 5] || '';
      if (c[0] === 'railing') c = ['member', 'USERDEFINED', 'HANDRAIL'];
      var s = S.get(m.sec), F = MOD.memberFrame(m), ph = MOD.memberPhys(m);
      els.push({ cls: c[0], ptype: c[1], otype: c[2], name: (mk ? mk + ' ' : '') + m.sec, tag: mk, key: 'm|' + m.obj + '|' + i + '|' + (m.grp || m.role), a: ph.a, b: ph.b, sec: m.sec, xAxis: F.x,
        props: { Mark: mk, Role: c[3] || m.role, Section: m.sec, Grade: 'E250', 'Length mm': Math.round(m.L), 'Weight kg': +(m.wt || kgOf(s, m.L)).toFixed(1), Utilisation: m.res ? +m.res.util.toFixed(3) : null, GoverningCombination: m.res ? m.res.combo : null, Object: (o.type || '') + ' #' + m.obj } });
    });
    (B.items || []).forEach(function (it, i) {
      if (it.kind === 'bearing') {
        els.push({ cls: 'proxy', ptype: 'USERDEFINED', otype: 'BEARING', name: it.desc, tag: 'BRG', key: 'brg|' + it.obj + '|' + i, a: [it.at[0], it.at[1], it.at[2] - 400], box: { L: 400, B: 300, H: 60 }, profName: 'bearing', props: { Type: it.desc } });
        return;
      }
      if (it.kind === 'bridge' && it.geom) { // deck plate (grating) on the stringers / cross girders
        var bo = objById[it.obj] || {}, G = it.geom, top = 0;
        B.members.forEach(function (m) { if (m.obj !== it.obj || (m.grp !== 'st' && m.grp !== 'xb' && m.grp !== 'mg')) return; var ph2 = MOD.memberPhys(m), sx = S.get(m.sec), Fm = MOD.memberFrame(m); if (!sx) return; var ol = S.outline(sx); ol.polys.forEach(function (pl) { pl.forEach(function (p) { top = Math.max(top, ph2.a[2] - bo.a[2] + p[0] * Fm.x[2] + p[1] * Fm.y[2]); }); }); });
        if ((bo.use || 'foot') !== 'pipe' || +bo.nStr > 0) {
          var mid = [bo.a[0] + G.u[0] * G.L / 2, bo.a[1] + G.u[1] * G.L / 2, bo.a[2] + top];
          els.push({ cls: 'plate', ptype: 'USERDEFINED', otype: 'GRATING', name: 'Deck grating', tag: 'GR', key: 'deck|' + it.obj, a: mid, box: { L: G.L, B: G.W, H: 30 }, xAxis: G.u, profName: 'grating', loadBearing: false, props: { 'Area m2': +(G.L * G.W / 1e6).toFixed(2), 'Thickness mm': 30 } });
        }
        return;
      }
      if (it.kind === 'equip') {
        var o = objById[it.obj] || {};
        els.push({ cls: 'proxy', ptype: 'USERDEFINED', otype: 'EQUIPMENT', name: o.name || 'Equipment', tag: 'EQ' + it.obj, key: 'eq|' + it.obj, a: [it.at[0], it.at[1], it.at[2]], box: { L: it.L, B: it.B, H: it.H }, profName: 'footprint',
          props: { 'Empty weight kN': it.W, 'Operating contents kN': it.Wop, 'Dynamic factor': it.dyn, Support: o.support || 'legs4' } });
      } else if (((it.kind === 'base' && !hasD3Base) || it.kind === 'cap' || it.kind === 'gusset' || it.kind === 'stiffener' || it.kind === 'spacer' || it.kind === 'end' || it.kind === 'splice' || it.kind === 'fin') && it.at && it.L && it.B && it.t) {
        els.push({ cls: 'plate', name: it.desc, tag: 'PL' + it.t, key: 'pl|' + it.obj + '|' + i, a: it.at, box: it.kind === 'base' ? Object.assign(plan(it.at, it.L, it.B), { H: it.t }) : { L: it.L, B: it.B, H: it.t }, profName: 'PL' + it.t, props: { Plate: it.desc, 'Thickness mm': it.t, 'Weight kg': +(it.L * it.B * it.t * 7.85e-6).toFixed(1) } });
      }
    });
    if (B.d3 && B.d3.bases) B.d3.bases.forEach(function (bp, i) { els.push({ cls: 'plate', name: 'Base plate ' + bp.L + 'x' + bp.B + 'x' + bp.t, tag: 'BP', key: 'bp3|' + i, a: [bp.at[0], bp.at[1], bp.at[2] - bp.t], box: Object.assign(plan(bp.at, bp.L, bp.B), { H: bp.t }), profName: 'PL' + bp.t, props: { 'Thickness mm': bp.t, Anchors: bp.bolts + ' x M' + bp.d, 'Weight kg': +(bp.L * bp.B * bp.t * 7.85e-6).toFixed(1) } }); });
    var storeys = model.levels.map(function (l) { return { name: l.name, z: l.z }; });
    return build({ name: model.name || 'Structure model', project: model.name, key: 'modeller|' + (model.name || ''), storeys: storeys, elements: els, grade: 'E250' });
  }

  /** Building designer: R = Engine.run result, det = Detailing.detail */
  function fromBuilding(R, det) {
    var g = R.geom, lay = R.lay, fr = R.frame, inp = R.inp, Gp = R.groups, els = [], mm = function (v) { return v * 1000; };
    var nodes = fr.model.nodes, th = g.theta, c = Math.cos(th), sn = Math.sin(th), grade = inp.grade || 'E250';
    function P(x, y, z) { return [mm(x), mm(y), mm(z)]; } // x along length, y across span, z up
    var RC = { COL: ['column', 'COLUMN'], RAF: ['beam', 'BEAM'], TC: ['member', 'CHORD'], BC: ['member', 'CHORD'], WEB: ['member', 'MEMBER'], KB: ['member', 'BRACE'] };
    for (var f = 0; f < g.nFrames; f++) {
      var x = f * g.bay, gable = f === 0 || f === g.nFrames - 1;
      fr.model.members.forEach(function (m, mi) {
        var a = nodes[m.i], b = nodes[m.j], cc = RC[m.role] || ['member', 'MEMBER'], s = m.sec, nm = s && s.name ? s.name : '';
        var mark = m.role === 'COL' ? 'C' : m.role === 'RAF' ? 'R' : m.role;
        els.push({ cls: cc[0], ptype: cc[1], name: mark + ' ' + nm, tag: mark, key: 'f|' + f + '|' + mi, a: P(x, a.x, a.y), b: P(x, b.x, b.y), sec: s, yAxis: m.role === 'COL' ? [0, 1, 0] : null, grade: grade,
          props: { Frame: f + 1, Role: m.role, Section: nm, Grade: grade, 'Length mm': Math.round(Math.hypot(b.x - a.x, b.y - a.y) * 1000), 'Weight kg': +kgOf(s, Math.hypot(b.x - a.x, b.y - a.y) * 1000).toFixed(1),
            Utilisation: m.role === 'COL' && fr.colRes ? +fr.colRes.util.toFixed(3) : m.role === 'RAF' && fr.rafRes ? +fr.rafRes.util.toFixed(3) : null, GableFrame: gable } });
      });
      if (det && det.conns && det.conns.base) { var bp = det.conns.base; [0, g.W].forEach(function (y, k) { els.push({ cls: 'plate', name: 'Base plate ' + bp.L + 'x' + bp.B + 'x' + bp.t, tag: bp.mark || 'BP1', key: 'bp|' + f + '|' + k, a: P(x, y, 0).map(function (v, i) { return i === 2 ? -bp.t : v; }), box: { L: bp.B, B: bp.L, H: bp.t }, profName: 'PL' + bp.t, grade: grade, props: { Anchors: bp.nb + ' x M' + bp.d + ' Gr ' + (bp.grade || inp.anchorGrade), 'Thickness mm': bp.t } }); }); }
    }
    var pur = Gp.PUR && Gp.PUR.sec, grt = Gp.GRT && Gp.GRT.sec, gcl = Gp.GCL && Gp.GCL.sec, rbr = Gp.RBR && Gp.RBR.sec, wbr = Gp.WBR && Gp.WBR.sec, str2 = Gp.STR && Gp.STR.sec;
    var colH = fr.col ? fr.col.h || 300 : 300, rafH = fr.raf ? fr.raf.h || 300 : 300;
    if (pur) lay.purlinPos.forEach(function (s, i) {
      [[s * c, g.H + s * sn, th], [g.W - s * c, g.H + s * sn, -th]].forEach(function (p, k) {
        for (var b = 0; b < g.nBays; b++) els.push({ cls: 'member', ptype: 'PURLIN', name: 'P1 ' + pur.name, tag: 'P1', key: 'pur|' + i + '|' + k + '|' + b, a: P(b * g.bay, p[0], p[1] + (rafH / Math.cos(th) + (pur.h || 150)) / 2000), b: P((b + 1) * g.bay, p[0], p[1] + (rafH / Math.cos(th) + (pur.h || 150)) / 2000), sec: pur, roll: p[2] * 180 / Math.PI, grade: grade, props: { Role: 'Purlin', Section: pur.name, 'Length mm': Math.round(g.bay * 1000) } });
      });
    });
    if (grt) lay.girtPos.forEach(function (y, i) { [[0, -1], [g.W, 1]].forEach(function (p, k) { for (var b = 0; b < g.nBays; b++) els.push({ cls: 'member', ptype: 'MEMBER', otype: 'GIRT', name: 'G1 ' + grt.name, tag: 'G1', key: 'grt|' + i + '|' + k + '|' + b, a: P(b * g.bay, p[0] + p[1] * (colH / 2 + (grt.h || 150) / 2) / 1000, y), b: P((b + 1) * g.bay, p[0] + p[1] * (colH / 2 + (grt.h || 150) / 2) / 1000, y), sec: grt, roll: 90, grade: grade, props: { Role: 'Side girt', Section: grt.name } }); }); });
    if (str2) [0, g.W].forEach(function (y, k) { for (var b = 0; b < g.nBays; b++) els.push({ cls: 'member', ptype: 'STRUT', name: 'ES1 ' + str2.name, tag: 'ES1', key: 'es|' + k + '|' + b, a: P(b * g.bay, y, g.H), b: P((b + 1) * g.bay, y, g.H), sec: str2, grade: grade, props: { Role: 'Eave strut', Section: str2.name } }); });
    lay.bracedBays.forEach(function (b, bi) {
      var x0 = b * g.bay, x1 = x0 + g.bay;
      if (wbr) [0, g.W].forEach(function (y, k) { els.push({ cls: 'member', ptype: 'BRACE', name: 'WB1 ' + wbr.name, tag: 'WB1', key: 'wb|' + bi + '|' + k + '|1', a: P(x0, y, 0), b: P(x1, y, g.H), sec: wbr, grade: grade, props: { Role: 'Wall bracing', Section: wbr.name } }, { cls: 'member', ptype: 'BRACE', name: 'WB1 ' + wbr.name, tag: 'WB1', key: 'wb|' + bi + '|' + k + '|2', a: P(x0, y, g.H), b: P(x1, y, 0), sec: wbr, grade: grade, props: { Role: 'Wall bracing', Section: wbr.name } }); });
      if (rbr) [[0, g.H], [g.W / 2, g.hRidge], [g.W, g.H]].reduce(function (p, q, k) { els.push({ cls: 'member', ptype: 'BRACE', name: 'RB1 ' + rbr.name, tag: 'RB1', key: 'rb|' + bi + '|' + k + '|1', a: P(x0, p[0], p[1]), b: P(x1, q[0], q[1]), sec: rbr, grade: grade, props: { Role: 'Roof bracing', Section: rbr.name } }, { cls: 'member', ptype: 'BRACE', name: 'RB1 ' + rbr.name, tag: 'RB1', key: 'rb|' + bi + '|' + k + '|2', a: P(x1, p[0], p[1]), b: P(x0, q[0], q[1]), sec: rbr, grade: grade, props: { Role: 'Roof bracing', Section: rbr.name } }); return q; });
    });
    if (gcl) for (var k = 1; k < lay.nGableSpans; k++) [0, g.L].forEach(function (xg, e) { var y = k * lay.gcs, h = g.H + Math.min(y, g.W - y) * Math.tan(th) - (fr.raf ? (fr.raf.h || 300) / 1000 : 0.3); els.push({ cls: 'column', ptype: 'COLUMN', name: 'GC ' + gcl.name, tag: 'GC' + k, key: 'gc|' + k + '|' + e, a: P(xg, y, 0), b: P(xg, y, h), sec: gcl, yAxis: [1, 0, 0], grade: grade, props: { Role: 'Gable wind column', Section: gcl.name } }); });
    if (fr.crane) { // runway girder line (section from the gantry designer if sized, else ISMB 500 placeholder)
      var cr = fr.crane, rs = S.get('ISMB 500');
      [cr.e, g.W - cr.e].forEach(function (y, k) { for (var b = 0; b < g.nBays; b++) els.push({ cls: 'beam', ptype: 'USERDEFINED', otype: 'CRANE RUNWAY GIRDER', name: 'GG ' + rs.name + ' (size in gantry designer)', tag: 'GG1', key: 'gg|' + k + '|' + b, a: P(b * g.bay, y, cr.hr - 0.25), b: P((b + 1) * g.bay, y, cr.hr - 0.25), sec: rs, grade: grade, props: { Role: 'Crane runway girder', 'Crane t': cr.cap, 'Wheel load kN': +cr.Pw.toFixed(1) } }); });
    }
    var storeys = [{ name: 'GL', z: 0 }, { name: 'Eave', z: mm(g.H) }];
    if (fr.crane) storeys.push({ name: 'Rail level', z: mm(fr.crane.hr) });
    return build({ name: (inp.jobNo || 'SD') + '_' + (inp.projectName || 'building'), project: inp.projectName, site: inp.location || 'Site', building: inp.projectName, key: 'bld|' + inp.jobNo + '|' + inp.projectName, storeys: storeys, elements: els, grade: grade, author: inp.designer, org: inp.client });
  }

  /** Member designer (girder / column / gantry) */
  function fromMember(mode, R, inp) {
    var els = [], grade = inp.grade || 'E250';
    if (mode === 'gantry' && R.I) {
      var I = R.I, C = R.C, L = inp.L;
      els.push({ cls: 'beam', ptype: 'USERDEFINED', otype: 'CRANE GANTRY GIRDER', name: 'G1 ' + I.name, tag: inp.mark, key: 'gI', a: [0, 0, I.h / 2], b: [L, 0, I.h / 2], sec: I, grade: grade, props: { Role: 'Gantry girder', Utilisation: +R.util.toFixed(3), 'Weight kg': +(I.w * L / 1000).toFixed(1) } });
      els.push({ cls: 'beam', ptype: 'USERDEFINED', otype: 'GANTRY CAP CHANNEL', name: 'G2 ' + C.name, tag: inp.mark, key: 'gC', a: [0, 0, I.h + C.tw - C.b / 2], b: [L, 0, I.h + C.tw - C.b / 2], sec: C, xAxis: [0, 0, -1], grade: grade, props: { Role: 'Top cap channel (web on flange, toes down)' } });
      els.push({ cls: 'member', ptype: 'USERDEFINED', otype: 'CRANE RAIL', name: 'Rail ' + inp.rail + ' kg/m', key: 'rail', a: [0, 0, I.h + C.tw], b: [L, 0, I.h + C.tw], poly: [[-30, 0], [30, 0], [30, 25], [12, 35], [12, 90], [30, 100], [30, 120], [-30, 120], [-30, 100], [-12, 90], [-12, 35], [-30, 25]], profName: 'Crane rail', yAxis: [0, 0, 1], loadBearing: false, grade: 'rail steel' });
      return build({ name: inp.mark + '_gantry', project: inp.title || 'Gantry girder', key: 'gantry|' + inp.mark, storeys: [{ name: 'Girder', z: 0 }], elements: els, grade: grade });
    }
    if (mode === 'column' && R.comp) {
      var cs = R.comp, Lc = inp.L, P = R.props, b = cs.b || 75, z0 = R.base ? R.base.t : 0, ty = inp.type, pos = [];
      var cx = P.W / 2 - b / 2;
      if (ty === 'SINGLE' || P.n === 1) pos = [[0, 0, [1, 0, 0]]];
      else if (ty === 'CH_BB') pos = [[cx, 0, [1, 0, 0]], [-cx, 0, [-1, 0, 0]]];      // webs back to back, toes outward
      else if (ty === 'CH_FF') pos = [[cx, 0, [-1, 0, 0]], [-cx, 0, [1, 0, 0]]];      // toes inward
      else if (ty === 'ANG4') [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(function (q) { pos.push([q[0] * (P.W / 2 - b / 2), q[1] * (P.H / 2 - b / 2), q[0] === q[1] ? [-q[0], 0, 0] : [0, -q[1], 0]]); }); // heel at the outer corner
      else pos = [[cx, 0, [1, 0, 0]], [-cx, 0, [1, 0, 0]]];
      pos.forEach(function (p, i) { els.push({ cls: 'column', name: 'Component ' + cs.name, tag: inp.mark, key: 'cc|' + i, a: [p[0], p[1], z0], b: [p[0], p[1], Lc], sec: cs, xAxis: p[2], grade: grade, props: { Role: 'Column component', Section: cs.name, Utilisation: +R.util.toFixed(3), 'Length mm': Lc - z0 } }); });
      if (R.base) { els.push({ cls: 'plate', name: 'Base plate', key: 'bp', a: [0, 0, 0], box: { L: R.base.B, B: R.base.L, H: R.base.t }, profName: 'PL' + R.base.t, grade: grade }); if (R.base.cap) els.push({ cls: 'plate', name: 'Cap plate', key: 'cp', a: [0, 0, Lc - R.base.cap.t], box: { L: R.base.cap.B, B: R.base.cap.L, H: R.base.cap.t }, profName: 'PL' + R.base.cap.t, grade: grade }); }
      return build({ name: inp.mark + '_column', project: inp.title || 'Built-up column', key: 'column|' + inp.mark, storeys: [{ name: 'Base', z: 0 }], elements: els, grade: grade });
    }
    if (R.model && R.geo) { // girder: chords + lacing, girder x along X, y up, z across
      var box = inp.type === 'BOX', faces = box ? [-1, 1] : [0];
      R.members.forEach(function (x, i) {
        var m = R.model.members[x.mi], na = R.geo.nodes[m.i], nb = R.geo.nodes[m.j], s = x.sec;
        if (x.role === 'TC' || x.role === 'BC') {
          els.push({ cls: 'member', ptype: 'CHORD', name: x.role + ' ' + s.name, tag: inp.mark, key: 'ch|' + i, a: [na.x, 0, na.y], b: [nb.x, 0, nb.y], sec: s, roll: box ? 90 : 0, grade: grade, props: { Role: x.role === 'TC' ? 'Top chord' : 'Bottom chord', Utilisation: x.res ? +x.res.util.toFixed(3) : null } });
        } else {
          var off = box ? ((R.members[0].sec.h || 200) / 2 + 3 + (s.b || 50) / 2) : 0;
          faces.forEach(function (fz, k) { els.push({ cls: 'member', ptype: 'BRACE', name: 'Lacing ' + s.name, tag: inp.mark, key: 'lc|' + i + '|' + k, a: [na.x, fz * off, na.y], b: [nb.x, fz * off, nb.y], sec: s, grade: grade, props: { Role: 'Lacing ' + x.role, Utilisation: x.res ? +x.res.util.toFixed(3) : null } }); });
        }
      });
      return build({ name: inp.mark + '_girder', project: inp.title || 'Girder', key: 'girder|' + inp.mark, storeys: [{ name: 'Girder', z: 0 }], elements: els, grade: grade });
    }
    throw new Error('Nothing to export – run the design first.');
  }

  var api = { build: build, guid: guid, fromModeller: fromModeller, fromBuilding: fromBuilding, fromMember: fromMember, profile: profile };
  if (node) module.exports = api; else root.IFC = api;
})(this);
