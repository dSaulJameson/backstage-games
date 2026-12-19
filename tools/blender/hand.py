"""Sculpt the closed fist and bake it for the game.

Run on the fighter scene. The fist is a set of overlapping volumes, one per
phalanx, knuckle, palm pad and wrist bone, which Blender fuses with a voxel
remesh, relaxes and reduces. The bake writes `public/combat2/hand.js`: welded
vertices in tenths of a millimetre, triangles, a region per vertex for gloves
and a cavity shade from an occlusion pass over the finished surface.

Hand space is the game's: Y runs from the wrist to the knuckles, +X is the palm
side that the fingers curl toward, and the index finger and thumb sit at -Z.
This is the left-hand side of the rig. The game mirrors Z for the other hand.
"""
from math import pi, sin, cos, sqrt
from pathlib import Path
import json
import random
import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

root = Path(__file__).resolve().parents[2]
TRIANGLES = 2000
BODY, KNUCKLE, FINGER, THUMB, THUMB_TIP = range(5)
volumes = []  # matrix of a unit sphere, region


def ball(centre, radii, region=BODY):
    volumes.append((Matrix.Translation(centre) @ Matrix.Diagonal((*radii, 1)), region))


def bone(a, b, r, region, flat=1.0):
    """A phalanx: an ellipsoid along a to b that overlaps both joints."""
    a, b = Vector(a), Vector(b)
    turn = Vector((0, 0, 1)).rotation_difference((b - a).normalized()).to_matrix().to_4x4()
    volumes.append((Matrix.Translation((a + b)/2) @ turn
                    @ Matrix.Diagonal((r, r*flat, (b - a).length/2 + r*.72, 1)), region))


# Palm, the flat back of the hand, both pads at the heel and the wrist. The
# wrist meets the forearm's last ring at y -0.08 and narrows inside the cuff.
ball((.0, .02, 0), (.05, .076, .076))
ball((-.022, .03, 0), (.034, .07, .082))
ball((.03, -.022, -.044), (.036, .046, .04))
ball((.026, -.016, .05), (.03, .046, .034))
ball((0, -.06, 0), (.068, .075, .07))
ball((-.044, -.046, .04), (.02, .03, .026))   # head of the ulna

# Four fingers. Each leaves the knuckle along the striking face, turns down at
# the middle joint and tucks its tip into the palm.
for k, (z, lift, s) in enumerate([(-.0675, -.004, 1), (-.0225, 0, 1.02), (.0225, -.01, .96), (.0635, -.022, .87)]):
    at = lambda x, y: (x*s, y + lift, z)
    r = .0238*s
    ball(at(-.029, .088), (r*1.0, r*1.03, r*.98), KNUCKLE)
    bone(at(-.031, .09), at(.05, .0925), r, KNUCKLE, .97)
    ball(at(.051, .091), (r*1.06, r*1.06, r*.99), FINGER)
    bone(at(.051, .091), at(.065, .031), r*.98, FINGER, .97)
    ball(at(.064, .03), (r*.98, r*.98, r*.96), FINGER)
    bone(at(.064, .03), at(.03, .015), r*.9, FINGER, .97)

# The thumb leaves the heel of the palm, turns at its knuckle and lies across
# the index and middle fingers below their middle joints.
thumb = [(.03, -.04, -.05), (.064, -.004, -.073), (.094, .03, -.047), (.1, .046, .012)]
bone(thumb[0], thumb[1], .03, THUMB)
ball(thumb[1], (.029, .029, .029), THUMB)
bone(thumb[1], thumb[2], .026, THUMB)
ball(thumb[2], (.026, .026, .026), THUMB_TIP)
bone(thumb[2], thumb[3], .0235, THUMB_TIP, .92)


