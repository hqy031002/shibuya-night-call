/** 纯 Web Audio API 立体声自然雨夜雨声 + 远景礼花（无合成嗡鸣，零外部音频依赖） */
export class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private enabled = false;

  get isEnabled() {
    return this.enabled;
  }

  /** 在用户点击按钮的同步手势栈内预先唤醒 AudioContext（适配 iOS Safari 自动播放策略） */
  prime(): void {
    if (!this.ctx) {
      this.init();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
  }

  setEnabled(next: boolean): boolean {
    if (!this.ctx) {
      this.init();
    }
    this.enabled = next;
    if (this.ctx && this.masterGain) {
      if (this.enabled && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.enabled ? 0.62 : 0.0, now, 0.35);
    }
    return this.enabled;
  }

  toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  /** 确保切回页面或轻触画面时恢复被系统挂起的雨声 */
  resumeIfEnabled(): void {
    if (this.enabled && this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
  }

  private createNaturalRainBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      // 1. Paul Kellet 改进粉红噪声（平滑雨幕底噪，避免生硬嘶嘶白噪）
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;

      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
        b6 = white * 0.115926;
        data[i] = pink;
      }

      // 2. 叠加自然随机细雨滴（打在伞面与积水上的轻柔颗粒感）
      const dropCount = Math.floor(seconds * 42);
      const decaySamples = Math.floor(ctx.sampleRate * 0.014);
      for (let d = 0; d < dropCount; d++) {
        const start = Math.floor(Math.random() * Math.max(1, length - decaySamples));
        const amp = 0.03 + Math.random() * 0.055;
        const polarity = Math.random() > 0.5 ? 1 : -1;
        for (let k = 0; k < decaySamples; k++) {
          const env = Math.exp(-k / (ctx.sampleRate * 0.0028));
          const tap = (Math.random() * 0.65 + 0.35) * polarity * amp * env;
          data[start + k] += tap;
        }
      }

      // 3. 首尾 80ms 交叉淡入淡出，实现无缝自然循环（完全听不出接缝）
      const fadeLen = Math.min(Math.floor(ctx.sampleRate * 0.08), Math.floor(length * 0.1));
      for (let i = 0; i < fadeLen; i++) {
        const t = i / fadeLen;
        const a = data[i];
        const b = data[length - fadeLen + i];
        data[i] = a * t + b * (1 - t);
        data[length - fadeLen + i] = b * t + a * (1 - t);
      }
    }

    return buffer;
  }

  private init() {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    const rainBuffer = this.createNaturalRainBuffer(ctx, 6);
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = rainBuffer;
    rainSrc.loop = true;

    // 温和低通 + 高通整形：保留户外落雨的真实清冽感与暖度，去掉刺耳高频嘶声与闷隆底噪
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 180;
    hp.Q.value = 0.5;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 5400;
    lp.Q.value = 0.55;

    // 极轻柔微起伏（模拟自然夜风吹拂雨势强弱的呼吸感）
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.42;

    const swellOsc = ctx.createOscillator();
    swellOsc.type = 'sine';
    swellOsc.frequency.value = 0.09;
    const swellDepth = ctx.createGain();
    swellDepth.gain.value = 0.05;
    swellOsc.connect(swellDepth);
    swellDepth.connect(rainGain.gain);
    swellOsc.start();

    rainSrc.connect(hp);
    hp.connect(lp);
    lp.connect(rainGain);
    rainGain.connect(master);
    rainSrc.start();

    this.ctx = ctx;
    this.masterGain = master;
  }

  playFireworkBurst() {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 远景柔和低频礼炮闷响（不抢雨声、不刺耳）
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(102 + Math.random() * 20, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.34);

    oscGain.gain.setValueAtTime(0.16, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.4);

    // 远景轻柔星花散落声
    const len = Math.floor(ctx.sampleRate * 0.48);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
    }
    const burstSrc = ctx.createBufferSource();
    burstSrc.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    burstSrc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    burstSrc.start(now);
  }
}
