using ConstructionSuite.Domain.Common;
using ConstructionSuite.Domain.Projects;
using ConstructionSuite.Infrastructure.Services;

namespace ConstructionSuite.Tests;

public class HierarchyServiceTests
{
    private static async Task<(TestDb t, ProjectDto p)> PlantAsync()
    {
        var t = await TestDb.CreateAsync();
        var p = await t.Projects.CreateAsync(new CreateProjectRequest("PLT", "Plant", ProjectType.IndustrialPlant,
            Hierarchy:
            [
                new("AREA", "A100", "Process area", Children:
                [
                    new("UNIT", "U110", "Crude unit", Children:
                    [
                        new("DISCIPLINE", "PIP", "Piping", "PIP", Children: [new("PIPELINE", "110-P-1001", "Feed line")]),
                        new("DISCIPLINE", "EQP", "Equipment", "EQP", Children: [new("EQUIPMENT", "P-101A", "Feed pump")]),
                    ]),
                    new("UNIT", "U120", "Vacuum unit"),
                ]),
            ]));
        return (t, p);
    }

    private static async Task<NodeDto> NodeAsync(TestDb t, Guid projectId, string path) =>
        (await t.Hierarchy.SearchAsync(projectId, path, null, null, null)).Single(n => n.Path == path);

    [Fact]
    public async Task Starting_tree_gets_paths_depths_and_inherited_disciplines()
    {
        var (t, p) = await PlantAsync();
        await using var _ = t;

        var pump = await NodeAsync(t, p.Id, "/PLT/A100/U110/EQP/P-101A");
        Assert.Equal(4, pump.Depth);
        Assert.Equal("EQP", pump.DisciplineCode); // inherited from its discipline group

        var tree = await t.Hierarchy.GetTreeAsync(p.Id);
        var unit = tree[0].Children[0].Children[0];
        Assert.Equal(["PIP", "EQP"], unit.Children.Select(c => c.Code)); // keeps entry order
    }

    [Fact]
    public async Task Template_rules_are_enforced()
    {
        var (t, p) = await PlantAsync();
        await using var _ = t;

        // SP3D: equipment must sit in a discipline group, not directly under the plant root.
        var ex = await Assert.ThrowsAsync<DomainException>(() =>
            t.Hierarchy.AddNodeAsync(p.Id, new CreateNodeRequest(p.RootNodeId, "EQUIPMENT", "P-1", "Pump")));
        Assert.Contains("allowed: AREA", ex.Message);
    }

    [Fact]
    public async Task Discipline_group_requires_a_discipline()
    {
        var (t, p) = await PlantAsync();
        await using var _ = t;
        var unit = await NodeAsync(t, p.Id, "/PLT/A100/U120");

        await Assert.ThrowsAsync<DomainException>(() =>
            t.Hierarchy.AddNodeAsync(p.Id, new CreateNodeRequest(unit.Id, "DISCIPLINE", "CIV", "Civil")));
        await Assert.ThrowsAsync<DomainException>(() =>
            t.Hierarchy.AddNodeAsync(p.Id, new CreateNodeRequest(unit.Id, "DISCIPLINE", "XYZ", "Unknown", "XYZ")));
    }

    [Fact]
    public async Task Sibling_codes_must_be_unique()
    {
        var (t, p) = await PlantAsync();
        await using var _ = t;
        var area = await NodeAsync(t, p.Id, "/PLT/A100");

        await Assert.ThrowsAsync<ConflictException>(() =>
            t.Hierarchy.AddNodeAsync(p.Id, new CreateNodeRequest(area.Id, "UNIT", "u110", "Duplicate")));
    }

    [Fact]
    public async Task Allowed_children_follow_the_template()
    {
        var (t, p) = await PlantAsync();
        await using var _ = t;
        var unit = await NodeAsync(t, p.Id, "/PLT/A100/U120");

        var allowed = await t.Hierarchy.AllowedChildrenAsync(p.Id, unit.Id);

        Assert.Equal(["BUILDING", "DISCIPLINE", "SYSTEM"], allowed.Select(a => a.NodeTypeCode).Order());
    }

