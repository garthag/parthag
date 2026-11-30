using ConstructionSuite.Domain.Common;
using ConstructionSuite.Domain.Hierarchy;
using ConstructionSuite.Domain.Scheduling;
using ConstructionSuite.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace ConstructionSuite.Infrastructure.Services;

/// <summary>
/// Module 2, P6-style planning: calendars, schedule settings, WBS, activities,
/// relationships, progress, repeated activity sets (fragnets), scheduling (F9) and the Gantt view.
/// A project's planning data is created on first use: settings with the 6-day calendar and
/// a root WBS element carrying the project code.
/// </summary>
public class PlanningService(AppDbContext db)
{
    // =============== Setup ===============

    private async Task<(ScheduleSettings Settings, WbsNode Root)> EnsureSetupAsync(Guid projectId, CancellationToken ct)
    {
        var project = await db.Projects.AsNoTracking().Where(p => p.Id == projectId)
                          .Select(p => new { p.Code, p.Name, p.PlannedStart }).FirstOrDefaultAsync(ct)
                      ?? throw new NotFoundException($"Project {projectId} not found.");

        var settings = await db.ScheduleSettings.FirstOrDefaultAsync(s => s.ProjectId == projectId, ct);
        if (settings is null)
        {
            var calendar = await db.Calendars.Where(c => c.ProjectId == null && c.Code == CalendarCatalogue.SixDay)
                .Select(c => c.Id).FirstAsync(ct);
            settings = new ScheduleSettings
            {
                ProjectId = projectId,
                DataDate = project.PlannedStart ?? DateOnly.FromDateTime(DateTime.UtcNow),
                DefaultCalendarId = calendar
            };
            db.ScheduleSettings.Add(settings);
        }

        var root = await db.Wbs.FirstOrDefaultAsync(w => w.ProjectId == projectId && w.ParentId == null, ct);
        if (root is null)
        {
            root = new WbsNode { ProjectId = projectId, Code = project.Code, Name = project.Name, Path = project.Code };
            db.Wbs.Add(root);
        }
        await db.SaveChangesAsync(ct);
        return (settings, root);
    }

    /// <summary>Keeps the WBS root in step when the project code or name changes.</summary>
    internal async Task SyncRootAsync(Guid projectId, string code, string name, CancellationToken ct)
    {
        var root = await db.Wbs.FirstOrDefaultAsync(w => w.ProjectId == projectId && w.ParentId == null, ct);
        if (root is null) return;
        root.Name = name;
        if (root.Code == code) return;
        await RewriteWbsPathsAsync(root, code, 0, ct);
        root.Code = code;
    }

    // =============== Calendars & settings ===============

    public async Task<List<CalendarDto>> CalendarsAsync(Guid projectId, CancellationToken ct = default)
    {
        await EnsureSetupAsync(projectId, ct);
        var list = await db.Calendars.AsNoTracking().Include(c => c.Holidays)
            .Where(c => c.ProjectId == null || c.ProjectId == projectId).OrderBy(c => c.ProjectId != null).ThenBy(c => c.Code)
            .ToListAsync(ct);
        return list.Select(ToDto).ToList();
    }

    public async Task<CalendarDto> CreateCalendarAsync(Guid projectId, CreateCalendarRequest r, CancellationToken ct = default)
    {
        await EnsureSetupAsync(projectId, ct);
        var cal = new WorkCalendar
        {
            ProjectId = projectId, Code = Codes.Normalise(r.Code, "Calendar code"), Name = r.Name?.Trim() ?? "",
            WorkWeek = r.WorkWeek, HoursPerDay = r.HoursPerDay
        };
        cal.Validate();
        if (await db.Calendars.AnyAsync(c => (c.ProjectId == projectId || c.ProjectId == null) && c.Code == cal.Code, ct))
            throw new ConflictException($"Calendar '{cal.Code}' already exists.");
        foreach (var h in (r.Holidays ?? []).DistinctBy(h => h.Date))
            cal.Holidays.Add(new CalendarHoliday { CalendarId = cal.Id, Date = h.Date, Name = h.Name });
        db.Calendars.Add(cal);
        await db.SaveChangesAsync(ct);
        return ToDto(cal);
    }

    public async Task<ScheduleSettingsDto> SettingsAsync(Guid projectId, CancellationToken ct = default)
    {
        var (s, _) = await EnsureSetupAsync(projectId, ct);
        var cal = await db.Calendars.Where(c => c.Id == s.DefaultCalendarId).Select(c => c.Code).FirstAsync(ct);
        return ToDto(s, cal);
    }