def fuse():
    bm = bmesh.new()
    for matrix, _ in volumes:
        bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=14, radius=1, matrix=matrix)
    mesh = bpy.data.meshes.new("fist volumes")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("fist study", mesh)
    bpy.context.scene.collection.objects.link(obj)
    voxel = obj.modifiers.new("Fuse", "REMESH")
    voxel.mode, voxel.voxel_size, voxel.use_smooth_shade = "VOXEL", .0032, True
    relax = obj.modifiers.new("Relax", "SMOOTH")
    relax.factor, relax.iterations = .6, 9
    graph = bpy.context.evaluated_depsgraph_get()
    fine = bpy.data.meshes.new_from_object(obj.evaluated_get(graph))
    # Open the sculpt inside the cuff, where the forearm covers it.
    bm = bmesh.new()
    bm.from_mesh(fine)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, -.11, 0),
                           plane_no=(0, -1, 0), clear_outer=True)
    bm.to_mesh(fine)
    bm.free()
    obj.modifiers.clear()
    obj.data = fine
    bpy.data.meshes.remove(mesh)
    reduce = obj.modifiers.new("Reduce", "DECIMATE")
    reduce.ratio = TRIANGLES/sum(len(p.vertices) - 2 for p in fine.polygons)
    tri = obj.modifiers.new("Triangles", "TRIANGULATE")
    graph = bpy.context.evaluated_depsgraph_get()
    game = bpy.data.meshes.new_from_object(obj.evaluated_get(graph))
    bpy.data.objects.remove(obj)
    return fine, game


def bake(fine, game):
    tree = BVHTree.FromPolygons([v.co for v in fine.vertices], [p.vertices for p in fine.polygons])
    inverse = [(m.inverted(), region) for m, region in volumes]
    rng = random.Random(7)
    rays = []
    while len(rays) < 48:
        v = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))
        if 0 < v.length <= 1:
            rays.append(v.normalized())
    tags, shade = [], []
    for v in game.vertices:
        tags.append(min(inverse, key=lambda entry: (entry[0] @ v.co).length)[1])
        near, normal, _, _ = tree.find_nearest(v.co)
        start = near + normal*.0015
        seen = total = 0
        for ray in rays:
            weight = ray.dot(normal)
            if weight <= .05:
                continue
            total += weight
            if tree.ray_cast(start, ray, .045)[0] is None:
                seen += weight
        shade.append(round(100*(.62 + .38*min(1, (seen/total)/.8))))
    return tags, shade


def mount(game):
    """Put the sculpt on both wrists of the mannequin in place of its proxies."""
    rig = bpy.data.objects.get("Fighter")
    if not rig:
        return
    for side in "LR":
        b = rig.data.bones["lower"+side]
        y = (b.tail_local - b.head_local).normalized()
        x = (Vector((0, -1, 0)) + y*y.y).normalized()
        z = x.cross(y)*(1 if side == "L" else -1)
        frame = Matrix((x, y, z)).transposed().to_4x4()
        frame.translation = b.tail_local
        mesh = game.copy()
        mesh.transform(frame)
        if frame.determinant() < 0:
            mesh.flip_normals()
        for polygon in mesh.polygons:
            polygon.use_smooth = True
        obj = bpy.data.objects["hand"+side]
        for material in obj.data.materials:
            mesh.materials.append(material)
        old, mesh.name = obj.data, obj.name+" fist"
        group = obj.vertex_groups[0].name if obj.vertex_groups else "lower"+side
        obj.data = mesh
        bpy.data.meshes.remove(old)
        obj.vertex_groups.clear()
        obj.vertex_groups.new(name=group).add(list(range(len(mesh.vertices))), 1, "REPLACE")


fine, game = fuse()
tags, shade = bake(fine, game)
out = root / "public/combat2/hand.js"
with out.open("w", newline="\n") as js:
    js.write("// Generated by tools/blender/hand.py. A closed left fist: positions in tenths of a\n"
             "// millimetre, triangles, then a region (0 hand, 1 knuckle, 2 finger, 3 thumb, 4 thumb\n"
             "// tip) and a cavity shade in percent for each vertex.\n"
             "export const fist={\n")
    js.write("  positions:"+json.dumps([round(c*10000) for v in game.vertices for c in v.co], separators=(",", ":"))+",\n")
    js.write("  triangles:"+json.dumps([i for p in game.polygons for i in p.vertices], separators=(",", ":"))+",\n")
    js.write("  regions:'"+"".join(map(str, tags))+"',\n")
    js.write("  shade:"+json.dumps(shade, separators=(",", ":"))+",\n")
    js.write("  thumbnail:"+json.dumps([round(c, 4) for c in thumb[3]])+",\n}\n")
print("fist", len(game.vertices), "vertices", len(game.polygons), "triangles")
mount(game)
bpy.data.meshes.remove(fine)
if globals().get("save", True) and bpy.data.filepath:
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_mainfile(compress=True)