    [Fact]
    public async Task Move_repaths_the_whole_branch()
    {
        var (t, p) = await PlantAsync();
        await using var _ = t;
        var pip = await NodeAsync(t, p.Id, "/PLT/A100/U110/PIP");
        var u120 = await NodeAsync(t, p.Id, "/PLT/A100/U120");

        await t.Hierarchy.MoveNodeAsync(p.Id, pip.Id, new MoveNodeRequest(u120.Id));

        var line = await NodeAsync(t, p.Id, "/PLT/A100/U120/PIP/110-P-1001");
        Assert.Equal(4, line.Depth);
        Assert.Empty(await t.Hierarchy.SearchAsync(p.Id, "/PLT/A100/U110/PIP", null, null, null));
    }

    [Fact]
    public async Task Move_into_own_branch_is_rejected()
    {
        var (t, p) = await PlantAsync();
        await using var _ = t;
        var area = await NodeAsync(t, p.Id, "/PLT/A100");
        var unit = await NodeAsync(t, p.Id, "/PLT/A100/U110");

        await Assert.ThrowsAsync<DomainException>(() =>
            t.Hierarchy.MoveNodeAsync(p.Id, area.Id, new MoveNodeRequest(unit.Id)));
    }

    [Fact]
    public async Task Move_with_sort_order_reorders_siblings()
    {
        var (t, p) = await PlantAsync();
        await using var _ = t;
        var u120 = await NodeAsync(t, p.Id, "/PLT/A100/U120");
        var area = await NodeAsync(t, p.Id, "/PLT/A100");

        await t.Hierarchy.MoveNodeAsync(p.Id, u120.Id, new MoveNodeRequest(area.Id, 0));

        var tree = await t.Hierarchy.GetTreeAsync(p.Id);
        Assert.Equal(["U120", "U110"], tree[0].Children[0].Children.Select(c => c.Code));
    }

    [Fact]
    public async Task Rename_repaths_children()
    {
        var (t, p) = await PlantAsync();
        await using var _ = t;
        var unit = await NodeAsync(t, p.Id, "/PLT/A100/U110");

        await t.Hierarchy.UpdateNodeAsync(p.Id, unit.Id, new UpdateNodeRequest("U-110", "Crude distillation"));

        await NodeAsync(t, p.Id, "/PLT/A100/U-110/EQP/P-101A");
    }

    [Fact]
    public async Task Changing_group_discipline_updates_inherited_items()
    {
        var (t, p) = await PlantAsync();
        await using var _ = t;
        var group = await NodeAsync(t, p.Id, "/PLT/A100/U110/EQP");

        await t.Hierarchy.UpdateNodeAsync(p.Id, group.Id, new UpdateNodeRequest("EQP", "Mechanical", "HVAC"));

        Assert.Equal("HVAC", (await NodeAsync(t, p.Id, "/PLT/A100/U110/EQP/P-101A")).DisciplineCode);
    }

    [Fact]
    public async Task Delete_branch_needs_recursive_flag()
    {
        var (t, p) = await PlantAsync();
        await using var _ = t;
        var unit = await NodeAsync(t, p.Id, "/PLT/A100/U110");

        await Assert.ThrowsAsync<ConflictException>(() => t.Hierarchy.DeleteNodeAsync(p.Id, unit.Id, recursive: false));
        Assert.Equal(5, await t.Hierarchy.DeleteNodeAsync(p.Id, unit.Id, recursive: true));
        Assert.Empty(await t.Hierarchy.SearchAsync(p.Id, "/PLT/A100/U110", null, null, null));
    }

    [Fact]
    public async Task Root_cannot_be_moved_or_deleted()
    {
        var (t, p) = await PlantAsync();
        await using var _ = t;

        await Assert.ThrowsAsync<DomainException>(() => t.Hierarchy.DeleteNodeAsync(p.Id, p.RootNodeId, true));
    }

    [Fact]
    public async Task Search_filters_by_type_and_discipline()
    {
        var (t, p) = await PlantAsync();
        await using var _ = t;

        var piping = await t.Hierarchy.SearchAsync(p.Id, null, null, "pip", null);
        Assert.Equal(["/PLT/A100/U110/PIP", "/PLT/A100/U110/PIP/110-P-1001"], piping.Select(n => n.Path));

        var equipment = await t.Hierarchy.SearchAsync(p.Id, "/PLT/A100", "equipment", null, null);
        Assert.Equal("P-101A", Assert.Single(equipment).Code);
    }

