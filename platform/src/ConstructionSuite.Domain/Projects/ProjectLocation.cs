namespace ConstructionSuite.Domain.Projects;

/// <summary>Where the project is, both postal and geographic.</summary>
public class ProjectLocation
{
    public string? SiteName { get; set; }
    public string? Address { get; set; }
    public string? City { get; set; }
    public string? State { get; set; }
    public string? Country { get; set; }
    public string? PostalCode { get; set; }
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
}

/// <summary>
/// Plant coordinate system, as defined in SP3D / E3D: the site origin in
/// Easting / Northing / Elevation and the angle between plant north and true north.
/// Every 3D object position in later modules is relative to this origin.
/// </summary>
public class CoordinateSystem
{
    public decimal OriginEasting { get; set; }
    public decimal OriginNorthing { get; set; }
    public decimal OriginElevation { get; set; }
    public decimal TrueNorthRotationDeg { get; set; }
}
