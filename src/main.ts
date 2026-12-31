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
import { prefetchFirstEncryptedPoster, unlockEncryptedPosters } from './utils/posterCrypto';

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

function waitForAuthUnlock(onBeforeVerify?: () => void): Promise<HTMLImageElement[]> {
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
      onBeforeVerify?.();
      authSubmit.disabled = true;
      authSubmit.textContent = '正在验证并解密…';
      if (authError) authError.textContent = '';

      try {
        const imgs = await unlockEncryptedPosters(DEFAULT_POSTER_URLS, authInput.value);
        authOverlay.classList.add('is-done');
        window.setTimeout(() => authOverlay.remove(), 680);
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

async function start() {
  const container = document.getElementById('app');
  if (!container) return;

  const loadingOverlay = document.getElementById('loading-overlay');
  const loadingBarFill = document.getElementById('loading-bar-fill');
  const loadingPct = document.getElementById('loading-pct');
  const loadingSub = document.getElementById('loading-sub');

  let maxProgress = 8;
  let modelsReady = false;

  const setProgress = (pct: number, label?: string) => {
    maxProgress = Math.max(maxProgress, Math.min(100, Math.round(pct)));
    if (loadingBarFill) loadingBarFill.style.width = `${maxProgress}%`;
    if (loadingPct) loadingPct.textContent = `${maxProgress}%`;
    if (label && loadingSub) loadingSub.textContent = label;
  };

  THREE.DefaultLoadingManager.onProgress = (_url, loaded, total) => {
    if (total > 0) {
      setProgress(10 + (loaded / total) * 86, '正在加载街景建筑与雨夜光影…');
    }
  };

  // 一打开网页（用户输入口令期间），立刻在后台静默预下载大楼、街道、车流与首张密文（无任何明文照片）
  prefetchFirstEncryptedPoster(DEFAULT_POSTER_URLS[0]);

  const rig = createCinematicRig(container);
  const world = buildShibuyaWorld(rig.scene);
  const livingCity = buildLivingCity(rig.scene);
  const audio = new AmbientAudioEngine();
  const fx = buildFxSystem(rig.scene, () => audio.playFireworkBurst());

  world.ticker.setConfig('小怡', '天天开心');

  const onResize = () => rig.resize(window.innerWidth, window.innerHeight);
  window.addEventListener('resize', onResize);

  const sceneReadyPromise = Promise.allSettled([world.readyPromise, livingCity.readyPromise]).then(() => {
    modelsReady = true;
    setProgress(98, '街景建筑已就绪');
  });

  // 等待用户输入正确口令并完成 6 张照片本地解密（点击提交的同步手势中提前解锁浏览器音频上下文）
  const unlockedPosters = await waitForAuthUnlock(() => audio.prime());

  const defaultLoadedImages: HTMLImageElement[] = unlockedPosters;
  if (defaultLoadedImages.length > 0) {
    world.applyHeroImages(defaultLoadedImages);
  }

  // 若输入口令期间后台尚未全部下完，再显示衔接后的进度条等待彻底就绪；若已下完则直接秒开亮屏
  if (!modelsReady) {
    loadingOverlay?.classList.remove('is-hidden');
    setProgress(maxProgress, '口令通过，正在点亮最后街景细节…');
    const safetyTimer = window.setTimeout(() => {
      modelsReady = true;
    }, 60000);
    await Promise.race([
      sceneReadyPromise,
      new Promise<void>((r) => {
        const check = () => (modelsReady ? r() : window.setTimeout(check, 60));
        check();
      }),
    ]);
    window.clearTimeout(safetyTimer);
    setProgress(100, '涩谷雨夜已点亮');
    loadingOverlay?.classList.add('is-done');
    window.setTimeout(() => loadingOverlay?.remove(), 680);
  } else {
    loadingOverlay?.remove();
  }

  // 2. 演出导演时间轴（从解锁这一刻正式起算：开场直接全城亮起小怡 6 图 + 黑金字幕，6.5 秒后高空烟花）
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

  // 口令解锁进入后默认直接开启自然雨声（并在用户首次触碰画面时兜底恢复可能被系统挂起的音频）
  audio.setEnabled(true);
  panel.setAudioEnabled(audio.isEnabled);
  window.addEventListener('pointerdown', () => audio.resumeIfEnabled(), { passive: true });

  rig.renderer.domElement.addEventListener('dblclick', () => {
    fx.launchFirework((Math.random() - 0.5) * 28, -36 - Math.random() * 16);
  });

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

  // 4. 预热一帧确保大楼与纹理同步亮出，然后启动 60fps 主渲染循环
  const traffic0 = computeTrafficState(0);
  director.update(0, 0.016);
  world.update(0, 0.016, traffic0);
  livingCity.update(0, 0.016, traffic0);
  fx.update(0, 0.016, rig.camera.position);
  rig.update(0, 0.016, 0, fx.flashColor);
  rig.render();

  const clock = new THREE.Clock();
  let elapsed = 0;

  const animate = () => {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    elapsed += dt;
    showTime += dt;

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

void start();
