# Construction Suite – platform

A modular construction / EPC project-management platform, inspired by how
**Primavera P6**, **Smart 3D (SP3D)**, **AVEVA E3D**, **SAP** and **Microsoft 365**
organise project data. It is built one module at a time:

| # | Module | Status |
|---|--------|--------|
| 1 | **Project setup & hierarchy (PBS)** | ✅ this release |
| 2 | WBS & activities (P6-style) linked to hierarchy nodes | planned |
| 3 | Schedule: CPM, calendars, baselines | planned |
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
│   │   └── Hierarchy/                     nodes, node types, templates, disciplines, catalogue
│   ├── ConstructionSuite.Infrastructure/  EF Core DbContext, seeding, services
│   └── ConstructionSuite.Api/             REST endpoints, Swagger, sample requests (.http)
├── tests/ConstructionSuite.Tests/         35 tests (service + HTTP), SQLite or PostgreSQL
├── database/postgres-schema.sql           generated DDL
└── docs/01-project-module.md              data-structure design (read this)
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

Errors come back as RFC 7807 problem details: **400** when a rule is broken
(e.g. *"Template SP3D does not allow FLOOR under PLANT (allowed: AREA)"*),
**404** when something is not found, and **409** for duplicate codes or deleting a
branch without `recursive=true`.
