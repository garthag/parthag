using ConstructionSuite.Domain.Common;

namespace ConstructionSuite.Domain.Scheduling;

/// <summary>
/// A working-day calendar, as in Primavera P6: which weekdays are worked, how
/// many hours a day, and the holidays. Global calendars have no project; project
/// calendars belong to one project.
/// </summary>
/// <remarks>
/// Scheduling works in whole days. A <em>boundary</em> is the start of a day,
/// so an activity that works Mon–Wed has start boundary Mon and finish boundary Thu.
/// </remarks>
public class WorkCalendar
{
    public Guid Id { get; set; } = Guid.NewGuid();
    /// <summary>Null for a global calendar shared by all projects.</summary>
    public Guid? ProjectId { get; set; }
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    /// <summary>Seven characters Monday → Sunday, '1' = working, e.g. "1111110" for a 6-day week.</summary>
    public string WorkWeek { get; set; } = "1111110";
    public decimal HoursPerDay { get; set; } = 8;
    public List<CalendarHoliday> Holidays { get; set; } = [];

    private HashSet<DateOnly>? _holidaySet;
    private const int SearchLimit = 3660; // ten years: a calendar with no working days fails fast

    public void Validate()
    {
        Codes.Validate(Code, "Calendar code");
        if (string.IsNullOrWhiteSpace(Name)) throw new DomainException("Calendar name is required.");
        if (WorkWeek.Length != 7 || WorkWeek.Any(c => c is not ('0' or '1')))
            throw new DomainException("Work week must be seven 0/1 characters, Monday to Sunday (e.g. 1111110).");
        if (!WorkWeek.Contains('1')) throw new DomainException("A calendar needs at least one working day a week.");
        if (HoursPerDay is <= 0 or > 24) throw new DomainException("Hours per day must be between 0 and 24.");
    }

    public bool IsWorkDay(DateOnly d)
    {
        _holidaySet ??= Holidays.Select(h => h.Date).ToHashSet();
        var dow = ((int)d.DayOfWeek + 6) % 7; // Monday = 0
        return WorkWeek[dow] == '1' && !_holidaySet.Contains(d);
    }

    /// <summary>Forget cached holidays after editing <see cref="Holidays"/>.</summary>
    public void Refresh() => _holidaySet = null;

    /// <summary>The first working-day start at or after boundary <paramref name="b"/>.</summary>
    public DateOnly NextWorkStart(DateOnly b)
    {
        for (var i = 0; i < SearchLimit; i++, b = b.AddDays(1))
            if (IsWorkDay(b)) return b;
        throw new DomainException($"Calendar {Code} has no working day within ten years.");
    }

    /// <summary>The last working-day start at or before <paramref name="b"/>.</summary>
    public DateOnly PrevWorkStart(DateOnly b)
    {
        for (var i = 0; i < SearchLimit; i++, b = b.AddDays(-1))
            if (IsWorkDay(b)) return b;
        throw new DomainException($"Calendar {Code} has no working day within ten years.");
    }

    /// <summary>The latest working-day end boundary at or before <paramref name="b"/>.</summary>
    public DateOnly PrevWorkEnd(DateOnly b) => PrevWorkStart(b.AddDays(-1)).AddDays(1);

    /// <summary>The earliest working-day end boundary at or after <paramref name="b"/>.</summary>
    public DateOnly NextWorkEnd(DateOnly b) => IsWorkDay(b.AddDays(-1)) ? b : NextWorkStart(b).AddDays(1);

    /// <summary>Moves a boundary by <paramref name="days"/> working days (negative moves back).</summary>
    public DateOnly Shift(DateOnly b, int days)
    {
        if (days == 0) return b;
        if (days > 0)
        {
            var d = NextWorkStart(b);
            for (var n = 1; n < days; n++) d = NextWorkStart(d.AddDays(1));
            return d.AddDays(1);
        }
        var s = PrevWorkStart(b.AddDays(-1));
        for (var n = 1; n < -days; n++) s = PrevWorkStart(s.AddDays(-1));
        return s;
    }

    /// <summary>Working days in [a, b); negative when b is before a.</summary>
    public int WorkDaysBetween(DateOnly a, DateOnly b)
    {
        if (b < a) return -WorkDaysBetween(b, a);
        var n = 0;
        for (var d = a; d < b; d = d.AddDays(1)) if (IsWorkDay(d)) n++;
        return n;
    }
}

public class CalendarHoliday
{
    public Guid CalendarId { get; set; }
    public DateOnly Date { get; set; }
    public string Name { get; set; } = "";
}
