# Module 1 – Project setup & hierarchy: data structure

## 1. What the module stores

```mermaid
erDiagram
    PROJECT ||--o{ HIERARCHY_NODE : "has (one root + tree)"
    PROJECT }o--|| HIERARCHY_TEMPLATE : "follows"
    HIERARCHY_TEMPLATE ||--o{ HIERARCHY_RULE : "parent type may contain child type"
    HIERARCHY_RULE }o--|| NODE_TYPE : "parent / child"
    HIERARCHY_NODE }o--|| NODE_TYPE : "is a"
    HIERARCHY_NODE }o--o| DISCIPLINE : "belongs to"
    HIERARCHY_NODE |o--o{ HIERARCHY_NODE : "parent of"

    PROJECT {
        uuid id PK
        string code UK "PRJ-2026-001"
        string name
        enum type "IndustrialPlant, OilAndGas, PowerPlant, Building, Infrastructure"
        enum status "Planning, Active, OnHold, Completed, Closed"
        string client_contractor_consultant
        string location_city_state_country
        double location_latitude_longitude
        decimal coordinates_origin_easting_northing_elevation
        decimal coordinates_true_north_rotation_deg
        string measurement_units "m, m², m³, t, INR"
        decimal plot_area
        decimal built_up_area
        date planned_start_finish
        string hierarchy_template_code FK
    }
    HIERARCHY_NODE {
        uuid id PK
        uuid project_id FK
        uuid parent_id FK "null = root"
        string node_type_code FK
        string code "unique among siblings"
        string name
        string discipline_code FK
        string path UK "/RFY-2026/A100/U110/EQP"
        int depth
        int sort_order
        decimal elevation "floors: FFL"
        decimal height "floors: floor-to-floor"
        decimal area
        json attributes "tag no, design data..."
    }
    NODE_TYPE {
        string code PK "PLANT, AREA, UNIT, SITE, ZONE, FLOOR, EQUIPMENT..."
        enum category "Container, DisciplineGroup, Item"
        bool is_level
        bool requires_discipline
    }
    HIERARCHY_TEMPLATE {
        string code PK "SP3D, E3D, BUILDING, INFRA, custom"
        string root_node_type_code FK
        bool is_system
    }
    DISCIPLINE {
        string code PK "CIV, STR, EQP, PIP, ELE, INS..."
        string name
        string color
    }
```

### Project
The master record. Everything later (WBS, schedule, cost, documents, DPR) hangs
off `project.id`.

* **Name, code, type, status, parties**: client, contractor, PMC/consultant, contract no.
* **Place**: postal address plus latitude/longitude for maps.
* **Coordinates**: the plant origin (Easting / Northing / Elevation) and the
  plant-north rotation, as set up in SP3D and E3D. Later 3D or GIS positions are
  relative to this origin.
* **Units**: Metric or Imperial, with length, area, volume, mass and currency
  symbols. All quantities in the project use these units.
* **Area**: plot area and built-up area, in the project's area unit.
  Individual nodes (floors, areas) can carry their own `area` too.
* **Dates**: planned start and finish. Module 2 adds the data date and baselines.

> "Unit" means two different things in this domain. *Measurement units* are
> project settings. A *process unit* (SP3D "Unit 110 – Crude Distillation") is a
> node in the hierarchy (`UNIT` node type).

### Hierarchy: one generic tree, rules from a template
SP3D, E3D and building projects break the work down differently, but the data
shape is always the same: a tree of typed nodes. So there is **one table**
(`hierarchy_node`), and a **template** decides which node types may sit under
which.

* `parent_id` (adjacency list): simple to insert and move.
* `path` (materialised path, e.g. `/RFY-2026/A100/U110`): reads a whole branch
  with one indexed `path LIKE '/RFY-2026/A100/%'`, gives human-readable full
  names (like SP3D / E3D full names), and is unique per project.
* `depth` and `sort_order` hold the level and the order among siblings (as the user arranged them).
* Moving or renaming a node rewrites the paths of its whole branch in one transaction.

**Node categories**

| Category | Purpose | Node types |
|---|---|---|
| Container | Where or which system | PLANT, AREA, UNIT, SYSTEM · WORLD, SITE, ZONE · CAMPUS, BUILDING, FLOOR, SECTOR, ROOM · ROUTE, SECTION |
| DisciplineGroup | Splits a container by discipline | DISCIPLINE (must name a discipline) |
| Item | A physical deliverable | EQUIPMENT, PIPELINE, STRUCTURE, FOUNDATION, CIVIL_WORK, CABLEWAY, HVAC_DUCT |

