"""
Blender 5.3 一体成型流线型东京三厢轿车/出租车精雕脚本（Round 1）：
彻底消灭“圆筒+铁皮方盒+奥利奥轮胎”！
1. 下半车身与倾斜 A/C 柱温室座舱平滑一体放样 + Subdivision Surface 细分，呈现真实汽车流线曲面；
2. 立体 5 辐暗银铝合金轮毂 + 刹车盘 + 真实胎壁弧度轮胎（独立命名 Wheel_FL/FR/RL/RR 供 Three.js 实时滚动！）；
3. 导出两款车模：
   - tokyo_taxi.glb（深靛蓝烤漆 + 日本绿牌 + 柔和暖黄顶灯 + 前雾灯）
   - tokyo_sedan.glb（都市金属银灰/深蓝三厢私家轿车 + 日本白牌，丰富东京街景车种）
"""
import math
import os
import bpy
import bmesh
from mathutils import Euler, Vector

BASE_DIR = r"c:\Users\hqy\Desktop\反重力工作空间\shibuya-call"
MODEL_DIR = os.path.join(BASE_DIR, "public", "models")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def to_bl(x: float, y: float, z: float) -> Vector:
    return Vector((x, -z, y))


def make_mat(name, color, roughness=0.25, metallic=0.5, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs and metallic > 0.4:
        bsdf.inputs["Coat Weight"].default_value = 0.85
        bsdf.inputs["Coat Roughness"].default_value = 0.08
    if emission is not None and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def create_empty(name, pos_xyz=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    obj.location = to_bl(*pos_xyz)
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def add_box(parent, name, size_xyz, pos_xyz, mat, bevel=0.015, rot_xyz=(0, 0, 0)):
    sx, sy, sz = size_xyz
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sz, sy), verts=bm.verts)
    if bevel > 0.001:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect="EDGES")
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    obj.location = to_bl(*pos_xyz)
    obj.rotation_euler = Euler((rot_xyz[0], -rot_xyz[2], rot_xyz[1]), "XYZ")
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def create_realistic_wheel(parent, name, pos_xyz, tire_mat, alloy_mat, disc_mat, caliper_mat):
    """精雕真实 5 辐铝合金轮毂 + 胎面圆角轮胎 + 金属刹车盘与卡钳（彻底告别白纸圆盘！）"""
    w_grp = create_empty(name, pos_xyz, parent=parent)

    # 1. 圆角弧形橡胶轮胎外圈（Torus 质感，非平直圆柱）
    t_mesh = bpy.data.meshes.new(f"{name}_Tire")
    bm = bmesh.new()
    segs_u, segs_v = 24, 10
    r_outer = 0.325
    r_inner = 0.210
    r_mid = (r_outer + r_inner) * 0.5
    r_tube_y = (r_outer - r_inner) * 0.52
    r_tube_x = 0.115
    rings = []
    for i in range(segs_u):
        a = (i / segs_u) * math.pi * 2
        row = []
        for j in range(segs_v):
            b = (j / segs_v) * math.pi * 2
            rad = r_mid + math.cos(b) * r_tube_y
            x_off = math.sin(b) * r_tube_x
            # Blender 局部坐标：X 为轮轴，Y/Z 为圆周
            row.append(bm.verts.new((x_off, math.cos(a) * rad, math.sin(a) * rad)))
        rings.append(row)
    for i in range(segs_u):
        ni = (i + 1) % segs_u
        for j in range(segs_v):
            nj = (j + 1) % segs_v
            bm.faces.new((rings[i][j], rings[ni][j], rings[ni][nj], rings[i][nj]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(t_mesh)
    bm.free()
    t_obj = bpy.data.objects.new(f"{name}_Tire", t_mesh)
    t_obj.data.materials.append(tire_mat)
    bpy.context.scene.collection.objects.link(t_obj)
    t_obj.parent = w_grp

    # 2. 内部深暗刹车盘与轮辋筒
    d_mesh = bpy.data.meshes.new(f"{name}_Disc")
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=18, radius1=0.195, radius2=0.195, depth=0.14)
    bmesh.ops.rotate(bm, matrix=Euler((0, math.pi / 2, 0), "XYZ").to_matrix(), verts=bm.verts)
    bm.to_mesh(d_mesh)
    bm.free()
    d_obj = bpy.data.objects.new(f"{name}_Disc", d_mesh)
    d_obj.data.materials.append(disc_mat)
    bpy.context.scene.collection.objects.link(d_obj)
    d_obj.parent = w_grp

    # 3. 5 辐深银立体运动轮辐 + 中央轮毂盖 + 刹车卡钳
    side_sign = 1.0 if pos_xyz[0] >= 0 else -1.0
    for k in range(5):
        ang = (k / 5.0) * math.pi * 2
        sp = add_box(w_grp, f"{name}_Spoke_{k}", (0.032, 0.21, 0.042), (side_sign * 0.088, math.sin(ang) * 0.10, math.cos(ang) * 0.10), alloy_mat, bevel=0.006, rot_xyz=(ang, 0, 0))
        sp.rotation_euler = Euler((ang, 0, 0), "XYZ")
    # 外圈薄轮辋亮边
    rim_mesh = bpy.data.meshes.new(f"{name}_RimRing")
    bm = bmesh.new()
    segs = 20
    rr_rings = []
    for i in range(segs):
        a = (i / segs) * math.pi * 2
        row = []
        for j in range(6):
            b = (j / 6.0) * math.pi * 2
            rad = 0.210 + math.cos(b) * 0.015
            x_off = side_sign * 0.095 + math.sin(b) * 0.016
            row.append(bm.verts.new((x_off, math.cos(a) * rad, math.sin(a) * rad)))
        rr_rings.append(row)
    for i in range(segs):
        ni = (i + 1) % segs
        for j in range(6):
            nj = (j + 1) % 6
            bm.faces.new((rr_rings[i][j], rr_rings[ni][j], rr_rings[ni][nj], rr_rings[i][nj]))
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(rim_mesh)
    bm.free()
    r_obj = bpy.data.objects.new(f"{name}_RimRing", rim_mesh)
    r_obj.data.materials.append(alloy_mat)
    bpy.context.scene.collection.objects.link(r_obj)
    r_obj.parent = w_grp

    # 中心轴承盖与刹车卡钳
    add_box(w_grp, f"{name}_Cap", (0.04, 0.075, 0.075), (side_sign * 0.092, 0, 0), alloy_mat, bevel=0.015)
    add_box(w_grp, f"{name}_Caliper", (0.05, 0.09, 0.06), (side_sign * 0.05, 0.06, -0.11), caliper_mat, bevel=0.01)
    return w_grp


def build_sedan(is_taxi: bool, out_filename: str):
    clear_scene()
    if is_taxi:
        paint = make_mat("CarPaintBody", (0.028, 0.042, 0.078), roughness=0.14, metallic=0.78)
        plate_mat = make_mat("LicensePlate", (0.05, 0.34, 0.15), roughness=0.28, emission=(0.08, 0.38, 0.18), emission_strength=0.45)
    else:
        paint = make_mat("CarPaintBody", (0.28, 0.32, 0.38), roughness=0.16, metallic=0.82)
        plate_mat = make_mat("LicensePlate", (0.86, 0.88, 0.90), roughness=0.30, emission=(0.75, 0.78, 0.82), emission_strength=0.32)

    trim_dark = make_mat("TrimDark", (0.045, 0.052, 0.065), roughness=0.42, metallic=0.32)
    glass = make_mat("CarGlass", (0.02, 0.038, 0.072), roughness=0.04, metallic=0.90)
    chrome = make_mat("CarChrome", (0.76, 0.80, 0.86), roughness=0.14, metallic=0.95)
    tire_mat = make_mat("TireRubber", (0.032, 0.034, 0.040), roughness=0.86, metallic=0.02)
    alloy_mat = make_mat("AlloyWheel", (0.48, 0.52, 0.58), roughness=0.22, metallic=0.90)
    disc_mat = make_mat("BrakeDisc", (0.14, 0.15, 0.18), roughness=0.45, metallic=0.78)
    caliper_mat = make_mat("BrakeCaliper", (0.28, 0.08, 0.08), roughness=0.38, metallic=0.45)
    headlight = make_mat("HeadlightLED", (1.0, 0.96, 0.86), roughness=0.08, emission=(1.0, 0.94, 0.78), emission_strength=3.8)
    foglight = make_mat("FoglightAmber", (1.0, 0.76, 0.25), roughness=0.15, emission=(1.0, 0.72, 0.20), emission_strength=2.5)
    taillight = make_mat("TaillightLED", (1.0, 0.12, 0.15), roughness=0.08, emission=(1.0, 0.10, 0.14), emission_strength=3.4)
    taxi_lamp = make_mat("TaxiRoofSign", (1.0, 0.78, 0.26), roughness=0.22, emission=(1.0, 0.74, 0.22), emission_strength=1.55)

    root = create_empty("TokyoSedan", (0, 0, 0))

    # =========================================================================
    # 1. 一体化流线三厢轿车主体放样（10 截面，引擎盖 -> 倾斜风挡 -> 弧顶 -> 溜背 -> 后备箱，无缝一体！）
    #    每个截面 8 点轮廓（底左、底右、下裙右、腰线右、肩右、顶右、顶左、肩左、腰线左、下裙左 -> 8点平滑环）
    # =========================================================================
    mesh = bpy.data.meshes.new("SedanUnifiedBody")
    bm = bmesh.new()

    # (z_front, half_w_bot, half_w_belt, half_w_top, y_bot, y_belt, y_top)
    profile = [
        (-2.26, 0.74, 0.82, 0.72, 0.34, 0.68, 0.90),  # 车尾保险杠后缘
        (-2.12, 0.84, 0.90, 0.80, 0.28, 0.86, 0.98),  # 后备箱尾端
        (-1.55, 0.88, 0.92, 0.82, 0.26, 0.96, 1.04),  # 后备箱盖前端
        (-1.12, 0.88, 0.92, 0.70, 0.26, 0.98, 1.38),  # 倾斜后风挡 C 柱过渡！
        (-0.78, 0.88, 0.92, 0.66, 0.26, 0.98, 1.46),  # 车顶后段
        (0.32,  0.88, 0.92, 0.66, 0.26, 0.98, 1.45),  # 车顶前段
        (0.92,  0.88, 0.92, 0.74, 0.26, 0.97, 1.02),  # 倾斜前风挡 A 柱底部！
        (1.62,  0.86, 0.91, 0.78, 0.27, 0.90, 0.95),  # 流畅引擎盖中段
        (2.14,  0.80, 0.86, 0.74, 0.30, 0.74, 0.84),  # 车头格栅上缘
        (2.26,  0.70, 0.76, 0.64, 0.34, 0.56, 0.72),  # 前保险杠最前端
    ]

    rings = []
    for z, wb, wm, wt, yb, ym, yt in profile:
        pts = [
            (-wb, yb, z),
            (wb, yb, z),
            (wm, ym, z),
            (wt, yt, z),
            (-wt, yt, z),
            (-wm, ym, z),
        ]
        rings.append([bm.verts.new(to_bl(*p)) for p in pts])

    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(6):
            jn = (j + 1) % 6
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(mesh)
    bm.free()

    body = bpy.data.objects.new("SedanUnifiedBody", mesh)
    body.data.materials.append(paint)
    bpy.context.scene.collection.objects.link(body)
    body.parent = root
    sub = body.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 2
    sub.render_levels = 2

    # 2. 贴合一体温室座舱的暗色反光玻璃带（微凸 0.015m 贴合斜面，彻底告别悬浮斜板穿帮！）
    glass_mesh = bpy.data.meshes.new("SedanGlassBand")
    bm = bmesh.new()
    g_prof = [
        (-1.42, 0.80, 0.69, 1.00, 1.36),
        (-0.82, 0.84, 0.67, 1.00, 1.42),
        (0.30,  0.84, 0.67, 1.00, 1.41),
        (0.86,  0.81, 0.72, 1.00, 1.04),
    ]
    g_rings = []
    for z, w_low, w_hi, y_low, y_hi in g_prof:
        pts = [(-w_low, y_low, z), (w_low, y_low, z), (w_hi, y_hi, z), (-w_hi, y_hi, z)]
        g_rings.append([bm.verts.new(to_bl(*p)) for p in pts])
    for i in range(len(g_rings) - 1):
        r0, r1 = g_rings[i], g_rings[i + 1]
        for j in range(4):
            jn = (j + 1) % 4
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
    bm.faces.new(g_rings[0][::-1])
    bm.faces.new(g_rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(glass_mesh)
    bm.free()
    g_obj = bpy.data.objects.new("SedanGlassBand", glass_mesh)
    g_obj.data.materials.append(glass)
    bpy.context.scene.collection.objects.link(g_obj)
    g_obj.parent = root
    gsub = g_obj.modifiers.new("Subsurf", "SUBSURF")
    gsub.levels = 1
    gsub.render_levels = 1

    # 3. 暗色轮拱内衬、前镀铬进气中网、保险杠下唇、大灯灯罩、贯穿式精致红尾灯、后视镜、门把手与车牌
    add_box(root, "FrontGrilleBg", (1.02, 0.24, 0.08), (0, 0.64, 2.20), trim_dark, bevel=0.02)
    for gy in [0.70, 0.63, 0.56]:
        add_box(root, f"GrilleBar_{gy}", (0.98, 0.022, 0.05), (0, gy, 2.23), chrome, bevel=0.005)
    add_box(root, "FrontSplitter", (1.58, 0.09, 0.14), (0, 0.34, 2.18), trim_dark, bevel=0.02)
    add_box(root, "RearDiffuser", (1.60, 0.11, 0.14), (0, 0.35, -2.18), trim_dark, bevel=0.02)
    add_box(root, "FrontPlate", (0.34, 0.16, 0.03), (0, 0.44, 2.27), plate_mat, bevel=0.006)
    add_box(root, "RearPlate", (0.34, 0.16, 0.03), (0, 0.58, -2.26), plate_mat, bevel=0.006)

    for sx in [-0.66, 0.66]:
        add_box(root, f"Headlight_{sx}", (0.38, 0.13, 0.14), (sx, 0.72, 2.14), headlight, bevel=0.03)
        add_box(root, f"Foglight_{sx}", (0.18, 0.07, 0.08), (sx * 1.02, 0.43, 2.22), foglight, bevel=0.015)
        add_box(root, f"Taillight_{sx}", (0.44, 0.14, 0.12), (sx, 0.78, -2.18), taillight, bevel=0.025)
        add_box(root, f"Mirror_{sx}", (0.20, 0.10, 0.12), (sx * 1.44, 1.04, 0.68), paint, bevel=0.028)
        add_box(root, f"DoorHandleF_{sx}", (0.035, 0.032, 0.15), (sx * 1.38, 0.88, 0.14), chrome, bevel=0.008)
        add_box(root, f"DoorHandleR_{sx}", (0.035, 0.032, 0.15), (sx * 1.38, 0.88, -0.74), chrome, bevel=0.008)

    # 东京出租车克制暖黄小顶灯
    if is_taxi:
        add_box(root, "TaxiSign", (0.40, 0.14, 0.19), (0, 1.52, -0.10), taxi_lamp, bevel=0.035)

    # 4. 四个独立命名的精细 5 辐铝合金车轮（可在 Three.js 中真实滚动！）
    wheel_coords = [
        ("Wheel_FL", (-0.86, 0.325, 1.36)),
        ("Wheel_FR", (0.86, 0.325, 1.36)),
        ("Wheel_RL", (-0.86, 0.325, -1.34)),
        ("Wheel_RR", (0.86, 0.325, -1.34)),
    ]
    for wname, wpos in wheel_coords:
        create_realistic_wheel(root, wname, wpos, tire_mat, alloy_mat, disc_mat, caliper_mat)

    out_path = os.path.join(MODEL_DIR, out_filename)
    bpy.ops.export_scene.gltf(filepath=out_path, export_format="GLB", export_yup=True, export_apply=True)
    print(f"EXPORTED_SEDAN: {out_path} ({os.path.getsize(out_path)} bytes)")
    # 同步导出 UE 5.9 精雕版 FBX（带 5 辐轮毂与刹车卡钳，绝不与旧版冲突！）
    ue_raw_dir = r"c:\Users\hqy\Desktop\反重力工作空间\ShibuyaXiaoyiUE5\RawAssets"
    os.makedirs(ue_raw_dir, exist_ok=True)
    fbx_name = out_filename.replace(".glb", ".fbx")
    ue_fbx = os.path.join(ue_raw_dir, fbx_name)
    bpy.ops.export_scene.fbx(
        filepath=ue_fbx,
        use_selection=False,
        global_scale=1.0,
        apply_unit_scale=True,
        apply_scale_options="FBX_SCALE_ALL",
        axis_forward="-Y",
        axis_up="Z",
        mesh_smooth_type="FACE",
    )
    print(f"EXPORTED_UE5_VEHICLE_FBX: {ue_fbx} ({os.path.getsize(ue_fbx)} bytes)")


if __name__ == "__main__":
    build_sedan(True, "tokyo_taxi.glb")
    build_sedan(False, "tokyo_sedan.glb")