    public async Task<ScheduleSettingsDto> UpdateSettingsAsync(Guid projectId, UpdateScheduleSettingsRequest r, CancellationToken ct = default)
    {
        var (s, _) = await EnsureSetupAsync(projectId, ct);
        s.DataDate = r.DataDate;
        s.MustFinishBy = r.MustFinishBy;
        if (r.CriticalFloatThreshold is < -1000 or > 1000) throw new DomainException("Critical float threshold is out of range.");
        s.CriticalFloatThreshold = r.CriticalFloatThreshold;
        if (r.DefaultCalendarCode is not null) s.DefaultCalendarId = (await CalendarByCodeAsync(projectId, r.DefaultCalendarCode, ct)).Id;
        if (r.ActivityPrefix is not null)
        {
            var prefix = r.ActivityPrefix.Trim().ToUpperInvariant();
            if (prefix.Length > 10 || prefix.Any(c => !char.IsLetterOrDigit(c) && c != '-'))
                throw new DomainException("Activity ID prefix may use up to 10 letters, digits or '-'.");
            s.ActivityPrefix = prefix;
        }
        if (r.ActivityNumberStep is { } step)
        {
            if (step is < 1 or > 1000) throw new DomainException("Activity ID step must be between 1 and 1000.");
            s.ActivityNumberStep = step;
        }
        await db.SaveChangesAsync(ct);
        return await SettingsAsync(projectId, ct);
    }

    // =============== WBS ===============

    public async Task<List<WbsTreeDto>> WbsTreeAsync(Guid projectId, CancellationToken ct = default)
    {
        await EnsureSetupAsync(projectId, ct);
        var wbs = await db.Wbs.AsNoTracking().Where(w => w.ProjectId == projectId).ToListAsync(ct);
        var acts = await db.Activities.AsNoTracking().Where(a => a.ProjectId == projectId).ToListAsync(ct);
        var byParent = wbs.ToLookup(w => w.ParentId);
        var actsByWbs = acts.ToLookup(a => a.WbsNodeId);

        (WbsTreeDto Dto, List<Activity> All) Build(WbsNode w)
        {
            var kids = byParent[w.Id].OrderBy(x => x.SortOrder).ThenBy(x => x.Code).Select(Build).ToList();
            var all = actsByWbs[w.Id].Concat(kids.SelectMany(k => k.All)).ToList();
            var dto = new WbsTreeDto(w.Id, w.Code, w.Name, w.Path, w.Depth, w.HierarchyNodeId, all.Count,
                all.Min(a => a.EarlyStart), all.Max(a => a.EarlyFinish), Rollup(all), kids.Select(k => k.Dto).ToList());
            return (dto, all);
        }
        return byParent[null].Select(w => Build(w).Dto).ToList();
    }

    public async Task<WbsDto> AddWbsAsync(Guid projectId, CreateWbsRequest r, CancellationToken ct = default)
    {
        await EnsureSetupAsync(projectId, ct);
        var parent = await WbsAsync(projectId, r.ParentId, ct);
        var node = await NewWbsAsync(parent, r.Code, r.Name, r.HierarchyNodeId, ct);
        await db.SaveChangesAsync(ct);
        return ToDto(node);
    }

    public async Task<WbsDto> UpdateWbsAsync(Guid projectId, Guid wbsId, UpdateWbsRequest r, CancellationToken ct = default)
    {
        var w = await WbsAsync(projectId, wbsId, ct, tracked: true);
        var code = WbsNode.Normalise(r.Code);
        if (w.ParentId is null && code != w.Code)
            throw new DomainException("The root WBS code is the project code; change it on the project instead.");
        if (string.IsNullOrWhiteSpace(r.Name)) throw new DomainException("WBS name is required.");
        if (r.HierarchyNodeId is { } h) await EnsureHierarchyNodeAsync(projectId, h, ct);
        if (code != w.Code)
        {
            var parentPath = w.Path[..w.Path.LastIndexOf('.')];
            if (await db.Wbs.AnyAsync(x => x.ProjectId == projectId && x.Path == WbsNode.BuildPath(parentPath, code), ct))
                throw new ConflictException($"WBS '{code}' already exists under {parentPath}.");
            await RewriteWbsPathsAsync(w, WbsNode.BuildPath(parentPath, code), w.Depth, ct);
            w.Code = code;
        }
        w.Name = r.Name.Trim();
        w.HierarchyNodeId = r.HierarchyNodeId;
        await db.SaveChangesAsync(ct);
        return ToDto(w);
    }

    /// <summary>Deletes a WBS element and everything under it, activities included, when <paramref name="recursive"/>.</summary>
    public async Task<int> DeleteWbsAsync(Guid projectId, Guid wbsId, bool recursive, CancellationToken ct = default)
    {
        var w = await WbsAsync(projectId, wbsId, ct, tracked: true);
        if (w.ParentId is null) throw new DomainException("The root WBS element cannot be deleted.");
        var prefix = w.Path + ".";
        var branch = await db.Wbs.Where(x => x.ProjectId == projectId && x.Path.StartsWith(prefix)).ToListAsync(ct);
        branch.Add(w);
        var ids = branch.Select(x => x.Id).ToList();
        var acts = await db.Activities.Where(a => ids.Contains(a.WbsNodeId)).ToListAsync(ct);
        if ((branch.Count > 1 || acts.Count > 0) && !recursive)
            throw new ConflictException($"{w.Path} has {branch.Count - 1} WBS element(s) and {acts.Count} activity(ies) below it. Pass recursive=true to delete them.");

        await RemoveActivitiesAsync(acts, ct);
        foreach (var level in branch.GroupBy(x => x.Depth).OrderByDescending(g => g.Key))
        {
            db.Wbs.RemoveRange(level);
            await db.SaveChangesAsync(ct);
        }
        return branch.Count;
    }

