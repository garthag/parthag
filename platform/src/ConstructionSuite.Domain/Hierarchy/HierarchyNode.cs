using ConstructionSuite.Domain.Common;
using ConstructionSuite.Domain.Projects;

namespace ConstructionSuite.Domain.Hierarchy;

/// <summary>
/// One node of the project's physical breakdown structure (PBS).
/// Stored as an adjacency list (<see cref="ParentId"/>) plus a materialised
/// <see cref="Path"/> such as "/PRJ-001/A100/U110/CIV", so a whole branch can be
/// read with one indexed "Path LIKE '/PRJ-001/A100/%'" query.
/// </summary>
public class HierarchyNode : AuditableEntity
{
    public Guid ProjectId { get; set; }
    public Project? Project { get; set; }

    public Guid? ParentId { get; set; }
    public HierarchyNode? Parent { get; set; }
    public List<HierarchyNode> Children { get; set; } = [];

    public string NodeTypeCode { get; set; } = "";
    public NodeType? NodeType { get; set; }

    /// <summary>Short code, unique among siblings, e.g. "U100", "L03", "CIV".</summary>
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public string? Description { get; set; }

    public string? DisciplineCode { get; set; }
    public Discipline? Discipline { get; set; }

    /// <summary>Full code path from the root, e.g. "/PRJ-001/A100/U110".</summary>
    public string Path { get; set; } = "";
    /// <summary>0 for the root node.</summary>
    public int Depth { get; set; }
    public int SortOrder { get; set; }

    /// <summary>Floor / level: finished floor level (FFL) in the project length unit.</summary>
    public decimal? Elevation { get; set; }
    /// <summary>Floor / level: floor-to-floor height.</summary>
    public decimal? Height { get; set; }
    /// <summary>Area covered by this node (floor area, area footprint...).</summary>
    public decimal? Area { get; set; }

    /// <summary>Free user attributes (tag no., design pressure, grid range...) as JSON.</summary>
    public string? AttributesJson { get; set; }

    public static string BuildPath(string? parentPath, string code) => $"{parentPath}/{code}";
}
