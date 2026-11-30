using ConstructionSuite.Infrastructure.Persistence;
using ConstructionSuite.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace ConstructionSuite.Infrastructure;

public static class DependencyInjection
{
    /// <param name="provider">"Sqlite" (default, zero setup) or "Postgres".</param>
    public static IServiceCollection AddConstructionSuite(this IServiceCollection services, string provider,
        string connectionString)
    {
        services.AddDbContext<AppDbContext>(o => ConfigureProvider(o, provider, connectionString));
        services.AddScoped<HierarchyService>();
        services.AddScoped<ProjectService>();
        services.AddScoped<ReferenceService>();
        services.AddScoped<StructuralService>();
        services.AddScoped<SampleProjects>();
        services.AddScoped<PlanningService>();
        return services;
    }

    public static DbContextOptionsBuilder ConfigureProvider(DbContextOptionsBuilder o, string provider, string cs) =>
        provider.ToLowerInvariant() switch
        {
            "postgres" or "postgresql" or "npgsql" => o.UseNpgsql(cs),
            "sqlite" => o.UseSqlite(cs),
            _ => throw new ArgumentException($"Unsupported database provider '{provider}'. Use Sqlite or Postgres.")
        };
}
