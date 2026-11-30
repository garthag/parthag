using ConstructionSuite.Domain.Common;
using ConstructionSuite.Domain.Hierarchy;
using ConstructionSuite.Domain.Projects;
using ConstructionSuite.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace ConstructionSuite.Infrastructure.Services;

public class ProjectService(AppDbContext db, HierarchyService hierarchy)
{
    public async Task<List<ProjectSummaryDto>> ListAsync(string? search, ProjectStatus? status, CancellationToken ct = default)
    {
        var q = db.Projects.AsNoTracking();
        if (status is not null) q = q.Where(p => p.Status == status);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            q = q.Where(p => p.Code.ToLower().Contains(s) || p.Name.ToLower().Contains(s) ||
                             (p.ClientName != null && p.ClientName.ToLower().Contains(s)) ||
                             (p.Location.City != null && p.Location.City.ToLower().Contains(s)));
        }
        return await q.OrderBy(p => p.Code)
            .Select(p => new ProjectSummaryDto(p.Id, p.Code, p.Name, p.Type, p.Status, p.ClientName,
                p.Location.City, p.Location.Country, p.HierarchyTemplateCode, p.Nodes.Count,
                p.PlannedStart, p.PlannedFinish))
            .ToListAsync(ct);
    }

    public async Task<ProjectDto> GetAsync(Guid id, CancellationToken ct = default)
    {
        var p = await db.Projects.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct)
                ?? throw new NotFoundException($"Project {id} not found.");
        return p.ToDto(await RootIdAsync(id, ct));
    }

    /// <summary>
    /// Creates the project, its root hierarchy node (named after the project)
    /// and, optionally, a starting tree – all in one save.
    /// </summary>
    public async Task<ProjectDto> CreateAsync(CreateProjectRequest r, CancellationToken ct = default)
    {
        var code = Codes.Normalise(r.Code, "Project code");
        if (await db.Projects.AnyAsync(p => p.Code == code, ct))
            throw new ConflictException($"A project with code '{code}' already exists.");

        var templateCode = (r.HierarchyTemplateCode ?? ReferenceData.DefaultTemplateFor(r.Type)).Trim().ToUpperInvariant();
        var ctx = await hierarchy.LoadContextForTemplateAsync(templateCode, ct);

        var project = new Project
        {
            Code = code,
            Name = r.Name?.Trim() ?? "",
            Type = r.Type,
            Description = r.Description,
            ClientName = r.ClientName,
            ContractorName = r.ContractorName,
            ConsultantName = r.ConsultantName,
            ContractNumber = r.ContractNumber,
            Location = r.Location.ToEntity(),
            Coordinates = r.Coordinates.ToEntity(),
            Measurement = r.Measurement.ToEntity(),
            PlotArea = r.PlotArea,
            BuiltUpArea = r.BuiltUpArea,
            PlannedStart = r.PlannedStart,
            PlannedFinish = r.PlannedFinish,
            HierarchyTemplateCode = templateCode
        };
        project.Validate();

        var root = new HierarchyNode
        {
            ProjectId = project.Id,
            NodeTypeCode = ctx.Template.RootNodeTypeCode,
            Code = code,
            Name = project.Name,
            Path = HierarchyNode.BuildPath(null, code),
            Depth = 0
        };
        db.Projects.Add(project);
        db.Nodes.Add(root);

        if (r.Hierarchy is { Count: > 0 })
            hierarchy.AddTree(ctx, SiblingRegistry.Empty(), root, r.Hierarchy, []);

        await db.SaveChangesAsync(ct);
        return project.ToDto(root.Id);
    }

    public async Task<ProjectDto> UpdateAsync(Guid id, UpdateProjectRequest r, CancellationToken ct = default)
    {
        var p = await db.Projects.FirstOrDefaultAsync(x => x.Id == id, ct)
                ?? throw new NotFoundException($"Project {id} not found.");
        var code = Codes.Normalise(r.Code, "Project code");

        p.Name = r.Name?.Trim() ?? "";
        p.Type = r.Type;
        p.Status = r.Status;
        p.Description = r.Description;
        p.ClientName = r.ClientName;
        p.ContractorName = r.ContractorName;
        p.ConsultantName = r.ConsultantName;
        p.ContractNumber = r.ContractNumber;
        p.Location = r.Location.ToEntity();
        p.Coordinates = r.Coordinates.ToEntity();
        p.Measurement = r.Measurement.ToEntity();
        p.PlotArea = r.PlotArea;
        p.BuiltUpArea = r.BuiltUpArea;
        p.PlannedStart = r.PlannedStart;
        p.PlannedFinish = r.PlannedFinish;
        p.Code = code;
        p.Validate();

        var root = await db.Nodes.FirstAsync(n => n.ProjectId == id && n.ParentId == null, ct);
        root.Name = p.Name;
        if (code != root.Code)
        {
            if (await db.Projects.AnyAsync(x => x.Code == code && x.Id != id, ct))
                throw new ConflictException($"A project with code '{code}' already exists.");
            // Every path starts with the project code, so the whole tree is re-pathed.
            await hierarchy.RewriteSubtreeAsync(root, HierarchyNode.BuildPath(null, code), 0, ct);
            root.Code = code;
        }

        await new PlanningService(db).SyncRootAsync(id, code, p.Name, ct);

        p.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return p.ToDto(root.Id);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct = default)
    {
        var p = await db.Projects.FirstOrDefaultAsync(x => x.Id == id, ct)
                ?? throw new NotFoundException($"Project {id} not found.");
        // Remove nodes deepest-first (parent links are RESTRICT), then the project.
        var nodes = await db.Nodes.Where(n => n.ProjectId == id).ToListAsync(ct);
        foreach (var level in nodes.GroupBy(n => n.Depth).OrderByDescending(g => g.Key))
        {
            db.Nodes.RemoveRange(level);
            await db.SaveChangesAsync(ct);
        }
        db.Projects.Remove(p);
        await db.SaveChangesAsync(ct);
    }

    private async Task<Guid> RootIdAsync(Guid projectId, CancellationToken ct) =>
        await db.Nodes.Where(n => n.ProjectId == projectId && n.ParentId == null).Select(n => n.Id).FirstAsync(ct);
}
