/* Indian Standard codes and SP references for structural steel buildings,
 * with how each is used in this app.
 * status: 'applied' = implemented in calculations; 'drawings' = applied as
 * fabrication/erection notes; 'reference' = cited, not computed in this version.
 */
(function (root) {
  'use strict';
  var CODES = [
    { group: 'Main design and loading codes', items: [
      ['IS 800:2007', 'General construction in steel – Code of practice', 'applied', 'Limit-state design: section classification (Table 2, rolled & welded), tension (cl 6), compression & buckling curves (cl 7.1, Table 7–10), single/double angle struts (cl 7.5), laced columns (cl 7.6: +5 % λ, Vt = 2.5 % P, 40°–70°, L0/r ≤ 50 & 0.7λ, lacing KL/r ≤ 145, tie plates), battened columns (cl 7.7: +10 % λ, batten spacing, Vb = Vt·C/(N·a), Mb = Vt·C/(2N), batten depth ≥ ¾a / a), bending & LTB (cl 8.2, Annex E), shear incl. web buckling (cl 8.4, 8.4.2.2), combined forces (cl 9.3), bolts & welds incl. balanced angle welds (cl 10), base plates (cl 7.4), PSF (Table 4, 5), deflection (Table 6), slenderness (Table 3), fatigue (Section 13: cl 13.4 strength curves, Table 26 γmft, detail categories) for crane gantry girders.'],
      ['IS 875 (Part 1):1987', 'Dead loads – unit weights', 'applied', 'Sheeting, purlin, collateral and wall-cladding dead loads (kN/m²) + member self-weight from IS 808 unit weights.'],
      ['IS 875 (Part 2):1987', 'Imposed loads', 'applied', 'Roof imposed load from Table 2: 0.75 kN/m² up to 10°, reduced 0.02 kN/m² per degree, min 0.40 kN/m². Crane loads (cl 6.3): impact +25 % vertical, 10 % lateral surge, 5 % longitudinal for EOT cranes in the gantry girder designer and in the building frame (IS 800 Table 4 crane combinations).'],
      ['IS 875 (Part 3):2015', 'Wind loads', 'applied', 'Vz = Vb·k1·k2·k3·k4, pz = 0.6 Vz², pd = Kd·Ka·Kc·pz (≥ 0.7 pz); k2 Table 2; Cpe walls Table 5 & pitched roofs Table 6; Cpi ±0.2/±0.5/±0.7; 4 wind load cases.'],
      ['IS 875 (Part 4):2021', 'Snow loads', 'applied', 'Roof snow s = μ1·s0 with shape coefficient μ1 for pitched roofs; governs over imposed load when larger.'],
      ['IS 875 (Part 5):1987', 'Special loads and load combinations', 'applied', 'Load combinations (aligned with IS 800 Table 4).'],
      ['IS 1893 (Part 1):2016', 'Earthquake design criteria for buildings', 'applied', 'Ah = (Z/2)(Sa/g)/(R/I), Ta = 0.085 h^0.75 (steel MRF), Sa/g for soil I/II/III, min Ah (cl 7.2.2), roof imposed load excluded from seismic weight (cl 7.3.5), combinations 1.2(DL±EL), 1.5(DL±EL), 0.9DL±1.5EL.'],
      ['IS 456:2000', 'Plain and reinforced concrete', 'applied', 'Isolated pad footings: bearing on gross area (service = factored / 1.5), one-way shear (Table 19 τc), punching ks·0.25√fck (cl 31.6.3), flexure Annex G with 0.12 % minimum steel, bar spacing ≤ 3d / 300, pedestal and uplift FOS 1.2 (cl 34).'],
      ['IS 18168:2023', 'Earthquake-resistant design and detailing of steel buildings', 'reference', 'R = 3 (OMRF) is the default. If R = 5 (SMRF) is chosen, the ductile detailing of IS 18168 (compact sections, strong-column/weak-beam, protected zones) must be met – flagged in the report.'],
      ['SP 7:2016', 'National Building Code of India – Part 6, Structural Design', 'reference', 'Umbrella reference for structural design; loads and steel design are taken through IS 875, IS 1893 and IS 800 as adopted by NBC.']
    ] },
    { group: 'Steel sections and materials', items: [
      ['IS 808:2021', 'Dimensions & properties of hot-rolled beams, columns, channels and angles', 'applied', 'Section library: ISJB, ISLB, ISMB, ISWB, ISHB, ISJC, ISLC, ISMC, equal & unequal ISA (unit weight, A, Iz, Iy, Ze; Zp, It, Iw computed) – browse in the Section handbook tab.'],
      ['IS 12778:2004', 'Hot-rolled parallel-flange beam & column sections', 'applied', 'NPB (beams) and WPB (columns) series in the library, properties computed from nominal h, b, tw, tf and root radius r.'],
      ['IS 4923:2017', 'Hollow steel sections for structural use', 'applied', 'SHS / RHS for eave struts (properties computed from nominal dimensions).'],
      ['IS 801:1975', 'Cold-formed light-gauge steel members', 'applied', 'Z / C purlins and girts designed on elastic section modulus (no plastic reserve). Effective-width check per IS 801 is advised for thin sections.'],
      ['IS 2062 (Part 1):2025', 'Hot-rolled structural steel', 'applied', 'Grades E250–E450: fy by thickness band and fu used in all checks.'],
      ['IS 2062 (Part 2):2026', 'Hot-rolled quenched & tempered plates, sheets, strips and wide flats', 'reference', 'For high-strength Q&T plates – not used in default design.']
    ] },
    { group: 'SP 6 handbooks', items: [
      ['SP 6 (1):1964', 'Handbook for structural engineers – Structural steel sections', 'applied', 'Section handbook tab: all IS 808 series (ISJB, ISLB, ISMB, ISWB, ISHB, ISJC, ISLC, ISMC, equal & unequal ISA) plus NPB/WPB, SHS/RHS/CHS, cold-formed Z/C – dimensions, Iz, Iy, r, Ze, Zp, It, Iw, painting area.'],
      ['SP 6 (2):1962', 'Steel beams and plate girders', 'applied', 'Beam tables recomputed to IS 800:2007: Md restrained, Md vs unbraced length (LTB), shear, safe UDL vs span (strength & span/300) – LSM and Section 11 permissible stress.'],
      ['SP 6 (3):1962', 'Steel columns and struts', 'applied', 'Axial capacity vs effective length (0.5–12 m) about each axis with IS 800:2007 buckling curves; KL/r > 180 flagged (Table 3).'],
      ['SP 6 (4):1969', 'Use of high-strength friction-grip bolts', 'reference', 'HSFG notes on drawings; bolts designed to IS 800:2007 cl 10.4 / IS 4000.'],
      ['SP 6 (5):1980', 'Cold-formed light-gauge steel structures', 'reference', 'Z/C purlins checked on elastic properties (IS 801 / IS 811).'],
      ['SP 6 (6):1972', 'Application of plastic theory in design of steel structures', 'reference', 'Plastic moduli Zp and Table 2 classification used in IS 800 bending capacity.'],
      ['SP 6 (7):1972', 'Simple welded girders', 'reference', 'Welded built-up (BU) sections for PEB and girders; welds to IS 800 cl 10.5.']
    ] },
    { group: 'Welding, bolts, fabrication and erection', items: [
      ['IS 9595:1996', 'Metal-arc welding of carbon & C-Mn steels – recommendations', 'drawings', 'Welding procedure notes on every shop drawing.'],
      ['IS 816:1969', 'Metal-arc welding for general construction in mild steel', 'drawings', 'Weld notes; fillet weld sizes designed per IS 800 cl 10.5 and Table 21.'],
      ['IS 1367 (series)', 'Technical requirements for threaded steel fasteners', 'applied', 'Bolt grades 4.6 / 8.8 / 10.9 and tensile stress areas used in bolt capacity (IS 800 cl 10.3).'],
      ['IS 4000:1992', 'High-strength bolts in steel structures', 'drawings', 'Pre-tensioning / HSFG notes for Gr 8.8 moment connections.'],
      ['IS 7215:1974', 'Fabrication tolerances for steel structures', 'drawings', 'Fabrication tolerance note on shop drawings.'],
      ['IS 12843:1989', 'Erection tolerances for steel structures', 'drawings', 'Erection tolerance note on GA / shop drawings.']
    ] },
    { group: 'Crane girders and special structures', items: [
      ['IS 3177:2020', 'EOT and gantry cranes', 'reference', 'Crane loads are not included in this version (building without crane).'],
      ['IS 807:2006', 'Structural portion of cranes and hoists', 'applied', 'Crane wheel loads for the gantry girder designer: max wheel reaction from crab at hook approach, two-wheel end carriage at wheel base c. Fatigue to IS 800 Section 13 in the gantry designer. Crane bracket loads, eccentricity moment and surge applied to the building frame (cases CRL / CRR / SU / SUn).'],
      ['IS 802 (series)', 'Transmission-line towers', 'reference', 'Out of scope.'],
      ['IS 806:1968', 'Steel tubes in general building construction', 'applied', 'CHS (pipe) sections available for eave struts.'],
      ['IS 6533 (series)', 'Steel chimneys', 'reference', 'Out of scope.'],
      ['IS 9178 (series)', 'Steel bins for bulk storage', 'reference', 'Out of scope.']
    ] }
  ];
  var api = { CODES: CODES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Codes = api;
})(this);
