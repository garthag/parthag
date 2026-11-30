using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using ConstructionSuite.Domain.Common;
using ConstructionSuite.Domain.Projects;
using ConstructionSuite.Domain.Scheduling;
using ConstructionSuite.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;

namespace ConstructionSuite.Tests;

public class PlanningTests
{
    private static async Task<(TestDb t, ProjectDto p, Guid root)> PlantAsync()
    {
        var t = await TestDb.CreateAsync();
        var p = await t.Projects.CreateAsync(new CreateProjectRequest("PLT", "Plant", ProjectType.IndustrialPlant,
            PlannedStart: new DateOnly(2027, 1, 4),
            Hierarchy: [new("AREA", "A1", "Area 1", Children: [new("UNIT", "U1", "Unit 1"), new("UNIT", "U2", "Unit 2")])]));
        var root = (await t.Planning.WbsTreeAsync(p.Id)).Single().Id;
        return (t, p, root);
    }

    [Fact]
    public async Task Planning_is_set_up_on_first_use()
    {
        var (t, p, _) = await PlantAsync();
        await using var _t = t;
        var s = await t.Planning.SettingsAsync(p.Id);
        Assert.Equal(new DateOnly(2027, 1, 4), s.DataDate);
        Assert.Equal("6-DAY", s.DefaultCalendarCode);
        var tree = await t.Planning.WbsTreeAsync(p.Id);
        Assert.Equal("PLT", Assert.Single(tree).Path);
        Assert.Equal(["5-DAY", "6-DAY", "7-DAY"], (await t.Planning.CalendarsAsync(p.Id)).Select(c => c.Code).Order());
    }

    [Fact]
    public async Task Activity_ids_are_generated_in_steps()
    {
        var (t, p, root) = await PlantAsync();
        await using var _t = t;
        var a = await t.Planning.AddActivityAsync(p.Id, new CreateActivityRequest(root, "First", 5));
        var b = await t.Planning.AddActivityAsync(p.Id, new CreateActivityRequest(root, "Second", 3, Predecessors: [new(a.Code)]));
        var c = await t.Planning.AddActivityAsync(p.Id, new CreateActivityRequest(root, "Mine", 1, Code: "x-1"));

        Assert.Equal(["A1000", "A1010", "X-1"], new[] { a.Code, b.Code, c.Code });
        Assert.Equal("A1000", Assert.Single((await t.Planning.ActivityAsync(p.Id, b.Id)).Predecessors).PredecessorCode);
        await Assert.ThrowsAsync<ConflictException>(() =>
            t.Planning.AddActivityAsync(p.Id, new CreateActivityRequest(root, "Dup", 1, Code: "A1000")));
    }

    [Fact]
    public async Task Loops_and_duplicate_links_are_refused()
    {
        var (t, p, root) = await PlantAsync();
        await using var _t = t;
        var a = await t.Planning.AddActivityAsync(p.Id, new CreateActivityRequest(root, "A", 1));
        var b = await t.Planning.AddActivityAsync(p.Id, new CreateActivityRequest(root, "B", 1, Predecessors: [new(a.Code)]));
        var c = await t.Planning.AddActivityAsync(p.Id, new CreateActivityRequest(root, "C", 1, Predecessors: [new(b.Code)]));

        var loop = await Assert.ThrowsAsync<DomainException>(() =>
            t.Planning.AddRelationshipAsync(p.Id, new CreateRelationshipRequest(c.Code, a.Code)));
        Assert.Contains("loop", loop.Message);
        await Assert.ThrowsAsync<ConflictException>(() =>
            t.Planning.AddRelationshipAsync(p.Id, new CreateRelationshipRequest(a.Code, b.Code)));
        await Assert.ThrowsAsync<DomainException>(() =>
            t.Planning.AddRelationshipAsync(p.Id, new CreateRelationshipRequest(a.Code, a.Code)));
    }

    [Fact]
    public async Task Wbs_generated_from_hierarchy_under_phases()
    {
        var (t, p, _) = await PlantAsync();
        await using var _t = t;
        var created = await t.Planning.GenerateWbsAsync(p.Id, new GenerateWbsRequest(["AREA", "UNIT"],
            [new("ENG", "Engineering"), new("CON", "Construction", MirrorHierarchy: true)]));

        Assert.Equal(["PLT.CON", "PLT.CON.A1", "PLT.CON.A1.U1", "PLT.CON.A1.U2", "PLT.ENG"], created.Select(w => w.Path).Order());
        Assert.NotNull(created.Single(w => w.Path == "PLT.CON.A1.U1").HierarchyNodeId);

        // Running it again adds nothing.
        Assert.Empty(await t.Planning.GenerateWbsAsync(p.Id, new GenerateWbsRequest(["AREA", "UNIT"],
            [new("ENG", "Engineering"), new("CON", "Construction", MirrorHierarchy: true)])));
    }

