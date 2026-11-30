using ConstructionSuite.Domain.Common;

namespace ConstructionSuite.Domain.Scheduling;

/// <summary>
/// One element of the work breakdown structure. Codes join with dots like P6
/// ("SHED-01.CON.WH-1"); the root element carries the project code.
/// </summary>
public class WbsNode
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProjectId { get; set; }
    public Guid? ParentId { get; set; }
    /// <summary>Segment code, unique among siblings (no dots).</summary>
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    /// <summary>Full dotted code, e.g. "SHED-01.CON.WH-1".</summary>
    public string Path { get; set; } = "";
    public int Depth { get; set; }
    public int SortOrder { get; set; }
    /// <summary>The physical hierarchy node this element covers, if any (Area, Floor, Structure...).</summary>
    public Guid? HierarchyNodeId { get; set; }

    public static string Normalise(string? code)
    {
        var c = Codes.Normalise(code, "WBS code");
        if (c.Contains('.')) throw new DomainException("WBS codes cannot contain '.', which separates WBS levels.");
        return c;
    }

    public static string BuildPath(string? parentPath, string code) => parentPath is null ? code : $"{parentPath}.{code}";
}
