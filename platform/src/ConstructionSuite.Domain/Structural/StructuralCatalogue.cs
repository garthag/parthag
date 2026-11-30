namespace ConstructionSuite.Domain.Structural;

/// <summary>
/// Shipped structural reference data: the six parts of the BIS SP 6
/// "Handbook for Structural Engineers", the member roles they govern and a
/// steel section library.
/// Hot-rolled values follow the SP 6(1) / IS 808 tables; angles, tubes and
/// cold-formed sections are computed from their dimensions. Check against the
/// current BIS tables before issuing drawings or BOQs.
/// </summary>
public static class StructuralCatalogue
{
    public static readonly DesignReference[] References =
    [
        new() { Code = "SP6-1", SortOrder = 1, Title = "SP 6(1) Structural steel sections",
            Covers = "Dimensions and properties of rolled beams, columns, channels, angles, tees, flats and plates." },
        new() { Code = "SP6-2", SortOrder = 2, Title = "SP 6(2) Steel beams and plate girders",
            Covers = "Design of beams, built-up plate girders, crane and gantry girders; safe-load tables." },
        new() { Code = "SP6-3", SortOrder = 3, Title = "SP 6(3) Steel columns and struts",
            Covers = "Axially loaded and eccentric columns, struts, bracing, ties, battened and laced columns." },
        new() { Code = "SP6-4", SortOrder = 4, Title = "SP 6(4) Use of cold-formed light gauge steel structural members in general building construction",
            Covers = "Lipped channels, Z sections and sheet profiles for purlins, side girts and light framing." },
        new() { Code = "SP6-5", SortOrder = 5, Title = "SP 6(5) Use of steel tubes in structures",
            Covers = "Tubular trusses, columns and space frames using circular hollow sections." },
        new() { Code = "SP6-6", SortOrder = 6, Title = "SP 6(6) Application of plastic theory in design of steel structures",
            Covers = "Plastic design of continuous beams and portal frames for sheds and industrial buildings." },
    ];

    public static readonly MemberCategory[] Categories =
    [
        new() { Code = "COLUMN",       Name = "Column",                 DesignReferenceCode = "SP6-3", SortOrder = 1 },
        new() { Code = "BEAM",         Name = "Beam",                   DesignReferenceCode = "SP6-2", SortOrder = 2 },
        new() { Code = "PLATE_GIRDER", Name = "Plate girder",           DesignReferenceCode = "SP6-2", SortOrder = 3, RequiredShape = SectionShape.BuiltUpI },
        new() { Code = "BRACING",      Name = "Bracing / strut / tie",  DesignReferenceCode = "SP6-3", SortOrder = 4 },
        new() { Code = "PURLIN",       Name = "Purlin / side girt (cold-formed)", DesignReferenceCode = "SP6-4", SortOrder = 5, RequiredShape = SectionShape.LippedChannel },
        new() { Code = "TUBULAR",      Name = "Tubular member",         DesignReferenceCode = "SP6-5", SortOrder = 6, RequiredShape = SectionShape.Chs },
        new() { Code = "PORTAL",       Name = "Portal frame rafter / column (plastic design)", DesignReferenceCode = "SP6-6", SortOrder = 7 },
    ];

    // Designation, D, B, tw, tf, area cm², mass kg/m
    private static readonly (string, decimal, decimal, decimal, decimal, decimal, decimal)[] Ismb =
    [
        ("ISMB 100", 100, 75, 4.0m, 7.2m, 14.60m, 11.5m), ("ISMB 125", 125, 75, 4.4m, 7.6m, 16.60m, 13.0m),
        ("ISMB 150", 150, 80, 4.8m, 7.6m, 19.00m, 14.9m), ("ISMB 175", 175, 90, 5.5m, 8.6m, 24.62m, 19.3m),
        ("ISMB 200", 200, 100, 5.7m, 10.8m, 32.33m, 25.4m), ("ISMB 225", 225, 110, 6.5m, 11.8m, 39.72m, 31.2m),
        ("ISMB 250", 250, 125, 6.9m, 12.5m, 47.55m, 37.3m), ("ISMB 300", 300, 140, 7.5m, 12.4m, 56.26m, 44.2m),
        ("ISMB 350", 350, 140, 8.1m, 14.2m, 66.71m, 52.4m), ("ISMB 400", 400, 140, 8.9m, 16.0m, 78.46m, 61.6m),
        ("ISMB 450", 450, 150, 9.4m, 17.4m, 92.27m, 72.4m), ("ISMB 500", 500, 180, 10.2m, 17.2m, 110.74m, 86.9m),
        ("ISMB 550", 550, 190, 11.2m, 19.3m, 132.11m, 103.7m), ("ISMB 600", 600, 210, 12.0m, 20.8m, 156.21m, 122.6m),
    ];

