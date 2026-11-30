using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using ConstructionSuite.Domain.Common;
using ConstructionSuite.Domain.Projects;
using ConstructionSuite.Domain.Structural;
using ConstructionSuite.Infrastructure.Persistence;
using ConstructionSuite.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;

namespace ConstructionSuite.Tests;

public class SectionLibraryTests
{
    [Fact]
    public void Rolled_section_masses_match_their_areas()
    {
        // kg/m = cm² × 0.785 for steel at 7850 kg/m³: catches typos in the SP 6(1) table.
        foreach (var s in StructuralCatalogue.Sections())
        {
            var expected = s.AreaCm2 * 0.785m;
            Assert.True(Math.Abs(s.MassKgPerM - expected) <= expected * 0.015m,
                $"{s.Designation}: {s.MassKgPerM} kg/m vs {expected:0.00} from area");
        }
    }

    [Fact]
    public void Designations_are_unique()
    {
        var all = StructuralCatalogue.Sections().Select(s => s.Designation).ToList();
        Assert.Equal(all.Count, all.Distinct().Count());
    }

    [Theory]
    [InlineData(SectionShape.Angle, 75, 75, 8, 0, 0, "ISA 75x75x8", 11.36, 8.92)]
    [InlineData(SectionShape.Chs, 88.9, 0, 4.05, 0, 0, "CHS 88.9x4.05", 10.80, 8.48)]
    [InlineData(SectionShape.BuiltUpI, 700, 300, 10, 20, 0, "PG 700x300x10x20", 186.00, 146.01)]
    [InlineData(SectionShape.LippedChannel, 200, 75, 2.5, 0, 20, "LC 200x75x20x2.5", 9.50, 7.46)]
    public void Sections_from_geometry(SectionShape shape, double d, double b, double t, double tf, double lip,
        string designation, double area, double mass)
    {
        var s = SteelSection.FromGeometry(shape, (decimal)d, (decimal)b, (decimal)t, (decimal)tf, (decimal)lip);
        Assert.Equal(designation, s.Designation);
        Assert.Equal((decimal)area, s.AreaCm2);
        Assert.Equal((decimal)mass, s.MassKgPerM);
    }

    [Fact]
    public void Every_sp6_part_is_used_by_a_category_or_section()
    {
        var used = StructuralCatalogue.Categories.Select(c => c.DesignReferenceCode)
            .Concat(StructuralCatalogue.Sections().Select(s => s.DesignReferenceCode)).ToHashSet();
        Assert.Equal(["SP6-1", "SP6-2", "SP6-3", "SP6-4", "SP6-5", "SP6-6"], used.Order());
    }

    [Fact]
    public async Task Custom_plate_girder_section_can_be_added_once()
    {
        await using var t = await TestDb.CreateAsync();
        var s = await t.Structural.CreateSectionAsync(new CreateSectionRequest(SectionShape.BuiltUpI, 1200, 12, 400, 25));
        Assert.Equal("PG 1200x400x12x25", s.Designation);
        Assert.Equal("SP6-2", s.DesignReferenceCode);
        await Assert.ThrowsAsync<ConflictException>(() =>
            t.Structural.CreateSectionAsync(new CreateSectionRequest(SectionShape.BuiltUpI, 1200, 12, 400, 25)));
    }
}

public class StructuralMemberTests
{
    private static async Task<(TestDb t, ProjectDto p)> SampleAsync()
    {
        var t = await TestDb.CreateAsync();
        return (t, await t.Samples.CreateSteelProjectAsync(null));
    }

