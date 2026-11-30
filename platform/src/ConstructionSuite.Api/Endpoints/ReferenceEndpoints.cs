using ConstructionSuite.Infrastructure.Services;

namespace ConstructionSuite.Api.Endpoints;

public static class ReferenceEndpoints
{
    public static void MapReferenceEndpoints(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api").WithTags("Reference data").AddEndpointFilter<DomainExceptionFilter>();

        g.MapGet("/disciplines", (ReferenceService s, CancellationToken ct) => s.DisciplinesAsync(ct));
        g.MapGet("/node-types", (ReferenceService s, CancellationToken ct) => s.NodeTypesAsync(ct));
        g.MapGet("/hierarchy-templates", (ReferenceService s, CancellationToken ct) => s.TemplatesAsync(ct));
        g.MapGet("/hierarchy-templates/{code}", (string code, ReferenceService s, CancellationToken ct) =>
            s.TemplateAsync(code, ct));
        g.MapPost("/hierarchy-templates", async (CreateTemplateRequest r, ReferenceService s, CancellationToken ct) =>
        {
            var t = await s.CreateTemplateAsync(r, ct);
            return Results.Created($"/api/hierarchy-templates/{t.Code}", t);
        });
        g.MapDelete("/hierarchy-templates/{code}", async (string code, ReferenceService s, CancellationToken ct) =>
        {
            await s.DeleteTemplateAsync(code, ct);
            return Results.NoContent();
        });
    }
}
