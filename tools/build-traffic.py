"""Build a Y-up library of welded body and glass parts. See ASSETS.md."""
from math import cos, radians, sin
import os
from pathlib import Path
import subprocess
import sys
import tempfile

import bmesh
import bpy
from mathutils import Vector

here = Path(__file__).resolve().parent
scenario = Path(os.environ["SCENARIO_BLENDER"])
for name in ("expert", "hard-surface", "export"):
    sys.path.insert(0, str(scenario / ("scenario-blender-" + name) / "scripts"))
import bx_audit
import bx_export
import bx_hardsurface


def condition(obj):
    # Sculta splits vertices at creases. Reconnect them for simplification and
    # freeze a fresh split-normal field on the result at each detail level.
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-6)
    bm.normal_update()
    if any(not e.is_manifold for e in bm.edges):
        raise ValueError(f"{obj.name}: open or non-manifold")
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        e.smooth = e.calc_face_angle() < radians(34)
    mesh = bpy.data.meshes.new("welded")
    bm.to_mesh(mesh)
    bm.free()
    old = obj.data
    obj.data = mesh
    bpy.data.meshes.remove(old)
    mesh.name = obj.name
    bpy.context.view_layer.update()
    report = bx_audit.deliverable([obj], "game")
    if not report["pass"]:
        raise ValueError(report["errors"])
    audit = bx_hardsurface.shading_audit(obj, cutters=False, slivers=False)
    if not audit["scale_applied"] or audit["eval_non_manifold_edges"] or audit["stack_problems"]:
        raise ValueError(audit)
    return audit["eval_tris"]


def reduce_mesh(obj, work, budget):
    # OBJ keeps Blender's native Z-up axes and metric coordinates through QEM.
    source, dest = work / "source.obj", work / "reduced.obj"
    with source.open("w") as out:
        for v in obj.data.vertices:
            print("v", *v.co, file=out)
        for face in obj.data.polygons:
            print("f", *(i + 1 for i in face.vertices), file=out)
    script = (f"weld(eps=0.000001) | fix_normals() | decimate(tris={budget})\n"
              f"assert watertight\nassert tris <= {budget}\n")
    subprocess.run(["hullyeah", "eval", "--strict", "--load", source, "--obj", dest],
                   input=script, text=True, check=True)
    lines = [s.split() for s in dest.read_text().splitlines() if s.strip()]
    vertices = [tuple(map(float, s[1:4])) for s in lines if s[0] == "v"]
    faces = [tuple(int(x.split("/")[0]) - 1 for x in s[1:]) for s in lines if s[0] == "f"]
    mesh = bpy.data.meshes.new("low")
    mesh.from_pydata(vertices, [], faces)
    low = bpy.data.objects.new(obj.name + "Low", mesh)
    bpy.context.collection.objects.link(low)
    return low


def support_error(a, b):
    # Compare projected outlines in front, side and plan views every five degrees.
    def extent(o, direction):
        return max(v.co.dot(direction) for v in o.data.vertices)
    worst = 0
    for axis in range(3):
        for deg in range(0, 360, 5):
            d = Vector((0, 0, 0))
            d[axis] = cos(radians(deg))
            d[(axis + 1) % 3] = sin(radians(deg))
            worst = max(worst, abs(extent(a, d) - extent(b, d)))
    return worst


def build(work):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    src = work / "body.glb"
    subprocess.run(["sculta", "eval", "--strict", "--scene", "--out", src,
                    here / "traffic.sculta"], check=True)
    bpy.ops.import_scene.gltf(filepath=str(src))
    objects = []
    for body in sorted(bpy.context.scene.objects, key=lambda o: o.name):
        high_tris = condition(body)
        low = reduce_mesh(body, work, 60 if body.name.endswith("Cab") else 160)
        low_tris = condition(low)
        error = support_error(body, low)
        print(f"{body.name}: {high_tris} -> {low_tris} triangles, max outline drift {error:.4f} m")
        if error > 0.05 or low_tris * 3 > high_tris:
            raise ValueError(f"{body.name} outside LOD budget")
        objects.extend([body, low])
    # The in-game reader takes raw indexed primitives, with paint supplied by the shader.
    path = str(work / "traffic.glb")
    bx_export.export(path, "gltf", objects, export_materials="NONE", export_texcoords=False)
    check = bx_export.round_trip(path, objects, "gltf")
    if not check["pass"]:
        raise ValueError(check["diffs"])
    print("Blender round trip OK", len(objects), "parts")
    folder = here.parent / "dist"
    (folder if folder.is_dir() else here.parent).joinpath("traffic.glb").write_bytes(Path(path).read_bytes())


with tempfile.TemporaryDirectory() as directory:
    build(Path(directory))
