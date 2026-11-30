using ConstructionSuite.Domain.Hierarchy;
using ConstructionSuite.Domain.Projects;
using ConstructionSuite.Domain.Structural;

namespace ConstructionSuite.Infrastructure.Services;

// ---------- Projects ----------

public record LocationDto(
    string? SiteName = null, string? Address = null, string? City = null, string? State = null,
    string? Country = null, string? PostalCode = null, double? Latitude = null, double? Longitude = null);

public record CoordinateSystemDto(
    decimal OriginEasting = 0, decimal OriginNorthing = 0, decimal OriginElevation = 0, decimal TrueNorthRotationDeg = 0);

public record MeasurementDto(
    UnitSystem System = UnitSystem.Metric, string? LengthUnit = null, string? AreaUnit = null,
    string? VolumeUnit = null, string? MassUnit = null, string? Currency = null);

public record CreateProjectRequest(
    string Code,
    string Name,
    ProjectType Type = ProjectType.Building,
    string? Description = null,
    string? ClientName = null,
    string? ContractorName = null,
    string? ConsultantName = null,
    string? ContractNumber = null,
    LocationDto? Location = null,
    CoordinateSystemDto? Coordinates = null,
    MeasurementDto? Measurement = null,
    decimal? PlotArea = null,
    decimal? BuiltUpArea = null,
    DateOnly? PlannedStart = null,
    DateOnly? PlannedFinish = null,
    /// <summary>SP3D, E3D, BUILDING, INFRA or a custom template. Defaults from <see cref="Type"/>.</summary>
    string? HierarchyTemplateCode = null,
    /// <summary>Optional starting tree, created under the root node.</summary>
    List<NodeTreeInput>? Hierarchy = null);

public record UpdateProjectRequest(
    string Code,
    string Name,
    ProjectType Type,
    ProjectStatus Status,
    string? Description = null,
    string? ClientName = null,
    string? ContractorName = null,
    string? ConsultantName = null,
    string? ContractNumber = null,
    LocationDto? Location = null,
    CoordinateSystemDto? Coordinates = null,
    MeasurementDto? Measurement = null,
    decimal? PlotArea = null,
    decimal? BuiltUpArea = null,
    DateOnly? PlannedStart = null,
    DateOnly? PlannedFinish = null);

public record ProjectSummaryDto(
    Guid Id, string Code, string Name, ProjectType Type, ProjectStatus Status, string? ClientName,
    string? City, string? Country, string HierarchyTemplateCode, int NodeCount, DateOnly? PlannedStart,
    DateOnly? PlannedFinish);

public record ProjectDto(
    Guid Id, string Code, string Name, string? Description, ProjectType Type, ProjectStatus Status,
    string? ClientName, string? ContractorName, string? ConsultantName, string? ContractNumber,
    LocationDto Location, CoordinateSystemDto Coordinates, MeasurementDto Measurement,
    decimal? PlotArea, decimal? BuiltUpArea, DateOnly? PlannedStart, DateOnly? PlannedFinish,
    string HierarchyTemplateCode, Guid RootNodeId, DateTime CreatedAtUtc, DateTime UpdatedAtUtc);

// ---------- Hierarchy ----------

public record CreateNodeRequest(
    Guid ParentId,
    string NodeTypeCode,
    string Code,
    string Name,
    string? DisciplineCode = null,
    string? Description = null,
    decimal? Elevation = null,
    decimal? Height = null,
    decimal? Area = null,
    Dictionary<string, string>? Attributes = null,
    /// <summary>Steel details, for MEMBER nodes only.</summary>
    MemberInput? Member = null);

public record UpdateNodeRequest(
    string Code,
    string Name,
    string? DisciplineCode = null,
    string? Description = null,
    decimal? Elevation = null,
    decimal? Height = null,
    decimal? Area = null,
    Dictionary<string, string>? Attributes = null);

public record MoveNodeRequest(Guid NewParentId, int? SortOrder = null);

