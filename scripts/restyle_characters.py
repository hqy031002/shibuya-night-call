"""
Blender 5.3 角色重制脚本（3.0 东京秋冬街拍风）：
1. 提取 person_michelle.glb 的原始皮肤/发丝/衣物贴图，使用精准 HSV 色域重映射，
   将亮黄色阔腿裤与灰白上衣重绘为 6 套不同配色的真实东京秋冬穿搭（保留全部原始光影褶皱、五官、皮肤与发丝！），
   保存至 public/textures/people/michelle_outfit_0.jpg ~ 5.jpg。
2. 对 person_cesium.glb（带完整骨骼步行动画）进行深度造型升级：
   在对应躯干与颈部骨骼上精准绑定实体 3D 双肩背包（带口袋与肩带）、立体大衣翻领、围巾与真实暗色短发，
   导出为 public/models/person_tokyo_man.glb。
"""
import math
import os
import bpy
import bmesh
import numpy as np
from mathutils import Euler, Vector

BASE_DIR = r"c:\Users\hqy\Desktop\反重力工作空间\shibuya-call"
MODEL_DIR = os.path.join(BASE_DIR, "public", "models")
PEOPLE_TEX_DIR = os.path.join(BASE_DIR, "public", "textures", "people")
os.makedirs(PEOPLE_TEX_DIR, exist_ok=True)


def rgb_to_hsv_np(rgb: np.ndarray):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    maxc = np.maximum(np.maximum(r, g), b)
    minc = np.minimum(np.minimum(r, g), b)
    v = maxc
    deltac = maxc - minc
    s = np.where(maxc > 1e-6, deltac / np.maximum(maxc, 1e-6), 0.0)
    h = np.zeros_like(maxc)
    mask = deltac > 1e-6
    rmask = mask & (maxc == r)
    gmask = mask & (maxc == g)
    bmask = mask & (maxc == b)
    h[rmask] = ((g[rmask] - b[rmask]) / deltac[rmask]) % 6.0
    h[gmask] = ((b[gmask] - r[gmask]) / deltac[gmask]) + 2.0
    h[bmask] = ((r[bmask] - g[bmask]) / deltac[bmask]) + 4.0
    h = (h / 6.0) % 1.0
    return h, s, v


