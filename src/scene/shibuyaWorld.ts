import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  createCityFmAdTexture,
  createCoverPosterTexture,
  createCrossingOverlayTexture,
  createFallbackHeroPoster,
  createFruitsParlorAdTexture,
  createKamakuraAdTexture,
  createMagnetAdTexture,
  createNeonSignTexture,
  createTokyoShopInteriorTexture,
  createTransparentGlowTextTexture,
  createYozakuraAdTexture,
  DynamicTickerTexture,
} from './proceduralTextures';
import type { TrafficState } from './trafficState';

export interface ManagedBillboard {
  id: string;
  slotIndex: number;
  aspect: number;
  overlayLabel?: { text: string; bg: string };
  delay: number;
  uniforms: {
    uTexA: { value: THREE.Texture };
    uTexB: { value: THREE.Texture };
    uMix: { value: number };
    uTime: { value: number };
    uBrightness: { value: number };
    uGridScale: { value: THREE.Vector2 };
  };
}

export interface TrafficSignal {
  redMat: THREE.MeshBasicMaterial;
  yellowMat: THREE.MeshBasicMaterial;
  greenMat: THREE.MeshBasicMaterial;
  pedRedMat: THREE.MeshBasicMaterial;
  pedGreenMat: THREE.MeshBasicMaterial;
  axis: 'ns' | 'ew';
}

export interface ShibuyaWorld {
  root: THREE.Group;
  ticker: DynamicTickerTexture;
  billboards: ManagedBillboard[];
  trafficSignals: TrafficSignal[];
  readyPromise: Promise<void>;
  setHeroTransition: (progress: number) => void;
  setAmbientAdVariant: (variant: 'kamakura' | 'yozakura') => void;
  applyHeroImages: (images: (HTMLImageElement | ImageBitmap)[]) => void;
  update: (time: number, dt: number, traffic: TrafficState) => void;
}

/** 户外巨型 LED 屏材质（像素点阵 + 流光波浪切换 + 雾效融合） */
function createLedBillboardMaterial(
  ambientTex: THREE.Texture,
  heroTex: THREE.Texture,
  gridX: number,
  gridY: number,
  brightness = 1.04
) {
  const uniforms = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    uTexA: { value: ambientTex },
    uTexB: { value: heroTex },
    uMix: { value: 0 },
    uTime: { value: 0 },
    uBrightness: { value: brightness },
    uGridScale: { value: new THREE.Vector2(gridX, gridY) },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      #include <fog_pars_vertex>
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTexA;
      uniform sampler2D uTexB;
      uniform float uMix;
      uniform float uTime;
      uniform float uBrightness;
      uniform vec2 uGridScale;
      varying vec2 vUv;
      #include <fog_pars_fragment>

      void main() {
        vec4 colA = texture2D(uTexA, vUv);
        vec4 colB = texture2D(uTexB, vUv);

        float wipeEdge = uMix * 1.32 - 0.16;
        float blend = smoothstep(vUv.y - 0.16, vUv.y + 0.16, wipeEdge);
        vec3 col = mix(colA.rgb, colB.rgb, blend);

        float beam = exp(-pow((vUv.y - wipeEdge) * 14.0, 2.0)) * sin(clamp(uMix, 0.0, 1.0) * 3.14159);
        col += vec3(0.45, 0.82, 1.0) * beam * 0.36;

        vec2 cell = fract(vUv * uGridScale);
        float pxMask = smoothstep(0.0, 0.14, cell.x) * smoothstep(0.0, 0.14, cell.y);
        col *= mix(0.90, 1.0, pxMask);

        float scan = 0.988 + 0.012 * sin(vUv.y * 190.0 - uTime * 2.8);
        col *= scan * uBrightness;

        vec2 edge = min(vUv, 1.0 - vUv);
        float frameShade = smoothstep(0.0, 0.025, edge.x) * smoothstep(0.0, 0.025, edge.y);
        col *= mix(0.74, 1.0, frameShade);

        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  return { material, uniforms };
}

function createNeonSignMesh(
  width: number,
  height: number,
  depth: number,
  texture: THREE.Texture,
  emissiveIntensity = 0.98
): THREE.Group {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x151a24,
    roughness: 0.42,
    metalness: 0.8,
  });
  const box = new THREE.Mesh(new THREE.BoxGeometry(width + 0.18, height + 0.18, depth), frameMat);
  g.add(box);

  const faceMat = new THREE.MeshStandardMaterial({
    map: texture,
    emissive: 0xffffff,
    emissiveMap: texture,
    emissiveIntensity,
    roughness: 0.22,
    metalness: 0.12,
  });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height), faceMat);
  face.position.z = depth * 0.5 + 0.02;
  g.add(face);
  return g;
}

