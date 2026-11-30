using ConstructionSuite.Domain.Common;
using ConstructionSuite.Domain.Hierarchy;

namespace ConstructionSuite.Domain.Projects;

/// <summary>
/// The project master record, the root of everything else in the suite
/// (hierarchy, WBS, schedule, cost, documents, progress).
/// </summary>
public class Project : AuditableEntity
{
    /// <summary>Short unique code, e.g. "PRJ-2026-001". Used as the root of every path.</summary>
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public string? Description { get; set; }
    public ProjectType Type { get; set; } = ProjectType.Building;
    public ProjectStatus Status { get; set; } = ProjectStatus.Planning;

    public string? ClientName { get; set; }
    public string? ContractorName { get; set; }
    public string? ConsultantName { get; set; }
    public string? ContractNumber { get; set; }

    public ProjectLocation Location { get; set; } = new();
    public CoordinateSystem Coordinates { get; set; } = new();
    public MeasurementSettings Measurement { get; set; } = new();

    /// <summary>Total plot / site area, in <see cref="MeasurementSettings.AreaUnit"/>.</summary>
    public decimal? PlotArea { get; set; }
    /// <summary>Built-up / covered area, in <see cref="MeasurementSettings.AreaUnit"/>.</summary>
    public decimal? BuiltUpArea { get; set; }

    public DateOnly? PlannedStart { get; set; }
    public DateOnly? PlannedFinish { get; set; }

    /// <summary>Which breakdown rules this project follows (SP3D, E3D, BUILDING, ...).</summary>
    public string HierarchyTemplateCode { get; set; } = "";
    public HierarchyTemplate? HierarchyTemplate { get; set; }

    public List<HierarchyNode> Nodes { get; set; } = [];

    public void Validate()
    {
        Codes.Validate(Code, "Project code");
        if (string.IsNullOrWhiteSpace(Name)) throw new DomainException("Project name is required.");
        if (PlotArea < 0 || BuiltUpArea < 0) throw new DomainException("Areas cannot be negative.");
        if (PlannedStart is { } s && PlannedFinish is { } f && f < s)
            throw new DomainException("Planned finish cannot be before planned start.");
        if (Location.Latitude is < -90 or > 90) throw new DomainException("Latitude must be between -90 and 90.");
        if (Location.Longitude is < -180 or > 180) throw new DomainException("Longitude must be between -180 and 180.");
    }
}