    /// <summary>Creates WBS elements from the physical hierarchy (optionally under E/P/C phases).</summary>
    public async Task<List<WbsDto>> GenerateWbsAsync(Guid projectId, GenerateWbsRequest r, CancellationToken ct = default)
    {
        var (_, root) = await EnsureSetupAsync(projectId, ct);
        var types = r.NodeTypes.Select(t => t.Trim().ToUpperInvariant()).ToHashSet();
        if (types.Count == 0) throw new DomainException("Give at least one hierarchy node type to turn into WBS (e.g. AREA, UNIT, BUILDING, FLOOR).");

        var nodes = await db.Nodes.AsNoTracking().Where(n => n.ProjectId == projectId).OrderBy(n => n.Depth).ThenBy(n => n.SortOrder)
            .ToListAsync(ct);
        if (!string.IsNullOrWhiteSpace(r.Under))
        {
            var u = r.Under.TrimEnd('/');
            nodes = nodes.Where(n => n.Path == u || n.Path.StartsWith(u + "/")).ToList();
        }
        var created = new List<WbsNode>();

        async Task Mirror(WbsNode under)
        {
            var map = new Dictionary<Guid, WbsNode>(); // hierarchy node → WBS element created for it
            foreach (var n in nodes.Where(n => types.Contains(n.NodeTypeCode)))
            {
                // Nearest included ancestor becomes the parent; otherwise the phase / root.
                var parent = under;
                for (var p = n.ParentId; p is { } pid; p = nodes.FirstOrDefault(x => x.Id == pid)?.ParentId)
                    if (map.TryGetValue(pid, out var w)) { parent = w; break; }
                var existing = await db.Wbs.FirstOrDefaultAsync(x => x.ParentId == parent.Id && x.HierarchyNodeId == n.Id, ct)
                               ?? db.Wbs.Local.FirstOrDefault(x => x.ParentId == parent.Id && x.HierarchyNodeId == n.Id);
                if (existing is null)
                {
                    existing = await NewWbsAsync(parent, n.Code.Replace('.', '-'), n.Name, n.Id, ct);
                    created.Add(existing);
                }
                map[n.Id] = existing;
            }
        }

        if (r.Phases is { Count: > 0 })
        {
            foreach (var ph in r.Phases)
            {
                var code = WbsNode.Normalise(ph.Code);
                var phase = await db.Wbs.FirstOrDefaultAsync(x => x.ParentId == root.Id && x.Code == code, ct)
                            ?? db.Wbs.Local.FirstOrDefault(x => x.ParentId == root.Id && x.Code == code);
                if (phase is null)
                {
                    phase = await NewWbsAsync(root, code, ph.Name, null, ct);
                    created.Add(phase);
                }
                if (ph.MirrorHierarchy) await Mirror(phase);
            }
        }
        else await Mirror(root);

        await db.SaveChangesAsync(ct);
        return created.Select(ToDto).ToList();
    }

    // =============== Activities ===============

    public async Task<List<ActivityDto>> ActivitiesAsync(Guid projectId, string? wbsPath, bool? criticalOnly, CancellationToken ct = default)
    {
        await EnsureSetupAsync(projectId, ct);
        var q = db.Activities.AsNoTracking().Where(a => a.ProjectId == projectId);
        if (criticalOnly == true) q = q.Where(a => a.IsCritical);
        if (!string.IsNullOrWhiteSpace(wbsPath))
        {
            var p = wbsPath.TrimEnd('.');
            var ids = db.Wbs.Where(w => w.ProjectId == projectId && (w.Path == p || w.Path.StartsWith(p + "."))).Select(w => w.Id);
            q = q.Where(a => ids.Contains(a.WbsNodeId));
        }
        var list = await q.ToListAsync(ct);
        return await ToDtosAsync(projectId, list, ct);
    }

    public async Task<ActivityDto> ActivityAsync(Guid projectId, Guid id, CancellationToken ct = default) =>
        (await ToDtosAsync(projectId, [await ActivityEntityAsync(projectId, id, ct)], ct))[0];

    public async Task<ActivityDto> AddActivityAsync(Guid projectId, CreateActivityRequest r, CancellationToken ct = default)
    {
        var (settings, _) = await EnsureSetupAsync(projectId, ct);
        var a = await BuildActivityAsync(projectId, settings, r.WbsId, r.Code, r.Name, r.Type, r.OriginalDuration,
            r.CalendarCode, r.Constraint, r.ConstraintDate, r.HierarchyNodeId, r.DisciplineCode, ct);
        db.Activities.Add(a);
        foreach (var link in r.Predecessors ?? [])
        {
            var pred = await ActivityByCodeAsync(projectId, link.ActivityCode, ct);
            db.Relationships.Add(NewLink(projectId, pred, a, link.Type, link.Lag));
        }
        await db.SaveChangesAsync(ct);
        return await ActivityAsync(projectId, a.Id, ct);
    }

