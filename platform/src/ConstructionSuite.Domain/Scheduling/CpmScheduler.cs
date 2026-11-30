using ConstructionSuite.Domain.Common;

namespace ConstructionSuite.Domain.Scheduling;

public record ScheduleResult(
    DateOnly DataDate, DateOnly ProjectStart, DateOnly ProjectFinish, int Activities, int Critical,
    List<string> Warnings);

/// <summary>
/// Critical path method, P6-style, in whole working days:
/// forward pass from the data date (retained logic for in-progress work),
/// backward pass from the project finish or the must-finish-by date,
/// total float, free float and critical flag. Lag uses the predecessor's calendar.
/// Writes the results onto the activities.
/// </summary>
public static class CpmScheduler
{
    private sealed class Node(Activity a, WorkCalendar cal)
    {
        public Activity A { get; } = a;
        public WorkCalendar Cal { get; } = cal;
        public List<(Node Other, ActivityRelationship Rel)> Preds { get; } = [];
        public List<(Node Other, ActivityRelationship Rel)> Succs { get; } = [];
        // Boundaries: start-of-day dates. Finish boundary = day after the last working day.
        public DateOnly ES, EF, LS, LF;
        public int Duration;
    }

    public static ScheduleResult Schedule(IReadOnlyList<Activity> activities, IReadOnlyList<ActivityRelationship> relationships,
        IReadOnlyDictionary<Guid, WorkCalendar> calendars, ScheduleSettings settings)
    {
        var warnings = new List<string>();
        var dataDate = settings.DataDate;
        if (activities.Count == 0)
            return new ScheduleResult(dataDate, dataDate, dataDate, 0, 0, ["The project has no activities."]);

        var nodes = activities.ToDictionary(a => a.Id, a => new Node(a,
            calendars.TryGetValue(a.CalendarId, out var c) ? c
                : throw new DomainException($"Activity {a.Code} uses a calendar that does not exist.")));
        foreach (var r in relationships)
        {
            if (!nodes.TryGetValue(r.PredecessorId, out var p) || !nodes.TryGetValue(r.SuccessorId, out var s)) continue;
            p.Succs.Add((s, r));
            s.Preds.Add((p, r));
        }

        var order = TopologicalOrder(nodes.Values.ToList());

        // ---------- Forward pass ----------
        foreach (var n in order)
        {
            var a = n.A;
            var cal = n.Cal;
            if (a.Status == ActivityStatus.Completed)
            {
                n.ES = a.ActualStart!.Value;
                n.EF = a.ActualFinish!.Value.AddDays(1);
                n.Duration = 0;
                continue;
            }

            DateOnly esCand = dataDate;
            DateOnly? efCand = null;
            foreach (var (p, r) in n.Preds)
            {
                var pc = p.Cal;
                switch (r.Type)
                {
                    case RelationshipType.FS: esCand = Max(esCand, pc.Shift(p.EF, r.Lag)); break;
                    case RelationshipType.SS: esCand = Max(esCand, pc.Shift(p.ES, r.Lag)); break;
                    case RelationshipType.FF: efCand = Max(efCand, pc.Shift(p.EF, r.Lag)); break;
                    case RelationshipType.SF: efCand = Max(efCand, pc.Shift(p.ES, r.Lag)); break;
                }
            }

            var cd = a.ConstraintDate;
            switch (a.Constraint)
            {
                case ConstraintType.StartOnOrAfter: esCand = Max(esCand, cd!.Value); break;
                case ConstraintType.FinishOnOrAfter: efCand = Max(efCand, cd!.Value.AddDays(1)); break;
                case ConstraintType.MandatoryStart: esCand = cd!.Value; break;
            }

            if (a.Status == ActivityStatus.InProgress)
            {
                // Retained logic: the remaining work waits for the data date and unfinished predecessors.
                n.ES = a.ActualStart!.Value;
                n.Duration = a.RemainingDuration;
                n.EF = n.Duration == 0 ? Max(dataDate, n.ES.AddDays(1)) : cal.Shift(cal.NextWorkStart(esCand), n.Duration);
                continue;
            }

            n.Duration = a.IsMilestone ? 0 : a.RemainingDuration;
            switch (a.Type)
            {
                case ActivityType.StartMilestone:
                    n.ES = n.EF = cal.NextWorkStart(Max(esCand, efCand));
                    break;
                case ActivityType.FinishMilestone:
                    n.ES = n.EF = cal.NextWorkEnd(Max(esCand, efCand));
                    break;
                default:
                    n.ES = cal.NextWorkStart(esCand);
                    n.EF = cal.Shift(n.ES, n.Duration);
                    if (efCand is { } fe && fe > n.EF)
                    {
                        n.EF = cal.NextWorkEnd(fe);
                        n.ES = cal.Shift(n.EF, -n.Duration);
                    }
                    break;
            }
            if (a.Constraint == ConstraintType.MandatoryFinish)
            {
                n.EF = cd!.Value.AddDays(1);
                n.ES = a.IsMilestone ? n.EF : cal.Shift(n.EF, -n.Duration);
            }
        }

        var projectStart = order.Min(n => n.ES);
        var projectFinish = order.Max(n => n.EF);
        var lateBound = settings.MustFinishBy is { } mfb ? mfb.AddDays(1) : projectFinish;
        if (settings.MustFinishBy is { } deadline && projectFinish > lateBound)
            warnings.Add($"Forecast finish {projectFinish.AddDays(-1):dd-MM-yyyy} is after the must-finish-by date {deadline:dd-MM-yyyy}; critical activities have negative float.");

        // ---------- Backward pass ----------
        for (var i = order.Count - 1; i >= 0; i--)
        {
            var n = order[i];
            var a = n.A;
            var cal = n.Cal;
            if (a.Status == ActivityStatus.Completed)
            {
                n.LS = n.ES;
                n.LF = n.EF;
                continue;
            }

            DateOnly lfCand = lateBound;
            DateOnly? lsCand = null;
            foreach (var (s, r) in n.Succs)
            {
                switch (r.Type)
                {
                    case RelationshipType.FS: lfCand = Min(lfCand, cal.Shift(s.LS, -r.Lag)); break;
                    case RelationshipType.SS: lsCand = Min(lsCand, cal.Shift(s.LS, -r.Lag)); break;
                    case RelationshipType.FF: lfCand = Min(lfCand, cal.Shift(s.LF, -r.Lag)); break;
                    case RelationshipType.SF: lsCand = Min(lsCand, cal.Shift(s.LF, -r.Lag)); break;
                }
            }

            var cd = a.ConstraintDate;
            switch (a.Constraint)
            {
                case ConstraintType.FinishOnOrBefore: lfCand = Min(lfCand, cd!.Value.AddDays(1)); break;
                case ConstraintType.StartOnOrBefore: lsCand = Min(lsCand, cd!.Value); break;
            }

            if (a.Status == ActivityStatus.InProgress)
            {
                // Already started, so start-type links (SS, SF) no longer hold it back.
                n.LF = cal.PrevWorkEnd(lfCand);
                n.LS = n.Duration == 0 ? n.LF : cal.Shift(n.LF, -n.Duration);
                continue;
            }

            switch (a.Type)
            {
                case ActivityType.StartMilestone:
                    n.LS = n.LF = cal.PrevWorkStart(Min(lfCand, lsCand ?? lfCand));
                    break;
                case ActivityType.FinishMilestone:
                    n.LS = n.LF = cal.PrevWorkEnd(Min(lfCand, lsCand ?? lfCand));
                    break;
                default:
                    n.LF = cal.PrevWorkEnd(lfCand);
                    n.LS = cal.Shift(n.LF, -n.Duration);
                    if (lsCand is { } ls && ls < n.LS)
                    {
                        n.LS = cal.PrevWorkStart(ls);
                        n.LF = cal.Shift(n.LS, n.Duration);
                    }
                    break;
            }
            if (a.Constraint == ConstraintType.MandatoryStart)
            {
                n.LS = cd!.Value;
                n.LF = a.IsMilestone ? n.LS : cal.Shift(n.LS, n.Duration);
            }
            else if (a.Constraint == ConstraintType.MandatoryFinish)
            {
                n.LF = cd!.Value.AddDays(1);
                n.LS = a.IsMilestone ? n.LF : cal.Shift(n.LF, -n.Duration);
            }
        }

        // ---------- Floats and results ----------
        var critical = 0;
        foreach (var n in order)
        {
            var a = n.A;
            var cal = n.Cal;
            if (a.Status == ActivityStatus.Completed)
            {
                a.EarlyStart = a.LateStart = a.ActualStart;
                a.EarlyFinish = a.LateFinish = a.ActualFinish;
                a.TotalFloat = a.FreeFloat = null;
                a.IsCritical = false;
                continue;
            }

            var tf = cal.WorkDaysBetween(n.EF, n.LF);
            var ff = n.Succs.Count == 0
                ? cal.WorkDaysBetween(n.EF, lateBound)
                : n.Succs.Min(x => FreeFloatTo(n, x.Other, x.Rel));
            a.TotalFloat = tf;
            a.FreeFloat = Math.Min(Math.Max(ff, 0), Math.Max(tf, 0));
            a.IsCritical = tf <= settings.CriticalFloatThreshold;
            if (a.IsCritical) critical++;

            (a.EarlyStart, a.EarlyFinish) = Display(a, n.ES, n.EF);
            (a.LateStart, a.LateFinish) = Display(a, n.LS, n.LF);
        }

        return new ScheduleResult(dataDate, projectStart, projectFinish.AddDays(-1), order.Count, critical, warnings);
    }