    [Fact]
    public async Task Progress_rules()
    {
        var (t, p, root) = await PlantAsync();
        await using var _t = t;
        var a = await t.Planning.AddActivityAsync(p.Id, new CreateActivityRequest(root, "A", 10));
        await t.Planning.UpdateSettingsAsync(p.Id, new UpdateScheduleSettingsRequest(new DateOnly(2027, 1, 11)));

        await Assert.ThrowsAsync<DomainException>(() => t.Planning.UpdateProgressAsync(p.Id, a.Id,
            new ProgressRequest(new DateOnly(2027, 1, 12))));

        var started = await t.Planning.UpdateProgressAsync(p.Id, a.Id, new ProgressRequest(new DateOnly(2027, 1, 4), RemainingDuration: 4));
        Assert.Equal(ActivityStatus.InProgress, started.Status);
        Assert.Equal(60m, started.PercentComplete);

        var done = await t.Planning.UpdateProgressAsync(p.Id, a.Id, new ProgressRequest(new DateOnly(2027, 1, 4), new DateOnly(2027, 1, 9)));
        Assert.Equal(0, done.RemainingDuration);
        Assert.Equal(100m, done.PercentComplete);

        var reset = await t.Planning.UpdateProgressAsync(p.Id, a.Id, new ProgressRequest(null));
        Assert.Equal(ActivityStatus.NotStarted, reset.Status);
        Assert.Equal(10, reset.RemainingDuration);
    }

    [Fact]
    public async Task Schedule_writes_dates_and_rolls_up_wbs()
    {
        var (t, p, root) = await PlantAsync();
        await using var _t = t;
        var a = await t.Planning.AddActivityAsync(p.Id, new CreateActivityRequest(root, "A", 5, CalendarCode: "5-DAY"));
        var b = await t.Planning.AddActivityAsync(p.Id, new CreateActivityRequest(root, "B", 2, CalendarCode: "5-DAY",
            Predecessors: [new(a.Code, RelationshipType.FS, 1)]));

        var run = await t.Planning.ScheduleAsync(p.Id);

        Assert.Equal(new DateOnly(2027, 1, 13), run.ProjectFinish); // Mon 4 + 5d → Fri 8, lag Mon 11, B Tue 12 – Wed 13
        var tree = await t.Planning.WbsTreeAsync(p.Id);
        Assert.Equal(new DateOnly(2027, 1, 4), tree[0].Start);
        Assert.Equal(new DateOnly(2027, 1, 13), tree[0].Finish);
        Assert.Equal(2, run.Critical);
        Assert.Equal(new DateOnly(2027, 1, 12), (await t.Planning.ActivityAsync(p.Id, b.Id)).EarlyStart);
    }

    [Fact]
    public async Task Renaming_the_project_code_renames_the_wbs()
    {
        var (t, p, _) = await PlantAsync();
        await using var _t = t;
        await t.Planning.GenerateWbsAsync(p.Id, new GenerateWbsRequest(["UNIT"]));

        await t.Projects.UpdateAsync(p.Id, new UpdateProjectRequest("NEW", "Plant", ProjectType.IndustrialPlant, ProjectStatus.Active));

        var paths = await t.Db.Wbs.Where(w => w.ProjectId == p.Id).Select(w => w.Path).ToListAsync();
        Assert.Equal(["NEW", "NEW.U1", "NEW.U2"], paths.Order());
    }

    [Fact]
    public async Task Deleting_a_wbs_branch_removes_its_activities_and_links()
    {
        var (t, p, root) = await PlantAsync();
        await using var _t = t;
        var w = await t.Planning.AddWbsAsync(p.Id, new CreateWbsRequest(root, "CON", "Construction"));
        var outside = await t.Planning.AddActivityAsync(p.Id, new CreateActivityRequest(root, "Outside", 1));
        await t.Planning.AddActivityAsync(p.Id, new CreateActivityRequest(w.Id, "Inside", 1, Predecessors: [new(outside.Code)]));

        await Assert.ThrowsAsync<ConflictException>(() => t.Planning.DeleteWbsAsync(p.Id, w.Id, recursive: false));
        await t.Planning.DeleteWbsAsync(p.Id, w.Id, recursive: true);

        Assert.Equal("Outside", Assert.Single(await t.Planning.ActivitiesAsync(p.Id, null, null)).Name);
        Assert.Empty(await t.Planning.RelationshipsAsync(p.Id));
    }