    [Fact]
    public async Task Generate_floors_creates_levels_with_elevations()
    {
        await using var t = await TestDb.CreateAsync();
        var p = await t.Projects.CreateAsync(new CreateProjectRequest("TWR", "Tower A", ProjectType.Building,
            Hierarchy: [new("BUILDING", "T1", "Tower 1")]));
        var tower = await NodeAsync(t, p.Id, "/TWR/T1");

        await t.Hierarchy.GenerateFloorsAsync(p.Id, tower.Id, new GenerateFloorsRequest(
            AboveGroundFloors: 3, Basements: 2, GroundElevation: 100, TypicalFloorHeight: 3.15m,
            GroundFloorHeight: 4.5m, BasementHeight: 3.6m, DisciplinesPerFloor: ["civ", "STR"]));

        var floors = await t.Hierarchy.SearchAsync(p.Id, "/TWR/T1", "FLOOR", null, null);
        var byCode = floors.ToDictionary(f => f.Code, f => f.Elevation);
        Assert.Equal(92.8m, byCode["B2"]);
        Assert.Equal(96.4m, byCode["B1"]);
        Assert.Equal(100m, byCode["GF"]);
        Assert.Equal(104.5m, byCode["L01"]);
        Assert.Equal(110.8m, byCode["L03"]);
        Assert.Equal(113.95m, byCode["TER"]);

        var tree = await t.Hierarchy.GetTreeAsync(p.Id);
        var towerNode = tree[0].Children[0];
        Assert.Equal(["B2", "B1", "GF", "L01", "L02", "L03", "TER"], towerNode.Children.Select(c => c.Code));
        Assert.All(towerNode.Children, f => Assert.Equal(["CIV", "STR"], f.Children.Select(c => c.Code)));
    }

    [Fact]
    public async Task Generating_existing_floors_again_conflicts_and_saves_nothing()
    {
        await using var t = await TestDb.CreateAsync();
        var p = await t.Projects.CreateAsync(new CreateProjectRequest("TWR", "Tower", ProjectType.Building,
            Hierarchy: [new("BUILDING", "T1", "Tower 1")]));
        var tower = await NodeAsync(t, p.Id, "/TWR/T1");
        await t.Hierarchy.GenerateFloorsAsync(p.Id, tower.Id, new GenerateFloorsRequest(2));
        t.Db.ChangeTracker.Clear();

        await Assert.ThrowsAsync<ConflictException>(() =>
            t.Hierarchy.GenerateFloorsAsync(p.Id, tower.Id, new GenerateFloorsRequest(5)));
        t.Db.ChangeTracker.Clear();

        Assert.Equal(4, (await t.Hierarchy.SearchAsync(p.Id, "/TWR/T1", "FLOOR", null, null)).Count);
    }

    [Fact]
    public async Task E3D_zones_carry_one_discipline_for_their_elements()
    {
        await using var t = await TestDb.CreateAsync();
        var p = await t.Projects.CreateAsync(new CreateProjectRequest("OFF", "Offshore", ProjectType.OilAndGas,
            Hierarchy:
            [
                new("SITE", "SITE-TOPSIDE", "Topside", Children:
                [
                    new("ZONE", "ZONE-STR", "Main deck steel", "STR", Children: [new("STRUCTURE", "FRMW-01", "Deck frame")]),
                    new("ZONE", "ZONE-EQP", "Main deck equipment", "EQP", Children: [new("EQUIPMENT", "V-1001", "Separator")]),
                ]),
            ]));

        var vessel = await NodeAsync(t, p.Id, "/OFF/SITE-TOPSIDE/ZONE-EQP/V-1001");
        Assert.Equal("EQP", vessel.DisciplineCode);
        await Assert.ThrowsAsync<DomainException>(() => t.Projects.CreateAsync(new CreateProjectRequest("OFF2", "x",
            ProjectType.OilAndGas, Hierarchy: [new("SITE", "S", "S", Children: [new("ZONE", "Z", "No discipline")])])));
    }
}