    /// <summary>How far this activity can slip before it delays one successor's early date.</summary>
    private static int FreeFloatTo(Node n, Node s, ActivityRelationship r)
    {
        var cal = n.Cal;
        return r.Type switch
        {
            RelationshipType.FS => cal.WorkDaysBetween(cal.Shift(n.EF, r.Lag), s.ES),
            RelationshipType.SS => cal.WorkDaysBetween(cal.Shift(n.ES, r.Lag), s.ES),
            RelationshipType.FF => cal.WorkDaysBetween(cal.Shift(n.EF, r.Lag), s.EF),
            RelationshipType.SF => cal.WorkDaysBetween(cal.Shift(n.ES, r.Lag), s.EF),
            _ => 0
        };
    }

    /// <summary>Boundaries → inclusive dates as P6 shows them.</summary>
    private static (DateOnly Start, DateOnly Finish) Display(Activity a, DateOnly start, DateOnly finish) => a.Type switch
    {
        ActivityType.StartMilestone => (start, start),
        ActivityType.FinishMilestone => (finish.AddDays(-1), finish.AddDays(-1)),
        _ => (start, finish > start ? finish.AddDays(-1) : start)
    };

    private static List<Node> TopologicalOrder(List<Node> nodes)
    {
        var indegree = nodes.ToDictionary(n => n, n => n.Preds.Count);
        var queue = new Queue<Node>(nodes.Where(n => indegree[n] == 0).OrderBy(n => n.A.Code, StringComparer.Ordinal));
        var order = new List<Node>(nodes.Count);
        while (queue.Count > 0)
        {
            var n = queue.Dequeue();
            order.Add(n);
            foreach (var (s, _) in n.Succs)
                if (--indegree[s] == 0) queue.Enqueue(s);
        }
        if (order.Count != nodes.Count)
        {
            var loop = nodes.Where(n => indegree[n] > 0).Select(n => n.A.Code).Order().Take(10);
            throw new DomainException($"The logic has a loop. Activities involved: {string.Join(", ", loop)}.");
        }
        return order;
    }

    private static DateOnly Max(DateOnly a, DateOnly b) => a > b ? a : b;
    private static DateOnly Max(DateOnly a, DateOnly? b) => b is { } v && v > a ? v : a;
    private static DateOnly? Max(DateOnly? a, DateOnly b) => a is { } v && v > b ? v : b;
    private static DateOnly Min(DateOnly a, DateOnly b) => a < b ? a : b;
    private static DateOnly? Min(DateOnly? a, DateOnly b) => a is { } v && v < b ? v : b;
}
