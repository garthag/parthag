# Design of Steel Structure – IS 800 steel building designer

This is a browser app that designs a single-span pitched-roof **portal-frame steel building** to Indian Standards. It covers the whole chain: loads, analysis, member design, section choice from your own steel stock, connection detailing, BOM, cutting plan and A3 fabrication drawings.

It works offline. Open `index.html` in Chrome, Edge or Firefox. There is nothing to install.

## What you enter
Only the **length** and **width (span)** of the building are required. Everything else has an IS-code default you can change:
- eave height, slope, bay spacing, base type, haunch
- steel grade, bolt grade and concrete grade
- dead, imposed and snow loads
- wind (Vb, terrain, k-factors, Cpi), or a city preset
- seismic zone, soil, I and R

## What the app does
| Step | Tab | What happens |
|---|---|---|
| 1 | Building | Inputs. Changing a value re-runs the design automatically. |
| 2 | Steel stock | Untick sections you don't have and enter the metres you have in stock. You also choose which section families each member group may use. |
| 3 | Loads & analysis | **Loads:** IS 875-1/2/4 gravity loads. IS 875-3:2015 wind gives Vz, pz, pd (with Ka, Kd, Kc), Cpe from Tables 5 and 6, and 4 wind cases. IS 1893:2016 seismic gives T, Sa/g and Ah.<br>**Analysis:** 2D direct-stiffness frame analysis. BMD, SFD and AFD for every IS 800 Table 4 combination, plus reactions, sway and deflection. |
| 4 | Design & combos | **Member checks:** IS 800:2007 checks for every group: section class, compression buckling, LTB (Annex E), shear, N+M interaction (cl 9.3) and slenderness. Each check shows its clause.<br>**Section choice:** every column × rafter pair in stock is analysed. The lightest passing pair is picked, and the alternatives are listed so you can choose one. Any section can be overridden from a dropdown. |
| 5 | Detailing | **Connections:**<ul><li>Base plate and anchor bolts (cl 7.4)</li><li>Knee and apex extended end plates: bolt rows, plate thickness, welds</li><li>Column stiffeners</li><li>Bracing gussets with dimensions, bolts, Whitmore width and block shear</li><li>Purlin and girt cleats</li></ul>**Schedule:** assembly marks with cut lengths and plumb-cut angles. |
| 6 | BOM & cutting | Member, plate, bolt and anchor-bolt BOM. Stock vs requirement with shortfall, a cutting plan on mill lengths, procurement weight and painting area. CSV export. |
| 7 | Drawings | 15–20 A3 sheets:<ul><li>**GA:** frame elevation, roof plan, wall elevations, anchor-bolt plan with base-plate detail</li><li>**Connection plates:** end plates, gussets, cleats</li><li>**Fabrication drawing for each mark:** dimensioned elevation, hole positions, section, part list and notes</li></ul>Export as SVG, DXF (AutoCAD; one sheet or all sheets) or print to PDF. |
| 8 | Report | A printable design report with all checks and clause references. |
| – | Codes | All IS / SP codes referred to, and how each is used: applied, on drawings, or reference. |

## Files
```
index.html          UI shell
css/style.css
js/sections.js      IS 808 / IS 4923 / IS 811 section library, IS 2062 grades
js/loads.js         IS 875 Parts 1–5, IS 1893 Part 1
js/analysis.js      2D frame stiffness solver
js/design.js        IS 800:2007 member checks
js/engine.js        model, load cases, combinations, section optimiser
js/detailing.js     connections, marks, cut lengths, BOM, cutting plan
js/drawings.js      GA + fabrication sheets, SVG & DXF writer
js/codes.js         code reference table
js/app.js           UI controller
```
The engine modules also run in Node (`require('./js/engine.js').run({length: 36, width: 20})`).

## Limitations
- Single-span, symmetric, gable-roof portal frames with no crane or mezzanine. Foundations are not designed.
- First-order linear analysis of a typical interior frame. Sway is handled through effective lengths.
- ISMB, ISWB, ISHB and ISMC properties come from IS 808 tables. Angles, hollow sections and cold-formed sections are computed from nominal dimensions. Cold-formed purlins and girts are checked on gross elastic properties, so verify the effective section to IS 801 or the manufacturer's tables.
- BIS may issue amendments or revisions, so verify the applicable editions.
- **This is a design aid. All output must be checked and signed by a qualified structural engineer.**
