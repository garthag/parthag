using ConstructionSuite.Domain.Common;
using ConstructionSuite.Domain.Hierarchy;
using ConstructionSuite.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace ConstructionSuite.Infrastructure.Services;

/// <summary>Disciplines, node types and hierarchy templates (the catalogue).</summary>
public class ReferenceService(AppDbContext db)
{
    public Task<List<Discipline>> DisciplinesAsync(CancellationToken ct = default) =>
        db.Disciplines.AsNoTracking().OrderBy(d => d.SortOrder).ToListAsync(ct);

    public Task<List<NodeType>> NodeTypesAsync(CancellationToken ct = default) =>
        db.NodeTypes.AsNoTracking().OrderBy(t => t.Category).ThenBy(t => t.Code).ToListAsync(ct);

    public async Task<List<TemplateDto>> TemplatesAsync(CancellationToken ct = default)
    {
        var list = await db.Templates.AsNoTracking().Include(t => t.Rules).OrderBy(t => t.Code).ToListAsync(ct);
        return list.Select(ToDto).ToList();
    }

    public async Task<TemplateDto> TemplateAsync(string code, CancellationToken ct = default)
    {
        var t = await db.Templates.AsNoTracking().Include(x => x.Rules)
                    .FirstOrDefaultAsync(x => x.Code == code.ToUpper(), ct)
                ?? throw new NotFoundException($"Hierarchy template '{code}' not found.");
        return ToDto(t);
    }

    /// <summary>A company-specific breakdown, e.g. "Plant › Unit › Floor › Discipline".</summary>
    public async Task<TemplateDto> CreateTemplateAsync(CreateTemplateRequest r, CancellationToken ct = default)
    {
        var code = Codes.Normalise(r.Code, "Template code");
        if (string.IsNullOrWhiteSpace(r.Name)) throw new DomainException("Template name is required.");
        if (await db.Templates.AnyAsync(t => t.Code == code, ct))
            throw new ConflictException($"Template '{code}' already exists.");

        var types = (await db.NodeTypes.Select(t => t.Code).ToListAsync(ct)).ToHashSet();
        string Type(string c)
        {
            var u = c?.Trim().ToUpperInvariant() ?? "";
            return types.Contains(u) ? u : throw new DomainException($"Unknown node type '{c}'.");
        }

        var template = new HierarchyTemplate
        {
            Code = code, Name = r.Name.Trim(), Description = r.Description, RootNodeTypeCode = Type(r.RootNodeTypeCode)
        };
        foreach (var (parent, child) in r.Rules.Select(x => (Type(x.ParentTypeCode), Type(x.ChildTypeCode))).Distinct())
            template.Rules.Add(new HierarchyRule { TemplateCode = code, ParentTypeCode = parent, ChildTypeCode = child });
        if (template.Rules.All(x => x.ParentTypeCode != template.RootNodeTypeCode))
            throw new DomainException("At least one rule must allow children under the root node type.");

        db.Templates.Add(template);
        await db.SaveChangesAsync(ct);
        return ToDto(template);
    }

    public async Task DeleteTemplateAsync(string code, CancellationToken ct = default)
    {
        var t = await db.Templates.FirstOrDefaultAsync(x => x.Code == code.ToUpper(), ct)
                ?? throw new NotFoundException($"Hierarchy template '{code}' not found.");
        if (t.IsSystem) throw new DomainException("Built-in templates cannot be deleted.");
        if (await db.Projects.AnyAsync(p => p.HierarchyTemplateCode == t.Code, ct))
            throw new ConflictException($"Template '{t.Code}' is used by a project.");
        db.Templates.Remove(t);
        await db.SaveChangesAsync(ct);
    }

    private static TemplateDto ToDto(HierarchyTemplate t) => new(t.Code, t.Name, t.Description, t.RootNodeTypeCode,
        t.IsSystem, t.Rules.OrderBy(r => r.ParentTypeCode).ThenBy(r => r.ChildTypeCode)
            .Select(r => new RuleDto(r.ParentTypeCode, r.ChildTypeCode)).ToList());
}
