# Astra exterior, built in Blender to the game's exact dimensions.
# Game coordinates (three.js): x right, y up, z backwards (the nose points to -z). Blender: G(x,y,z) = (x, -z, y);
# the glTF exporter turns Blender's z-up back into y-up, so the model lands in the game exactly where the code put it.
import bpy, bmesh, math, sys
import numpy as np
from mathutils import Vector

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else '/tmp/astra.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
PI = math.pi
def G(x, y, z): return Vector((x, -z, y))

# ---------- textures, painted with numpy ----------
def image(name, arr, fmt='PNG', color=True):
    h, w = arr.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=arr.shape[2] == 4)
    a = np.ones((h, w, 4), np.float32); a[..., :arr.shape[2]] = arr
    im.pixels.foreach_set(a[::-1].ravel())
    im.file_format = fmt
    if not color: im.colorspace_settings.name = 'Non-Color'
    im.pack()
    return im

rng = np.random.default_rng(7)
W = 1024
yy, xx = np.mgrid[0:W, 0:W]
# panel plating: seams every 128 x 64 px (= 1 m x 0.5 m), rivet rows, slightly varied panels, a little grime
height = np.ones((W, W), np.float32)
seam = (xx % 128 < 3) | (yy % 64 < 3)
height[seam] = 0.0
height[((xx % 128 < 6) | (yy % 64 < 6)) & ~seam] = 0.55
rivet = ((xx % 128 >= 8) & (xx % 128 < 12) & (yy % 16 < 4))
height[rivet] = 1.35
panel_tone = np.ones((W, W), np.float32)
for _ in range(70):
    px, py = rng.integers(0, 8) * 128, rng.integers(0, 16) * 64
    pw, ph = 128 * rng.integers(1, 3), 64 * rng.integers(1, 3)
    panel_tone[py:py + ph, px:px + pw] *= 0.95 + rng.random() * 0.06
grime = np.ones((W, W), np.float32)
for _ in range(90):
    cx, cy = rng.integers(0, W), rng.integers(0, W - 200)
    ln = rng.integers(60, 200)
    grime[cy:cy + ln, cx:cx + rng.integers(2, 8)] *= np.linspace(0.93, 1, ln)[:, None]
def albedo(rgb, seam_dark=0.55):
    a = np.empty((W, W, 3), np.float32)
    shade = panel_tone * grime * np.where(seam, seam_dark, 1.0)
    for i in range(3): a[..., i] = rgb[i] * shade
    return np.clip(a, 0, 1)
