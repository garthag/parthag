using ConstructionSuite.Infrastructure.Persistence;
using ConstructionSuite.Infrastructure.Services;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace ConstructionSuite.Tests;

/// <summary>
/// A fresh database with the catalogue seeded: in-memory SQLite by default, or
/// a throw-away PostgreSQL database when CS_TEST_POSTGRES holds a server
/// connection string (e.g. "Host=localhost;Username=cs;Password=cs").
/// </summary>
public sealed class TestDb : IAsyncDisposable
{
    private readonly SqliteConnection? _sqlite;
    public AppDbContext Db { get; }
    public HierarchyService Hierarchy { get; }
    public ProjectService Projects { get; }
    public ReferenceService Reference { get; }
    public StructuralService Structural { get; }
    public SampleProjects Samples { get; }
    public PlanningService Planning { get; }

    private TestDb()
    {
        var postgres = Environment.GetEnvironmentVariable("CS_TEST_POSTGRES");
        var options = new DbContextOptionsBuilder<AppDbContext>();
        if (!string.IsNullOrEmpty(postgres))
        {
            options.UseNpgsql($"{postgres};Database=cs_test_{Guid.NewGuid():N}");
        }
        else
        {
            _sqlite = new SqliteConnection("Data Source=:memory:");
            _sqlite.Open();
            options.UseSqlite(_sqlite);
        }
        Db = new AppDbContext(options.Options);
        Hierarchy = new HierarchyService(Db);
        Projects = new ProjectService(Db, Hierarchy);
        Reference = new ReferenceService(Db);
        Structural = new StructuralService(Db);
        Planning = new PlanningService(Db);
        Samples = new SampleProjects(Db, Projects, Hierarchy, Planning);
    }

    public static async Task<TestDb> CreateAsync()
    {
        var t = new TestDb();
        await t.Db.Database.EnsureCreatedAsync();
        await DbSeeder.SeedAsync(t.Db);
        return t;
    }

    public async ValueTask DisposeAsync()
    {
        if (_sqlite is null) await Db.Database.EnsureDeletedAsync();
        await Db.DisposeAsync();
        if (_sqlite is not null) await _sqlite.DisposeAsync();
    }
}