    [Fact]
    public async Task Sample_project_uses_steel_template_and_has_takeoff()
    {
        var (t, p) = await SampleAsync();
        await using var _ = t;
        Assert.Equal("STEEL", p.HierarchyTemplateCode);

        var takeoff = await t.Structural.TakeoffAsync(p.Id, null);
        var members = await t.Structural.MembersAsync(p.Id, null);

        Assert.Equal(15, takeoff.MemberRecords);
        Assert.Equal(members.Sum(m => m.WeightT), takeoff.TotalWeightT, 3);
        Assert.Equal(["SP6-2", "SP6-3", "SP6-4", "SP6-5", "SP6-6"], takeoff.ByDesignReference.Select(l => l.Key).Order());
        Assert.Equal(["/SHED-01/PR-01", "/SHED-01/WH-1"], takeoff.ByStructure.Select(l => l.Key).Order());

        // 22 portal columns ISMB 500 (86.9 kg/m) × 9 m = 17.2062 t
        var col = members.Single(m => m.Code == "PF-COL");
        Assert.Equal(17.2062m, col.WeightT);
        Assert.Equal("SP6-6", col.DesignReference);
        Assert.Equal("SP6-1", col.SectionReference);
    }

    [Fact]
    public async Task Takeoff_can_be_limited_to_one_structure()
    {
        var (t, p) = await SampleAsync();
        await using var _ = t;
        var rack = await t.Structural.TakeoffAsync(p.Id, "/SHED-01/PR-01");
        var whole = await t.Structural.TakeoffAsync(p.Id, null);

        Assert.Equal(7, rack.MemberRecords);
        Assert.Single(rack.ByStructure);
        Assert.True(rack.TotalWeightT < whole.TotalWeightT);
    }

    [Theory]
    [InlineData("TUBULAR", "ISMB 300", "E250", "must use a Chs section")]
    [InlineData("PURLIN", "ISMC 150", "E250", "must use a LippedChannel section")]
    [InlineData("PLATE_GIRDER", "ISMB 600", "E250", "must use a BuiltUpI section")]
    [InlineData("BEAM", "ISMB 300", "E999", "Unknown steel grade")]
    [InlineData("BEAM", "ISMB 999", "E250", "Unknown steel section")]
    [InlineData("TRUSSX", "ISMB 300", "E250", "Unknown member category")]
    public async Task Invalid_member_details_are_rejected(string category, string section, string grade, string error)
    {
        var (t, p) = await SampleAsync();
        await using var _ = t;
        var member = (await t.Structural.MembersAsync(p.Id, null)).First();

        var ex = await Assert.ThrowsAsync<DomainException>(() =>
            t.Structural.SetMemberAsync(p.Id, member.NodeId, new MemberInput(category, section, 6, 1, grade)));
        Assert.Contains(error, ex.Message);
    }

    [Fact]
    public async Task Member_details_can_be_replaced()
    {
        var (t, p) = await SampleAsync();
        await using var _ = t;
        var beam = (await t.Structural.MembersAsync(p.Id, null)).First(m => m.Code == "T1-TB");

        var updated = await t.Structural.SetMemberAsync(p.Id, beam.NodeId, new MemberInput("BEAM", "ISMB 350", 6, 8, "E350"));

        Assert.Equal("ISMB 350", updated.SectionDesignation);
        Assert.Equal(Math.Round(52.4m * 6 * 8 / 1000, 4), updated.WeightT);
    }

    [Fact]
    public async Task Steel_details_only_on_member_nodes()
    {
        var (t, p) = await SampleAsync();
        await using var _ = t;
        var group = (await t.Hierarchy.SearchAsync(p.Id, null, "MEMBER_GROUP", null, null)).First();

        await Assert.ThrowsAsync<DomainException>(() =>
            t.Structural.SetMemberAsync(p.Id, group.Id, new MemberInput("BEAM", "ISMB 300", 6)));
    }

    [Fact]
    public async Task Steel_template_enforces_member_groups()
    {
        var (t, p) = await SampleAsync();
        await using var _ = t;
        var shed = (await t.Hierarchy.SearchAsync(p.Id, null, "STEEL_STRUCTURE", null, null)).First();

        var ex = await Assert.ThrowsAsync<DomainException>(() => t.Hierarchy.AddNodeAsync(p.Id,
            new CreateNodeRequest(shed.Id, "MEMBER", "X1", "Loose member")));
        Assert.Contains("allowed: FLOOR, MEMBER_GROUP, STEEL_STRUCTURE", ex.Message);
    }

