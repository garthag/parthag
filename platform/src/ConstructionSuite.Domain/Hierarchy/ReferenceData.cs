namespace ConstructionSuite.Domain.Hierarchy;

/// <summary>
/// The shipped catalogue: disciplines, node types and the four standard
/// hierarchy templates. Seeded into the database on first start.
/// </summary>
public static class ReferenceData
{
    public static readonly Discipline[] Disciplines =
    [
        new() { Code = "ARC",  Name = "Architectural",        Color = "#8E6C8A", SortOrder = 1 },
        new() { Code = "CIV",  Name = "Civil",                Color = "#9C7B4F", SortOrder = 2 },
        new() { Code = "STR",  Name = "Structural",           Color = "#5B7083", SortOrder = 3 },
        new() { Code = "EQP",  Name = "Equipment / Mechanical", Color = "#C0504D", SortOrder = 4 },
        new() { Code = "PIP",  Name = "Piping",               Color = "#4F81BD", SortOrder = 5 },
        new() { Code = "ELE",  Name = "Electrical",           Color = "#E3A21A", SortOrder = 6 },
        new() { Code = "INS",  Name = "Instrumentation",      Color = "#2E9E6B", SortOrder = 7 },
        new() { Code = "HVAC", Name = "HVAC",                 Color = "#4BACC6", SortOrder = 8 },
        new() { Code = "PLB",  Name = "Plumbing & Drainage",  Color = "#6A8CAF", SortOrder = 9 },
        new() { Code = "FPS",  Name = "Fire Protection",      Color = "#D9534F", SortOrder = 10 },
        new() { Code = "TEL",  Name = "Telecom",              Color = "#7F7F7F", SortOrder = 11 },
    ];

    public static readonly NodeType[] NodeTypes =
    [
        // Containers – SP3D style
        new() { Code = "PLANT",  Name = "Plant",  Category = NodeCategory.Container, Description = "SP3D root: the whole plant model" },
        new() { Code = "AREA",   Name = "Area",   Category = NodeCategory.Container, Description = "Plot area / process area" },
        new() { Code = "UNIT",   Name = "Unit",   Category = NodeCategory.Container, Description = "Process unit, e.g. U-100 Crude Distillation" },
        new() { Code = "SYSTEM", Name = "System", Category = NodeCategory.Container, Description = "Functional system, e.g. cooling water" },
        // Containers – E3D style
        new() { Code = "WORLD",  Name = "World",  Category = NodeCategory.Container, Description = "E3D root: holds the sites" },
        new() { Code = "SITE",   Name = "Site",   Category = NodeCategory.Container, Description = "E3D site" },
        new() { Code = "ZONE",   Name = "Zone",   Category = NodeCategory.Container, RequiresDiscipline = true, Description = "E3D zone, one discipline per zone" },
        // Containers – buildings
        new() { Code = "CAMPUS",   Name = "Site / Campus", Category = NodeCategory.Container, Description = "Root for building projects" },
        new() { Code = "BUILDING", Name = "Building / Block", Category = NodeCategory.Container, Description = "Tower, block, wing or shed" },
        new() { Code = "FLOOR",    Name = "Floor / Level", Category = NodeCategory.Container, IsLevel = true, Description = "Basement, ground, L1... with elevation" },
        new() { Code = "SECTOR",   Name = "Sector / Pour zone", Category = NodeCategory.Container, Description = "Part of a floor between grids" },
        new() { Code = "ROOM",     Name = "Room / Space", Category = NodeCategory.Container },
        // Containers – linear infrastructure
        new() { Code = "ROUTE",   Name = "Route / Corridor", Category = NodeCategory.Container, Description = "Root for road, rail, pipeline projects" },
        new() { Code = "SECTION", Name = "Section / Chainage", Category = NodeCategory.Container, Description = "Stretch between two chainages" },
        // Containers – structural steel
        new() { Code = "STEEL_STRUCTURE", Name = "Steel structure", Category = NodeCategory.Container, Description = "Shed, pipe rack, technological structure, platform" },
        new() { Code = "MEMBER_GROUP", Name = "Member group", Category = NodeCategory.Container, Description = "Columns, rafters, bracing, purlins... of one structure or level" },
        // Discipline group
        new() { Code = "DISCIPLINE", Name = "Discipline", Category = NodeCategory.DisciplineGroup, RequiresDiscipline = true },
        // Items
        new() { Code = "EQUIPMENT",  Name = "Equipment",  Category = NodeCategory.Item },
        new() { Code = "PIPELINE",   Name = "Pipeline",   Category = NodeCategory.Item },
        new() { Code = "STRUCTURE",  Name = "Structure",  Category = NodeCategory.Item, Description = "Steel / RCC frame, rack, platform" },
        new() { Code = "FOUNDATION", Name = "Foundation", Category = NodeCategory.Item },
        new() { Code = "CIVIL_WORK", Name = "Civil work", Category = NodeCategory.Item, Description = "Roads, drains, paving, trenches" },
        new() { Code = "CABLEWAY",   Name = "Cableway / Cable tray", Category = NodeCategory.Item },
        new() { Code = "HVAC_DUCT",  Name = "HVAC duct",  Category = NodeCategory.Item },
        new() { Code = "MEMBER",     Name = "Steel member", Category = NodeCategory.Item, Description = "Column, beam, brace... with section, length and quantity" },
    ];

