using ConstructionSuite.Domain.Structural;
using ConstructionSuite.Infrastructure.Services;

namespace ConstructionSuite.Api.Endpoints;

public static class StructuralEndpoints
{
    public static void MapStructuralEndpoints(this IEndpointRouteBuilder app)
    {
        var lib = app.MapGroup("/api").WithTags("Structural library (SP 6)").AddEndpointFilter<DomainExceptionFilter>();

        lib.MapGet("/design-references", (StructuralService s, CancellationToken ct) => s.ReferencesAsync(ct))
            .WithSummary("SP 6(1) to SP 6(6): what each part covers");
        lib.MapGet("/member-categories", (StructuralService s, CancellationToken ct) => s.CategoriesAsync(ct))
            .WithSummary("Member roles and the SP 6 part each is designed to");
        lib.MapGet("/steel-sections", (string? series, SectionShape? shape, string? reference, StructuralService s,
                CancellationToken ct) => s.SectionsAsync(series, shape, reference, ct))
            .WithSummary("Section library, e.g. ?series=ISMB or ?shape=Chs or ?reference=SP6-4");
        lib.MapPost("/steel-sections", async (CreateSectionRequest r, StructuralService s, CancellationToken ct) =>
            {
                var created = await s.CreateSectionAsync(r, ct);
                return Results.Created($"/api/steel-sections?series={created.Series}", created);
            })
            .WithSummary("Add a section from its dimensions (plate girder, tube, angle, cold-formed channel)");

        var prj = app.MapGroup("/api/projects/{projectId:guid}").WithTags("Structural members")
            .AddEndpointFilter<DomainExceptionFilter>();

        prj.MapGet("/members", (Guid projectId, string? under, StructuralService s, CancellationToken ct) =>
                s.MembersAsync(projectId, under, ct))
            .WithSummary("Member schedule, optionally for one branch (?under=/SHED-01/WH-1)");
        prj.MapGet("/nodes/{nodeId:guid}/member", (Guid projectId, Guid nodeId, StructuralService s, CancellationToken ct) =>
            s.GetMemberAsync(projectId, nodeId, ct));
        prj.MapPut("/nodes/{nodeId:guid}/member", (Guid projectId, Guid nodeId, MemberInput r, StructuralService s,
                CancellationToken ct) => s.SetMemberAsync(projectId, nodeId, r, ct))
            .WithSummary("Set the section, grade, length and quantity of a MEMBER node");
        prj.MapGet("/steel-takeoff", (Guid projectId, string? under, StructuralService s, CancellationToken ct) =>
                s.TakeoffAsync(projectId, under, ct))
            .WithSummary("Steel tonnage by SP 6 part, category, section, grade and structure");

        app.MapPost("/api/samples/steel-project", async (string? code, SampleProjects s, CancellationToken ct) =>
            {
                var p = await s.CreateSteelProjectAsync(code, ct);
                return Results.Created($"/api/projects/{p.Id}", p);
            })
            .WithTags("Samples").AddEndpointFilter<DomainExceptionFilter>()
            .WithSummary("Create the sample warehouse shed + pipe rack project (SP 6) with an E-P-F-C schedule");

        app.MapPost("/api/samples/tower-project", async (string? code, SampleProjects s, CancellationToken ct) =>
            {
                var p = await s.CreateTowerProjectAsync(code, ct);
                return Results.Created($"/api/projects/{p.Id}", p);
            })
            .WithTags("Samples").AddEndpointFilter<DomainExceptionFilter>()
            .WithSummary("Create a sample G+12 tower with a floor-cycle schedule");
    }
}
