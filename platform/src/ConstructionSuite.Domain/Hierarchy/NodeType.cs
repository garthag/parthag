namespace ConstructionSuite.Domain.Hierarchy;

public enum NodeCategory
{
    /// <summary>Organises the model in space or by system: Plant, Area, Unit, Site, Zone, Building, Floor.</summary>
    Container,
    /// <summary>Groups content by engineering discipline (Civil, Structural, Piping...).</summary>
    DisciplineGroup,
    /// <summary>A physical deliverable: equipment, pipeline, structure, foundation, cable tray.</summary>
    Item
}

/// <summary>A kind of node in the hierarchy (PLANT, AREA, UNIT, SITE, ZONE, FLOOR, EQUIPMENT...).</summary>
public class NodeType
{
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public NodeCategory Category { get; set; }
    /// <summary>True for floors / levels, which carry an elevation and height.</summary>
    public bool IsLevel { get; set; }
    /// <summary>True when every node of this type must name a discipline (e.g. an E3D zone).</summary>
    public bool RequiresDiscipline { get; set; }
    public string? Description { get; set; }
}
