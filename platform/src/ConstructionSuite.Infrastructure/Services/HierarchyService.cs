using ConstructionSuite.Domain.Common;
using ConstructionSuite.Domain.Hierarchy;
using ConstructionSuite.Domain.Projects;
using ConstructionSuite.Domain.Structural;
using ConstructionSuite.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace ConstructionSuite.Infrastructure.Services;

/// <summary>
/// Builds and maintains a project's physical breakdown structure: adding,
/// importing, moving, renaming and deleting nodes while enforcing the
/// project's hierarchy template (which type may contain which).
/// </summary>
public class HierarchyService(AppDbContext db)
{
    // ---------------- Queries ----------------

    public async Task<List<TreeNodeDto>> GetTreeAsync(Guid projectId, CancellationToken ct = default)
    {
        await EnsureProjectAsync(projectId, ct);
        var categories = await CategoriesAsync(ct);
        var nodes = await db.Nodes.AsNoTracking().Where(n => n.ProjectId == projectId).ToListAsync(ct);

        var byParent = nodes.ToLookup(n => n.ParentId);
        List<TreeNodeDto> Build(Guid? parentId) => byParent[parentId]
            .OrderBy(n => n.SortOrder).ThenBy(n => n.Code, StringComparer.OrdinalIgnoreCase)
            .Select(n => new TreeNodeDto(n.Id, n.NodeTypeCode, categories[n.NodeTypeCode], n.Code, n.Name,
                n.DisciplineCode, n.Path, n.Depth, n.Elevation, n.Height, n.Area, Build(n.Id)))
            .ToList();

        return Build(null);
    }

    /// <summary>Flat search: by branch (path prefix), node type and/or discipline.</summary>
    public async Task<List<NodeDto>> SearchAsync(Guid projectId, string? underPath, string? nodeType,
        string? discipline, string? text, CancellationToken ct = default)
    {
        await EnsureProjectAsync(projectId, ct);
        var categories = await CategoriesAsync(ct);
        var q = db.Nodes.AsNoTracking().Where(n => n.ProjectId == projectId);
        if (!string.IsNullOrWhiteSpace(underPath))
        {
            var prefix = underPath.TrimEnd('/');
            q = q.Where(n => n.Path == prefix || n.Path.StartsWith(prefix + "/"));
        }
        if (!string.IsNullOrWhiteSpace(nodeType)) q = q.Where(n => n.NodeTypeCode == nodeType.ToUpper());
        if (!string.IsNullOrWhiteSpace(discipline)) q = q.Where(n => n.DisciplineCode == discipline.ToUpper());
        if (!string.IsNullOrWhiteSpace(text))
        {
            var t = text.ToLower();
            q = q.Where(n => n.Code.ToLower().Contains(t) || n.Name.ToLower().Contains(t));
        }
        var list = await q.OrderBy(n => n.Path).Take(5000).ToListAsync(ct);
        return list.Select(n => n.ToDto(categories[n.NodeTypeCode])).ToList();
    }

    public async Task<NodeDto> GetNodeAsync(Guid projectId, Guid nodeId, CancellationToken ct = default)
    {
        var node = await FindNodeAsync(projectId, nodeId, ct);
        var categories = await CategoriesAsync(ct);
        return node.ToDto(categories[node.NodeTypeCode]);
    }

    /// <summary>What can be added under this node, for the "Add" menu of a tree UI.</summary>
    public async Task<List<AllowedChildDto>> AllowedChildrenAsync(Guid projectId, Guid nodeId, CancellationToken ct = default)
    {
        var node = await FindNodeAsync(projectId, nodeId, ct);
        var ctx = await LoadContextAsync(projectId, ct);
        return ctx.Template.AllowedChildren(node.NodeTypeCode).Order(StringComparer.Ordinal)
            .Select(code => ctx.Types[code])
            .Select(t => new AllowedChildDto(t.Code, t.Name, t.Category, t.RequiresDiscipline, t.IsLevel))
            .ToList();
    }

    // ---------------- Commands ----------------

    public async Task<NodeDto> AddNodeAsync(Guid projectId, CreateNodeRequest r, CancellationToken ct = default)
    {
        var ctx = await LoadContextAsync(projectId, ct);
        var parent = await FindNodeAsync(projectId, r.ParentId, ct);
        var registry = await SiblingRegistry.LoadAsync(db, projectId, parent, ct);
        var node = AddCore(ctx, registry, parent, new NodeTreeInput(r.NodeTypeCode, r.Code, r.Name,
            r.DisciplineCode, r.Description, r.Elevation, r.Height, r.Area, r.Attributes, Member: r.Member));
        await db.SaveChangesAsync(ct);
        return node.ToDto(ctx.Types[node.NodeTypeCode].Category);
    }

