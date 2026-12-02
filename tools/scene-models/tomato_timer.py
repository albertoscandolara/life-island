"""
The Studies focus timer: a kitchen tomato timer, the one the Pomodoro
technique is named after. A glossy red tomato split at its waist: the top,
with its green calyx, stem and the white pointer, stays still; the bottom is
the dial, white minute ticks and a number every five minutes, and turns so
that the minutes left sit under the pointer (focus-tomato.ts).

    tomato-top   the cap, the calyx, the stem and the pointer, at the front (-Y)
    tomato-dial  the bottom with its print; minute m sits at angle -m/60 of a turn

Built by `focus()` in build_area_kits.py. Shapes are lathed from an analytic
profile, and the print and the leaves are projected onto that surface, so
they follow its lobes.
"""

import math

import bpy  # noqa: I001 (bpy first: it provides bmesh and mathutils)
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from kit import M, hex_rgba

# The tomato: 1 wide, 0.8 tall, standing on the origin.
R = 0.5
ZC = 0.4
HH = 0.4
# The waist where the top meets the dial, as a polar angle from the top.
PHI_SEAM = math.radians(96)
LOBES = 6
FONT = "/usr/share/fonts/opentype/inter/Inter-Bold.otf"


def _material(name, colour, roughness, coat=0.0):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    bsdf = material.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = hex_rgba(colour)
    bsdf.inputs["Roughness"].default_value = roughness
    if coat:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.06
    M[name] = material
    return material


def _surface(phi, theta, part):
    """A point of the tomato at polar angle `phi` (0 on top) and turn `theta`."""
    s, c = math.sin(phi), math.cos(phi)
    # A tomato is fuller at the shoulder and flatter on top than a sphere.
    r = R * abs(s) ** 0.82
    z = ZC + HH * math.copysign(abs(c) ** (0.78 if c > 0 else 0.92), c)
    # Soft lobes, strongest on the shoulders of the cap, faint on the dial.
    shoulder = math.sin(min(phi / PHI_SEAM, 1) * math.pi) ** 1.5
    lobe = 0.5 + 0.5 * math.cos(LOBES * theta)
    if part == "top":
        r *= 1 + 0.045 * shoulder * (lobe - 0.5)
        z -= 0.035 * (1 - lobe) * math.sin(phi * 2.2) * (phi < 1.2)
        # The dimple the stem grows from.
        z -= 0.05 * math.exp(-((r / 0.16) ** 2))
    else:
        r *= 1 + 0.008 * (lobe - 0.5) * math.sin(phi)
    return Vector((r * math.sin(theta), -r * math.cos(theta), z))


