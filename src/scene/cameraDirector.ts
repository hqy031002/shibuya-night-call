import * as THREE from 'three';

export type CameraPreset = 'auto' | 'crossing' | 'qfront' | 'neon' | 'south' | 'firework' | 'free';

interface KeyframePose {
  t: number;
  pos: THREE.Vector3;
  lookAt: THREE.Vector3;
  fov: number;
}

export interface CameraDirector {
  mode: CameraPreset;
  setMode: (mode: CameraPreset) => void;
  setShowTime: (t: number) => void;
  update: (showTime: number, dt: number) => void;
  dispose: () => void;
}

/** 极简黑金全城应援电影巡航关键帧（精准对齐一拖二新格局与 360° 15 块巨幕） */
const CINEMATIC_KEYFRAMES: KeyframePose[] = [
  // 开场黄金广角：正对正北 QFRONT 小怡主巨幕 + 黑金跑马灯 + 湿路金色倒影 + 东西/分流大道流畅车流
  { t: 0, pos: new THREE.Vector3(-1.2, 2.35, 22.0), lookAt: new THREE.Vector3(0.0, 14.2, -26.0), fov: 50 },
  { t: 6.5, pos: new THREE.Vector3(2.2, 2.3, 14.5), lookAt: new THREE.Vector3(0.0, 16.5, -27.5), fov: 50 },
  // 推近仰拍 QFRONT 三面联动巨幕与鎏金烟花升空
  { t: 13.0, pos: new THREE.Vector3(0.8, 2.4, 2.5), lookAt: new THREE.Vector3(0.0, 19.5, -28.0), fov: 52 },
  // 缓扫西侧 Rakuten & FRUITS PARLOR 小怡巨幕
  { t: 19.0, pos: new THREE.Vector3(6.5, 2.45, 7.5), lookAt: new THREE.Vector3(-24.0, 15.5, -20.0), fov: 51 },
  // 缓扫东侧 SEIBU / MAGNET / 东南转角楼小怡巨幕
  { t: 25.0, pos: new THREE.Vector3(-6.5, 2.45, 8.5), lookAt: new THREE.Vector3(26.0, 16.0, -10.0), fov: 51 },
  // 360° 环视南侧 JR 高架桥、电车与南侧商厦小怡巨幕
  { t: 31.0, pos: new THREE.Vector3(0.0, 2.6, -8.5), lookAt: new THREE.Vector3(0.0, 15.0, 36.0), fov: 54 },
  // 回到经典大广角仰望全城巨幕与漫天鎏金烟花！
  { t: 38.0, pos: new THREE.Vector3(-1.8, 2.3, 24.0), lookAt: new THREE.Vector3(0.0, 24.0, -28.0), fov: 58 },
  { t: 46.0, pos: new THREE.Vector3(3.0, 2.35, 23.5), lookAt: new THREE.Vector3(0.0, 24.5, -28.0), fov: 58 },
];

const STATIC_PRESETS: Record<Exclude<CameraPreset, 'auto' | 'free'>, { pos: THREE.Vector3; lookAt: THREE.Vector3; fov: number }> = {
  crossing: {
    pos: new THREE.Vector3(-1.2, 2.35, 22.0),
    lookAt: new THREE.Vector3(0.0, 14.2, -26.0),
    fov: 50,
  },
  qfront: {
    pos: new THREE.Vector3(0.6, 2.35, 2.0),
    lookAt: new THREE.Vector3(0.0, 19.0, -28.0),
    fov: 52,
  },
  neon: {
    pos: new THREE.Vector3(8.5, 2.4, 9.0),
    lookAt: new THREE.Vector3(-24.0, 15.0, -20.0),
    fov: 51,
  },
  south: {
    pos: new THREE.Vector3(0.0, 2.5, -10.0),
    lookAt: new THREE.Vector3(0.0, 14.0, 38.0),
    fov: 54,
  },
  firework: {
    pos: new THREE.Vector3(-1.6, 2.3, 24.0),
    lookAt: new THREE.Vector3(0.0, 25.0, -28.0),
    fov: 59,
  },
};