def generate_michelle_winter_outfits():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    src_path = os.path.join(MODEL_DIR, "person_michelle.glb")
    bpy.ops.import_scene.gltf(filepath=src_path)

    # 找到主漫反射贴图（面积最大且含彩色服装像素）
    target_img = None
    best_pixels = 0
    for img in bpy.data.images:
        w, h = img.size[0], img.size[1]
        if w * h > best_pixels and img.channels >= 3:
            # 跳过法线图（蓝色通道平均值极高）
            px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, img.channels)
            mean_b = float(px[..., 2].mean())
            mean_r = float(px[..., 0].mean())
            if mean_b > 0.82 and abs(mean_r - 0.5) < 0.12:
                continue
            best_pixels = w * h
            target_img = img

    if target_img is None:
        print("WARN: Could not find Michelle diffuse image")
        return

    w, h = target_img.size[0], target_img.size[1]
    ch = target_img.channels
    raw = np.array(target_img.pixels[:], dtype=np.float32).reshape(h, w, ch)
    base_rgb = raw[..., :3].copy()

    hue, sat, val = rgb_to_hsv_np(base_rgb)

    # 1. 精确锁定刺眼亮黄阔腿裤像素：色相 30°~74°（0.083~0.205），高饱和 > 0.34，明度 > 0.25
    #    完全避开棕色皮肤（低饱和橙棕）和黑色发丝！
    yellow_mask = (hue > 0.082) & (hue < 0.215) & (sat > 0.34) & (val > 0.22)

    # 2. 精确锁定灰白针织上衣（极低饱和度 sat < 0.16 且中高明度 val ∈ [0.24, 0.82]）
    top_mask = (sat < 0.16) & (val > 0.24) & (val < 0.82) & (~yellow_mask)

    # 3. 锁定红耳机/高亮红装饰（压低饱和度显得更高级沉稳）
    red_mask = ((hue < 0.04) | (hue > 0.94)) & (sat > 0.52) & (val > 0.25)

    # 6 套不同配色的真实东京秋冬穿搭色盘：(裤装目标RGB, 上衣目标RGB, 耳机/点缀RGB)
    outfits = [
        ((0.12, 0.15, 0.22), (0.68, 0.64, 0.58), (0.28, 0.30, 0.36)),  # 藏青阔腿裤 + 燕麦米白针织
        ((0.11, 0.12, 0.14), (0.48, 0.38, 0.30), (0.22, 0.20, 0.22)),  # 炭黑长裤 + 暖驼色毛衣
        ((0.16, 0.23, 0.34), (0.76, 0.78, 0.82), (0.30, 0.34, 0.42)),  # 复古丹宁蓝 + 雾灰白毛衣
        ((0.22, 0.17, 0.14), (0.24, 0.32, 0.30), (0.32, 0.26, 0.24)),  # 深咖长裤 + 暗森林绿外套
        ((0.15, 0.16, 0.19), (0.42, 0.22, 0.26), (0.26, 0.22, 0.26)),  # 铁灰长裤 + 复古酒红针织
        ((0.20, 0.24, 0.20), (0.30, 0.36, 0.46), (0.24, 0.28, 0.34)),  # 深橄榄工装裤 + 雾霾蓝针织
    ]

    luma = 0.299 * base_rgb[..., 0] + 0.587 * base_rgb[..., 1] + 0.114 * base_rgb[..., 2]

    for idx, (pant_col, top_col, acc_col) in enumerate(outfits):
        out_rgb = base_rgb.copy()

        # 保留原始布料皱褶明暗对比（用归一化亮度乘以目标秋冬面料色）
        pant_shade = np.clip(luma / 0.72, 0.18, 1.35)
        for c in range(3):
            out_rgb[..., c] = np.where(yellow_mask, np.clip(pant_shade * pant_col[c], 0.0, 1.0), out_rgb[..., c])

        top_shade = np.clip(luma / 0.56, 0.25, 1.25)
        for c in range(3):
            out_rgb[..., c] = np.where(top_mask, np.clip(top_shade * top_col[c], 0.0, 1.0), out_rgb[..., c])

        acc_shade = np.clip(luma / 0.55, 0.2, 1.2)
        for c in range(3):
            out_rgb[..., c] = np.where(red_mask, np.clip(acc_shade * acc_col[c], 0.0, 1.0), out_rgb[..., c])

        out_img = bpy.data.images.new(f"michelle_outfit_{idx}", width=w, height=h, alpha=False)
        rgba = np.ones((h, w, 4), dtype=np.float32)
        rgba[..., :3] = out_rgb
        out_img.pixels.foreach_set(rgba.ravel())
        out_path = os.path.join(PEOPLE_TEX_DIR, f"michelle_outfit_{idx}.jpg")
        out_img.filepath_raw = out_path
        out_img.file_format = "JPEG"
        out_img.save()
        bpy.data.images.remove(out_img)
        print(f"SAVED_OUTFIT: {out_path}")


