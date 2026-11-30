using ConstructionSuite.Domain.Scheduling;

namespace ConstructionSuite.Infrastructure.Services;

// ---------- Calendars & settings ----------

public record HolidayDto(DateOnly Date, string Name);

public record CalendarDto(Guid Id, string Code, string Name, string WorkWeek, decimal HoursPerDay, bool IsGlobal,
    List<HolidayDto> Holidays);

public record CreateCalendarRequest(string Code, string Name, string WorkWeek = "1111110", decimal HoursPerDay = 8,
    List<HolidayDto>? Holidays = null);

public record ScheduleSettingsDto(
    DateOnly DataDate, string DefaultCalendarCode, DateOnly? MustFinishBy, int CriticalFloatThreshold,
    string ActivityPrefix, int NextActivityNumber, int ActivityNumberStep,
    DateTime? ScheduledAtUtc, DateOnly? ScheduledStart, DateOnly? ScheduledFinish);

public record UpdateScheduleSettingsRequest(
    DateOnly DataDate, string? DefaultCalendarCode = null, DateOnly? MustFinishBy = null,
    int CriticalFloatThreshold = 0, string? ActivityPrefix = null, int? ActivityNumberStep = null);

// ---------- WBS ----------

public record WbsDto(Guid Id, Guid? ParentId, string Code, string Name, string Path, int Depth, int SortOrder,
    Guid? HierarchyNodeId);

public record WbsTreeDto(Guid Id, string Code, string Name, string Path, int Depth, Guid? HierarchyNodeId,
    int Activities, DateOnly? Start, DateOnly? Finish, decimal PercentComplete, List<WbsTreeDto> Children);

public record CreateWbsRequest(Guid ParentId, string Code, string Name, Guid? HierarchyNodeId = null);

public record UpdateWbsRequest(string Code, string Name, Guid? HierarchyNodeId = null);

/// <summary>A top-level phase such as Engineering, Procurement, Construction.</summary>
/// <param name="MirrorHierarchy">True to copy the physical hierarchy under this phase.</param>
public record WbsPhase(string Code, string Name, bool MirrorHierarchy = false);

/// <summary>
/// Builds WBS elements from the physical hierarchy: each hierarchy node whose type is in
/// <see cref="NodeTypes"/> becomes a WBS element linked to it; other levels are skipped.
/// </summary>
public record GenerateWbsRequest(List<string> NodeTypes, List<WbsPhase>? Phases = null, string? Under = null);

// ---------- Activities ----------

public record LinkInput(string ActivityCode, RelationshipType Type = RelationshipType.FS, int Lag = 0);

public record CreateActivityRequest(
    Guid WbsId,
    string Name,
    int OriginalDuration,
    string? Code = null,
    ActivityType Type = ActivityType.TaskDependent,
    string? CalendarCode = null,
    ConstraintType Constraint = ConstraintType.None,
    DateOnly? ConstraintDate = null,
    Guid? HierarchyNodeId = null,
    string? DisciplineCode = null,
    /// <summary>Predecessors by activity ID, e.g. [{ "activityCode": "A1000", "type": "FS", "lag": 2 }].</summary>
    List<LinkInput>? Predecessors = null);

public record UpdateActivityRequest(
    string Code,
    string Name,
    Guid WbsId,
    int OriginalDuration,
    ActivityType Type = ActivityType.TaskDependent,
    string? CalendarCode = null,
    ConstraintType Constraint = ConstraintType.None,
    DateOnly? ConstraintDate = null,
    Guid? HierarchyNodeId = null,
    string? DisciplineCode = null);

/// <summary>Progress as of the data date. Leave both dates empty to reset to not started.</summary>
public record ProgressRequest(DateOnly? ActualStart, DateOnly? ActualFinish = null, int? RemainingDuration = null);

public record LinkDto(Guid Id, string PredecessorCode, string SuccessorCode, RelationshipType Type, int Lag);

public record CreateRelationshipRequest(string PredecessorCode, string SuccessorCode,
    RelationshipType Type = RelationshipType.FS, int Lag = 0);

public record ActivityDto(
    Guid Id, string Code, string Name, ActivityType Type, ActivityStatus Status, Guid WbsId, string WbsPath,
    string CalendarCode, int OriginalDuration, int RemainingDuration, decimal PercentComplete,
    DateOnly? ActualStart, DateOnly? ActualFinish, ConstraintType Constraint, DateOnly? ConstraintDate,
    Guid? HierarchyNodeId, string? HierarchyPath, string? DisciplineCode,
    DateOnly? EarlyStart, DateOnly? EarlyFinish, DateOnly? LateStart, DateOnly? LateFinish,
    int? TotalFloat, int? FreeFloat, bool IsCritical,
    List<LinkDto> Predecessors, List<LinkDto> Successors);

/// <summary>One step of a repeated activity set, e.g. "Slab concreting", 1 day.</summary>
public record FragnetStep(string Name, int Duration, string? DisciplineCode = null,
    RelationshipType LinkFromPrevious = RelationshipType.FS, int LagFromPrevious = 0, string? CalendarCode = null);

/// <summary>
/// Creates the same chain of activities for every hierarchy node of one type under a path
/// (e.g. every FLOOR of tower T1), linked step to step, and links each repetition to the next
/// (e.g. next floor's formwork starts after this floor's slab pour).
/// </summary>
public record FragnetRequest(
    string NodeType,
    List<FragnetStep> Steps,
    string? Under = null,
    Guid? WbsId = null,
    /// <summary>Link from step <see cref="RepeatFromStep"/> of one repetition to step <see cref="RepeatToStep"/> of the next; null for no link.</summary>
    RelationshipType? RepeatLink = RelationshipType.FS,
    int RepeatLag = 0,
    int? RepeatFromStep = null,
    int RepeatToStep = 0,
    bool OnlyAboveGround = false);

// ---------- Schedule ----------

public record ScheduleRunDto(DateOnly DataDate, DateOnly ProjectStart, DateOnly ProjectFinish, int Activities,
    int Critical, List<string> Warnings, DateTime ScheduledAtUtc);

public record GanttRow(string Kind, Guid Id, int Level, string Code, string Name, DateOnly? Start, DateOnly? Finish,
    DateOnly? LateStart, DateOnly? LateFinish, int? Duration, int? TotalFloat, bool IsCritical, decimal PercentComplete,
    ActivityStatus? Status, ActivityType? Type);

public record GanttDto(string ProjectCode, string ProjectName, DateOnly DataDate, DateOnly? Start, DateOnly? Finish,
    DateOnly? MustFinishBy, DateTime? ScheduledAtUtc, List<GanttRow> Rows, List<LinkDto> Links);
