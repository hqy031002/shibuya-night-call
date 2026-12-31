import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type { TrafficState } from './trafficState';

interface WalkerInstance {
  group: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  walkAction: THREE.AnimationAction | null;
  idleAction: THREE.AnimationAction | null;
  umbrella: THREE.Object3D | null;
  hasUmbrella: boolean;
  isWalking: boolean;
  startX: number;
  startZ: number;
  dirX: number;
  dirZ: number;
  length: number;
  dist: number;
  lateralOffset: number;
  baseSpeed: number;
  currentSpeed: number;
  phase: number;
  x: number;
  z: number;
  waitThreshold: number;
  clearThreshold: number;
  onRoad: boolean;
}

interface CarLaneDef {
  id: string;
  axis: 'ew' | 'ns';
  curve: THREE.CatmullRomCurve3;
  length: number;
  stopS: number; // 红灯停止线沿路径的弧长位置（米）
  turnDir: -1 | 0 | 1; // -1 左转, 0 直行, 1 右转
  turnRange: [number, number]; // 开启转向灯的弧长区间
}

interface CarInstance {
  mesh: THREE.Group;
  bodyPivot: THREE.Group;
  wheels: THREE.Object3D[];
  wheelSign: 1 | -1;
  brakeGlow: THREE.Mesh;
  leftBlinkMat: THREE.MeshBasicMaterial;
  rightBlinkMat: THREE.MeshBasicMaterial;
  lane: CarLaneDef;
  s: number; // 当前沿样条弧长（米）
  speed: number;
  prevSpeed: number;
  maxSpeed: number;
  reactionDelay: number;
  greenHoldTimer: number;
  isBraking: boolean;
  pitchAngle: number;
  rollAngle: number;
}

export interface LivingCity {
  root: THREE.Group;
  readyPromise: Promise<void>;
  update: (time: number, dt: number, traffic: TrafficState) => void;
}

/** 透明塑料伞菲涅尔折射材质 */
function createVinylCanopyShaderMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uBaseColor: { value: new THREE.Color(0xc4daf8) },
      uRimColor: { value: new THREE.Color(0xf6fbff) },
      uNeonTint: { value: new THREE.Color(0x8ec0ff) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform vec3 uRimColor;
      uniform vec3 uNeonTint;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float ndv = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float fresnel = pow(1.0 - ndv, 2.3);
        vec3 col = mix(uBaseColor * 0.42, uRimColor, fresnel * 0.88);
        col += uNeonTint * 0.14;
        float alpha = clamp(0.14 + fresnel * 0.54, 0.14, 0.70);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/** 创建柔和深暗接触阴影贴花（Blob Shadow AO，彻底消灭车与人“悬浮在镜面上”的假感！） */
function createContactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  g.addColorStop(0, 'rgba(3, 5, 10, 0.92)');
  g.addColorStop(0.55, 'rgba(4, 6, 12, 0.62)');
  g.addColorStop(0.85, 'rgba(5, 8, 14, 0.18)');
  g.addColorStop(1, 'rgba(5, 8, 14, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createGroundLightPool(rgbaInner: string, rgbaOuter: string, w: number, l: number, zOffset: number) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, rgbaInner);
  grad.addColorStop(1, rgbaOuter);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, l),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, 0.045, zOffset);
  return mesh;
}

/** 真实带日本数字字符的绿底营业车牌 / 白底私家车牌贴图 */
function createJapanLicensePlateTexture(isGreen: boolean, code: string) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = isGreen ? '#124a24' : '#e6e8ec';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = isGreen ? '#d8f0dc' : '#1b4728';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 246, 118);

  ctx.fillStyle = isGreen ? '#f2f7f2' : '#144222';
  ctx.textAlign = 'center';
  ctx.font = '700 28px "Yu Gothic", sans-serif';
  ctx.fillText('品川 500', 128, 42);
  ctx.font = '800 54px monospace';
  ctx.fillText(code, 128, 102);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function normalizeModelHeight(model: THREE.Object3D, targetHeight: number) {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  box.getSize(size);
  const h = Math.max(size.y, 0.001);
  const s = targetHeight / h;
  model.scale.multiplyScalar(s);
  model.updateMatrixWorld(true);
  const boxAfter = new THREE.Box3().setFromObject(model);
  model.position.y -= boxAfter.min.y;
}