    /// <summary>Creates a whole nested branch under <paramref name="parentId"/> in one transaction.</summary>
    public async Task<List<NodeDto>> ImportAsync(Guid projectId, Guid parentId, List<NodeTreeInput> tree,
        CancellationToken ct = default)
    {
        var ctx = await LoadContextAsync(projectId, ct);
        var parent = await FindNodeAsync(projectId, parentId, ct);
        var registry = await SiblingRegistry.LoadAsync(db, projectId, parent, ct);
        var created = new List<HierarchyNode>();
        AddTree(ctx, registry, parent, tree, created);
        await db.SaveChangesAsync(ct);
        return created.Select(n => n.ToDto(ctx.Types[n.NodeTypeCode].Category)).ToList();
    }

    public async Task<List<NodeDto>> GenerateFloorsAsync(Guid projectId, Guid buildingId, GenerateFloorsRequest r,
        CancellationToken ct = default)
    {
        if (r.AboveGroundFloors is < 0 or > 300) throw new DomainException("Above-ground floors must be between 0 and 300.");
        if (r.Basements is < 0 or > 20) throw new DomainException("Basements must be between 0 and 20.");
        if (r.TypicalFloorHeight <= 0) throw new DomainException("Typical floor height must be greater than zero.");

        var disciplineNames = await db.Disciplines.AsNoTracking().ToDictionaryAsync(d => d.Code, d => d.Name, ct);
        List<NodeTreeInput>? DisciplineGroups() => r.DisciplinesPerFloor?
            .Select(c => c.ToUpperInvariant())
            .Select(c => new NodeTreeInput("DISCIPLINE", c,
                disciplineNames.TryGetValue(c, out var name) ? name : c, c))
            .ToList();

        var floors = new List<NodeTreeInput>();
        var basementHeight = r.BasementHeight ?? r.TypicalFloorHeight;
        var groundHeight = r.GroundFloorHeight ?? r.TypicalFloorHeight;

        for (var i = r.Basements; i >= 1; i--)
            floors.Add(new NodeTreeInput("FLOOR", $"B{i}", $"Basement {i}", Elevation: r.GroundElevation - i * basementHeight,
                Height: basementHeight, Children: DisciplineGroups()));

        floors.Add(new NodeTreeInput("FLOOR", "GF", "Ground Floor", Elevation: r.GroundElevation, Height: groundHeight,
            Children: DisciplineGroups()));

        for (var i = 1; i <= r.AboveGroundFloors; i++)
            floors.Add(new NodeTreeInput("FLOOR", $"L{i:00}", $"Level {i:00}",
                Elevation: r.GroundElevation + groundHeight + (i - 1) * r.TypicalFloorHeight,
                Height: r.TypicalFloorHeight, Children: DisciplineGroups()));

        if (r.IncludeTerrace)
            floors.Add(new NodeTreeInput("FLOOR", "TER", "Terrace",
                Elevation: r.GroundElevation + groundHeight + r.AboveGroundFloors * r.TypicalFloorHeight,
                Children: DisciplineGroups()));

        return await ImportAsync(projectId, buildingId, floors, ct);
    }

