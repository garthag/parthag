using System.Text;
using ConstructionSuite.Domain.Hierarchy;
using ConstructionSuite.Domain.Projects;
using ConstructionSuite.Domain.Structural;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;

namespace ConstructionSuite.Infrastructure.Persistence;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<HierarchyNode> Nodes => Set<HierarchyNode>();
    public DbSet<HierarchyTemplate> Templates => Set<HierarchyTemplate>();
    public DbSet<HierarchyRule> Rules => Set<HierarchyRule>();
    public DbSet<NodeType> NodeTypes => Set<NodeType>();
    public DbSet<Discipline> Disciplines => Set<Discipline>();
    public DbSet<DesignReference> DesignReferences => Set<DesignReference>();
    public DbSet<MemberCategory> MemberCategories => Set<MemberCategory>();
    public DbSet<SteelSection> SteelSections => Set<SteelSection>();
    public DbSet<StructuralMember> Members => Set<StructuralMember>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<Discipline>(e =>
        {
            e.ToTable("discipline");
            e.HasKey(x => x.Code);
            e.Property(x => x.Code).HasMaxLength(10);
            e.Property(x => x.Name).HasMaxLength(100).IsRequired();
            e.Property(x => x.Color).HasMaxLength(9);
        });

        b.Entity<NodeType>(e =>
        {
            e.ToTable("node_type");
            e.HasKey(x => x.Code);
            e.Property(x => x.Code).HasMaxLength(30);
            e.Property(x => x.Name).HasMaxLength(100).IsRequired();
            e.Property(x => x.Category).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Description).HasMaxLength(500);
        });

        b.Entity<HierarchyTemplate>(e =>
        {
            e.ToTable("hierarchy_template");
            e.HasKey(x => x.Code);
            e.Property(x => x.Code).HasMaxLength(30);
            e.Property(x => x.Name).HasMaxLength(200).IsRequired();
            e.Property(x => x.Description).HasMaxLength(1000);
            e.Property(x => x.RootNodeTypeCode).HasMaxLength(30);
            e.HasOne<NodeType>().WithMany().HasForeignKey(x => x.RootNodeTypeCode).OnDelete(DeleteBehavior.Restrict);
            e.HasMany(x => x.Rules).WithOne().HasForeignKey(r => r.TemplateCode).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<HierarchyRule>(e =>
        {
            e.ToTable("hierarchy_rule");
            e.HasKey(x => x.Id);
            e.Property(x => x.TemplateCode).HasMaxLength(30);
            e.Property(x => x.ParentTypeCode).HasMaxLength(30);
            e.Property(x => x.ChildTypeCode).HasMaxLength(30);
            e.HasIndex(x => new { x.TemplateCode, x.ParentTypeCode, x.ChildTypeCode }).IsUnique();
            e.HasOne<NodeType>().WithMany().HasForeignKey(x => x.ParentTypeCode).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<NodeType>().WithMany().HasForeignKey(x => x.ChildTypeCode).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<Project>(e =>
        {
            e.ToTable("project");
            e.HasKey(x => x.Id);
            e.Property(x => x.Code).HasMaxLength(50).IsRequired();
            e.HasIndex(x => x.Code).IsUnique();
            e.Property(x => x.Name).HasMaxLength(200).IsRequired();
            e.Property(x => x.Description).HasMaxLength(2000);
            e.Property(x => x.Type).HasConversion<string>().HasMaxLength(30);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.ClientName).HasMaxLength(200);
            e.Property(x => x.ContractorName).HasMaxLength(200);
            e.Property(x => x.ConsultantName).HasMaxLength(200);
            e.Property(x => x.ContractNumber).HasMaxLength(100);
            e.Property(x => x.PlotArea).HasPrecision(18, 3);
            e.Property(x => x.BuiltUpArea).HasPrecision(18, 3);
            e.Property(x => x.HierarchyTemplateCode).HasMaxLength(30);
            e.HasOne(x => x.HierarchyTemplate).WithMany().HasForeignKey(x => x.HierarchyTemplateCode)
                .OnDelete(DeleteBehavior.Restrict);

            e.OwnsOne(x => x.Location, o =>
            {
                o.Property(p => p.SiteName).HasMaxLength(200);
                o.Property(p => p.Address).HasMaxLength(500);
                o.Property(p => p.City).HasMaxLength(100);
                o.Property(p => p.State).HasMaxLength(100);
                o.Property(p => p.Country).HasMaxLength(100);
                o.Property(p => p.PostalCode).HasMaxLength(20);
            });
            e.OwnsOne(x => x.Coordinates, o =>
            {
                o.Property(p => p.OriginEasting).HasPrecision(18, 4);
                o.Property(p => p.OriginNorthing).HasPrecision(18, 4);
                o.Property(p => p.OriginElevation).HasPrecision(18, 4);
                o.Property(p => p.TrueNorthRotationDeg).HasPrecision(9, 4);
            });
            e.OwnsOne(x => x.Measurement, o =>
            {
                o.Property(p => p.System).HasConversion<string>().HasMaxLength(10);
                o.Property(p => p.LengthUnit).HasMaxLength(10);
                o.Property(p => p.AreaUnit).HasMaxLength(10);
                o.Property(p => p.VolumeUnit).HasMaxLength(10);
                o.Property(p => p.MassUnit).HasMaxLength(10);
                o.Property(p => p.Currency).HasMaxLength(3);
            });
            e.Navigation(x => x.Location).IsRequired();
            e.Navigation(x => x.Coordinates).IsRequired();
            e.Navigation(x => x.Measurement).IsRequired();
        });

        b.Entity<HierarchyNode>(e =>
        {
            e.ToTable("hierarchy_node");
            e.HasKey(x => x.Id);
            e.Property(x => x.Code).HasMaxLength(50).IsRequired();
            e.Property(x => x.Name).HasMaxLength(200).IsRequired();
            e.Property(x => x.Description).HasMaxLength(2000);
            e.Property(x => x.Path).HasMaxLength(1000).IsRequired();
            e.Property(x => x.NodeTypeCode).HasMaxLength(30);
            e.Property(x => x.DisciplineCode).HasMaxLength(10);
            e.Property(x => x.Elevation).HasPrecision(18, 4);
            e.Property(x => x.Height).HasPrecision(18, 4);
            e.Property(x => x.Area).HasPrecision(18, 3);

            e.HasOne(x => x.Project).WithMany(p => p.Nodes).HasForeignKey(x => x.ProjectId)
                .OnDelete(DeleteBehavior.Cascade);
            // Subtrees are deleted by the service, never by the database, so no cascade loops.
            e.HasOne(x => x.Parent).WithMany(x => x.Children).HasForeignKey(x => x.ParentId)
                .OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.NodeType).WithMany().HasForeignKey(x => x.NodeTypeCode).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Discipline).WithMany().HasForeignKey(x => x.DisciplineCode).OnDelete(DeleteBehavior.Restrict);

            e.HasIndex(x => new { x.ProjectId, x.Path }).IsUnique();
            e.HasIndex(x => new { x.ProjectId, x.ParentId, x.SortOrder });
            e.HasIndex(x => new { x.ProjectId, x.NodeTypeCode });
            e.HasIndex(x => new { x.ProjectId, x.DisciplineCode });
        });

        b.Entity<DesignReference>(e =>
        {
            e.ToTable("design_reference");
            e.HasKey(x => x.Code);
            e.Property(x => x.Code).HasMaxLength(20);
            e.Property(x => x.Title).HasMaxLength(300).IsRequired();
            e.Property(x => x.Covers).HasMaxLength(1000);
        });

        b.Entity<MemberCategory>(e =>
        {
            e.ToTable("member_category");
            e.HasKey(x => x.Code);
            e.Property(x => x.Code).HasMaxLength(30);
            e.Property(x => x.Name).HasMaxLength(200).IsRequired();
            e.Property(x => x.DesignReferenceCode).HasMaxLength(20);
            e.Property(x => x.RequiredShape).HasConversion<string>().HasMaxLength(20);
            e.HasOne<DesignReference>().WithMany().HasForeignKey(x => x.DesignReferenceCode).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<SteelSection>(e =>
        {
            e.ToTable("steel_section");
            e.HasKey(x => x.Designation);
            e.Property(x => x.Designation).HasMaxLength(60);
            e.Property(x => x.Series).HasMaxLength(10);
            e.Property(x => x.Shape).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.DesignReferenceCode).HasMaxLength(20);
            foreach (var p in new[] { nameof(SteelSection.Depth), nameof(SteelSection.Width), nameof(SteelSection.WebThickness),
                         nameof(SteelSection.FlangeThickness), nameof(SteelSection.Lip) })
                e.Property(p).HasPrecision(9, 2);
            e.Property(x => x.AreaCm2).HasPrecision(10, 2);
            e.Property(x => x.MassKgPerM).HasPrecision(10, 2);
            e.HasIndex(x => new { x.Series, x.Depth });
            e.HasOne<DesignReference>().WithMany().HasForeignKey(x => x.DesignReferenceCode).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<StructuralMember>(e =>
        {
            e.ToTable("structural_member");
            e.HasKey(x => x.NodeId);
            e.Property(x => x.CategoryCode).HasMaxLength(30);
            e.Property(x => x.SectionDesignation).HasMaxLength(60);
            e.Property(x => x.Grade).HasMaxLength(10);
            e.Property(x => x.LengthM).HasPrecision(10, 3);
            e.Property(x => x.Remarks).HasMaxLength(500);
            e.HasOne(x => x.Node).WithOne().HasForeignKey<StructuralMember>(x => x.NodeId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Category).WithMany().HasForeignKey(x => x.CategoryCode).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Section).WithMany().HasForeignKey(x => x.SectionDesignation).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => x.SectionDesignation);
            e.HasIndex(x => x.CategoryCode);
        });

        ApplySnakeCase(b);
    }

    /// <summary>PostgreSQL-friendly names: hierarchy_node.parent_id, project.location_city, ...</summary>
    private static void ApplySnakeCase(ModelBuilder b)
    {
        foreach (var entity in b.Model.GetEntityTypes())
        {
            var prefix = entity.IsOwned() ? entity.FindOwnership()!.PrincipalToDependent!.Name + "_" : "";
            foreach (var p in entity.GetProperties())
            {
                if (entity.IsOwned() && p.IsPrimaryKey()) continue; // shares the owner's id column
                p.SetColumnName(ToSnake(prefix + p.Name));
            }
            if (entity.IsOwned()) continue;
            foreach (var k in entity.GetKeys()) k.SetName(ToSnake(k.GetName()!));
            foreach (var fk in entity.GetForeignKeys()) fk.SetConstraintName(ToSnake(fk.GetConstraintName()!));
            foreach (var ix in entity.GetIndexes()) ix.SetDatabaseName(ToSnake(ix.GetDatabaseName()!));
        }
    }

    internal static string ToSnake(string name)
    {
        var sb = new StringBuilder(name.Length + 8);
        for (var i = 0; i < name.Length; i++)
        {
            var c = name[i];
            if (char.IsUpper(c))
            {
                var prev = i > 0 ? name[i - 1] : '_';
                var next = i + 1 < name.Length ? name[i + 1] : '_';
                if (i > 0 && prev != '_' && (char.IsLower(prev) || char.IsDigit(prev) || char.IsLower(next)))
                    sb.Append('_');
                sb.Append(char.ToLowerInvariant(c));
            }
            else sb.Append(c);
        }
        return sb.ToString();
    }
}
