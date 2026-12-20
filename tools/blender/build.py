"""Run in background Blender. Create an editable fighter and bake web assets."""
from math import cos, sin, pi, atan2
from pathlib import Path
from mathutils import Vector, Matrix
import json
import bpy

root = Path(__file__).resolve().parents[2]
cache = root / ".cache/mocap"
clips = json.loads((cache / "clips.json").read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
scene.frame_start, scene.frame_end = 1, 55
arm = bpy.data.armatures.new("Backstage")
rig = bpy.data.objects.new("Fighter", arm)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
rig.show_in_front = True
bpy.ops.object.mode_set(mode="EDIT")
# Forward is -Y in Blender. The local origin is the waist.
bones = {}


def bone(name, start, end, parent=None):
    b = arm.edit_bones.new(name)
    b.head, b.tail = start, end
    if parent:
        b.parent = arm.edit_bones[parent]
    bones[name] = (start, end)


bone("waist", (0, 0, 0), (0, 0, .24))
bone("spine", (0, 0, .24), (0, 0, .53), "waist")
bone("chest", (0, 0, .53), (0, 0, .8), "spine")
bone("head", (0, 0, .8), (0, -.05, 1.18), "chest")
for side, s in (("L", 1), ("R", -1)):
    bone("upper"+side, (.31*s, 0, .78), (.786*s, 0, .78), "chest")
    bone("lower"+side, (.786*s, 0, .78), (1.267*s, 0, .78), "upper"+side)
    bone("hand"+side, (1.267*s, 0, .78), (1.45*s, 0, .78), "lower"+side)
    bone("thigh"+side, (.154*s, 0, 0), (.154*s, -.03, -.59), "waist")
    bone("shin"+side, (.154*s, -.03, -.59), (.154*s, 0, -1.15), "thigh"+side)
    bone("foot"+side, (.154*s, 0, -1.15), (.154*s, -.29, -1.22), "shin"+side)
bpy.ops.object.mode_set(mode="OBJECT")
arm.display_type = "STICK"

# Ring controls for a crewneck. Individual vertex group weights are packed
# alongside the positions so edits to the bind surface survive the export.
rows = [(-.108,.324,.247),(-.062,.332,.256),(-.032,.329,.252),(.004,.335,.258),
        (.071,.304,.218),(.16,.283,.202),(.19,.273,.205),(.222,.258,.196),
        (.28,.281,.205),(.36,.27,.19),(.48,.302,.218),(.57,.336,.217),
        (.66,.357,.252),(.76,.359,.224),(.858,.301,.20),(.91,.186,.123),(.918,.14,.106)]
n = 32
verts, faces = [], []
for j, (z, w, d) in enumerate(rows):
    for i in range(n):
        a = 2*pi*(i/n-.5)
        fold = sin(a*7+j*.83)*.004 + (.009*sin(a*5+j*.7) if z<.25 else 0)
        rib = .013*cos(a*12+z*17)*max(0,.65-cos(a)**2)
        pec = (.033 if j==12 else .015 if j in (11,13) else 0)*sin(a*3)**2
        verts.append(((w+rib)*sin(a), -(d+fold+pec)*cos(a), z+fold))
        if j:
            k, l = j*n+i, j*n+(i+1)%n
            faces.append((k-n,l-n,l,k))
mesh = bpy.data.meshes.new("Rings")
mesh.from_pydata(verts, [], faces)
mesh.update()
shirt = bpy.data.objects.new("Jersey", mesh)
scene.collection.objects.link(shirt)
shirt.parent = rig
groups = [shirt.vertex_groups.new(name=name) for name in ("waist","spine","chest")]
for v in mesh.vertices:
    u = min(2, max(0, (v.co.z-.015)*3.05))
    for i, group in enumerate(groups):
        group.add([v.index], max(0, 1-abs(i-u)), "REPLACE")
for f in mesh.polygons:
    f.use_smooth = True
shirt.modifiers.new("Fit", "ARMATURE").object = rig

# A neutral, fully posed proxy for checking contact and silhouettes in
# Blender. The game supplies the individual faces, shoes and sleeve cuts.
def material(name, rgba):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = rgba
    return mat


fabric = material("Training jersey", (.06, .28, .57, 1))
trunks = material("Trunks", (.04, .05, .09, 1))
skin = material("Mannequin", (.83, .63, .48, 1))
trim = material("Footwear", (.91, .38, .08, 1))
mesh.materials.append(fabric)


def proxy(name, parent, a, b, width, depth, color, extra):
    # Bind in the rest pose so the shape follows the armature during edits.
    start, end = Vector(a), Vector(b)
    axis = end-start
    bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12)
    obj = bpy.context.object
    obj.name = name
    obj.data.transform(Matrix.Translation((start+end)/2) @
                       axis.to_track_quat('Z','Y').to_matrix().to_4x4() @
                       Matrix.Diagonal((width, depth, axis.length/2+extra, 1)))
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    obj.data.materials.append(color)
    obj.parent = rig
    obj.vertex_groups.new(name=parent).add(list(range(len(obj.data.vertices))), 1, 'REPLACE')
    obj.modifiers.new("Bind", "ARMATURE").object = rig