    [Fact]
    public async Task Project_with_a_schedule_can_be_deleted()
    {
        await using var t = await TestDb.CreateAsync();
        var p = await t.Samples.CreateSteelProjectAsync(null);
        t.Db.ChangeTracker.Clear();

        await t.Projects.DeleteAsync(p.Id);

        Assert.False(await t.Db.Activities.AnyAsync());
        Assert.False(await t.Db.Wbs.AnyAsync());
        Assert.False(await t.Db.Relationships.AnyAsync());
    }

    [Fact]
    public async Task Steel_sample_schedule()
    {
        await using var t = await TestDb.CreateAsync();
        var p = await t.Samples.CreateSteelProjectAsync(null);
        var gantt = await t.Planning.GanttAsync(p.Id);

        Assert.Equal(new DateOnly(2027, 4, 1), gantt.DataDate);
        Assert.Equal(new DateOnly(2027, 7, 12), gantt.Finish);
        var critical = (await t.Planning.ActivitiesAsync(p.Id, null, criticalOnly: true)).Select(a => a.Name).ToList();
        Assert.Contains("Foundations handed over by civil", critical);
        Assert.Contains("Structure handed over for equipment and piping", critical);
        var design = (await t.Planning.ActivitiesAsync(p.Id, "SHED-01.ENG", null)).Single(a => a.Name.StartsWith("WH-1 portal"));
        Assert.Equal(new DateOnly(2027, 4, 7), design.EarlyFinish); // 6 days left from Thu 1 Apr on a 6-day week
        Assert.Equal(60m, design.PercentComplete);
        Assert.Contains(gantt.Rows, r => r is { Kind: "WBS", Code: "SHED-01.ERC.WH-1" });
    }

    [Fact]
    public async Task Tower_sample_repeats_the_floor_cycle()
    {
        await using var t = await TestDb.CreateAsync();
        var p = await t.Samples.CreateTowerProjectAsync(null);
        var acts = await t.Planning.ActivitiesAsync(p.Id, null, null);

        Assert.Equal(4 + 16 * 5, acts.Count); // 4 tower activities + 5 per level: B2, B1, GF, L01–L12, TER
        var b2Pour = acts.Single(a => a.Name == "B2 – Slab concreting");
        var b1Cols = acts.Single(a => a.Name == "B1 – Column rebar and shuttering");
        Assert.Contains(b1Cols.Predecessors, l => l.PredecessorCode == b2Pour.Code && l.Lag == 3);
        Assert.Equal(new DateOnly(2027, 4, 15), b1Cols.EarlyStart);
        Assert.Equal(new DateOnly(2027, 12, 3), acts.Single(a => a.Name == "Structure complete").EarlyFinish);
        Assert.Equal("TWR-A.T1.L05", acts.Single(a => a.Name == "L05 – Slab concreting").WbsPath);
    }
}

public class PlanningApiTests : IClassFixture<ApiTests.Factory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };
    private readonly HttpClient _http;
    public PlanningApiTests(ApiTests.Factory f) => _http = f.CreateClient();

    [Fact]
    public async Task Activities_links_schedule_and_gantt_over_http()
    {
        var p = (await (await _http.PostAsJsonAsync("/api/projects",
            new CreateProjectRequest("PLAN-API", "Plan", ProjectType.Building, PlannedStart: new DateOnly(2027, 1, 4)), Json))
            .Content.ReadFromJsonAsync<ProjectDto>(Json))!;
        var wbs = (await _http.GetFromJsonAsync<List<WbsTreeDto>>($"/api/projects/{p.Id}/wbs", Json))![0];

        var a = await (await _http.PostAsJsonAsync($"/api/projects/{p.Id}/activities",
            new CreateActivityRequest(wbs.Id, "Excavation", 6), Json)).Content.ReadFromJsonAsync<ActivityDto>(Json);
        var b = await (await _http.PostAsJsonAsync($"/api/projects/{p.Id}/activities",
            new CreateActivityRequest(wbs.Id, "PCC", 2, Predecessors: [new(a!.Code)]), Json)).Content.ReadFromJsonAsync<ActivityDto>(Json);

        var loop = await _http.PostAsJsonAsync($"/api/projects/{p.Id}/relationships", new CreateRelationshipRequest(b!.Code, a.Code), Json);
        Assert.Equal(HttpStatusCode.BadRequest, loop.StatusCode);

        var run = await (await _http.PostAsync($"/api/projects/{p.Id}/schedule", null)).Content.ReadFromJsonAsync<ScheduleRunDto>(Json);
        Assert.Equal(new DateOnly(2027, 1, 12), run!.ProjectFinish); // Mon–Sat: 6 days to Sat 9, PCC Mon 11 – Tue 12

        var gantt = await _http.GetFromJsonAsync<GanttDto>($"/api/projects/{p.Id}/gantt", Json);
        Assert.Equal(["WBS", "Activity", "Activity"], gantt!.Rows.Select(r => r.Kind));
        Assert.Single(gantt.Links);
    }
}