    private static readonly (string, decimal, decimal, decimal, decimal, decimal, decimal)[] Ishb =
    [
        ("ISHB 150", 150, 150, 5.4m, 9.0m, 34.48m, 27.1m), ("ISHB 200", 200, 200, 6.1m, 9.0m, 47.54m, 37.3m),
        ("ISHB 225", 225, 225, 6.5m, 9.1m, 54.94m, 43.1m), ("ISHB 250", 250, 250, 6.9m, 9.7m, 64.97m, 51.0m),
        ("ISHB 300", 300, 250, 7.6m, 10.6m, 74.85m, 58.8m), ("ISHB 350", 350, 250, 8.3m, 11.6m, 85.91m, 67.4m),
        ("ISHB 400", 400, 250, 9.1m, 12.7m, 98.66m, 77.4m), ("ISHB 450", 450, 250, 9.8m, 13.7m, 111.14m, 87.2m),
    ];

    private static readonly (string, decimal, decimal, decimal, decimal, decimal, decimal)[] Ismc =
    [
        ("ISMC 75", 75, 40, 4.4m, 7.3m, 8.67m, 6.8m), ("ISMC 100", 100, 50, 4.7m, 7.5m, 11.70m, 9.2m),
        ("ISMC 125", 125, 65, 5.0m, 8.1m, 16.19m, 12.7m), ("ISMC 150", 150, 75, 5.4m, 9.0m, 20.88m, 16.4m),
        ("ISMC 175", 175, 75, 5.7m, 10.2m, 24.38m, 19.1m), ("ISMC 200", 200, 75, 6.1m, 11.4m, 28.21m, 22.1m),
        ("ISMC 225", 225, 80, 6.4m, 12.4m, 33.01m, 25.9m), ("ISMC 250", 250, 80, 7.1m, 14.1m, 38.67m, 30.4m),
        ("ISMC 300", 300, 90, 7.6m, 13.6m, 45.64m, 35.8m), ("ISMC 350", 350, 100, 8.1m, 13.5m, 53.66m, 42.1m),
        ("ISMC 400", 400, 100, 8.6m, 15.3m, 62.93m, 49.4m),
    ];

    // Equal angles: leg, thickness (mm)
    private static readonly (decimal Leg, decimal T)[] Angles =
    [
        (50, 5), (50, 6), (65, 6), (65, 8), (75, 6), (75, 8), (90, 8), (90, 10), (100, 8), (100, 10), (110, 10),
        (130, 10), (150, 12), (200, 16),
    ];

    // Circular hollow sections: outside diameter, wall (mm)
    private static readonly (decimal Od, decimal T)[] Tubes =
    [
        (33.7m, 3.25m), (42.4m, 3.25m), (48.3m, 3.25m), (48.3m, 4.05m), (60.3m, 3.65m), (76.1m, 3.65m),
        (88.9m, 4.05m), (114.3m, 4.5m), (139.7m, 4.85m), (165.1m, 4.85m), (219.1m, 5.9m),
    ];

    // Cold-formed lipped channels: depth, flange, lip, thickness (mm)
    private static readonly (decimal D, decimal B, decimal Lip, decimal T)[] LippedChannels =
    [
        (120, 50, 15, 1.6m), (150, 60, 20, 2.0m), (175, 65, 20, 2.0m), (200, 75, 20, 2.0m), (200, 75, 20, 2.5m),
        (250, 75, 25, 2.5m), (250, 75, 25, 3.15m),
    ];

    public static SteelSection[] Sections()
    {
        var list = new List<SteelSection>();
        void Rolled((string, decimal, decimal, decimal, decimal, decimal, decimal)[] rows, string series, SectionShape shape) =>
            list.AddRange(rows.Select(r => new SteelSection
            {
                Designation = r.Item1, Series = series, Shape = shape, Depth = r.Item2, Width = r.Item3,
                WebThickness = r.Item4, FlangeThickness = r.Item5, AreaCm2 = r.Item6, MassKgPerM = r.Item7,
                DesignReferenceCode = "SP6-1", IsStandard = true
            }));

        Rolled(Ismb, "ISMB", SectionShape.IBeam);
        Rolled(Ishb, "ISHB", SectionShape.IBeam);
        Rolled(Ismc, "ISMC", SectionShape.Channel);
        foreach (var (leg, t) in Angles) list.Add(Standard(SteelSection.FromGeometry(SectionShape.Angle, leg, leg, t)));
        foreach (var (od, t) in Tubes) list.Add(Standard(SteelSection.FromGeometry(SectionShape.Chs, od, od, t)));
        foreach (var (d, b, lip, t) in LippedChannels)
            list.Add(Standard(SteelSection.FromGeometry(SectionShape.LippedChannel, d, b, t, lip: lip)));
        return [.. list];
    }

    private static SteelSection Standard(SteelSection s)
    {
        s.IsStandard = true;
        return s;
    }
}
