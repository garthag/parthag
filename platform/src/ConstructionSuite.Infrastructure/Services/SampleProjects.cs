using ConstructionSuite.Domain.Common;
using ConstructionSuite.Domain.Projects;
using ConstructionSuite.Domain.Scheduling;
using ConstructionSuite.Domain.Structural;
using ConstructionSuite.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace ConstructionSuite.Infrastructure.Services;

/// <summary>Ready-made demo projects for trying the platform.</summary>
public class SampleProjects(AppDbContext db, ProjectService projects, HierarchyService hierarchy, PlanningService planning)
{
    public const string CraneGirder = "PG 700x300x10x20";

    /// <summary>
    /// A structural-steel project that touches every SP 6 part:
    /// a 30 m × 60 m portal-frame warehouse (plastic design, SP 6(6)) with cold-formed
    /// purlins and girts (SP 6(4)), angle bracing (SP 6(3)) and plate crane girders (SP 6(2)),
    /// plus a two-tier pipe rack with ISHB columns, ISMB/ISMC beams and a tubular walkway (SP 6(5)).
    /// All sections come from the SP 6(1) library.
    /// </summary>
    public async Task<ProjectDto> CreateSteelProjectAsync(string? code, CancellationToken ct = default)
    {
        if (!await db.SteelSections.AnyAsync(s => s.Designation == CraneGirder, ct))
        {
            db.SteelSections.Add(SteelSection.FromGeometry(SectionShape.BuiltUpI, 700, 300, 10, 20));
            await db.SaveChangesAsync(ct);
        }

        static NodeTreeInput M(string code, string name, string category, string section, decimal length, int qty,
            string grade = "E250", string? remarks = null) =>
            new("MEMBER", code, name, Member: new MemberInput(category, section, length, qty, grade, remarks));
        static NodeTreeInput G(string code, string name, params NodeTreeInput[] members) =>
            new("MEMBER_GROUP", code, name, Children: [.. members]);

        var rafter = Math.Round(15m / (decimal)Math.Cos(Math.Atan(0.1)), 3); // 15 m half-span at 1:10 slope
        var shed = new NodeTreeInput("STEEL_STRUCTURE", "WH-1", "Warehouse 30 m × 60 m, 11 portal frames @ 6 m",
            Attributes: new() { ["span"] = "30 m", ["length"] = "60 m", ["eaveHeight"] = "9 m", ["roofSlope"] = "1:10" },
            Children:
            [
                G("PF", "Portal frames (plastic design)",
                    M("PF-COL", "Portal column", "PORTAL", "ISMB 500", 9.0m, 22, "E350"),
                    M("PF-RAF", "Portal rafter", "PORTAL", "ISMB 450", rafter, 22, "E350")),
                G("GC", "Gable end columns", M("GC-1", "Gable column", "COLUMN", "ISMB 300", 10.0m, 8)),
                G("CG", "Crane girders (10 t EOT)", M("CG-1", "Crane girder", "PLATE_GIRDER", CraneGirder, 6.0m, 20, "E350")),
                G("PUR", "Roof purlins", M("PUR-1", "Roof purlin", "PURLIN", "LC 200x75x20x2.5", 6.0m, 220, remarks: "22 lines × 10 bays")),
                G("GRT", "Side girts", M("GRT-1", "Side girt", "PURLIN", "LC 150x60x20x2.0", 6.0m, 100, remarks: "2 sides × 5 lines × 10 bays")),
                G("BR", "Bracing",
                    M("RB-1", "Roof X-bracing", "BRACING", "ISA 75x75x8", 9.605m, 16),
                    M("WB-1", "Wall X-bracing", "BRACING", "ISA 90x90x8", 10.817m, 8)),
            ]);

        var rack = new NodeTreeInput("STEEL_STRUCTURE", "PR-01", "Pipe rack, 8 bents @ 6 m, 6 m wide",
            Children:
            [
                G("COL", "Rack columns", M("PR-C", "Bent column", "COLUMN", "ISHB 250", 8.0m, 16)),
                new("FLOOR", "EL5000", "Tier 1, EL +5.000", Elevation: 5.0m, Children:
                [
                    G("BM", "Tier 1 beams",
                        M("T1-TB", "Transverse beam", "BEAM", "ISMB 300", 6.0m, 8),
                        M("T1-LB", "Longitudinal beam", "BEAM", "ISMC 200", 6.0m, 14)),
                ]),
                new("FLOOR", "EL7500", "Tier 2, EL +7.500", Elevation: 7.5m, Children:
                [
                    G("BM", "Tier 2 beams",
                        M("T2-TB", "Transverse beam", "BEAM", "ISMB 300", 6.0m, 8),
                        M("T2-LB", "Longitudinal beam", "BEAM", "ISMC 200", 6.0m, 14)),
                    G("WW", "Tubular walkway frame", M("WW-1", "Walkway chord", "TUBULAR", "CHS 88.9x4.05", 6.0m, 14)),
                ]),
                G("BR", "Rack bracing", M("PR-B", "Vertical bracing", "BRACING", "ISA 75x75x6", 7.81m, 8)),
            ]);

        var project = await projects.CreateAsync(new CreateProjectRequest(
            Code: code ?? "SHED-01",
            Name: "Warehouse Shed & Pipe Rack, Dahej",
            Type: ProjectType.StructuralSteel,
            Description: "Sample structural steel project referencing BIS SP 6(1) to SP 6(6).",
            ClientName: "Sample Chemicals Ltd",
            ContractorName: "Sample Steel Fabricators",
            Location: new LocationDto(City: "Dahej", State: "Gujarat", Country: "India", Latitude: 21.70, Longitude: 72.58),
            Measurement: new MeasurementDto(UnitSystem.Metric, Currency: "INR"),
            PlotArea: 12000, BuiltUpArea: 1800 + 336,
            PlannedStart: new DateOnly(2027, 3, 1), PlannedFinish: new DateOnly(2027, 12, 31),
            Hierarchy: [shed, rack]), ct);
        await AddSteelScheduleAsync(project, ct);
        return project;
    }