    public async Task<ActivityDto> UpdateActivityAsync(Guid projectId, Guid id, UpdateActivityRequest r, CancellationToken ct = default)
    {
        var a = await ActivityEntityAsync(projectId, id, ct, tracked: true);
        var code = Codes.Normalise(r.Code, "Activity ID");
        if (code != a.Code && await db.Activities.AnyAsync(x => x.ProjectId == projectId && x.Code == code, ct))
            throw new ConflictException($"Activity ID '{code}' is already used.");
        await WbsAsync(projectId, r.WbsId, ct);
        var wasStarted = a.Status != ActivityStatus.NotStarted;

        a.Code = code;
        a.Name = r.Name?.Trim() ?? "";
        a.WbsNodeId = r.WbsId;
        a.Type = r.Type;
        if (!wasStarted || a.RemainingDuration == a.OriginalDuration) a.RemainingDuration = r.OriginalDuration;
        a.OriginalDuration = r.OriginalDuration;
        if (r.CalendarCode is not null) a.CalendarId = (await CalendarByCodeAsync(projectId, r.CalendarCode, ct)).Id;
        a.Constraint = r.Constraint;
        a.ConstraintDate = r.ConstraintDate;
        await SetLocationAsync(projectId, a, r.HierarchyNodeId, r.DisciplineCode, ct);
        if (a.Status == ActivityStatus.Completed) a.RemainingDuration = 0;
        a.Validate();
        await db.SaveChangesAsync(ct);
        return await ActivityAsync(projectId, id, ct);
    }

    public async Task DeleteActivityAsync(Guid projectId, Guid id, CancellationToken ct = default)
    {
        var a = await ActivityEntityAsync(projectId, id, ct, tracked: true);
        await RemoveActivitiesAsync([a], ct);
    }

    /// <summary>Records progress as of the data date: actual start / finish and remaining duration.</summary>
    public async Task<ActivityDto> UpdateProgressAsync(Guid projectId, Guid id, ProgressRequest r, CancellationToken ct = default)
    {
        var (settings, _) = await EnsureSetupAsync(projectId, ct);
        var a = await ActivityEntityAsync(projectId, id, ct, tracked: true);
        if (r.ActualStart > settings.DataDate || r.ActualFinish > settings.DataDate)
            throw new DomainException($"Actual dates cannot be after the data date ({settings.DataDate:dd-MM-yyyy}). Move the data date forward first.");

        a.ActualStart = r.ActualStart;
        a.ActualFinish = r.ActualFinish;
        a.RemainingDuration = a.Status switch
        {
            ActivityStatus.Completed => 0,
            ActivityStatus.NotStarted => a.OriginalDuration,
            _ => r.RemainingDuration ?? a.RemainingDuration
        };
        if (a.Status == ActivityStatus.InProgress && a.IsMilestone)
            throw new DomainException("A milestone is either not started or complete; give an actual finish equal to its actual start.");
        if (a.IsMilestone && a.ActualFinish is { } f && a.ActualStart != f)
            throw new DomainException("A milestone's actual start and finish are the same day.");
        a.Validate();
        await db.SaveChangesAsync(ct);
        return await ActivityAsync(projectId, id, ct);
    }

    // =============== Relationships ===============

    public async Task<List<LinkDto>> RelationshipsAsync(Guid projectId, CancellationToken ct = default)
    {
        await EnsureSetupAsync(projectId, ct);
        var codes = await db.Activities.AsNoTracking().Where(a => a.ProjectId == projectId).ToDictionaryAsync(a => a.Id, a => a.Code, ct);
        var rels = await db.Relationships.AsNoTracking().Where(r => r.ProjectId == projectId).ToListAsync(ct);
        return rels.Select(r => ToDto(r, codes)).OrderBy(l => l.PredecessorCode).ThenBy(l => l.SuccessorCode).ToList();
    }

    public async Task<LinkDto> AddRelationshipAsync(Guid projectId, CreateRelationshipRequest r, CancellationToken ct = default)
    {
        await EnsureSetupAsync(projectId, ct);
        var pred = await ActivityByCodeAsync(projectId, r.PredecessorCode, ct);
        var succ = await ActivityByCodeAsync(projectId, r.SuccessorCode, ct);
        var link = NewLink(projectId, pred, succ, r.Type, r.Lag);
        if (await db.Relationships.AnyAsync(x => x.PredecessorId == pred.Id && x.SuccessorId == succ.Id, ct))
            throw new ConflictException($"{pred.Code} is already a predecessor of {succ.Code}.");
        if (await ReachesAsync(projectId, succ.Id, pred.Id, ct))
            throw new DomainException($"Linking {pred.Code} → {succ.Code} would create a loop ({succ.Code} already leads to {pred.Code}).");
        db.Relationships.Add(link);
        await db.SaveChangesAsync(ct);
        return ToDto(link, new() { [pred.Id] = pred.Code, [succ.Id] = succ.Code });
    }

