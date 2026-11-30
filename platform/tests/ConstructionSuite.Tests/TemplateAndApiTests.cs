using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using ConstructionSuite.Domain.Common;
using ConstructionSuite.Domain.Projects;
using ConstructionSuite.Infrastructure.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace ConstructionSuite.Tests;

public class TemplateTests
{
    [Fact]
    public async Task Custom_template_can_be_created_and_used()
    {
        await using var t = await TestDb.CreateAsync();
        await t.Reference.CreateTemplateAsync(new CreateTemplateRequest("SHED", "Warehouse", "CAMPUS",
        [
            new("CAMPUS", "BUILDING"), new("BUILDING", "DISCIPLINE"), new("DISCIPLINE", "FOUNDATION"),
        ]));

        var p = await t.Projects.CreateAsync(new CreateProjectRequest("WH", "Warehouse", HierarchyTemplateCode: "shed",
            Hierarchy: [new("BUILDING", "W1", "Shed 1", Children: [new("DISCIPLINE", "CIV", "Civil", "CIV")])]));

        Assert.Equal("SHED", p.HierarchyTemplateCode);
        await Assert.ThrowsAsync<ConflictException>(() => t.Reference.DeleteTemplateAsync("SHED"));
        await Assert.ThrowsAsync<DomainException>(() => t.Reference.DeleteTemplateAsync("SP3D"));
    }

    [Fact]
    public async Task Unknown_template_is_rejected()
    {
        await using var t = await TestDb.CreateAsync();
        await Assert.ThrowsAsync<DomainException>(() =>
            t.Projects.CreateAsync(new CreateProjectRequest("X", "X", HierarchyTemplateCode: "NOPE")));
    }
}

public class ApiTests : IClassFixture<ApiTests.Factory>
{
    public class Factory : WebApplicationFactory<Program>
    {
        private readonly string _db = Path.Combine(Path.GetTempPath(), $"cs-test-{Guid.NewGuid():N}.db");

        protected override void ConfigureWebHost(IWebHostBuilder builder) =>
            builder.UseSetting("ConnectionStrings:Default", $"Data Source={_db}");
    }

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    private readonly HttpClient _http;
    public ApiTests(Factory f) => _http = f.CreateClient();

    [Fact]
    public async Task Create_project_then_read_tree_over_http()
    {
        var res = await _http.PostAsJsonAsync("/api/projects",
            new CreateProjectRequest("API-1", "Metro line", ProjectType.Infrastructure,
                Hierarchy: [new("SECTION", "CH-0-5", "Ch 0+000 to 5+000")]), Json);
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var p = (await res.Content.ReadFromJsonAsync<ProjectDto>(Json))!;

        var tree = await _http.GetFromJsonAsync<List<TreeNodeDto>>($"/api/projects/{p.Id}/tree", Json);
        Assert.Equal("ROUTE", tree![0].NodeTypeCode);
        Assert.Equal("CH-0-5", tree[0].Children.Single().Code);
    }

    [Fact]
    public async Task Rule_violation_returns_400_problem_details()
    {
        var p = (await (await _http.PostAsJsonAsync("/api/projects",
            new CreateProjectRequest("API-2", "Plant", ProjectType.IndustrialPlant), Json))
            .Content.ReadFromJsonAsync<ProjectDto>(Json))!;

        var res = await _http.PostAsJsonAsync($"/api/projects/{p.Id}/nodes",
            new CreateNodeRequest(p.RootNodeId, "FLOOR", "GF", "Ground"), Json);

        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        Assert.Contains("does not allow FLOOR under PLANT", await res.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Unknown_project_returns_404()
    {
        var res = await _http.GetAsync($"/api/projects/{Guid.NewGuid()}/tree");
        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }

    [Fact]
    public async Task Catalogue_lists_templates_and_disciplines()
    {
        var templates = await _http.GetFromJsonAsync<List<TemplateDto>>("/api/hierarchy-templates", Json);
        Assert.Equal(["BUILDING", "E3D", "INFRA", "SP3D", "STEEL"], templates!.Select(x => x.Code));
        var disciplines = await _http.GetStringAsync("/api/disciplines");
        Assert.Contains("Structural", disciplines);
    }
}
