using ConstructionSuite.Domain.Common;
using ConstructionSuite.Domain.Structural;
using ConstructionSuite.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace ConstructionSuite.Infrastructure.Services;

/// <summary>
/// Structural steel: the SP 6 references, member categories and section
/// library, member details on MEMBER nodes, and the steel take-off.
/// </summary>
public class StructuralService(AppDbContext db)
{
    public Task<List<DesignReference>> ReferencesAsync(CancellationToken ct = default) =>
        db.DesignReferences.AsNoTracking().OrderBy(r => r.SortOrder).ToListAsync(ct);

    public Task<List<MemberCategory>> CategoriesAsync(CancellationToken ct = default) =>
        db.MemberCategories.AsNoTracking().OrderBy(c => c.SortOrder).ToListAsync(ct);

    public async Task<List<SectionDto>> SectionsAsync(string? series, SectionShape? shape, string? reference,
        CancellationToken ct = default)
    {
        var q = db.SteelSections.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(series)) q = q.Where(s => s.Series == series.ToUpper());
        if (shape is not null) q = q.Where(s => s.Shape == shape);
        if (!string.IsNullOrWhiteSpace(reference)) q = q.Where(s => s.DesignReferenceCode == reference.ToUpper());
        var list = await q.ToListAsync(ct);
        return list.OrderBy(s => s.Series).ThenBy(s => s.Depth).ThenBy(s => s.Width).ThenBy(s => s.WebThickness)
            .Select(ToDto).ToList();
    }

    /// <summary>Adds a section worked out from its dimensions, e.g. a plate girder PG 1200x400x12x25.</summary>
    public async Task<SectionDto> CreateSectionAsync(CreateSectionRequest r, CancellationToken ct = default)
    {
        var s = SteelSection.FromGeometry(r.Shape, r.Depth, r.Width, r.Thickness, r.FlangeThickness, r.Lip);
        if (await db.SteelSections.AnyAsync(x => x.Designation == s.Designation, ct))
            throw new ConflictException($"Section '{s.Designation}' already exists.");
        db.SteelSections.Add(s);
        await db.SaveChangesAsync(ct);
        return ToDto(s);
    }

    public async Task<MemberDto> GetMemberAsync(Guid projectId, Guid nodeId, CancellationToken ct = default)
    {
        var rows = (await MemberRows(projectId, null).ToListAsync(ct)).Where(x => x.Node.Id == nodeId).ToList();
        return rows.Count == 0
            ? throw new NotFoundException($"Node {nodeId} has no steel member details.")
            : ToDto(rows[0]);
    }

    /// <summary>Sets (creates or replaces) the steel details of a MEMBER node.</summary>
    public async Task<MemberDto> SetMemberAsync(Guid projectId, Guid nodeId, MemberInput input, CancellationToken ct = default)
    {
        var node = await db.Nodes.AsNoTracking().FirstOrDefaultAsync(n => n.Id == nodeId && n.ProjectId == projectId, ct)
                   ?? throw new NotFoundException($"Node {nodeId} not found in project {projectId}.");
        if (node.NodeTypeCode != "MEMBER")
            throw new DomainException($"Steel details can only be set on MEMBER nodes; {node.Path} is {node.NodeTypeCode}.");

        var categories = await db.MemberCategories.AsNoTracking().ToDictionaryAsync(c => c.Code, ct);
        var section = await db.SteelSections.AsNoTracking()
            .Where(s => s.Designation == input.SectionDesignation.Trim()).ToDictionaryAsync(s => s.Designation, StringComparer.OrdinalIgnoreCase, ct);
        var built = HierarchyService.BuildMember(categories, section, nodeId, input);

        var existing = await db.Members.FirstOrDefaultAsync(m => m.NodeId == nodeId, ct);
        if (existing is null) db.Members.Add(built);
        else db.Entry(existing).CurrentValues.SetValues(built);
        await db.SaveChangesAsync(ct);
        return await GetMemberAsync(projectId, nodeId, ct);
    }

    public async Task<List<MemberDto>> MembersAsync(Guid projectId, string? under, CancellationToken ct = default)
    {
        await EnsureProjectAsync(projectId, ct);
        var rows = await MemberRows(projectId, under).ToListAsync(ct);
        return rows.Select(ToDto).OrderBy(m => m.Path).ToList();
    }

    /// <summary>
    /// Steel tonnage for the project or a branch, grouped by SP 6 part, member category,
    /// section, grade and top-level structure.
    /// </summary>
    public async Task<SteelTakeoffDto> TakeoffAsync(Guid projectId, string? under, CancellationToken ct = default)
    {
        var members = await MembersAsync(projectId, under, ct);
        var references = await db.DesignReferences.AsNoTracking().ToDictionaryAsync(r => r.Code, r => r.Title, ct);

        // The structure a member belongs to = its nearest STEEL_STRUCTURE / STRUCTURE ancestor.
        var structures = await db.Nodes.AsNoTracking()
            .Where(n => n.ProjectId == projectId && (n.NodeTypeCode == "STEEL_STRUCTURE" || n.NodeTypeCode == "STRUCTURE"))
            .Select(n => new { n.Path, n.Name }).ToListAsync(ct);
        string StructureOf(string path) => structures.Where(s => path.StartsWith(s.Path + "/"))
            .OrderBy(s => s.Path.Length).Select(s => s.Path).FirstOrDefault() ?? "(none)";
        var structureNames = structures.ToDictionary(s => s.Path, s => s.Name);

        List<TakeoffLine> By(Func<MemberDto, string> key, Func<string, string> name) => members
            .GroupBy(key)
            .Select(g => new TakeoffLine(g.Key, name(g.Key), g.Sum(m => m.Quantity), g.Sum(m => m.LengthM * m.Quantity),
                Math.Round(g.Sum(m => m.WeightT), 3)))
            .OrderByDescending(l => l.WeightT).ToList();

        return new SteelTakeoffDto(
            under ?? "(whole project)", members.Count, members.Sum(m => m.Quantity),
            members.Sum(m => m.LengthM * m.Quantity), Math.Round(members.Sum(m => m.WeightT), 3),
            By(m => m.DesignReference, k => references.GetValueOrDefault(k, k)),
            By(m => m.CategoryCode, k => members.First(m => m.CategoryCode == k).CategoryName),
            By(m => m.SectionDesignation, k => k),
            By(m => m.Grade, k => $"IS 2062 {k}"),
            By(m => StructureOf(m.Path), k => structureNames.GetValueOrDefault(k, k)));
    }

    private sealed record Row(Domain.Hierarchy.HierarchyNode Node, StructuralMember Member, MemberCategory Category, SteelSection Section);

    private IQueryable<Row> MemberRows(Guid projectId, string? under)
    {
        var nodes = db.Nodes.AsNoTracking().Where(n => n.ProjectId == projectId);
        if (!string.IsNullOrWhiteSpace(under))
        {
            var prefix = under.TrimEnd('/');
            nodes = nodes.Where(n => n.Path == prefix || n.Path.StartsWith(prefix + "/"));
        }
        return from m in db.Members.AsNoTracking()
               join n in nodes on m.NodeId equals n.Id
               join c in db.MemberCategories.AsNoTracking() on m.CategoryCode equals c.Code
               join s in db.SteelSections.AsNoTracking() on m.SectionDesignation equals s.Designation
               select new Row(n, m, c, s);
    }

    private static MemberDto ToDto(Row r) => new(
        r.Node.Id, r.Node.Path, r.Node.Code, r.Node.Name, r.Category.Code, r.Category.Name, r.Section.Designation,
        r.Member.Grade, r.Member.LengthM, r.Member.Quantity, r.Section.MassKgPerM,
        StructuralMember.WeightTonnes(r.Section.MassKgPerM, r.Member.LengthM, r.Member.Quantity),
        r.Section.DesignReferenceCode, r.Category.DesignReferenceCode, r.Member.Remarks);

    private static SectionDto ToDto(SteelSection s) => new(s.Designation, s.Series, s.Shape, s.Depth, s.Width,
        s.WebThickness, s.FlangeThickness, s.Lip, s.AreaCm2, s.MassKgPerM, s.DesignReferenceCode, s.IsStandard);

    private async Task EnsureProjectAsync(Guid projectId, CancellationToken ct)
    {
        if (!await db.Projects.AnyAsync(p => p.Id == projectId, ct))
            throw new NotFoundException($"Project {projectId} not found.");
    }
}
