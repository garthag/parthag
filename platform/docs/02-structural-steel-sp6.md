# Module 1a: Structural steel to SP 6(1)–6(6)

Structural projects are broken down in the same hierarchy as everything else.
Steel details sit on `MEMBER` nodes, and the section library and member roles
point to the part of the BIS **SP 6 Handbook for Structural Engineers** that governs them.

## SP 6 parts and how they are used

| Part | Title | Used in the app for |
|---|---|---|
| SP 6(1) | Structural steel sections | The section library: ISMB, ISHB, ISMC, ISA (rolled) |
| SP 6(2) | Steel beams and plate girders | Roles **Beam** and **Plate girder**; built-up `PG` sections |
| SP 6(3) | Steel columns and struts | Roles **Column** and **Bracing / strut / tie** |
| SP 6(4) | Cold-formed light gauge steel members | Role **Purlin / girt**; `LC` lipped channels |
| SP 6(5) | Use of steel tubes in structures | Role **Tubular member**; `CHS` tubes |
| SP 6(6) | Plastic theory in design of steel structures | Role **Portal frame** (plastic design of sheds) |

Each member therefore has two references:
* its **design reference** comes from its role (e.g. a portal rafter is SP 6(6));
* its **section reference** comes from its section (e.g. ISMB 450 is SP 6(1)).

The take-off groups tonnage by both.

## Hierarchy: the STEEL template

```
CAMPUS  SHED-01  Warehouse Shed & Pipe Rack            (project root)
├─ STEEL_STRUCTURE  WH-1  Warehouse 30 m × 60 m
│  ├─ MEMBER_GROUP  PF   Portal frames      → MEMBER PF-COL  ISMB 500 × 9 m × 22  (PORTAL, SP 6(6))
│  ├─ MEMBER_GROUP  CG   Crane girders      → MEMBER CG-1    PG 700x300x10x20     (PLATE_GIRDER, SP 6(2))
│  ├─ MEMBER_GROUP  PUR  Roof purlins       → MEMBER PUR-1   LC 200x75x20x2.5     (PURLIN, SP 6(4))
│  └─ MEMBER_GROUP  BR   Bracing            → MEMBER RB-1    ISA 75x75x8          (BRACING, SP 6(3))
└─ STEEL_STRUCTURE  PR-01  Pipe rack
   ├─ MEMBER_GROUP  COL  → MEMBER PR-C  ISHB 250
   └─ FLOOR  EL7500 (+7.500) → MEMBER_GROUP WW → MEMBER WW-1  CHS 88.9x4.05  (TUBULAR, SP 6(5))
```

Rules: CAMPUS › STEEL_STRUCTURE › (STEEL_STRUCTURE | FLOOR | MEMBER_GROUP);
FLOOR › MEMBER_GROUP; MEMBER_GROUP › (MEMBER_GROUP | MEMBER).
The SP3D, E3D, Building and Infrastructure templates also allow
`STRUCTURE › MEMBER_GROUP › MEMBER`, so a pipe rack inside a refinery can carry members too.
On start-up, the seeder adds any new rules to existing databases.

## Data

```mermaid
erDiagram
    HIERARCHY_NODE ||--o| STRUCTURAL_MEMBER : "MEMBER node has"
    STRUCTURAL_MEMBER }o--|| MEMBER_CATEGORY : "role"
    STRUCTURAL_MEMBER }o--|| STEEL_SECTION : "section"
    MEMBER_CATEGORY }o--|| DESIGN_REFERENCE : "designed to"
    STEEL_SECTION }o--|| DESIGN_REFERENCE : "tabulated in"

    STRUCTURAL_MEMBER {
        uuid node_id PK "= hierarchy_node.id"
        string category_code FK
        string section_designation FK
        string grade "IS 2062 E250 … E450"
        decimal length_m
        int quantity
    }
    STEEL_SECTION {
        string designation PK "ISMB 300"
        string series "ISMB, ISHB, ISMC, ISA, CHS, LC, PG"
        enum shape
        decimal depth_width_tw_tf_lip "mm"
        decimal area_cm2
        decimal mass_kg_per_m
        bool is_standard
    }
```

**Weight (t) = kg/m × length (m) × quantity ÷ 1000.**

## Section library
* **Rolled (SP 6(1) tables):** ISMB 100–600, ISHB 150–450, ISMC 75–400. A test checks that
  every mass equals area × 0.785 (steel at 7850 kg/m³) within 1.5 %, to catch typing errors.
* **Computed from dimensions** (root radii ignored, so slightly below rolled-table values):
  equal angles ISA, tubes CHS (SP 6(5)), cold-formed lipped channels LC (SP 6(4)), and
  built-up plate girders PG (SP 6(2)). Users add their own with `POST /api/steel-sections`.
* Check values against the current BIS tables before issuing drawings or BOQs.

## Rules
* Steel details are only allowed on `MEMBER` nodes.
* Plate girders must use a `BuiltUpI` section, tubular members a `Chs` and purlins/girts a `LippedChannel`.
* The grade must be an IS 2062 grade (E250, E275, E300, E350, E410, E450).
* Length must be more than 0 and up to 200 m, and quantity at least 1.
* Deleting a node deletes the member details under it.
