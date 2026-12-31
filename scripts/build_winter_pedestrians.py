"""
Blender 5.3 东京实穿冬装骨骼人物精雕脚本（4.1 零污染原生 1.0m 骨架版）：
从零构建 100% 纯净 1.0 米世界单位 Z-up 人体骨架（14 根标准骨骼，双臂自然垂落），
编写流畅真实的循环 Walk（迈步/屈膝/反向摆臂/重心起伏）与 Idle（路边等灯呼吸/微抬头看大屏）双动画，
按同一 1.0 米世界坐标精雕 4 套真实东京冬雨夜男女穿搭高模并精准平滑蒙皮！
导出 GLB（export_yup=True）后在 Three.js 中天然 scale=1, rot=0, 身高 1.78m, 脚底 y=0, 面朝 +Z！
"""
import math
import os
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

BASE_DIR = r"c:\Users\hqy\Desktop\反重力工作空间\shibuya-call"
MODEL_DIR = os.path.join(BASE_DIR, "public", "models")


def make_mat(name, color, roughness=0.76, metallic=0.04):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def create_loft_tube(name, sections, mat, cap_bottom=True, cap_top=True, segs=16, subsurf=1):
    """Blender Z-up, 面朝 -Y（这样 export_yup=True 导出到 Three.js 后天然面朝 +Z 前进轴！）"""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    for cx, cy, cz, rx, ry in sections:
        row = []
        for i in range(segs):
            a = (i / segs) * math.pi * 2
            row.append(bm.verts.new((cx + math.cos(a) * rx, cy + math.sin(a) * ry, cz)))
        rings.append(row)
    for r in range(len(rings) - 1):
        r0, r1 = rings[r], rings[r + 1]
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
    if cap_bottom:
        bm.faces.new(rings[0][::-1])
    if cap_top:
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    if subsurf > 0:
        mod = obj.modifiers.new("Subsurf", "SUBSURF")
        mod.levels = subsurf
        mod.render_levels = subsurf
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.modifier_apply(modifier="Subsurf")
        obj.select_set(False)
    return obj


def create_rounded_box(name, size_xyz, pos_xyz, mat, bevel=0.02, rot_xyz=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size_xyz, verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect="EDGES")
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    obj.location = pos_xyz
    obj.rotation_euler = Euler(rot_xyz, "XYZ")
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.select_set(False)
    return obj


def create_ellipsoid(name, radii_xyz, pos_xyz, mat, subdivs=3, rot_xyz=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdivs, radius=1.0)
    bmesh.ops.scale(bm, vec=radii_xyz, verts=bm.verts)
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    obj.location = pos_xyz
    obj.rotation_euler = Euler(rot_xyz, "XYZ")
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.select_set(False)
    return obj


