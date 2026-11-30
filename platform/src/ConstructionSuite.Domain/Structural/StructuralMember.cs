using ConstructionSuite.Domain.Common;
using ConstructionSuite.Domain.Hierarchy;

namespace ConstructionSuite.Domain.Structural;

/// <summary>
/// Steel details of a MEMBER node: its role, section, grade, length and count.
/// One-to-one with <see cref="HierarchyNode"/> (shares its id).
/// </summary>
public class StructuralMember
{
    public Guid NodeId { get; set; }
    public HierarchyNode? Node { get; set; }

    public string CategoryCode { get; set; } = "";
    public MemberCategory? Category { get; set; }

    public string SectionDesignation { get; set; } = "";
    public SteelSection? Section { get; set; }

    /// <summary>Steel grade to IS 2062, e.g. E250, E350.</summary>
    public string Grade { get; set; } = "E250";
    /// <summary>Length of one member, in metres.</summary>
    public decimal LengthM { get; set; }
    /// <summary>Number of identical members this record stands for.</summary>
    public int Quantity { get; set; } = 1;
    public string? Remarks { get; set; }

    public static readonly string[] Grades = ["E250", "E275", "E300", "E350", "E410", "E450"];

    /// <summary>Total weight in tonnes: kg/m × length × quantity.</summary>
    public static decimal WeightTonnes(decimal massKgPerM, decimal lengthM, int quantity) =>
        Math.Round(massKgPerM * lengthM * quantity / 1000m, 4);

    public static void Validate(MemberCategory category, SteelSection section, string grade, decimal lengthM, int quantity)
    {
        if (lengthM <= 0 || lengthM > 200) throw new DomainException("Member length must be between 0 and 200 m.");
        if (quantity is < 1 or > 100000) throw new DomainException("Quantity must be at least 1.");
        if (!Grades.Contains(grade))
            throw new DomainException($"Unknown steel grade '{grade}'. Use one of: {string.Join(", ", Grades)} (IS 2062).");
        if (category.RequiredShape is { } shape && section.Shape != shape)
            throw new DomainException($"{category.Name} members must use a {shape} section; {section.Designation} is {section.Shape}.");
    }
}
