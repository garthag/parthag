using ConstructionSuite.Domain.Common;
using ConstructionSuite.Domain.Scheduling;

namespace ConstructionSuite.Tests;

/// <summary>Hand-checked CPM cases on a Mon–Fri calendar starting Mon 4 Jan 2027.</summary>
public class CpmSchedulerTests
{
    private static readonly WorkCalendar FiveDay = new()
    {
        Code = "5D", Name = "Mon–Fri", WorkWeek = "1111100",
        Holidays = [new CalendarHoliday { Date = new DateOnly(2027, 1, 26), Name = "Republic Day" }]
    };

    private static DateOnly D(int month, int day) => new(2027, month, day);

    private sealed class Net
    {
        public List<Activity> A { get; } = [];
        public List<ActivityRelationship> R { get; } = [];
        public ScheduleSettings S { get; } = new() { DataDate = D(1, 4), DefaultCalendarId = FiveDay.Id };

        public Activity Task(string code, int dur, ActivityType type = ActivityType.TaskDependent)
        {
            var a = new Activity { Code = code, Name = code, Type = type, OriginalDuration = dur, RemainingDuration = dur, CalendarId = FiveDay.Id };
            A.Add(a);
            return a;
        }

        public void Link(Activity p, Activity s, RelationshipType t = RelationshipType.FS, int lag = 0) =>
            R.Add(new ActivityRelationship { PredecessorId = p.Id, SuccessorId = s.Id, Type = t, Lag = lag });

        public ScheduleResult Run() => CpmScheduler.Schedule(A, R, new Dictionary<Guid, WorkCalendar> { [FiveDay.Id] = FiveDay }, S);
    }

    private static void Dates(Activity a, DateOnly es, DateOnly ef)
    {
        Assert.Equal(es, a.EarlyStart);
        Assert.Equal(ef, a.EarlyFinish);
    }

    private static (Net n, Activity a, Activity b, Activity c, Activity d) Diamond()
    {
        var n = new Net();
        var a = n.Task("A", 5); var b = n.Task("B", 3); var c = n.Task("C", 2); var d = n.Task("D", 1);
        n.Link(a, b); n.Link(a, c); n.Link(b, d); n.Link(c, d);
        return (n, a, b, c, d);
    }

    [Fact]
    public void Forward_and_backward_pass_with_float()
    {
        var (n, a, b, c, d) = Diamond();
        var r = n.Run();

        Dates(a, D(1, 4), D(1, 8));
        Dates(b, D(1, 11), D(1, 13));
        Dates(c, D(1, 11), D(1, 12));
        Dates(d, D(1, 14), D(1, 14));
        Assert.Equal(D(1, 14), r.ProjectFinish);

        Assert.Equal(1, c.TotalFloat);
        Assert.Equal(1, c.FreeFloat);
        Assert.Equal(D(1, 12), c.LateStart);
        Assert.Equal(D(1, 13), c.LateFinish);
        Assert.All([a, b, d], x => Assert.True(x.IsCritical));
        Assert.False(c.IsCritical);
        Assert.Equal(3, r.Critical);
    }

    [Fact]
    public void Work_spans_weekends_and_holidays()
    {
        var n = new Net();
        n.S.DataDate = D(1, 6); // Wednesday
        var a = n.Task("A", 5);
        var h = n.Task("H", 3);
        h.Constraint = ConstraintType.StartOnOrAfter; h.ConstraintDate = D(1, 25); // Mon, Tue 26 is a holiday
        n.Run();

        Dates(a, D(1, 6), D(1, 12)); // Wed Thu Fri | Mon Tue
        Dates(h, D(1, 25), D(1, 28)); // Mon | Wed Thu
    }

    [Theory]
    [InlineData(RelationshipType.FS, 2, 1, 18, 1, 19)] // B finishes Wed 13 → Thu, Fri lag → Mon 18
    [InlineData(RelationshipType.SS, 2, 1, 13, 1, 14)] // B starts Mon 11 → +2 → Wed 13
    [InlineData(RelationshipType.FF, 0, 1, 12, 1, 13)] // finish with B on Wed 13
    [InlineData(RelationshipType.SF, 3, 1, 12, 1, 13)] // finish ≥ B start + 3 days (end of Wed 13)
    [InlineData(RelationshipType.FS, -1, 1, 13, 1, 14)] // lead of one day
    public void Relationship_types_and_lags(RelationshipType type, int lag, int sm, int sd, int fm, int fd)
    {
        var (n, _, b, _, _) = Diamond();
        var x = n.Task("X", 2);
        n.Link(b, x, type, lag);
        n.Run();
        Dates(x, D(sm, sd), D(fm, fd));
    }

