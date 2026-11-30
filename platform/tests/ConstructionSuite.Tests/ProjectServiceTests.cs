using ConstructionSuite.Domain.Common;
using ConstructionSuite.Domain.Projects;
using ConstructionSuite.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;

namespace ConstructionSuite.Tests;

public class ProjectServiceTests
{
    [Theory]
    [InlineData(ProjectType.IndustrialPlant, "SP3D", "PLANT")]
    [InlineData(ProjectType.OilAndGas, "E3D", "WORLD")]
    [InlineData(ProjectType.Building, "BUILDING", "CAMPUS")]
    [InlineData(ProjectType.Infrastructure, "INFRA", "ROUTE")]
    public async Task Create_picks_template_from_type_and_creates_root_node(ProjectType type, string template, string rootType)
    {
        await using var t = await TestDb.CreateAsync();

        var p = await t.Projects.CreateAsync(new CreateProjectRequest("p-1", "Test project", type));

        Assert.Equal("P-1", p.Code);
        Assert.Equal(template, p.HierarchyTemplateCode);
        var root = await t.Hierarchy.GetNodeAsync(p.Id, p.RootNodeId);
        Assert.Equal(rootType, root.NodeTypeCode);
        Assert.Equal("/P-1", root.Path);
        Assert.Equal(0, root.Depth);
    }

    [Fact]
    public async Task Create_stores_location_units_and_areas()
    {
        await using var t = await TestDb.CreateAsync();

        var p = await t.Projects.CreateAsync(new CreateProjectRequest("TWR", "Tower", ProjectType.Building,
            Location: new LocationDto(City: "Pune", Country: "India", Latitude: 18.52, Longitude: 73.85),
            Measurement: new MeasurementDto(UnitSystem.Imperial),
            PlotArea: 12000, BuiltUpArea: 85000));

        var loaded = await t.Projects.GetAsync(p.Id);
        Assert.Equal("Pune", loaded.Location.City);
        Assert.Equal("ft²", loaded.Measurement.AreaUnit);
        Assert.Equal("USD", loaded.Measurement.Currency);
        Assert.Equal(85000, loaded.BuiltUpArea);
    }

    [Fact]
    public async Task Duplicate_code_is_rejected_case_insensitively()
    {
        await using var t = await TestDb.CreateAsync();
        await t.Projects.CreateAsync(new CreateProjectRequest("ABC", "First"));

        await Assert.ThrowsAsync<ConflictException>(() => t.Projects.CreateAsync(new CreateProjectRequest("abc", "Second")));
    }

    [Theory]
    [InlineData("", "Name")]
    [InlineData("A/B", "Name")]
    [InlineData("OK", "")]
    public async Task Invalid_code_or_name_is_rejected(string code, string name)
    {
        await using var t = await TestDb.CreateAsync();
        await Assert.ThrowsAsync<DomainException>(() => t.Projects.CreateAsync(new CreateProjectRequest(code, name)));
    }

    [Fact]
    public async Task Finish_before_start_is_rejected()
    {
        await using var t = await TestDb.CreateAsync();
        await Assert.ThrowsAsync<DomainException>(() => t.Projects.CreateAsync(new CreateProjectRequest("X", "X",
            PlannedStart: new DateOnly(2027, 1, 1), PlannedFinish: new DateOnly(2026, 1, 1))));
    }

    [Fact]
    public async Task Changing_project_code_repaths_whole_tree()
    {
        await using var t = await TestDb.CreateAsync();
        var p = await t.Projects.CreateAsync(new CreateProjectRequest("OLD", "Plant", ProjectType.IndustrialPlant,
            Hierarchy: [new("AREA", "A1", "Area 1", Children: [new("UNIT", "U1", "Unit 1")])]));

        await t.Projects.UpdateAsync(p.Id, new UpdateProjectRequest("NEW", "Plant", ProjectType.IndustrialPlant,
            ProjectStatus.Active));

        var paths = (await t.Hierarchy.SearchAsync(p.Id, null, null, null, null)).Select(n => n.Path).ToList();
        Assert.Equal(["/NEW", "/NEW/A1", "/NEW/A1/U1"], paths);
    }

    [Fact]
    public async Task Delete_removes_project_and_all_nodes()
    {
        await using var t = await TestDb.CreateAsync();
        var p = await t.Projects.CreateAsync(new CreateProjectRequest("DEL", "Plant", ProjectType.IndustrialPlant,
            Hierarchy: [new("AREA", "A1", "Area 1", Children: [new("UNIT", "U1", "Unit 1")])]));

        await t.Projects.DeleteAsync(p.Id);

        Assert.False(await t.Db.Projects.AnyAsync());
        Assert.False(await t.Db.Nodes.AnyAsync());
    }

    [Fact]
    public async Task List_filters_by_search_text()
    {
        await using var t = await TestDb.CreateAsync();
        await t.Projects.CreateAsync(new CreateProjectRequest("R1", "Refinery", ProjectType.IndustrialPlant));
        await t.Projects.CreateAsync(new CreateProjectRequest("B1", "Hospital", ProjectType.Building,
            Location: new LocationDto(City: "Nagpur")));

        var found = await t.Projects.ListAsync("nagpur", null);

        Assert.Equal("B1", Assert.Single(found).Code);
        Assert.Equal(1, found[0].NodeCount);
    }
}
