"""
Blender 5.3 无头精雕脚本（4.0 360° 全景涩谷实拍版）：
1. 完整 360° 涩谷八公口建筑群：
   - 北/西/东：QFRONT（7.2m 深清透 3D 室内骨架、移除积木块留出高清实景书墙贴面）、Rakuten/DMM、FRUITS PARLOR、SEIBU、MAGNET、五色转角楼
   - 南/西南/东南（全新补全 360°！）：JR 涩谷站八公口立面、高架铁道钢桁架桥与支撑桥墩、忠犬八公站前广场绿地与铜像底座、南侧 MARK CITY 与商业高楼群、四向通透远景大道高楼
2. 沿街商铺彻底移除彩色小积木块，保留 3D 纵深柱廊/柜台/实体暖灯，交由 Three.js 嵌入 5 套 1024x512 照片级东京店铺内景
3. 真实 Alpha 叶片行道树 + 街角东京混凝土电线杆与悬垂架空线缆 + 四角双横杆人行道金属护栏
4. 细化版 tokyo_taxi.glb（镀铬车窗包边、侧门缝、克制顶灯与日本绿牌）+ 高架桥亮灯行驶的 JR 山手线电车 jr_train.glb
"""
import math
import os
import random
import bpy
import bmesh
import numpy as np
from mathutils import Euler, Vector

BASE_DIR = r"c:\Users\hqy\Desktop\反重力工作空间\shibuya-call"
TEX_DIR = os.path.join(BASE_DIR, "public", "textures")
MODEL_DIR = os.path.join(BASE_DIR, "public", "models")
os.makedirs(MODEL_DIR, exist_ok=True)
os.makedirs(TEX_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def to_bl(x: float, y: float, z: float) -> Vector:
    return Vector((x, -z, y))


def set_bsdf(mat, color, roughness=0.5, metallic=0.0, emission=None, emission_strength=0.0, alpha=1.0):
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if emission is not None and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def make_mat(name, color, roughness=0.5, metallic=0.0, emission=None, emission_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    return set_bsdf(mat, color, roughness, metallic, emission, emission_strength, alpha)


def load_or_make_foliage_img():
    path = os.path.join(TEX_DIR, "foliage_branch.png")
    if os.path.exists(path):
        return bpy.data.images.load(path, check_existing=True)
    size = 512
    rgba = np.zeros((size, size, 4), dtype=np.float32)
    yy, xx = np.mgrid[0:size, 0:size]
    rng = random.Random(3031)
    twig_mask = (np.abs(xx - size * 0.5) < 4.5) & (yy > 40) & (yy < size - 30)
    rgba[twig_mask] = [0.11, 0.085, 0.065, 1.0]
    for i in range(48):
        t = (i + 0.5) / 48.0
        cx = size * 0.5 + math.sin(i * 2.399) * rng.uniform(28, 178)
        cy = 72 + t * (size - 144) + rng.uniform(-22, 22)
        ang = math.atan2(cy - size * 0.5, cx - size * 0.5) + rng.uniform(-0.45, 0.45)
        rx, ry = rng.uniform(26, 46), rng.uniform(11, 19)
        dx, dy = xx - cx, yy - cy
        ca, sa = math.cos(-ang), math.sin(-ang)
        lx, ly = dx * ca - dy * sa, dx * sa + dy * ca
        dist = (lx / rx) ** 2 + (ly / (ry * (1.0 - 0.35 * np.clip(np.abs(lx) / rx, 0, 1)))) ** 2
        shade = rng.uniform(0.68, 1.25)
        rgba[dist <= 1.0] = [0.055 * shade, 0.145 * shade, 0.095 * shade, 1.0]
    img = bpy.data.images.new("FoliageBranchTex", width=size, height=size, alpha=True)
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    return img


def make_foliage_alpha_mat(foliage_img):
    mat = bpy.data.materials.new(name="RealAlphaFoliage")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex_node = nt.nodes.new("ShaderNodeTexImage")
    tex_node.image = foliage_img
    nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex_node.outputs["Alpha"], bsdf.inputs["Alpha"])
    bsdf.inputs["Roughness"].default_value = 0.78
    bsdf.inputs["Metallic"].default_value = 0.02
    mat.blend_method = "CLIP"
    return mat


def make_pbr_facade_mat(name, folder, prefix, uv_scale=(1.6, 1.6), emission_strength=0.42, tint=(0.28, 0.34, 0.46)):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nodes, links = nt.nodes, nt.links
    bsdf = nodes.get("Principled BSDF")

    tex_coord = nodes.new("ShaderNodeTexCoord")
    mapping = nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (uv_scale[0], uv_scale[1], 1.0)
    links.new(tex_coord.outputs["UV"], mapping.inputs["Vector"])

    def load_img(suffix, colorspace="sRGB"):
        path = os.path.join(TEX_DIR, folder, f"{prefix}_{suffix}.jpg")
        if not os.path.exists(path):
            return None
        img = bpy.data.images.load(path, check_existing=True)
        img.colorspace_settings.name = colorspace
        node = nodes.new("ShaderNodeTexImage")
        node.image = img
        links.new(mapping.outputs["Vector"], node.inputs["Vector"])
        return node

    col_node = load_img("Color", "sRGB")
    if col_node:
        mix = nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        mix.inputs[7].default_value = (*tint, 1.0)
        links.new(col_node.outputs["Color"], mix.inputs[6])
        links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    for suf, inp, cs in [("Roughness", "Roughness", "Non-Color"), ("Metalness", "Metallic", "Non-Color")]:
        n = load_img(suf, cs)
        if n:
            links.new(n.outputs["Color"], bsdf.inputs[inp])
    norm_node = load_img("NormalGL", "Non-Color")
    if norm_node:
        nmap = nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = 0.85
        links.new(norm_node.outputs["Color"], nmap.inputs["Color"])
        links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    em_node = load_img("Emission", "sRGB")
    if em_node and "Emission Color" in bsdf.inputs:
        links.new(em_node.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def make_concrete_pbr_mat(name="ConcreteReal", uv_scale=(2.2, 2.2)):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nodes, links = nt.nodes, nt.links
    bsdf = nodes.get("Principled BSDF")
    tex_coord = nodes.new("ShaderNodeTexCoord")
    mapping = nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (uv_scale[0], uv_scale[1], 1.0)
    links.new(tex_coord.outputs["UV"], mapping.inputs["Vector"])

    def load_img(suffix, colorspace="sRGB"):
        path = os.path.join(TEX_DIR, "concrete", f"Concrete034_2K-JPG_{suffix}.jpg")
        if not os.path.exists(path):
            return None
        img = bpy.data.images.load(path, check_existing=True)
        img.colorspace_settings.name = colorspace
        node = nodes.new("ShaderNodeTexImage")
        node.image = img
        links.new(mapping.outputs["Vector"], node.inputs["Vector"])
        return node

    col_node = load_img("Color", "sRGB")
    if col_node:
        mix = nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        mix.inputs[7].default_value = (0.24, 0.27, 0.34, 1.0)
        links.new(col_node.outputs["Color"], mix.inputs[6])
        links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    rn = load_img("Roughness", "Non-Color")
    if rn:
        links.new(rn.outputs["Color"], bsdf.inputs["Roughness"])
    nn = load_img("NormalGL", "Non-Color")
    if nn:
        nmap = nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = 0.75
        links.new(nn.outputs["Color"], nmap.inputs["Color"])
        links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def add_box(parent, name, size_xyz, pos_xyz, mat, rot_y=0.0, bevel=0.0):
    sx, sy, sz = size_xyz
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sz, sy), verts=bm.verts)
    if bevel > 0.001:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect="EDGES")
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                loop[uv_layer].uv = (co.x / 8.0, co.y / 8.0)
            elif ax >= ay:
                loop[uv_layer].uv = (co.y / 8.0, co.z / 8.0)
            else:
                loop[uv_layer].uv = (co.x / 8.0, co.z / 8.0)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    obj.location = to_bl(*pos_xyz)
    obj.rotation_euler = Euler((0.0, 0.0, rot_y), "XYZ")
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def add_cylinder(parent, name, radius, height, pos_xyz, mat, segments=14, rot_xyz=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segments, radius1=radius, radius2=radius, depth=height)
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