def _lathe(name, phis, part, seg=96, lip=None):
    """A closed shell of revolution over the polar angles `phis`."""
    rings = []
    for phi in phis:
        ring = []
        for j in range(seg):
            theta = j / seg * math.tau
            p = _surface(phi, theta, part)
            ring.append(p)
        rings.append(ring)
    if lip:
        # The rim rolls in a little, so the waist reads as a real joint.
        inset, dz = lip
        last = rings[-1]
        rings.append([Vector((p.x * (1 - inset), p.y * (1 - inset), p.z + dz)) for p in last])
    mesh = bpy.data.meshes.new(name)
    verts = [v for ring in rings for v in ring]
    faces = []
    for i in range(len(rings) - 1):
        for j in range(seg):
            a, b = i * seg + j, i * seg + (j + 1) % seg
            faces.append((a, b, b + seg, a + seg))
    # Caps: the top's pole and the rim's opening.
    first, last = 0, (len(rings) - 1) * seg
    verts.append(Vector((0, 0, rings[0][0].z)))
    pole = len(verts) - 1
    faces += [(pole, (j + 1) % seg, j) for j in range(seg)]
    verts.append(Vector((0, 0, rings[-1][0].z)))
    rim = len(verts) - 1
    faces += [(rim, last + j, last + (j + 1) % seg) for j in range(seg)]
    mesh.from_pydata([tuple(v) for v in verts], [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    _outward(obj)
    for poly in mesh.polygons:
        poly.use_smooth = True
    return obj


def _outward(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()


def _bvh(obj):
    return BVHTree.FromObject(obj, bpy.context.evaluated_depsgraph_get())


def _on_side(tree, theta, z, lift):
    """Where a horizontal ray at turn `theta`, height `z` meets the surface."""
    direction = Vector((-math.sin(theta), math.cos(theta), 0))
    origin = Vector((0, 0, z)) - direction * 2
    hit, normal, _, _ = tree.ray_cast(origin, direction, 4)
    return hit + normal * lift if hit else None


def _on_top(tree, x, y, lift):
    hit, normal, _, _ = tree.ray_cast(Vector((x, y, 2)), Vector((0, 0, -1)), 4)
    return hit + normal * lift if hit else None


def _shape(name, verts, faces, material):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(material)
    return obj


def _decal(tree, outline, theta0, z0, material, name, lift=0.0025, radius=0.5):
    """Flat shapes (u right, v up) wrapped onto the side at `theta0`, `z0`."""
    verts, faces = [], []
    for points, polys in outline:
        base = len(verts)
        for u, v in points:
            p = _on_side(tree, theta0 + u / radius, z0 + v, lift)
            verts.append(tuple(p))
        faces += [tuple(base + i for i in poly) for poly in polys]
    return _shape(name, verts, faces, material)


def _text(body, size):
    """The outline of `body` in Inter Bold, centred, as (points, faces)."""
    curve = bpy.data.curves.new("label", "FONT")
    curve.body = body
    curve.size = size
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.resolution_u = 4
    curve.font = bpy.data.fonts.load(FONT, check_existing=True)
    obj = bpy.data.objects.new("label", curve)
    bpy.context.collection.objects.link(obj)
    mesh = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    points = [(v.co.x, v.co.y) for v in mesh.vertices]
    polys = [tuple(p.vertices) for p in mesh.polygons]
    obj.to_mesh_clear()
    bpy.data.objects.remove(obj)
    return points, polys


def _rect(u, v, w, h):
    return [(u - w / 2, v), (u + w / 2, v), (u + w / 2, v + h), (u - w / 2, v + h)], [(0, 1, 2, 3)]


def _subdivide(obj, cuts):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=cuts, use_grid_fill=True)
    bm.to_mesh(obj.data)
    bm.free()


def _leaf(tree, angle, length, width, droop, material):
    """A sepal lying on the cap: a pointed strip from the stem, its tip lifting."""
    steps, verts, faces = 14, [], []
    for i in range(steps + 1):
        t = i / steps
        # Wide near the stem, a long point at the tip, a slight twist.
        half = width * (0.55 + 0.9 * t) * (1 - t) ** 0.9 * 0.5
        half = max(half, 0.002)
        bend = 0.02 * math.sin(t * math.pi) * math.sin(angle * 3)
        for side in (-1, 0, 1):
            radial = 0.03 + t * length
            across = side * half
            x = math.cos(angle) * radial - math.sin(angle) * (across + bend)
            y = math.sin(angle) * radial + math.cos(angle) * (across + bend)
            p = _on_top(tree, x, y, 0.006 + 0.004 * (side == 0))
            # The tips curl up off the skin.
            p.z += droop * t**3
            verts.append(tuple(p))
    for i in range(steps):
        for k in range(2):
            a = i * 3 + k
            faces.append((a, a + 1, a + 4, a + 3))
    top = len(verts)
    # A second skin underneath gives the leaf a little thickness.
    verts += [(x, y, z - 0.006) for x, y, z in verts]
    faces += [tuple(top + i for i in reversed(f)) for f in faces]
    for i in range(steps):
        for a, b in ((i * 3, (i + 1) * 3), (i * 3 + 2, (i + 1) * 3 + 2)):
            faces.append((a, b, top + b, top + a))
    obj = _shape("leaf", verts, faces, material)
    _outward(obj)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def _join(name, objects):
    for obj in bpy.context.selected_objects:
        obj.select_set(False)
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    joined = bpy.context.active_object
    joined.name = name
    joined.data.name = name
    return joined


def build():
    """Adds `tomato-top` and `tomato-dial` to the current (empty) scene."""
    skin = _material("skin", "#c40c09", 0.16, coat=0.6)
    leaf = _material("leaf", "#2f8f4e", 0.22, coat=0.4)
    paint = _material("print", "#fbfbf8", 0.45)

    # ---- The top: cap, calyx, stem and the pointer -------------------------
    n = 64
    cap_phis = [PHI_SEAM * (i / n) ** 0.9 for i in range(1, n + 1)]
    cap = _lathe("cap", cap_phis, "top", lip=(0.03, -0.004))
    cap.data.materials.append(skin)
    tree = _bvh(cap)
    parts = [cap]
    for i in range(5):
        angle = i * math.tau / 5 + 0.45
        parts.append(_leaf(tree, angle, 0.3 + 0.04 * (i % 2), 0.17, 0.05, leaf))
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=0.062, radius2=0.048, depth=0.09,
                                    location=(0, 0, 0.78))
    parts.append(bpy.context.active_object)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=0.049,
                                         location=(0, 0, 0.825))
    stem_tip = bpy.context.active_object
    stem_tip.scale = (1, 1, 0.6)
    parts.append(stem_tip)
    for obj in parts[-2:]:
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        bpy.ops.object.shade_smooth()
        obj.data.materials.append(leaf)
    # The pointer: a white triangle just above the waist, pointing down.
    tip = _surface(PHI_SEAM, 0, "top").z
    pointer = _decal(tree, [([(-0.03, 0.06), (0.03, 0.06), (0, 0.012)], [(0, 1, 2)])],
                     0, tip, paint, "pointer")
    _subdivide(pointer, 3)
    for v in pointer.data.vertices:
        p = _on_side(tree, math.atan2(v.co.x, -v.co.y), v.co.z, 0.0025)
        v.co = p
    parts.append(pointer)
    _join("tomato-top", parts)

    # ---- The dial: the bottom with the minutes -----------------------------
    gap = math.radians(1.2)
    dial_phis = [PHI_SEAM + gap + (math.pi - PHI_SEAM - gap) * (i / 48) for i in range(49)]
    dial_phis[-1] = math.pi - 1e-4
    # Lathe from the bottom up so the rim (the last ring) rolls in at the waist.
    dial = _lathe("dial", list(reversed(dial_phis)), "dial", lip=(0.03, 0.004))
    dial.data.materials.append(skin)
    tree = _bvh(dial)
    waist = _surface(PHI_SEAM + gap, 0, "dial").z
    parts = [dial]
    radius = R * 0.995
    marks = []
    for m in range(60):
        major = m % 5 == 0
        h = 0.04 if major else 0.018
        w = 0.0075 if major else 0.0055
        marks.append(_rect(-m / 60 * math.tau * radius, -0.035 - h, w, h))
    parts.append(_decal(tree, marks, 0, waist, paint, "ticks", radius=radius))
    for m in range(0, 60, 5):
        points, polys = _text(str(m), 0.09)
        theta = -m / 60 * math.tau
        parts.append(_decal(tree, [(points, polys)], theta, waist - 0.135, paint, "label",
                            radius=radius))
    _join("tomato-dial", parts)

    for obj in bpy.data.objects:
        obj.location = (0, 0, 0)