    /// <summary>
    /// Engineering → procurement → fabrication → erection for the shed and pipe rack,
    /// with the data date one month in and some progress recorded.
    /// </summary>
    private async Task AddSteelScheduleAsync(ProjectDto p, CancellationToken ct)
    {
        var id = p.Id;
        await planning.UpdateSettingsAsync(id, new UpdateScheduleSettingsRequest(new DateOnly(2027, 3, 1)), ct);
        await planning.GenerateWbsAsync(id, new GenerateWbsRequest(["STEEL_STRUCTURE"],
        [
            new("ENG", "Engineering"), new("PRC", "Procurement"),
            new("FAB", "Fabrication", MirrorHierarchy: true), new("ERC", "Erection", MirrorHierarchy: true),
        ]), ct);
        var wbs = (await db.Wbs.AsNoTracking().Where(w => w.ProjectId == id).ToListAsync(ct)).ToDictionary(w => w.Path, w => w.Id);
        var c = p.Code;
        var nodes = await db.Nodes.AsNoTracking().Where(n => n.ProjectId == id && n.NodeTypeCode == "STEEL_STRUCTURE")
            .ToDictionaryAsync(n => n.Code, n => n.Id, ct);

        async Task<string> Add(string wbsPath, string name, int days, string? disc = null, string? node = null,
            ActivityType type = ActivityType.TaskDependent, ConstraintType con = ConstraintType.None, DateOnly? conDate = null,
            params LinkInput[] preds) =>
            (await planning.AddActivityAsync(id, new CreateActivityRequest(wbs[$"{c}.{wbsPath}"], name, days, Type: type,
                Constraint: con, ConstraintDate: conDate, DisciplineCode: disc, HierarchyNodeId: node is null ? null : nodes[node],
                Predecessors: [.. preds]), ct)).Code;
        static LinkInput FS(string a, int lag = 0) => new(a, RelationshipType.FS, lag);
        static LinkInput SS(string a, int lag = 0) => new(a, RelationshipType.SS, lag);
        static LinkInput FF(string a, int lag = 0) => new(a, RelationshipType.FF, lag);

        var ntp = await Add("ENG", "Notice to proceed", 0, type: ActivityType.StartMilestone);
        var basis = await Add("ENG", "Design basis, loads and wind data (IS 875)", 5, "STR", preds: FS(ntp));
        var whDesign = await Add("ENG", "WH-1 portal frame design (SP 6(6) plastic method)", 15, "STR", "WH-1", preds: FS(basis));
        var prDesign = await Add("ENG", "PR-01 pipe rack design", 10, "STR", "PR-01", preds: SS(whDesign, 5));
        var whDwg = await Add("ENG", "WH-1 fabrication drawings and BOM", 12, "STR", "WH-1", preds: FS(whDesign));
        var prDwg = await Add("ENG", "PR-01 fabrication drawings and BOM", 8, "STR", "PR-01", preds: FS(prDesign));

        var rolled = await Add("PRC", "Rolled sections (ISMB / ISHB / ISMC / ISA) from mill", 20, "STR", preds: SS(whDesign, 10));
        var plates = await Add("PRC", "Plates for crane girders (IS 2062 E350)", 15, "STR", preds: FS(whDesign));
        var cold = await Add("PRC", "Cold-formed purlins, girts and sheeting", 15, "STR", preds: FS(whDwg));
        var bolts = await Add("PRC", "HSFG bolts and anchor bolts", 10, "STR", preds: FS(basis));

        var fFrames = await Add("FAB.WH-1", "Fabricate portal columns and rafters", 20, "STR", "WH-1", preds: [FS(whDwg), FS(rolled)]);
        var fGirders = await Add("FAB.WH-1", "Fabricate crane girders (plate girders)", 12, "STR", "WH-1", preds: [FS(plates), SS(fFrames, 5)]);
        var fSecondary = await Add("FAB.WH-1", "Fabricate bracing and gable columns", 8, "STR", "WH-1", preds: FF(fFrames));
        var fRack = await Add("FAB.PR-01", "Fabricate pipe rack bents and beams", 15, "STR", "PR-01", preds: [FS(prDwg), FS(rolled)]);
        var paint = await Add("FAB", "Shot blasting and primer painting", 25, "STR", preds: [SS(fFrames, 5), FF(fRack, 3)]);

        var civil = await Add("ERC", "Foundations handed over by civil", 0, "CIV", type: ActivityType.StartMilestone,
            con: ConstraintType.StartOnOrAfter, conDate: new DateOnly(2027, 6, 1));
        var eCols = await Add("ERC.WH-1", "Erect portal columns and gable columns", 10, "STR", "WH-1",
            preds: [FS(civil), FS(fFrames, 3), FS(bolts)]);
        var eRafters = await Add("ERC.WH-1", "Erect rafters and roof bracing", 12, "STR", "WH-1", preds: [SS(eCols, 4), FS(fSecondary)]);
        var eGirders = await Add("ERC.WH-1", "Erect crane girders", 6, "STR", "WH-1", preds: [FS(eRafters), FS(fGirders)]);
        var eSheeting = await Add("ERC.WH-1", "Purlins, girts and roof / wall sheeting", 18, "STR", "WH-1", preds: [SS(eRafters, 6), FS(cold)]);
        var align = await Add("ERC.WH-1", "Alignment, grouting and bolt tightening", 5, "STR", "WH-1", preds: [FF(eGirders, 2), FS(eSheeting, -3)]);
        var eRack = await Add("ERC.PR-01", "Erect pipe rack", 12, "STR", "PR-01", preds: [FS(civil), FS(fRack, 5)]);
        var touch = await Add("ERC", "Final touch-up painting and inspection", 6, "STR", preds: [FS(align), FS(eRack), FS(paint)]);
        await Add("ERC", "Structure handed over for equipment and piping", 0, type: ActivityType.FinishMilestone, preds: FS(touch));

        // Progress as of 1 April 2027
        await planning.UpdateSettingsAsync(id, new UpdateScheduleSettingsRequest(new DateOnly(2027, 4, 1)), ct);
        var acts = await db.Activities.AsNoTracking().Where(a => a.ProjectId == id).ToDictionaryAsync(a => a.Code, a => a.Id, ct);
        await planning.UpdateProgressAsync(id, acts[ntp], new ProgressRequest(new DateOnly(2027, 3, 1), new DateOnly(2027, 3, 1)), ct);
        await planning.UpdateProgressAsync(id, acts[basis], new ProgressRequest(new DateOnly(2027, 3, 1), new DateOnly(2027, 3, 6)), ct);
        await planning.UpdateProgressAsync(id, acts[bolts], new ProgressRequest(new DateOnly(2027, 3, 8), new DateOnly(2027, 3, 20)), ct);
        await planning.UpdateProgressAsync(id, acts[whDesign], new ProgressRequest(new DateOnly(2027, 3, 8), RemainingDuration: 6), ct);
        await planning.UpdateProgressAsync(id, acts[prDesign], new ProgressRequest(new DateOnly(2027, 3, 15), RemainingDuration: 4), ct);
        await planning.UpdateProgressAsync(id, acts[rolled], new ProgressRequest(new DateOnly(2027, 3, 22), RemainingDuration: 12), ct);
        await planning.ScheduleAsync(id, ct);
    }

