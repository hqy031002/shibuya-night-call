import './style.css';
import * as THREE from 'three';
import { createCinematicRig } from './scene/renderRig';
import { buildShibuyaWorld } from './scene/shibuyaWorld';
import { buildLivingCity } from './scene/livingCity';
import { buildFxSystem } from './scene/fxSystem';
import { createCameraDirector } from './scene/cameraDirector';
import { computeTrafficState } from './scene/trafficState';
import { AmbientAudioEngine } from './audio/ambientAudio';
import { createControlPanel, type ShowAct } from './ui/controlPanel';
import { unlockEncryptedPosters } from './utils/posterCrypto';

const DEFAULT_POSTER_URLS = [
  './posters/xiaoyi_1.enc',
  './posters/xiaoyi_2.enc',
  './posters/xiaoyi_3.enc',
  './posters/xiaoyi_4.enc',
  './posters/xiaoyi_5.enc',
  './posters/xiaoyi_6.enc',
];

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function waitForAuthUnlock(): Promise<HTMLImageElement[]> {
  const authOverlay = document.getElementById('auth-overlay');
  const authCard = document.getElementById('auth-card');
  const authForm = document.getElementById('auth-form') as HTMLFormElement | null;
  const authInput = document.getElementById('auth-input') as HTMLInputElement | null;
  const authSubmit = document.getElementById('auth-submit') as HTMLButtonElement | null;
  const authToggleVis = document.getElementById('auth-toggle-vis') as HTMLButtonElement | null;
  const authError = document.getElementById('auth-error');

  if (!authOverlay || !authForm || !authInput || !authSubmit) {
    return Promise.resolve([]);
  }

  authToggleVis?.addEventListener('click', () => {
    const isPassword = authInput.type === 'password';
    authInput.type = isPassword ? 'text' : 'password';
    authToggleVis.textContent = isPassword ? '隐藏' : '显示';
  });

  window.setTimeout(() => authInput.focus(), 120);

  return new Promise((resolve) => {
    let busy = false;
    authForm.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (busy) return;
      busy = true;
      authSubmit.disabled = true;
      authSubmit.textContent = '正在验证并解密…';
      if (authError) authError.textContent = '';

      try {
        const imgs = await unlockEncryptedPosters(DEFAULT_POSTER_URLS, authInput.value);
        authOverlay.classList.add('is-done');
        window.setTimeout(() => authOverlay.remove(), 700);
        resolve(imgs);
      } catch (err) {
        if (authError) {
          authError.textContent = err instanceof Error ? err.message : '口令验证失败，请重试';
        }
        if (authCard) {
          authCard.classList.remove('is-shake');
          void authCard.offsetWidth;
          authCard.classList.add('is-shake');
        }
        authInput.select();
        authInput.focus();
      } finally {
        busy = false;
        authSubmit.disabled = false;
        authSubmit.textContent = '解锁并点亮全城';
      }
    });
  });
}