export function createCameraDirector(
  camera: THREE.PerspectiveCamera,
  domElement: HTMLElement,
  onUserTakeControl?: () => void
): CameraDirector {
  let mode: CameraPreset = 'auto';
  const currentPos = camera.position.clone();
  const currentLook = new THREE.Vector3(0, 12, -22);
  let currentFov = camera.fov;

  // 自由漫游状态（欧拉角 + 目标位置）
  let yaw = 0;
  let pitch = 0.22;
  let isDragging = false;
  let lastX = 0;
  let lastY = 0;
  const pressedKeys = new Set<string>();

  const syncFreeAnglesFromCamera = () => {
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    yaw = Math.atan2(-dir.x, -dir.z);
    pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -0.85, 0.88));
  };

  const enterFreeMode = () => {
    if (mode !== 'free') {
      syncFreeAnglesFromCamera();
      mode = 'free';
      onUserTakeControl?.();
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    isDragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    domElement.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!isDragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    if (Math.abs(dx) + Math.abs(dy) > 1.5) {
      enterFreeMode();
    }
    yaw -= dx * 0.0042;
    pitch = THREE.MathUtils.clamp(pitch - dy * 0.0036, -0.35, 1.05);
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!isDragging) return;
    isDragging = false;
    if (domElement.hasPointerCapture(e.pointerId)) {
      domElement.releasePointerCapture(e.pointerId);
    }
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    enterFreeMode();
    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    currentPos.addScaledVector(forward, -e.deltaY * 0.014);
    clampWalkBounds(currentPos);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'q', 'e'].includes(k)) {
      enterFreeMode();
      pressedKeys.add(k);
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    pressedKeys.delete(e.key.toLowerCase());
  };

  const clampWalkBounds = (p: THREE.Vector3) => {
    p.x = THREE.MathUtils.clamp(p.x, -19.5, 19.5);
    p.z = THREE.MathUtils.clamp(p.z, -16.5, 24.5);
    p.y = THREE.MathUtils.clamp(p.y, 1.7, 18.0);
  };

  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('pointercancel', onPointerUp);
  domElement.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  const sampleCinematic = (showTime: number) => {
    const loopT = showTime <= 44 ? showTime : 26.5 + ((showTime - 26.5) % 17.5);
    let a = CINEMATIC_KEYFRAMES[0];
    let b = CINEMATIC_KEYFRAMES[CINEMATIC_KEYFRAMES.length - 1];
    for (let i = 0; i < CINEMATIC_KEYFRAMES.length - 1; i++) {
      if (loopT >= CINEMATIC_KEYFRAMES[i].t && loopT <= CINEMATIC_KEYFRAMES[i + 1].t) {
        a = CINEMATIC_KEYFRAMES[i];
        b = CINEMATIC_KEYFRAMES[i + 1];
        break;
      }
    }
    const span = Math.max(b.t - a.t, 0.001);
    const raw = THREE.MathUtils.clamp((loopT - a.t) / span, 0, 1);
    // Smoothstep 电影缓动，丝滑无机械感
    const s = raw * raw * (3 - 2 * raw);

    return {
      pos: a.pos.clone().lerp(b.pos, s),
      lookAt: a.lookAt.clone().lerp(b.lookAt, s),
      fov: THREE.MathUtils.lerp(a.fov, b.fov, s),
    };
  };

  const api: CameraDirector = {
    get mode() {
      return mode;
    },
    setMode(next) {
      mode = next;
      if (next === 'free') {
        syncFreeAnglesFromCamera();
      }
    },
    setShowTime(_t: number) {
      // 由主循环驱动 showTime
    },
    update(showTime: number, dt: number) {
      if (mode === 'free') {
        const moveSpeed = 9.5 * dt;
        const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));

        if (pressedKeys.has('w') || pressedKeys.has('arrowup')) currentPos.addScaledVector(forward, moveSpeed);
        if (pressedKeys.has('s') || pressedKeys.has('arrowdown')) currentPos.addScaledVector(forward, -moveSpeed);
        if (pressedKeys.has('d') || pressedKeys.has('arrowright')) currentPos.addScaledVector(right, moveSpeed);
        if (pressedKeys.has('a') || pressedKeys.has('arrowleft')) currentPos.addScaledVector(right, -moveSpeed);
        if (pressedKeys.has('e')) currentPos.y += moveSpeed * 0.65;
        if (pressedKeys.has('q')) currentPos.y -= moveSpeed * 0.65;
        clampWalkBounds(currentPos);

        const lookDir = new THREE.Vector3(
          -Math.sin(yaw) * Math.cos(pitch),
          Math.sin(pitch),
          -Math.cos(yaw) * Math.cos(pitch)
        );
        const targetLook = currentPos.clone().addScaledVector(lookDir, 20);
        camera.position.lerp(currentPos, Math.min(1, dt * 10));
        currentLook.lerp(targetLook, Math.min(1, dt * 14));
        camera.lookAt(currentLook);
        return;
      }

      const target =
        mode === 'auto'
          ? sampleCinematic(showTime)
          : STATIC_PRESETS[mode];

      // 轻微呼吸手持电影感
      const breathX = Math.sin(showTime * 0.65) * 0.14;
      const breathY = Math.cos(showTime * 0.9) * 0.06;
      const desiredPos = target.pos.clone();
      desiredPos.x += breathX;
      desiredPos.y += breathY;

      const smooth = Math.min(1, dt * 3.2);
      currentPos.lerp(desiredPos, smooth);
      currentLook.lerp(target.lookAt, smooth);
      currentFov += (target.fov - currentFov) * smooth;

      camera.position.copy(currentPos);
      camera.lookAt(currentLook);
      if (Math.abs(camera.fov - currentFov) > 0.05) {
        camera.fov = currentFov;
        camera.updateProjectionMatrix();
      }
    },
    dispose() {
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('pointermove', onPointerMove);
      domElement.removeEventListener('pointerup', onPointerUp);
      domElement.removeEventListener('pointercancel', onPointerUp);
      domElement.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    },
  };

  return api;
}
