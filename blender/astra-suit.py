# The crew's spacesuit, built in Blender: 1.86 m tall, feet on the ground, facing -Y, arms in a relaxed A-pose.
# Joint heights match the fractions the game's automatic rig uses (see SUITM in the game).
# Materials: 'suit' takes the suit colour, 'accent' and 'glow_accent' the player's own colour, 'visor' the visor colour.
import bpy, bmesh, math, sys
from mathutils import Vector
OUT = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
PI = math.pi
def mat(name, base, metal=0.0, rough=0.6, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*base, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 1
    return m
M = dict(suit=mat('suit', (.95, .96, .97), 0, .72), accent=mat('accent', (1, .36, .06), .1, .4), dark=mat('dark', (.11, .12, .14), .3, .5),
         visor=mat('visor_gold', (1, .74, .3), .95, .08), glow=mat('glow_accent', (.3, .9, 1), 0, .4, emit=(.35, .95, 1)), metal=mat('metal', (.75, .77, .8), 1, .25),
         sole=mat('sole', (.06, .06, .07), 0, .85))
OBJS = []
def add(ob, m):
    ob.data.materials.append(M[m]); OBJS.append(ob); return ob
def bevel(ob, w, seg=3):
    md = ob.modifiers.new('bv', 'BEVEL'); md.width = w; md.segments = seg
def sub(ob, lv=1):
    md = ob.modifiers.new('sd', 'SUBSURF'); md.levels = lv; md.render_levels = lv
def rbox(c, size, m, bw=.04, lv=0):
    bpy.ops.mesh.primitive_cube_add(location=c); ob = bpy.context.active_object; ob.scale = (size[0] / 2, size[1] / 2, size[2] / 2)
    bpy.ops.object.transform_apply(scale=True); bevel(ob, bw, 2)
    if lv: sub(ob, lv)
    return add(ob, m)
def ball(c, r, m, sc=(1, 1, 1), seg=14):
    bpy.ops.mesh.primitive_uv_sphere_add(location=c, radius=r, segments=seg, ring_count=seg // 2); ob = bpy.context.active_object; ob.scale = sc; return add(ob, m)
def limb(a, b, r0, r1, m, seg=12, caps=True):
    a, b = Vector(a), Vector(b); d = b - a
    bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r0, radius2=r1, depth=d.length, end_fill_type='NOTHING' if caps else 'NGON')
    ob = bpy.context.active_object; ob.location = (a + b) / 2; ob.rotation_mode = 'QUATERNION'; ob.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    add(ob, m)
    if caps: ball(a, r0, m, seg=seg); ball(b, r1, m, seg=seg)
    return ob
def ring(c, r, t, m, axis=(0, 0, 1), seg=20):
    bpy.ops.mesh.primitive_torus_add(location=c, major_radius=r, minor_radius=t, major_segments=seg, minor_segments=6)
    ob = bpy.context.active_object; ob.rotation_mode = 'QUATERNION'; ob.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector(axis).normalized()); return add(ob, m)