async function bootstrap(unlockedPosters: HTMLImageElement[]) {
  const container = document.getElementById('app');
  if (!container) return;

  const loadingOverlay = document.getElementById('loading-overlay');
  loadingOverlay?.classList.remove('is-hidden');
  const loadingBarFill = document.getElementById('loading-bar-fill');
  const loadingPct = document.getElementById('loading-pct');
  const loadingSub = document.getElementById('loading-sub');
  let maxProgress = 12;
  const setProgress = (pct: number, label?: string) => {
    maxProgress = Math.max(maxProgress, Math.min(100, Math.round(pct)));
    if (loadingBarFill) loadingBarFill.style.width = `${maxProgress}%`;
    if (loadingPct) loadingPct.textContent = `${maxProgress}%`;
    if (label && loadingSub) loadingSub.textContent = label;
  };
  setProgress(12, '口令验证通过，正在加载街景建筑与雨夜光影…');

  const hideLoadingOverlay = () => {
    setProgress(100, '涩谷雨夜已点亮');
    if (loadingOverlay && !loadingOverlay.classList.contains('is-done')) {
      window.setTimeout(() => loadingOverlay.classList.add('is-done'), 180);
    }
  };

  THREE.DefaultLoadingManager.onProgress = (_url, loaded, total) => {
    if (total > 0) {
      setProgress(12 + (loaded / total) * 85, '正在加载街景建筑与雨夜光影…');
    }
  };

  // 1. 构建电影渲染管线、涩谷地标世界、动态人车与天气烟花特效
  const rig = createCinematicRig(container);
  const world = buildShibuyaWorld(rig.scene);
  const livingCity = buildLivingCity(rig.scene);
  const audio = new AmbientAudioEngine();
  const fx = buildFxSystem(rig.scene, () => audio.playFireworkBurst());

  world.ticker.setConfig('小怡', '天天开心');

  // 使用已解密的小怡 6 张高清写真海报铺满全城 15 块 360° 巨幕
  const defaultLoadedImages: HTMLImageElement[] = unlockedPosters;
  if (defaultLoadedImages.length > 0) {
    world.applyHeroImages(defaultLoadedImages);
  }

  // 待核心场景及人车全部就绪（或 15 秒兜底）后平滑淡出黑金遮罩
  const fallbackTimer = window.setTimeout(hideLoadingOverlay, 15000);
  void Promise.allSettled([world.readyPromise, livingCity.readyPromise]).then(() => {
    window.clearTimeout(fallbackTimer);
    hideLoadingOverlay();
  });

  // 2. 演出导演时间轴（一开场直接全城亮起小怡 6 图 + 黑金字幕，6.5 秒后自动绽放高空鎏金烟花！）
  let showTime = 0;
  let currentAct: ShowAct = 2;
  let manualActOverride: ShowAct | null = null;

  const director = createCameraDirector(rig.camera, rig.renderer.domElement, () => {
    panel.setActiveCamera('free');
  });

  const applyAct = (act: ShowAct, jumpTimeline = false) => {
    currentAct = act;
    panel.setActiveAct(act);
    if (jumpTimeline) {
      manualActOverride = act;
      if (act === 1) showTime = 1.0;
      if (act === 2) showTime = 13.5;
      if (act === 3) showTime = 26.5;
    }

    if (act === 1) {
      world.setHeroTransition(0);
      fx.setBubblesEnabled(false);
      fx.setFireworksAuto(false);
      fx.clearFireworks();
    } else if (act === 2) {
      world.setHeroTransition(1);
      fx.setBubblesEnabled(true);
      fx.setFireworksAuto(false);
      fx.clearFireworks();
    } else {
      world.setHeroTransition(1);
      fx.setBubblesEnabled(true);
      fx.setFireworksAuto(true);
    }
  };

  // 3. 挂载极简沉浸交互控制面板
  const panel = createControlPanel({
    onSelectAct: (act) => {
      applyAct(act, true);
      if (act === 3) {
        fx.launchFirework(-8, -42);
        fx.launchFirework(9, -46);
      }
    },
    onSelectCamera: (preset) => {
      if (preset === 'auto') {
        manualActOverride = null;
      }
      director.setMode(preset);
      panel.setActiveCamera(preset);
    },
    onUpdateText: (heroName, message) => {
      world.ticker.setConfig(heroName, message);
    },
    onUploadFiles: async (files) => {
      const urls = Array.from(files).map((f) => URL.createObjectURL(f));
      try {
        const imgs = await Promise.all(urls.map((u) => loadImage(u)));
        world.applyHeroImages(imgs);
        panel.setUploadedCount(imgs.length);
        if (currentAct === 1) {
          applyAct(2, true);
        }
      } finally {
        urls.forEach((u) => URL.revokeObjectURL(u));
      }
    },
    onResetDefaultPosters: () => {
      if (defaultLoadedImages.length > 0) {
        world.applyHeroImages(defaultLoadedImages);
      }
    },
    onLaunchFirework: () => {
      fx.launchFirework((Math.random() - 0.5) * 32, -38 - Math.random() * 18);
    },
    onToggleAudio: () => audio.toggle(),
  });

  applyAct(2, false);
  panel.setActiveCamera('auto');

  // 双击画布直接发射礼花烟花
  rig.renderer.domElement.addEventListener('dblclick', () => {
    fx.launchFirework((Math.random() - 0.5) * 28, -36 - Math.random() * 16);
  });

  // 暴露调试辅助钩子（便于自动演示或外部脚本跳转指定幕/机位）
  (window as unknown as Record<string, unknown>).__SHIBUYA__ = {
    setAct: (act: ShowAct) => applyAct(act, true),
    setCamera: (preset: Parameters<typeof director.setMode>[0]) => {
      director.setMode(preset);
      panel.setActiveCamera(preset);
    },
    launchFirework: () => {
      fx.launchFirework(-10, -40);
      fx.launchFirework(8, -44);
      fx.launchFirework(0, -38);
    },
  };

  // 4. 响应窗口尺寸变化
  const onResize = () => rig.resize(window.innerWidth, window.innerHeight);
  window.addEventListener('resize', onResize);

  // 5. 主渲染循环（60fps 电影级更新）
  const clock = new THREE.Clock();
  let elapsed = 0;

  const animate = () => {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    elapsed += dt;
    showTime += dt;

    // 自动导演推进（开场即全城展示小怡 6 张海报，6.5 秒后自动升起高空鎏金烟花进入高潮！）
    if (manualActOverride === null) {
      if (showTime < 6.5) {
        if (currentAct !== 2) applyAct(2, false);
        world.setHeroTransition(1);
      } else {
        if (currentAct !== 3) {
          applyAct(3, false);
          fx.launchFirework(-10, -44);
          fx.launchFirework(10, -46);
        }
        world.setHeroTransition(1);
      }
    } else if (manualActOverride === 1) {
      world.setAmbientAdVariant(Math.floor(elapsed / 5.5) % 2 === 0 ? 'kamakura' : 'yozakura');
    }

    const traffic = computeTrafficState(elapsed);
    director.update(showTime, dt);
    world.update(elapsed, dt, traffic);
    livingCity.update(elapsed, dt, traffic);
    fx.update(elapsed, dt, rig.camera.position);
    rig.update(elapsed, dt, fx.fireworkFlash, fx.flashColor);
    rig.render();
  };

  animate();
}

async function start() {
  const unlockedPosters = await waitForAuthUnlock();
  await bootstrap(unlockedPosters);
}

void start();