/// <summary>Nested input used to create a whole branch at once.</summary>
public record NodeTreeInput(
    string NodeTypeCode,
    string Code,
    string Name,
    string? DisciplineCode = null,
    string? Description = null,
    decimal? Elevation = null,
    decimal? Height = null,
    decimal? Area = null,
    Dictionary<string, string>? Attributes = null,
    List<NodeTreeInput>? Children = null,
    /// <summary>Steel details, for MEMBER nodes only.</summary>
    MemberInput? Member = null);

/// <summary>
/// Creates floors in one go, e.g. 2 basements + ground + 12 floors + terrace:
/// B2, B1, GF, L01 … L12, TER with elevations worked out from the heights.
/// </summary>
public record GenerateFloorsRequest(
    int AboveGroundFloors,
    int Basements = 0,
    decimal GroundElevation = 0,
    decimal TypicalFloorHeight = 3.0m,
    decimal? GroundFloorHeight = null,
    decimal? BasementHeight = null,
    bool IncludeTerrace = true,
    /// <summary>Optional discipline groups to create under every floor, e.g. ["CIV","STR","ELE"].</summary>
    List<string>? DisciplinesPerFloor = null);

public record NodeDto(
    Guid Id, Guid? ParentId, string NodeTypeCode, NodeCategory Category, string Code, string Name,
    string? DisciplineCode, string Path, int Depth, int SortOrder, decimal? Elevation, decimal? Height,
    decimal? Area, string? Description, Dictionary<string, string>? Attributes);

public record TreeNodeDto(
    Guid Id, string NodeTypeCode, NodeCategory Category, string Code, string Name, string? DisciplineCode,
    string Path, int Depth, decimal? Elevation, decimal? Height, decimal? Area, List<TreeNodeDto> Children);

public record AllowedChildDto(string NodeTypeCode, string Name, NodeCategory Category, bool RequiresDiscipline, bool IsLevel);

// ---------- Templates ----------

public record RuleDto(string ParentTypeCode, string ChildTypeCode);

public record TemplateDto(string Code, string Name, string? Description, string RootNodeTypeCode, bool IsSystem,
    List<RuleDto> Rules);

public record CreateTemplateRequest(string Code, string Name, string RootNodeTypeCode, List<RuleDto> Rules,
    string? Description = null);

// ---------- Structural (SP 6) ----------

/// <summary>Steel details of a member: role, section, IS 2062 grade, length (m) and count.</summary>
public record MemberInput(string CategoryCode, string SectionDesignation, decimal LengthM, int Quantity = 1,
    string Grade = "E250", string? Remarks = null);

public record MemberDto(
    Guid NodeId, string Path, string Code, string Name, string CategoryCode, string CategoryName,
    string SectionDesignation, string Grade, decimal LengthM, int Quantity, decimal MassKgPerM, decimal WeightT,
    string SectionReference, string DesignReference, string? Remarks);

public record SectionDto(string Designation, string Series, SectionShape Shape, decimal Depth, decimal Width,
    decimal WebThickness, decimal FlangeThickness, decimal Lip, decimal AreaCm2, decimal MassKgPerM,
    string DesignReferenceCode, bool IsStandard);

/// <summary>A user-defined section built from its dimensions (mm): plate girder, tube, angle or cold-formed channel.</summary>
public record CreateSectionRequest(SectionShape Shape, decimal Depth, decimal Thickness, decimal Width = 0,
    decimal FlangeThickness = 0, decimal Lip = 0);

public record TakeoffLine(string Key, string Name, int Members, decimal LengthM, decimal WeightT);

/// <summary>Steel quantity take-off for a project or one branch of it.</summary>
public record SteelTakeoffDto(
    string Under, int MemberRecords, int Members, decimal TotalLengthM, decimal TotalWeightT,
    List<TakeoffLine> ByDesignReference, List<TakeoffLine> ByCategory, List<TakeoffLine> BySection,
    List<TakeoffLine> ByGrade, List<TakeoffLine> ByStructure);