    [Fact]
    public void Milestones()
    {
        var (n, a, b, _, _) = Diamond();
        var start = n.Task("MS", 0, ActivityType.StartMilestone);
        var finish = n.Task("MF", 0, ActivityType.FinishMilestone);
        n.Link(a, start);
        n.Link(b, finish);
        n.Run();

        Dates(start, D(1, 11), D(1, 11));
        Dates(finish, D(1, 13), D(1, 13));
    }

    [Fact]
    public void Finish_on_or_before_constraint_gives_negative_float()
    {
        var (n, a, b, c, d) = Diamond();
        d.Constraint = ConstraintType.FinishOnOrBefore; d.ConstraintDate = D(1, 13);
        n.Run();

        Assert.Equal(-1, d.TotalFloat);
        Assert.Equal(-1, b.TotalFloat);
        Assert.Equal(-1, a.TotalFloat);
        Assert.Equal(0, c.TotalFloat);
    }

    [Fact]
    public void Must_finish_by_adds_float_to_every_path()
    {
        var (n, a, b, c, d) = Diamond();
        n.S.MustFinishBy = D(1, 15);
        var r = n.Run();

        Assert.Equal(1, d.TotalFloat);
        Assert.Equal(2, c.TotalFloat);
        Assert.Equal(0, r.Critical);
        Assert.Empty(r.Warnings);
    }

    [Fact]
    public void Late_deadline_is_reported()
    {
        var (n, _, _, _, _) = Diamond();
        n.S.MustFinishBy = D(1, 12);
        var r = n.Run();
        Assert.Contains("after the must-finish-by date", Assert.Single(r.Warnings));
    }

    [Fact]
    public void Mandatory_start_overrides_logic()
    {
        var (n, _, b, _, _) = Diamond();
        b.Constraint = ConstraintType.MandatoryStart; b.ConstraintDate = D(1, 6);
        n.Run();
        Dates(b, D(1, 6), D(1, 8));
    }

    [Fact]
    public void Progress_uses_data_date_and_retained_logic()
    {
        var (n, a, b, c, d) = Diamond();
        n.S.DataDate = D(1, 13);
        a.ActualStart = D(1, 4); a.ActualFinish = D(1, 8); a.RemainingDuration = 0;
        b.ActualStart = D(1, 11); b.RemainingDuration = 2;
        n.Run();

        Dates(a, D(1, 4), D(1, 8));
        Assert.Null(a.TotalFloat);
        Dates(b, D(1, 11), D(1, 14)); // remaining 2 days from data date Wed 13
        Dates(c, D(1, 13), D(1, 14)); // not started: cannot start before the data date
        Dates(d, D(1, 15), D(1, 15));
        Assert.Equal(33.3m, b.PercentComplete);
    }

    [Fact]
    public void Loops_are_reported()
    {
        var (n, a, _, _, d) = Diamond();
        n.Link(d, a);
        var ex = Assert.Throws<DomainException>(() => n.Run());
        Assert.Contains("loop", ex.Message);
        Assert.Contains("A, B, C, D", ex.Message);
    }

    [Fact]
    public void Calendar_shift_and_count()
    {
        // Fri 8 Jan boundary + 1 working day = end of Mon 11 (boundary Tue 12)
        Assert.Equal(D(1, 12), FiveDay.Shift(D(1, 8).AddDays(1), 1));
        Assert.Equal(D(1, 8), FiveDay.Shift(D(1, 11), -1));
        Assert.Equal(5, FiveDay.WorkDaysBetween(D(1, 4), D(1, 11)));
        Assert.Equal(-5, FiveDay.WorkDaysBetween(D(1, 11), D(1, 4)));
        Assert.Equal(4, FiveDay.WorkDaysBetween(D(1, 25), D(2, 1))); // holiday on the 26th
    }
}
