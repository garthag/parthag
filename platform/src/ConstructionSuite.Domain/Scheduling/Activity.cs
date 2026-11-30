using ConstructionSuite.Domain.Common;

namespace ConstructionSuite.Domain.Scheduling;

public enum ActivityType { TaskDependent, StartMilestone, FinishMilestone }

public enum RelationshipType { FS, SS, FF, SF }

/// <summary>P6 primary constraints.</summary>
public enum ConstraintType
{
    None,
    StartOnOrAfter,    // SNET
    StartOnOrBefore,   // SNLT
    FinishOnOrAfter,   // FNET
    FinishOnOrBefore,  // FNLT
    MandatoryStart,    // MSO
    MandatoryFinish    // MFO
}

public enum ActivityStatus { NotStarted, InProgress, Completed }

/// <summary>
/// A schedule activity. Durations are in working days of its calendar.
/// Early / late dates and floats are written by the scheduler (F9).
/// Dates are inclusive calendar dates, as P6 shows them.
/// </summary>
public class Activity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProjectId { get; set; }
    public Guid WbsNodeId { get; set; }
    /// <summary>Activity ID, unique in the project, e.g. "A1000".</summary>
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public ActivityType Type { get; set; } = ActivityType.TaskDependent;
    public Guid CalendarId { get; set; }

    public int OriginalDuration { get; set; }
    public int RemainingDuration { get; set; }
    public DateOnly? ActualStart { get; set; }
    public DateOnly? ActualFinish { get; set; }

    public ConstraintType Constraint { get; set; } = ConstraintType.None;
    public DateOnly? ConstraintDate { get; set; }

    /// <summary>Where the work happens in the physical hierarchy (floor, structure, unit...).</summary>
    public Guid? HierarchyNodeId { get; set; }
    public string? DisciplineCode { get; set; }

    // Scheduler output
    public DateOnly? EarlyStart { get; set; }
    public DateOnly? EarlyFinish { get; set; }
    public DateOnly? LateStart { get; set; }
    public DateOnly? LateFinish { get; set; }
    public int? TotalFloat { get; set; }
    public int? FreeFloat { get; set; }
    public bool IsCritical { get; set; }

    public bool IsMilestone => Type != ActivityType.TaskDependent;

    public ActivityStatus Status => ActualFinish is not null ? ActivityStatus.Completed
        : ActualStart is not null ? ActivityStatus.InProgress : ActivityStatus.NotStarted;

    /// <summary>Duration percent complete: (original − remaining) ÷ original.</summary>
    public decimal PercentComplete => Status == ActivityStatus.Completed ? 100
        : OriginalDuration == 0 ? 0
        : Math.Round(100m * Math.Max(0, OriginalDuration - RemainingDuration) / OriginalDuration, 1);

    public void Validate()
    {
        Codes.Validate(Code, "Activity ID");
        if (string.IsNullOrWhiteSpace(Name)) throw new DomainException("Activity name is required.");
        if (OriginalDuration is < 0 or > 5000) throw new DomainException("Duration must be between 0 and 5000 working days.");
        if (IsMilestone && OriginalDuration != 0) throw new DomainException("Milestones have zero duration.");
        if (!IsMilestone && OriginalDuration == 0) throw new DomainException("A task needs a duration of at least 1 day; use a milestone for zero.");
        if (RemainingDuration < 0 || RemainingDuration > 5000) throw new DomainException("Remaining duration must be between 0 and 5000.");
        if (ActualFinish is not null && ActualStart is null) throw new DomainException("An activity cannot finish before it has started.");
        if (ActualFinish < ActualStart) throw new DomainException("Actual finish cannot be before actual start.");
        if ((Constraint == ConstraintType.None) != (ConstraintDate is null))
            throw new DomainException(Constraint == ConstraintType.None
                ? "A constraint date needs a constraint type."
                : $"Constraint {Constraint} needs a date.");
    }
}

/// <summary>Logic link between two activities, with lag in working days of the predecessor's calendar.</summary>
public class ActivityRelationship
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProjectId { get; set; }
    public Guid PredecessorId { get; set; }
    public Guid SuccessorId { get; set; }
    public RelationshipType Type { get; set; } = RelationshipType.FS;
    public int Lag { get; set; }
}

/// <summary>Per-project schedule options and the result summary of the last run.</summary>
public class ScheduleSettings
{
    public Guid ProjectId { get; set; }
    /// <summary>Progress is reported up to this date; remaining work starts on or after it.</summary>
    public DateOnly DataDate { get; set; }
    public Guid DefaultCalendarId { get; set; }
    /// <summary>Optional project deadline. Late dates are computed back from it, so float can go negative.</summary>
    public DateOnly? MustFinishBy { get; set; }
    /// <summary>Activities with total float at or below this are critical (P6 default 0).</summary>
    public int CriticalFloatThreshold { get; set; }
    public int NextActivityNumber { get; set; } = 1000;
    public int ActivityNumberStep { get; set; } = 10;
    public string ActivityPrefix { get; set; } = "A";

    public DateTime? ScheduledAtUtc { get; set; }
    public DateOnly? ScheduledStart { get; set; }
    public DateOnly? ScheduledFinish { get; set; }
}