/** 将高清实景店铺内景精准嵌入 3D 凹陷室内深处（保留前方实体柱子、柜台、吊灯和玻璃竖梃视差！） */
function addShopInteriorBackplane(
  parent: THREE.Object3D,
  width: number,
  height: number,
  pos: [number, number, number],
  texture: THREE.Texture,
  emissiveIntensity = 0.86
) {
  const mat = new THREE.MeshStandardMaterial({
    map: texture,
    emissive: 0xffffff,
    emissiveMap: texture,
    emissiveIntensity,
    roughness: 0.65,
    metalness: 0.04,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  plane.position.set(...pos);
  parent.add(plane);
}

/** 电影级单层物理湿沥青水洼反射（直接改写 Reflector：2K 法线扰动 + 7-Tap 纵向拉丝模糊 + Schlick Fresnel + 动态雨滴涟漪！） */
function createWetShibuyaRoad(root: THREE.Group, texLoader: THREE.TextureLoader) {
  const roadSize = 148;

  const configureRepeat = (tex: THREE.Texture, rx: number, ry: number, isColor: boolean) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.anisotropy = 8;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return tex;
  };

  const asphaltDiff = configureRepeat(
    texLoader.load('./textures/asphalt/textures/asphalt_02_diff_2k.jpg'),
    1,
    1,
    true
  );
  const asphaltRough = configureRepeat(
    texLoader.load('./textures/asphalt/textures/asphalt_02_rough_2k.jpg'),
    1,
    1,
    false
  );
  const asphaltNorm = configureRepeat(
    texLoader.load('./textures/asphalt/textures/asphalt_02_nor_gl_2k.jpg'),
    1,
    1,
    false
  );

  const wetShader = {
    name: 'WetShibuyaReflectorShader',
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      color: { value: null },
      tDiffuse: { value: null },
      textureMatrix: { value: null },
      // 先留 null，实例化 Reflector 后再直接赋值，彻底消除未加载纹理被 clone 触发控制台警告！
      uAsphalt: { value: null },
      uRoughness: { value: null },
      uNormal: { value: null },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform mat4 textureMatrix;
      varying vec4 vUv;
      varying vec3 vWorldPos;
      #include <fog_pars_vertex>
      void main() {
        vUv = textureMatrix * vec4(position, 1.0);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      uniform sampler2D tDiffuse;
      uniform sampler2D uAsphalt;
      uniform sampler2D uRoughness;
      uniform sampler2D uNormal;
      uniform float uTime;
      varying vec4 vUv;
      varying vec3 vWorldPos;
      #include <fog_pars_fragment>

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      // 物理雨滴涟漪偏导（加边缘柔边窗彻底消灭网格方框切缝！）
      vec2 rainRippleGrad(vec2 uv, float t) {
        vec2 gv = fract(uv) - 0.5;
        vec2 id = floor(uv);
        float h = hash21(id);
        float localT = fract(t * 0.78 + h * 6.2831);
        vec2 center = (vec2(hash21(id + 1.3), hash21(id + 7.9)) - 0.5) * 0.36;
        vec2 diff = gv - center;
        float d = length(diff) + 0.0001;
        float radius = localT * 0.34;
        float cellFade = smoothstep(0.49, 0.34, max(abs(gv.x), abs(gv.y)));
        float env = (1.0 - localT) * smoothstep(0.0, 0.06, localT) * cellFade;
        float wave = cos((d - radius) * 52.0) * exp(-abs(d - radius) * 16.0) * env;
        return (diff / d) * wave;
      }

      void main() {
        vec2 uvFine = vWorldPos.xz * 0.24;
        vec2 uvMacro = vWorldPos.xz * 0.042;

        vec3 asphaltCol = texture2D(uAsphalt, uvFine).rgb;
        float rFine = texture2D(uRoughness, uvFine).r;
        float rMacro = texture2D(uRoughness, uvMacro + vec2(0.31, 0.57)).r;
        vec3 nTex = texture2D(uNormal, uvFine).xyz * 2.0 - 1.0;

        // 构造三态湿润水洼遮罩：水洼 (1.0) vs 潮湿粗沥青 (0.0)
        float dist = length(vWorldPos.xz);
        float puddleRaw = mix(rMacro, rFine, 0.36);
        float puddleMask = 1.0 - smoothstep(0.28, 0.58, puddleRaw);
        float nearCrossing = 1.0 - smoothstep(14.0, 56.0, dist);
        puddleMask = clamp(puddleMask * (0.65 + 0.45 * nearCrossing), 0.0, 1.0);

        // 雨滴同心圆涟漪斜率（仅在水洼中明显，远离镜头自然衰减）
        vec2 ripGrad = (
          rainRippleGrad(vWorldPos.xz * 0.72, uTime) +
          rainRippleGrad(vWorldPos.xz * 1.28 + 4.3, uTime * 1.16) * 0.65
        ) * puddleMask * (1.0 - smoothstep(16.0, 44.0, dist));

        // 组合真实路面世界法线：水洼压平+涟漪，非水洼保留 2K 沥青粗糙骨料法线
        vec2 surfSlope = mix(nTex.xy * 0.38, ripGrad * 0.22, puddleMask);
        vec3 N = normalize(vec3(surfSlope.x, 1.0, surfSlope.y));
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = clamp(dot(N, V), 0.0, 1.0);

        // Schlick Fresnel 视角反射曲线（垂直看脚下显沥青颗粒，平视前方显璀璨倒影！）
        float fresnel = mix(0.06, 0.94, pow(1.0 - ndv, 3.8));

        // 投影反射 UV + 法线扰动 + 7-Tap 纵向各向异性拉丝模糊（底部加边界衰减防拉丝伪影！）
        vec2 baseProj = vUv.xy / max(vUv.w, 0.0001);
        float edgeGuard = smoothstep(0.0, 0.06, baseProj.y) * smoothstep(1.0, 0.94, baseProj.y);
        vec2 refractOff = surfSlope * mix(0.022, 0.007, puddleMask) * edgeGuard;
        float blurY = mix(0.016, 0.0022, puddleMask) * edgeGuard;
        float blurX = blurY * 0.24;

        vec3 refl = vec3(0.0);
        refl += texture2D(tDiffuse, baseProj + refractOff + vec2(0.0, -blurY * 2.2)).rgb * 0.09;
        refl += texture2D(tDiffuse, baseProj + refractOff + vec2(-blurX, -blurY * 1.1)).rgb * 0.14;
        refl += texture2D(tDiffuse, baseProj + refractOff + vec2(blurX, -blurY * 0.5)).rgb * 0.16;
        refl += texture2D(tDiffuse, baseProj + refractOff).rgb * 0.22;
        refl += texture2D(tDiffuse, baseProj + refractOff + vec2(-blurX, blurY * 0.5)).rgb * 0.16;
        refl += texture2D(tDiffuse, baseProj + refractOff + vec2(blurX, blurY * 1.1)).rgb * 0.14;
        refl += texture2D(tDiffuse, baseProj + refractOff + vec2(0.0, blurY * 2.2)).rgb * 0.09;

        // 暗调高冷黑金湿沥青漫反射基底（积水处吸光更深沉，反衬巨幕倒影）
        vec3 wetBase = asphaltCol * vec3(0.11, 0.125, 0.155) * mix(1.0, 0.44, puddleMask);
        wetBase += vec3(0.005, 0.006, 0.010);

        // 混合真实反射 + 涟漪微弱高光环
        float reflWeight = clamp(fresnel * mix(0.46, 0.92, puddleMask), 0.06, 0.92);
        vec3 col = mix(wetBase, refl * color, reflWeight);
        float ripHighlight = clamp(length(ripGrad) * 0.45, 0.0, 0.35);
        col += vec3(0.75, 0.68, 0.55) * ripHighlight * puddleMask * 0.42;

        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  };

  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.innerWidth < 768;
  const reflSize = isMobile ? 1024 : 1536;
  const reflector = new Reflector(new THREE.PlaneGeometry(roadSize, roadSize), {
    clipBias: 0.004,
    textureWidth: reflSize,
    textureHeight: reflSize,
    color: 0xbac4d6,
    shader: wetShader,
  });
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.y = 0.0;
  (reflector.material as THREE.ShaderMaterial).fog = true;
  root.add(reflector);
  const wetUniforms = (reflector.material as THREE.ShaderMaterial).uniforms;
  wetUniforms.uAsphalt.value = asphaltDiff;
  wetUniforms.uRoughness.value = asphaltRough;
  wetUniforms.uNormal.value = asphaltNorm;

  const crossingTex = createCrossingOverlayTexture();
  const crossingMat = new THREE.MeshStandardMaterial({
    map: crossingTex,
    roughnessMap: asphaltRough,
    transparent: true,
    opacity: 0.78,
    roughness: 0.30,
    metalness: 0.10,
    depthWrite: false,
  });
  const crossing = new THREE.Mesh(new THREE.PlaneGeometry(56, 56), crossingMat);
  crossing.rotation.x = -Math.PI / 2;
  crossing.position.set(0, 0.022, 0);
  root.add(crossing);

  const outerGround = new THREE.Mesh(
    new THREE.PlaneGeometry(380, 380),
    new THREE.MeshStandardMaterial({ color: 0x06080e, roughness: 0.88 })
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.02;
  root.add(outerGround);

  // 四角真实混凝土人行道 + 花岗岩路缘石 + 东京暗金盲道砖（点字ブロック）
  const concDiff = configureRepeat(texLoader.load('./textures/concrete/Concrete034_2K-JPG_Color.jpg'), 6, 4, true);
  const concRough = configureRepeat(texLoader.load('./textures/concrete/Concrete034_2K-JPG_Roughness.jpg'), 6, 4, false);
  const concNorm = configureRepeat(texLoader.load('./textures/concrete/Concrete034_2K-JPG_NormalGL.jpg'), 6, 4, false);
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: concDiff,
    roughnessMap: concRough,
    normalMap: concNorm,
    normalScale: new THREE.Vector2(0.75, 0.75),
    color: 0x3b424f,
    roughness: 0.48,
    metalness: 0.12,
  });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x565d68, roughness: 0.55, metalness: 0.15 });
  const tactileMat = new THREE.MeshStandardMaterial({ color: 0x8f7438, roughness: 0.48, metalness: 0.18 });

  const cornerSidewalks: [number, number, number, number][] = [
    [-40, -30, 28, 22], // 西北角（退让至 x<=-26，确保 SN_to_NW 100% 畅通零铲台阶！）
    [40, -30, 28, 22],  // 东北角（退让至 x>=+26，确保 SN_to_NE 100% 畅通零铲台阶！）
    [0.0, -30.0, 21.5, 16.5], // QFRONT 正北岛式人行广场
    [-32, 30, 34, 24],  // 西南角
    [32, 30, 34, 24],   // 东南角
  ];
  for (const [x, z, w, d] of cornerSidewalks) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, d), sidewalkMat);
    pad.position.set(x, 0.12, z);
    root.add(pad);
    const curb = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.06, d + 0.16), curbMat);
    curb.position.set(x, 0.21, z);
    root.add(curb);
  }
  // 斑马线端头东京特色暗金盲道警告砖条（100% 稳落于人行道表面，0 悬空！）
  const tactilePads: [number, number, number, number][] = [
    [0, -22.2, 14.0, 0.65],
    [-26.6, -22.5, 0.65, 6.2],
    [26.6, -22.5, 0.65, 6.2],
    [-18.6, 18.4, 5.6, 0.65],
    [18.6, 18.4, 5.6, 0.65],
  ];
  for (const [tx, tz, tw, td] of tactilePads) {
    const tp = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.025, td), tactileMat);
    tp.position.set(tx, 0.25, tz);
    root.add(tp);
  }

  return wetUniforms;
}