    public async Task DeleteRelationshipAsync(Guid projectId, Guid id, CancellationToken ct = default)
    {
        var r = await db.Relationships.FirstOrDefaultAsync(x => x.Id == id && x.ProjectId == projectId, ct)
                ?? throw new NotFoundException($"Relationship {id} not found.");
        db.Relationships.Remove(r);
        await db.SaveChangesAsync(ct);
    }

    // =============== Fragnets ===============

    /// <summary>Creates a repeated chain of activities for each hierarchy node of one type (e.g. every floor).</summary>
    public async Task<List<ActivityDto>> GenerateFragnetAsync(Guid projectId, FragnetRequest r, CancellationToken ct = default)
    {
        var (settings, root) = await EnsureSetupAsync(projectId, ct);
        if (r.Steps is not { Count: > 0 }) throw new DomainException("Give at least one step.");
        var type = r.NodeType.Trim().ToUpperInvariant();
        var fromStep = r.RepeatFromStep ?? r.Steps.Count - 1;
        if (fromStep < 0 || fromStep >= r.Steps.Count || r.RepeatToStep < 0 || r.RepeatToStep >= r.Steps.Count)
            throw new DomainException("Repeat link steps must be positions in the step list (0-based).");

        var q = db.Nodes.AsNoTracking().Where(n => n.ProjectId == projectId && n.NodeTypeCode == type);
        if (!string.IsNullOrWhiteSpace(r.Under))
        {
            var u = r.Under.TrimEnd('/');
            q = q.Where(n => n.Path.StartsWith(u + "/"));
        }
        var targets = (await q.ToListAsync(ct))
            .Where(n => !r.OnlyAboveGround || n.Elevation is null || n.Elevation >= 0)
            .OrderBy(n => n.Elevation ?? 0).ThenBy(n => n.Path, StringComparer.Ordinal).ToList();
        if (targets.Count == 0) throw new DomainException($"No {type} nodes found{(r.Under is null ? "" : " under " + r.Under)}.");

        var wbsByNode = await db.Wbs.AsNoTracking().Where(w => w.ProjectId == projectId && w.HierarchyNodeId != null)
            .ToListAsync(ct);
        var nodes = await db.Nodes.AsNoTracking().Where(n => n.ProjectId == projectId).ToDictionaryAsync(n => n.Id, ct);
        var fallbackWbs = r.WbsId ?? root.Id;
        if (r.WbsId is { } given) await WbsAsync(projectId, given, ct);

        // Place each repetition in the deepest WBS element linked to the target or its ancestors.
        Guid WbsFor(HierarchyNode n)
        {
            for (HierarchyNode? x = n; x is not null; x = x.ParentId is { } p ? nodes.GetValueOrDefault(p) : null)
            {
                var w = wbsByNode.Where(w => w.HierarchyNodeId == x.Id).OrderByDescending(w => w.Depth).FirstOrDefault();
                if (w is not null && (r.WbsId is null || w.Path.StartsWith(PathOf(r.WbsId.Value)))) return w.Id;
            }
            return fallbackWbs;
        }
        string PathOf(Guid id) => db.Wbs.AsNoTracking().Where(w => w.Id == id).Select(w => w.Path).First();

        var created = new List<Activity>();
        List<Activity>? previous = null;
        foreach (var target in targets)
        {
            var chain = new List<Activity>();
            for (var i = 0; i < r.Steps.Count; i++)
            {
                var st = r.Steps[i];
                var a = await BuildActivityAsync(projectId, settings, WbsFor(target), null, $"{target.Code} – {st.Name}",
                    ActivityType.TaskDependent, st.Duration, st.CalendarCode, ConstraintType.None, null, target.Id,
                    st.DisciplineCode, ct);
                db.Activities.Add(a);
                if (i > 0) db.Relationships.Add(NewLink(projectId, chain[i - 1], a, st.LinkFromPrevious, st.LagFromPrevious));
                chain.Add(a);
            }
            if (previous is not null && r.RepeatLink is { } rl)
                db.Relationships.Add(NewLink(projectId, previous[fromStep], chain[r.RepeatToStep], rl, r.RepeatLag));
            previous = chain;
            created.AddRange(chain);
        }
        await db.SaveChangesAsync(ct);
        return await ToDtosAsync(projectId, created, ct);
    }

    // =============== Schedule (F9) ===============

    public async Task<ScheduleRunDto> ScheduleAsync(Guid projectId, CancellationToken ct = default)
    {
        var (settings, _) = await EnsureSetupAsync(projectId, ct);
        var acts = await db.Activities.Where(a => a.ProjectId == projectId).ToListAsync(ct);
        var rels = await db.Relationships.AsNoTracking().Where(r => r.ProjectId == projectId).ToListAsync(ct);
        var calIds = acts.Select(a => a.CalendarId).Append(settings.DefaultCalendarId).Distinct().ToList();
        var cals = await db.Calendars.AsNoTracking().Include(c => c.Holidays).Where(c => calIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id, ct);

        var result = CpmScheduler.Schedule(acts, rels, cals, settings);
        settings.ScheduledAtUtc = DateTime.UtcNow;
        settings.ScheduledStart = acts.Count > 0 ? result.ProjectStart : null;
        settings.ScheduledFinish = acts.Count > 0 ? result.ProjectFinish : null;
        await db.SaveChangesAsync(ct);
        return new ScheduleRunDto(result.DataDate, result.ProjectStart, result.ProjectFinish, result.Activities,
            result.Critical, result.Warnings, settings.ScheduledAtUtc.Value);
    }

