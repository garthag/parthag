using ConstructionSuite.Infrastructure.Services;

namespace ConstructionSuite.Api.Endpoints;

public static class PlanningEndpoints
{
    public static void MapPlanningEndpoints(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/projects/{projectId:guid}").AddEndpointFilter<DomainExceptionFilter>();

        // ----- Calendars & settings -----
        var cal = g.MapGroup("").WithTags("Planning: calendars & settings");
        cal.MapGet("/calendars", (Guid projectId, PlanningService s, CancellationToken ct) => s.CalendarsAsync(projectId, ct))
            .WithSummary("Global calendars (6-DAY, 5-DAY, 7-DAY) and this project's own");
        cal.MapPost("/calendars", async (Guid projectId, CreateCalendarRequest r, PlanningService s, CancellationToken ct) =>
            Results.Created($"/api/projects/{projectId}/calendars", await s.CreateCalendarAsync(projectId, r, ct)));
        cal.MapGet("/schedule-settings", (Guid projectId, PlanningService s, CancellationToken ct) => s.SettingsAsync(projectId, ct));
        cal.MapPut("/schedule-settings", (Guid projectId, UpdateScheduleSettingsRequest r, PlanningService s, CancellationToken ct) =>
                s.UpdateSettingsAsync(projectId, r, ct))
            .WithSummary("Data date, default calendar, must-finish-by, critical threshold, activity ID numbering");

        // ----- WBS -----
        var wbs = g.MapGroup("/wbs").WithTags("Planning: WBS");
        wbs.MapGet("/", (Guid projectId, PlanningService s, CancellationToken ct) => s.WbsTreeAsync(projectId, ct))
            .WithSummary("WBS tree with rolled-up dates and % complete");
        wbs.MapPost("/", async (Guid projectId, CreateWbsRequest r, PlanningService s, CancellationToken ct) =>
            Results.Created($"/api/projects/{projectId}/wbs", await s.AddWbsAsync(projectId, r, ct)));
        wbs.MapPost("/generate", (Guid projectId, GenerateWbsRequest r, PlanningService s, CancellationToken ct) =>
                s.GenerateWbsAsync(projectId, r, ct))
            .WithSummary("Build WBS from the hierarchy, e.g. phases ENG/PRC/CON with CON mirroring STEEL_STRUCTURE");
        wbs.MapPut("/{wbsId:guid}", (Guid projectId, Guid wbsId, UpdateWbsRequest r, PlanningService s, CancellationToken ct) =>
            s.UpdateWbsAsync(projectId, wbsId, r, ct));
        wbs.MapDelete("/{wbsId:guid}", async (Guid projectId, Guid wbsId, bool? recursive, PlanningService s, CancellationToken ct) =>
            Results.Ok(new { deleted = await s.DeleteWbsAsync(projectId, wbsId, recursive ?? false, ct) }));

        // ----- Activities -----
        var act = g.MapGroup("/activities").WithTags("Planning: activities");
        act.MapGet("/", (Guid projectId, string? wbs, bool? critical, PlanningService s, CancellationToken ct) =>
                s.ActivitiesAsync(projectId, wbs, critical, ct))
            .WithSummary("Activities, optionally under a WBS path (?wbs=SHED-01.CON) or critical only");
        act.MapGet("/{id:guid}", (Guid projectId, Guid id, PlanningService s, CancellationToken ct) => s.ActivityAsync(projectId, id, ct));
        act.MapPost("/", async (Guid projectId, CreateActivityRequest r, PlanningService s, CancellationToken ct) =>
        {
            var a = await s.AddActivityAsync(projectId, r, ct);
            return Results.Created($"/api/projects/{projectId}/activities/{a.Id}", a);
        }).WithSummary("Add an activity; the ID (A1000, A1010…) is generated when omitted");
        act.MapPut("/{id:guid}", (Guid projectId, Guid id, UpdateActivityRequest r, PlanningService s, CancellationToken ct) =>
            s.UpdateActivityAsync(projectId, id, r, ct));
        act.MapDelete("/{id:guid}", async (Guid projectId, Guid id, PlanningService s, CancellationToken ct) =>
        {
            await s.DeleteActivityAsync(projectId, id, ct);
            return Results.NoContent();
        });
        act.MapPost("/{id:guid}/progress", (Guid projectId, Guid id, ProgressRequest r, PlanningService s, CancellationToken ct) =>
                s.UpdateProgressAsync(projectId, id, r, ct))
            .WithSummary("Actual start / finish and remaining duration as of the data date");
        act.MapPost("/fragnet", (Guid projectId, FragnetRequest r, PlanningService s, CancellationToken ct) =>
                s.GenerateFragnetAsync(projectId, r, ct))
            .WithSummary("Repeat a chain of activities for every node of a type, e.g. a floor cycle for every FLOOR");

        // ----- Relationships -----
        var rel = g.MapGroup("/relationships").WithTags("Planning: relationships");
        rel.MapGet("/", (Guid projectId, PlanningService s, CancellationToken ct) => s.RelationshipsAsync(projectId, ct));
        rel.MapPost("/", async (Guid projectId, CreateRelationshipRequest r, PlanningService s, CancellationToken ct) =>
            Results.Created($"/api/projects/{projectId}/relationships", await s.AddRelationshipAsync(projectId, r, ct)))
            .WithSummary("FS / SS / FF / SF with lag in working days; loops are refused");
        rel.MapDelete("/{id:guid}", async (Guid projectId, Guid id, PlanningService s, CancellationToken ct) =>
        {
            await s.DeleteRelationshipAsync(projectId, id, ct);
            return Results.NoContent();
        });

        // ----- Schedule -----
        var sch = g.MapGroup("").WithTags("Planning: schedule");
        sch.MapPost("/schedule", (Guid projectId, PlanningService s, CancellationToken ct) => s.ScheduleAsync(projectId, ct))
            .WithSummary("Run CPM (P6 'F9'): early/late dates, total and free float, critical path");
        sch.MapGet("/gantt", (Guid projectId, PlanningService s, CancellationToken ct) => s.GanttAsync(projectId, ct))
            .WithSummary("WBS bands and activities in P6 layout, with links");
    }
}