proxy("Hip", "waist", (0,0,-.15), (0,0,.06), .345, .24, trunks, .09)
proxy("Neck", "head", (0,0,.78), (0,-.02,1.02), .134, .125, skin, .03)
proxy("Head", "head", (0,-.06,1.01), (0,-.06,1.36), .219, .242, skin, .105)
for s in "LR":
    for k, w, d, mat in [("upper", .133, .145, fabric), ("lower", .104, .11, skin),
                         ("hand", .097, .107, skin), ("thigh", .16, .169, trunks),
                         ("shin", .124, .115, trunks), ("foot", .116, .09, trim)]:
        proxy(k+s, k+s, *bones[k+s], w, d, mat, .075)
rig.show_in_front = False

# Convert the measured marker directions to parent-relative rotations. Keep
# rest lengths, so varying performer heights don't stretch the fighter.
def bake(frame, points):
    scene.frame_set(frame)
    p = {k:Vector((y,-x,z)) for k,(x,y,z) in points.items()}
    hip = p["hip"]
    def orient(name, rotation):
        b = rig.pose.bones[name]
        rest = b.bone.matrix_local.to_quaternion()
        if b.parent:
            rotation = b.parent.bone.matrix_local.to_quaternion() @ b.parent.matrix.to_quaternion().inverted() @ rotation
        b.rotation_quaternion = rest.inverted() @ rotation @ rest
        b.keyframe_insert(data_path="rotation_quaternion", frame=frame)
        bpy.context.view_layer.update()
    def point(name, a, b):
        start, end = bones[name]
        orient(name, (Vector(end)-Vector(start)).rotation_difference(p[b]-p[a]))
    def axis(x, z):
        y = z.cross(x).normalized()
        return Matrix((y.cross(z).normalized(),y,z.normalized())).transposed().to_quaternion()
    base = axis(p["hipL"]-p["hipR"], Vector((0,0,1)))
    top = axis(p["SHOL"]-p["SHOR"],p["chest"]-hip)
    orient("waist",base)
    orient("spine",base.slerp(top,.52))
    orient("chest",top)
    point("head","chest","crown")
    for s in "LR":
        point("upper"+s,"SHO"+s,"ELB"+s)
        point("lower"+s,"ELB"+s,"WR"+s)
        point("hand"+s,"WR"+s,"FIN"+s)
        point("thigh"+s,"hip"+s,"KNE"+s)
        point("shin"+s,"KNE"+s,"ANK"+s)
        point("foot"+s,"ANK"+s,"TOE"+s)
    b = rig.pose.bones["waist"]
    b.location = (0,(hip.z-.87)*1.45,0)
    b.keyframe_insert(data_path="location", frame=frame)


for name, start in [("punch",1),("kick",31)]:
    scene.timeline_markers.new(name,frame=start)
    scene.timeline_markers.new(name+" contact",frame=start+12)
    for i, markers in enumerate(clips[name]):
        bake(start+i, markers)
scene.frame_set(13)
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        area.spaces.active.shading.color_type = 'MATERIAL'
        area.spaces.active.region_3d.view_distance = 4.8
# Replace the limb and neck proxies with fused muscle sculpts and bake their relief.
exec((root / "tools/blender/anatomy.py").read_text(), {"__file__":str(root / "tools/blender/anatomy.py"),"save":False})
exec((root / "tools/blender/hand.py").read_text(), {"__file__":str(root / "tools/blender/hand.py"),"save":False})
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(cache / "Fighter.blend"),compress=True)
exec((root / "tools/blender/export.py").read_text(), {"__file__":str(root / "tools/blender/export.py")})