    /// <summary>P6 layout: WBS bands with their activities beneath, in WBS then early-start order.</summary>
    public async Task<GanttDto> GanttAsync(Guid projectId, CancellationToken ct = default)
    {
        var (settings, _) = await EnsureSetupAsync(projectId, ct);
        var project = await db.Projects.AsNoTracking().FirstAsync(p => p.Id == projectId, ct);
        var tree = await WbsTreeAsync(projectId, ct);
        var acts = (await db.Activities.AsNoTracking().Where(a => a.ProjectId == projectId).ToListAsync(ct)).ToLookup(a => a.WbsNodeId);
        var rows = new List<GanttRow>();

        void Walk(WbsTreeDto w)
        {
            if (w.Activities == 0) return;
            rows.Add(new GanttRow("WBS", w.Id, w.Depth, w.Path, w.Name, w.Start, w.Finish, null, null, null, null, false,
                w.PercentComplete, null, null));
            foreach (var a in acts[w.Id].OrderBy(a => a.EarlyStart).ThenBy(a => a.Code, StringComparer.Ordinal))
                rows.Add(new GanttRow("Activity", a.Id, w.Depth + 1, a.Code, a.Name, a.EarlyStart, a.EarlyFinish,
                    a.LateStart, a.LateFinish, a.IsMilestone ? 0 : a.OriginalDuration, a.TotalFloat, a.IsCritical,
                    a.PercentComplete, a.Status, a.Type));
            foreach (var c in w.Children) Walk(c);
        }
        foreach (var w in tree) Walk(w);

        return new GanttDto(project.Code, project.Name, settings.DataDate, settings.ScheduledStart, settings.ScheduledFinish,
            settings.MustFinishBy, settings.ScheduledAtUtc, rows, await RelationshipsAsync(projectId, ct));
    }

    // =============== Helpers ===============

    private async Task<Activity> BuildActivityAsync(Guid projectId, ScheduleSettings settings, Guid wbsId, string? code,
        string name, ActivityType type, int duration, string? calendarCode, ConstraintType constraint, DateOnly? constraintDate,
        Guid? hierarchyNodeId, string? discipline, CancellationToken ct)
    {
        await WbsAsync(projectId, wbsId, ct);
        string id;
        if (string.IsNullOrWhiteSpace(code)) id = await NextActivityCodeAsync(projectId, settings, ct);
        else
        {
            id = Codes.Normalise(code, "Activity ID");
            if (await db.Activities.AnyAsync(x => x.ProjectId == projectId && x.Code == id, ct) ||
                db.Activities.Local.Any(x => x.ProjectId == projectId && x.Code == id))
                throw new ConflictException($"Activity ID '{id}' is already used.");
        }
        var a = new Activity
        {
            ProjectId = projectId, WbsNodeId = wbsId, Code = id, Name = name?.Trim() ?? "", Type = type,
            OriginalDuration = type == ActivityType.TaskDependent ? duration : 0,
            RemainingDuration = type == ActivityType.TaskDependent ? duration : 0,
            CalendarId = calendarCode is null ? settings.DefaultCalendarId : (await CalendarByCodeAsync(projectId, calendarCode, ct)).Id,
            Constraint = constraint, ConstraintDate = constraintDate
        };
        if (type != ActivityType.TaskDependent && duration != 0) throw new DomainException("Milestones have zero duration.");
        await SetLocationAsync(projectId, a, hierarchyNodeId, discipline, ct);
        a.Validate();
        return a;
    }

    private async Task<string> NextActivityCodeAsync(Guid projectId, ScheduleSettings s, CancellationToken ct)
    {
        while (true)
        {
            var code = $"{s.ActivityPrefix}{s.NextActivityNumber}";
            s.NextActivityNumber += s.ActivityNumberStep;
            if (!await db.Activities.AnyAsync(a => a.ProjectId == projectId && a.Code == code, ct) &&
                !db.Activities.Local.Any(a => a.ProjectId == projectId && a.Code == code))
                return code;
        }
    }

    /// <summary>Links the activity to a hierarchy node; discipline defaults from that node.</summary>
    private async Task SetLocationAsync(Guid projectId, Activity a, Guid? nodeId, string? discipline, CancellationToken ct)
    {
        a.HierarchyNodeId = nodeId;
        var nodeDiscipline = nodeId is { } id ? (await EnsureHierarchyNodeAsync(projectId, id, ct)).DisciplineCode : null;
        var d = string.IsNullOrWhiteSpace(discipline) ? nodeDiscipline : discipline.Trim().ToUpperInvariant();
        if (d is not null && !await db.Disciplines.AnyAsync(x => x.Code == d, ct))
            throw new DomainException($"Unknown discipline '{discipline}'.");
        a.DisciplineCode = d;
    }

