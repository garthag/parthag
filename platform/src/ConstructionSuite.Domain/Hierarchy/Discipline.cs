namespace ConstructionSuite.Domain.Hierarchy;

/// <summary>Engineering discipline: Civil, Structural, Equipment, Piping, Electrical, ...</summary>
public class Discipline
{
    public string Code { get; set; } = "";   // e.g. "CIV"
    public string Name { get; set; } = "";   // e.g. "Civil"
    public string Color { get; set; } = "#808080";
    public int SortOrder { get; set; }
}