    [Fact]
    public async Task Deleting_a_branch_removes_its_member_details()
    {
        var (t, p) = await SampleAsync();
        await using var _ = t;
        var rack = (await t.Hierarchy.SearchAsync(p.Id, "/SHED-01/PR-01", null, null, null)).First();

        await t.Hierarchy.DeleteNodeAsync(p.Id, rack.Id, recursive: true);
        t.Db.ChangeTracker.Clear();

        Assert.Equal(8, await t.Db.Members.CountAsync());
    }

    [Fact]
    public async Task Pipe_rack_inside_sp3d_project_can_carry_members()
    {
        await using var t = await TestDb.CreateAsync();
        var p = await t.Projects.CreateAsync(new CreateProjectRequest("RF", "Refinery", ProjectType.IndustrialPlant,
            Hierarchy:
            [
                new("AREA", "A1", "Area", Children: [new("DISCIPLINE", "STR", "Structural", "STR", Children:
                [
                    new("STRUCTURE", "PR-1", "Pipe rack", Children: [new("MEMBER_GROUP", "COL", "Columns", Children:
                    [
                        new("MEMBER", "C1", "Column", Member: new MemberInput("COLUMN", "ISHB 300", 7.5m, 10)),
                    ])]),
                ])]),
            ]));

        var takeoff = await t.Structural.TakeoffAsync(p.Id, null);
        Assert.Equal(Math.Round(58.8m * 7.5m * 10 / 1000, 3), takeoff.TotalWeightT);
        Assert.Equal("/RF/A1/STR/PR-1", Assert.Single(takeoff.ByStructure).Key);
    }

    [Fact]
    public async Task Seeder_adds_new_rules_to_an_older_database()
    {
        await using var t = await TestDb.CreateAsync();
        var rule = await t.Db.Rules.FirstAsync(r => r.TemplateCode == "SP3D" && r.ChildTypeCode == "MEMBER_GROUP");
        t.Db.Rules.Remove(rule);
        await t.Db.SaveChangesAsync();
        t.Db.ChangeTracker.Clear();

        await DbSeeder.SeedAsync(t.Db);

        Assert.True(await t.Db.Rules.AnyAsync(r => r.TemplateCode == "SP3D" && r.ChildTypeCode == "MEMBER_GROUP"));
    }
}

public class StructuralApiTests : IClassFixture<ApiTests.Factory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    private readonly HttpClient _http;
    public StructuralApiTests(ApiTests.Factory f) => _http = f.CreateClient();

    [Fact]
    public async Task Sample_steel_project_and_takeoff_over_http()
    {
        var res = await _http.PostAsync("/api/samples/steel-project?code=SHED-API", null);
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var p = (await res.Content.ReadFromJsonAsync<ProjectDto>(Json))!;

        var takeoff = await _http.GetFromJsonAsync<SteelTakeoffDto>($"/api/projects/{p.Id}/steel-takeoff", Json);
        Assert.InRange(takeoff!.TotalWeightT, 80m, 110m);

        var again = await _http.PostAsync("/api/samples/steel-project?code=SHED-API", null);
        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
    }

    [Fact]
    public async Task Library_lists_sp6_parts_and_filters_sections()
    {
        var refs = await _http.GetStringAsync("/api/design-references");
        Assert.Contains("SP 6(6) Application of plastic theory", refs);

        var tubes = await _http.GetFromJsonAsync<List<SectionDto>>("/api/steel-sections?shape=Chs", Json);
        Assert.All(tubes!, s => Assert.Equal("SP6-5", s.DesignReferenceCode));
        var ismb = await _http.GetFromJsonAsync<List<SectionDto>>("/api/steel-sections?series=ismb", Json);
        Assert.Equal(14, ismb!.Count);
        Assert.Equal("ISMB 100", ismb[0].Designation);
    }
}