/** 挂载三相位交通信号灯（独立车行红黄绿灯 + 斑马线行人过街小人红绿灯！） */
function addSignalLightHeads(
  root: THREE.Group,
  signals: TrafficSignal[],
  x: number,
  z: number,
  rotY: number,
  axis: 'ns' | 'ew'
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const boxMat = new THREE.MeshStandardMaterial({ color: 0x1b212e, roughness: 0.45, metalness: 0.78 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.56, 0.42), boxMat);
  box.position.set(4.0, 6.7, 0.18);
  g.add(box);

  const redMat = new THREE.MeshBasicMaterial({ color: 0xff2842 });
  const yellowMat = new THREE.MeshBasicMaterial({ color: 0x2a2210 });
  const greenMat = new THREE.MeshBasicMaterial({ color: 0x143326 });

  const bulbGeo = new THREE.CircleGeometry(0.16, 16);
  const redBulb = new THREE.Mesh(bulbGeo, redMat);
  redBulb.position.set(3.5, 6.7, 0.41);
  g.add(redBulb);

  const yellowBulb = new THREE.Mesh(bulbGeo, yellowMat);
  yellowBulb.position.set(4.0, 6.7, 0.41);
  g.add(yellowBulb);

  const greenBulb = new THREE.Mesh(bulbGeo, greenMat);
  greenBulb.position.set(4.5, 6.7, 0.41);
  g.add(greenBulb);

  // 行人过街专用上下双色信号灯（挂在灯杆 3.35m 处）
  const pedRedMat = new THREE.MeshBasicMaterial({ color: 0x331015 });
  const pedGreenMat = new THREE.MeshBasicMaterial({ color: 0x22ff99 });
  const pedGeo = new THREE.PlaneGeometry(0.22, 0.24);
  const pedRed = new THREE.Mesh(pedGeo, pedRedMat);
  pedRed.position.set(0.32, 3.52, 0.36);
  g.add(pedRed);
  const pedGreen = new THREE.Mesh(pedGeo, pedGreenMat);
  pedGreen.position.set(0.32, 3.18, 0.36);
  g.add(pedGreen);

  const lampHead = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.14, 0.36),
    new THREE.MeshBasicMaterial({ color: 0xffe6b8 })
  );
  lampHead.position.set(1.05, 7.95, 0);
  g.add(lampHead);

  signals.push({ redMat, yellowMat, greenMat, pedRedMat, pedGreenMat, axis });
  root.add(g);
}

