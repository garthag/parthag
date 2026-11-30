namespace ConstructionSuite.Domain.Projects;

/// <summary>
/// Units of measurement used across the project (quantities, BOQ, drawings).
/// Stored as plain symbols so later modules can show and convert them.
/// </summary>
public class MeasurementSettings
{
    public UnitSystem System { get; set; } = UnitSystem.Metric;
    public string LengthUnit { get; set; } = "m";
    public string AreaUnit { get; set; } = "m²";
    public string VolumeUnit { get; set; } = "m³";
    public string MassUnit { get; set; } = "t";
    public string Currency { get; set; } = "INR";

    public static MeasurementSettings Metric(string currency = "INR") => new() { Currency = currency };

    public static MeasurementSettings Imperial(string currency = "USD") => new()
    {
        System = UnitSystem.Imperial,
        LengthUnit = "ft",
        AreaUnit = "ft²",
        VolumeUnit = "ft³",
        MassUnit = "lb",
        Currency = currency
    };
}
