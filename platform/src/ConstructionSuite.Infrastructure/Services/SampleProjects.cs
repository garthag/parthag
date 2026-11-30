using ConstructionSuite.Domain.Common;
using ConstructionSuite.Domain.Projects;
using ConstructionSuite.Domain.Structural;
using ConstructionSuite.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace ConstructionSuite.Infrastructure.Services;

/// <summary>Ready-made demo projects for trying the platform.</summary>
public class SampleProjects(AppDbContext db, ProjectService projects)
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

        return await projects.CreateAsync(new CreateProjectRequest(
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
    }
}
