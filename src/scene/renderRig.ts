import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface CinematicRig {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  composer: EffectComposer;
  bloomPass: UnrealBloomPass;
  skyMesh: THREE.Mesh;
  skyUniforms: {
    uTime: { value: number };
    uFlash: { value: number };
    uFlashColor: { value: THREE.Color };
  };
  streetBounceLight: THREE.PointLight;
  fireworkLight: THREE.PointLight;
  update: (time: number, dt: number, fireworkFlash: number, flashColor: THREE.Color) => void;
  resize: (width: number, height: number) => void;
  render: () => void;
  dispose: () => void;
}

/** 电影暗角 + 极细微胶片质感着色器（保持画面通透不发灰） */
const FilmVignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignetteStrength: { value: 0.34 },
    uGrainStrength: { value: 0.018 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignetteStrength;
    uniform float uGrainStrength;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main() {
      vec4 col = texture2D(tDiffuse, vUv);
      vec2 centered = vUv - 0.5;
      float dist = length(centered * vec2(1.15, 0.95));
      float vig = smoothstep(0.42, 1.05, dist);
      col.rgb *= (1.0 - vig * uVignetteStrength);

      float grain = (hash(vUv * vec2(1280.0, 720.0) + fract(uTime) * 37.0) - 0.5) * uGrainStrength;
      col.rgb += grain;

      gl_FragColor = col;
    }
  `,
};

/** 东京雨夜深靛蓝大气夜空穹顶（带薄云层次与烟花天光反射） */
function createRainyNightSky() {
  const skyUniforms = {
    uTime: { value: 0 },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Color(0xffd27d) },
  };

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uFlash;
      uniform vec3 uFlashColor;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);

        // 极简高冷黑金雨夜深炭黑蓝天幕（压暗底色，烘托巨幕与鎏金烟花）
        vec3 horizonCol = vec3(0.032, 0.042, 0.068);
        vec3 midCol = vec3(0.015, 0.022, 0.042);
        vec3 zenithCol = vec3(0.006, 0.009, 0.018);

        vec3 col = mix(horizonCol, midCol, smoothstep(0.0, 0.28, h));
        col = mix(col, zenithCol, smoothstep(0.22, 0.85, h));

        // 缓缓流动的雨夜低云，受都市霓虹微弱底照
        vec2 cloudUv = dir.xz / (h + 0.22) * 1.45 + vec2(uTime * 0.012, uTime * 0.006);
        float clouds = fbm(cloudUv);
        float cloudMask = smoothstep(0.38, 0.78, clouds) * smoothstep(0.02, 0.35, h) * (1.0 - smoothstep(0.65, 1.0, h));
        vec3 cloudLit = vec3(0.09, 0.145, 0.28) + uFlashColor * uFlash * 0.08;
        col = mix(col, cloudLit, cloudMask * 0.36);

        // 地平线都市散射暖紫微光（严格保住深靛蓝夜空，绝不被烟花洗灰）
        float cityGlow = pow(1.0 - h, 4.5);
        col += vec3(0.055, 0.072, 0.14) * cityGlow;
        col += uFlashColor * uFlash * 0.032 * smoothstep(0.1, 0.75, h);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(220, 32, 20), mat);
  return { skyMesh, skyUniforms };
}

export function createCinematicRig(container: HTMLElement): CinematicRig {
  const width = Math.max(container.clientWidth, 1);
  const height = Math.max(container.clientHeight, 1);

  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || width < 768;
  const maxDpr = isMobile ? 1.5 : 2;

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    stencil: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  renderer.setSize(width, height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  // 东京实拍电影雨夜风：偏克制的自然曝光与低雾度，突出建筑立体材质与冷暖对比
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = false;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070c);
  scene.fog = new THREE.FogExp2(0x070a12, 0.0072);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.05).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.52;

  const { skyMesh, skyUniforms } = createRainyNightSky();
  scene.add(skyMesh);

  const camera = new THREE.PerspectiveCamera(48, width / height, 0.15, 360);
  camera.position.set(0.5, 1.85, 22.5);

  // 冷蓝夜空半球填充光，防止建筑暗面死黑
  const hemiLight = new THREE.HemisphereLight(0x5f84cc, 0x1a1e2e, 0.85);
  scene.add(hemiLight);

  // 柔和月光/雨夜高空方向光，勾勒楼顶与人物轮廓
  const moonLight = new THREE.DirectionalLight(0x88b4ff, 0.72);
  moonLight.position.set(-28, 48, 22);
  scene.add(moonLight);

  // 路口星巴克与大屏投射下来的暖冷混合漫射光
  const streetBounceLight = new THREE.PointLight(0x9ec5ff, 38, 65, 1.45);
  streetBounceLight.position.set(0, 14, -8);
  scene.add(streetBounceLight);

  // 实体 3D 星巴克室内暖琥珀光源（柔和不过曝，清晰衬托 3D 木书架与垂吊灯！）
  const starbucksWarmLight = new THREE.PointLight(0xffad58, 18, 28, 1.6);
  starbucksWarmLight.position.set(1.6, 3.2, -21.5);
  scene.add(starbucksWarmLight);

  // 二层 SHARE LOUNGE 室内冷蓝暖紫光源
  const loungeLight = new THREE.PointLight(0x7c8eff, 11, 24, 1.6);
  loungeLight.position.set(1.6, 7.6, -21.5);
  scene.add(loungeLight);

  // 左侧霓虹区克制洋红/暖橙补光
  const leftNeonLight = new THREE.PointLight(0xff6b9d, 16, 34, 1.6);
  leftNeonLight.position.set(-16, 11, -12);
  scene.add(leftNeonLight);

  // 烟花高空动态闪光
  const fireworkLight = new THREE.PointLight(0xffd27d, 0, 160, 1.2);
  fireworkLight.position.set(0, 44, -22);
  scene.add(fireworkLight);

  // 电影后期管线：主场景 -> 精准柔和泛光 -> 暗角胶片 -> OutputPass（正确执行 ACES + sRGB）
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  composer.setSize(width, height);

  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    0.36, // 东京电影实拍级克制霓虹泛光，绝不过曝塑料化
    0.52,
    0.86
  );
  const vignettePass = new ShaderPass(FilmVignetteShader);
  const outputPass = new OutputPass();

  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(vignettePass);
  composer.addPass(outputPass);

  const update = (time: number, _dt: number, fireworkFlash: number, flashColor: THREE.Color) => {
    skyUniforms.uTime.value = time;
    skyUniforms.uFlash.value = fireworkFlash;
    skyUniforms.uFlashColor.value.copy(flashColor);
    vignettePass.uniforms.uTime.value = time;

    fireworkLight.intensity = fireworkFlash * 52;
    fireworkLight.color.copy(flashColor);
    // 大屏微弱呼吸感补光
    streetBounceLight.intensity = 36 + Math.sin(time * 1.4) * 3.5;
  };

  const resize = (nextW: number, nextH: number) => {
    const w = Math.max(nextW, 1);
    const h = Math.max(nextH, 1);
    const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || w < 768;
    const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    bloomPass.resolution.set(w, h);
  };

  const render = () => {
    composer.render();
  };

  const dispose = () => {
    envTex.dispose();
    pmrem.dispose();
    composer.dispose();
    renderer.dispose();
    if (renderer.domElement.parentElement === container) {
      container.removeChild(renderer.domElement);
    }
  };

  return {
    renderer,
    scene,
    camera,
    composer,
    bloomPass,
    skyMesh,
    skyUniforms,
    streetBounceLight,
    fireworkLight,
    update,
    resize,
    render,
    dispose,
  };
}
