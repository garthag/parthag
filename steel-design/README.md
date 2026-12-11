# IS Steel Designer – Design of Steel Structure (IS 800:2007)

This is an offline steel design and detailing app in the style of STAAD Pro, Tekla and AutoCAD, built to Indian Standards. All dimensions are in **mm** and loads are in **kN**. Every result updates as soon as you change an input.

## Get it

There are three ways to run it:

- **Single file.** Download `SteelDesigner.html` from the [Releases page](https://github.com/garthag/parthag/releases/latest) and double-click it. It is one file of about 1.7 MB (including the SQLite database engine) and needs no install, internet, .NET, SQL server or licence.
- **Build the single file yourself:**

  ```bash
  node steel-design/build.js
  ```

  This writes `steel-design/dist/SteelDesigner.html`.
- **From the source folder:** open `steel-design/index.html` directly.

## Search, click, design (Smart UI)
- **Start screen (🏠 Start):** tiles for every kind of job (industrial shed with EOT crane, PEB, truss roof, 3D platform, steel bridge / gallery, crane bay, girders, columns, gantry, section browser, built-up builder, projects, codes). The app reopens on the tab you last used.
- **Search everything:** press `Ctrl K` or `/` anywhere, or click 🔍 *Search* in the top bar. Type part of a word to find:
  - modules and actions (design, IFC, PDF, DXF, NC, save, projects)
  - building systems, girder / column / gantry library items, modeller samples and tools
  - IS codes and clauses
  - any input field on screen, which it scrolls to and highlights (for example *wind speed*)
  - sections, including built-up names such as `BU 600x250x16/8`

  Use ↑ ↓ to move and Enter to open.
- **Visual section picker:** a 🔍 button sits next to every section box in the app, including the modeller and the bridge designer. It opens a library of tiles with true-shape drawings. You can:
  - filter by shape (I, H, built-up, channel, angle, double angle, CHS, SHS / RHS, rod, cold-formed), favourites or recent sections
  - search, and sort by weight, depth, Iz or Zp
  - double-click a tile to use that section
- **Section card:** a dimensioned drawing, the properties, the IS 800 class and design capacities: tension, shear and restrained moment, plus sliders for compression at any KL, LTB moment at any unbraced length and the safe UDL on any span. Change the steel grade to update them. From the card you can use the section, apply it to the members selected in the modeller, add it to a comparison, open it in the handbook, copy it or mark it as a favourite.
- **Built-up builder:** set the plate sizes with sliders and the section, properties and capacities update live. **Compare:** puts up to 6 sections side by side with the best value in each row highlighted.
- **Keyboard:**
  - `?` shows the shortcut list
  - `Alt 1–9` switches tabs, `Alt H` goes to the start screen
  - `Esc` closes a window

## Modules

### 0. 3D Structure modeller (STAAD / Tekla / AutoCAD style)
- **Grids and levels:** X/Y grids (1, 2, … / A, B, …) and named levels (GL, FL1, …), editable in the *Grids, levels & loads* panel or with `GRID X 0 6000 6000` and `LEVEL FL3 12000`.
- **Tool palette:**
  - structural: column, floor beam, tie beam, cross-over beam, bracing, truss, wind girder
  - access: platform (edge beams, joists, grating, handrail), walkway, staircase (IS 3696-1 rise/going/pitch check), cage ladder (IS 3696-2, rungs at 300, hoops above 3 m)
  - plates: base, cap, gusset, stiffener, spacer/packing, end, splice, fin
  - industrial: tie / sag / bracing rod (tension-only, with turnbuckle), equipment on beams, EOT crane runway
- **Built-up sections:** any welded plate girder, typed as `BU 600x300x16/10` (depth × flange width × flange thk / web thk), in any member, the property panel or the command line.
- **Equipment on beams** (pump skid, tank, vessel, motor):
  - footprint L × B × H, 4 or 3 legs, empty weight W, operating contents Wop and a dynamic factor
  - legs are found on the beams below them and applied as point loads: DL = W/n, LL = (Wop + (W + Wop)(dyn − 1))/n
  - wind on the equipment (Cf 1.3) and seismic Ah·(W + 0.5 Wop) applied at the legs, with the overturning couple
  - a warning if a leg is not on a beam; footprint drawn in plan, elevation and 3D
- **EOT crane runway:**
  - two rails, girders per bay, cut at the grid lines, with rail, stoppers and the crane bridge shown in 3D
  - wheel loads per IS 875-2: crane bridge and crab weights (typical values if not given), hook approach, impact 25 %, surge 10 % of (W + Wc)/4 per wheel, braking 5 %
  - two moving-load positions (maximum moment in a bay, maximum reaction at a column) on each rail, each with surge; combinations 1.5(DL + CR ± S) and 1.2DL + 1.05LL + 1.2(CR ± S), with wind
  - runway girder checked for biaxial bending under the moving wheels and deflection ≤ L/750 (IS 800 Table 6)
- **Tension-only rods:** in wind, seismic and surge cases, rods that go into compression are taken out and the case is re-solved.
- **Industrial sample:** `SAMPLE IND` (or the *Industrial sample* button) loads a 30 m × 18 m crane bay with a 10 t EOT crane, built-up columns and rafters, rod bracing, an equipment platform with a pump skid, and a ladder.
- **Mouse:**
  - click on grid points; snaps to grids and to member ends and mid-points, with a rubber-band preview and live length
  - wheel to zoom, drag to pan, click to select, Shift-click to add to the selection
- **Views:** plan at any level, elevation on any grid line, orbitable 3D.
- **Editing:**
  - Move and Copy by picking a base point and destination, or by typing `MOVE dx,dy,dz` or `COPY dx,dy,dz count` (arrays)
  - Offset, Mirror and Delete
  - Undo/redo with Ctrl+Z / Ctrl+Y; Del deletes; Esc cancels
- **Properties panel:** edit the section (full library), exact x/y/z coordinates (elevation offsets), role, UDL and object parameters.
- **Command line** (AutoCAD-style, with history), for example:
  - `COL A1 GL FL2 ISHB 300`
  - `BEAM A1 A2 FL1 ISMB 300`
  - `STAIR 0,0,0 3000,0,2000 900`
  - `PLATFORM A1 B2 FL1`
  - `LADDER 1A FL2`
  - `WG A1 A4 FL2 1500`
  - `ROD A1 B2 ROD 25 dia`
  - `EQUIP 15000,9000 EQ 2400 1600 1800 40 30 1.25` (centre, level, L B H, W kN, Wop kN, dynamic factor)
  - `CRANE 0,0 30000,0 RL 18000 10 BU 600x300x16/10` (rail A start, end, rail level, span, capacity t, girder section)

  Points can be grid names (`A1`), coordinates (`x,y,z`) or relative offsets (`@dx,dy,dz`).
- **Selection:** box select (drag left→right = window, right→left = crossing), ortho (F8), typed distances in the command line.
- **3D analysis** (6 DOF per node, space frame):
  - load cases DL, LL, wind X/Y (IS 875-3, open-frame or clad) and seismic X/Y (IS 1893 equivalent static, weights lumped per level)
  - 25 IS 800 Table 4 / IS 1893 combinations; P-Δ by storey stability index λcr with amplification (cl 4.4); drift limits h/300 and 0.004 h × R
  - member design envelopes (IS 800 cl 7, 8, 9.3), deflection from 3D displacements
  - joint design (fin plate or extended end plate, column web stiffener check), base plates (cl 7.4), clash check
  - utilisation colour mode, and auto-size of failing members
  - falls back to a simple load take-down if the 3D model is unstable
- **Outputs:**
  - piece-mark member schedule
  - BOM: sections, plates, grating m², toe plate, treads, hoops
  - drawings: framing plan per level, elevation per grid line, isometric, schedule; exported to PDF, DXF or SVG
  - BIM model as IFC4 (see *Export*)
- **3D view:** shows members as *solid sections*: the true profile, extruded along the member, with its real orientation and offsets, shaded. Untick *Solid sections* to return to the wire view.

#### Steel bridges & galleries
Use the 🌉 tool (click support A, then support B; the deck is at the *To* level), the command `BRIDGE A1 A4 9000 CONVEYOR WARREN_V 3500 3000`, or *Bridge sample*. The **Bridge / gallery designer** window opens when you place a bridge, or from *Open bridge / gallery designer* in the properties panel or the search box.
- **Use:** foot bridge (pedestrian, 5 kN/m²), conveyor gallery (roof + side cladding, conveyor DL and material LL per conveyor), or pipe bridge (bottom and top pipe tiers in kN/m). Each use sets sensible default width, depth, loads and sections.
- **Type:** Warren, Warren + verticals, Pratt (N), Howe, K-truss, Vierendeel or plate / rolled girder. Each is shown as a picture card.
- **Geometry and supports:** width, depth, number of panels (auto by default, even for trusses), and either bearings (one end fixed, the other sliding) or trestles (2 columns per end with X-bracing, hinged at the top). You can also set top plan bracing (switch it off for an open-top pony truss), roof, side cladding, handrail and the number of deck stringers.
- **Member groups:** top / bottom chords, end posts, verticals, diagonals, cross girders, top struts, bottom / top plan bracing, stringers, main girders and trestle columns. Each group has its own section box (with the visual picker), an orientation choice, a member count, a weight and a utilisation bar.
- **Standard orientation:** the first choice in each list is standard practice for that group and shape:
  - chords: I flanges vertical (gussets on flanges), channels with the web in the truss plane and toes outward, angles heel-out
  - web members: one leg / web on the gusset, outstand outward; for Vierendeel the I web is in the frame plane (it carries bending)
  - plan bracing: angle horizontal leg on top
  - trestles: strong axis along the bridge
- **Proper positions** (as Tekla does, and identical in the 3D view, the cross-section and IFC):
  - the work lines pass through the section centroids (channel cy and angle cx / cy taken into account)
  - cross girders are flush with the top of the bottom chord, and stringers are seated on the cross girders
  - top struts are flush with the top of the top chord
  - plan bracing sits under the flanges
- **Live cross-section:** a true-to-scale end view at mid-span. Cut members are drawn with their real profiles, and in-plane members as silhouettes, together with the deck grating, handrail (1100), roof and cladding, and the W / D dimensions.
- **Analysis and design:** full 3D frame analysis:
  - per-end moment releases: stringers pinned, trestle tops hinged
  - loads: deck DL 0.6 kN/m², walkway LL, conveyor and pipe loads, roof 0.15 + 0.75 kN/m², handrail 0.25 kN/m, gallery wind on the clad face (Cf 1.3)
  - IS 800 checks for every member, with pony-truss top chords at KL = 2.5 × panel
  - LL deflection of the span (limit L/600) and the DL + LL camber to provide
- **⚡ Auto-size:** steps every group up its section family (ISA → 2-ISA, ISMC → ISMB → ISWB → WPB, built-up depth + 100) until every check passes.
- **Output:** BOM marks per group (TC, BC, EP, V, D, XG, XS, BB, TB, SR, MG, TR), bearings, grating, sheeting and handrail. The IFC4 export adds bearings as proxies and the deck grating as a plate.

### 1. Building designer
**What you enter:** length, width, eave height and **location**. Type a town (Bokaro, Salem, Erode…) and the app sets the basic wind speed Vb and the seismic zone. These values are indicative, so verify them against IS 875-3 Fig 1 and IS 1893 Fig 1.

**What you choose from galleries:**
- **Building use:** industrial, warehouse, workshop, cold storage or hangar.
- **Structural system:**
  - Portal frame (hot-rolled sections)
  - PEB (tapered built-up sections from plates)
  - Roof truss on columns: Pratt, Howe, Fink, Fan, Warren or parallel-chord, with knee braces

**What it does:**
- **Loads:** IS 875 Parts 1–5 (dead, imposed, wind including Cpe/Cpi, snow) and IS 1893:2016 seismic.
- **EOT crane (optional):** enter the capacity and rail level. The app adds the bracket reactions Rmax / Rmin (25 % impact, two wheels on the gantry span), the bracket eccentricity moment and ±10 % surge at rail level to the frame (cases CRL, CRR, SU, SUn), with the IS 800 Table 4 crane combinations. It works for portal, PEB and truss buildings. Crane weights are typical values, so replace them with the crane maker's data.
- **Analysis:** 2D frame and truss stiffness analysis, run for every IS 800 Table 4 load combination.
- **Design:** checks every member to IS 800 using only the steel you tick in **Steel stock**, including plate thicknesses for PEB. It offers alternative section combinations to choose from.
- **Foundations (IS 456:2000):** isolated pad footings sized from the support reactions, the soil bearing capacity and the founding depth. The app checks bearing, one-way shear, punching shear and flexure (Annex G, 0.12 % minimum steel), uplift and the pedestal, and draws a foundation layout, anchor-bolt plan, footing section and schedule (drawing xx-FD-01).
- **Connections:** base plates and anchor bolts, knee, apex and splice end plates, truss node gussets, bracing gussets, and purlin and girt cleats.
- **Fabrication output:**
  - assembly marks and cut lengths
  - BOM, bolt list and stock cutting plan
  - GA drawings and shop drawings for each assembly mark
  - single-part plate drawings and a drawing register
  - **CNC files:** one DSTV NC1 file per single part (plates with contour and holes, profiles with saw length), zipped with a part list. Peddinghaus, Voortman, Ficep, Kaltenbach and plasma-table software read them.
  - **plate nesting:** plates grouped by thickness and nested on stock sheets (default 2500 × 6300, with kerf and edge trim). Nesting drawings xx-NS-xx and the buy weight per thickness.
  - 3D model view
  - design report

### 2. Member designer (girders · columns · crane gantry)
Pick a model from the **model library**, then give its dimensions.

| Library | Models |
|---|---|
| Girders | Box girder (lacing on both faces), lattice girder, N-girder (Pratt), double-lacing (X) girder. You choose top and bottom chords (e.g. ISMB 200), length, depth, lacing spacing or angle, and single or double lacing angles. |
| Columns | Single rolled section; 2 channels **back-to-back** (laced or battened); 2 channels **face-to-face**; twin I-sections; 4-angle box. All built-up columns follow IS 800 cl 7.6 (lacing) and cl 7.7 (battens). |
| Crane gantry | EOT crane gantry girder: rolled I (ISMB/ISWB/NPB/WPB) + top channel. Stage-wise: wheel loads (IS 875-2 impact 25 / 10 / 5 %), absolute max BM for two moving wheels, compound section, biaxial bending with LTB, shear, web under wheel (cl 8.7.4), deflection L/750 & L/400 (Table 6), channel weld, **fatigue to IS 800 Section 13** (stress range from the wheel loads, detail categories for the welded top flange, rolled bottom flange and shear, cycles by crane class, γmft from Table 26). GA, calc and BOM sheets. |
| Trusses | Opens the truss in the Building designer (it is designed with its columns, wind and seismic loads). |

**Design checks:**
- **Stage-wise IS 800 design:**
  1. section properties and spacing
  2. slenderness (+5 % laced, +10 % battened)
  3. axial strength
  4. axial + bending
  5. chord or component between lacing/batten points
  6. lacing or battens
  7. welds
  8. tie plates
  9. base and cap plates
- **Automatic weld design:** balanced fillet welds for angle members (heel and toe run lengths), batten welds, and weld totals with electrode estimate.
- **Automatic gusset design:** plate outline from the weld zones, thickness from the Whitmore section, and the gusset-to-chord weld.

**Results and tools:**
- **CAD view:** pan, zoom, **measure** (snaps to nodes and corners), layer toggles, X/Y read-out in mm, and click a member to see its properties.
- **3D view.**
- **Drawings:**
  - girders: general arrangement (half elevation, plan, section A-A), **marking plan**, joint details and weld schedule, chord set-out with running dimensions, BOM, single parts
  - columns: **front elevation, side elevation, sections A-A (top), B-B (middle), C-C (bottom)**, stage-wise calculation sheet, details and BOM
- **Auto-size:** finds the lightest passing chords, components and lacing.

## Export
- **PDF:** vector, A3, one page per sheet, written directly by the app with selectable text.
- **DXF:** AutoCAD R12 with layers. AutoCAD, BricsCAD, ZWCAD, LibreCAD and DraftSight open it directly. If a `.dwg` is required, use **Save As → DWG** in AutoCAD or the free ODA File Converter. The DWG format is proprietary, so the app writes DXF, its open equivalent.
- **SVG:** drawings.
- **IFC4 BIM model (.ifc):** from the 3D modeller (3D view or drawings), the building (BOM or drawings tab) and the member designer (drawings). Tekla Structures, Revit, Navisworks, Solibri, Trimble Connect, BricsCAD BIM, ArchiCAD and free IFC viewers open it.
  - spatial structure: project → site → building → storeys (the model levels)
  - columns, beams, members (bracing, rods, purlins, girts, lacing), plates (base plates) and equipment (building element proxy)
  - real IFC profiles: I and built-up I, channel, angle, double angle (composite), CHS, SHS/RHS, rod, cold-formed C and Z; the crane rail as an outline
  - each element carries its piece mark, material (IS 2062 grade), `Pset_*Common` and an `ISSD_Design` property set with section, length, weight, utilisation and governing combination
  - GUIDs are derived from the project and member, so a re-export updates the same objects in a federated model
  - files are checked against the IFC4 schema; geometry is extruded solids (no bolt holes, cuts or welds)
- **CSV:** BOM, procurement list, bolt list and cutting plan.
- **Print:** the design report and drawings.

## Editable (associative) dimensions on drawings
In every drawing viewer, the dimensions that define the structure are underlined. Click one, type the new value in mm and press Enter. The model changes, the design is re-run, and **all** sheets, the BOM and the 3D model are regenerated with the new size. You stay on the same sheet.

| Drawings | Editable dimensions | What changes |
|---|---|---|
| Building (portal, PEB, truss) | span, eave height, ridge height / truss rise, bay spacing, overall length, gable-column spacing | span, eave height, roof slope (from the ridge or rise), bay spacing (the length follows: no. of bays × new bay), length, gable spacing |
| 3D modeller plans and elevations | grid spacing (X and Y), storey height between levels | moves the grid line or level, as Tekla does: everything beyond it shifts, members between the two lines stretch, and members before it stay |
| Lattice / box girder | span, depth, panel length | girder span, depth, panel spacing |
| Built-up column | length, overall width | column length, chord spacing S (set to manual) |
| Gantry girder | span | girder span |
| Bridge / gallery designer (cross-section) | W, D | bridge width and truss depth |

Values outside a sensible range are refused, with the reason shown in the edit box. Exported SVG, PDF and DXF files carry plain dimensions.

## Section handbook (SP 6 / IS 808)
The **📘 Sections** tab is a built-in steel table book:
- **362 sections in 19 series:** ISJB, ISLB, ISMB, ISWB, ISHB, ISJC, ISLC, ISMC, all IS 808 equal angles (20×20×3 … 200×200×25) and unequal angles (30×20×3 … 200×150×18), NPB / WPB (IS 12778), SHS / RHS (IS 4923), CHS (IS 1161), cold-formed Z / C (IS 811), double angles and round bars.
- **Properties (SP 6(1)):** mass, area, dimensions, Iz, Iy, Iu, Iv, r, Ze, Zp, centroid, tan α, It, Iw, painting area, and class for the chosen IS 2062 grade. Search, sort, CSV.
- **Capacity tables to IS 800:2007, in two methods:**
  - *Limit state* (factored): tension, shear, Mz and My, axial capacity vs KL 0.5–12 m about each axis (SP 6(3)), Mz vs unbraced length (LTB, Annex E), safe UDL vs span (SP 6(2)).
  - *Permissible stress* (IS 800:2007 Section 11): σat 0.6 fy, σac 0.6 fcd, σbc 0.66 / 0.6 fy, τ 0.4 fy.
- **PDF sheet** per section, plus the list of SP 6 parts and the changes from SP 6 / IS 800:1984 to IS 800:2007.
- All these sections are also in the member, modeller and SQL `section` libraries.

## Title block / company template
The **🏢 Title block** button stores your company name, logo initials, address, default client, drawn/checked/approved by, revision and a footer note. They are printed on every A3 sheet (building, member designer and modeller) in PDF, SVG, DXF and print.

## Validation pack
The **Codes** tab runs a validation pack every time the app starts: 15 textbook problems (cantilever, simply supported and fixed beams, propped cantilever, two-bar truss, 2D vs 3D portal sway, IS 800 buckling stress, moving-load moment) solved by the app and compared with closed-form answers.

## Project database (SQL)
The app has a built-in **SQLite 3** database (the SQLite engine compiled to WebAssembly, sql.js, MIT licence), so it works offline with nothing to install. The **🗄 Database (SQL)** tab (also the **🗄 Projects** button):
- **Save current project** stores the inputs of the building, member designer and 3D modeller, plus the results: members with utilisation, BOM lines, drawing register and stock.
- **Open / Delete** projects; every action is written to `audit_log`.
- **SQL console:** run any SQLite statement (Ctrl+Enter), with example queries: project summary, steel by profile, purchase list by section and length, plates by thickness, members over 90 % utilisation, drawing register, section library. Results export to CSV.
- **Export .sqlite / Open .sqlite:** the whole database is one standard file that opens in DB Browser for SQLite, DBeaver, the `sqlite3` command line, or Excel / Access through an SQLite ODBC driver.
- The database lives in the browser's IndexedDB on this PC. Nothing is uploaded. Projects from the older JSON list are imported automatically.

| Table / view | Contents |
|---|---|
| `project` | id, name, client, location, job no, system, created, modified, notes |
| `project_data` | full inputs per module (JSON), used to reopen a project exactly |
| `member` | project, module, mark, role, section, qty, length, utilisation, PASS/FAIL |
| `bom` | project, module, mark, description, profile, qty, length, width, kg each, kg total |
| `drawing` | drawing register (sheet no, title) |
| `stock` | steel stock available for the project |
| `section` | IS 808 / IS 12778 / IS 4923 / IS 811 section library (362 sections) |
| `setting` | company title block |
| `audit_log` | save / open / delete history |
| `v_project_summary`, `v_steel_by_profile` | ready-made views |

## Stock register (SQL)
Database → **📦 Stock register** keeps the yard stock in the SQL database (`stock_item`, `stock_txn`):
- Receive material with section, grade, length, width (plates), quantity, location, heat / test-certificate number, supplier and rate. CSV import and export.
- Stock on hand by section, with total metres, weight and value.
- **Cutting plan from stock** for a saved project: required pieces are cut first from the shortest stock bar that fits (best fit), and the rest is listed as material to buy. **Issue** writes the transactions, reduces stock and returns usable offcuts to stock.
- **Use this stock in Building design** ticks those sections, with their running metres, in the Building designer's steel-stock list.

## Cost estimate
Database → **💰 Cost estimate** prices a saved project from its BOM:
- Rate table (stored in SQL, editable): rolled / plate / hollow / cold-formed steel, HSFG and black bolts, wastage, fabrication, painting per m², erection, transport, roof and wall sheeting, foundation concrete / rebar / excavation, design, overhead, profit, contingency and GST.
- Choose which modules to include (building, member designer, modeller) and whether to include foundations.
- Shows basic value, total with GST, ₹ per kg and ₹ per m² floor. **Store** the estimate in SQL (`estimate`, `estimate_line`), or export a quotation PDF or a CSV.
- Default rates are indicative 2026 Indian market figures. Enter your own rates before quoting.

## Office server (multi-user)
To share one SQL database across the office:

```bash
node server/steel-server.js --token YourSecret
```

- It needs only Node.js, with no packages to install. It listens on port 8790 and keeps the data in `steel-data/`.
- Other PCs open `http://SERVER-IP:8790/`, or use their own copy of the HTML file. They enter the server address, a name and the token under Database → **🌐 Office server**.
- **Pull** fetches the shared database and **Push** sends your copy back. If a colleague pushed in between, the push is refused (version check) and you pull first; you can still choose to overwrite. **Check out** sets an advisory lock that the others can see.
- The server keeps the last 30 versions in `steel-data/history/`, and you can download any of them.
- It uses plain HTTP and is meant for a closed office LAN. Always set a token, and do not expose the port to the internet.

## Files
```
index.html                 UI shell            build.js        single-file builder
js/sections.js             IS 808 / IS 4923 / IS 811 sections, double angles, built-up I
js/loads.js                IS 875 (1–5), IS 1893      js/locations.js   town → Vb, seismic zone
js/analysis.js             2D frame/truss stiffness solver
js/design.js               IS 800 member checks
js/engine.js, peb.js, truss.js     building systems & optimisers
js/detailing.js            connections, marks, BOM, cutting plan
js/drawings.js             sheets, SVG/DXF writer       js/pdf.js   vector PDF writer
js/girder.js, girderdraw.js        box / lattice girders
js/column.js, columndraw.js        built-up columns (cl 7.6 / 7.7)
js/gantry.js, gantrydraw.js        crane gantry girder
js/analysis3d.js, modeller3d.js    3D space-frame solver and modeller analysis/design
js/validate.js             validation pack
js/handbook.js, handbookui.js      SP 6 / IS 808 section handbook
js/db.js                   SQLite project database      vendor/sql-wasm*.js   SQLite engine (sql.js, MIT)
js/dbui.js                 stock register, cost estimate, office-server screens
js/estimate.js             cost estimate rates & calculation
js/foundation.js           IS 456 pad footings + foundation / anchor-bolt drawing
js/nc.js                   DSTV NC1 writer, ZIP writer, plate nesting
js/ifc.js                  IFC4 (BIM) writer: profiles, property sets, building / modeller / member adapters
server/steel-server.js     office server (Node.js, no dependencies)
js/girderui.js             member designer workspace    js/modeller.js, modellerui.js  3D structure modeller    js/view3d.js   3D viewer
js/app.js, js/codes.js     building UI, codes reference
js/ui.js                   Smart UI: search palette, section picker / card / compare, BU builder, start screen, shortcuts
```
The engines also run in Node, for example `require('./js/girder.js').run({...})`.

## Limitations
- Building designer: first-order linear analysis, sway covered through effective lengths. The 3D modeller adds P-Δ amplification.
- Crane loads in the frame use typical crane weights and one crane per bay; longitudinal surge goes to the bracing and is not checked. The column bracket itself is not detailed.
- Foundations are isolated pad footings only (no combined footings, piles or rafts). They assume uniform soil and a bearing capacity from your soil report.
- 3D modeller crane runways: the rails sit on the column centre line (no bracket eccentricity moment), one crane per runway, and longitudinal braking goes into the runway girders and bracing without a separate surge girder design.
- IFC export is an analytical-level BIM: straight extruded members on their work lines (bridges use their physical offsets), no end cuts, copes, bolts, welds or connection plates other than base plates.
- Editable dimensions cover the main geometry only. Derived values (base-plate sizes, purlin / girt positions, section depths) come from the design and are changed through the inputs or sections.
- Bridges and galleries:
  - static design only: no footbridge vibration / dynamic check and no fatigue check of the deck
  - the gallery wind is a simplified force coefficient on the clad face
  - bearings on a skew bridge are released along the nearest global axis
  - camber is reported, not built into the geometry
  - joints and gussets are not detailed
- DSTV files for rolled profiles carry the saw length only. Bolt holes in profiles are not modelled.
- The office server shares the whole database file (pull / push). It does not merge two people's edits row by row.
- Cost-estimate rates are indicative.
- Section properties come from IS 808 tables where available. All others are computed from nominal dimensions.
- Cold-formed members are checked on their gross elastic properties.
- Wind speed and seismic zone presets are indicative.
- **This is a design aid. All output must be checked and signed by a qualified structural engineer.**