**Disciplines:** ARC Architectural · CIV Civil · STR Structural · EQP Equipment/Mechanical ·
PIP Piping · ELE Electrical · INS Instrumentation · HVAC · PLB Plumbing & Drainage ·
FPS Fire Protection · TEL Telecom.
A node with no discipline of its own **inherits** it from its parent, so a pump
under a `DISCIPLINE (EQP)` group is an EQP item. Changing the group's discipline updates the inherited items.

## 2. The built-in templates

Five templates ship: SP3D, E3D, Building, Infrastructure, and Structural steel (STEEL, see [02-structural-steel-sp6.md](02-structural-steel-sp6.md)).

**SP3D style**, the default for industrial plants and power plants:
```
PLANT  RFY-2026  Panipat Refinery Expansion
└─ AREA  A100  Process Area                     (areas may nest)
   └─ UNIT  U110  Crude Distillation Unit
      ├─ SYSTEM  CW  Cooling water               (systems may nest)
      ├─ DISCIPLINE  CIV  →  FOUNDATION F-101
      ├─ DISCIPLINE  STR  →  STRUCTURE PR-01 (Pipe rack) → STRUCTURE (sub-frames)
      ├─ DISCIPLINE  EQP  →  EQUIPMENT C-101
      ├─ DISCIPLINE  PIP  →  PIPELINE 110-P-1001
      └─ BUILDING  SUB-1  Substation
         └─ FLOOR  GF / L01 …  →  DISCIPLINE ELE  →  CABLEWAY …
```

**E3D / PDMS style**, the default for oil & gas. Each zone is for one discipline:
```
WORLD  OFF-1
└─ SITE  SITE-TOPSIDE
   ├─ ZONE  ZONE-STR-MD  (STR)  →  STRUCTURE …
   ├─ ZONE  ZONE-EQP-MD  (EQP)  →  EQUIPMENT V-1001
   └─ ZONE  ZONE-PIP-MD  (PIP)  →  PIPELINE …
```

**Building**, the default for buildings ("floor or civil"):
```
CAMPUS  TWR-A  Green Heights
├─ DISCIPLINE  CIV  →  CIVIL_WORK  (roads, drains, boundary wall)
└─ BUILDING  T1  Tower 1
   ├─ DISCIPLINE  STR  →  FOUNDATION  Raft
   ├─ FLOOR  B2  -7.20   ├─ FLOOR  GF  ±0.00   ├─ FLOOR L01 +4.50 … ├─ FLOOR TER
   │   └─ SECTOR  P1 (pour zone, grid A–D)  →  DISCIPLINE CIV/STR/ELE/PLB …
   └─ …
```
`POST …/nodes/{building}/floors` generates B*n* … B1, GF, L01 … L*nn* and TER in one call.
Elevations are worked out from the basement, ground and typical floor heights, and the
call can also add discipline groups under every floor.

**Infrastructure**, for roads, rail, metro and pipelines:
```
ROUTE  NH-48
└─ SECTION  CH-0-10  (Ch 0+000 – 10+000)  →  SECTION … →  DISCIPLINE  STR  →  STRUCTURE  (bridge, culvert)
```

**Custom templates:** `POST /api/hierarchy-templates` with a root type and a list of
`parent → child` rules, e.g. *Site › Shed › Sector › Discipline*.

## 3. Rules the service enforces

1. A new project gets a root node automatically: its type is the template root and its code is the project code.
2. A child is accepted only if the template has a `parent type → child type` rule.
   The error lists what is allowed, and `GET …/allowed-children` gives UIs the same list.
3. Codes use letters, digits, `- _ .` only, are stored in upper case, and are unique among siblings.
4. ZONE and DISCIPLINE nodes must have a discipline. Other nodes inherit it.
5. A node cannot be moved under itself or its own descendants. The root cannot be moved or deleted.
6. Deleting a node that has children needs `recursive=true`.
7. Changing the project code re-paths the whole tree.
8. A batch (starting tree, import, floor generation) is all-or-nothing.

## 4. How later modules plug in
* **WBS / activities (Module 2)** reference `hierarchy_node.id`. One activity, such as
  "Cast L03 slab", points at the `FLOOR L03 / DISCIPLINE STR` node, and progress
  rolls up through `path`.
* **BOQ / cost** quantities attach to item and discipline nodes.
* **DPR app**: its "location (block / floor / grid)" field becomes a pick from this tree.
* **3D model import**: SP3D/E3D exports map one-to-one onto these node types (Plant/Area/Unit, Site/Zone).
