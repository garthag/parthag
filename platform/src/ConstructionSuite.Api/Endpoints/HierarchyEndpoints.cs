using ConstructionSuite.Infrastructure.Services;

namespace ConstructionSuite.Api.Endpoints;

public static class HierarchyEndpoints
{
    public static void MapHierarchyEndpoints(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/projects/{projectId:guid}").WithTags("Hierarchy").AddEndpointFilter<DomainExceptionFilter>();

        g.MapGet("/tree", (Guid projectId, HierarchyService s, CancellationToken ct) => s.GetTreeAsync(projectId, ct))
            .WithSummary("The whole breakdown as a nested tree");

        g.MapGet("/nodes", (Guid projectId, string? under, string? type, string? discipline, string? q,
                HierarchyService s, CancellationToken ct) => s.SearchAsync(projectId, under, type, discipline, q, ct))
            .WithSummary("Flat search, e.g. ?under=/PRJ/A100&type=EQUIPMENT&discipline=PIP");

        g.MapGet("/nodes/{nodeId:guid}", (Guid projectId, Guid nodeId, HierarchyService s, CancellationToken ct) =>
            s.GetNodeAsync(projectId, nodeId, ct));

        g.MapGet("/nodes/{nodeId:guid}/allowed-children",
                (Guid projectId, Guid nodeId, HierarchyService s, CancellationToken ct) =>
                    s.AllowedChildrenAsync(projectId, nodeId, ct))
            .WithSummary("Node types that may be added under this node");

        g.MapPost("/nodes", async (Guid projectId, CreateNodeRequest r, HierarchyService s, CancellationToken ct) =>
        {
            var n = await s.AddNodeAsync(projectId, r, ct);
            return Results.Created($"/api/projects/{projectId}/nodes/{n.Id}", n);
        });

        g.MapPost("/nodes/{nodeId:guid}/import",
                async (Guid projectId, Guid nodeId, List<NodeTreeInput> tree, HierarchyService s, CancellationToken ct) =>
                    Results.Ok(await s.ImportAsync(projectId, nodeId, tree, ct)))
            .WithSummary("Create a nested branch under this node in one go");

        g.MapPost("/nodes/{nodeId:guid}/floors",
                async (Guid projectId, Guid nodeId, GenerateFloorsRequest r, HierarchyService s, CancellationToken ct) =>
                    Results.Ok(await s.GenerateFloorsAsync(projectId, nodeId, r, ct)))
            .WithSummary("Generate basements, ground, typical floors and terrace with elevations");

        g.MapPut("/nodes/{nodeId:guid}", (Guid projectId, Guid nodeId, UpdateNodeRequest r, HierarchyService s,
            CancellationToken ct) => s.UpdateNodeAsync(projectId, nodeId, r, ct));

        g.MapPost("/nodes/{nodeId:guid}/move", (Guid projectId, Guid nodeId, MoveNodeRequest r, HierarchyService s,
            CancellationToken ct) => s.MoveNodeAsync(projectId, nodeId, r, ct));

        g.MapDelete("/nodes/{nodeId:guid}", async (Guid projectId, Guid nodeId, bool? recursive, HierarchyService s,
            CancellationToken ct) =>
        {
            var count = await s.DeleteNodeAsync(projectId, nodeId, recursive ?? false, ct);
            return Results.Ok(new { deleted = count });
        });
    }
}