    private static ActivityRelationship NewLink(Guid projectId, Activity pred, Activity succ, RelationshipType type, int lag)
    {
        if (pred.Id == succ.Id) throw new DomainException("An activity cannot be its own predecessor.");
        if (lag is < -1000 or > 1000) throw new DomainException("Lag must be between -1000 and 1000 working days.");
        return new ActivityRelationship { ProjectId = projectId, PredecessorId = pred.Id, SuccessorId = succ.Id, Type = type, Lag = lag };
    }

    /// <summary>True when <paramref name="from"/> already leads to <paramref name="to"/> through successors.</summary>
    private async Task<bool> ReachesAsync(Guid projectId, Guid from, Guid to, CancellationToken ct)
    {
        var succs = (await db.Relationships.AsNoTracking().Where(r => r.ProjectId == projectId)
            .Select(r => new { r.PredecessorId, r.SuccessorId }).ToListAsync(ct)).ToLookup(r => r.PredecessorId, r => r.SuccessorId);
        var seen = new HashSet<Guid> { from };
        var stack = new Stack<Guid>([from]);
        while (stack.Count > 0)
        {
            var x = stack.Pop();
            if (x == to) return true;
            foreach (var s in succs[x]) if (seen.Add(s)) stack.Push(s);
        }
        return false;
    }

    private async Task RemoveActivitiesAsync(List<Activity> acts, CancellationToken ct)
    {
        if (acts.Count == 0) return;
        var ids = acts.Select(a => a.Id).ToList();
        db.Relationships.RemoveRange(await db.Relationships.Where(r => ids.Contains(r.PredecessorId) || ids.Contains(r.SuccessorId)).ToListAsync(ct));
        await db.SaveChangesAsync(ct);
        db.Activities.RemoveRange(acts);
        await db.SaveChangesAsync(ct);
    }

    private async Task<WbsNode> NewWbsAsync(WbsNode parent, string code, string name, Guid? hierarchyNodeId, CancellationToken ct)
    {
        var c = WbsNode.Normalise(code);
        if (string.IsNullOrWhiteSpace(name)) throw new DomainException("WBS name is required.");
        if (hierarchyNodeId is { } h) await EnsureHierarchyNodeAsync(parent.ProjectId, h, ct);
        var path = WbsNode.BuildPath(parent.Path, c);
        if (await db.Wbs.AnyAsync(w => w.ProjectId == parent.ProjectId && w.Path == path, ct) ||
            db.Wbs.Local.Any(w => w.ProjectId == parent.ProjectId && w.Path == path))
            throw new ConflictException($"WBS '{c}' already exists under {parent.Path}.");
        var sort = await db.Wbs.Where(w => w.ParentId == parent.Id).Select(w => (int?)w.SortOrder).MaxAsync(ct) ?? -1;
        sort = Math.Max(sort, db.Wbs.Local.Where(w => w.ParentId == parent.Id).Select(w => w.SortOrder).DefaultIfEmpty(-1).Max());
        var node = new WbsNode
        {
            ProjectId = parent.ProjectId, ParentId = parent.Id, Code = c, Name = name.Trim(), Path = path,
            Depth = parent.Depth + 1, SortOrder = sort + 1, HierarchyNodeId = hierarchyNodeId
        };
        db.Wbs.Add(node);
        return node;
    }

    private async Task RewriteWbsPathsAsync(WbsNode node, string newPath, int newDepth, CancellationToken ct)
    {
        var old = node.Path;
        var below = await db.Wbs.Where(w => w.ProjectId == node.ProjectId && w.Path.StartsWith(old + ".")).ToListAsync(ct);
        foreach (var w in below)
        {
            w.Path = newPath + w.Path[old.Length..];
            w.Depth += newDepth - node.Depth;
        }
        node.Path = newPath;
        node.Depth = newDepth;
    }

    private async Task<WbsNode> WbsAsync(Guid projectId, Guid id, CancellationToken ct, bool tracked = false)
    {
        var q = tracked ? db.Wbs : db.Wbs.AsNoTracking();
        return await q.FirstOrDefaultAsync(w => w.Id == id && w.ProjectId == projectId, ct)
               ?? db.Wbs.Local.FirstOrDefault(w => w.Id == id && w.ProjectId == projectId)
               ?? throw new NotFoundException($"WBS element {id} not found in this project.");
    }

    private async Task<Activity> ActivityEntityAsync(Guid projectId, Guid id, CancellationToken ct, bool tracked = false)
    {
        var q = tracked ? db.Activities : db.Activities.AsNoTracking();
        return await q.FirstOrDefaultAsync(a => a.Id == id && a.ProjectId == projectId, ct)
               ?? throw new NotFoundException($"Activity {id} not found in this project.");
    }