    public async Task<NodeDto> UpdateNodeAsync(Guid projectId, Guid nodeId, UpdateNodeRequest r, CancellationToken ct = default)
    {
        var ctx = await LoadContextAsync(projectId, ct);
        var node = await FindNodeAsync(projectId, nodeId, ct, tracked: true);
        var type = ctx.Types[node.NodeTypeCode];

        var code = Codes.Normalise(r.Code, "Node code");
        if (string.IsNullOrWhiteSpace(r.Name)) throw new DomainException("Node name is required.");

        if (node.ParentId is null && code != node.Code)
            throw new DomainException("The root node's code is the project code; change it on the project instead.");

        var discipline = NormaliseDiscipline(ctx, type, r.DisciplineCode, inherited: null);
        if (discipline != node.DisciplineCode && node.DisciplineCode is not null)
        {
            // Items that inherited the old discipline follow the group they sit in.
            var prefix = node.Path + "/";
            var inheritedFromThis = await db.Nodes
                .Where(n => n.ProjectId == projectId && n.Path.StartsWith(prefix) && n.DisciplineCode == node.DisciplineCode)
                .ToListAsync(ct);
            foreach (var d in inheritedFromThis) d.DisciplineCode = discipline;
        }

        if (code != node.Code)
        {
            var parentPath = node.Path[..node.Path.LastIndexOf('/')];
            var newPath = HierarchyNode.BuildPath(parentPath, code);
            if (await db.Nodes.AnyAsync(n => n.ProjectId == projectId && n.Path == newPath, ct))
                throw new ConflictException($"'{code}' already exists under {parentPath}.");
            await RewriteSubtreeAsync(node, newPath, node.Depth, ct);
            node.Code = code;
        }

        node.Name = r.Name.Trim();
        node.DisciplineCode = discipline;
        node.Description = r.Description;
        node.Elevation = r.Elevation;
        node.Height = r.Height;
        node.Area = r.Area;
        node.AttributesJson = Mapping.ToJson(r.Attributes);
        node.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return node.ToDto(type.Category);
    }

    public async Task<NodeDto> MoveNodeAsync(Guid projectId, Guid nodeId, MoveNodeRequest r, CancellationToken ct = default)
    {
        var ctx = await LoadContextAsync(projectId, ct);
        var node = await FindNodeAsync(projectId, nodeId, ct, tracked: true);
        if (node.ParentId is null) throw new DomainException("The root node cannot be moved.");
        var newParent = await FindNodeAsync(projectId, r.NewParentId, ct, tracked: true);

        if (newParent.Id == node.Id || newParent.Path.StartsWith(node.Path + "/"))
            throw new DomainException("A node cannot be moved under itself or one of its own children.");
        if (!ctx.Template.Allows(newParent.NodeTypeCode, node.NodeTypeCode))
            throw RuleViolation(ctx, newParent.NodeTypeCode, node.NodeTypeCode);

        var newPath = HierarchyNode.BuildPath(newParent.Path, node.Code);
        if (newParent.Id != node.ParentId &&
            await db.Nodes.AnyAsync(n => n.ProjectId == projectId && n.Path == newPath, ct))
            throw new ConflictException($"'{node.Code}' already exists under {newParent.Path}.");

        var siblings = await db.Nodes
            .Where(n => n.ProjectId == projectId && n.ParentId == newParent.Id && n.Id != node.Id)
            .OrderBy(n => n.SortOrder).ToListAsync(ct);
        var position = Math.Clamp(r.SortOrder ?? siblings.Count, 0, siblings.Count);
        siblings.Insert(position, node);
        for (var i = 0; i < siblings.Count; i++) siblings[i].SortOrder = i;

        await RewriteSubtreeAsync(node, newPath, newParent.Depth + 1, ct);
        node.ParentId = newParent.Id;
        node.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return node.ToDto(ctx.Types[node.NodeTypeCode].Category);
    }

    /// <summary>Deletes a node. With children, <paramref name="recursive"/> must be true. Returns the number deleted.</summary>
    public async Task<int> DeleteNodeAsync(Guid projectId, Guid nodeId, bool recursive, CancellationToken ct = default)
    {
        var node = await FindNodeAsync(projectId, nodeId, ct, tracked: true);
        if (node.ParentId is null) throw new DomainException("The root node cannot be deleted; delete the project instead.");

        var prefix = node.Path + "/";
        var descendants = await db.Nodes.Where(n => n.ProjectId == projectId && n.Path.StartsWith(prefix)).ToListAsync(ct);
        if (descendants.Count > 0 && !recursive)
            throw new ConflictException($"{node.Path} has {descendants.Count} child node(s). Pass recursive=true to delete the whole branch.");

        // Deepest first so no row is removed while a child still points at it.
        foreach (var level in descendants.Append(node).GroupBy(n => n.Depth).OrderByDescending(g => g.Key))
        {
            db.Nodes.RemoveRange(level);
            await db.SaveChangesAsync(ct);
        }
        return descendants.Count + 1;
    }

    // ---------------- Internals ----------------

    internal sealed record Context(HierarchyTemplate Template, Dictionary<string, NodeType> Types, HashSet<string> Disciplines,
        Dictionary<string, MemberCategory> Categories, Dictionary<string, SteelSection> Sections);

