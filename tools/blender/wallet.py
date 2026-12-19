"""Build Jay's folded wallet and chain blanks from scratch in Blender.
Run blender --background --factory-startup --python-exit-code 1 --python tools/blender/wallet.py
The prop is modelled face up, with its swivel at the origin. Dimensions in game units.
"""
import base64
import json
import math
import struct
from pathlib import Path

import bpy

# Separate scene so running the script in an artist's file never touches their rig.
scene = bpy.data.scenes.new("Whiplash")
bpy.context.window.scene = scene
parts = {}


def geometry(name, verts, faces, bevel=0):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    if bevel:
        mod = obj.modifiers.new("Burnish", 'BEVEL')
        mod.width = bevel
        mod.segments = 3
        mod.limit_method = 'ANGLE'
        mod.angle_limit = 0.6
        mod.use_clamp_overlap = False
    graph = bpy.context.evaluated_depsgraph_get()
    evaluated = obj.evaluated_get(graph)
    baked = evaluated.to_mesh()
    # Signed 16-bit XYZ, indexed. Normals are regenerated after decoding.
    data = bytearray()
    for v in baked.vertices:
        data.extend(struct.pack("<3h", *(round(x * 32767) for x in v.co)))
    baked.calc_loop_triangles()
    for tri in baked.loop_triangles:
        data.extend(struct.pack("<3H", *tri.vertices))
    parts[name] = [len(baked.vertices), base64.b64encode(data).decode()]
    evaluated.to_mesh_clear()


def leather(name, x, z, width, height, depth, radius, edge):
    # Rounded die-cut sheet. Convex front and recessed edge shading are
    # finished on the client so hits can move the light over the folds.
    verts = []
    for side in [-1, 1]:
        for i in range(4):
            angle = (i + .5) * math.pi / 2
            cx = x + math.copysign(width/2 - radius, math.cos(angle))
            cy = math.copysign(height/2 - radius, math.sin(angle))
            for j in range(6):
                a = (i + j/5) * math.pi / 2
                verts.append((cx + radius*math.cos(a), cy + radius*math.sin(a), z + side*depth/2))
    n = len(verts)//2
    faces = [list(reversed(range(n))), list(range(n, 2*n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append([i, j, j+n, i+n])
    geometry(name, verts, faces, edge)


def oval_link():
    # Straight rails with semicircular ends. Alternate links pass through
    # one another at .128 pitch without their inner surfaces colliding.
    verts, faces = [], []
    m, n = 18, 8
    for i in range(m):
        side = 1 if i < m//2 else -1
        a = (i % (m//2)) * math.pi / (m//2 - 1) - side * math.pi / 2
        for j in range(n):
            b = math.tau * j/n
            r = .045 + .014 * math.cos(b)
            verts.append((.038*side + r*math.cos(a), r*math.sin(a), .014*math.sin(b)))
            u, v = i*n + j, i*n + (j+1)%n
            faces.append([u, (u+n)%(m*n), (v+n)%(m*n), v])
    geometry("link", verts, faces)


leather("hide", .337, 0, .54, .392, .044, .046, .009)
leather("liner", .339, 0, .51, .358, .040, .035, .005)
leather("flap", .551, .073, .145, .122, .032, .042, .007)
leather("loop", .078, .002, .134, .085, .044, .029, .009)
oval_link()
path = Path(__file__).resolve().parents[2] / "public/combat2/wallet-bake.js"
path.write_text("// Baked in Blender by tools/blender/wallet.py\nexport const blanks=" +
                json.dumps(parts, separators=(",", ":")) + "\n", encoding="utf8")
print("Wallet geometry:", [(name, data[0]) for name, data in parts.items()])