    private async Task<Activity> ActivityByCodeAsync(Guid projectId, string code, CancellationToken ct)
    {
        var c = code?.Trim().ToUpperInvariant() ?? "";
        return await db.Activities.FirstOrDefaultAsync(a => a.ProjectId == projectId && a.Code == c, ct)
               ?? db.Activities.Local.FirstOrDefault(a => a.ProjectId == projectId && a.Code == c)
               ?? throw new DomainException($"Activity '{code}' does not exist in this project.");
    }

    private async Task<WorkCalendar> CalendarByCodeAsync(Guid projectId, string code, CancellationToken ct)
    {
        var c = code.Trim().ToUpperInvariant();
        return await db.Calendars.AsNoTracking().Where(x => x.Code == c && (x.ProjectId == projectId || x.ProjectId == null))
                   .OrderBy(x => x.ProjectId == null).FirstOrDefaultAsync(ct)
               ?? throw new DomainException($"Calendar '{code}' does not exist.");
    }

    private async Task<HierarchyNode> EnsureHierarchyNodeAsync(Guid projectId, Guid id, CancellationToken ct) =>
        await db.Nodes.AsNoTracking().FirstOrDefaultAsync(n => n.Id == id && n.ProjectId == projectId, ct)
        ?? throw new DomainException($"Hierarchy node {id} is not in this project.");

    private async Task<List<ActivityDto>> ToDtosAsync(Guid projectId, List<Activity> list, CancellationToken ct)
    {
        var wbs = await db.Wbs.AsNoTracking().Where(w => w.ProjectId == projectId).ToDictionaryAsync(w => w.Id, w => w.Path, ct);
        var cals = await db.Calendars.AsNoTracking().Where(c => c.ProjectId == null || c.ProjectId == projectId)
            .ToDictionaryAsync(c => c.Id, c => c.Code, ct);
        var nodeIds = list.Where(a => a.HierarchyNodeId != null).Select(a => a.HierarchyNodeId!.Value).Distinct().ToList();
        var paths = await db.Nodes.AsNoTracking().Where(n => nodeIds.Contains(n.Id)).ToDictionaryAsync(n => n.Id, n => n.Path, ct);
        var codes = await db.Activities.AsNoTracking().Where(a => a.ProjectId == projectId).ToDictionaryAsync(a => a.Id, a => a.Code, ct);
        var rels = await db.Relationships.AsNoTracking().Where(r => r.ProjectId == projectId).ToListAsync(ct);
        var preds = rels.ToLookup(r => r.SuccessorId);
        var succs = rels.ToLookup(r => r.PredecessorId);

        return list.OrderBy(a => a.EarlyStart ?? DateOnly.MaxValue).ThenBy(a => a.Code, StringComparer.Ordinal).Select(a => new ActivityDto(
            a.Id, a.Code, a.Name, a.Type, a.Status, a.WbsNodeId, wbs.GetValueOrDefault(a.WbsNodeId, ""),
            cals.GetValueOrDefault(a.CalendarId, ""), a.OriginalDuration, a.RemainingDuration, a.PercentComplete,
            a.ActualStart, a.ActualFinish, a.Constraint, a.ConstraintDate, a.HierarchyNodeId,
            a.HierarchyNodeId is { } h ? paths.GetValueOrDefault(h) : null, a.DisciplineCode,
            a.EarlyStart, a.EarlyFinish, a.LateStart, a.LateFinish, a.TotalFloat, a.FreeFloat, a.IsCritical,
            preds[a.Id].Select(r => ToDto(r, codes)).ToList(), succs[a.Id].Select(r => ToDto(r, codes)).ToList())).ToList();
    }

    /// <summary>Duration-weighted percent complete.</summary>
    private static decimal Rollup(List<Activity> acts)
    {
        var total = acts.Sum(a => a.OriginalDuration);
        return total == 0 ? 0 : Math.Round(acts.Sum(a => a.PercentComplete * a.OriginalDuration) / total, 1);
    }

    private static LinkDto ToDto(ActivityRelationship r, Dictionary<Guid, string> codes) =>
        new(r.Id, codes.GetValueOrDefault(r.PredecessorId, "?"), codes.GetValueOrDefault(r.SuccessorId, "?"), r.Type, r.Lag);

    private static WbsDto ToDto(WbsNode w) => new(w.Id, w.ParentId, w.Code, w.Name, w.Path, w.Depth, w.SortOrder, w.HierarchyNodeId);

    private static CalendarDto ToDto(WorkCalendar c) => new(c.Id, c.Code, c.Name, c.WorkWeek, c.HoursPerDay, c.ProjectId is null,
        c.Holidays.OrderBy(h => h.Date).Select(h => new HolidayDto(h.Date, h.Name)).ToList());

    private static ScheduleSettingsDto ToDto(ScheduleSettings s, string cal) => new(s.DataDate, cal, s.MustFinishBy,
        s.CriticalFloatThreshold, s.ActivityPrefix, s.NextActivityNumber, s.ActivityNumberStep, s.ScheduledAtUtc,
        s.ScheduledStart, s.ScheduledFinish);
}
