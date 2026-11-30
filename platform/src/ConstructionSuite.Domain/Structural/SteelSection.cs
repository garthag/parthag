using ConstructionSuite.Domain.Common;

namespace ConstructionSuite.Domain.Structural;

public enum SectionShape
{
    /// <summary>Hot-rolled I beam / column (ISMB, ISLB, ISWB, ISHB).</summary>
    IBeam,
    /// <summary>Hot-rolled channel (ISMC).</summary>
    Channel,
    /// <summary>Equal or unequal angle (ISA).</summary>
    Angle,
    /// <summary>Circular hollow section / steel tube.</summary>
    Chs,
    /// <summary>Cold-formed lipped channel (purlins, girts).</summary>
    LippedChannel,
    /// <summary>Welded built-up I section (plate girder).</summary>
    BuiltUpI
}

/// <summary>
/// A steel section with the properties quantity take-off needs.
/// Dimensions are in mm, area in cm², mass in kg/m.
/// </summary>
public class SteelSection
{
    /// <summary>Designation as written on drawings, e.g. "ISMB 300", "ISA 75x75x8", "CHS 88.9x4.0".</summary>
    public string Designation { get; set; } = "";
    public string Series { get; set; } = "";     // ISMB, ISMC, ISHB, ISA, CHS, LC, PG
    public SectionShape Shape { get; set; }
    public decimal Depth { get; set; }           // D (or outside diameter for CHS, leg for angles)
    public decimal Width { get; set; }           // B (flange width / second leg)
    public decimal WebThickness { get; set; }    // tw (wall thickness for CHS and cold-formed)
    public decimal FlangeThickness { get; set; } // tf
    public decimal Lip { get; set; }             // cold-formed lip
    public decimal AreaCm2 { get; set; }
    public decimal MassKgPerM { get; set; }
    public string DesignReferenceCode { get; set; } = "";
    /// <summary>True for the shipped table, false for sections a user defined.</summary>
    public bool IsStandard { get; set; }

    public const decimal SteelDensity = 7850m; // kg/m³

    /// <summary>Mass per metre from area: kg/m = cm² × 0.785.</summary>
    public static decimal MassFromArea(decimal areaCm2) => Math.Round(areaCm2 * SteelDensity / 10000m, 2);

    /// <summary>
    /// Builds a section from its dimensions, working out area and mass from geometry
    /// (root radii ignored, so values are slightly below rolled-table values).
    /// </summary>
    public static SteelSection FromGeometry(SectionShape shape, decimal d, decimal b, decimal t, decimal tf = 0, decimal lip = 0)
    {
        if (d <= 0 || t <= 0) throw new DomainException("Depth and thickness must be greater than zero.");
        decimal areaMm2;
        string series, designation, reference;
        switch (shape)
        {
            case SectionShape.Chs:
                if (2 * t >= d) throw new DomainException("Wall thickness is too large for the diameter.");
                areaMm2 = (decimal)Math.PI * t * (d - t);
                series = "CHS"; designation = $"CHS {d:0.#}x{t:0.0#}"; reference = "SP6-5";
                break;
            case SectionShape.Angle:
                if (b <= 0) b = d;
                if (t >= Math.Min(d, b)) throw new DomainException("Angle thickness must be less than its legs.");
                areaMm2 = t * (d + b - t);
                series = "ISA"; designation = $"ISA {d:0}x{b:0}x{t:0.#}"; reference = "SP6-1";
                break;
            case SectionShape.LippedChannel:
                if (b <= 0 || lip <= 0) throw new DomainException("A lipped channel needs a flange width and a lip.");
                areaMm2 = t * ((d - t) + 2 * (b - t) + 2 * (lip - t / 2));
                series = "LC"; designation = $"LC {d:0}x{b:0}x{lip:0}x{t:0.0#}"; reference = "SP6-4";
                break;
            case SectionShape.BuiltUpI:
                if (b <= 0 || tf <= 0 || 2 * tf >= d) throw new DomainException("A built-up I needs a flange width and thickness that fit the depth.");
                areaMm2 = 2 * b * tf + (d - 2 * tf) * t;
                series = "PG"; designation = $"PG {d:0}x{b:0}x{t:0.#}x{tf:0.#}"; reference = "SP6-2";
                break;
            default:
                throw new DomainException($"{shape} sections come from the rolled table; they cannot be built from geometry.");
        }

        var area = Math.Round(areaMm2 / 100m, 2);
        return new SteelSection
        {
            Designation = designation, Series = series, Shape = shape, Depth = d, Width = b, WebThickness = t,
            FlangeThickness = tf, Lip = lip, AreaCm2 = area, MassKgPerM = MassFromArea(area),
            DesignReferenceCode = reference
        };
    }
}
