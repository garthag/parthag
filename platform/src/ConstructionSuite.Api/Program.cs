using System.Text.Json.Serialization;
using ConstructionSuite.Api.Endpoints;
using ConstructionSuite.Infrastructure;
using ConstructionSuite.Infrastructure.Persistence;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.EntityFrameworkCore;

// `dotnet run -- --export-sql postgres` prints the database schema and exits.
if (args.Length >= 1 && args[0] == "--export-sql")
{
    var provider = args.Length > 1 ? args[1] : "postgres";
    var options = DependencyInjection.ConfigureProvider(new DbContextOptionsBuilder<AppDbContext>(), provider,
        provider == "sqlite" ? "Data Source=:memory:" : "Host=localhost").Options;
    using var ctx = new AppDbContext((DbContextOptions<AppDbContext>)options);
    Console.WriteLine(ctx.Database.GenerateCreateScript());
    return;
}

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddConstructionSuite(
    builder.Configuration["Database:Provider"] ?? "Sqlite",
    builder.Configuration.GetConnectionString("Default") ?? "Data Source=constructionsuite.db");

builder.Services.Configure<JsonOptions>(o =>
{
    o.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
    o.SerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull;
});
builder.Services.AddProblemDetails();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(o => o.SwaggerDoc("v1", new() { Title = "Construction Suite API", Version = "v1" }));
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod()));

var app = builder.Build();

// Create the schema and the shipped catalogue on first start.
// (Switch to EF migrations once the schema settles across modules.)
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.EnsureCreatedAsync();
    await DbSeeder.SeedAsync(db);
}

app.UseExceptionHandler();
app.UseCors();
app.UseSwagger();
app.UseSwaggerUI();

app.MapGet("/", () => Results.Redirect("/swagger"));
app.MapReferenceEndpoints();
app.MapProjectEndpoints();
app.MapHierarchyEndpoints();
app.MapStructuralEndpoints();
app.MapPlanningEndpoints();

app.Run();

public partial class Program;
