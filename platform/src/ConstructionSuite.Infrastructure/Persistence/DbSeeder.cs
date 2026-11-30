using ConstructionSuite.Domain.Hierarchy;
using ConstructionSuite.Domain.Scheduling;
using ConstructionSuite.Domain.Structural;
using Microsoft.EntityFrameworkCore;

namespace ConstructionSuite.Infrastructure.Persistence;

/// <summary>
/// Inserts the shipped catalogue rows that are missing (disciplines, node types,
/// templates and their rules, SP 6 references, member categories, steel sections).
/// Safe to run on every start: existing rows are left alone, so a database
/// created by an earlier version picks up new templates and rules.
/// </summary>
public static class DbSeeder
{
    public static async Task SeedAsync(AppDbContext db, CancellationToken ct = default)
    {
        await AddMissing(db.Disciplines, ReferenceData.Disciplines, d => d.Code, d => new Discipline
            { Code = d.Code, Name = d.Name, Color = d.Color, SortOrder = d.SortOrder }, ct);
        await AddMissing(db.NodeTypes, ReferenceData.NodeTypes, t => t.Code, t => new NodeType
        {
            Code = t.Code, Name = t.Name, Category = t.Category, IsLevel = t.IsLevel,
            RequiresDiscipline = t.RequiresDiscipline, Description = t.Description
        }, ct);
        await AddMissing(db.DesignReferences, StructuralCatalogue.References, r => r.Code, r => new DesignReference
            { Code = r.Code, Title = r.Title, Covers = r.Covers, SortOrder = r.SortOrder }, ct);
        await db.SaveChangesAsync(ct);

        await AddMissing(db.MemberCategories, StructuralCatalogue.Categories, c => c.Code, c => new MemberCategory
        {
            Code = c.Code, Name = c.Name, DesignReferenceCode = c.DesignReferenceCode,
            RequiredShape = c.RequiredShape, SortOrder = c.SortOrder
        }, ct);
        await AddMissing(db.SteelSections, StructuralCatalogue.Sections(), s => s.Designation, s => s, ct);

        var globalCalendars = await db.Calendars.Where(c => c.ProjectId == null).Select(c => c.Code).ToListAsync(ct);
        db.Calendars.AddRange(CalendarCatalogue.Calendars().Where(c => !globalCalendars.Contains(c.Code)));

        var templates = await db.Templates.Include(t => t.Rules).ToDictionaryAsync(t => t.Code, ct);
        foreach (var shipped in ReferenceData.Templates())
        {
            if (!templates.TryGetValue(shipped.Code, out var existing))
            {
                db.Templates.Add(shipped);
                continue;
            }
            foreach (var rule in shipped.Rules.Where(r => !existing.Allows(r.ParentTypeCode, r.ChildTypeCode)))
                existing.Rules.Add(new HierarchyRule
                    { TemplateCode = existing.Code, ParentTypeCode = rule.ParentTypeCode, ChildTypeCode = rule.ChildTypeCode });
        }
        await db.SaveChangesAsync(ct);
    }

    private static async Task AddMissing<T>(DbSet<T> set, IEnumerable<T> shipped, Func<T, string> key, Func<T, T> copy,
        CancellationToken ct) where T : class
    {
        var existing = (await set.AsNoTracking().ToListAsync(ct)).Select(key).ToHashSet();
        set.AddRange(shipped.Where(x => !existing.Contains(key(x))).Select(copy));
    }
}