    internal async Task<Context> LoadContextAsync(Guid projectId, CancellationToken ct)
    {
        var templateCode = await db.Projects.Where(p => p.Id == projectId).Select(p => p.HierarchyTemplateCode)
            .FirstOrDefaultAsync(ct) ?? throw new NotFoundException($"Project {projectId} not found.");
        return await LoadContextForTemplateAsync(templateCode, ct);
    }

    internal async Task<Context> LoadContextForTemplateAsync(string templateCode, CancellationToken ct)
    {
        var template = await db.Templates.AsNoTracking().Include(t => t.Rules)
            .FirstOrDefaultAsync(t => t.Code == templateCode, ct)
            ?? throw new DomainException($"Hierarchy template '{templateCode}' does not exist.");
        var types = await db.NodeTypes.AsNoTracking().ToDictionaryAsync(t => t.Code, ct);
        var disciplines = (await db.Disciplines.AsNoTracking().Select(d => d.Code).ToListAsync(ct)).ToHashSet();
        var categories = await db.MemberCategories.AsNoTracking().ToDictionaryAsync(c => c.Code, ct);
        var sections = await db.SteelSections.AsNoTracking().ToDictionaryAsync(x => x.Designation, StringComparer.OrdinalIgnoreCase, ct);
        return new Context(template, types, disciplines, categories, sections);
    }

    internal void AddTree(Context ctx, SiblingRegistry registry, HierarchyNode parent, IEnumerable<NodeTreeInput> inputs,
        List<HierarchyNode> created)
    {
        foreach (var input in inputs)
        {
            var node = AddCore(ctx, registry, parent, input);
            created.Add(node);
            if (input.Children is { Count: > 0 }) AddTree(ctx, registry, node, input.Children, created);
        }
    }

    private HierarchyNode AddCore(Context ctx, SiblingRegistry registry, HierarchyNode parent, NodeTreeInput input)
    {
        var typeCode = input.NodeTypeCode?.Trim().ToUpperInvariant() ?? "";
        if (!ctx.Types.TryGetValue(typeCode, out var type))
            throw new DomainException($"Unknown node type '{input.NodeTypeCode}'.");
        var code = Codes.Normalise(input.Code, "Node code");
        if (string.IsNullOrWhiteSpace(input.Name)) throw new DomainException($"Name is required for node '{code}'.");
        if (!ctx.Template.Allows(parent.NodeTypeCode, typeCode)) throw RuleViolation(ctx, parent.NodeTypeCode, typeCode);

        var path = HierarchyNode.BuildPath(parent.Path, code);
        if (!registry.TryReserve(path))
            throw new ConflictException($"'{code}' already exists under {parent.Path}.");

        var node = new HierarchyNode
        {
            ProjectId = parent.ProjectId,
            ParentId = parent.Id,
            NodeTypeCode = typeCode,
            Code = code,
            Name = input.Name.Trim(),
            Description = input.Description,
            DisciplineCode = NormaliseDiscipline(ctx, type, input.DisciplineCode, parent.DisciplineCode),
            Path = path,
            Depth = parent.Depth + 1,
            SortOrder = registry.NextSortOrder(parent.Id),
            Elevation = input.Elevation,
            Height = input.Height,
            Area = input.Area,
            AttributesJson = Mapping.ToJson(input.Attributes)
        };
        db.Nodes.Add(node);

        if (input.Member is { } m)
        {
            if (typeCode != "MEMBER") throw new DomainException($"Steel details can only be given for MEMBER nodes, not {typeCode}.");
            db.Members.Add(BuildMember(ctx.Categories, ctx.Sections, node.Id, m));
        }
        return node;
    }

    internal static StructuralMember BuildMember(IReadOnlyDictionary<string, MemberCategory> categories,
        IReadOnlyDictionary<string, SteelSection> sections, Guid nodeId, MemberInput m)
    {
        var categoryCode = m.CategoryCode?.Trim().ToUpperInvariant() ?? "";
        if (!categories.TryGetValue(categoryCode, out var category))
            throw new DomainException($"Unknown member category '{m.CategoryCode}'. Use one of: {string.Join(", ", categories.Keys)}.");
        if (!sections.TryGetValue(m.SectionDesignation?.Trim() ?? "", out var section))
            throw new DomainException($"Unknown steel section '{m.SectionDesignation}'. See /api/steel-sections.");
        var grade = (m.Grade ?? "E250").Trim().ToUpperInvariant();
        StructuralMember.Validate(category, section, grade, m.LengthM, m.Quantity);
        return new StructuralMember
        {
            NodeId = nodeId, CategoryCode = category.Code, SectionDesignation = section.Designation, Grade = grade,
            LengthM = m.LengthM, Quantity = m.Quantity, Remarks = m.Remarks
        };
    }