    /// <summary>
    /// A G+12 residential tower with two basements, scheduled with a repeated floor cycle
    /// (columns → slab shuttering → rebar → pour) for every floor of the tower.
    /// </summary>
    public async Task<ProjectDto> CreateTowerProjectAsync(string? code, CancellationToken ct = default)
    {
        var p = await projects.CreateAsync(new CreateProjectRequest(
            Code: code ?? "TWR-A",
            Name: "Green Heights Tower A, Pune",
            Type: ProjectType.Building,
            Description: "Sample G+12 tower with a floor-cycle schedule.",
            ClientName: "Sample Developers",
            Location: new LocationDto(City: "Pune", State: "Maharashtra", Country: "India"),
            PlotArea: 8000, BuiltUpArea: 42000,
            PlannedStart: new DateOnly(2027, 2, 1), PlannedFinish: new DateOnly(2028, 3, 31),
            Hierarchy: [new("BUILDING", "T1", "Tower 1")]), ct);
        var tower = await db.Nodes.AsNoTracking().FirstAsync(n => n.ProjectId == p.Id && n.Code == "T1", ct);
        await hierarchy.GenerateFloorsAsync(p.Id, tower.Id, new GenerateFloorsRequest(12, 2, 0, 3.15m, 4.5m, 3.6m), ct);

        await planning.UpdateSettingsAsync(p.Id, new UpdateScheduleSettingsRequest(new DateOnly(2027, 2, 1)), ct);
        await planning.GenerateWbsAsync(p.Id, new GenerateWbsRequest(["BUILDING", "FLOOR"]), ct);
        var t1Wbs = await db.Wbs.AsNoTracking().FirstAsync(w => w.ProjectId == p.Id && w.HierarchyNodeId == tower.Id, ct);

        var mob = await planning.AddActivityAsync(p.Id, new CreateActivityRequest(t1Wbs.Id, "Site mobilisation", 10, DisciplineCode: "CIV"), ct);
        var exc = await planning.AddActivityAsync(p.Id, new CreateActivityRequest(t1Wbs.Id, "Excavation and shoring for 2 basements", 25,
            DisciplineCode: "CIV", HierarchyNodeId: tower.Id, Predecessors: [new(mob.Code)]), ct);
        var raft = await planning.AddActivityAsync(p.Id, new CreateActivityRequest(t1Wbs.Id, "Raft foundation", 15,
            DisciplineCode: "STR", HierarchyNodeId: tower.Id, Predecessors: [new(exc.Code)]), ct);

        var cycle = await planning.GenerateFragnetAsync(p.Id, new FragnetRequest("FLOOR",
        [
            new("Column rebar and shuttering", 3, "STR"),
            new("Column concreting", 1, "STR"),
            new("Slab shuttering", 4, "STR"),
            new("Slab rebar and MEP sleeves", 3, "STR", RelationshipType.SS, 2),
            new("Slab concreting", 1, "STR"),
        ], Under: tower.Path, RepeatLink: RelationshipType.FS, RepeatLag: 3), ct);

        var first = cycle.First(a => a.Name == "B2 – Column rebar and shuttering");
        await planning.AddRelationshipAsync(p.Id, new CreateRelationshipRequest(raft.Code, first.Code), ct);
        var lastPour = cycle.First(a => a.Name == "TER – Slab concreting");
        await planning.AddActivityAsync(p.Id, new CreateActivityRequest(t1Wbs.Id, "Structure complete", 0,
            Type: ActivityType.FinishMilestone, Predecessors: [new(lastPour.Code, RelationshipType.FS, 7)]), ct);
        await planning.ScheduleAsync(p.Id, ct);
        return p;
    }
}
