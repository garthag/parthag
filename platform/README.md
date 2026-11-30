# Construction Suite – platform

A modular construction / EPC project-management platform, inspired by how
**Primavera P6**, **Smart 3D (SP3D)**, **AVEVA E3D**, **SAP** and **Microsoft 365**
organise project data. It is built one module at a time:

| # | Module | Status |
|---|--------|--------|
| 1 | **Project setup & hierarchy (PBS)** | ✅ done |
| 1a | **Structural steel to SP 6(1)–6(6)**: section library, members, steel take-off | ✅ done |
| 2 | **WBS, activities and CPM scheduling (P6-style)**: calendars, links, progress, fragnets, Gantt | ✅ done |
| 3 | Baselines, schedule comparison, resources and S-curves | planned |
| 4 | BOQ / quantities & cost (SAP-style cost codes) | planned |
| 5 | Progress & DPR, fed by the Site DPR mobile app in this repo | planned |
| 6 | Documents & drawings register | planned |
| 7 | Procurement & material tracking | planned |
| 8 | Analytics & reports (Python) | planned |

**Stack:** C# / .NET 8 (ASP.NET Core minimal API, EF Core) · PostgreSQL in
production, SQLite for zero-setup local use · xUnit tests. Python is reserved
for analytics and reporting later, where its data libraries help most.

```
platform/
├── ConstructionSuite.sln
├── src/
│   ├── ConstructionSuite.Domain/          entities and rules, no dependencies
│   │   ├── Projects/                      Project, location, coordinates, units
│   │   ├── Hierarchy/                     nodes, node types, templates, disciplines, catalogue
│   │   ├── Structural/                    SP 6 references, member roles, steel sections, members
│   │   └── Scheduling/                    calendars, WBS, activities, relationships, CPM scheduler
│   ├── ConstructionSuite.Infrastructure/  EF Core DbContext, seeding, services
│   └── ConstructionSuite.Api/             REST endpoints, Swagger, sample requests (.http)
├── tests/ConstructionSuite.Tests/         86 tests (service + HTTP + CPM), SQLite or PostgreSQL
├── database/postgres-schema.sql           generated DDL
├── docs/01-project-module.md              data-structure design (read this)
├── docs/02-structural-steel-sp6.md        structural steel: SP 6 parts, sections, take-off
├── docs/03-planning-wbs-cpm.md            WBS, activities and CPM scheduling
└── docs/preview/project-explorer.html     clickable browser preview with sample data (open the file directly)
```

## Run it

Install the [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0), then from `platform/`:

```bash
dotnet run --project src/ConstructionSuite.Api
```

Open <http://localhost:5094/swagger>. A SQLite file `constructionsuite.db` is
created with the catalogue (templates, node types, disciplines) on first start.
`src/ConstructionSuite.Api/ConstructionSuite.Api.http` has ready-made requests:
a refinery (SP3D), a 12-storey tower with generated floors, an offshore
platform (E3D) and a custom template.

To use PostgreSQL, set the provider and connection string (or edit `appsettings.json`):

```bash
Database__Provider=Postgres ConnectionStrings__Default="Host=localhost;Database=constructionsuite;Username=cs;Password=cs" dotnet run --project src/ConstructionSuite.Api
```

## Test

```bash
dotnet test
```

Against a real PostgreSQL server (each test makes and drops its own database):

```bash
CS_TEST_POSTGRES="Host=localhost;Username=cs;Password=cs" dotnet test
```

Regenerate the SQL schema after model changes:

```bash
dotnet run --project src/ConstructionSuite.Api -- --export-sql postgres > database/postgres-schema.sql
```

## API at a glance

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/hierarchy-templates` · `/api/node-types` · `/api/disciplines` | Catalogue |
| POST / DELETE | `/api/hierarchy-templates` | Add / remove a company template |
| GET / POST | `/api/projects` | List (search, status) / create (with optional starting tree) |
| GET / PUT / DELETE | `/api/projects/{id}` | Read / update (code change re-paths the tree) / delete |
| GET | `/api/projects/{id}/tree` | Whole hierarchy, nested |
| GET | `/api/projects/{id}/nodes?under=&type=&discipline=&q=` | Flat search |
| POST | `/api/projects/{id}/nodes` | Add one node |
| POST | `/api/projects/{id}/nodes/{nodeId}/import` | Add a nested branch |
| POST | `/api/projects/{id}/nodes/{nodeId}/floors` | Generate floors with elevations |
| GET | `/api/projects/{id}/nodes/{nodeId}/allowed-children` | What the "Add" menu should offer |
| PUT | `/api/projects/{id}/nodes/{nodeId}` | Rename, re-code, change discipline, levels, attributes |
| POST | `/api/projects/{id}/nodes/{nodeId}/move` | Move to a new parent / position |
| DELETE | `/api/projects/{id}/nodes/{nodeId}?recursive=true` | Delete a node or branch |

**Structural steel (SP 6)**

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/design-references` | SP 6(1) … SP 6(6) and what each covers |
| GET | `/api/member-categories` | Column, beam, plate girder, bracing, purlin, tubular, portal, each with its SP 6 part |
| GET / POST | `/api/steel-sections?series=&shape=&reference=` | Section library / add a plate girder, tube, angle or cold-formed section from dimensions |
| GET | `/api/projects/{id}/members?under=` | Member schedule |
| GET / PUT | `/api/projects/{id}/nodes/{nodeId}/member` | Section, grade, length and quantity of a MEMBER node |
| GET | `/api/projects/{id}/steel-takeoff?under=` | Tonnage by SP 6 part, role, section, grade and structure |
| POST | `/api/samples/steel-project` | Sample warehouse shed and pipe rack (about 93 t) |

**Planning (P6-style)**: all under `/api/projects/{id}`

| Method | Route | Purpose |
|---|---|---|
| GET / POST | `/calendars` | Global 6-DAY / 5-DAY / 7-DAY calendars and project calendars with holidays |
| GET / PUT | `/schedule-settings` | Data date, default calendar, must-finish-by, critical threshold, activity ID numbering |
| GET / POST | `/wbs` | WBS tree with rolled-up dates and % / add an element |
| POST | `/wbs/generate` | WBS from the hierarchy, optionally under phases (ENG / PRC / CON) |
| PUT / DELETE | `/wbs/{wbsId}` | Rename / delete (with `recursive=true` for a branch with activities) |
| GET / POST | `/activities?wbs=&critical=` | List / add (ID generated A1000, A1010…; predecessors inline) |
| PUT / DELETE | `/activities/{id}` | Edit / delete |
| POST | `/activities/{id}/progress` | Actual start / finish, remaining duration |
| POST | `/activities/fragnet` | Repeat a chain for every node of a type (e.g. a floor cycle) |
| GET / POST / DELETE | `/relationships` | FS / SS / FF / SF links with lag; loops refused |
| POST | `/schedule` | Run CPM (F9) |
| GET | `/gantt` | WBS bands, activities and links in P6 layout |

`POST /api/samples/steel-project` now also builds an engineering → procurement → fabrication → erection schedule with progress,
and `POST /api/samples/tower-project` creates a G+12 tower with a floor-cycle schedule.

Errors come back as RFC 7807 problem details: **400** when a rule is broken
(e.g. *"Template SP3D does not allow FLOOR under PLANT (allowed: AREA)"*),
**404** when something is not found, and **409** for duplicate codes or deleting a
branch without `recursive=true`.
