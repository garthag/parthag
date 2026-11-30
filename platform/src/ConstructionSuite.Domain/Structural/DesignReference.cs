namespace ConstructionSuite.Domain.Structural;

/// <summary>
/// A design handbook or code that sections and members refer to,
/// e.g. SP 6(1) "Structural steel sections".
/// </summary>
public class DesignReference
{
    public string Code { get; set; } = "";       // "SP6-1"
    public string Title { get; set; } = "";      // "SP 6(1) Structural steel sections"
    public string Covers { get; set; } = "";     // what it is used for
    public int SortOrder { get; set; }
}

/// <summary>
/// The structural role of a member (column, beam, plate girder, purlin...).
/// Each role points to the SP 6 part used to design it.
/// </summary>
public class MemberCategory
{
    public string Code { get; set; } = "";       // "COLUMN"
    public string Name { get; set; } = "";
    public string DesignReferenceCode { get; set; } = "";
    /// <summary>When set, members of this category must use a section of this shape (e.g. tubular → CHS).</summary>
    public SectionShape? RequiredShape { get; set; }
    public int SortOrder { get; set; }
}
