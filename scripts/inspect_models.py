import os
import bpy
from mathutils import Vector

MODEL_DIR = r"c:\Users\hqy\Desktop\反重力工作空间\shibuya-call\public\models"
TARGETS = ["person_michelle.glb", "person_cesium.glb", "person_soldier.glb", "car_ferrari.glb"]

for fname in TARGETS:
    path = os.path.join(MODEL_DIR, fname)
    if not os.path.exists(path):
        continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    bpy.context.view_layer.update()

    mins = Vector((1e9, 1e9, 1e9))
    maxs = Vector((-1e9, -1e9, -1e9))
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    for o in meshes:
        for c in o.bound_box:
            wc = o.matrix_world @ Vector(c)
            mins.x = min(mins.x, wc.x); mins.y = min(mins.y, wc.y); mins.z = min(mins.z, wc.z)
            maxs.x = max(maxs.x, wc.x); maxs.y = max(maxs.y, wc.y); maxs.z = max(maxs.z, wc.z)
    size = maxs - mins
    actions = [a.name for a in bpy.data.actions]
    print(f"MODEL={fname} | meshes={len(meshes)} | size_XYZ=({size.x:.2f},{size.y:.2f},{size.z:.2f}) | minZ={mins.z:.2f} | actions={actions}")
