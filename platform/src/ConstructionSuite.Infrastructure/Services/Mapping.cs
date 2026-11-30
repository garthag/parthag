using System.Text.Json;
using ConstructionSuite.Domain.Hierarchy;
using ConstructionSuite.Domain.Projects;

namespace ConstructionSuite.Infrastructure.Services;

internal static class Mapping
{
    public static string? ToJson(Dictionary<string, string>? attributes) =>
        attributes is { Count: > 0 } ? JsonSerializer.Serialize(attributes) : null;

    public static Dictionary<string, string>? FromJson(string? json) =>
        string.IsNullOrEmpty(json) ? null : JsonSerializer.Deserialize<Dictionary<string, string>>(json);

    public static NodeDto ToDto(this HierarchyNode n, NodeCategory category) => new(
        n.Id, n.ParentId, n.NodeTypeCode, category, n.Code, n.Name, n.DisciplineCode, n.Path, n.Depth,
        n.SortOrder, n.Elevation, n.Height, n.Area, n.Description, FromJson(n.AttributesJson));

    public static ProjectDto ToDto(this Project p, Guid rootNodeId) => new(
        p.Id, p.Code, p.Name, p.Description, p.Type, p.Status, p.ClientName, p.ContractorName,
        p.ConsultantName, p.ContractNumber,
        new LocationDto(p.Location.SiteName, p.Location.Address, p.Location.City, p.Location.State,
            p.Location.Country, p.Location.PostalCode, p.Location.Latitude, p.Location.Longitude),
        new CoordinateSystemDto(p.Coordinates.OriginEasting, p.Coordinates.OriginNorthing,
            p.Coordinates.OriginElevation, p.Coordinates.TrueNorthRotationDeg),
        new MeasurementDto(p.Measurement.System, p.Measurement.LengthUnit, p.Measurement.AreaUnit,
            p.Measurement.VolumeUnit, p.Measurement.MassUnit, p.Measurement.Currency),
        p.PlotArea, p.BuiltUpArea, p.PlannedStart, p.PlannedFinish, p.HierarchyTemplateCode, rootNodeId,
        p.CreatedAtUtc, p.UpdatedAtUtc);

    public static ProjectLocation ToEntity(this LocationDto? d) => d is null ? new() : new()
    {
        SiteName = d.SiteName, Address = d.Address, City = d.City, State = d.State, Country = d.Country,
        PostalCode = d.PostalCode, Latitude = d.Latitude, Longitude = d.Longitude
    };

    public static CoordinateSystem ToEntity(this CoordinateSystemDto? d) => d is null ? new() : new()
    {
        OriginEasting = d.OriginEasting, OriginNorthing = d.OriginNorthing,
        OriginElevation = d.OriginElevation, TrueNorthRotationDeg = d.TrueNorthRotationDeg
    };

    /// <summary>Unset units fall back to the defaults of the chosen unit system.</summary>
    public static MeasurementSettings ToEntity(this MeasurementDto? d)
    {
        if (d is null) return MeasurementSettings.Metric();
        var m = d.System == UnitSystem.Imperial ? MeasurementSettings.Imperial() : MeasurementSettings.Metric();
        m.LengthUnit = d.LengthUnit ?? m.LengthUnit;
        m.AreaUnit = d.AreaUnit ?? m.AreaUnit;
        m.VolumeUnit = d.VolumeUnit ?? m.VolumeUnit;
        m.MassUnit = d.MassUnit ?? m.MassUnit;
        m.Currency = (d.Currency ?? m.Currency).ToUpperInvariant();
        return m;
    }
}