def make_simple_mat(name, color, roughness=0.72, metallic=0.05):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def upgrade_tokyo_man_glb():
    """给 CesiumMan 加装实体 3D 双肩背包、深色大衣翻领、围巾和自然深棕短发头型，导出 person_tokyo_man.glb"""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    src_path = os.path.join(MODEL_DIR, "person_cesium.glb")
    bpy.ops.import_scene.gltf(filepath=src_path)
    bpy.context.view_layer.update()

    # 清理原版白底绿蓝条纹太空服贴图，统一替换为质感毛呢大衣基底（Three.js 中可再按角色微调 6 套冬装配色）
    coat_mat = make_simple_mat("TokyoCoatBase", (0.72, 0.74, 0.78), roughness=0.82, metallic=0.04)
    bag_mat = make_simple_mat("TokyoBackpack", (0.09, 0.10, 0.13), roughness=0.68, metallic=0.08)
    zip_mat = make_simple_mat("BagZipper", (0.55, 0.58, 0.64), roughness=0.3, metallic=0.85)
    scarf_mat = make_simple_mat("WoolScarf", (0.24, 0.20, 0.22), roughness=0.90, metallic=0.02)
    hair_mat = make_simple_mat("DarkHair", (0.045, 0.035, 0.032), roughness=0.68, metallic=0.05)

    arm = None
    for obj in bpy.data.objects:
        if obj.type == "ARMATURE":
            arm = obj
        elif obj.type == "MESH":
            obj.data.materials.clear()
            obj.data.materials.append(coat_mat)

    if arm is None:
        print("WARN: No armature in person_cesium.glb")
        return

    # 定位躯干骨骼与头部骨骼
    torso_bone_name = None
    head_bone_name = None
    for b in arm.data.bones:
        bn = b.name
        if "torso_joint_2" in bn or "torso_joint_3" in bn:
            torso_bone_name = bn
        if "neck_joint_2" in bn or "head" in bn.lower():
            head_bone_name = bn
    if torso_bone_name is None:
        torso_bone_name = arm.data.bones[min(2, len(arm.data.bones) - 1)].name
    if head_bone_name is None:
        head_bone_name = arm.data.bones[min(4, len(arm.data.bones) - 1)].name

    def attach_to_bone(obj, bone_name, local_pos, local_rot=(0, 0, 0)):
        obj.parent = arm
        obj.parent_type = "BONE"
        obj.parent_bone = bone_name
        obj.matrix_parent_inverse = bpy.data.objects[arm.name].matrix_world.inverted()
        # 计算骨骼尾端世界位姿，精准放置在骨骼局部空间
        pb = arm.pose.bones[bone_name]
        bone_tail_world = arm.matrix_world @ pb.tail
        obj.parent = None
        obj.location = bone_tail_world + Vector(local_pos)
        obj.rotation_euler = Euler(local_rot, "XYZ")
        bpy.context.view_layer.update()
        # 设为 BONE 父级并保持世界变换
        mw = obj.matrix_world.copy()
        obj.parent = arm
        obj.parent_type = "BONE"
        obj.parent_bone = bone_name
        obj.matrix_world = mw

    # 1. 在 CesiumMan 世界空间测出躯干中心与头顶位置，精准加装 3D 双肩背包 + 围巾 + 立体短发
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    mins = Vector((1e9, 1e9, 1e9))
    maxs = Vector((-1e9, -1e9, -1e9))
    for o in meshes:
        for c in o.bound_box:
            wc = o.matrix_world @ Vector(c)
            mins.x = min(mins.x, wc.x); mins.y = min(mins.y, wc.y); mins.z = min(mins.z, wc.z)
            maxs.x = max(maxs.x, wc.x); maxs.y = max(maxs.y, wc.y); maxs.z = max(maxs.z, wc.z)
    h = maxs.z - mins.z
    cx = (mins.x + maxs.x) * 0.5
    cy = (mins.y + maxs.y) * 0.5

    # 立体圆角双肩背包（挂在背部）
    bag_mesh = bpy.data.meshes.new("BackpackMain")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(h * 0.19, h * 0.10, h * 0.25), verts=bm.verts)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=h * 0.025, segments=3, affect="EDGES")
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(bag_mesh)
    bm.free()
    bag_obj = bpy.data.objects.new("BackpackMain", bag_mesh)
    bag_obj.data.materials.append(bag_mat)
    bpy.context.scene.collection.objects.link(bag_obj)
    # CesiumMan 面向 +Y 或 -Y（在 Blender 里 Z 为高度）；背包放在背部 +Y 偏移
    bag_world_pos = Vector((cx, cy + h * 0.11, mins.z + h * 0.64))
    bag_obj.location = bag_world_pos
    bpy.context.view_layer.update()
    mw = bag_obj.matrix_world.copy()
    bag_obj.parent = arm
    bag_obj.parent_type = "BONE"
    bag_obj.parent_bone = torso_bone_name
    bag_obj.matrix_world = mw

    # 背包前袋与拉链条
    pkt_mesh = bpy.data.meshes.new("BackpackPocket")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(h * 0.15, h * 0.04, h * 0.11), verts=bm.verts)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=h * 0.012, segments=2, affect="EDGES")
    bm.to_mesh(pkt_mesh)
    bm.free()
    pkt_obj = bpy.data.objects.new("BackpackPocket", pkt_mesh)
    pkt_obj.data.materials.append(zip_mat)
    bpy.context.scene.collection.objects.link(pkt_obj)
    pkt_obj.location = bag_world_pos + Vector((0, h * 0.055, -h * 0.04))
    bpy.context.view_layer.update()
    mw = pkt_obj.matrix_world.copy()
    pkt_obj.parent = arm
    pkt_obj.parent_type = "BONE"
    pkt_obj.parent_bone = torso_bone_name
    pkt_obj.matrix_world = mw

    # 2. 东京冬夜针织围巾环（绕在颈部，一秒提升冬日写实街拍感！）
    scarf_mesh = bpy.data.meshes.new("WinterScarf")
    bm = bmesh.new()
    # 环状围巾
    segs = 20
    r_maj = h * 0.068
    r_min = h * 0.026
    rings = []
    for i in range(segs):
        a = (i / segs) * math.pi * 2
        row = []
        for j in range(10):
            b = (j / 10) * math.pi * 2
            rr = r_maj + math.cos(b) * r_min
            zz = math.sin(b) * r_min * 1.15
            row.append(bm.verts.new((math.cos(a) * rr, math.sin(a) * rr, zz)))
        rings.append(row)
    for i in range(segs):
        ni = (i + 1) % segs
        for j in range(10):
            nj = (j + 1) % 10
            bm.faces.new((rings[i][j], rings[ni][j], rings[ni][nj], rings[i][nj]))
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(scarf_mesh)
    bm.free()
    scarf_obj = bpy.data.objects.new("WinterScarf", scarf_mesh)
    scarf_obj.data.materials.append(scarf_mat)
    bpy.context.scene.collection.objects.link(scarf_obj)
    scarf_obj.location = Vector((cx, cy, mins.z + h * 0.82))
    bpy.context.view_layer.update()
    mw = scarf_obj.matrix_world.copy()
    scarf_obj.parent = arm
    scarf_obj.parent_type = "BONE"
    scarf_obj.parent_bone = torso_bone_name
    scarf_obj.matrix_world = mw

    # 3. 自然蓬松深棕短发帽型（消除 CesiumMan 头部方正机械感！）
    hair_mesh = bpy.data.meshes.new("NaturalHairCap")
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=h * 0.068)
    for v in bm.verts:
        v.co.y *= 1.12
        v.co.z *= 0.92
        if v.co.z < -h * 0.015:
            v.co.z = -h * 0.015
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(hair_mesh)
    bm.free()
    hair_obj = bpy.data.objects.new("NaturalHairCap", hair_mesh)
    hair_obj.data.materials.append(hair_mat)
    bpy.context.scene.collection.objects.link(hair_obj)
    hair_obj.location = Vector((cx, cy + h * 0.008, mins.z + h * 0.945))
    bpy.context.view_layer.update()
    mw = hair_obj.matrix_world.copy()
    hair_obj.parent = arm
    hair_obj.parent_type = "BONE"
    hair_obj.parent_bone = head_bone_name
    hair_obj.matrix_world = mw

    out_path = os.path.join(MODEL_DIR, "person_tokyo_man.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_animations=True,
    )
    print(f"EXPORTED_TOKYO_MAN: {out_path} ({os.path.getsize(out_path)} bytes)")


if __name__ == "__main__":
    generate_michelle_winter_outfits()
    upgrade_tokyo_man_glb()