    private static readonly string[] AllItems =
        ["EQUIPMENT", "PIPELINE", "STRUCTURE", "FOUNDATION", "CIVIL_WORK", "CABLEWAY", "HVAC_DUCT"];

    public static HierarchyTemplate[] Templates() =>
    [
        Template("SP3D", "SP3D style (Plant › Area › Unit › System)", "PLANT",
            "Smart 3D system hierarchy. Buildings with floors can sit inside an area or unit.",
            ("PLANT", ["AREA"]),
            ("AREA", ["AREA", "UNIT", "BUILDING", "DISCIPLINE"]),
            ("UNIT", ["SYSTEM", "BUILDING", "DISCIPLINE"]),
            ("SYSTEM", ["SYSTEM", "DISCIPLINE"]),
            ("BUILDING", ["FLOOR", "DISCIPLINE"]),
            ("FLOOR", ["DISCIPLINE"]),
            ("DISCIPLINE", AllItems),
            ("STRUCTURE", ["STRUCTURE", "MEMBER_GROUP"]),
            ("MEMBER_GROUP", ["MEMBER_GROUP", "MEMBER"])),

        Template("E3D", "E3D / PDMS style (World › Site › Zone › Element)", "WORLD",
            "AVEVA E3D database hierarchy. Each zone belongs to one discipline.",
            ("WORLD", ["SITE"]),
            ("SITE", ["ZONE"]),
            ("ZONE", AllItems),
            ("STRUCTURE", ["STRUCTURE", "MEMBER_GROUP"]),
            ("MEMBER_GROUP", ["MEMBER_GROUP", "MEMBER"])),

        Template("BUILDING", "Building (Site › Building › Floor › Discipline)", "CAMPUS",
            "Residential, commercial and institutional buildings: towers, floors, pour zones.",
            ("CAMPUS", ["BUILDING", "DISCIPLINE"]),
            ("BUILDING", ["FLOOR", "DISCIPLINE"]),
            ("FLOOR", ["SECTOR", "ROOM", "DISCIPLINE"]),
            ("SECTOR", ["ROOM", "DISCIPLINE"]),
            ("ROOM", ["DISCIPLINE"]),
            ("DISCIPLINE", AllItems),
            ("STRUCTURE", ["STRUCTURE", "MEMBER_GROUP"]),
            ("MEMBER_GROUP", ["MEMBER_GROUP", "MEMBER"])),

        Template("INFRA", "Infrastructure (Route › Section › Discipline)", "ROUTE",
            "Roads, railways, metros, cross-country pipelines split by chainage.",
            ("ROUTE", ["SECTION", "DISCIPLINE"]),
            ("SECTION", ["SECTION", "DISCIPLINE"]),
            ("DISCIPLINE", AllItems),
            ("STRUCTURE", ["STRUCTURE", "MEMBER_GROUP"]),
            ("MEMBER_GROUP", ["MEMBER_GROUP", "MEMBER"])),

        Template("STEEL", "Structural steel (Site › Structure › Level › Member group › Member)", "CAMPUS",
            "Steel buildings, sheds, pipe racks and platforms designed to the SP 6 handbook. " +
            "Members carry section, grade, length and quantity for tonnage.",
            ("CAMPUS", ["STEEL_STRUCTURE"]),
            ("STEEL_STRUCTURE", ["STEEL_STRUCTURE", "FLOOR", "MEMBER_GROUP"]),
            ("FLOOR", ["MEMBER_GROUP"]),
            ("MEMBER_GROUP", ["MEMBER_GROUP", "MEMBER"])),
    ];

    /// <summary>The template a new project gets when the user does not choose one.</summary>
    public static string DefaultTemplateFor(Projects.ProjectType type) => type switch
    {
        Projects.ProjectType.IndustrialPlant or Projects.ProjectType.PowerPlant => "SP3D",
        Projects.ProjectType.OilAndGas => "E3D",
        Projects.ProjectType.Infrastructure => "INFRA",
        Projects.ProjectType.StructuralSteel => "STEEL",
        _ => "BUILDING"
    };

    private static HierarchyTemplate Template(string code, string name, string root, string description,
        params (string Parent, string[] Children)[] rules)
    {
        var t = new HierarchyTemplate
        {
            Code = code, Name = name, Description = description, RootNodeTypeCode = root, IsSystem = true
        };
        foreach (var (parent, children) in rules)
            foreach (var child in children)
                t.Rules.Add(new HierarchyRule { TemplateCode = code, ParentTypeCode = parent, ChildTypeCode = child });
        return t;
    }
}