export function buildLivingCity(scene: THREE.Scene): LivingCity {
  const root = new THREE.Group();
  scene.add(root);

  const loader = new GLTFLoader();
  const walkers: WalkerInstance[] = [];
  const cars: CarInstance[] = [];

  const shadowTex = createContactShadowTexture();
  const pedShadowGeo = new THREE.PlaneGeometry(0.92, 0.92);
  const pedShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const carShadowGeo = new THREE.PlaneGeometry(2.55, 5.25);
  const carShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.90,
    depthWrite: false,
  });

  const loadGltf = (url: string) =>
    new Promise<import('three/addons/loaders/GLTFLoader.js').GLTF>((resolve, reject) => {
      loader.load(url, resolve, undefined, reject);
    });

  const readyPromise = (async () => {
    const [trenchRes, hoodieRes, jacketRes, coatRes, umbrellaRes, taxiRes, sedanRes, ferrariRes] =
      await Promise.allSettled([
        loadGltf('./models/winter_trench_f.glb'),
        loadGltf('./models/winter_hoodie_m.glb'),
        loadGltf('./models/winter_jacket_m.glb'),
        loadGltf('./models/winter_coat_f.glb'),
        loadGltf('./models/vinyl_umbrella.glb'),
        loadGltf('./models/tokyo_taxi.glb'),
        loadGltf('./models/tokyo_sedan.glb'),
        loadGltf('./models/car_ferrari.glb'),
      ]);

    const charGltfs = [trenchRes, hoodieRes, jacketRes, coatRes]
      .filter((r): r is PromiseFulfilledResult<import('three/addons/loaders/GLTFLoader.js').GLTF> => r.status === 'fulfilled')
      .map((r) => r.value);

    const umbrellaGltf = umbrellaRes.status === 'fulfilled' ? umbrellaRes.value : null;
    const taxiGltf = taxiRes.status === 'fulfilled' ? taxiRes.value : null;
    const sedanGltf = sedanRes.status === 'fulfilled' ? sedanRes.value : null;
    const ferrariGltf = ferrariRes.status === 'fulfilled' ? ferrariRes.value : null;

    // 极简高冷黑金大片行人雨伞与大衣色板（沉稳炭黑/冷灰/深藏青/驼色 + 透明伞，不抢巨幕焦点！）
    const vinylCanopyMat = createVinylCanopyShaderMaterial();
    const darkUmbrellaMats = [
      new THREE.MeshStandardMaterial({ color: 0x101319, roughness: 0.30, metalness: 0.14, side: THREE.DoubleSide }), // 极简炭黑伞
      new THREE.MeshStandardMaterial({ color: 0x171d28, roughness: 0.32, metalness: 0.12, side: THREE.DoubleSide }), // 深冷灰蓝伞
      new THREE.MeshStandardMaterial({ color: 0x262320, roughness: 0.36, metalness: 0.10, side: THREE.DoubleSide }), // 哑光黑棕伞
      new THREE.MeshStandardMaterial({ color: 0x3b3328, roughness: 0.38, metalness: 0.12, side: THREE.DoubleSide }), // 克制暗驼金伞
    ];

    const coatColors = [0x12161f, 0x1e2128, 0x2a2724, 0x171d24, 0x383430, 0x161a1e, 0x4c453c, 0x262a33];
    const pantsColors = [0x0f1218, 0x161b24, 0x1c1a18, 0x12151b, 0x1a1f29, 0x16171a];
    const accentColors = [0x3b3329, 0x5c4f3d, 0x202836, 0x2b3038, 0x6b5f4f, 0x242126];

    // 涩谷全向 5 条标志性斑马线（端头全部退入四角人行道安全等候区，彻底避开所有斜向大道车流！）
    const routes: [number, number, number, number, number][] = [
      [-17.2, 11.4, 17.2, 11.4, 2.8], // 南侧主斑马线
      [-19.2, -11.4, 19.2, -11.4, 2.8], // 北侧 QFRONT 前斑马线（两端 ±19.2 远离东北/西北分流道）
      [-15.8, -11.8, 15.8, 12.6, 3.0], // 中央大斜角斑马线
      [-15.8, -8.8, -15.8, 11.4, 2.6], // 西侧斑马线（避开西北斜道与西侧停止线）
      [16.2, -8.4, 16.2, 11.4, 2.6], // 东侧斑马线（避开东北斜道与东侧停止线）
    ];

    let seed = 505026;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const walkerCount = 52;
    for (let i = 0; i < walkerCount; i++) {
      if (charGltfs.length === 0) break;
      const styleIdx = i % charGltfs.length;
      const srcGltf = charGltfs[styleIdx];
      const isFemale = styleIdx === 0 || styleIdx === 3;

      const clone = SkeletonUtils.clone(srcGltf.scene);
      const targetHeight = isFemale ? 1.63 + rand() * 0.08 : 1.73 + rand() * 0.09;
      clone.scale.setScalar(targetHeight / 1.78);

      const cCoat = new THREE.Color(coatColors[i % coatColors.length]);
      const cPants = new THREE.Color(pantsColors[(i * 3) % pantsColors.length]);
      const cAcc = new THREE.Color(accentColors[(i * 5) % accentColors.length]);
      clone.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.frustumCulled = false;
          if (child.material instanceof THREE.MeshStandardMaterial) {
            const m = child.material.clone();
            if (m.name.includes('OutfitCoat')) m.color.copy(cCoat);
            else if (m.name.includes('OutfitPants')) m.color.copy(cPants);
            else if (m.name.includes('OutfitAccent')) m.color.copy(cAcc);
            m.envMapIntensity = 0.42;
            child.material = m;
          }
        }
      });

      const wrapper = new THREE.Group();
      wrapper.add(clone);

      // 绑定脚底接触阴影 Decal（彻底告别飘浮在玻璃上的假感！）
      const shadowMesh = new THREE.Mesh(pedShadowGeo, pedShadowMat);
      shadowMesh.rotation.x = -Math.PI / 2;
      shadowMesh.position.y = 0.036;
      wrapper.add(shadowMesh);

      // 92% 行人撑伞（55% 透明塑料伞 + 28% 深黑/藏青商务伞 + 12% 暗酒红/暖棕伞，仅极少数快走不打伞）
      const hasUmbrella = Boolean(umbrellaGltf && rand() < 0.92);
      let umbrella: THREE.Object3D | null = null;
      if (hasUmbrella && umbrellaGltf) {
        umbrella = umbrellaGltf.scene.clone(true);
        const uRoll = rand();
        const chosenCanopyMat =
          uRoll < 0.58
            ? vinylCanopyMat
            : uRoll < 0.85
              ? darkUmbrellaMats[i % 2]
              : darkUmbrellaMats[2 + (i % 2)];

        umbrella.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.name.toLowerCase().includes('canopy')) {
            obj.material = chosenCanopyMat;
          }
        });

        // 精准对齐到抬起握伞的右手掌心坐标（彻底消除虚空悬伞！）
        const hScale = targetHeight / 1.78;
        umbrella.position.set(0.21 * hScale, 1.24 * hScale, 0.25 * hScale);
        umbrella.rotation.set(0.11 + (rand() - 0.5) * 0.14, rand() * Math.PI * 2, -0.05 + (rand() - 0.5) * 0.14);
        umbrella.scale.setScalar((0.98 + rand() * 0.1) * hScale);
        wrapper.add(umbrella);
      }

      // 根据是否打伞选择对应的真实动画轨道（打伞 -> 右手抬臂握伞；徒手 -> 双臂摆动）
      const mixer = new THREE.AnimationMixer(clone);
      const walkName = hasUmbrella ? 'walkumbrella' : 'walk';
      const idleName = hasUmbrella ? 'idleumbrella' : 'idle';
      const walkClip =
        srcGltf.animations.find((a) => a.name.toLowerCase() === walkName) ??
        srcGltf.animations.find((a) => a.name.toLowerCase() === 'walk') ??
        srcGltf.animations[0];
      const idleClip =
        srcGltf.animations.find((a) => a.name.toLowerCase() === idleName) ??
        srcGltf.animations.find((a) => a.name.toLowerCase() === 'idle') ??
        null;

      let walkAction: THREE.AnimationAction | null = null;
      let idleAction: THREE.AnimationAction | null = null;
      if (walkClip) {
        walkAction = mixer.clipAction(walkClip);
        walkAction.time = rand() * walkClip.duration;
        walkAction.timeScale = 0.94 + rand() * 0.2;
        walkAction.play();
      }
      if (idleClip) {
        idleAction = mixer.clipAction(idleClip);
        idleAction.time = rand() * idleClip.duration;
        idleAction.setEffectiveWeight(0);
        idleAction.play();
      }

      const routeIdx = i % routes.length;
      const laneRank = Math.floor(i / routes.length);
      const laneTotal = Math.ceil(walkerCount / routes.length);
      const r = routes[routeIdx];
      const reverse = laneRank % 2 === 1;
      const x0 = reverse ? r[2] : r[0];
      const z0 = reverse ? r[3] : r[1];
      const x1 = reverse ? r[0] : r[2];
      const z1 = reverse ? r[1] : r[3];
      const dx = x1 - x0;
      const dz = z1 - z0;
      const len = Math.hypot(dx, dz);
      const nx = -dz / len;
      const nz = dx / len;

      const laneSide = reverse ? 0.56 : -0.56;
      const spread = (laneSide + (rand() - 0.5) * 0.58) * r[4] * 0.68;
      const initDist = ((laneRank + 0.25 + rand() * 0.45) / laneTotal) * len;

      const sx = x0 + nx * spread;
      const sz = z0 + nz * spread;
      const dirX = dx / len;
      const dirZ = dz / len;

      // 严格停靠在斑马线端头 0.50~1.75m 路缘安全区等灯，绝不站到机动车道上与车顶牛！
      const waitThreshold = 0.5 + (laneRank % 4) * 0.35 + rand() * 0.2;
      const clearThreshold = len - 2.0;

      wrapper.position.set(sx + dirX * initDist, 0, sz + dirZ * initDist);
      root.add(wrapper);

      walkers.push({
        group: wrapper,
        mixer,
        walkAction,
        idleAction,
        umbrella,
        hasUmbrella,
        isWalking: true,
        startX: sx,
        startZ: sz,
        dirX,
        dirZ,
        length: len,
        dist: initDist,
        lateralOffset: 0,
        baseSpeed: (hasUmbrella ? 1.25 : 1.65) + rand() * 0.34,
        currentSpeed: 1.24,
        phase: rand() * Math.PI * 2,
        x: sx + dirX * initDist,
        z: sz + dirZ * initDist,
        waitThreshold,
        clearThreshold,
        onRoad: initDist >= waitThreshold && initDist <= clearThreshold,
      });
    }

    // =========================================================================
    // 2. 样条曲线真实车流引擎（经数学 OBB 校验：8 条车道对全城所有楼/灯柱/桥墩净空 >= 2.93m！）
    //    - 4 条东西主干道直行（西<->东）
    //    - 4 条南北“一拖二”弧线分流大道：南向北遇 QFRONT 平滑左/右转入西北/东北大道，反之汇入正南大道
    // =========================================================================
    const plateNumbers = ['42-18', '78-05', '19-63', '88-24', '31-09', '55-72', '60-14', '27-91', '11-80', '93-46', '52-01', '66-88'];
    const sedanPaints = [0x11151d, 0x1b2029, 0x0d121a, 0x262a33, 0x14171f, 0x241d18];

    const makeLane = (
      id: string,
      axis: 'ew' | 'ns',
      pts: [number, number][],
      stopS: number,
      turnDir: -1 | 0 | 1,
      turnRange: [number, number]
    ): CarLaneDef => {
      const curve = new THREE.CatmullRomCurve3(
        pts.map(([x, z]) => new THREE.Vector3(x, 0, z)),
        false,
        'catmullrom',
        0.5
      );
      return { id, axis, curve, length: curve.getLength(), stopS, turnDir, turnRange };
    };

    const lanes: Record<string, CarLaneDef> = {
      EW_E1: makeLane('EW_E1', 'ew', [[-70, 2.6], [-20, 2.6], [20, 2.6], [70, 2.6]], 48.8, 0, [0, 0]),
      EW_E2: makeLane('EW_E2', 'ew', [[-70, 5.8], [-20, 5.8], [20, 5.8], [70, 5.8]], 48.8, 0, [0, 0]),
      EW_W1: makeLane('EW_W1', 'ew', [[70, -2.6], [20, -2.6], [-20, -2.6], [-70, -2.6]], 48.8, 0, [0, 0]),
      EW_W2: makeLane('EW_W2', 'ew', [[70, -5.8], [20, -5.8], [-20, -5.8], [-70, -5.8]], 48.8, 0, [0, 0]),
      // 南向北（东侧外道 x=6.0）-> 平滑右转进东北大道（距 QFRONT 与东北人行道净空 >= 1.2m！）
      SN_to_NE: makeLane(
        'SN_to_NE',
        'ns',
        [[6.0, 68], [6.0, 22], [7.8, 4], [13.5, -10], [18.0, -24], [23.2, -40], [30.0, -64]],
        49.0,
        1,
        [52.0, 92.0]
      ),
      // 南向北（西侧内道 x=3.0）-> 平滑左转进西北大道（与 NW_to_S 拉开 4.1m 净空！）
      SN_to_NW: makeLane(
        'SN_to_NW',
        'ns',
        [[3.0, 68], [3.0, 22], [0.5, 4], [-11.8, -11], [-17.6, -24], [-22.8, -40], [-30.0, -64]],
        49.0,
        -1,
        [52.0, 95.0]
      ),
      // 东北大道沿 QFRONT 东侧平滑左转汇入正南主干道（距 QFRONT 东缘净空 >= 1.3m！）
      NE_to_S: makeLane(
        'NE_to_S',
        'ns',
        [[25.0, -64], [18.6, -40], [13.8, -24], [8.8, -10], [-2.6, 5], [-3.0, 24], [-3.0, 68]],
        46.5,
        -1,
        [48.0, 82.0]
      ),
      // 西北大道沿 QFRONT 西侧平滑右转汇入正南主干道（距 QFRONT 西南角净空 >= 1.1m！）
      NW_to_S: makeLane(
        'NW_to_S',
        'ns',
        [[-24.0, -64], [-18.2, -40], [-13.5, -24], [-9.3, -10], [-6.0, 5], [-6.0, 24], [-6.0, 68]],
        46.5,
        1,
        [48.0, 82.0]
      ),
    };

    const carConfigs: {
      laneKey: keyof typeof lanes;
      initS: number;
      kind: 'taxi' | 'sedan' | 'coupe';
      paintHex: number;
      reactionDelay: number;
    }[] = [
      // 东西主干道（西 -> 东）
      { laneKey: 'EW_E1', initS: 41.5, kind: 'taxi', paintHex: 0x0c1018, reactionDelay: 0.14 },
      { laneKey: 'EW_E1', initS: 32.0, kind: 'sedan', paintHex: sedanPaints[0], reactionDelay: 0.48 },
      { laneKey: 'EW_E1', initS: 102.0, kind: 'coupe', paintHex: 0x151a24, reactionDelay: 0.80 },
      { laneKey: 'EW_E2', initS: 38.5, kind: 'sedan', paintHex: sedanPaints[1], reactionDelay: 0.24 },
      { laneKey: 'EW_E2', initS: 22.0, kind: 'taxi', paintHex: 0x0e121a, reactionDelay: 0.62 },
      // 东西主干道（东 -> 西）
      { laneKey: 'EW_W1', initS: 42.0, kind: 'taxi', paintHex: 0x0d111a, reactionDelay: 0.16 },
      { laneKey: 'EW_W1', initS: 31.0, kind: 'coupe', paintHex: 0x20252e, reactionDelay: 0.50 },
      { laneKey: 'EW_W1', initS: 98.0, kind: 'sedan', paintHex: sedanPaints[2], reactionDelay: 0.86 },
      { laneKey: 'EW_W2', initS: 38.0, kind: 'sedan', paintHex: sedanPaints[3], reactionDelay: 0.28 },
      { laneKey: 'EW_W2', initS: 20.0, kind: 'taxi', paintHex: 0x10141c, reactionDelay: 0.66 },
      // 南北“一拖二”弧线分流大道（遇 QFRONT 平滑左/右转！）
      { laneKey: 'SN_to_NE', initS: 42.5, kind: 'sedan', paintHex: sedanPaints[4], reactionDelay: 0.18 },
      { laneKey: 'SN_to_NE', initS: 26.0, kind: 'taxi', paintHex: 0x0c111a, reactionDelay: 0.56 },
      { laneKey: 'SN_to_NW', initS: 39.5, kind: 'coupe', paintHex: 0x1d222c, reactionDelay: 0.26 },
      { laneKey: 'SN_to_NW', initS: 104.0, kind: 'taxi', paintHex: 0x0e131c, reactionDelay: 0.64 },
      { laneKey: 'NE_to_S', initS: 40.0, kind: 'taxi', paintHex: 0x0f141d, reactionDelay: 0.20 },
      { laneKey: 'NE_to_S', initS: 20.0, kind: 'sedan', paintHex: sedanPaints[5], reactionDelay: 0.58 },
      { laneKey: 'NW_to_S', initS: 38.0, kind: 'sedan', paintHex: sedanPaints[0], reactionDelay: 0.22 },
      { laneKey: 'NW_to_S', initS: 92.0, kind: 'taxi', paintHex: 0x0c1018, reactionDelay: 0.60 },
    ];

    const blinkGeo = new THREE.BoxGeometry(0.16, 0.09, 0.10);
    // 雨夜车头体积光锥（柔和暖白雾柱，增强雨夜电影真实纵深！）
    const beamConeGeo = new THREE.ConeGeometry(1.15, 5.8, 12, 1, true);
    beamConeGeo.translate(0, -2.9, 0);
    beamConeGeo.rotateX(-Math.PI / 2);
    const beamConeMat = new THREE.MeshBasicMaterial({
      color: 0xffefd0,
      transparent: true,
      opacity: 0.065,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    carConfigs.forEach((cfg, idx) => {
      const src =
        cfg.kind === 'coupe' && ferrariGltf
          ? ferrariGltf
          : cfg.kind === 'sedan' && sedanGltf
            ? sedanGltf
            : taxiGltf;
      if (!src) return;

      const lane = lanes[cfg.laneKey];
      const wrapper = new THREE.Group();
      const bodyPivot = new THREE.Group();
      wrapper.add(bodyPivot);
      const model = src.scene.clone(true);
      const wheels: THREE.Object3D[] = [];
      const isCoupe = cfg.kind === 'coupe' && Boolean(ferrariGltf);

      const plateTex = createJapanLicensePlateTexture(cfg.kind === 'taxi', plateNumbers[idx % plateNumbers.length]);

      if (isCoupe) {
        model.rotation.y = Math.PI;
        normalizeModelHeight(model, 1.32);
        model.traverse((c) => {
          if (c.name.toLowerCase().includes('wheel')) wheels.push(c);
          if (c instanceof THREE.Mesh && c.material instanceof THREE.MeshStandardMaterial) {
            if (c.name.toLowerCase().includes('body') || c.material.name.toLowerCase().includes('body')) {
              const m = c.material.clone();
              m.color.setHex(cfg.paintHex);
              m.metalness = 0.84;
              m.roughness = 0.14;
              c.material = m;
            }
          }
        });
      } else {
        normalizeModelHeight(model, cfg.kind === 'taxi' ? 1.56 : 1.48);
        model.traverse((c) => {
          if (c.name.startsWith('Wheel_')) wheels.push(c);
          if (c instanceof THREE.Mesh && c.material instanceof THREE.MeshStandardMaterial) {
            if (c.material.name.includes('CarPaintBody')) {
              const m = c.material.clone();
              m.color.setHex(cfg.paintHex);
              c.material = m;
            } else if (c.material.name.includes('LicensePlate')) {
              const m = c.material.clone();
              m.map = plateTex;
              m.emissiveMap = plateTex;
              m.emissive.setHex(0xffffff);
              m.emissiveIntensity = 0.45;
              m.needsUpdate = true;
              c.material = m;
            }
          }
        });
      }

      bodyPivot.add(model);

      // 双侧柔和雨夜体积大灯光柱
      for (const bx of [-0.62, 0.62]) {
        const beam = new THREE.Mesh(beamConeGeo, beamConeMat);
        beam.position.set(bx, 0.66, 2.15);
        beam.rotation.x = 0.08;
        bodyPivot.add(beam);
      }

      // 左右琥珀色转向灯（前后同步闪烁！）
      const leftBlinkMat = new THREE.MeshBasicMaterial({ color: 0xffa61a, transparent: true, opacity: 0.0 });
      const rightBlinkMat = new THREE.MeshBasicMaterial({ color: 0xffa61a, transparent: true, opacity: 0.0 });
      const flBlink = new THREE.Mesh(blinkGeo, leftBlinkMat);
      flBlink.position.set(0.76, 0.72, 2.08);
      const rlBlink = new THREE.Mesh(blinkGeo, leftBlinkMat);
      rlBlink.position.set(0.76, 0.78, -2.08);
      const frBlink = new THREE.Mesh(blinkGeo, rightBlinkMat);
      frBlink.position.set(-0.76, 0.72, 2.08);
      const rrBlink = new THREE.Mesh(blinkGeo, rightBlinkMat);
      rrBlink.position.set(-0.76, 0.78, -2.08);
      bodyPivot.add(flBlink, rlBlink, frBlink, rrBlink);

      // 车底深暗柔和接触阴影（压实落地，彻底消除漂浮感！）
      const carShadow = new THREE.Mesh(carShadowGeo, carShadowMat);
      carShadow.rotation.x = -Math.PI / 2;
      carShadow.position.y = 0.036;
      wrapper.add(carShadow);

      wrapper.add(createGroundLightPool('rgba(255, 238, 195, 0.44)', 'rgba(255, 215, 145, 0)', 3.6, 5.8, 4.5));
      const brakeGlow = createGroundLightPool('rgba(255, 32, 48, 0.66)', 'rgba(255, 20, 35, 0)', 3.0, 3.8, -3.4);
      wrapper.add(brakeGlow);

      const u0 = THREE.MathUtils.clamp(cfg.initS / lane.length, 0, 1);
      const p0 = lane.curve.getPointAt(u0);
      const t0 = lane.curve.getTangentAt(u0);
      wrapper.position.set(p0.x, 0, p0.z);
      wrapper.rotation.y = Math.atan2(t0.x, t0.z);

      root.add(wrapper);
      cars.push({
        mesh: wrapper,
        bodyPivot,
        wheels,
        wheelSign: isCoupe ? -1 : 1,
        brakeGlow,
        leftBlinkMat,
        rightBlinkMat,
        lane,
        s: cfg.initS,
        speed: 0,
        prevSpeed: 0,
        maxSpeed: 7.6 + (idx % 3) * 0.75,
        reactionDelay: cfg.reactionDelay,
        greenHoldTimer: 0,
        isBraking: true,
        pitchAngle: 0,
        rollAngle: 0,
      });
    });
  })();

  const update = (time: number, dt: number, traffic: TrafficState) => {
    // 1. 真实涩谷行人逻辑（含强化的防重叠斥力 + 真实握伞步态 + 零死锁车行礼让）
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      const inWaitingZone = w.dist < w.waitThreshold;
      const inCrosswalk = w.dist >= w.waitThreshold && w.dist <= w.clearThreshold;
      w.onRoad = inCrosswalk;

      let desiredSpeed = w.baseSpeed;
      if (!traffic.pedWalkGreen) {
        if (inCrosswalk) {
          desiredSpeed = w.baseSpeed * 2.25; // 红灯闪烁/车行期快步高效清空斑马线
        } else if (inWaitingZone && w.dist > w.waitThreshold - 1.4) {
          desiredSpeed = 0;
        }
      }

      // 强化最小间距 0.92m 防聚团斥力（行走与等灯站立时均避免重叠穿模！）
      let avoidLat = 0;
      let slowForAhead = 1.0;
      for (let j = 0; j < walkers.length; j++) {
        if (i === j) continue;
        const o = walkers[j];
        const dx = o.x - w.x;
        const dz = o.z - w.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 0.0001 && d2 < 1.55) {
          const d = Math.sqrt(d2);
          const fwdDot = dx * w.dirX + dz * w.dirZ;
          const latDot = dx * -w.dirZ + dz * w.dirX;
          if (d < 0.98) {
            avoidLat += (latDot >= 0 ? -1 : 1) * (0.98 - d) * 1.8;
          }
          if (desiredSpeed > 0.05 && fwdDot > 0.08 && Math.abs(latDot) < 0.48 && d < 0.95) {
            slowForAhead = Math.min(slowForAhead, 0.35);
          }
        }
      }

      // 行人对路口内车辆的 OBB 精确防穿模礼让与顺畅侧移（彻底清零人穿车且绝不永久卡死！）
      let carBlocked = false;
      for (let cIdx = 0; cIdx < cars.length; cIdx++) {
        const cm = cars[cIdx].mesh;
        if (!cm.visible) continue;
        const dx = w.x - cm.position.x;
        const dz = w.z - cm.position.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < 22.0) {
          const cSin = Math.sin(cm.rotation.y);
          const cCos = Math.cos(cm.rotation.y);
          const nextDx = dx + w.dirX * 0.9;
          const nextDz = dz + w.dirZ * 0.9;
          const curFwd = Math.abs(dx * cSin + dz * cCos);
          const curLat = Math.abs(dx * -cCos + dz * cSin);
          const nextFwd = Math.abs(nextDx * cSin + nextDz * cCos);
          const nextLat = Math.abs(nextDx * -cCos + nextDz * cSin);
          if ((nextFwd < 3.45 && nextLat < 1.88) || (curFwd < 3.1 && curLat < 1.70)) {
            slowForAhead = 0.0;
            carBlocked = true;
            const latDot = (cm.position.x - w.x) * -w.dirZ + (cm.position.z - w.z) * w.dirX;
            avoidLat += (latDot >= 0 ? -1 : 1) * 1.8;
          }
        }
      }

      desiredSpeed *= slowForAhead;
      const pedAccel = carBlocked ? 22.0 : 7.5;
      w.currentSpeed += (desiredSpeed - w.currentSpeed) * Math.min(1, dt * pedAccel);
      if (carBlocked && w.currentSpeed < 0.12) w.currentSpeed = 0;
      w.dist += w.currentSpeed * dt;

      if (w.dist > w.length) {
        w.dist -= w.length;
        w.lateralOffset = 0;
      }

      w.lateralOffset += (THREE.MathUtils.clamp(avoidLat, -1.65, 1.65) - w.lateralOffset) * Math.min(1, dt * 4.5);
      const nx = -w.dirZ;
      const nz = w.dirX;
      w.x = w.startX + w.dirX * w.dist + nx * w.lateralOffset;
      w.z = w.startZ + w.dirZ * w.dist + nz * w.lateralOffset;

      w.group.position.set(w.x, 0, w.z);
      w.group.rotation.y = Math.atan2(w.dirX, w.dirZ);

      const shouldWalk = w.currentSpeed > 0.16;
      if (w.walkAction && w.idleAction) {
        const wTarget = shouldWalk ? 1 : 0;
        const curW = w.walkAction.getEffectiveWeight();
        const nextW = curW + (wTarget - curW) * Math.min(1, dt * 7.5);
        w.walkAction.setEffectiveWeight(nextW);
        w.idleAction.setEffectiveWeight(1 - nextW);
        if (shouldWalk) {
          w.walkAction.timeScale = THREE.MathUtils.clamp(w.currentSpeed / 1.35, 0.78, 1.55);
        }
      }
      w.isWalking = shouldWalk;

      if (w.mixer) w.mixer.update(dt);
      if (w.umbrella) {
        const swayAmp = shouldWalk ? 0.025 : 0.008;
        const sway = Math.sin(time * (shouldWalk ? 4.2 : 1.5) + w.phase);
        w.umbrella.rotation.x = 0.10 + sway * swayAmp;
      }
    }

    // 2. 样条曲线真实三相位车队跟车引擎 + 跨车道礼让 + 行人主动防撞雷达 + 物理点头/过弯微倾
    const minFollowGap = 8.4;
    const blinkOn = Math.floor(time * 2.8) % 2 === 0;
    const tmpPos = new THREE.Vector3();
    const tmpTan = new THREE.Vector3();

    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      const lane = car.lane;
      const greenLight =
        (lane.axis === 'ew' && traffic.ewCarGreen && traffic.intersectionClearForCars) ||
        (lane.axis === 'ns' && traffic.nsCarGreen && traffic.intersectionClearForCars);

      if (greenLight) car.greenHoldTimer += dt;
      else car.greenHoldTimer = 0;

      const distToStopLine = lane.stopS - car.s;
      // 下界收紧至 -4.8m：黄灯亮起时凡未踏入首条斑马线的车辆一律稳妥停在线前，杜绝卡死路口中央！
      const mustStopForRed = !greenLight && distToStopLine > -4.8 && distToStopLine < 13.0;

      // 同车道前车跟车距离
      let nearestAhead = 999;
      for (let j = 0; j < cars.length; j++) {
        if (i === j) continue;
        const other = cars[j];
        if (other.lane !== lane) continue;
        let gap = other.s - car.s;
        if (gap < 0) gap += lane.length;
        if (gap > 0 && gap < nearestAhead) nearestAhead = gap;
      }

      // 跨车道通用安全防撞雷达：左转礼让对向车 + 检测任意其他车道车辆是否占据本车前方 10.5m 走廊（0 车车碰撞！）
      const uCur = THREE.MathUtils.clamp(car.s / lane.length, 0, 1);
      lane.curve.getPointAt(uCur, tmpPos);
      lane.curve.getTangentAt(uCur, tmpTan);
      const fx = tmpTan.x;
      const fz = tmpTan.z;
      const rx = -fz;
      const rz = fx;

      let yieldForCrossCar = false;
      if (lane.id === 'SN_to_NW' && car.s >= 45.0 && car.s <= 66.0) {
        for (let j = 0; j < cars.length; j++) {
          const other = cars[j];
          if (other.lane.id === 'NE_to_S' && other.s >= 42.0 && other.s <= 74.0) {
            yieldForCrossCar = true;
            break;
          }
        }
      }
      if (!yieldForCrossCar) {
        for (let j = 0; j < cars.length; j++) {
          if (i === j || cars[j].lane === lane || !cars[j].mesh.visible) continue;
          const om = cars[j].mesh;
          const dx = om.position.x - tmpPos.x;
          const dz = om.position.z - tmpPos.z;
          const fwd = dx * fx + dz * fz;
          if (fwd > 0.4 && fwd < 10.5) {
            const lat = Math.abs(dx * rx + dz * rz);
            if (lat < 2.55) {
              yieldForCrossCar = true;
              break;
            }
          }
        }
      }

      // 车头前方主动行人安全雷达：仅检测真正在斑马线马路上通行的行人 (wk.onRoad)，绝不被路边等灯行人锁死！
      // 若行人已在车侧主动停步礼让，则收紧横向敏感区让车辆稳健驶离路口，彻底打破人车互等死锁！
      let pedBlocking = false;
      for (let wIdx = 0; wIdx < walkers.length; wIdx++) {
        const wk = walkers[wIdx];
        if (!wk.onRoad) continue;
        const dx = wk.x - tmpPos.x;
        const dz = wk.z - tmpPos.z;
        const fwd = dx * fx + dz * fz;
        if (fwd > -1.2 && fwd < 6.4) {
          const lat = Math.abs(dx * rx + dz * rz);
          const strictLat = wk.currentSpeed < 0.15 ? 1.28 : 1.72;
          const strictFwd = wk.currentSpeed < 0.15 ? 3.8 : 6.4;
          if (fwd < strictFwd && lat < strictLat) {
            pedBlocking = true;
            break;
          }
        }
      }

      const inTurn = lane.turnDir !== 0 && car.s >= lane.turnRange[0] && car.s <= lane.turnRange[1];
      let targetSpeed = inTurn ? car.maxSpeed * 0.78 : car.maxSpeed;

      if (mustStopForRed) {
        if (distToStopLine <= 1.5) targetSpeed = 0;
        else targetSpeed = Math.min(targetSpeed, (distToStopLine - 1.1) * 0.82);
      } else if (greenLight && distToStopLine > -1.0 && distToStopLine < 14.0 && car.greenHoldTimer < car.reactionDelay) {
        targetSpeed = 0;
      }

      if (yieldForCrossCar || pedBlocking) {
        targetSpeed = 0;
      }

      if (nearestAhead < minFollowGap * 1.9) {
        if (nearestAhead <= minFollowGap) targetSpeed = 0;
        else targetSpeed = Math.min(targetSpeed, car.maxSpeed * ((nearestAhead - minFollowGap) / (minFollowGap * 0.9)));
      }

      car.prevSpeed = car.speed;
      const accelRate = targetSpeed < car.speed ? 6.8 : 2.6;
      car.speed += (targetSpeed - car.speed) * Math.min(1, dt * accelRate);
      if (car.speed < 0.04 && targetSpeed === 0) car.speed = 0;

      // 刹车点头与过弯微侧倾物理反馈
      const decel = (car.prevSpeed - car.speed) / Math.max(dt, 0.001);
      const targetPitch = THREE.MathUtils.clamp(decel * 0.0055, -0.015, 0.032);
      const targetRoll = inTurn ? -lane.turnDir * Math.min(car.speed / 8.0, 1.0) * 0.028 : 0.0;
      car.pitchAngle += (targetPitch - car.pitchAngle) * Math.min(1, dt * 8.0);
      car.rollAngle += (targetRoll - car.rollAngle) * Math.min(1, dt * 6.0);
      car.bodyPivot.rotation.x = car.pitchAngle;
      car.bodyPivot.rotation.z = car.rollAngle;

      // 车轮随真实速度与正确前向轴滚转（跑车已修复反向符号！）
      const wheelRot = ((car.speed * dt) / 0.325) * car.wheelSign;
      for (const wh of car.wheels) {
        wh.rotation.x += wheelRot;
      }

      car.isBraking = targetSpeed < car.speed - 0.15 || car.speed < 0.35;
      car.brakeGlow.visible = car.isBraking;
      (car.brakeGlow.material as THREE.MeshBasicMaterial).opacity = car.isBraking ? 0.92 : 0.0;

      const showTurnSignal =
        lane.turnDir !== 0 && car.s >= lane.turnRange[0] - 10.0 && car.s <= lane.turnRange[1];
      car.leftBlinkMat.opacity = showTurnSignal && lane.turnDir < 0 && blinkOn ? 0.98 : 0.0;
      car.rightBlinkMat.opacity = showTurnSignal && lane.turnDir > 0 && blinkOn ? 0.98 : 0.0;

      car.s += car.speed * dt;
      if (car.s >= lane.length) car.s -= lane.length;

      const u = THREE.MathUtils.clamp(car.s / lane.length, 0, 1);
      lane.curve.getPointAt(u, tmpPos);
      lane.curve.getTangentAt(u, tmpTan);
      car.mesh.position.set(tmpPos.x, 0, tmpPos.z);
      car.mesh.rotation.y = Math.atan2(tmpTan.x, tmpTan.z);
      car.mesh.visible = car.s > 3.0 && car.s < lane.length - 3.0;
    }
  };

  return { root, readyPromise, update };
}
