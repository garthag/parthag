namespace ConstructionSuite.Domain.Scheduling;

/// <summary>Global calendars shipped with the suite.</summary>
public static class CalendarCatalogue
{
    public const string SixDay = "6-DAY";

    /// <summary>Fixed-date national holidays in India (Republic Day, Independence Day, Gandhi Jayanti).</summary>
    private static IEnumerable<CalendarHoliday> NationalHolidays(Guid calendarId) =>
        Enumerable.Range(2026, 5).SelectMany(y => new[]
        {
            new CalendarHoliday { CalendarId = calendarId, Date = new DateOnly(y, 1, 26), Name = "Republic Day" },
            new CalendarHoliday { CalendarId = calendarId, Date = new DateOnly(y, 8, 15), Name = "Independence Day" },
            new CalendarHoliday { CalendarId = calendarId, Date = new DateOnly(y, 10, 2), Name = "Gandhi Jayanti" },
        });

    public static WorkCalendar[] Calendars()
    {
        var six = new WorkCalendar { Code = SixDay, Name = "6-day week, Mon–Sat, national holidays", WorkWeek = "1111110", HoursPerDay = 8 };
        six.Holidays.AddRange(NationalHolidays(six.Id));
        var five = new WorkCalendar { Code = "5-DAY", Name = "5-day week, Mon–Fri, national holidays", WorkWeek = "1111100", HoursPerDay = 8 };
        five.Holidays.AddRange(NationalHolidays(five.Id));
        var seven = new WorkCalendar { Code = "7-DAY", Name = "7-day continuous (curing, shutdowns)", WorkWeek = "1111111", HoursPerDay = 24 };
        return [six, five, seven];
    }
}