    private static string? NormaliseDiscipline(Context ctx, NodeType type, string? requested, string? inherited)
    {
        var code = string.IsNullOrWhiteSpace(requested) ? null : requested.Trim().ToUpperInvariant();
        if (code is not null && !ctx.Disciplines.Contains(code))
            throw new DomainException($"Unknown discipline '{requested}'.");
        code ??= inherited;
        if (code is null && type.RequiresDiscipline)
            throw new DomainException($"A {type.Name} node must have a discipline (e.g. CIV, STR, PIP).");
        return code;
    }

    private static DomainException RuleViolation(Context ctx, string parentType, string childType)
    {
        var allowed = ctx.Template.AllowedChildren(parentType).Order(StringComparer.Ordinal).ToList();
        var hint = allowed.Count == 0 ? "nothing can be added there" : "allowed: " + string.Join(", ", allowed);
        return new DomainException(
            $"Template {ctx.Template.Code} does not allow {childType} under {parentType} ({hint}).");
    }

    /// <summary>Changes the path (and depth) of a node and every node below it.</summary>
    internal async Task RewriteSubtreeAsync(HierarchyNode node, string newPath, int newDepth, CancellationToken ct)
    {
        var oldPath = node.Path;
        var depthDelta = newDepth - node.Depth;
        if (oldPath == newPath && depthDelta == 0) return;

        var prefix = oldPath + "/";
        var descendants = await db.Nodes.Where(n => n.ProjectId == node.ProjectId && n.Path.StartsWith(prefix)).ToListAsync(ct);
        foreach (var d in descendants)
        {
            d.Path = newPath + d.Path[oldPath.Length..];
            d.Depth += depthDelta;
        }
        node.Path = newPath;
        node.Depth = newDepth;
    }

    private async Task<HierarchyNode> FindNodeAsync(Guid projectId, Guid nodeId, CancellationToken ct, bool tracked = false)
    {
        var q = tracked ? db.Nodes : db.Nodes.AsNoTracking();
        var node = await q.FirstOrDefaultAsync(n => n.Id == nodeId && n.ProjectId == projectId, ct);
        if (node is null)
        {
            await EnsureProjectAsync(projectId, ct);
            throw new NotFoundException($"Node {nodeId} not found in project {projectId}.");
        }
        return node;
    }

    private async Task EnsureProjectAsync(Guid projectId, CancellationToken ct)
    {
        if (!await db.Projects.AnyAsync(p => p.Id == projectId, ct))
            throw new NotFoundException($"Project {projectId} not found.");
    }

    private async Task<Dictionary<string, NodeCategory>> CategoriesAsync(CancellationToken ct) =>
        await db.NodeTypes.AsNoTracking().ToDictionaryAsync(t => t.Code, t => t.Category, ct);
}

/// <summary>
/// Tracks which paths are taken and the next sort order per parent while a
/// batch of nodes is being added, before anything is saved.
/// </summary>
internal sealed class SiblingRegistry
{
    private readonly HashSet<string> _paths = new(StringComparer.Ordinal);
    private readonly Dictionary<Guid, int> _nextSort = new();

    public static async Task<SiblingRegistry> LoadAsync(AppDbContext db, Guid projectId, HierarchyNode parent, CancellationToken ct)
    {
        var prefix = parent.Path + "/";
        var existing = await db.Nodes.AsNoTracking()
            .Where(n => n.ProjectId == projectId && n.Path.StartsWith(prefix))
            .Select(n => new { n.ParentId, n.Path, n.SortOrder })
            .ToListAsync(ct);
        var r = new SiblingRegistry();
        foreach (var e in existing)
        {
            r._paths.Add(e.Path);
            if (e.ParentId is { } p) r._nextSort[p] = Math.Max(r._nextSort.GetValueOrDefault(p), e.SortOrder + 1);
        }
        return r;
    }

    public static SiblingRegistry Empty() => new();

    public bool TryReserve(string path) => _paths.Add(path);

    public int NextSortOrder(Guid parentId)
    {
        var next = _nextSort.GetValueOrDefault(parentId);
        _nextSort[parentId] = next + 1;
        return next;
    }
}