export function buildShibuyaWorld(scene: THREE.Scene): ShibuyaWorld {
  const root = new THREE.Group();
  scene.add(root);

  const texLoader = new THREE.TextureLoader();
  const gltfLoader = new GLTFLoader();

  const billboards: ManagedBillboard[] = [];
  const trafficSignals: TrafficSignal[] = [];

  // 高架桥行驶的 JR 山手线电车
  let jrTrain: THREE.Object3D | null = null;
  let jrTrainX = -65;

  // 1. 加载 Blender 5.3 精雕的 360° 全景涩谷建筑群 + JR 山手线电车
  const readyPromise = Promise.all([
    new Promise<void>((resolve) => {
      gltfLoader.load(
        './models/shibuya_architecture.glb',
        (gltf) => {
          const arch = gltf.scene;
          arch.traverse((child) => {
            if (child instanceof THREE.Mesh) {
              const mat = child.material;
              if (mat instanceof THREE.MeshStandardMaterial) {
                mat.envMapIntensity = 0.85;
                if (mat.name.includes('Foliage') || child.name.includes('TreeFoliage')) {
                  mat.alphaTest = 0.42;
                  mat.transparent = false;
                  mat.side = THREE.DoubleSide;
                  mat.depthWrite = true;
                  mat.envMapIntensity = 0.45;
                } else if (mat.name.includes('Glass') || (mat.transparent && mat.opacity < 0.5)) {
                  mat.transparent = true;
                  mat.opacity = 0.10;
                  mat.depthWrite = false;
                  mat.roughness = 0.06;
                  mat.metalness = 0.12;
                  mat.envMapIntensity = 0.55;
                }
              }
            }
          });
          root.add(arch);
          resolve();
        },
        undefined,
        () => resolve()
      );
    }),
    new Promise<void>((resolve) => {
      gltfLoader.load(
        './models/jr_train.glb',
        (gltf) => {
          jrTrain = gltf.scene;
          // 精准放置在高架铁道桥面上（y = 9.95, z = 38.5）
          jrTrain.position.set(jrTrainX, 9.95, 38.5);
          root.add(jrTrain);
          resolve();
        },
        undefined,
        () => resolve()
      );
    }),
  ]).then(() => undefined);

  const wetUniforms = createWetShibuyaRoad(root, texLoader);

  // 2. 共享纹理与 5 套 1024x512 照片级东京店铺实景内景纹理
  const kamakuraTex = createKamakuraAdTexture();
  const yozakuraTex = createYozakuraAdTexture();
  const cityFmTex = createCityFmAdTexture();
  const fruitsTex = createFruitsParlorAdTexture();
  const magnetTex = createMagnetAdTexture();
  const ticker = new DynamicTickerTexture();

  const interiorStarbucks = createTokyoShopInteriorTexture('starbucks_books');
  const interiorLounge = createTokyoShopInteriorTexture('share_lounge');
  const interiorFruits = createTokyoShopInteriorTexture('fruits_cafe');
  const interiorBookstore = createTokyoShopInteriorTexture('bookstore');
  const interiorBoutique = createTokyoShopInteriorTexture('fashion_boutique');

  const fallbackPosters = [
    createFallbackHeroPoster('TO YOU', 'SHIBUYA NEW YEAR', ['#2e3868', '#a05586', '#f2a979']),
    createFallbackHeroPoster('HAPPY', '2026 · TOKYO NIGHT', ['#1c2c52', '#496da8', '#d988a5']),
    createFallbackHeroPoster('FOR YOU', 'ALL LIGHTS SHINE', ['#2a1d4a', '#7c458c', '#e6a07e']),
  ];

  const billboardFrameMat = new THREE.MeshStandardMaterial({
    color: 0x0e1118,
    roughness: 0.36,
    metalness: 0.84,
  });

  const registerBillboard = (
    id: string,
    parent: THREE.Object3D,
    width: number,
    height: number,
    pos: [number, number, number],
    rotY: number,
    ambientTex: THREE.Texture,
    slotIndex: number,
    delay: number,
    overlayLabel?: { text: string; bg: string },
    brightness = 1.02
  ) => {
    const heroFallback = fallbackPosters[slotIndex % fallbackPosters.length];
    const { material, uniforms } = createLedBillboardMaterial(
      ambientTex,
      heroFallback,
      Math.round(width * 9),
      Math.round(height * 9),
      brightness
    );
    uniforms.uMix.value = 1;

    // 实体深炭黑铝合金 LED 屏箱体 + 前凸边框（彻底告别“零厚度悬空纸片”与背面穿帮！）
    const holder = new THREE.Group();
    holder.position.set(...pos);
    holder.rotation.y = rotY;
    const housingDepth = 0.48;
    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.34, height + 0.34, housingDepth),
      billboardFrameMat
    );
    housing.position.z = -housingDepth * 0.5 - 0.02;
    holder.add(housing);

    const screen = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    screen.position.z = 0.02;
    holder.add(screen);
    parent.add(holder);

    billboards.push({
      id,
      slotIndex,
      aspect: width / height,
      overlayLabel,
      delay,
      uniforms,
    });
  };

  // =========================================================================
  // 3. QFRONT（正北居中一拖二核心地标）：黑金跑马灯 + 3 面小怡核心巨幕
  // =========================================================================
  const qfront = new THREE.Group();
  qfront.position.set(0.0, 0, -30.0);
  qfront.rotation.y = 0.0;
  root.add(qfront);

  // 深度嵌入 7.2 米凹陷室内后墙（压暗内景亮度，不抢上方巨幕与黑金字幕风头）
  addShopInteriorBackplane(qfront, 16.4, 4.6, [0, 2.65, -0.95], interiorStarbucks, 0.56);
  addShopInteriorBackplane(qfront, 16.4, 4.1, [0, 7.45, -0.95], interiorLounge, 0.48);

  const addGlassFloatingSign = (text: string, w: number, h: number, y: number, z: number, glow: string) => {
    const tex = createTransparentGlowTextTexture(text, { glow });
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.78, depthWrite: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(0, y, z);
    qfront.add(m);
  };
  addGlassFloatingSign('SHARE LOUNGE', 9.2, 2.2, 7.35, 6.42, 'rgba(218, 198, 158, 0.75)');
  addGlassFloatingSign('STARBUCKS', 8.8, 2.2, 2.65, 6.42, 'rgba(240, 212, 160, 0.80)');
  addGlassFloatingSign('TSUTAYA', 3.6, 0.9, 3.66, 8.28, 'rgba(216, 195, 155, 0.72)');
  addGlassFloatingSign('QFRONT', 6.8, 1.7, 30.85, 6.12, 'rgba(245, 224, 178, 0.92)');

  const tickerMat = new THREE.MeshStandardMaterial({
    map: ticker.texture,
    emissive: 0xffffff,
    emissiveMap: ticker.texture,
    emissiveIntensity: 1.28,
    roughness: 0.22,
  });
  const frontTicker = new THREE.Mesh(new THREE.PlaneGeometry(14.9, 2.0), tickerMat);
  frontTicker.position.set(0, 10.78, 6.46);
  qfront.add(frontTicker);

  const leftTicker = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 2.0), tickerMat);
  leftTicker.position.set(-9.1, 10.78, 4.55);
  leftTicker.rotation.y = -0.58;
  qfront.add(leftTicker);

  const rightTicker = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.0), tickerMat);
  rightTicker.position.set(9.4, 10.78, 4.02);
  rightTicker.rotation.y = 0.62;
  qfront.add(rightTicker);

  // 全城 15 块 360° 巨幕（slotIndex 0..14 完整覆盖全部 6 张小怡照片！）
  registerBillboard('qfront-center', qfront, 14.4, 16.0, [0, 20.15, 6.52], 0, kamakuraTex, 0, 0.0, undefined, 1.10);
  registerBillboard('qfront-left', qfront, 5.1, 16.0, [-9.08, 20.15, 4.62], -0.58, yozakuraTex, 1, 0.10, undefined, 1.04);
  registerBillboard('qfront-right', qfront, 6.5, 16.0, [9.38, 20.15, 4.06], 0.62, yozakuraTex, 2, 0.12, undefined, 1.04);

  // =========================================================================
  // 4. 东 / 西 核心商业大楼（极简高冷黑金压暗招牌，突出 15 块小怡高清大屏！）
  // =========================================================================
  const noirSign = (text: string, subText?: string, vertical = false, fontSize?: number) =>
    createNeonSignTexture({
      text,
      subText,
      bg: '#0c0f16',
      fg: '#c9bfa8',
      border: '#5e523a',
      vertical,
      fontSize,
    });

  // SEIBU 西武渋谷店（东北内角，退让在东北大道右侧）
  const seibuGroup = new THREE.Group();
  seibuGroup.position.set(26.5, 0, -26.0);
  seibuGroup.rotation.y = -0.42;
  root.add(seibuGroup);
  addShopInteriorBackplane(seibuGroup, 10.4, 4.2, [0, 2.2, 3.85], interiorBoutique, 0.45);
  registerBillboard('seibu-main', seibuGroup, 9.2, 13.8, [0, 17.5, 7.02], 0, magnetTex, 3, 0.16, undefined, 1.06);
  const seibuTop = createNeonSignMesh(5.2, 1.65, 0.4, noirSign('SEIBU SHIBUYA', undefined, false, 64), 0.48);
  seibuTop.position.set(0, 26.2, 7.02);
  seibuGroup.add(seibuTop);

  // Rakuten / 大盛堂書店（西北内角，退让在西北大道左侧）
  const rakutenGrp = new THREE.Group();
  rakutenGrp.position.set(-26.5, 0, -26.0);
  rakutenGrp.rotation.y = 0.42;
  root.add(rakutenGrp);
  addShopInteriorBackplane(rakutenGrp, 8.6, 4.2, [0, 2.2, 3.1], interiorBookstore, 0.48);
  const rakHeader = createNeonSignMesh(8.4, 1.85, 0.4, noirSign('SHIBUYA SQUARE', undefined, false, 58), 0.46);
  rakHeader.position.set(0, 22.8, 6.24);
  rakutenGrp.add(rakHeader);
  registerBillboard('rakuten-main', rakutenGrp, 8.6, 12.2, [0, 15.2, 6.28], 0, cityFmTex, 4, 0.18, undefined, 1.06);
  const dmmSign = createNeonSignMesh(8.0, 2.0, 0.4, noirSign('TSUTAYA', '大盛堂書店', false, 62), 0.44);
  dmmSign.position.set(0, 7.3, 6.24);
  rakutenGrp.add(dmmSign);
  registerBillboard('rakuten-roof-a', rakutenGrp, 4.4, 3.6, [-2.4, 28.8, 5.42], 0, yozakuraTex, 5, 0.24, undefined, 1.02);
  registerBillboard('rakuten-roof-b', rakutenGrp, 4.4, 3.6, [2.4, 28.8, 5.42], 0, kamakuraTex, 0, 0.26, undefined, 1.02);

  const centerGai = createNeonSignMesh(5.4, 1.25, 0.34, noirSign('渋谷センター街', undefined, false, 48), 0.46);
  centerGai.position.set(-21.0, 6.65, -16.8);
  centerGai.rotation.y = 0.42;
  root.add(centerGai);

  // FRUITS PARLOR 渋谷 西村（西偏北外角）
  const fruitsGrp = new THREE.Group();
  fruitsGrp.position.set(-35.5, 0, -18.8);
  fruitsGrp.rotation.y = 0.76;
  root.add(fruitsGrp);
  addShopInteriorBackplane(fruitsGrp, 8.8, 4.2, [0, 2.2, 2.85], interiorFruits, 0.46);
  registerBillboard('fruits-main', fruitsGrp, 8.8, 12.0, [0, 14.8, 6.02], 0, fruitsTex, 5, 0.20, undefined, 1.06);
  const monjaSign = createNeonSignMesh(1.42, 11.4, 0.42, noirSign('渋谷駅前通り', undefined, true), 0.42);
  monjaSign.position.set(5.45, 13.8, 6.18);
  fruitsGrp.add(monjaSign);
  const karaokeSign = createNeonSignMesh(1.56, 10.2, 0.45, noirSign('SHIBUYA', undefined, true), 0.42);
  karaokeSign.position.set(-5.45, 12.4, 6.18);
  fruitsGrp.add(karaokeSign);

  // MAGNET by SHIBUYA109（东偏北外角）
  const magnetGrp = new THREE.Group();
  magnetGrp.position.set(35.5, 0, -18.8);
  magnetGrp.rotation.y = -0.76;
  root.add(magnetGrp);
  addShopInteriorBackplane(magnetGrp, 10.2, 4.2, [0, 2.2, 3.1], interiorBoutique, 0.44);
  registerBillboard('magnet-main', magnetGrp, 9.6, 14.2, [0, 18.0, 6.26], 0, magnetTex, 1, 0.20, undefined, 1.06);
  const magLogo = createNeonSignMesh(8.6, 2.2, 0.4, noirSign('MAGNET', 'by SHIBUYA109', false, 62), 0.46);
  magLogo.position.set(0, 8.6, 6.26);
  magnetGrp.add(magLogo);

  // 东南转角大楼（原五色灯箱全部压暗为极简黑金灯箱！）
  const cornerGrp = new THREE.Group();
  cornerGrp.position.set(33.5, 0, 19.2);
  cornerGrp.rotation.y = -2.22;
  root.add(cornerGrp);
  addShopInteriorBackplane(cornerGrp, 10.4, 4.2, [0, 2.2, 3.35], interiorBookstore, 0.44);
  registerBillboard('corner-main', cornerGrp, 9.0, 15.2, [-1.0, 16.6, 6.52], 0, kamakuraTex, 2, 0.22, undefined, 1.06);
  registerBillboard('corner-side', cornerGrp, 6.6, 13.6, [-6.18, 16.0, 1.2], -Math.PI / 2, fruitsTex, 3, 0.26, undefined, 1.04);
  for (const [label, sy] of [
    ['SHIBUYA', 22.8],
    ['TOKYO', 19.3],
    ['CROSSING', 15.8],
    ['NOIR', 12.3],
    ['LOUNGE', 8.8],
  ] as [string, number][]) {
    const s = createNeonSignMesh(2.55, 2.95, 0.45, noirSign(label, undefined, false, 44), 0.40);
    s.position.set(4.65, sy, 6.52);
    cornerGrp.add(s);
  }

  // =========================================================================
  // 5. 360° 南侧 4 块同步联动巨幕（全城共 15 块 360° 环绕小怡巨幕！）与黑金 JR 站招牌
  // =========================================================================
  const markCityGrp = new THREE.Group();
  markCityGrp.position.set(-25.5, 0, 32.0);
  markCityGrp.rotation.y = 2.55;
  root.add(markCityGrp);
  addShopInteriorBackplane(markCityGrp, 11.2, 4.2, [0, 2.2, 3.6], interiorFruits, 0.42);
  registerBillboard('south-markcity', markCityGrp, 9.8, 14.8, [0, 18.2, 6.76], 0, yozakuraTex, 4, 0.22, undefined, 1.06);
  const markSign = createNeonSignMesh(8.8, 2.0, 0.4, noirSign('SHIBUYA MARK CITY', undefined, false, 46), 0.44);
  markSign.position.set(0, 8.8, 6.76);
  markCityGrp.add(markSign);

  const southWestGrp = new THREE.Group();
  southWestGrp.position.set(-21.0, 0, 48.0);
  southWestGrp.rotation.y = Math.PI + 0.14;
  root.add(southWestGrp);
  registerBillboard('south-center', southWestGrp, 10.8, 15.2, [0, 21.8, 7.02], 0, cityFmTex, 5, 0.25, undefined, 1.06);

  const jrSign = createNeonSignMesh(
    11.4,
    1.8,
    0.42,
    noirSign('JR 渋谷駅  ハチ公口', 'SHIBUYA STATION · HACHIKO EXIT', false, 46),
    0.50
  );
  jrSign.position.set(22.5, 7.2, 27.6);
  jrSign.rotation.y = Math.PI - 0.16;
  root.add(jrSign);

  const southEastGrp = new THREE.Group();
  southEastGrp.position.set(21.0, 0, 48.0);
  southEastGrp.rotation.y = Math.PI - 0.14;
  root.add(southEastGrp);
  registerBillboard('south-east', southEastGrp, 11.2, 16.0, [0, 24.0, 7.02], 0, magnetTex, 0, 0.28, undefined, 1.06);

  const westSouthGrp = new THREE.Group();
  westSouthGrp.position.set(-33.5, 0, 19.2);
  westSouthGrp.rotation.y = 2.22;
  root.add(westSouthGrp);
  addShopInteriorBackplane(westSouthGrp, 10.2, 4.2, [0, 2.2, 3.1], interiorBoutique, 0.42);
  registerBillboard('west-south', westSouthGrp, 9.2, 13.4, [0, 16.0, 6.26], 0, kamakuraTex, 3, 0.24, undefined, 1.04);

  // 6. 四角三相位交通信号灯（严格对齐避开全部 8 条样条车道 >= 2.93m！）
  addSignalLightHeads(root, trafficSignals, -17.5, -13.0, 0, 'ns');
  addSignalLightHeads(root, trafficSignals, 17.5, -13.0, Math.PI, 'ns');
  addSignalLightHeads(root, trafficSignals, -14.5, 13.5, -Math.PI * 0.5, 'ew');
  addSignalLightHeads(root, trafficSignals, 14.5, 13.5, Math.PI * 0.5, 'ew');

  // 对外动态控制接口（默认开场直接 100% 亮起小怡全城海报与黑金字幕！）
  let heroProgress = 1;
  ticker.setMode('hero');

  const setHeroTransition = (progress: number) => {
    heroProgress = THREE.MathUtils.clamp(progress, 0, 1);
    ticker.setMode(heroProgress > 0.25 ? 'hero' : 'ambient');
  };

  const setAmbientAdVariant = (variant: 'kamakura' | 'yozakura') => {
    const qMain = billboards.find((b) => b.id === 'qfront-center');
    if (qMain) {
      qMain.uniforms.uTexA.value = variant === 'kamakura' ? kamakuraTex : yozakuraTex;
    }
  };

  const applyHeroImages = (images: (HTMLImageElement | ImageBitmap)[]) => {
    if (!images.length) return;
    for (const bb of billboards) {
      const img = images[bb.slotIndex % images.length];
      const oldTex = bb.uniforms.uTexB.value;
      const newTex = createCoverPosterTexture(img, bb.aspect, bb.overlayLabel);
      bb.uniforms.uTexB.value = newTex;
      if (oldTex && !fallbackPosters.includes(oldTex as THREE.CanvasTexture)) {
        oldTex.dispose();
      }
    }
  };

  const update = (time: number, dt: number, traffic: TrafficState) => {
    wetUniforms.uTime.value = time;
    ticker.update(dt);

    // 1. 全城 15 块 360° 巨幕流光波浪切换
    for (const bb of billboards) {
      bb.uniforms.uTime.value = time;
      const localMix = THREE.MathUtils.clamp((heroProgress - bb.delay * 0.55) / 0.55, 0, 1);
      bb.uniforms.uMix.value += (localMix - bb.uniforms.uMix.value) * Math.min(1, dt * 6.5);
    }

    // 2. 高架桥 JR 山手线亮灯电车定时缓缓驶过！
    if (jrTrain) {
      jrTrainX += 11.5 * dt;
      if (jrTrainX > 78) jrTrainX = -78;
      jrTrain.position.x = jrTrainX;
    }

    // 3. 真实三相位车行灯（含黄灯与全红缓冲）+ 行人过街灯（含清场闪烁！）
    const flashOn = Math.floor(time * 5) % 2 === 0;
    for (const sig of trafficSignals) {
      const carGreen = sig.axis === 'ew' ? traffic.ewCarGreen : traffic.nsCarGreen;
      const carYellow = sig.axis === 'ew' ? traffic.ewCarYellow : traffic.nsCarYellow;

      sig.greenMat.color.setHex(carGreen ? 0x26ff9c : 0x0e241a);
      sig.yellowMat.color.setHex(carYellow ? 0xffcc22 : 0x261f0d);
      sig.redMat.color.setHex(!carGreen && !carYellow ? 0xff2845 : 0x2b0b12);

      const pedGreenLit = traffic.pedWalkGreen || (traffic.pedFlashing && flashOn);
      sig.pedGreenMat.color.setHex(pedGreenLit ? 0x22ff99 : 0x0c2418);
      sig.pedRedMat.color.setHex(!traffic.pedWalkGreen && !traffic.pedFlashing ? 0xff2a44 : 0x2b0b12);
    }
  };

  return {
    root,
    ticker,
    billboards,
    trafficSignals,
    readyPromise,
    setHeroTransition,
    setAmbientAdVariant,
    applyHeroImages,
    update,
  };
}
