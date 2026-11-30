namespace ConstructionSuite.Domain.Hierarchy;

/// <summary>
/// A breakdown style: which node types may sit at the top of the tree and
/// which types may be children of which. Ships with SP3D-, E3D-, building- and
/// infrastructure-style templates; companies can add their own.
/// </summary>
public class HierarchyTemplate
{
    public string Code { get; set; } = "";        // SP3D, E3D, BUILDING, INFRA
    public string Name { get; set; } = "";
    public string? Description { get; set; }
    public bool IsSystem { get; set; }            // shipped templates cannot be deleted
    public List<HierarchyRule> Rules { get; set; } = [];

    /// <summary>Node type created automatically as the root when a project is created.</summary>
    public string RootNodeTypeCode { get; set; } = "";

    public bool Allows(string? parentTypeCode, string childTypeCode) =>
        parentTypeCode is null
            ? childTypeCode == RootNodeTypeCode
            : Rules.Any(r => r.ParentTypeCode == parentTypeCode && r.ChildTypeCode == childTypeCode);

    public IEnumerable<string> AllowedChildren(string parentTypeCode) =>
        Rules.Where(r => r.ParentTypeCode == parentTypeCode).Select(r => r.ChildTypeCode);
}

/// <summary>"A node of type <c>ParentTypeCode</c> may contain nodes of type <c>ChildTypeCode</c>."</summary>
public class HierarchyRule
{
    public int Id { get; set; }
    public string TemplateCode { get; set; } = "";
    public string ParentTypeCode { get; set; } = "";
    public string ChildTypeCode { get; set; } = "";
}