def create_torus_scarf(name, pos_xyz, r_maj, r_min, mat):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    segs_a, segs_b = 20, 10
    rings = []
    for i in range(segs_a):
        a = (i / segs_a) * math.pi * 2
        row = []
        for j in range(segs_b):
            b = (j / segs_b) * math.pi * 2
            rr = r_maj + math.cos(b) * r_min
            zz = math.sin(b) * r_min * 1.15
            row.append(bm.verts.new((pos_xyz[0] + math.cos(a) * rr, pos_xyz[1] + math.sin(a) * rr, pos_xyz[2] + zz)))
        rings.append(row)
    for i in range(segs_a):
        ni = (i + 1) % segs_a
        for j in range(segs_b):
            nj = (j + 1) % segs_b
            bm.faces.new((rings[i][j], rings[ni][j], rings[ni][nj], rings[i][nj]))
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def create_clean_human_armature():
    """
    从零建立 100% 纯净 1.0 米单位 Z-up 人体骨架（面朝 -Y，导出 glTF 后天然面朝 +Z！）。
    双臂自然垂于身体两侧，带完整 Walk（32帧循环）与 Idle（48帧循环）NLA 动作轨道！
    """
    arm_data = bpy.data.armatures.new("HumanRig")
    arm = bpy.data.objects.new("HumanRig", arm_data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")

    eb = arm_data.edit_bones

    def add_bone(name, head, tail, parent_name=None, roll=0.0):
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        b.roll = roll
        if parent_name:
            b.parent = eb[parent_name]
        return b

    # 核心躯干与头部
    add_bone("Hips", (0.0, 0.0, 0.96), (0.0, 0.0, 1.12))
    add_bone("Spine", (0.0, 0.0, 1.12), (0.0, 0.0, 1.32), "Hips")
    add_bone("Chest", (0.0, 0.0, 1.32), (0.0, 0.0, 1.50), "Spine")
    add_bone("Head", (0.0, 0.0, 1.50), (0.0, 0.0, 1.76), "Chest")

    # 左右自然垂落手臂（肩宽 ±0.21m，略微外展防止穿入大衣）
    for side, sfx in [(-1.0, "L"), (1.0, "R")]:
        add_bone(f"UpperArm_{sfx}", (side * 0.21, 0.0, 1.44), (side * 0.23, 0.0, 1.14), "Chest")
        add_bone(f"ForeArm_{sfx}", (side * 0.23, 0.0, 1.14), (side * 0.24, -0.04, 0.84), f"UpperArm_{sfx}")

    # 左右双腿（髋宽 ±0.10m，脚踝 0.11m，脚尖朝 -Y 前进方向！）
    for side, sfx in [(-1.0, "L"), (1.0, "R")]:
        add_bone(f"Thigh_{sfx}", (side * 0.10, 0.0, 0.95), (side * 0.10, 0.0, 0.52), "Hips")
        add_bone(f"Shin_{sfx}", (side * 0.10, 0.0, 0.52), (side * 0.10, 0.0, 0.11), f"Thigh_{sfx}")
        add_bone(f"Foot_{sfx}", (side * 0.10, 0.0, 0.11), (side * 0.10, -0.18, 0.04), f"Shin_{sfx}")

    bpy.ops.object.mode_set(mode="POSE")
    for pb in arm.pose.bones:
        pb.rotation_mode = "XYZ"

    # 确保动画数据容器存在
    arm.animation_data_create()

    def build_action(act_name, frame_count, setter_fn):
        act = bpy.data.actions.new(name=act_name)
        arm.animation_data.action = act
        for f in range(0, frame_count + 1, 2):
            t = (f / frame_count) * math.pi * 2.0
            # 先重置全部骨头变换
            for pb in arm.pose.bones:
                pb.location = (0.0, 0.0, 0.0)
                pb.rotation_euler = (0.0, 0.0, 0.0)
            setter_fn(arm.pose.bones, t)
            for pb in arm.pose.bones:
                pb.keyframe_insert(data_path="rotation_euler", frame=f)
                if pb.name == "Hips":
                    pb.keyframe_insert(data_path="location", frame=f)
        # 推入 NLA 轨道，确保 glTF 一次性完整导出 Walk 与 Idle 两条独立动画！
        track = arm.animation_data.nla_tracks.new()
        track.name = act_name
        strip = track.strips.new(act_name, 0, act)
        strip.action_frame_end = frame_count
        return act

    # 1. 真实自然人类步行循环动画（Walk：不打伞双臂自然摆动）
    def set_walk_pose(pbs, t, holding_umbrella=False):
        pbs["Hips"].location = (0.0, 0.0, abs(math.sin(t)) * 0.024 - 0.012)
        pbs["Hips"].rotation_euler = (0.04, 0.0, math.sin(t) * 0.065)
        pbs["Spine"].rotation_euler = (0.03, 0.0, -math.sin(t) * 0.04)
        pbs["Chest"].rotation_euler = (0.02, 0.0, -math.sin(t) * 0.05)
        pbs["Head"].rotation_euler = (-0.04, 0.0, math.sin(t) * 0.03)

        l_swing = math.sin(t)
        l_knee = max(0.0, math.sin(t - 0.85)) * 0.56
        pbs["Thigh_L"].rotation_euler = (-l_swing * 0.42, 0.0, 0.0)
        pbs["Shin_L"].rotation_euler = (l_knee, 0.0, 0.0)
        pbs["Foot_L"].rotation_euler = (-l_knee * 0.35 + l_swing * 0.14, 0.0, 0.0)

        r_swing = math.sin(t + math.pi)
        r_knee = max(0.0, math.sin(t + math.pi - 0.85)) * 0.56
        pbs["Thigh_R"].rotation_euler = (-r_swing * 0.42, 0.0, 0.0)
        pbs["Shin_R"].rotation_euler = (r_knee, 0.0, 0.0)
        pbs["Foot_R"].rotation_euler = (-r_knee * 0.35 + r_swing * 0.14, 0.0, 0.0)

        # 左臂自然摆动
        pbs["UpperArm_L"].rotation_euler = (l_swing * 0.28, 0.0, -0.05)
        pbs["ForeArm_L"].rotation_euler = (-0.18 - max(0.0, -l_swing) * 0.24, 0.0, 0.0)

        if holding_umbrella:
            # 真正抬起右前臂向前上方稳稳握住雨伞弯钩柄！（彻底告别虚空悬伞！）
            pbs["UpperArm_R"].rotation_euler = (-0.42 + r_swing * 0.04, 0.0, 0.08)
            pbs["ForeArm_R"].rotation_euler = (-1.18 + r_swing * 0.03, 0.0, -0.14)
        else:
            pbs["UpperArm_R"].rotation_euler = (r_swing * 0.28, 0.0, 0.05)
            pbs["ForeArm_R"].rotation_euler = (-0.18 - max(0.0, -r_swing) * 0.24, 0.0, 0.0)

    # 2. 路边等红灯自然站姿（Idle：支持徒手与真正握伞两种站姿！）
    def set_idle_pose(pbs, t, holding_umbrella=False):
        pbs["Hips"].location = (0.0, 0.0, math.sin(t) * 0.006)
        pbs["Chest"].rotation_euler = (math.sin(t) * 0.02, 0.0, 0.0)
        pbs["Head"].rotation_euler = (-0.08 + math.sin(t * 0.5) * 0.05, 0.0, math.sin(t) * 0.12)
        pbs["UpperArm_L"].rotation_euler = (0.04, 0.0, -0.05)
        pbs["ForeArm_L"].rotation_euler = (-0.14, 0.0, 0.0)
        if holding_umbrella:
            pbs["UpperArm_R"].rotation_euler = (-0.40, 0.0, 0.08)
            pbs["ForeArm_R"].rotation_euler = (-1.16, 0.0, -0.14)
        else:
            pbs["UpperArm_R"].rotation_euler = (0.04, 0.0, 0.05)
            pbs["ForeArm_R"].rotation_euler = (-0.14, 0.0, 0.0)

    build_action("Walk", 32, lambda pbs, t: set_walk_pose(pbs, t, False))
    build_action("Idle", 48, lambda pbs, t: set_idle_pose(pbs, t, False))
    build_action("WalkUmbrella", 32, lambda pbs, t: set_walk_pose(pbs, t, True))
    build_action("IdleUmbrella", 48, lambda pbs, t: set_idle_pose(pbs, t, True))

    # 重置姿态到默认站姿后切回 OBJECT 模式
    for pb in arm.pose.bones:
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_euler = (0.0, 0.0, 0.0)
    arm.animation_data.action = None
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def bind_clean_weights(obj, arm, mode="torso", side=0):
    """直接为 1.0 米纯净骨架分配平滑解剖权重，零坐标变换、零缩放扭曲！"""
    obj.vertex_groups.clear()

    def ensure_vg(bname):
        vg = obj.vertex_groups.get(bname)
        if vg is None:
            vg = obj.vertex_groups.new(name=bname)
        return vg

    def smooth_band(val, a, b):
        if b <= a:
            return 1.0 if val >= a else 0.0
        t = max(0.0, min(1.0, (val - a) / (b - a)))
        return t * t * (3.0 - 2.0 * t)

    for v in obj.data.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        wmap = {}

        if mode == "head":
            wmap["Head"] = 1.0
        elif mode == "chest_acc":
            wmap["Chest"] = 1.0
        elif mode == "arm":
            sfx = "L" if side < 0 else "R"
            if z > 1.38:
                t = smooth_band(z, 1.38, 1.48)
                wmap[f"UpperArm_{sfx}"] = 1.0 - t * 0.45
                wmap["Chest"] = t * 0.45
            elif z > 1.08:
                t = smooth_band(z, 1.08, 1.20)
                wmap[f"ForeArm_{sfx}"] = 1.0 - t
                wmap[f"UpperArm_{sfx}"] = t
            else:
                wmap[f"ForeArm_{sfx}"] = 1.0
        elif mode == "leg":
            sfx = "L" if side < 0 else "R"
            if z > 0.90:
                t = smooth_band(z, 0.90, 0.99)
                wmap[f"Thigh_{sfx}"] = 1.0 - t * 0.45
                wmap["Hips"] = t * 0.45
            elif z > 0.46:
                t = smooth_band(z, 0.46, 0.58)
                wmap[f"Shin_{sfx}"] = 1.0 - t
                wmap[f"Thigh_{sfx}"] = t
            elif z > 0.08:
                t = smooth_band(z, 0.08, 0.16)
                wmap[f"Foot_{sfx}"] = 1.0 - t
                wmap[f"Shin_{sfx}"] = t
            else:
                wmap[f"Foot_{sfx}"] = 1.0
        elif mode == "torso":
            # 风衣/大衣下摆（z < 0.95）按左右 X 柔和跟随双腿迈步自然摆动！
            if z < 0.95:
                leg_inf = (1.0 - smooth_band(z, 0.58, 0.95)) * 0.62
                wmap["Hips"] = 1.0 - leg_inf
                r_rat = smooth_band(x, -0.06, 0.06)
                if r_rat > 0.01:
                    wmap["Thigh_R"] = leg_inf * r_rat
                if 1.0 - r_rat > 0.01:
                    wmap["Thigh_L"] = leg_inf * (1.0 - r_rat)
            elif z < 1.16:
                t = smooth_band(z, 1.00, 1.16)
                wmap["Hips"] = 1.0 - t
                wmap["Spine"] = t
            elif z < 1.36:
                t = smooth_band(z, 1.16, 1.36)
                wmap["Spine"] = 1.0 - t
                wmap["Chest"] = t
            else:
                t = smooth_band(z, 1.46, 1.54)
                wmap["Chest"] = 1.0 - t * 0.35
                wmap["Head"] = t * 0.35

        tot = sum(wmap.values())
        if tot > 0:
            for bn, w in wmap.items():
                if w > 0.001:
                    ensure_vg(bn).add([v.index], w / tot, "REPLACE")

    obj.parent = arm
    obj.matrix_parent_inverse = Matrix.Identity(4)
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm


def build_variant(style: str, out_filename: str):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    arm = create_clean_human_armature()

    coat_mat = make_mat("OutfitCoat", (0.76, 0.74, 0.72), roughness=0.82, metallic=0.03)
    pants_mat = make_mat("OutfitPants", (0.20, 0.22, 0.26), roughness=0.84, metallic=0.02)
    shoe_mat = make_mat("OutfitShoes", (0.09, 0.10, 0.12), roughness=0.55, metallic=0.06)
    skin_mat = make_mat("NaturalSkin", (0.76, 0.58, 0.47), roughness=0.66, metallic=0.02)
    brow_mat = make_mat("FaceFeature", (0.08, 0.06, 0.055), roughness=0.72, metallic=0.02)
    hair_mat = make_mat("TokyoHair", (0.045, 0.032, 0.028), roughness=0.62, metallic=0.06)
    accent_mat = make_mat("OutfitAccent", (0.30, 0.24, 0.22), roughness=0.88, metallic=0.02)
    bag_mat = make_mat("TokyoBag", (0.07, 0.08, 0.10), roughness=0.58, metallic=0.12)
    mask_mat = make_mat("WhiteMask", (0.82, 0.85, 0.90), roughness=0.76, metallic=0.01)

    is_female = style in ("trench_f", "coat_f")
    is_long_coat = style in ("trench_f", "coat_f")

    # 1. 颈部、头部 + 立体五官微雕（鼻梁、眉弓、双耳、眼窝，彻底告别光滑纯白球脸！）
    neck = create_loft_tube("Neck", [(0, 0, 1.46, 0.052, 0.052), (0, 0, 1.56, 0.046, 0.048)], skin_mat, segs=12, subsurf=1)
    bind_clean_weights(neck, arm, "head")

    head_r = (0.084, 0.095, 0.110) if is_female else (0.090, 0.100, 0.114)
    head = create_ellipsoid("Head", head_r, (0, -0.008, 1.645), skin_mat, subdivs=3)
    bind_clean_weights(head, arm, "head")
    # 立体鼻梁 + 眉眼与双耳（面朝 -Y）
    nose = create_ellipsoid("Nose", (0.013, 0.020, 0.022), (0, -0.098, 1.635), skin_mat, subdivs=2)
    bind_clean_weights(nose, arm, "head")
    for ex in [-0.032, 0.032]:
        eye = create_ellipsoid(f"Eye_{ex}", (0.012, 0.008, 0.007), (ex, -0.092, 1.656), brow_mat, subdivs=1)
        bind_clean_weights(eye, arm, "head")
        brow = create_rounded_box(f"Brow_{ex}", (0.028, 0.008, 0.006), (ex, -0.094, 1.672), brow_mat, bevel=0.002)
        bind_clean_weights(brow, arm, "head")
    for ex in [-head_r[0] * 0.98, head_r[0] * 0.98]:
        ear = create_ellipsoid(f"Ear_{ex}", (0.014, 0.020, 0.028), (ex, -0.005, 1.642), skin_mat, subdivs=2)
        bind_clean_weights(ear, arm, "head")

    if style == "trench_f":
        # 柔顺披肩长发（后脑位于 +Y，垂落至背肩）
        h_top = create_ellipsoid("HairCrown", (0.096, 0.110, 0.110), (0, 0.012, 1.665), hair_mat, subdivs=3)
        bind_clean_weights(h_top, arm, "head")
        h_back = create_loft_tube(
            "HairLongBack",
            [(0, 0.068, 1.38, 0.115, 0.046), (0, 0.072, 1.50, 0.110, 0.054), (0, 0.052, 1.64, 0.098, 0.068)],
            hair_mat, segs=14, subsurf=1,
        )
        bind_clean_weights(h_back, arm, "head")
    elif style == "coat_f":
        # 中长波波头 + 日系贝雷帽 + 白色日常口罩（脸在前 -Y）
        h_bob = create_loft_tube(
            "HairBob",
            [(0, 0.025, 1.49, 0.112, 0.088), (0, 0.018, 1.61, 0.106, 0.100), (0, 0.010, 1.71, 0.092, 0.094)],
            hair_mat, segs=14, subsurf=1,
        )
        bind_clean_weights(h_bob, arm, "head")
        beret = create_ellipsoid("BeretHat", (0.114, 0.120, 0.046), (0.015, 0.018, 1.745), accent_mat, subdivs=3, rot_xyz=(0.18, 0.16, 0))
        bind_clean_weights(beret, arm, "head")
        mask = create_ellipsoid("FaceMask", (0.070, 0.056, 0.045), (0, -0.068, 1.595), mask_mat, subdivs=2)
        bind_clean_weights(mask, arm, "head")
    elif style == "hoodie_m":
        h_m = create_ellipsoid("HairShort", (0.096, 0.106, 0.092), (0, 0.012, 1.668), hair_mat, subdivs=3)
        bind_clean_weights(h_m, arm, "head")
        beanie = create_loft_tube(
            "KnitBeanie",
            [(0, 0.008, 1.67, 0.100, 0.110), (0, 0.012, 1.74, 0.094, 0.102), (0, 0.016, 1.80, 0.050, 0.054)],
            accent_mat, segs=16, subsurf=1,
        )
        bind_clean_weights(beanie, arm, "head")
    else:
        h_m = create_ellipsoid("HairClean", (0.098, 0.110, 0.100), (0, 0.010, 1.672), hair_mat, subdivs=3)
        bind_clean_weights(h_m, arm, "head")

    # 2. 东京实穿冬装躯干（过膝风衣 / 毛呢大衣 / 宽松连帽卫衣 / 羽绒夹克）
    if is_long_coat:
        ws = 0.94 if style == "trench_f" else 1.02
        torso_sec = [
            (0, 0.0, 0.56, 0.238 * ws, 0.160 * ws),
            (0, 0.0, 0.78, 0.208 * ws, 0.142 * ws),
            (0, 0.0, 0.98, 0.180 * ws, 0.126 * ws),
            (0, 0.0, 1.18, 0.166 * ws, 0.116 * ws),
            (0, 0.0, 1.34, 0.184 * ws, 0.124 * ws),
            (0, 0.0, 1.46, 0.198 * ws, 0.120 * ws),
            (0, 0.0, 1.51, 0.118 * ws, 0.092 * ws),
        ]
    elif style == "hoodie_m":
        torso_sec = [
            (0, 0.0, 0.90, 0.202, 0.136),
            (0, 0.0, 1.06, 0.212, 0.144),
            (0, 0.0, 1.24, 0.210, 0.142),
            (0, 0.0, 1.38, 0.220, 0.144),
            (0, 0.0, 1.48, 0.212, 0.130),
            (0, 0.0, 1.52, 0.120, 0.094),
        ]
    else:
        torso_sec = [
            (0, 0.0, 0.92, 0.196, 0.136),
            (0, 0.0, 1.08, 0.220, 0.152),
            (0, 0.0, 1.26, 0.224, 0.154),
            (0, 0.0, 1.40, 0.228, 0.150),
            (0, 0.0, 1.49, 0.214, 0.132),
            (0, 0.0, 1.53, 0.118, 0.096),
        ]

    torso = create_loft_tube("CoatTorso", torso_sec, coat_mat, segs=18, subsurf=1)
    bind_clean_weights(torso, arm, "torso")

    # 冬日配饰（背部位于 +Y！）
    if style in ("trench_f", "jacket_m"):
        scarf = create_torus_scarf("WinterScarf", (0, 0.0, 1.515), 0.106, 0.036, accent_mat)
        bind_clean_weights(scarf, arm, "chest_acc")
    if style == "hoodie_m":
        hood = create_ellipsoid("HoodieHood", (0.126, 0.082, 0.074), (0, 0.128, 1.465), coat_mat, subdivs=2, rot_xyz=(-0.35, 0, 0))
        bind_clean_weights(hood, arm, "chest_acc")
    if style == "jacket_m":
        bp = create_rounded_box("Backpack", (0.28, 0.14, 0.38), (0, 0.195, 1.26), bag_mat, bevel=0.036)
        bind_clean_weights(bp, arm, "chest_acc")
        bp_pkt = create_rounded_box("BackpackPocket", (0.22, 0.05, 0.16), (0, 0.265, 1.17), accent_mat, bevel=0.016)
        bind_clean_weights(bp_pkt, arm, "chest_acc")
    if style == "trench_f":
        cbag = create_rounded_box("CrossbodyBag", (0.07, 0.18, 0.14), (0.20, -0.02, 0.98), bag_mat, bevel=0.022)
        bind_clean_weights(cbag, arm, "torso")

    # 3. 自然垂落的长袖手臂与手掌（精准沿 UpperArm/ForeArm 垂直向下放样！）
    sr = 0.064 if is_female else 0.074
    for side, sfx in [(-1.0, "L"), (1.0, "R")]:
        arm_sec = [
            (side * 0.24, -0.03, 0.89, sr * 0.78, sr * 0.78),
            (side * 0.23, -0.01, 1.14, sr * 0.92, sr * 0.92),
            (side * 0.215, 0.0, 1.34, sr * 1.02, sr * 1.02),
            (side * 0.19, 0.0, 1.46, sr * 1.12, sr * 1.12),
        ]
        sleeve = create_loft_tube(f"Sleeve_{sfx}", arm_sec, coat_mat, segs=12, subsurf=1)
        bind_clean_weights(sleeve, arm, "arm", side=side)
        hand = create_ellipsoid(f"Hand_{sfx}", (0.036, 0.044, 0.062), (side * 0.24, -0.035, 0.835), skin_mat, subdivs=2)
        bind_clean_weights(hand, arm, "arm", side=side)

    # 4. 宽松直筒秋冬长裤与靴子/运动鞋（脚尖朝 -Y 前进方向！）
    lr = 0.070 if is_female else 0.082
    for side, sfx in [(-1.0, "L"), (1.0, "R")]:
        lx = side * 0.10
        leg_sec = [
            (lx, 0.0, 0.11, lr * 0.76, lr * 0.78),
            (lx, 0.0, 0.34, lr * 0.84, lr * 0.86),
            (lx, 0.0, 0.54, lr * 0.94, lr * 0.96),
            (lx, 0.0, 0.78, lr * 1.05, lr * 1.08),
            (lx, 0.0, 0.98, lr * 1.10, lr * 1.12),
        ]
        leg = create_loft_tube(f"PantsLeg_{sfx}", leg_sec, pants_mat, segs=14, subsurf=1)
        bind_clean_weights(leg, arm, "leg", side=side)
        shoe = create_rounded_box(f"Shoe_{sfx}", (0.096, 0.235, 0.095), (lx, -0.055, 0.048), shoe_mat, bevel=0.028)
        bind_clean_weights(shoe, arm, "leg", side=side)

    # 合并为单一多材质 SkinnedMesh（1 DrawCall，极速 60fps！）
    mesh_objs = [o for o in bpy.data.objects if o.type == "MESH"]
    if len(mesh_objs) > 1:
        bpy.ops.object.select_all(action="DESELECT")
        for mo in mesh_objs:
            mo.select_set(True)
        bpy.context.view_layer.objects.active = mesh_objs[0]
        bpy.ops.object.join()

    out_path = os.path.join(MODEL_DIR, out_filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_animations=True,
        export_nla_strips=True,
        export_skins=True,
    )
    print(f"EXPORTED_CLEAN_WINTER: {out_path} ({os.path.getsize(out_path)} bytes)")


if __name__ == "__main__":
    build_variant("trench_f", "winter_trench_f.glb")
    build_variant("hoodie_m", "winter_hoodie_m.glb")
    build_variant("jacket_m", "winter_jacket_m.glb")
    build_variant("coat_f", "winter_coat_f.glb")