gx = np.roll(height, -1, 1) - np.roll(height, 1, 1)
gy = np.roll(height, -1, 0) - np.roll(height, 1, 0)
n = np.stack([-gx * 2.0, gy * 2.0, np.ones_like(gx)], -1)
n /= np.linalg.norm(n, axis=-1, keepdims=True)
NRM = image('astra_panels_n', n * 0.5 + 0.5, 'PNG', color=False)
HULLT = image('astra_hull', albedo((0.94, 0.95, 0.97)), 'JPEG')
BELLYT = image('astra_belly', albedo((0.11, 0.16, 0.30), 0.6), 'JPEG')
# hazard stripes for the airlock frame
hz = np.zeros((64, 256, 3), np.float32)
band = ((np.mgrid[0:64, 0:256][1] + np.mgrid[0:64, 0:256][0]) // 22) % 2 == 0
hz[band] = (1.0, 0.72, 0.05); hz[~band] = (0.07, 0.08, 0.10)
HAZT = image('astra_hazard', hz, 'PNG')
# nozzle heat: bright steel at the throat through bronze to deep blue-violet at the rim
t = np.linspace(0, 1, 256)
stops = np.array([[0.75, 0.76, 0.80], [0.70, 0.52, 0.30], [0.42, 0.28, 0.62], [0.16, 0.18, 0.42]])
heat = np.stack([np.interp(t, np.linspace(0, 1, 4), stops[:, i]) for i in range(3)], -1)
HEATT = image('astra_heat', np.repeat(heat[None, :, :], 16, 0), 'PNG')

# ---------- materials ----------
def mat(name, base=(1, 1, 1), metal=0.0, rough=0.5, tex=None, nrm=None, nrm_s=0.8, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*base, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if tex:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = tex
        nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    if nrm:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = nrm
        nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = nrm_s
        nt.links.new(t.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 1.0
    return m
M = dict(
    hull=mat('hull', metal=0.25, rough=0.3, tex=HULLT, nrm=NRM, nrm_s=0.5),
    belly=mat('belly', metal=0.45, rough=0.32, tex=BELLYT, nrm=NRM, nrm_s=0.5),
    accent=mat('accent', (1.0, 0.30, 0.05), 0.15, 0.3),
    accent2=mat('accent2', (0.02, 0.62, 0.95), 0.2, 0.3),
    glass=mat('glass', (0.02, 0.10, 0.22), 0.9, 0.04),
    window=mat('window_lit', (0.18, 0.13, 0.08), 0.3, 0.15, emit=(1.0, 0.78, 0.45)),
    trim=mat('trim', (0.07, 0.08, 0.10), 0.8, 0.3),
    metal=mat('metal', (0.78, 0.80, 0.84), 1.0, 0.22),
    heat=mat('heat', metal=0.9, rough=0.28, tex=HEATT),
    engine=mat('engine_glow', (0.3, 0.85, 1.0), 0, 0.4, emit=(0.35, 0.9, 1.0)),
    red=mat('nav_red', (1, 0.1, 0.08), 0, 0.4, emit=(1, 0.12, 0.08)),
    green=mat('nav_green', (0.1, 1, 0.3), 0, 0.4, emit=(0.15, 1, 0.35)),
    white_l=mat('lamp', (1, 0.96, 0.88), 0, 0.4, emit=(1, 0.95, 0.85)),
    hazard=mat('hazard', rough=0.55, tex=HAZT),
    rubber=mat('rubber', (0.04, 0.04, 0.05), 0, 0.8),
    gold=mat('gold_foil', (1.0, 0.72, 0.25), 1.0, 0.3),
)
OBJS = []
def new_obj(name, bm, mats):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    for m in mats: ob.data.materials.append(m)
    OBJS.append(ob); return ob
def prim(fn, mat_, loc, rot=(0, 0, 0), scale=(1, 1, 1), **kw):
    fn(**kw); ob = bpy.context.active_object
    ob.location = loc; ob.rotation_euler = rot; ob.scale = scale
    ob.data.materials.append(mat_); OBJS.append(ob); return ob
def bevel(ob, w=0.03, seg=2):
    m = ob.modifiers.new('bv', 'BEVEL'); m.width = w; m.segments = seg; m.limit_method = 'ANGLE'
def box(x0, x1, y0, y1, z0, z1, mat_, bw=0.02):
    c = G((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    ob = prim(bpy.ops.mesh.primitive_cube_add, mat_, c, scale=((x1 - x0) / 2, (z1 - z0) / 2, (y1 - y0) / 2))
    if bw: bevel(ob, bw)
    return ob
def cyl_between(a, b, r, mat_, seg=16, r2=None):
    a, b = G(*a), G(*b); d = b - a
    bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r, radius2=r2 if r2 is not None else r, depth=d.length)
    ob = bpy.context.active_object; ob.location = (a + b) / 2
    ob.rotation_mode = 'QUATERNION'; ob.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    ob.data.materials.append(mat_); OBJS.append(ob); return ob
def sphere(c, r, mat_, seg=20, scale=(1, 1, 1)):
    return prim(bpy.ops.mesh.primitive_uv_sphere_add, mat_, G(*c), scale=(scale[0] * r, scale[2] * r, scale[1] * r), segments=seg, ring_count=seg // 2)
def face_out(bm, axis_x, axis_z):
    # flip the whole surface if its first face points toward the axis (Blender x, z = game x, y)
    f = bm.faces[len(bm.faces) // 2]; c = f.calc_center_median()
    if (c.x - axis_x) * f.normal.x + (c.z - axis_z) * f.normal.z < 0:
        for q in bm.faces: q.normal_flip()
def revolve(name, prof, cx, cy, z0, mat_, seg=48, uvz=False):
    """a lathe around the game's z axis at (cx,cy): prof = [(radius, dz)]"""
    bm = bmesh.new(); uv = bm.loops.layers.uv.new()
    rings = []
    for (r, dz) in prof:
        ring = []
        for i in range(seg + 1):
            a = i / seg * 2 * PI
            ring.append(bm.verts.new(G(cx + math.cos(a) * r, cy + math.sin(a) * r, z0 + dz)))
        rings.append(ring)
    L = len(prof)
    for j in range(L - 1):
        for i in range(seg):
            f = bm.faces.new((rings[j][i], rings[j + 1][i], rings[j + 1][i + 1], rings[j][i + 1]))
            for lp in f.loops:
                k = rings[j].index(lp.vert) if lp.vert in rings[j] else rings[j + 1].index(lp.vert)
                jj = j if lp.vert in rings[j] else j + 1
                lp[uv].uv = (jj / (L - 1) if uvz else k / seg, 0.5 if uvz else jj / (L - 1))
    bm.faces.ensure_lookup_table()
    # the first band of the profile faces away from the axis
    f = bm.faces[0]; c = f.calc_center_median()
    if (c.x - cx) * f.normal.x + (c.z - cy) * f.normal.z < 0:
        for q in bm.faces: q.normal_flip()
    return new_obj(name, bm, [mat_])

# ---------- hull: the same super-ellipse sections as the game, with extra rings for smoothness ----------
HULL = [[-14.5, 2.12, .04, .03, 2], [-14.1, 2.16, .6, .34, 2.2], [-13.3, 2.27, 1.4, .74, 2.4], [-12.1, 2.44, 2.25, 1.17, 2.8], [-10.7, 2.64, 2.98, 1.6, 3.2], [-9.3, 2.85, 3.52, 1.98, 3.6],
        [-8.2, 3, 3.76, 2.15, 4], [-4, 3, 3.79, 2.17, 4], [2, 3, 3.79, 2.17, 4], [7.5, 3, 3.76, 2.15, 4], [8.22, 3, 3.62, 2.06, 4]]
def catmull(p0, p1, p2, p3, t):
    return [0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3) for a, b, c, d in zip(p0, p1, p2, p3)]
SECS = []
for i in range(len(HULL) - 1):
    p0, p1, p2, p3 = HULL[max(0, i - 1)], HULL[i], HULL[i + 1], HULL[min(len(HULL) - 1, i + 2)]
    steps = 4 if i < 6 else 3
    for k in range(steps):
        s = catmull(p0, p1, p2, p3, k / steps)
        s[2] = max(s[2], .02); s[3] = max(s[3], .015)
        SECS.append(s)
SECS.append(HULL[-1])
NR = 96
def sec_pt(S, a, k=1.0):
    z, cy, hw, hh, n = S; e = 2 / n; c, s = math.cos(a), math.sin(a)
    return (hw * math.copysign(abs(c) ** e, c) * k, cy + hh * math.copysign(abs(s) ** e, s) * k, z)
def hull_class(x, y, z, S):
    ry = (y - S[1]) / S[3]
    if z < -13.75: return 2                                                  # orange nose cone
    if -11.6 < z < -7.3 and ry > .22 and abs(x) < S[2] * .74: return 1      # canopy glass
    if -7.0 < z < -6.25 and ry > -.38: return 4                              # blue band behind the cockpit
    if 6.55 < z < 7.05 and ry > -.38: return 2                               # orange band near the tail
    if z > -12 and -.52 < ry < -.38: return 2                               # orange stripe
    if ry < -.52 or (z > -7 and ry > .9 and abs(x) < 1.1): return 3         # blue belly and spine
    return 0
bm = bmesh.new(); uv = bm.loops.layers.uv.new()
rings = []
for S in SECS:
    ring = []; arc = 0; prev = None
    for i in range(NR + 1):
        a = -PI / 2 + i / NR * 2 * PI
        p = sec_pt(S, a)
        if prev: arc += math.dist(p[:2], prev[:2])
        prev = p
        ring.append((bm.verts.new(G(*p)), arc / 8, S[0] / 8))
    rings.append(ring)
tip = bm.verts.new(G(0, HULL[0][1], HULL[0][0] - .05))
for j in range(len(rings) - 1):
    for i in range(NR):
        A, B, C, D = rings[j][i], rings[j][i + 1], rings[j + 1][i + 1], rings[j + 1][i]
        f = bm.faces.new((A[0], D[0], C[0], B[0]))
        mx = sum(v[0].co.x for v in (A, B, C, D)) / 4; my = sum(v[0].co.z for v in (A, B, C, D)) / 4; mz = -sum(v[0].co.y for v in (A, B, C, D)) / 4
        f.material_index = hull_class(mx, my, mz, SECS[j])
        for lp, src in zip(f.loops, (A, D, C, B)): lp[uv].uv = (src[1], src[2])
for i in range(NR):
    A, B = rings[0][i], rings[0][i + 1]
    f = bm.faces.new((A[0], B[0], tip)); f.material_index = 0
bm.faces.ensure_lookup_table()
f = bm.faces[(len(rings) // 2) * NR + NR // 4]; c = f.calc_center_median()
if c.x * f.normal.x + (c.z - 3.0) * f.normal.z < 0:
    for q in bm.faces: q.normal_flip()
hull = new_obj('hull', bm, [M['hull'], M['glass'], M['accent'], M['belly'], M['accent2']])

# tail cap: a ring of quads from the hull outline in to the airlock opening
z, cy, hw, hh, nn = HULL[-1]
bm = bmesh.new(); uv = bm.loops.layers.uv.new()
cx0, cy0 = 0, 2.7
def rect_hit(dx, dy):  # where a ray from the door centre leaves the door rectangle
    hx, hy0, hy1 = .8, 1.5 - cy0, 3.9 - cy0
    ts = []
    if dx: ts += [(hx if dx > 0 else -hx) / dx]
    if dy: ts += [(hy1 if dy > 0 else hy0) / dy]
    t = min(x for x in ts if x > 0)
    return cx0 + dx * t, cy0 + dy * t
outer, inner = [], []
for i in range(NR):
    a = i / NR * 2 * PI
    ox, oy, _ = sec_pt(HULL[-1], a, 0.999)
    ix, iy = rect_hit(ox - cx0, oy - cy0)
    outer.append(bm.verts.new(G(ox, oy, z + .002))); inner.append(bm.verts.new(G(ix, iy, z + .002)))
for i in range(NR):
    j = (i + 1) % NR
    f = bm.faces.new((outer[i], outer[j], inner[j], inner[i]))
    for lp in f.loops: lp[uv].uv = (lp.vert.co.x / 4, lp.vert.co.z / 4)
bm.normal_update()
for f in bm.faces:
    if f.normal.y > 0: f.normal_flip()
new_obj('tailcap', bm, [M['hull']])
# airlock: hazard frame, lamps
for (x0, x1, y0, y1) in [(-.98, -.8, 1.5, 3.98), (.8, .98, 1.5, 3.98), (-.98, .98, 3.9, 4.08)]:
    box(x0, x1, y0, y1, z, z + .1, M['hazard'], 0.01)
for s in (-1, 1): sphere((s * 1.25, 4.38, z + .08), .09, M['white_l'], 12)

# ---------- side windows: lit panes in raised frames ----------
for s in (-1, 1):
    for zc in (-4, 2):
        box(s * 3.79 - .02, s * 3.79 + .02, 2.48, 3.72, zc - 1.0, zc + 1.0, M['window'], 0.01)
        for (y0, y1, z0, z1) in [(2.4, 2.5, zc - 1.1, zc + 1.1), (3.7, 3.8, zc - 1.1, zc + 1.1), (2.4, 3.8, zc - 1.1, zc - 1.0), (2.4, 3.8, zc + 1.0, zc + 1.1), (2.4, 3.8, zc - .04, zc + .04)]:
            box(s * 3.8 - .05, s * 3.8 + .05, y0, y1, z0, z1, M['trim'], 0.015)
    # ASTRA-1 in raised letters, with an orange tab
    bpy.ops.object.text_add(); tx = bpy.context.active_object
    tx.data.body = 'ASTRA-1'; tx.data.size = .5; tx.data.extrude = .015; tx.data.align_x = 'CENTER'; tx.data.align_y = 'CENTER'
    tx.data.materials.append(M['trim']); OBJS.append(tx)
    tx.location = G(s * 3.77, 3.95, 5.2)
    tx.rotation_euler = (PI / 2, 0, PI / 2 if s > 0 else -PI / 2)
    box(s * 3.76 - .03, s * 3.76 + .03, 3.75, 4.15, 3.15, 3.7, M['accent'], .01)

# ---------- canopy frame: arcs that follow the hull and a spine ----------
def sec_at(zq):
    for i in range(len(HULL) - 1):
        a, b = HULL[i], HULL[i + 1]
        if a[0] <= zq <= b[0]:
            t = (zq - a[0]) / (b[0] - a[0]); return [u + (v - u) * t for u, v in zip(a, b)]
    return HULL[-1]
def tube(pts, r, mat_):
    cu = bpy.data.curves.new('tube', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 2
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts): p.co = (*q, 1)
    ob = bpy.data.objects.new('tube', cu); bpy.context.collection.objects.link(ob); ob.data.materials.append(mat_); OBJS.append(ob); return ob
for zq in (-7.35, -8.8, -10.2, -11.5):
    S = sec_at(zq); tube([G(*sec_pt(S, .35 + i / 20 * (PI - .7), 1.012)) for i in range(21)], .055, M['trim'])
tube([G(*sec_pt(sec_at(zq), PI / 2, 1.012)) for zq in np.linspace(-11.6, -7.3, 18)], .05, M['trim'])

# ---------- wings: swept, bevelled, with an orange leading edge, winglets and light pods ----------
def slab(name, pts2, y_top, thick, mat_, xmap):
    bm = bmesh.new(); uv = bm.loops.layers.uv.new()
    top = [bm.verts.new(G(xmap(u), y_top, v)) for (u, v) in pts2]
    bot = [bm.verts.new(G(xmap(u), y_top - thick, v)) for (u, v) in pts2]
    bm.faces.new(top); bm.faces.new(bot[::-1])
    n = len(pts2)
    for i in range(n):
        j = (i + 1) % n; bm.faces.new((top[i], bot[i], bot[j], top[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        for lp in f.loops: lp[uv].uv = (lp.vert.co.x / 4, lp.vert.co.y / 4)
    ob = new_obj(name, bm, [mat_]); bevel(ob, .05, 3); return ob
WING = [(0, -2.6), (4.4, 2.3), (4.4, 4.5), (0, 5.2)]
for s in (-1, 1):
    slab('wing', WING, 1.95, .22, M['hull'], lambda u, s=s: s * (3.35 + u))
    # leading edge in orange, a blue tip band, the root fairing in hull blue
    le = [(0, -2.6), (4.4, 2.3), (4.4, 2.75), (0, -2.1)]
    slab('wing_le', le, 1.975, .265, M['accent'], lambda u, s=s: s * (3.35 + u))
    slab('wing_tip', [(3.6, 1.4), (4.4, 2.3), (4.4, 4.5), (3.6, 4.6)], 1.97, .25, M['accent2'], lambda u, s=s: s * (3.35 + u))
    box(s * 3.25 if s > 0 else -3.95, 3.95 if s > 0 else -3.25, 1.68, 2.18, -2.4, 5.0, M['belly'], .08)
    # winglet
    bm = bmesh.new(); uv = bm.loops.layers.uv.new()
    pts = [(0, 0), (2.2, 0), (2.3, 1.1), (1.4, 1.1)]
    xw = s * 7.75
    top = [bm.verts.new(G(xw + .06, 1.86 + v, 2.3 + u)) for (u, v) in pts]; bot = [bm.verts.new(G(xw - .06, 1.86 + v, 2.3 + u)) for (u, v) in pts]
    bm.faces.new(top); bm.faces.new(bot[::-1])
    for i in range(4):
        j = (i + 1) % 4; bm.faces.new((top[i], bot[i], bot[j], top[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        for lp in f.loops: lp[uv].uv = (lp.vert.co.y / 4, lp.vert.co.z / 4)
    wl = new_obj('winglet', bm, [M['accent2']]); bevel(wl, .03, 2)
    # navigation light pod at the tip
    cyl_between((s * 7.75, 1.84, 2.9), (s * 7.75, 1.84, 4.0), .1, M['trim'], 12)
    sphere((s * 7.75, 1.84, 2.88), .12, M['red'] if s < 0 else M['green'], 14)

# ---------- engines: nacelles, fan, pylons, heat-tinted bells and a glowing throat ----------
NAC = [(.5, 0), (.9, .15), (1.04, .6), (1.08, 1.4), (1.08, 5.4), (1.0, 6.1), (.9, 6.5), (.84, 6.9), (.92, 7.4)]
BELL = [(.86, 0), (.9, .25), (1.02, .6), (1.2, 1.0), (1.24, 1.06), (1.12, 1.06), (.98, .7), (.82, .2)]
for s in (-1, 1):
    x, y, z0 = s * 4.45, 2.35, 1.4
    revolve('nacelle', NAC, x, y, z0, M['hull'], 48)
    revolve('bell', BELL, x, y, z0 + 7.0, M['heat'], 48, uvz=True)
    revolve('band', [(1.095, 1.45), (1.095, 2.15)], x, y, z0, M['accent'], 48)
    revolve('band2', [(1.095, 4.9), (1.095, 5.25)], x, y, z0, M['accent2'], 48)
    revolve('throat', [(.84, 7.08), (.5, 7.1), (0.01, 7.12)], x, y, z0, M['engine'], 32)
    revolve('lip', [(.62, .02), (.98, .02), (.98, .12), (.62, .12)], x, y, z0, M['metal'], 48)
    # intake fan: a spinner and twelve blades
    cyl_between((x, y, z0 + .1), (x, y, z0 - .25), .28, M['metal'], 20, .02)
    for k in range(12):
        a = k / 12 * 2 * PI
        prim(bpy.ops.mesh.primitive_cube_add, M['trim'], G(x + math.cos(a) * .58, y + math.sin(a) * .58, z0 + .21), rot=(0, PI / 2 - a, 0), scale=(.05, .025, .28))
    # pylon
    box(3.5 if s > 0 else x, x if s > 0 else -3.5, 2.12, 2.6, z0 + 1.0, z0 + 5.5, M['hull'], .1)
    # heat-shield ribs along the nacelle
    for k in range(6):
        a = k / 6 * 2 * PI + PI / 6
        cyl_between((x + math.cos(a) * 1.09, y + math.sin(a) * 1.09, z0 + 2.2), (x + math.cos(a) * 1.09, y + math.sin(a) * 1.09, z0 + 4.8), .05, M['trim'], 8)

# ---------- tail fin with an orange tip, a blue emblem and the strobe ----------
bm = bmesh.new(); uv = bm.loops.layers.uv.new()
FIN = [(0, 0), (4.8, 0), (5.3, 2.8), (4.1, 2.8)]
top = [bm.verts.new(G(.09, 5.0 + v, 3.0 + u)) for (u, v) in FIN]; bot = [bm.verts.new(G(-.09, 5.0 + v, 3.0 + u)) for (u, v) in FIN]
bm.faces.new(top); bm.faces.new(bot[::-1])
for i in range(4):
    j = (i + 1) % 4; bm.faces.new((top[i], bot[i], bot[j], top[j]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
for f in bm.faces:
    for lp in f.loops: lp[uv].uv = (lp.vert.co.y / 4, lp.vert.co.z / 4)
fin = new_obj('fin', bm, [M['hull']]); bevel(fin, .05, 3)
box(-.13, .13, 7.35, 7.86, 7.0, 8.32, M['accent'], .04)
for s in (-1, 1):
    bpy.ops.mesh.primitive_circle_add(vertices=32, radius=.5, fill_type='NGON'); e = bpy.context.active_object
    e.location = G(s * .1, 6.2, 6.6); e.rotation_euler = (0, s * PI / 2, 0); e.data.materials.append(M['accent2']); OBJS.append(e)
    bpy.ops.mesh.primitive_circle_add(vertices=5, radius=.3, fill_type='NGON'); st = bpy.context.active_object
    st.location = G(s * .105, 6.2, 6.6); st.rotation_euler = (0, s * PI / 2, 0); st.data.materials.append(M['white_l']); OBJS.append(st)
sphere((0, 7.92, 8.15), .09, M['white_l'], 12)

# ---------- roof: sensor dome, dish, antenna, radiators, RCS blocks ----------
prim(bpy.ops.mesh.primitive_uv_sphere_add, M['glass'], G(0, 5.15, -5), scale=(.45, .45, .45), segments=24, ring_count=12)
box(-.55, .55, 5.08, 5.2, -5.55, -4.45, M['trim'], .03)
cyl_between((1.6, 5.15, -2.5), (1.6, 6.0, -2.5), .04, M['metal'], 8)
prim(bpy.ops.mesh.primitive_uv_sphere_add, M['metal'], G(1.6, 6.05, -2.5), rot=(.6, 0, 0), scale=(.45, .45, .16), segments=20, ring_count=8)
cyl_between((-1.4, 5.15, -3.6), (-1.4, 6.7, -3.6), .035, M['metal'], 8, .02); sphere((-1.4, 6.72, -3.6), .07, M['red'], 10)
for s in (-1, 1):
    for i in range(7):
        zq = -.6 + i * .42
        box(s * 1.25 - .035, s * 1.25 + .035, 5.15, 5.52, zq - .17, zq + .17, M['gold'], .01)
    box(s * 1.25 - .55, s * 1.25 + .55, 5.12, 5.17, -.8, 2.2, M['trim'], .01)
for (xq, zq) in [(-1.8, -6.8), (1.8, -6.8), (-1.9, 6.6), (1.9, 6.6)]:
    box(xq - .25, xq + .25, 5.05, 5.32, zq - .25, zq + .25, M['trim'], .04)
    for t in (-1, 1): cyl_between((xq + t * .25, 5.18, zq), (xq + t * .38, 5.18, zq), .07, M['metal'], 10, .045)

# ---------- landing legs: strut, piston, brace and footpad ----------
for xs in (-2.7, 2.7):
    for zs in (-6.0, 6.0):
        cyl_between((xs, 1.45, zs), (xs, .55, zs), .14, M['trim'], 16)
        cyl_between((xs, .62, zs), (xs, .12, zs), .09, M['metal'], 14)
        cyl_between((xs * 1.25, .4, zs), (xs * .92, 1.3, zs), .06, M['trim'], 10)
        cyl_between((xs, .14, zs), (xs, .02, zs), .52, M['rubber'], 24, .56)
        box(xs - .2, xs + .2, 1.35, 1.6, zs - .2, zs + .2, M['accent'], .03)

# ---------- one object, smooth where it should be, then export ----------
bpy.ops.object.select_all(action='DESELECT')
for o in OBJS: o.select_set(True)
bpy.context.view_layer.objects.active = hull
bpy.ops.object.convert(target='MESH')
bpy.ops.object.join()
ob = bpy.context.active_object; ob.name = 'astra_exterior'
me = ob.data
for p in me.polygons: p.use_smooth = True
me.use_auto_smooth = True; me.auto_smooth_angle = math.radians(38)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
tris = sum(len(p.vertices) - 2 for p in me.polygons)
print('TRIS', tris, 'MATS', len(me.materials))
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True, export_image_format='AUTO', export_texcoords=True, export_normals=True, export_materials='EXPORT')
print('EXPORTED', OUT)