def add_catenary_cable(parent, name, p0_xyz, p1_xyz, sag, radius, mat, segs=12):
    p0, p1 = to_bl(*p0_xyz), to_bl(*p1_xyz)
    curve_data = bpy.data.curves.new(name, type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = radius
    curve_data.bevel_resolution = 2
    spline = curve_data.splines.new("POLY")
    spline.points.add(segs)
    for i in range(segs + 1):
        t = i / segs
        pt = p0.lerp(p1, t)
        pt.z -= math.sin(t * math.pi) * sag
        spline.points[i].co = (pt.x, pt.y, pt.z, 1.0)
    obj = bpy.data.objects.new(name, curve_data)
    obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def create_empty(name, pos_xyz=(0, 0, 0), rot_y=0.0, parent=None):
    obj = bpy.data.objects.new(name, None)
    obj.location = to_bl(*pos_xyz)
    obj.rotation_euler = Euler((0.0, 0.0, rot_y), "XYZ")
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def add_rooftop_units(parent, y_top, width, depth, steel_mat, concrete_mat, red_glow_mat):
    wall_h = 0.85
    add_box(parent, "Parapet_F", (width + 0.2, wall_h, 0.35), (0, y_top + wall_h * 0.5, depth * 0.5), concrete_mat)
    add_box(parent, "Parapet_B", (width + 0.2, wall_h, 0.35), (0, y_top + wall_h * 0.5, -depth * 0.5), concrete_mat)
    add_box(parent, "Parapet_L", (0.35, wall_h, depth), (-width * 0.5, y_top + wall_h * 0.5, 0), concrete_mat)
    add_box(parent, "Parapet_R", (0.35, wall_h, depth), (width * 0.5, y_top + wall_h * 0.5, 0), concrete_mat)
    add_box(parent, "HVAC_Main", (width * 0.34, 1.9, depth * 0.26), (-width * 0.18, y_top + 0.95, -depth * 0.1), steel_mat, bevel=0.06)
    add_box(parent, "HVAC_Sub", (width * 0.22, 1.35, depth * 0.2), (width * 0.22, y_top + 0.68, -depth * 0.15), steel_mat, bevel=0.05)
    add_cylinder(parent, "WaterTank", 0.95, 2.2, (width * 0.24, y_top + 1.1, -depth * 0.25), steel_mat, segments=14)
    add_cylinder(parent, "Antenna", 0.04, 3.2, (width * 0.42, y_top + 1.6, depth * 0.42), steel_mat, segments=8)
    add_cylinder(parent, "Beacon", 0.16, 0.22, (width * 0.42, y_top + 3.25, depth * 0.42), red_glow_mat, segments=10)


def build_qfront_landmark(mats):
    """QFRONT 5.0（一拖二居中黑金地标）：正北居中 (0, 0, -30.0)，左右留出宽阔通透分流大道"""
    q = create_empty("Landmark_QFRONT", (0.0, 0.0, -30.0), rot_y=0.0)
    steel, chrome, concrete, wood = mats["steel"], mats["chrome"], mats["concrete"], mats["wood"]
    warm_glow, neon_orange, neon_teal, glass = mats["warm_glow"], mats["neon_orange"], mats["neon_teal"], mats["glass"]

    add_box(q, "QF_Floor1", (19.4, 0.35, 13.8), (0, 0.18, -0.5), concrete)
    add_box(q, "QF_Floor2", (18.8, 0.42, 13.0), (0, 5.15, -0.3), steel, bevel=0.05)
    add_box(q, "QF_Floor3", (19.6, 0.52, 13.6), (0, 9.85, -0.2), steel, bevel=0.06)
    add_box(q, "QF_BackWall", (17.8, 9.6, 0.8), (0, 4.9, -1.6), concrete)
    add_box(q, "QF_SideWallL", (0.7, 9.6, 9.5), (-9.2, 4.9, -2.5), concrete)
    add_box(q, "QF_SideWallR", (0.7, 9.6, 9.5), (9.2, 4.9, -2.5), concrete)

    # 1F STARBUCKS 3D 实体靠窗吧台、高脚凳、4 根大立柱与 16 盏实体暖光垂吊灯（后方清晰呈现 1024px 高清茑屋书墙！）
    add_box(q, "SB_BarCounter", (11.8, 1.02, 0.86), (0, 0.84, 3.95), wood, bevel=0.04)
    for sx in [-4.8, -3.2, -1.6, 0.0, 1.6, 3.2, 4.8]:
        add_cylinder(q, f"SB_StoolLeg_{sx}", 0.045, 0.72, (sx, 0.52, 4.85), steel, segments=8)
        add_cylinder(q, f"SB_StoolTop_{sx}", 0.21, 0.07, (sx, 0.90, 4.85), wood, segments=12)
    for cx in [-5.8, -2.0, 2.0, 5.8]:
        add_cylinder(q, f"QF_Col1_{cx}", 0.34, 9.5, (cx, 4.9, 3.0), concrete, segments=16)

    for lx in [-6.0, -4.2, -2.4, -0.7, 0.7, 2.4, 4.2, 6.0]:
        for lz in [1.5, 4.3]:
            add_cylinder(q, f"LampCord_{lx}_{lz}", 0.02, 1.35, (lx, 4.4, lz), steel, segments=6)
            add_cylinder(q, f"LampShade_{lx}_{lz}", 0.26, 0.22, (lx, 3.7, lz), steel, segments=12)
            add_cylinder(q, f"LampBulb_{lx}_{lz}", 0.13, 0.15, (lx, 3.56, lz), warm_glow, segments=10)

    # 2F SHARE LOUNGE 靠窗阅读长桌与台灯
    add_box(q, "SL_Desk", (12.2, 0.12, 0.92), (0, 6.15, 4.5), wood)
    for lx in [-4.5, -1.5, 1.5, 4.5]:
        add_cylinder(q, f"SL_DeskLamp_{lx}", 0.13, 0.26, (lx, 6.38, 4.5), warm_glow, segments=10)
    for lz in [1.0, 3.2, 5.0]:
        add_box(q, f"SL_CeilLight_{lz}", (13.6, 0.08, 0.16), (0, 9.48, lz), mats["lounge_strip"])

    # 实体玻璃幕墙黑钢竖梃框架
    for i in range(-7, 8):
        add_box(q, f"QF_MullionF_{i}", (0.11, 9.7, 0.24), (i * 1.04, 4.95, 6.18), chrome)
    for hy in [2.6, 5.15, 7.5, 9.75]:
        add_box(q, f"QF_TransomF_{hy}", (15.0, 0.14, 0.28), (0, hy, 6.2), chrome)
    add_box(q, "QF_GlassFront", (14.8, 9.4, 0.04), (0, 4.95, 6.12), glass)

    left_wing = create_empty("QF_LeftWing", (-9.15, 0.0, 4.4), rot_y=-0.58, parent=q)
    for i in range(-2, 3):
        add_box(left_wing, f"QF_LMull_{i}", (0.11, 9.7, 0.24), (i * 1.25, 4.95, 0.02), chrome)
    for hy in [2.6, 5.15, 7.5, 9.75]:
        add_box(left_wing, f"QF_LTrans_{hy}", (5.6, 0.14, 0.28), (0, hy, 0.04), chrome)
    add_box(left_wing, "QF_GlassL", (5.4, 9.4, 0.04), (0, 4.95, -0.02), glass)

    right_wing = create_empty("QF_RightWing", (9.45, 0.0, 3.85), rot_y=0.62, parent=q)
    for i in range(-3, 4):
        add_box(right_wing, f"QF_RMull_{i}", (0.11, 9.7, 0.24), (i * 1.05, 4.95, 0.02), chrome)
    for hy in [2.6, 5.15, 7.5, 9.75]:
        add_box(right_wing, f"QF_RTrans_{hy}", (6.8, 0.14, 0.28), (0, hy, 0.04), chrome)
    add_box(right_wing, "QF_GlassR", (6.6, 9.4, 0.04), (0, 4.95, -0.02), glass)

    add_box(q, "QF_OrangeLine1", (15.2, 0.1, 0.14), (0, 5.28, 6.38), neon_orange)
    add_box(q, "QF_OrangeLine2", (15.2, 0.1, 0.14), (0, 9.78, 6.38), neon_orange)
    add_box(q, "QF_Canopy", (14.4, 0.22, 2.2), (0, 3.65, 7.15), steel, bevel=0.04)
    add_box(q, "QF_CanopyGlow", (14.2, 0.08, 0.12), (0, 3.55, 8.22), neon_teal)

    add_box(q, "QF_UpperCore", (17.8, 19.2, 13.8), (0, 19.5, -1.3), mats["facade_a"], bevel=0.12)
    # 补齐 QFRONT 左右斜切翼楼实体幕墙骨架，严丝合缝托住左右两块翼屏（彻底消灭副屏悬空穿帮！）
    add_box(q, "QF_UpperWingL", (5.8, 19.2, 4.6), (-9.15, 19.5, 2.2), mats["facade_a"], rot_y=-0.58, bevel=0.08)
    add_box(q, "QF_UpperWingR", (7.2, 19.2, 4.6), (9.45, 19.5, 1.7), mats["facade_a"], rot_y=0.62, bevel=0.08)
    add_box(q, "QF_ScreenFrameL", (0.55, 17.0, 0.8), (-7.5, 20.1, 6.2), steel, bevel=0.05)
    add_box(q, "QF_ScreenFrameR", (0.55, 17.0, 0.8), (7.5, 20.1, 6.2), steel, bevel=0.05)
    add_box(q, "QF_ScreenFrameT", (15.6, 0.55, 0.85), (0, 28.45, 6.2), steel, bevel=0.05)
    add_box(q, "QF_ScreenFrameB", (15.6, 0.55, 0.85), (0, 11.85, 6.2), steel, bevel=0.05)
    add_box(q, "QF_Catwalk", (15.2, 0.12, 0.65), (0, 11.65, 6.55), steel)

    crown_y = 30.8
    add_box(q, "QF_CrownCore", (15.2, 4.0, 9.8), (0, crown_y, 0.4), concrete)
    for i in range(-8, 9):
        add_box(q, f"QF_TrussV_{i}", (0.14, 4.7, 0.22), (i * 0.96, crown_y + 0.1, 5.95), chrome)
    for j in range(5):
        add_box(q, f"QF_TrussH_{j}", (15.8, 0.14, 0.24), (0, 28.75 + j * 1.1, 5.95), chrome)
    for k in range(6):
        add_box(q, f"QF_TrussSideL_{k}", (0.2, 4.7, 0.14), (-8.0, crown_y + 0.1, 5.6 - k * 1.6), chrome)
        add_box(q, f"QF_TrussSideR_{k}", (0.2, 4.7, 0.14), (8.0, crown_y + 0.1, 5.6 - k * 1.6), chrome)

    add_rooftop_units(q, 32.9, 15.2, 9.8, steel, concrete, mats["red_glow"])


def build_detailed_commercial_building(
    name,
    pos_xyz,
    rot_y,
    size_xyz,
    facade_mat,
    mats,
    has_ground_shop=True,
    has_roof_truss=False,
    shop_accent_mat=None,
):
    """商业大厦 4.0：移除整齐小积木块，保留 3.4m 实体凹陷商铺腔体、柜台、暖光吊灯与玻璃竖梃，交由 Three.js 贴入高清东京实景店铺内景！"""
    w, h, d = size_xyz
    bld = create_empty(name, pos_xyz, rot_y=rot_y)
    steel, chrome, concrete, wood, glass = mats["steel"], mats["chrome"], mats["concrete"], mats["wood"], mats["glass"]

    upper_h = h - (4.6 if has_ground_shop else 0.0)
    upper_y = (4.6 if has_ground_shop else 0.0) + upper_h * 0.5
    add_box(bld, f"{name}_Body", (w, upper_h, d), (0, upper_y, 0), facade_mat, bevel=0.14)

    for sx in [-w * 0.5, w * 0.5]:
        for sz in [-d * 0.5, d * 0.5]:
            add_box(bld, f"{name}_Corner_{sx:.1f}_{sz:.1f}", (0.55, h, 0.55), (sx, h * 0.5, sz), concrete, bevel=0.04)

    fy = 5.0
    idx = 0
    while fy < h - 1.5:
        add_box(bld, f"{name}_Ledge_{idx}", (w + 0.36, 0.24, d + 0.36), (0, fy, 0), steel, bevel=0.03)
        fy += 4.2
        idx += 1

    if has_ground_shop:
        front_z = d * 0.5
        add_box(bld, f"{name}_ShopBack", (w - 0.6, 4.5, d - 3.4), (0, 2.25, -1.7), concrete)
        add_box(bld, f"{name}_ShopWallL", (0.4, 4.5, 3.4), (-w * 0.5 + 0.2, 2.25, front_z - 1.7), concrete)
        add_box(bld, f"{name}_ShopWallR", (0.4, 4.5, 3.4), (w * 0.5 - 0.2, 2.25, front_z - 1.7), concrete)
        add_box(bld, f"{name}_Counter", (w * 0.46, 0.98, 0.72), (-w * 0.10, 0.52, front_z - 1.25), wood, bevel=0.03)
        strip_mat = shop_accent_mat if shop_accent_mat else mats["shop_strip"]
        add_box(bld, f"{name}_ShopCeilStrip", (w - 1.4, 0.09, 0.22), (0, 4.28, front_z - 1.4), strip_mat)
        for lx in [-w * 0.30, 0.0, w * 0.30]:
            add_cylinder(bld, f"{name}_ShopLamp_{lx:.1f}", 0.12, 0.16, (lx, 3.65, front_z - 1.15), mats["warm_glow"], segments=8)
        add_box(bld, f"{name}_ShopGlass", (w - 0.6, 4.2, 0.04), (0, 2.15, front_z - 0.10), glass)
        cols = max(3, int(w / 2.4))
        for c in range(cols + 1):
            px = -w * 0.46 + (c / cols) * (w * 0.92)
            add_box(bld, f"{name}_ShopCol_{c}", (0.22, 4.6, 0.28), (px, 2.3, front_z), chrome)
        add_box(bld, f"{name}_Canopy", (w + 0.4, 0.24, 1.8), (0, 4.45, front_z + 0.8), steel, bevel=0.04)

    add_rooftop_units(bld, h, w, d, steel, concrete, mats["red_glow"])

    if has_roof_truss:
        for tx in [-w * 0.36, 0.0, w * 0.36]:
            add_box(bld, f"{name}_RoofPost_{tx:.1f}", (0.18, 6.2, 0.18), (tx, h + 3.1, d * 0.44), chrome)
            add_box(bld, f"{name}_RoofBrace_{tx:.1f}", (0.14, 5.4, 0.14), (tx, h + 2.5, d * 0.26), steel)
        for ty in [h + 1.8, h + 3.8, h + 5.8]:
            add_box(bld, f"{name}_RoofBeam_{ty:.1f}", (w * 0.88, 0.16, 0.18), (0, ty, d * 0.44), chrome)

    return bld


def build_south_jr_station_and_hachiko(mats):
    """全新补建 360° 南侧核心实景：JR 涩谷站八公口高架铁道钢桁架桥 + 车站立面 + 忠犬八公站前广场与雕像基座！"""
    south = create_empty("South_ShibuyaStation_360", (0, 0, 0))
    steel, chrome, concrete = mats["steel"], mats["chrome"], mats["concrete"]
    jr_green = mats["jr_green"]
    bronze = mats["bronze"]

    # 1. 横跨东南 -> 西南的标志性 JR 山手线高架铁道钢桥（z = 38.5，桥面高 y = 9.2m，留出正南 x ∈ [-10.5, +10.5] 畅通大道！）
    bridge_y = 9.2
    bridge_z = 38.5
    bridge_len = 96.0
    # 主桥面板与双侧钢桁架护栏
    add_box(south, "JR_Deck", (bridge_len, 1.35, 7.6), (0, bridge_y, bridge_z), steel, bevel=0.06)
    add_box(south, "JR_TopGuardN", (bridge_len, 1.45, 0.32), (0, bridge_y + 1.25, bridge_z - 3.65), chrome)
    add_box(south, "JR_TopGuardS", (bridge_len, 1.45, 0.32), (0, bridge_y + 1.25, bridge_z + 3.65), chrome)
    # 桥身黑金克制细灯带
    add_box(south, "JR_GreenBand", (bridge_len * 0.85, 0.18, 0.16), (0, bridge_y + 0.12, bridge_z - 3.86), jr_green)
    # 实体钢桥架竖撑与下方粗壮混凝土桥墩（严格避开正南 x ∈ [-10.5, +10.5]！）
    for bx in range(-44, 46, 4):
        add_box(south, f"JR_RibN_{bx}", (0.22, 2.6, 0.22), (bx, bridge_y + 0.85, bridge_z - 3.78), steel)
    for px in [-38, -25, -12.5, 12.5, 25, 38]:
        add_box(south, f"JR_Pier_{px}", (1.8, bridge_y, 2.6), (px, bridge_y * 0.5, bridge_z), concrete, bevel=0.08)
    # 架空接触网门型钢架
    for gx in [-30, -14, 0, 14, 30]:
        add_box(south, f"JR_GantryL_{gx}", (0.24, 5.4, 0.24), (gx, bridge_y + 3.4, bridge_z - 3.5), chrome)
        add_box(south, f"JR_GantryR_{gx}", (0.24, 5.4, 0.24), (gx, bridge_y + 3.4, bridge_z + 3.5), chrome)
        add_box(south, f"JR_GantryTop_{gx}", (0.26, 0.28, 7.4), (gx, bridge_y + 6.0, bridge_z), chrome)

    # 2. JR 涩谷站八公口玻璃大厅雨棚立面（退让在东南侧 x=22.5, z=30.5，绝不挡道！）
    station = create_empty("JR_HachikoExit", (22.5, 0.0, 30.5), rot_y=math.pi - 0.16, parent=south)
    add_box(station, "Sta_Roof", (15.0, 0.65, 6.2), (0, 6.2, 0), steel, bevel=0.05)
    add_box(station, "Sta_Glow", (14.4, 0.16, 0.18), (0, 5.85, 3.05), jr_green)
    for sx in [-6.6, -2.2, 2.2, 6.6]:
        add_cylinder(station, f"Sta_Col_{sx}", 0.28, 6.0, (sx, 3.0, 2.4), chrome, segments=12)
    add_box(station, "Sta_HallBack", (14.4, 6.0, 1.2), (0, 3.0, -2.4), mats["facade_a"])

    # 3. 西南侧忠犬八公站前广场绿地花坛 + 细分平滑雕塑八公青铜像 + 花岗岩铭牌
    plaza = create_empty("Hachiko_Plaza", (-17.2, 0.22, 22.5), rot_y=0.38, parent=south)
    add_box(plaza, "Plaza_Step1", (7.2, 0.32, 7.2), (0, 0.16, 0), concrete, bevel=0.04)
    add_box(plaza, "Plaza_Planter", (5.6, 0.45, 5.6), (0, 0.45, 0), mats["steel"], bevel=0.04)
    add_box(plaza, "Hachiko_Pedestal", (1.65, 1.55, 1.65), (0, 1.38, 0), concrete, bevel=0.06)
    add_box(plaza, "Hachiko_Plaque", (0.86, 0.32, 0.05), (0, 1.48, 0.85), bronze, bevel=0.01)
    # 细分平滑忠犬八公坐姿青铜雕塑（Subsurf 平滑曲面告别积木感）
    h_body = add_cylinder(plaza, "Hachiko_Body", 0.26, 0.78, (0, 2.50, -0.04), bronze, segments=16, rot_xyz=(0.26, 0, 0))
    h_body.modifiers.new("Sub", "SUBSURF").levels = 1
    h_chest = add_cylinder(plaza, "Hachiko_Chest", 0.22, 0.42, (0, 2.66, 0.10), bronze, segments=16, rot_xyz=(0.12, 0, 0))
    h_chest.modifiers.new("Sub", "SUBSURF").levels = 1
    h_head = add_cylinder(plaza, "Hachiko_Head", 0.18, 0.30, (0, 3.04, 0.16), bronze, segments=16)
    h_head.modifiers.new("Sub", "SUBSURF").levels = 1
    add_box(plaza, "Hachiko_Snout", (0.14, 0.11, 0.22), (0, 3.00, 0.31), bronze, bevel=0.04)
    add_box(plaza, "Hachiko_EarL", (0.055, 0.14, 0.06), (-0.11, 3.22, 0.13), bronze, bevel=0.015)
    add_box(plaza, "Hachiko_EarR", (0.055, 0.14, 0.06), (0.11, 3.22, 0.13), bronze, bevel=0.015)
    add_cylinder(plaza, "Hachiko_FrontL", 0.062, 0.56, (-0.12, 2.40, 0.22), bronze, segments=12)
    add_cylinder(plaza, "Hachiko_FrontR", 0.062, 0.56, (0.12, 2.40, 0.22), bronze, segments=12)
    add_cylinder(plaza, "Hachiko_Tail", 0.055, 0.36, (0, 2.38, -0.30), bronze, segments=10, rot_xyz=(-0.65, 0, 0))

    # 4. 南侧/西南/东南完整 360° 商业高楼群（严格退让至红线外，正南 x∈[-10.5, +10.5] 全通透！）
    south_blds = [
        ("Bld_SouthMarkCity", (-25.5, 0.0, 32.0), 2.55, (12.5, 32.0, 13.0), mats["facade_b"], True, True),
        ("Bld_SouthWest", (-21.0, 0.0, 48.0), math.pi + 0.14, (13.5, 36.0, 13.5), mats["facade_a"], False, True),
        ("Bld_SouthEast", (21.0, 0.0, 48.0), math.pi - 0.14, (13.5, 38.0, 13.5), mats["facade_c"], False, False),
        ("Bld_WestSouth", (-33.5, 0.0, 19.2), 2.22, (11.5, 27.0, 12.0), mats["facade_a"], True, False),
        ("BG_SW_Far", (-48.0, 0.0, 44.0), 2.40, (16.0, 48.0, 15.0), mats["facade_c"], False, False),
        ("BG_SE_Far", (48.0, 0.0, 44.0), -2.40, (16.0, 48.0, 15.0), mats["facade_b"], False, False),
        ("BG_SouthFarW", (-22.0, 0.0, 72.0), math.pi, (16.0, 54.0, 15.0), mats["facade_a"], False, False),
        ("BG_SouthFarE", (22.0, 0.0, 72.0), math.pi, (16.0, 54.0, 15.0), mats["facade_b"], False, False),
    ]
    for bname, bpos, brot, bsize, bmat, shop, truss in south_blds:
        build_detailed_commercial_building(bname, bpos, brot, bsize, bmat, mats, shop, truss, mats["shop_strip_cool"])


def sidewalk_height_at(x, z):
    """与 5 块严格退让红线外的人行道台阶 100% 同步：在人行道内落于 y=0.24m，否则稳贴 y=0.0m 路面，0 悬空！"""
    pads = [
        (-54.0, -26.0, -41.0, -19.0),  # Sidewalk_NW
        (26.0,   54.0, -41.0, -19.0),  # Sidewalk_NE
        (-10.75, 10.75, -38.25, -21.75),  # Sidewalk_QFRONT
        (-49.0, -15.0,  18.0,  42.0),  # Sidewalk_SW
        (15.0,   49.0,  18.0,  42.0),  # Sidewalk_SE
    ]
    for x0, x1, z0, z1 in pads:
        if x0 <= x <= x1 and z0 <= z <= z1:
            return 0.24
    return 0.0


def add_alpha_tree(parent, t_idx, tx, tz, sc, bark, foliage, concrete, rng):
    ty = sidewalk_height_at(tx, tz)
    tg = create_empty(f"StreetTree_{t_idx}", (tx, ty, tz), parent=parent)
    add_box(tg, "Planter", (1.6, 0.26, 1.6), (0, 0.13, 0), concrete, bevel=0.03)
    add_cylinder(tg, "Trunk", 0.12 * sc, 2.8 * sc, (0, 1.4 * sc, 0), bark, segments=10)
    leaf_mesh = bpy.data.meshes.new(f"TreeFoliage_{t_idx}")
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    for b in range(6):
        ang = (b / 6.0) * math.pi * 2 + rng.uniform(-0.22, 0.22)
        bx, bz = math.cos(ang) * 0.72 * sc, math.sin(ang) * 0.72 * sc
        add_cylinder(tg, f"Branch_{b}", 0.048 * sc, 1.65 * sc, (bx * 0.58, 2.8 * sc, bz * 0.58), bark, segments=7, rot_xyz=(math.sin(ang) * 0.58, 0, -math.cos(ang) * 0.58))
        for _ in range(10):
            cx = bx + rng.uniform(-0.85, 0.85) * sc
            cy = (3.15 + rng.uniform(0.0, 1.85)) * sc
            cz = bz + rng.uniform(-0.85, 0.85) * sc
            card_sz = rng.uniform(0.85, 1.38) * sc
            rot = Euler((rng.uniform(-0.6, 0.6), rng.uniform(-0.6, 0.6), rng.uniform(0, math.pi * 2)), "XYZ").to_matrix()
            center = to_bl(cx, cy, cz)
            hs = card_sz * 0.5
            verts = [bm.verts.new(center + rot @ pt) for pt in [Vector((-hs, 0, -hs)), Vector((hs, 0, -hs)), Vector((hs, 0, hs)), Vector((-hs, 0, hs))]]
            face = bm.faces.new(verts)
            for loop, uv in zip(face.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
                loop[uv_layer].uv = uv
    bm.to_mesh(leaf_mesh)
    bm.free()
    leaf_obj = bpy.data.objects.new(f"TreeFoliage_{t_idx}", leaf_mesh)
    leaf_obj.data.materials.append(foliage)
    bpy.context.scene.collection.objects.link(leaf_obj)
    leaf_obj.parent = tg


def build_tokyo_street_furniture(mats):
    street = create_empty("Shibuya_StreetFurniture", (0, 0, 0))
    steel, chrome, rail_white = mats["steel"], mats["chrome"], mats["rail_white"]
    bark, foliage, cable_mat, concrete = mats["bark"], mats["foliage_alpha"], mats["cable"], mats["concrete"]

    # 四角完整人行道双横杆金属护栏（全部自动贴合底座高度，彻底消除悬空！）
    def add_guardrail_run(x0, z0, x1, z1, segs=5):
        dx, dz = x1 - x0, z1 - z0
        length = math.hypot(dx, dz)
        ang = math.atan2(dx, dz)
        gy = sidewalk_height_at((x0 + x1) * 0.5, (z0 + z1) * 0.5)
        grp = create_empty(f"Rail_{x0:.0f}_{z0:.0f}", (x0, gy, z0), rot_y=ang, parent=street)
        for i in range(segs + 1):
            add_cylinder(grp, f"Post_{i}", 0.036, 0.92, (0, 0.46, (i / segs) * length), rail_white, segments=8)
        add_cylinder(grp, "TopBar", 0.032, length, (0, 0.88, length * 0.5), rail_white, segments=8, rot_xyz=(math.pi / 2, 0, 0))
        add_cylinder(grp, "MidBar", 0.024, length, (0, 0.48, length * 0.5), rail_white, segments=8, rot_xyz=(math.pi / 2, 0, 0))

    add_guardrail_run(-34.0, -19.4, -26.5, -19.4, 4)
    add_guardrail_run(26.5, -19.4, 34.0, -19.4, 4)
    add_guardrail_run(-28.0, 18.5, -17.5, 18.5, 4)
    add_guardrail_run(17.5, 18.5, 28.0, 18.5, 4)
    add_guardrail_run(-15.5, 18.8, -15.5, 25.5, 4)
    add_guardrail_run(15.5, 18.8, 15.5, 25.5, 4)

    # 4 组高架悬臂交通信号灯柱（全部位于车道净空外 >= 2.9m，且底座贴地 0 悬空！）
    for idx, (px, pz, ry) in enumerate([(-17.5, -13.0, 0.0), (17.5, -13.0, math.pi), (-14.5, 13.5, -math.pi * 0.5), (14.5, 13.5, math.pi * 0.5)]):
        pg = create_empty(f"SignalPole_{idx}", (px, 0.0, pz), rot_y=ry, parent=street)
        add_cylinder(pg, "Base", 0.22, 0.9, (0, 0.45, 0), steel, segments=12)
        add_cylinder(pg, "Pole", 0.14, 7.6, (0, 4.2, 0), chrome, segments=12)
        add_box(pg, "CtrlBox", (0.48, 1.15, 0.36), (-0.36, 1.45, 0), steel, bevel=0.03)
        add_cylinder(pg, "Arm", 0.085, 5.4, (2.7, 6.7, 0), chrome, segments=10, rot_xyz=(0, 0, math.pi / 2))
        add_cylinder(pg, "Brace", 0.04, 3.4, (1.6, 7.25, 0), chrome, segments=8, rot_xyz=(0, 0, math.pi / 2 + 0.34))
        add_box(pg, "SignalHeadHousing", (1.76, 0.58, 0.44), (4.0, 6.7, 0.18), steel, bevel=0.04)
        for lx in [3.5, 4.0, 4.5]:
            add_box(pg, f"Visor_{lx}", (0.34, 0.10, 0.34), (lx, 6.88, 0.46), steel, bevel=0.01)
        add_box(pg, "PedBox", (0.34, 0.72, 0.24), (0.32, 3.35, 0.22), steel, bevel=0.02)

    # 8 根东京现代弧形街道路灯杆（严格落于人行道表面或安全路面，0 悬空 0 挡车！）
    lamp_spots = [
        (-27.2, -19.8, 0.4), (27.2, -19.8, -0.4),
        (-22.0, 18.8, 2.7), (22.0, 18.8, -2.7),
        (-9.6, -22.2, 0.0), (9.6, -22.2, 0.0),
        (-15.8, 27.5, 1.57), (15.8, 27.5, -1.57),
    ]
    for l_idx, (lx, lz, lry) in enumerate(lamp_spots):
        ly = sidewalk_height_at(lx, lz)
        lp = create_empty(f"StreetLamp_{l_idx}", (lx, ly, lz), rot_y=lry, parent=street)
        add_cylinder(lp, "LampBase", 0.16, 0.75, (0, 0.38, 0), steel, segments=10)
        add_cylinder(lp, "LampMast", 0.085, 8.2, (0, 4.4, 0), chrome, segments=10)
        add_cylinder(lp, "LampNeck", 0.055, 1.8, (0, 8.7, 0.72), chrome, segments=8, rot_xyz=(1.15, 0, 0))
        add_box(lp, "LampHousing", (0.42, 0.12, 0.92), (0, 9.05, 1.48), steel, bevel=0.03)
        add_box(lp, "LampEmit", (0.34, 0.05, 0.78), (0, 8.98, 1.48), mats["warm_glow"])

    # 6 台极简黑金东京街角自动贩卖机（全部稳稳落在人行道台阶上，0 悬空！）
    vending_spots = [
        (-10.0, -26.5, 0.0), (10.0, -26.5, 0.0),
        (-28.0, -20.8, 0.42), (28.0, -20.8, -0.42),
        (25.8, 19.2, -2.22), (-25.8, 19.2, 2.22),
    ]
    for v_idx, (vx, vz, vry) in enumerate(vending_spots):
        vy = sidewalk_height_at(vx, vz)
        vm = create_empty(f"VendingMachine_{v_idx}", (vx, vy, vz), rot_y=vry, parent=street)
        add_box(vm, "VM_Body", (1.15, 1.88, 0.74), (0, 0.94, 0), steel, bevel=0.03)
        add_box(vm, "VM_Display", (0.96, 0.88, 0.04), (0, 1.24, 0.37), mats["shop_strip_cool"])
        add_box(vm, "VM_Slot", (0.86, 0.28, 0.08), (0, 0.44, 0.35), chrome)
        add_box(vm, "VM_Trim", (1.02, 0.05, 0.06), (0, 1.76, 0.37), mats["neon_orange"])

    # 东南角涩谷地铁半藏门线玻璃雨棚出入口（稳落东南人行道内！）
    sub = create_empty("SubwayEntrance_SE", (19.0, sidewalk_height_at(19.0, 22.8), 22.8), rot_y=-2.65, parent=street)
    add_box(sub, "Sub_WallL", (0.24, 1.15, 5.4), (-1.8, 0.58, 0), concrete, bevel=0.02)
    add_box(sub, "Sub_WallR", (0.24, 1.15, 5.4), (1.8, 0.58, 0), concrete, bevel=0.02)
    add_box(sub, "Sub_WallB", (3.8, 1.15, 0.24), (0, 0.58, -2.7), concrete, bevel=0.02)
    for sx in [-1.75, 1.75]:
        for sz in [-2.4, 0.0, 2.4]:
            add_box(sub, f"Sub_Post_{sx}_{sz}", (0.12, 2.8, 0.12), (sx, 1.65, sz), steel)
    add_box(sub, "Sub_RoofFrame", (4.0, 0.14, 5.8), (0, 3.05, 0.0), steel, bevel=0.03)
    add_box(sub, "Sub_RoofGlass", (3.6, 0.05, 5.4), (0, 3.06, 0.0), mats["glass"])
    add_box(sub, "Sub_LightStrip", (3.2, 0.08, 0.12), (0, 2.94, 2.55), mats["neon_orange"])

    # 路口铸铁市政井盖与安全区人行道防撞金属立柱（彻底移出 SN_to_NE 分流车道，且底座 0 悬空！）
    for m_idx, (mx, mz) in enumerate([(-6.5, -15.2), (7.8, -14.8), (-8.2, 15.5), (8.4, 14.8), (15.2, 0.4), (-15.5, -0.6)]):
        add_cylinder(street, f"Manhole_{m_idx}", 0.42, 0.024, (mx, 0.012, mz), steel, segments=16)
    for b_idx, (bx, bz) in enumerate([
        (-8.6, -22.1), (-4.2, -22.1), (4.2, -22.1), (8.6, -22.1),
        (-16.2, 18.6), (-18.4, 18.6), (16.2, 18.6), (18.4, 18.6),
    ]):
        by = sidewalk_height_at(bx, bz)
        add_cylinder(street, f"Bollard_{b_idx}", 0.065, 0.82, (bx, by + 0.41, bz), chrome, segments=10)
        add_cylinder(street, f"BollardRing_{b_idx}", 0.072, 0.06, (bx, by + 0.70, bz), mats["neon_orange"], segments=10)

    # 四周真实 Alpha 叶片行道树（全部稳落四角人行道内，0 悬空 0 挡车！）
    rng = random.Random(3033)
    tree_spots = [
        (-28.5, -21.5, 1.05),
        (28.5, -21.5, 1.10),
        (31.5, -23.5, 0.98),
        (-31.5, -23.5, 0.95),
        (-16.5, 25.0, 1.05),
        (-23.5, 23.5, 1.12),
        (16.5, 24.5, 1.00),
    ]
    for t_idx, (tx, tz, sc) in enumerate(tree_spots):
        add_alpha_tree(street, t_idx, tx, tz, sc, bark, foliage, concrete, rng)

    # センター街钢拱门（置于西北街口人行区）
    arch = create_empty("CenterGai_Arch", (-21.0, 0.0, -17.0), rot_y=0.42, parent=street)
    add_cylinder(arch, "ArchColL", 0.14, 6.8, (-2.8, 3.4, 0), chrome, segments=10)
    add_cylinder(arch, "ArchColR", 0.14, 6.8, (2.8, 3.4, 0), chrome, segments=10)
    add_box(arch, "ArchBeam", (6.0, 0.28, 0.28), (0, 6.65, 0), chrome)

    # 东京混凝土电线杆与自然悬垂架空线缆（全部在人行道外侧）
    for idx, (ux, uz, ury) in enumerate([(-25.2, -11.8, 0.3), (-23.8, 13.8, 0.1), (25.2, -11.8, -0.3), (23.8, 13.8, -0.1)]):
        up = create_empty(f"UtilityPole_{idx}", (ux, 0.0, uz), rot_y=ury, parent=street)
        add_cylinder(up, "ConcretePole", 0.15, 11.4, (0, 5.7, 0), concrete, segments=10)
        for hy in [9.4, 10.6]:
            add_box(up, f"CrossArm_{hy}", (2.1, 0.10, 0.10), (0, hy, 0), chrome)
            for ix in [-0.85, -0.35, 0.35, 0.85]:
                add_cylinder(up, f"Insulator_{hy}_{ix}", 0.055, 0.18, (ix, hy + 0.12, 0), rail_white, segments=8)
        add_cylinder(up, "Transformer", 0.28, 0.82, (0.34, 8.2, 0), steel, segments=12)

    for c_idx, (p0, p1, sag) in enumerate([
        ((-25.2, 10.6, -11.8), (-23.8, 10.6, 13.8), 1.15),
        ((-25.6, 9.4, -11.8), (-24.2, 9.4, 13.8), 1.35),
        ((25.2, 10.6, -11.8), (23.8, 10.6, 13.8), 1.18),
        ((25.6, 9.4, -11.8), (24.2, 9.4, 13.8), 1.38),
    ]):
        add_catenary_cable(street, f"OverheadCable_{c_idx}", p0, p1, sag, 0.024, cable_mat, segs=14)


def export_shibuya_architecture():
    clear_scene()
    foliage_img = load_or_make_foliage_img()

    # 极简高冷黑金大片色板：全城建筑与框架压暗为高级炭黑冷灰，仅保留极克制的香槟金细线！
    mats = {
        "steel": make_mat("DarkSteel", (0.035, 0.042, 0.055), roughness=0.42, metallic=0.82),
        "chrome": make_mat("BrushedMetal", (0.08, 0.095, 0.12), roughness=0.34, metallic=0.86),
        "concrete": make_concrete_pbr_mat("ConcreteReal", uv_scale=(2.2, 2.2)),
        "facade_a": make_pbr_facade_mat("FacadeA_2K", "facade_a", "Facade021A_2K-JPG", (1.6, 1.6), 0.44, (0.14, 0.16, 0.21)),
        "facade_b": make_pbr_facade_mat("FacadeB_2K", "facade_b", "Facade023A_2K-JPG", (1.5, 1.5), 0.40, (0.12, 0.14, 0.19)),
        "facade_c": make_pbr_facade_mat("FacadeC_2K", "facade_c", "Facade024A_2K-JPG", (1.5, 1.5), 0.38, (0.15, 0.17, 0.22)),
        "wood": make_mat("WarmWood", (0.16, 0.09, 0.045), roughness=0.52, metallic=0.05),
        "shop_strip": make_mat("ShopStripWarm", (0.95, 0.80, 0.52), roughness=0.25, emission=(0.95, 0.78, 0.48), emission_strength=0.85),
        "shop_strip_cool": make_mat("ShopStripCool", (0.76, 0.80, 0.88), roughness=0.25, emission=(0.68, 0.72, 0.82), emission_strength=0.62),
        "warm_glow": make_mat("StarbucksBulb", (1.0, 0.82, 0.52), roughness=0.2, emission=(1.0, 0.76, 0.42), emission_strength=1.95),
        "lounge_strip": make_mat("LoungeStrip", (0.85, 0.76, 0.58), roughness=0.2, emission=(0.82, 0.70, 0.48), emission_strength=0.85),
        "neon_orange": make_mat("NeonGoldTrim", (0.96, 0.78, 0.42), roughness=0.2, emission=(0.96, 0.76, 0.38), emission_strength=1.85),
        "neon_teal": make_mat("NeonSilverTrim", (0.88, 0.84, 0.74), roughness=0.2, emission=(0.88, 0.82, 0.68), emission_strength=1.25),
        "jr_green": make_mat("JRGoldLine", (0.85, 0.72, 0.42), roughness=0.25, emission=(0.82, 0.68, 0.38), emission_strength=1.15),
        "red_glow": make_mat("BeaconRed", (0.95, 0.20, 0.22), roughness=0.2, emission=(0.95, 0.16, 0.18), emission_strength=2.2),
        "glass": make_mat("StorefrontGlass", (0.24, 0.30, 0.40), roughness=0.06, metallic=0.14, alpha=0.10),
        "rail_white": make_mat("TokyoGuardrail", (0.28, 0.31, 0.36), roughness=0.38, metallic=0.62),
        "bark": make_mat("TreeBark", (0.07, 0.06, 0.055), roughness=0.92),
        "foliage_alpha": make_foliage_alpha_mat(foliage_img),
        "cable": make_mat("OverheadCable", (0.03, 0.035, 0.045), roughness=0.75, metallic=0.2),
        "bronze": make_mat("HachikoBronze", (0.24, 0.20, 0.13), roughness=0.38, metallic=0.82),
    }
    mats["glass"].blend_method = "BLEND"

    # 北 / 西 / 东 核心地标（涩谷“一拖二”格局，严格退让红线外，零穿楼！）
    build_qfront_landmark(mats)
    build_detailed_commercial_building("Bld_Rakuten", (-26.5, 0.0, -26.0), 0.42, (10.0, 26.5, 12.0), mats["facade_b"], mats, True, True, mats["shop_strip"])
    build_detailed_commercial_building("Bld_FruitsParlor", (-35.5, 0.0, -18.8), 0.76, (10.2, 24.5, 11.5), mats["facade_c"], mats, True, False, mats["shop_strip"])
    build_detailed_commercial_building("Bld_Seibu", (26.5, 0.0, -26.0), -0.42, (11.5, 30.0, 13.5), mats["facade_a"], mats, True, False, mats["shop_strip_cool"])
    build_detailed_commercial_building("Bld_Magnet", (35.5, 0.0, -18.8), -0.76, (11.5, 29.5, 12.0), mats["facade_b"], mats, True, False, mats["shop_strip_cool"])
    build_detailed_commercial_building("Bld_Corner", (33.5, 0.0, 19.2), -2.22, (11.8, 28.5, 12.5), mats["facade_c"], mats, True, True, mats["shop_strip"])

    # 北侧远景大道高楼（严格远离左右分流大道！）
    for bname, bpos, brot, bsize, bmat in [
        ("BG_NorthCenter", (0.0, 0.0, -56.0), 0.0, (18, 52, 16), mats["facade_a"]),
        ("BG_NW_Far1", (-45.0, 0.0, -46.0), 0.40, (15, 46, 15), mats["facade_b"]),
        ("BG_NW_Far2", (-54.0, 0.0, -24.0), 0.75, (15, 42, 15), mats["facade_c"]),
        ("BG_NE_Far1", (45.0, 0.0, -46.0), -0.40, (15, 48, 15), mats["facade_a"]),
        ("BG_NE_Far2", (54.0, 0.0, -24.0), -0.75, (15, 44, 15), mats["facade_b"]),
    ]:
        build_detailed_commercial_building(bname, bpos, brot, bsize, bmat, mats, False, False)

    # 360° 南侧 JR 涩谷站高架桥 + 忠犬八公广场 + 南侧双子商业大厦群
    build_south_jr_station_and_hachiko(mats)
    build_tokyo_street_furniture(mats)

    out_path = os.path.join(MODEL_DIR, "shibuya_architecture.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
    )
    print(f"EXPORTED_ARCH_360: {out_path} ({os.path.getsize(out_path)} bytes)")

    # 同步导出 UE 5.9 专用高精度 FBX（米→厘米自动匹配，直接给第二阶段 UE5 使用！）
    ue_raw_dir = r"c:\Users\hqy\Desktop\反重力工作空间\ShibuyaXiaoyiUE5\RawAssets"
    os.makedirs(ue_raw_dir, exist_ok=True)
    ue_fbx = os.path.join(ue_raw_dir, "shibuya_architecture.fbx")
    bpy.ops.export_scene.fbx(
        filepath=ue_fbx,
        use_selection=False,
        global_scale=1.0,
        apply_unit_scale=True,
        apply_scale_options="FBX_SCALE_ALL",
        axis_forward="-Y",
        axis_up="Z",
        mesh_smooth_type="FACE",
        path_mode="COPY",
        embed_textures=True,
    )
    print(f"EXPORTED_UE5_ARCH_FBX: {ue_fbx} ({os.path.getsize(ue_fbx)} bytes)")


def export_tokyo_taxi():
    """东京 JPN Taxi 4.0 精雕版：新增镀铬车窗包边、侧门缝线、克制不过曝的顶灯与清晰日本绿牌"""
    clear_scene()
    paint = make_mat("TokyoTaxiIndigo", (0.032, 0.044, 0.072), roughness=0.12, metallic=0.78)
    bumper = make_mat("BumperDark", (0.055, 0.062, 0.078), roughness=0.36, metallic=0.35)
    glass = make_mat("CarGlass", (0.025, 0.045, 0.085), roughness=0.04, metallic=0.92)
    chrome = make_mat("CarChrome", (0.82, 0.86, 0.92), roughness=0.14, metallic=0.96)
    tire = make_mat("TireRubber", (0.035, 0.035, 0.042), roughness=0.86, metallic=0.04)
    headlight = make_mat("HeadlightLED", (1.0, 0.96, 0.84), roughness=0.1, emission=(1.0, 0.94, 0.78), emission_strength=4.2)
    foglight = make_mat("FoglightAmber", (1.0, 0.76, 0.25), roughness=0.15, emission=(1.0, 0.72, 0.20), emission_strength=2.8)
    taillight = make_mat("TaillightLED", (1.0, 0.12, 0.16), roughness=0.1, emission=(1.0, 0.1, 0.15), emission_strength=3.6)
    taxi_lamp = make_mat("TaxiRoofSign", (1.0, 0.80, 0.28), roughness=0.22, emission=(1.0, 0.74, 0.20), emission_strength=1.85)
    jp_plate = make_mat("JapanGreenPlate", (0.06, 0.36, 0.16), roughness=0.28, emission=(0.10, 0.44, 0.22), emission_strength=0.65)

    root = create_empty("TokyoTaxi_JPN_V4", (0, 0, 0))
    mesh = bpy.data.meshes.new("TaxiBodyShell")
    bm = bmesh.new()
    sections = [
        (-2.18, 0.86, 0.34, 0.98, 0.84), (-2.02, 0.92, 0.30, 1.56, 0.78), (-1.45, 0.94, 0.28, 1.66, 0.76),
        (0.58, 0.94, 0.28, 1.65, 0.76), (1.05, 0.93, 0.30, 1.14, 0.84), (1.92, 0.89, 0.32, 0.96, 0.86), (2.18, 0.80, 0.36, 0.78, 0.88),
    ]
    rings = []
    for z_pos, half_w, y_bot, y_top, top_ratio in sections:
        mid_y = y_bot + (y_top - y_bot) * 0.52
        tw = half_w * top_ratio
        pts = [(-half_w * 0.92, y_bot, z_pos), (half_w * 0.92, y_bot, z_pos), (half_w, mid_y, z_pos), (tw, y_top, z_pos), (-tw, y_top, z_pos), (-half_w, mid_y, z_pos)]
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

    body_obj = bpy.data.objects.new("TaxiBodyShell", mesh)
    body_obj.data.materials.append(paint)
    bpy.context.scene.collection.objects.link(body_obj)
    body_obj.parent = root
    sub = body_obj.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 2
    sub.render_levels = 2

    ws = add_box(root, "Windshield", (1.44, 0.60, 0.06), (0, 1.36, 0.85), glass, bevel=0.02)
    ws.rotation_euler.x = -0.58
    add_box(root, "WiperL", (0.48, 0.025, 0.025), (-0.28, 1.15, 1.06), bumper)
    add_box(root, "WiperR", (0.48, 0.025, 0.025), (0.30, 1.15, 1.06), bumper)
    add_box(root, "SideGlass", (1.68, 0.44, 2.22), (0, 1.34, -0.46), glass, bevel=0.03)
    # 侧车窗银色镀铬包边与车门 B/C 柱分隔线 + 门把手（极大提升近景写实度！）
    add_box(root, "ChromeTrimT", (1.72, 0.035, 2.26), (0, 1.56, -0.46), chrome)
    add_box(root, "ChromeTrimB", (1.74, 0.035, 2.26), (0, 1.12, -0.46), chrome)
    for pz in [-1.05, -0.10]:
        add_box(root, f"Pillar_{pz}", (1.73, 0.46, 0.07), (0, 1.34, pz), bumper)
    for sx in [-0.94, 0.94]:
        add_box(root, f"DoorHandleF_{sx}", (0.04, 0.045, 0.16), (sx, 0.96, 0.16), chrome)
        add_box(root, f"DoorHandleR_{sx}", (0.04, 0.045, 0.16), (sx, 0.96, -0.78), chrome)

    add_box(root, "RearGlass", (1.36, 0.42, 0.06), (0, 1.32, -2.02), glass, bevel=0.02)
    add_box(root, "FrontBumper", (1.72, 0.28, 0.16), (0, 0.46, 2.12), bumper, bevel=0.04)
    add_box(root, "RearBumper", (1.74, 0.28, 0.16), (0, 0.46, -2.14), bumper, bevel=0.04)
    add_box(root, "GrilleTop", (1.04, 0.05, 0.08), (0, 0.74, 2.15), chrome, bevel=0.015)
    add_box(root, "GrilleBot", (1.00, 0.05, 0.08), (0, 0.64, 2.15), chrome, bevel=0.015)
    add_box(root, "FrontPlate", (0.36, 0.18, 0.04), (0, 0.48, 2.22), jp_plate, bevel=0.008)
    add_box(root, "RearPlate", (0.36, 0.18, 0.04), (0, 0.60, -2.22), jp_plate, bevel=0.008)

    for sx in [-0.66, 0.66]:
        add_box(root, f"Headlight_{sx}", (0.36, 0.15, 0.12), (sx, 0.78, 2.09), headlight, bevel=0.03)
        add_box(root, f"Foglight_{sx}", (0.18, 0.09, 0.08), (sx * 0.96, 0.48, 2.18), foglight, bevel=0.02)
        add_box(root, f"Taillight_{sx}", (0.38, 0.22, 0.10), (sx, 0.84, -2.12), taillight, bevel=0.03)
        add_box(root, f"Mirror_{sx}", (0.22, 0.12, 0.14), (sx * 1.48, 1.12, 0.65), paint, bevel=0.03)

    add_box(root, "TaxiSign", (0.46, 0.16, 0.22), (0, 1.72, 0.12), taxi_lamp, bevel=0.04)

    for wx, wz in [(-0.88, 1.32), (0.88, 1.32), (-0.88, -1.32), (0.88, -1.32)]:
        add_cylinder(root, f"Tire_{wx}_{wz}", 0.34, 0.24, (wx, 0.34, wz), tire, segments=20, rot_xyz=(0, 0, math.pi / 2))
        add_cylinder(root, f"Rim_{wx}_{wz}", 0.21, 0.26, (wx, 0.34, wz), chrome, segments=16, rot_xyz=(0, 0, math.pi / 2))
        add_cylinder(root, f"Hub_{wx}_{wz}", 0.08, 0.28, (wx, 0.34, wz), bumper, segments=12, rot_xyz=(0, 0, math.pi / 2))

    out_path = os.path.join(MODEL_DIR, "tokyo_taxi.glb")
    bpy.ops.export_scene.gltf(filepath=out_path, export_format="GLB", export_yup=True, export_apply=True)
    print(f"EXPORTED_TAXI_V4: {out_path} ({os.path.getsize(out_path)} bytes)")
    ue_raw_dir = r"c:\Users\hqy\Desktop\反重力工作空间\ShibuyaXiaoyiUE5\RawAssets"
    os.makedirs(ue_raw_dir, exist_ok=True)
    bpy.ops.export_scene.fbx(
        filepath=os.path.join(ue_raw_dir, "tokyo_taxi.fbx"),
        use_selection=False,
        global_scale=1.0,
        apply_unit_scale=True,
        apply_scale_options="FBX_SCALE_ALL",
        axis_forward="-Y",
        axis_up="Z",
        mesh_smooth_type="FACE",
    )


def export_jr_yamanote_train():
    """导出在南侧高架桥上行驶的经典 JR 山手线 E235 系银绿电车（3 节编组，透出温暖车厢光！）"""
    clear_scene()
    stainless = make_mat("JRStainless", (0.64, 0.68, 0.74), roughness=0.26, metallic=0.86)
    jr_green = make_mat("JRTrainGreen", (0.42, 0.82, 0.24), roughness=0.32, emission=(0.32, 0.72, 0.18), emission_strength=0.45)
    win_glow = make_mat("JRWindowWarm", (1.0, 0.90, 0.72), roughness=0.12, emission=(1.0, 0.88, 0.66), emission_strength=1.55)
    dark_roof = make_mat("JRRoof", (0.14, 0.16, 0.20), roughness=0.55, metallic=0.5)
    head_led = make_mat("JRHeadlight", (1.0, 0.96, 0.86), roughness=0.1, emission=(1.0, 0.95, 0.82), emission_strength=3.5)

    root = create_empty("JR_Yamanote_Train", (0, 0, 0))
    car_len = 13.5
    gap = 0.6
    for idx in range(3):
        cx = (idx - 1) * (car_len + gap)
        add_box(root, f"CarBody_{idx}", (car_len, 3.15, 2.85), (cx, 1.85, 0), stainless, bevel=0.14)
        add_box(root, f"CarRoof_{idx}", (car_len - 0.6, 0.35, 2.1), (cx, 3.55, 0), dark_roof, bevel=0.06)
        # 标志性苹果绿腰线 + 车门绿框
        add_box(root, f"GreenStripeN_{idx}", (car_len + 0.04, 0.28, 0.06), (cx, 1.25, -1.44), jr_green)
        add_box(root, f"GreenStripeS_{idx}", (car_len + 0.04, 0.28, 0.06), (cx, 1.25, 1.44), jr_green)
        # 温暖透光车厢排窗
        for wx in [-4.8, -2.4, 0.0, 2.4, 4.8]:
            add_box(root, f"WinN_{idx}_{wx}", (1.65, 1.05, 0.06), (cx + wx, 2.18, -1.44), win_glow)
            add_box(root, f"WinS_{idx}_{wx}", (1.65, 1.05, 0.06), (cx + wx, 2.18, 1.44), win_glow)
        # 车底转向架阴影块
        add_box(root, f"Bogie_{idx}", (car_len - 1.4, 0.65, 2.2), (cx, 0.35, 0), dark_roof)

    # 车头灯
    add_box(root, "TrainHeadlight", (0.12, 0.28, 1.8), (1.5 * car_len + gap + 0.05, 1.4, 0), head_led)

    out_path = os.path.join(MODEL_DIR, "jr_train.glb")
    bpy.ops.export_scene.gltf(filepath=out_path, export_format="GLB", export_yup=True, export_apply=True)
    print(f"EXPORTED_JR_TRAIN: {out_path} ({os.path.getsize(out_path)} bytes)")
    ue_raw_dir = r"c:\Users\hqy\Desktop\反重力工作空间\ShibuyaXiaoyiUE5\RawAssets"
    os.makedirs(ue_raw_dir, exist_ok=True)
    bpy.ops.export_scene.fbx(
        filepath=os.path.join(ue_raw_dir, "jr_train.fbx"),
        use_selection=False,
        global_scale=1.0,
        apply_unit_scale=True,
        apply_scale_options="FBX_SCALE_ALL",
        axis_forward="-Y",
        axis_up="Z",
        mesh_smooth_type="FACE",
    )


if __name__ == "__main__":
    export_shibuya_architecture()
    # 注意：不再调用旧版 export_tokyo_taxi()，统一由 build_realistic_sedan.py 生成精雕 5 辐轮毂与绿牌版出租车！
    export_jr_yamanote_train()
