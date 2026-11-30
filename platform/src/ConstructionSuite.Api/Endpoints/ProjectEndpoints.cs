using ConstructionSuite.Domain.Projects;
using ConstructionSuite.Infrastructure.Services;

namespace ConstructionSuite.Api.Endpoints;

public static class ProjectEndpoints
{
    public static void MapProjectEndpoints(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/projects").WithTags("Projects").AddEndpointFilter<DomainExceptionFilter>();

        g.MapGet("/", (string? search, ProjectStatus? status, ProjectService s, CancellationToken ct) =>
            s.ListAsync(search, status, ct));

        g.MapGet("/{id:guid}", (Guid id, ProjectService s, CancellationToken ct) => s.GetAsync(id, ct));

        g.MapPost("/", async (CreateProjectRequest r, ProjectService s, CancellationToken ct) =>
        {
            var p = await s.CreateAsync(r, ct);
            return Results.Created($"/api/projects/{p.Id}", p);
        });

        g.MapPut("/{id:guid}", (Guid id, UpdateProjectRequest r, ProjectService s, CancellationToken ct) =>
            s.UpdateAsync(id, r, ct));

        g.MapDelete("/{id:guid}", async (Guid id, ProjectService s, CancellationToken ct) =>
        {
            await s.DeleteAsync(id, ct);
            return Results.NoContent();
        });
    }
}
