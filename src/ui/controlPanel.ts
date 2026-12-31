import type { CameraPreset } from '../scene/cameraDirector';

export type ShowAct = 1 | 2 | 3;

export interface ControlPanelCallbacks {
  onSelectAct: (act: ShowAct) => void;
  onSelectCamera: (preset: CameraPreset) => void;
  onUpdateText: (heroName: string, message: string) => void;
  onUploadFiles: (files: FileList | File[]) => void;
  onResetDefaultPosters: () => void;
  onLaunchFirework: () => void;
  onToggleAudio: () => boolean;
}

export interface ControlPanelHandle {
  setActiveAct: (act: ShowAct) => void;
  setActiveCamera: (preset: CameraPreset) => void;
  setUploadedCount: (count: number) => void;
  setAudioEnabled: (enabled: boolean) => void;
}

/** 遵循内容优先、极简低干扰设计：默认纯净全屏，次要设置收纳于原生 Popover 面板中 */
export function createControlPanel(cb: ControlPanelCallbacks): ControlPanelHandle {
  const hud = document.createElement('div');
  hud.className = 'hud-root';

  hud.innerHTML = `
    <div class="hud-top-bar" aria-label="场景快捷操作">
      <button type="button" class="pill-btn" id="btn-audio" title="开启或关闭雨声">
        <span class="dot"></span><span id="audio-label">开启雨声</span>
      </button>
      <button type="button" class="pill-btn pill-accent" id="btn-firework" title="立即发射一发跨年礼花 (Space)">
        ✦ 放烟花
      </button>
      <button
        type="button"
        class="pill-btn"
        id="btn-studio"
        popovertarget="shibuya-studio-popover"
        title="自定义大屏照片、祝福语与镜头 (H 可隐藏按钮)"
      >
        定制应援
      </button>
    </div>

    <div class="hud-hint" id="hud-hint">
      拖拽环视 · WASD 漫步 · 双击/空格放烟花 · 按 H 隐藏界面
    </div>

    <section id="shibuya-studio-popover" popover="auto" class="studio-panel" aria-label="涩谷全城应援定制面板">
      <header class="studio-header">
        <div>
          <h2>SHIBUYA FOR YOU</h2>
          <p>实时定制全城 15 块 360° 巨幕与跨年演出</p>
        </div>
        <button type="button" class="close-btn" popovertarget="shibuya-studio-popover" popovertargetaction="hide" aria-label="关闭面板">✕</button>
      </header>

      <div class="studio-section">
        <span class="section-label">演出阶段</span>
        <div class="seg-group" id="act-group">
          <button type="button" class="seg-btn" data-act="1">一幕 · 日常雨夜</button>
          <button type="button" class="seg-btn" data-act="2">二幕 · 全城应援</button>
          <button type="button" class="seg-btn" data-act="3">三幕 · 跨年烟花</button>
        </div>
      </div>

      <div class="studio-section">
        <span class="section-label">电影机位 / 360° 漫游</span>
        <div class="seg-group seg-wrap" id="cam-group">
          <button type="button" class="seg-btn" data-cam="auto">自动巡航</button>
          <button type="button" class="seg-btn" data-cam="crossing">路口全景</button>
          <button type="button" class="seg-btn" data-cam="qfront">QFRONT 仰拍</button>
          <button type="button" class="seg-btn" data-cam="south">八公口南望</button>
          <button type="button" class="seg-btn" data-cam="firework">烟花广角</button>
          <button type="button" class="seg-btn" data-cam="free">自由漫步</button>
        </div>
      </div>

      <div class="studio-section">
        <span class="section-label">QFRONT 跑马灯祝福</span>
        <div class="input-row">
          <input id="input-name" type="text" maxlength="18" value="小怡" placeholder="主角名字" aria-label="主角名字" />
          <input id="input-msg" type="text" maxlength="28" value="天天开心" placeholder="应援祝福语" aria-label="应援祝福语" />
        </div>
      </div>

      <div class="studio-section">
        <span class="section-label">全城大屏写真（支持多图拖拽或上传）</span>
        <label class="upload-zone" id="upload-zone">
          <input id="file-input" type="file" accept="image/*" multiple hidden />
          <span class="upload-title">点击选择或把 TA 的照片拖到这里</span>
          <span class="upload-sub" id="upload-status">当前已铺满小怡专属写真（6 张联动全城 15 块 360° 巨幕）</span>
        </label>
        <div class="upload-actions">
          <button type="button" class="text-btn" id="btn-reset-posters">恢复小怡 6 张默认写真</button>
        </div>
      </div>
    </section>
  `;

  document.body.appendChild(hud);

  const audioBtn = hud.querySelector<HTMLButtonElement>('#btn-audio')!;
  const audioLabel = hud.querySelector<HTMLSpanElement>('#audio-label')!;
  const fireworkBtn = hud.querySelector<HTMLButtonElement>('#btn-firework')!;
  const actButtons = Array.from(hud.querySelectorAll<HTMLButtonElement>('#act-group .seg-btn'));
  const camButtons = Array.from(hud.querySelectorAll<HTMLButtonElement>('#cam-group .seg-btn'));
  const nameInput = hud.querySelector<HTMLInputElement>('#input-name')!;
  const msgInput = hud.querySelector<HTMLInputElement>('#input-msg')!;
  const fileInput = hud.querySelector<HTMLInputElement>('#file-input')!;
  const uploadZone = hud.querySelector<HTMLLabelElement>('#upload-zone')!;
  const uploadStatus = hud.querySelector<HTMLSpanElement>('#upload-status')!;
  const resetBtn = hud.querySelector<HTMLButtonElement>('#btn-reset-posters')!;
  const hintEl = hud.querySelector<HTMLDivElement>('#hud-hint')!;

  // 6 秒后淡出操作提示，确保极致沉浸无遮挡
  window.setTimeout(() => {
    hintEl.classList.add('is-faded');
  }, 6500);

  const syncAudioUi = (active: boolean) => {
    audioBtn.classList.toggle('is-active', active);
    audioLabel.textContent = active ? '雨声已开' : '开启雨声';
  };

  audioBtn.addEventListener('click', () => {
    const active = cb.onToggleAudio();
    syncAudioUi(active);
  });

  fireworkBtn.addEventListener('click', () => cb.onLaunchFirework());

  actButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = Number(btn.dataset.act) as ShowAct;
      cb.onSelectAct(act);
    });
  });

  camButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      cb.onSelectCamera(btn.dataset.cam as CameraPreset);
    });
  });

  const emitText = () => cb.onUpdateText(nameInput.value, msgInput.value);
  nameInput.addEventListener('input', emitText);
  msgInput.addEventListener('input', emitText);

  fileInput.addEventListener('change', () => {
    if (fileInput.files && fileInput.files.length > 0) {
      cb.onUploadFiles(fileInput.files);
    }
  });

  // 支持直接拖拽照片到面板或整个窗口上替换全城大屏！
  const handleDropFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const imgs = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (imgs.length > 0) {
      cb.onUploadFiles(imgs);
    }
  };

  uploadZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadZone.classList.add('is-dragover');
  });
  uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('is-dragover'));
  uploadZone.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadZone.classList.remove('is-dragover');
    handleDropFiles(e.dataTransfer?.files ?? null);
  });

  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    handleDropFiles(e.dataTransfer?.files ?? null);
  });

  resetBtn.addEventListener('click', () => {
    fileInput.value = '';
    cb.onResetDefaultPosters();
    uploadStatus.textContent = '已恢复小怡 6 张专属写真（全城 15 块 360° 巨幕）';
  });

  // 快捷键：H 一键隐藏/恢复纯净全屏；Space 发射烟花
  window.addEventListener('keydown', (e) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key.toLowerCase() === 'h') {
      hud.classList.toggle('is-clean');
    } else if (e.code === 'Space') {
      e.preventDefault();
      cb.onLaunchFirework();
    }
  });

  return {
    setActiveAct(act) {
      actButtons.forEach((b) => b.classList.toggle('is-active', Number(b.dataset.act) === act));
    },
    setActiveCamera(preset) {
      camButtons.forEach((b) => b.classList.toggle('is-active', b.dataset.cam === preset));
    },
    setUploadedCount(count) {
      uploadStatus.textContent = `已实时投放 ${count} 张自定义照片至全涩谷 15 块 360° 大屏`;
    },
    setAudioEnabled(enabled) {
      syncAudioUi(enabled);
    },
  };
}
