using ConstructionSuite.Domain.Hierarchy;
using Microsoft.EntityFrameworkCore;

namespace ConstructionSuite.Infrastructure.Persistence;

/// <summary>Inserts the shipped disciplines, node types and templates that are missing. Safe to run on every start.</summary>
public static class DbSeeder
{
    public static async Task SeedAsync(AppDbContext db, CancellationToken ct = default)
    {
        var disciplines = await db.Disciplines.Select(d => d.Code).ToListAsync(ct);
        db.Disciplines.AddRange(ReferenceData.Disciplines.Where(d => !disciplines.Contains(d.Code))
            .Select(d => new Discipline { Code = d.Code, Name = d.Name, Color = d.Color, SortOrder = d.SortOrder }));

        var types = await db.NodeTypes.Select(t => t.Code).ToListAsync(ct);
        db.NodeTypes.AddRange(ReferenceData.NodeTypes.Where(t => !types.Contains(t.Code))
            .Select(t => new NodeType
            {
                Code = t.Code, Name = t.Name, Category = t.Category, IsLevel = t.IsLevel,
                RequiresDiscipline = t.RequiresDiscipline, Description = t.Description
            }));
        await db.SaveChangesAsync(ct);

        var templates = await db.Templates.Select(t => t.Code).ToListAsync(ct);
        db.Templates.AddRange(ReferenceData.Templates().Where(t => !templates.Contains(t.Code)));
        await db.SaveChangesAsync(ct);
    }
}
