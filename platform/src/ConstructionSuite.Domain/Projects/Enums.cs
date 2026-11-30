namespace ConstructionSuite.Domain.Projects;

/// <summary>The kind of facility, which also suggests a default hierarchy template.</summary>
public enum ProjectType
{
    IndustrialPlant,   // refinery, chemical, fertiliser: SP3D-style breakdown
    OilAndGas,         // offshore / onshore: E3D-style breakdown
    PowerPlant,
    Building,          // residential / commercial: building-floor breakdown
    Infrastructure,    // road, bridge, metro, pipeline: chainage / segment breakdown
    StructuralSteel,   // sheds, pipe racks, steel buildings: structure / level / member breakdown (SP 6)
    Other
}

public enum ProjectStatus { Planning, Active, OnHold, Completed, Closed }

public enum UnitSystem { Metric, Imperial }
