"""Sculpt the mannequin's muscle groups and bake their relief for the game.

Run on the fighter scene. Each limb is a set of overlapping muscle volumes that
Blender fuses with a voxel remesh and relaxes. The result replaces the plain
ellipsoid proxy on the armature, so the scene stays editable: move or resize
the fused surface in Edit or Sculpt Mode and run this script's `bake()` again.
"""
from math import cos, sin, pi
from pathlib import Path
import json
import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

root = Path(__file__).resolve().parents[2]
rig = bpy.data.objects["Fighter"]
ROWS, SPOKES = 13, 16

# Part space: X is the back of a limb, Y its outside, Z runs down the bone as a
# fraction of its length. The neck uses X for its side and Y for the throat.
# Each volume is centre x, y, t then radii x, y, t.
PARTS = {
    "upper": [(0, 0, .5, .112, .112, .62), (0, .02, .12, .116, .114, .33),
              (-.05, -.004, .56, .084, .088, .35), (.054, .016, .5, .08, .09, .4),
              (-.018, .03, .84, .074, .07, .2), (.012, 0, .99, .094, .1, .16)],
    "lower": [(0, 0, .46, .084, .086, .62), (-.02, .036, .25, .075, .07, .33),
              (.016, -.03, .29, .075, .07, .35), (.046, 0, .03, .062, .062, .13),
              (-.012, 0, .0, .09, .096, .15), (0, 0, .95, .05, .064, .17)],
    "thigh": [(0, 0, .5, .125, .125, .62), (-.06, 0, .44, .1, .105, .41),
              (-.03, .06, .56, .09, .085, .34), (-.046, -.055, .8, .07, .066, .15),
              (.06, 0, .5, .095, .11, .39), (.03, .015, .06, .13, .14, .2),
              (0, -.06, .25, .1, .085, .29), (-.022, 0, .99, .1, .104, .12)],
    "shin": [(-.015, 0, .5, .072, .074, .6), (.05, .03, .3, .07, .062, .27),
             (.05, -.032, .34, .072, .065, .3), (.035, 0, .54, .06, .07, .29),
             (-.035, .03, .36, .05, .05, .32), (-.022, 0, .0, .1, .104, .13),
             (0, 0, .97, .05, .062, .1)],
    "neck": [(0, 0, .5, .085, .08, .62), (.07, -.03, .08, .09, .07, .3),
             (-.07, -.03, .08, .09, .07, .3), (.046, .034, .42, .036, .036, .42),
             (-.046, .034, .42, .036, .036, .42), (0, .06, .46, .03, .03, .15),
             (0, -.05, .6, .06, .05, .42)],
}


def fuse(name, length):
    """Join the muscle volumes into a single relaxed surface in part space."""
    bm = bmesh.new()
    for x, y, t, rx, ry, rt in PARTS[name]:
        bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=14, radius=1,
            matrix=Matrix.Translation((x, y, t*length)) @ Matrix.Diagonal((rx, ry, rt*length, 1)))
    mesh = bpy.data.meshes.new(name+" volumes")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name+" study", mesh)
    bpy.context.scene.collection.objects.link(obj)
    voxel = obj.modifiers.new("Fuse", "REMESH")
    voxel.mode, voxel.voxel_size, voxel.use_smooth_shade = "VOXEL", .017, True
    relax = obj.modifiers.new("Relax", "SMOOTH")
    relax.factor, relax.iterations = .7, 8
    graph = bpy.context.evaluated_depsgraph_get()
    result = bpy.data.meshes.new_from_object(obj.evaluated_get(graph))
    bpy.data.objects.remove(obj)
    bpy.data.meshes.remove(mesh)
    return result


def relief(mesh, length):
    """Radius around the bone at each station, relative to that ring's mean."""
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], [p.vertices for p in mesh.polygons])
    table = []
    for j in range(ROWS):
        radii = []
        for i in range(SPOKES):
            a = 2*pi*i/SPOKES
            out = Vector((sin(a), cos(a), 0))
            hit = tree.ray_cast(Vector((0, 0, length*j/(ROWS-1))) + out*.6, -out)
            assert hit[0], (j, i)
            radii.append(.6 - hit[3])
        mean = sum(radii)/SPOKES
        table.append([round(1000*min(1.17, max(.85, r/mean))) for r in radii])
    return table


def mount(obj, mesh, bone, frame):
    """Put a sculpt on the armature in place of the proxy with the same name."""
    mesh.transform(frame)
    if frame.determinant() < 0:
        mesh.flip_normals()
    for material in obj.data.materials:
        mesh.materials.append(material)
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    old, mesh.name = obj.data, obj.name+" muscles"
    obj.data = mesh
    bpy.data.meshes.remove(old)
    obj.vertex_groups.clear()
    obj.vertex_groups.new(name=bone).add(list(range(len(mesh.vertices))), 1, "REPLACE")


def bake():
    tables = {}
    for name in ("upper", "lower", "thigh", "shin"):
        for side in "LR":
            b = rig.data.bones[name+side]
            axis = b.tail_local - b.head_local
            z = axis.normalized()
            x = (Vector((0, 1, 0)) - z*z.y).normalized()
            y = z.cross(x)*(1 if side == "L" else -1)
            mesh = fuse(name, axis.length)
            if side == "L":
                tables[name] = relief(mesh, axis.length)
            frame = Matrix((x, y, z)).transposed().to_4x4()
            frame.translation = b.head_local
            mount(bpy.data.objects[name+side], mesh, name+side, frame)
    mesh = fuse("neck", .33)
    tables["neck"] = relief(mesh, .33)
    mount(bpy.data.objects["Neck"], mesh, "head",
          Matrix.Translation((0, 0, .75)) @ Matrix.Diagonal((-1, -1, 1, 1)))
    out = root / "public/combat2/anatomy.js"
    with out.open("w", newline="\n") as js:
        js.write("// Generated by tools/blender/anatomy.py. Radius per thousand of each ring's mean,\n"
                 "// 16 spokes from the outside of the limb toward its back, 13 stations along the bone.\n"
                 "export const anatomy={\n")
        for name, table in tables.items():
            js.write("  "+name+":[\n")
            for row in table:
                js.write("    "+json.dumps(row, separators=(",", ":"))+",\n")
            js.write("  ],\n")
        js.write("}\n")


bake()
if globals().get("save", True) and bpy.data.filepath:
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_mainfile(compress=True)
