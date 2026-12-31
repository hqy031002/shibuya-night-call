import * as THREE from 'three';

interface BubbleItem {
  mesh: THREE.Mesh;
  baseX: number;
  baseZ: number;
  y: number;
  speed: number;
  wobbleAmp: number;
  wobbleFreq: number;
  phase: number;
  baseScale: number;
}

interface FireworkSpark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  color: THREE.Color;
  size: number;
}

interface FireworkRocket {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  targetY: number;
  color: THREE.Color;
}

export interface FxSystem {
  root: THREE.Group;
  fireworkFlash: number;
  flashColor: THREE.Color;
  setBubblesEnabled: (enabled: boolean) => void;
  setFireworksAuto: (enabled: boolean) => void;
  clearFireworks: () => void;
  launchFirework: (customX?: number, customZ?: number) => void;
  update: (time: number, dt: number, cameraPos: THREE.Vector3) => void;
}

/** 极简黑金大片鎏金微光粒子材质（替代高饱和彩色肥皂泡，高级不抢镜） */
function createBubbleMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uOpacity: { value: 0 },
      uTime: { value: 0 },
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
      uniform float uOpacity;
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float ndv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
        float core = pow(ndv, 2.2);
        float rim = pow(1.0 - ndv, 2.6);
        vec3 gold = mix(vec3(0.95, 0.76, 0.36), vec3(1.0, 0.94, 0.78), core);
        float pulse = 0.78 + 0.22 * sin(uTime * 2.2 + ndv * 3.0);
        vec3 col = gold * (core * 0.95 + rim * 0.65) * pulse;
        float alpha = clamp((core * 0.55 + rim * 0.35) * uOpacity, 0.0, 0.68);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/** 柔和发光圆点精灵贴图（用于烟花火星） */
function createSparkSpriteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.28, 'rgba(255, 244, 210, 0.92)');
  g.addColorStop(0.62, 'rgba(255, 200, 120, 0.32)');
  g.addColorStop(1, 'rgba(255, 160, 80, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export function buildFxSystem(
  scene: THREE.Scene,
  onFireworkBurst?: () => void
): FxSystem {
  const root = new THREE.Group();
  scene.add(root);

  // =========================================================================
  // 1. 电影级 3 层景深斜向雨幕（2800 条细密雨丝，近亮远柔层次感拉满）
  // =========================================================================
  const rainCount = 2800;
  const rainPositions = new Float32Array(rainCount * 2 * 3);
  const rainSpeeds = new Float32Array(rainCount);
  const rainSpan = 64;
  const rainHeight = 48;

  for (let i = 0; i < rainCount; i++) {
    const x = (Math.random() - 0.5) * rainSpan;
    const y = Math.random() * rainHeight;
    const z = (Math.random() - 0.5) * rainSpan;
    const layer = i % 3;
    const len = layer === 0 ? 0.85 + Math.random() * 0.8 : layer === 1 ? 0.55 + Math.random() * 0.6 : 0.38 + Math.random() * 0.45;
    const idx = i * 6;
    rainPositions[idx] = x;
    rainPositions[idx + 1] = y;
    rainPositions[idx + 2] = z;
    rainPositions[idx + 3] = x - 0.14;
    rainPositions[idx + 4] = y - len;
    rainPositions[idx + 5] = z + 0.06;
    rainSpeeds[i] = (layer === 0 ? 29 : layer === 1 ? 23 : 18) + Math.random() * 10;
  }

  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xc2d0e6,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  root.add(rainLines);

  // =========================================================================
  // 2. 梦幻彩虹玻璃气泡（Bubbles）
  // =========================================================================
  const bubbleMat = createBubbleMaterial();
  const bubbleGeo = new THREE.SphereGeometry(0.11, 10, 8);
  const bubbles: BubbleItem[] = [];

  for (let i = 0; i < 42; i++) {
    const mesh = new THREE.Mesh(bubbleGeo, bubbleMat);
    const baseScale = 0.45 + Math.random() * 0.95;
    mesh.scale.setScalar(baseScale);
    const item: BubbleItem = {
      mesh,
      baseX: (Math.random() - 0.5) * 34,
      baseZ: -16 + Math.random() * 34,
      y: 1.5 + Math.random() * 28,
      speed: 0.9 + Math.random() * 1.2,
      wobbleAmp: 0.5 + Math.random() * 1.1,
      wobbleFreq: 0.6 + Math.random() * 0.9,
      phase: Math.random() * Math.PI * 2,
      baseScale,
    };
    mesh.position.set(item.baseX, item.y, item.baseZ);
    root.add(mesh);
    bubbles.push(item);
  }

  let bubblesEnabled = false;
  let bubbleOpacity = 0;

  // =========================================================================
  // 3. 跨年高空礼花烟花系统（物理重力拖尾 + 绚烂辐射菊花爆裂）
  // =========================================================================
  const maxSparks = 4200;
  const sparkPositions = new Float32Array(maxSparks * 3);
  const sparkColors = new Float32Array(maxSparks * 3);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkColors, 3));

  const sparkMat = new THREE.PointsMaterial({
    size: 1.25,
    map: createSparkSpriteTexture(),
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.frustumCulled = false;
  root.add(sparkPoints);

  // 火星拖尾短线段，让菊花礼花极具真实长曝光拖尾感！
  const trailPositions = new Float32Array(maxSparks * 2 * 3);
  const trailColors = new Float32Array(maxSparks * 2 * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
  const trailMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const trailLines = new THREE.LineSegments(trailGeo, trailMat);
  trailLines.frustumCulled = false;
  root.add(trailLines);

  const rockets: FireworkRocket[] = [];
  const sparks: FireworkSpark[] = [];
  const fireworkPalettes = [
    [0xffdf85, 0xefb248, 0xfff7dc], // 高定璀璨香槟金
    [0xf7cf74, 0xd89638, 0xfff2cc], // 暖鎏金菊花瀑布
    [0xffe8b6, 0xe8b97a, 0xffffff], // 铂金暖白星瀑
    [0xf5c89f, 0xd9a16c, 0xfff3de], // 极克制玫瑰香槟金
  ];

  let fireworksAuto = false;
  let autoCooldown = 0.4;
  let fireworkFlash = 0;
  const flashColor = new THREE.Color(0xffd27d);

  const burstAt = (x: number, y: number, z: number, primaryColor: THREE.Color) => {
    const palette = fireworkPalettes[Math.floor(Math.random() * fireworkPalettes.length)];
    const count = 290 + Math.floor(Math.random() * 90);
    const ringStyle = Math.random() < 0.22;

    // 外层垂落香槟金大菊花 + 内层暖白子母芯（双层日本花火瀑布层次！）
    for (let i = 0; i < count; i++) {
      if (sparks.length >= maxSparks - 20) sparks.shift();

      let dx: number;
      let dy: number;
      let dz: number;
      const isInnerCore = i < count * 0.28;
      if (ringStyle && !isInnerCore) {
        const a = (i / count) * Math.PI * 2;
        dx = Math.cos(a) * 0.96;
        dy = (Math.random() - 0.5) * 0.20;
        dz = Math.sin(a) * 0.96;
      } else {
        const u = Math.random() * 2 - 1;
        const theta = Math.random() * Math.PI * 2;
        const r = Math.sqrt(1 - u * u);
        dx = r * Math.cos(theta);
        dy = u;
        dz = r * Math.sin(theta);
      }

      const speed = isInnerCore
        ? 8.5 + Math.random() * 5.5
        : (ringStyle ? 23 : 17.5) + Math.random() * 15.5;
      const cHex = isInnerCore ? palette[2] : palette[Math.floor(Math.random() * 2)];
      sparks.push({
        x,
        y,
        z,
        vx: dx * speed,
        vy: dy * speed + (isInnerCore ? 1.8 : 3.4),
        vz: dz * speed,
        age: 0,
        life: (isInnerCore ? 1.45 : 2.35) + Math.random() * 1.35,
        color: new THREE.Color(cHex),
        size: (isInnerCore ? 1.15 : 0.95) + Math.random() * 0.72,
      });
    }

    fireworkFlash = Math.min(1.0, fireworkFlash + 0.72);
    flashColor.copy(primaryColor);
    onFireworkBurst?.();
  };

  const launchFirework = (customX?: number, customZ?: number) => {
    const palette = fireworkPalettes[Math.floor(Math.random() * fireworkPalettes.length)];
    const x = customX ?? (Math.random() - 0.5) * 38;
    const z = customZ ?? -34 - Math.random() * 16;
    rockets.push({
      x,
      y: 16,
      z,
      vx: (Math.random() - 0.5) * 2.0,
      vy: 30 + Math.random() * 10,
      vz: (Math.random() - 0.5) * 1.8,
      targetY: 44 + Math.random() * 14,
      color: new THREE.Color(palette[0]),
    });
  };

  const api: FxSystem = {
    root,
    fireworkFlash: 0,
    flashColor,
    setBubblesEnabled: (enabled) => {
      bubblesEnabled = enabled;
    },
    setFireworksAuto: (enabled) => {
      fireworksAuto = enabled;
      if (enabled) autoCooldown = Math.min(autoCooldown, 0.25);
    },
    clearFireworks: () => {
      rockets.length = 0;
      sparks.length = 0;
      fireworkFlash = 0;
      sparkGeo.setDrawRange(0, 0);
      trailGeo.setDrawRange(0, 0);
    },
    launchFirework,
    update: (time, dt, cameraPos) => {
      // 1. 更新斜向雨丝（始终在镜头周围循环下落）
      const rPos = rainGeo.attributes.position as THREE.BufferAttribute;
      const arr = rPos.array as Float32Array;
      const minX = cameraPos.x - rainSpan * 0.5;
      const maxX = cameraPos.x + rainSpan * 0.5;
      const minZ = cameraPos.z - rainSpan * 0.5;
      const maxZ = cameraPos.z + rainSpan * 0.5;

      for (let i = 0; i < rainCount; i++) {
        const idx = i * 6;
        const dy = rainSpeeds[i] * dt;
        const dx = -dy * 0.14;
        const dz = dy * 0.04;

        arr[idx] += dx;
        arr[idx + 1] -= dy;
        arr[idx + 2] += dz;
        arr[idx + 3] += dx;
        arr[idx + 4] -= dy;
        arr[idx + 5] += dz;

        if (arr[idx + 1] < 0) {
          const nx = minX + Math.random() * rainSpan;
          const ny = rainHeight * (0.75 + Math.random() * 0.35);
          const nz = minZ + Math.random() * rainSpan;
          const len = 0.72 + Math.random() * 0.72;
          arr[idx] = nx;
          arr[idx + 1] = ny;
          arr[idx + 2] = nz;
          arr[idx + 3] = nx - 0.14;
          arr[idx + 4] = ny - len;
          arr[idx + 5] = nz + 0.05;
        } else {
          // 保持雨区跟随漫游相机
          if (arr[idx] < minX) {
            arr[idx] += rainSpan;
            arr[idx + 3] += rainSpan;
          } else if (arr[idx] > maxX) {
            arr[idx] -= rainSpan;
            arr[idx + 3] -= rainSpan;
          }
          if (arr[idx + 2] < minZ) {
            arr[idx + 2] += rainSpan;
            arr[idx + 5] += rainSpan;
          } else if (arr[idx + 2] > maxZ) {
            arr[idx + 2] -= rainSpan;
            arr[idx + 5] -= rainSpan;
          }
        }
      }
      rPos.needsUpdate = true;

      // 2. 更新梦幻玻璃气泡
      const targetOp = bubblesEnabled ? 0.92 : 0;
      bubbleOpacity += (targetOp - bubbleOpacity) * Math.min(1, dt * 2.2);
      bubbleMat.uniforms.uOpacity.value = bubbleOpacity;
      bubbleMat.uniforms.uTime.value = time;

      if (bubbleOpacity > 0.01) {
        for (const b of bubbles) {
          b.mesh.visible = true;
          b.y += b.speed * dt;
          if (b.y > 32) {
            b.y = 1.2 + Math.random() * 2.5;
          }
          const wx = Math.sin(time * b.wobbleFreq + b.phase) * b.wobbleAmp;
          const wz = Math.cos(time * b.wobbleFreq * 0.8 + b.phase) * b.wobbleAmp;
          b.mesh.position.set(b.baseX + wx, b.y, b.baseZ + wz);
        }
      } else {
        for (const b of bubbles) b.mesh.visible = false;
      }

      // 3. 更新跨年礼花火箭与爆裂火星
      if (fireworksAuto) {
        autoCooldown -= dt;
        if (autoCooldown <= 0) {
          launchFirework();
          if (Math.random() < 0.42) {
            launchFirework((Math.random() - 0.5) * 34, -38 - Math.random() * 18);
          }
          autoCooldown = 1.05 + Math.random() * 1.15;
        }
      }

      for (let i = rockets.length - 1; i >= 0; i--) {
        const rk = rockets[i];
        rk.x += rk.vx * dt;
        rk.y += rk.vy * dt;
        rk.z += rk.vz * dt;
        rk.vy -= 5.8 * dt;

        // 升空金色尾焰火星
        if (sparks.length < maxSparks - 5) {
          sparks.push({
            x: rk.x,
            y: rk.y,
            z: rk.z,
            vx: (Math.random() - 0.5) * 1.2,
            vy: -2.5,
            vz: (Math.random() - 0.5) * 1.2,
            age: 0,
            life: 0.35,
            color: rk.color.clone(),
            size: 0.5,
          });
        }

        if (rk.y >= rk.targetY || rk.vy <= 1.5) {
          burstAt(rk.x, rk.y, rk.z, rk.color);
          rockets.splice(i, 1);
        }
      }

      // 写入点与拖尾顶点缓冲
      let count = 0;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.age += dt;
        if (s.age >= s.life) {
          sparks.splice(i, 1);
          continue;
        }
        const drag = Math.pow(0.28, dt);
        s.vx *= drag;
        s.vy = s.vy * drag - 5.2 * dt; // 真实重力下坠感
        s.vz *= drag;
        const prevX = s.x;
        const prevY = s.y;
        const prevZ = s.z;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;

        const fade = Math.pow(1 - s.age / s.life, 1.45);
        const flicker = 0.8 + 0.2 * Math.sin(time * 38 + i);
        const intensity = fade * flicker * 1.65;

        const pIdx = count * 3;
        sparkPositions[pIdx] = s.x;
        sparkPositions[pIdx + 1] = s.y;
        sparkPositions[pIdx + 2] = s.z;
        sparkColors[pIdx] = s.color.r * intensity;
        sparkColors[pIdx + 1] = s.color.g * intensity;
        sparkColors[pIdx + 2] = s.color.b * intensity;

        const tIdx = count * 6;
        trailPositions[tIdx] = s.x;
        trailPositions[tIdx + 1] = s.y;
        trailPositions[tIdx + 2] = s.z;
        trailPositions[tIdx + 3] = prevX - s.vx * 0.115;
        trailPositions[tIdx + 4] = prevY - s.vy * 0.115;
        trailPositions[tIdx + 5] = prevZ - s.vz * 0.115;

        trailColors[tIdx] = s.color.r * intensity;
        trailColors[tIdx + 1] = s.color.g * intensity;
        trailColors[tIdx + 2] = s.color.b * intensity;
        trailColors[tIdx + 3] = s.color.r * intensity * 0.12;
        trailColors[tIdx + 4] = s.color.g * intensity * 0.12;
        trailColors[tIdx + 5] = s.color.b * intensity * 0.12;

        count++;
      }

      sparkGeo.setDrawRange(0, count);
      (sparkGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (sparkGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;

      trailGeo.setDrawRange(0, count * 2);
      (trailGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (trailGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;

      // 烟花闪光自然衰减
      fireworkFlash = Math.max(0, fireworkFlash - dt * 1.85);
      api.fireworkFlash = fireworkFlash;
    },
  };

  return api;
}