# joints (metres; height 1.86): hips .86, knees .48, shoulders 1.42, elbows 1.15, wrists .90, neck 1.52
HIP, KNEE, SH, EL, WR, NECK = .86, .48, 1.42, 1.15, .90, 1.52
for s in (-1, 1):
    hx, shx, elx, wrx = s * .1, s * .2, s * .275, s * .325
    # legs: thigh, knee pad, shin, boot
    limb((hx, 0, HIP), (hx * 1.02, -.01, KNEE), .1, .085, 'suit')
    ball((hx * 1.05, -.07, KNEE + .01), .075, 'accent', (1, .6, 1))
    limb((hx * 1.02, -.01, KNEE), (hx * 1.02, .0, .16), .082, .07, 'suit')
    ring((hx * 1.02, 0, .2), .078, .018, 'accent')
    rbox((hx * 1.02, -.04, .075), (.14, .29, .15), 'suit', .05)
    rbox((hx * 1.02, -.04, .018), (.15, .31, .036), 'sole', .012, 0)
    # arms: shoulder pad, upper arm, elbow, forearm, cuff, glove with a thumb
    ball((shx, 0, SH), .1, 'accent', (1.05, 1, .95))
    limb((shx, 0, SH - .02), (elx, -.01, EL), .075, .066, 'suit')
    ring((elx, -.01, EL), .07, .014, 'dark', axis=(elx - shx, -.01, EL - SH))
    limb((elx, -.01, EL), (wrx, -.02, WR + .03), .065, .056, 'suit')
    ring((wrx, -.02, WR + .03), .06, .02, 'accent', axis=(wrx - elx, -.01, WR - EL))
    g = rbox((wrx * 1.02, -.025, WR - .05), (.085, .065, .13), 'suit', .028)
    limb((wrx * 1.02 - s * .045, -.045, WR - .02), (wrx * 1.02 - s * .07, -.06, WR - .07), .02, .018, 'suit', 10)
# torso, hips and belt
rbox((0, 0, 1.18), (.48, .3, .64), 'suit', .1, 1)
rbox((0, 0, .9), (.36, .26, .16), 'suit', .06)
ring((0, 0, .965), .235, .025, 'accent')
# chest control unit with glowing buttons and a mission patch
rbox((0, -.17, 1.2), (.27, .07, .17), 'dark', .02, 0)
for i, x in enumerate((-.08, -.03, .02, .07)):
    ball((x, -.21, 1.24), .016, 'glow' if i % 2 == 0 else 'accent', seg=10)
rbox((0, -.205, 1.165), (.16, .01, .03), 'glow', .004, 0)
bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=.05, depth=.01, location=(-.17, -.135, 1.35)); p = bpy.context.active_object; p.rotation_euler = (PI / 2, 0, -.5); add(p, 'accent')
# backpack (life support) with vents, an antenna and a beacon
rbox((0, .26, 1.2), (.44, .22, .58), 'suit', .06, 1)
rbox((0, .375, 1.3), (.3, .03, .2), 'dark', .01, 0)
for i in range(4): rbox((-.1 + i * .065, .392, 1.3), (.03, .01, .16), 'metal', .004, 0)
rbox((0, .37, 1.02), (.34, .02, .08), 'accent', .01, 0)
limb((.17, .3, 1.48), (.2, .32, 1.72), .008, .006, 'metal', 6, caps=False); ball((.2, .32, 1.73), .02, 'glow', seg=10)
# neck ring, helmet with a gold visor, side lamps
ring((0, 0, NECK), .13, .03, 'accent')
ball((0, 0, 1.68), .175, 'suit', seg=22)
ball((0, -.045, 1.665), .155, 'visor', (1, 1, .9), seg=22)
for s in (-1, 1):
    limb((s * .16, -.04, 1.74), (s * .175, -.11, 1.74), .028, .028, 'dark', 12, caps=False)
    ball((s * .175, -.112, 1.74), .024, 'glow', seg=10)
# one object, smooth shading, export
bpy.ops.object.select_all(action='DESELECT')
for o in OBJS: o.select_set(True)
bpy.context.view_layer.objects.active = OBJS[0]
bpy.ops.object.convert(target='MESH'); bpy.ops.object.join()
ob = bpy.context.active_object; ob.name = 'astronaut'
for p in ob.data.polygons: p.use_smooth = True
ob.data.use_auto_smooth = True; ob.data.auto_smooth_angle = math.radians(50)
lo = min((ob.matrix_world @ v.co).z for v in ob.data.vertices); hi = max((ob.matrix_world @ v.co).z for v in ob.data.vertices)
print('HEIGHT', round(hi - lo, 3), 'TRIS', sum(len(p.vertices) - 2 for p in ob.data.polygons))
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True)
print('EXPORTED')
