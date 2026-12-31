import * as THREE from 'three';

function makeCanvas(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

function finalizeTexture(canvas: HTMLCanvasElement, repeat?: [number, number]): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.needsUpdate = true;
  return tex;
}

/** 1. QFRONT 日常广告 A：《鎌倉 / ENODEN》复古绿皮电车海报 */
export function createKamakuraAdTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(768, 960);

  // 夜景暖蓝天幕渐变背景
  const bg = ctx.createLinearGradient(0, 0, 0, 960);
  bg.addColorStop(0, '#0c1f2e');
  bg.addColorStop(0.55, '#193545');
  bg.addColorStop(0.82, '#2d292a');
  bg.addColorStop(1, '#121216');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 768, 960);

  // 背景铁道电线与暗色隧道光晕
  const glow = ctx.createRadialGradient(384, 380, 40, 384, 420, 420);
  glow.addColorStop(0, 'rgba(255, 226, 165, 0.25)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 768, 960);

  // 复古绿皮江之电车厢正面立体绘制
  // 阴影底座
  ctx.fillStyle = '#0d1418';
  ctx.fillRect(156, 610, 456, 56);
  // 轨道与转向架机械细节
  ctx.fillStyle = '#23282e';
  ctx.fillRect(184, 600, 400, 72);
  ctx.fillStyle = '#14171c';
  ctx.fillRect(220, 628, 328, 52);
  ctx.fillStyle = '#474f59';
  ctx.fillRect(344, 618, 80, 44);
  // 车轮与底部铁轨发光反光
  ctx.strokeStyle = 'rgba(255, 200, 130, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(220, 960);
  ctx.lineTo(310, 680);
  ctx.moveTo(548, 960);
  ctx.lineTo(458, 680);
  ctx.stroke();

  // 车体主轮廓（经典江之电深绿 + 奶油黄腰线）
  const bodyGrad = ctx.createLinearGradient(148, 0, 620, 0);
  bodyGrad.addColorStop(0, '#1f4431');
  bodyGrad.addColorStop(0.25, '#3b6f4e');
  bodyGrad.addColorStop(0.5, '#4c845d');
  bodyGrad.addColorStop(0.75, '#356547');
  bodyGrad.addColorStop(1, '#1a3828');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.roundRect(148, 38, 472, 578, [54, 54, 18, 18]);
  ctx.fill();

  // 奶油黄经典下半腰带
  const creamGrad = ctx.createLinearGradient(148, 0, 620, 0);
  creamGrad.addColorStop(0, '#a89154');
  creamGrad.addColorStop(0.5, '#e7d59b');
  creamGrad.addColorStop(1, '#9c844a');
  ctx.fillStyle = creamGrad;
  ctx.fillRect(148, 420, 472, 118);

  // 车顶弧面空调与受电弓剪影
  ctx.fillStyle = '#293533';
  ctx.fillRect(230, 8, 308, 38);
  ctx.strokeStyle = '#73858a';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(310, 38);
  ctx.lineTo(384, 0);
  ctx.lineTo(458, 38);
  ctx.stroke();

  // 三扇温暖车窗（隐约透出车厢内灯光）
  const winPositions = [
    [176, 118, 122, 178],
    [322, 118, 124, 178],
    [470, 118, 122, 178],
  ];
  for (const [x, y, w, h] of winPositions) {
    const wg = ctx.createLinearGradient(x, y, x, y + h);
    wg.addColorStop(0, '#13242b');
    wg.addColorStop(0.45, '#294954');
    wg.addColorStop(1, '#544a38');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = '#c8d6cf';
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  // 行先方向幕（KAMAKURA）
  ctx.fillStyle = '#111618';
  ctx.fillRect(284, 62, 200, 36);
  ctx.fillStyle = '#f8e6b0';
  ctx.font = 'bold 20px "Hiragino Sans", "Yu Gothic", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('藤沢 ⇄ 鎌倉', 384, 87);

  // 车头双大灯与发光晕
  for (const lx of [224, 544]) {
    const lg = ctx.createRadialGradient(lx, 505, 6, lx, 505, 64);
    lg.addColorStop(0, '#fffbe6');
    lg.addColorStop(0.3, 'rgba(255, 224, 140, 0.78)');
    lg.addColorStop(1, 'rgba(255, 190, 90, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(lx, 505, 64, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fffef4';
    ctx.beginPath();
    ctx.arc(lx, 505, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8b9994';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  // 底部暖橙夕阳/站台反光渐变叠加
  const bottomGlow = ctx.createLinearGradient(0, 690, 0, 960);
  bottomGlow.addColorStop(0, 'rgba(24, 18, 22, 0)');
  bottomGlow.addColorStop(0.55, 'rgba(220, 126, 62, 0.28)');
  bottomGlow.addColorStop(1, 'rgba(245, 138, 66, 0.48)');
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 690, 768, 270);

  // 大标题艺术排版：《鎌倉》
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#f8f6ef';
  ctx.font = '700 132px "Yu Mincho", "Hiragino Mincho ProN", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('鎌倉', 384, 286);

  ctx.font = '500 26px "Yu Gothic", sans-serif';
  ctx.fillStyle = 'rgba(245, 242, 232, 0.92)';
  ctx.fillText('4両まで、各駅停車 55', 384, 344);

  ctx.font = '600 22px system-ui, sans-serif';
  ctx.letterSpacing = '6px';
  ctx.fillStyle = 'rgba(255, 245, 220, 0.88)';
  ctx.fillText('KAMAKURA / ENODEN', 384, 832);
  ctx.restore();

  return finalizeTexture(canvas);
}

/** 2. QFRONT 日常广告 B：《夜桜 花のある街へ。TOKYO / NAKAMEGURO》 */
export function createYozakuraAdTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(768, 960);

  const bg = ctx.createLinearGradient(0, 0, 0, 960);
  bg.addColorStop(0, '#090e1c');
  bg.addColorStop(0.5, '#1b1a2d');
  bg.addColorStop(0.78, '#281d2c');
  bg.addColorStop(1, '#12101a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 768, 960);

  // 目黑川夜樱暖粉光晕
  const g1 = ctx.createRadialGradient(540, 260, 20, 520, 280, 420);
  g1.addColorStop(0, 'rgba(255, 165, 195, 0.42)');
  g1.addColorStop(0.55, 'rgba(220, 108, 142, 0.16)');
  g1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, 768, 960);

  // 樱花树干与斜枝
  ctx.strokeStyle = '#1b141a';
  ctx.lineCap = 'round';
  const branches: [number, number, number, number, number][] = [
    [768, 110, 420, 260, 20],
    [768, 220, 240, 380, 14],
    [480, 240, 120, 160, 10],
    [400, 290, 60, 460, 9],
    [600, 180, 320, 80, 8],
  ];
  for (const [x1, y1, x2, y2, lw] of branches) {
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) * 0.5, (y1 + y2) * 0.5 - 40, x2, y2);
    ctx.stroke();
  }

  // 密集繁盛夜樱花簇与飘落花瓣
  let seed = 409;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const petalPalette = ['#ffd7e5', '#f7b2ca', '#ffecf2', '#e98da9', '#fff3d6'];
  for (let i = 0; i < 620; i++) {
    const t = rand();
    const cx = 80 + t * 680 + (rand() - 0.5) * 140;
    const cy = 60 + (1 - t * 0.55) * 420 + (rand() - 0.5) * 160;
    const r = 4 + rand() * 14;
    ctx.fillStyle = petalPalette[Math.floor(rand() * petalPalette.length)];
    ctx.globalAlpha = 0.25 + rand() * 0.65;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r, r * 0.65, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // 下方河面灯光倒影与桥栏
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#0e0d16';
  ctx.fillRect(0, 680, 768, 280);
  for (let i = 0; i < 90; i++) {
    const x = rand() * 768;
    const y = 690 + rand() * 250;
    ctx.fillStyle = rand() > 0.35 ? 'rgba(255, 178, 198, 0.22)' : 'rgba(255, 212, 138, 0.25)';
    ctx.fillRect(x, y, 22 + rand() * 70, 2 + rand() * 4);
  }

  // 优雅竖/横排文字
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = '600 96px "Yu Mincho", Georgia, serif';
  ctx.fillText('夜桜', 82, 470);
  ctx.font = '400 28px "Yu Mincho", serif';
  ctx.fillStyle = 'rgba(255, 236, 242, 0.92)';
  ctx.fillText('花のある街へ。', 86, 535);
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255, 215, 195, 0.85)';
  ctx.fillText('TOKYO / NAKAMEGURO', 88, 790);
  ctx.restore();

  return finalizeTexture(canvas);
}

/** 3. 左侧 Rakuten 常规广告：CITY FM / 東京入口 */
export function createCityFmAdTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(512, 768);

  const bg = ctx.createLinearGradient(0, 0, 512, 768);
  bg.addColorStop(0, '#0a1440');
  bg.addColorStop(0.35, '#193b8a');
  bg.addColorStop(0.68, '#2b86c5');
  bg.addColorStop(1, '#10142a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 768);

  // 动态电波与霓虹粉青斜带
  const stripe = ctx.createLinearGradient(0, 220, 512, 520);
  stripe.addColorStop(0, 'rgba(255, 76, 152, 0.72)');
  stripe.addColorStop(0.5, 'rgba(98, 218, 255, 0.45)');
  stripe.addColorStop(1, 'rgba(255, 192, 92, 0.35)');
  ctx.fillStyle = stripe;
  ctx.fillRect(0, 320, 512, 160);

  // 主视觉字（顶部留给外部 Rakuten 独立实体招牌，彻底消除重复文字）
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SHIBUYA  /  NIGHT WAVE', 256, 98);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 94px system-ui, sans-serif';
  ctx.fillText('CITY FM', 256, 212);

  // 频谱条装饰
  for (let i = 0; i < 24; i++) {
    const h = 34 + Math.abs(Math.sin(i * 0.65)) * 102;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.92)' : 'rgba(130, 240, 255, 0.88)';
    ctx.fillRect(46 + i * 18, 428 - h, 10, h);
  }

  // 下方 Rakuten Vision 副栏
  ctx.fillStyle = '#14172b';
  ctx.fillRect(0, 476, 512, 292);
  ctx.fillStyle = '#ff4b82';
  ctx.fillRect(0, 476, 512, 8);
  ctx.fillStyle = '#e7ecff';
  ctx.font = '600 30px system-ui, sans-serif';
  ctx.fillText('Rakuten  Vision', 256, 540);
  ctx.font = '700 58px "Yu Gothic", sans-serif';
  ctx.fillStyle = '#ffe599';
  ctx.fillText('東京入口', 256, 632);
  ctx.font = '500 24px monospace';
  ctx.fillStyle = 'rgba(210, 225, 255, 0.82)';
  ctx.fillText("TOKYO   35°39' N", 256, 708);

  return finalizeTexture(canvas);
}

/** 4. 左侧 FRUITS PARLOR 渋谷 西村 常规橙子切片海报 */
export function createFruitsParlorAdTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(512, 680);

  // 鲜艳通透绿蓝底 + 超大橙子切片
  const bg = ctx.createLinearGradient(0, 0, 512, 680);
  bg.addColorStop(0, '#125e43');
  bg.addColorStop(0.55, '#0b3e30');
  bg.addColorStop(1, '#0d2624');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 680);

  // 鲜橙切片主图形（饱满果汁质感）
  const cx = 360;
  const cy = 220;
  const r = 175;
  ctx.fillStyle = '#ff8c1a';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff5dc';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 14, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 10; i++) {
    const a1 = (i / 10) * Math.PI * 2 + 0.06;
    const a2 = ((i + 1) / 10) * Math.PI * 2 - 0.06;
    ctx.fillStyle = i % 2 === 0 ? '#ffa024' : '#ff8c12';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r - 24, a1, a2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#fff6e0';
  ctx.beginPath();
  ctx.arc(cx, cy, 18, 0, Math.PI * 2);
  ctx.fill();

  // 左侧留白与文字
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = '700 44px "Yu Mincho", serif';
  ctx.fillText('旬の果実', 34, 154);
  ctx.font = '500 22px "Yu Gothic", sans-serif';
  ctx.fillStyle = '#d7ffe8';
  ctx.fillText('渋谷西村フルーツ', 36, 200);

  // 底部经典深绿/洋红招牌栏
  ctx.fillStyle = '#0e4c36';
  ctx.fillRect(0, 448, 512, 232);
  ctx.fillStyle = '#f8c146';
  ctx.fillRect(0, 448, 512, 8);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 38px system-ui, sans-serif';
  ctx.fillText('FRUITS PARLOR', 256, 516);
  ctx.font = '700 54px "Yu Gothic", sans-serif';
  ctx.fillStyle = '#ffe9a6';
  ctx.fillText('渋谷 西村', 256, 588);
  ctx.fillStyle = '#c83e75';
  ctx.fillRect(0, 616, 512, 64);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 30px "Yu Gothic", sans-serif';
  ctx.fillText('フルーツパーラー', 256, 658);

  return finalizeTexture(canvas);
}

/** 5. MAGNET / 辅助楼常规时尚霓虹广告 */
export function createMagnetAdTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(512, 768);
  const bg = ctx.createLinearGradient(0, 0, 0, 768);
  bg.addColorStop(0, '#131630');
  bg.addColorStop(0.5, '#3b1c5a');
  bg.addColorStop(1, '#0d152a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 768);

  // 几何艺术光环
  const rg = ctx.createRadialGradient(256, 330, 20, 256, 330, 230);
  rg.addColorStop(0, 'rgba(255, 118, 186, 0.85)');
  rg.addColorStop(0.55, 'rgba(92, 168, 255, 0.35)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, 512, 768);

  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(256, 330, 145, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '800 62px system-ui, sans-serif';
  ctx.fillText('SHIBUYA', 256, 336);
  ctx.font = '600 30px system-ui, sans-serif';
  ctx.fillStyle = '#a8e6ff';
  ctx.fillText('CROSSING 2026', 256, 394);
  ctx.font = '500 22px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255, 226, 240, 0.82)';
  ctx.fillText('TOKYO NIGHT · LIVE', 256, 444);

  return finalizeTexture(canvas);
}

/** 6. QFRONT 一二层通透玻璃幕墙：SHARE LOUNGE + STARBUCKS 温暖书架与室内景深 */
export function createQFrontStorefrontTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(1024, 512);

  // 底层暖紫蓝混合的商业室内底色
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#1e2144');
  bg.addColorStop(0.45, '#3b2b58');
  bg.addColorStop(0.55, '#4b3446');
  bg.addColorStop(0.88, '#66433a');
  bg.addColorStop(1, '#261d24');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 512);

  // 二层 SHARE LOUNGE 室内书架、温暖吊灯与沙发剪影
  for (let i = 0; i < 16; i++) {
    const x = 24 + i * 62;
    // 室内垂直暖光条（模拟高大书架背后灯带）
    const g = ctx.createLinearGradient(x, 26, x, 224);
    g.addColorStop(0, 'rgba(130, 152, 255, 0.45)');
    g.addColorStop(0.5, 'rgba(220, 165, 255, 0.32)');
    g.addColorStop(1, 'rgba(255, 194, 128, 0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 26, 46, 196);

    // 书架横层
    ctx.fillStyle = 'rgba(22, 18, 38, 0.55)';
    for (let s = 0; s < 5; s++) {
      ctx.fillRect(x, 54 + s * 36, 46, 6);
    }
  }

  // 一层 STARBUCKS 温暖木质书墙、吊灯光晕与人群剪影
  for (let i = 0; i < 18; i++) {
    const x = 18 + i * 56;
    const lg = ctx.createRadialGradient(x + 24, 308, 6, x + 24, 338, 78);
    lg.addColorStop(0, 'rgba(255, 225, 170, 0.92)');
    lg.addColorStop(0.45, 'rgba(255, 174, 96, 0.46)');
    lg.addColorStop(1, 'rgba(120, 68, 52, 0)');
    ctx.fillStyle = lg;
    ctx.fillRect(x - 24, 258, 96, 200);

    // 温暖层板与杯架纹理
    ctx.fillStyle = 'rgba(42, 24, 22, 0.45)';
    for (let r = 0; r < 4; r++) {
      ctx.fillRect(x + 4, 290 + r * 42, 44, 5);
    }
  }

  // 玻璃幕墙竖向不锈钢窗棂
  ctx.fillStyle = 'rgba(15, 20, 34, 0.78)';
  for (let i = 0; i <= 16; i++) {
    ctx.fillRect(i * 64 - 3, 0, 6, 512);
  }
  // 楼层分界横梁 + 橙红霓虹细线
  ctx.fillStyle = '#141928';
  ctx.fillRect(0, 232, 1024, 24);
  ctx.fillStyle = '#ff6b4a';
  ctx.fillRect(0, 230, 1024, 4);
  ctx.fillStyle = '#ff8b52';
  ctx.fillRect(0, 2, 1024, 5);

  // 底部 TSUTAYA 深色入口门头 + 细微绿蓝灯带
  ctx.fillStyle = '#121824';
  ctx.fillRect(0, 464, 1024, 48);
  ctx.fillStyle = '#38d89c';
  ctx.fillRect(0, 464, 1024, 4);

  // 玻璃高光斜反射
  const glassSheen = ctx.createLinearGradient(0, 0, 1024, 512);
  glassSheen.addColorStop(0, 'rgba(140, 195, 255, 0.14)');
  glassSheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.04)');
  glassSheen.addColorStop(1, 'rgba(130, 180, 255, 0.12)');
  ctx.fillStyle = glassSheen;
  ctx.fillRect(0, 0, 1024, 464);

  // 发光文字：SHARE LOUNGE / STARBUCKS / TSUTAYA
  ctx.save();
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(255, 255, 255, 0.75)';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 44px system-ui, -apple-system, sans-serif';
  ctx.fillText('SHARE LOUNGE', 512, 146);

  ctx.shadowColor = 'rgba(255, 240, 210, 0.9)';
  ctx.shadowBlur = 22;
  ctx.font = '800 58px system-ui, -apple-system, sans-serif';
  ctx.fillText('STARBUCKS', 512, 392);

  ctx.shadowBlur = 10;
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillStyle = '#e2f4ff';
  ctx.fillText('TSUTAYA', 512, 496);
  ctx.restore();

  return finalizeTexture(canvas);
}

/** 7. 商业建筑夜幕玻璃窗格程序化贴图（用于周边高楼与远景天际线） */
export function createBuildingFacadeTexture(
  palette: { wall: string; litA: string; litB: string; litC: string },
  seedInit = 101
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const w = 512;
  const h = 512;
  const color = makeCanvas(w, h);
  const emissive = makeCanvas(w, h);

  color.ctx.fillStyle = palette.wall;
  color.ctx.fillRect(0, 0, w, h);
  emissive.ctx.fillStyle = '#000000';
  emissive.ctx.fillRect(0, 0, w, h);

  let seed = seedInit;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const cols = 22;
  const rows = 34;
  const cw = w / cols;
  const rh = h / rows;

  for (let r = 0; r < rows; r++) {
    const floorLitBias = rand() * 0.34 + 0.08;
    for (let c = 0; c < cols; c++) {
      const px = c * cw + 2.5;
      const py = r * rh + 2.5;
      const pw = cw - 5;
      const ph = rh - 5;

      const lit = rand() < floorLitBias;
      if (lit) {
        const pick = rand();
        const col = pick < 0.62 ? palette.litA : pick < 0.88 ? palette.litB : palette.litC;
        const alpha = 0.22 + rand() * 0.52;
        color.ctx.fillStyle = col;
        color.ctx.globalAlpha = alpha;
        color.ctx.fillRect(px, py, pw, ph);
        color.ctx.globalAlpha = 1;

        emissive.ctx.fillStyle = col;
        emissive.ctx.globalAlpha = alpha * 0.72;
        emissive.ctx.fillRect(px, py, pw, ph);
        emissive.ctx.globalAlpha = 1;
      } else {
        color.ctx.fillStyle = '#0e1524';
        color.ctx.fillRect(px, py, pw, ph);
      }
    }
    // 水平楼层建筑结构线与金属竖梃
    color.ctx.fillStyle = 'rgba(6, 10, 18, 0.55)';
    color.ctx.fillRect(0, r * rh, w, 2);
  }
  color.ctx.fillStyle = 'rgba(18, 26, 42, 0.45)';
  for (let c = 0; c < cols; c++) {
    color.ctx.fillRect(c * cw, 0, 1.5, h);
  }

  return {
    map: finalizeTexture(color.canvas, [1, 1]),
    emissiveMap: finalizeTexture(emissive.canvas, [1, 1]),
  };
}

/** 8. 日系霓虹招牌贴图生成器（支持横排、竖排、多色块发光感） */
export function createNeonSignTexture(options: {
  text: string;
  subText?: string;
  bg: string;
  fg: string;
  border?: string;
  vertical?: boolean;
  width?: number;
  height?: number;
  fontSize?: number;
}): THREE.CanvasTexture {
  const w = options.width ?? (options.vertical ? 192 : 512);
  const h = options.height ?? (options.vertical ? 768 : 192);
  const { canvas, ctx } = makeCanvas(w, h);

  // 带微弱光感渐变的灯箱底色
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, options.bg);
  g.addColorStop(1, options.bg);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // 内部灯管柔和亮斑
  const glow = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
  glow.addColorStop(0, 'rgba(255,255,255,0.22)');
  glow.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  if (options.border) {
    ctx.strokeStyle = options.border;
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
  }

  ctx.fillStyle = options.fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(255,255,255,0.45)';
  ctx.shadowBlur = 12;

  if (options.vertical) {
    const chars = Array.from(options.text);
    const fs = options.fontSize ?? Math.min(w * 0.62, (h - 60) / Math.max(chars.length, 1));
    ctx.font = `800 ${Math.round(fs)}px "Yu Gothic", "Hiragino Sans", sans-serif`;
    const step = (h - 64) / Math.max(chars.length, 1);
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, w * 0.5, 32 + step * (idx + 0.5));
    });
  } else {
    const fs = options.fontSize ?? Math.round(h * 0.44);
    ctx.font = `800 ${fs}px "Yu Gothic", system-ui, sans-serif`;
    ctx.fillText(options.text, w * 0.5, options.subText ? h * 0.4 : h * 0.52);
    if (options.subText) {
      ctx.font = `600 ${Math.round(fs * 0.44)}px system-ui, sans-serif`;
      ctx.fillText(options.subText, w * 0.5, h * 0.77);
    }
  }

  return finalizeTexture(canvas);
}

/** 9. 动态横向 LED 跑马灯（QFRONT 中央标志性发光祝福条） */
export class DynamicTickerTexture {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly texture: THREE.CanvasTexture;
  private text = '天天开心';
  private heroName = '小怡';
  private mode: 'ambient' | 'hero' = 'hero';
  private offset = 0;

  constructor() {
    const { canvas, ctx } = makeCanvas(1024, 144);
    this.canvas = canvas;
    this.ctx = ctx;
    this.texture = finalizeTexture(canvas);
    this.draw(0);
  }

  setConfig(heroName: string, message: string) {
    this.heroName = heroName.trim() || '小怡';
    this.text = message.trim() || '天天开心';
  }

  setMode(mode: 'ambient' | 'hero') {
    this.mode = mode;
  }

  update(dt: number) {
    this.offset += dt * (this.mode === 'hero' ? 102 : 54);
    this.draw(this.offset);
  }

  private draw(offset: number) {
    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;

    // 极简高冷黑金 LED 底板
    ctx.fillStyle = '#07080c';
    ctx.fillRect(0, 0, w, h);

    // 上下标志性香槟金流光细边条
    const goldGrad = ctx.createLinearGradient(0, 0, w, 0);
    goldGrad.addColorStop(0, '#a68246');
    goldGrad.addColorStop(0.5, '#f5d996');
    goldGrad.addColorStop(1, '#a68246');
    ctx.fillStyle = this.mode === 'hero' ? goldGrad : '#7a6544';
    ctx.fillRect(0, 5, w, 5);
    ctx.fillRect(0, h - 10, w, 5);

    // 滚动主文字
    const displayStr =
      this.mode === 'hero'
        ? `━━  ✦  ${this.heroName} ${this.text}  ✦  ━━      `
        : `←   ${this.heroName}   ·   SHIBUYA CROSSING   →      `;

    ctx.save();
    ctx.font =
      this.mode === 'hero'
        ? '800 68px "PingFang SC", "Microsoft YaHei", "Yu Gothic", sans-serif'
        : '600 54px system-ui, "Yu Gothic", sans-serif';
    const textWidth = Math.max(ctx.measureText(displayStr).width, 420);
    const xStart = -(offset % textWidth);

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.shadowColor = this.mode === 'hero' ? 'rgba(245, 206, 122, 0.92)' : 'rgba(210, 178, 120, 0.65)';
    ctx.shadowBlur = this.mode === 'hero' ? 22 : 12;
    ctx.fillStyle = this.mode === 'hero' ? '#fff4d4' : '#ded0b0';

    for (let x = xStart; x < w + textWidth; x += textWidth) {
      ctx.fillText(displayStr, x, h * 0.52);
    }
    ctx.restore();

    // 细微 LED 扫描像素网格
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    for (let y = 0; y < h; y += 6) {
      ctx.fillRect(0, y, w, 2);
    }

    this.texture.needsUpdate = true;
  }
}

/** 10. 湿润沥青路面水洼粗糙度 + 细微颗粒法线贴图 */
export function createWetAsphaltMaps() {
  const size = 512;
  const rough = makeCanvas(size, size);
  const color = makeCanvas(size, size);

  color.ctx.fillStyle = '#181e2b';
  color.ctx.fillRect(0, 0, size, size);

  // 基础潮湿沥青（低粗糙度，保留水洼反光对比）
  rough.ctx.fillStyle = '#5a5a5a';
  rough.ctx.fillRect(0, 0, size, size);

  let seed = 8821;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // 大尺度水洼（深暗值 = 更光滑强反射）
  for (let i = 0; i < 48; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 28 + rand() * 88;
    const ry = 20 + rand() * 68;
    const g = rough.ctx.createRadialGradient(x, y, 4, x, y, rx);
    g.addColorStop(0, 'rgba(14, 14, 14, 0.85)');
    g.addColorStop(0.6, 'rgba(42, 42, 42, 0.45)');
    g.addColorStop(1, 'rgba(90, 90, 90, 0)');
    rough.ctx.fillStyle = g;
    rough.ctx.beginPath();
    rough.ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    rough.ctx.fill();
  }

  // 沥青细颗粒
  for (let i = 0; i < 2200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 18 + Math.floor(rand() * 24);
    color.ctx.fillStyle = `rgb(${v},${v + 5},${v + 12})`;
    color.ctx.fillRect(x, y, 2, 2);
  }

  const map = finalizeTexture(color.canvas, [10, 10]);
  const roughnessMap = new THREE.CanvasTexture(rough.canvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(8, 8);
  roughnessMap.needsUpdate = true;

  return { map, roughnessMap };
}

/** 11. 2048px 电影级涩谷全向十字路口真实道路标线贴图（覆盖 56m×56m，与斑马线、停止线、车道与箭头精确对齐！） */
export function createCrossingOverlayTexture(): THREE.CanvasTexture {
  const size = 2048;
  const worldSpan = 56.0; // 对应 shibuyaWorld.ts 中 PlaneGeometry(56, 56)
  const { canvas, ctx } = makeCanvas(size, size);
  ctx.clearRect(0, 0, size, size);

  const toPx = (worldCoord: number) => (worldCoord / worldSpan + 0.5) * size;
  const lenPx = (meters: number) => (meters / worldSpan) * size;

  let seed = 880123;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // 带真实车辙脏磨损效果的斑马线绘制（严丝合缝匹配 5 条行人路线，彻底移除虚假封闭方框！）
  const drawCrosswalkWorld = (x0: number, z0: number, x1: number, z1: number, widthM: number, stripes: number) => {
    const cx = toPx((x0 + x1) * 0.5);
    const cy = toPx((z0 + z1) * 0.5);
    const distM = Math.hypot(x1 - x0, z1 - z0);
    const ang = Math.atan2(z1 - z0, x1 - x0);
    const lengthP = lenPx(distM);
    const widthP = lenPx(widthM);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    const step = lengthP / stripes;
    for (let i = 0; i < stripes; i++) {
      const x = -lengthP / 2 + i * step + step * 0.17;
      const sw = step * 0.54;
      const alphaMid = 0.72 + (rand() - 0.5) * 0.14;
      const grad = ctx.createLinearGradient(x, -widthP / 2, x, widthP / 2);
      grad.addColorStop(0, `rgba(195, 204, 218, ${(alphaMid * 0.72).toFixed(2)})`);
      grad.addColorStop(0.5, `rgba(222, 228, 238, ${alphaMid.toFixed(2)})`);
      grad.addColorStop(1, `rgba(188, 196, 212, ${(alphaMid * 0.70).toFixed(2)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(x, -widthP / 2, sw, widthP);

      // 细微纵向轮胎压痕磨损剥落
      ctx.fillStyle = 'rgba(18, 22, 30, 0.24)';
      for (let g = 0; g < 3; g++) {
        const wy = -widthP * 0.42 + rand() * widthP * 0.84;
        ctx.fillRect(x + rand() * sw * 0.3, wy, sw * (0.3 + rand() * 0.5), 3 + rand() * 5);
      }
    }
    ctx.restore();
  };

  // 精确对齐 livingCity.ts 的 5 条涩谷全向斑马线
  drawCrosswalkWorld(-16.2, 11.4, 16.2, 11.4, 2.8, 22); // 南侧主斑马线
  drawCrosswalkWorld(-17.8, -11.4, 17.8, -11.4, 2.8, 24); // 北侧 QFRONT 前斑马线
  drawCrosswalkWorld(-15.8, -8.8, -15.8, 11.4, 2.6, 16); // 西侧斑马线
  drawCrosswalkWorld(16.2, -8.4, 16.2, 11.4, 2.6, 16); // 东侧斑马线
  drawCrosswalkWorld(-14.8, -11.2, 14.8, 12.0, 3.0, 22); // 中央标志性大斜角斑马线

  // 四向来车半幅粗白停止线（严丝合缝匹配 stopS 停车坐标！）
  const drawStopLine = (x0: number, z0: number, x1: number, z1: number) => {
    ctx.save();
    ctx.strokeStyle = 'rgba(225, 232, 242, 0.82)';
    ctx.lineWidth = lenPx(0.42);
    ctx.beginPath();
    ctx.moveTo(toPx(x0), toPx(z0));
    ctx.lineTo(toPx(x1), toPx(z1));
    ctx.stroke();
    ctx.restore();
  };
  drawStopLine(-19.2, 0.8, -19.2, 8.2);   // 西来向东停止线（对应 EW stopS=48.8）
  drawStopLine(19.2, -8.2, 19.2, -0.8);   // 东来向西停止线（对应 EW stopS=48.8）
  drawStopLine(0.8, 17.6, 8.2, 17.6);     // 南来向北停止线
  drawStopLine(-8.2, -17.8, -0.8, -17.8); // 北来向南停止线

  // 双向中央暗金/暖黄分隔双实线 + 白色车道虚线
  const drawCenterDivider = (x0: number, z0: number, x1: number, z1: number, isHorizontal: boolean) => {
    ctx.save();
    ctx.strokeStyle = 'rgba(214, 168, 76, 0.72)';
    ctx.lineWidth = lenPx(0.14);
    const off = lenPx(0.16);
    for (const s of [-off, off]) {
      ctx.beginPath();
      if (isHorizontal) {
        ctx.moveTo(toPx(x0), toPx(z0) + s);
        ctx.lineTo(toPx(x1), toPx(z1) + s);
      } else {
        ctx.moveTo(toPx(x0) + s, toPx(z0));
        ctx.lineTo(toPx(x1) + s, toPx(z1));
      }
      ctx.stroke();
    }
    ctx.restore();
  };
  drawCenterDivider(-28, 0, -17.8, 0, true);
  drawCenterDivider(17.8, 0, 28, 0, true);
  drawCenterDivider(0, 18.0, 0, 28, false);

  // 白色车道分界虚线
  ctx.save();
  ctx.strokeStyle = 'rgba(210, 218, 230, 0.56)';
  ctx.lineWidth = lenPx(0.14);
  ctx.setLineDash([lenPx(2.2), lenPx(2.4)]);
  const dashedRuns: [number, number, number, number][] = [
    [-28, 4.2, -17.8, 4.2], [-28, -4.2, -17.8, -4.2],
    [17.8, 4.2, 28, 4.2], [17.8, -4.2, 28, -4.2],
    [4.5, 18.0, 4.5, 28], [-4.5, 18.0, -4.5, 28],
  ];
  for (const [x0, z0, x1, z1] of dashedRuns) {
    ctx.beginPath();
    ctx.moveTo(toPx(x0), toPx(z0));
    ctx.lineTo(toPx(x1), toPx(z1));
    ctx.stroke();
  }
  ctx.restore();

  // 日本街头标志性白色人行横道菱形预告标志（◇）与车道导向箭头
  const drawDiamond = (wx: number, wz: number, rotRad: number) => {
    ctx.save();
    ctx.translate(toPx(wx), toPx(wz));
    ctx.rotate(rotRad);
    ctx.strokeStyle = 'rgba(216, 224, 236, 0.62)';
    ctx.lineWidth = lenPx(0.18);
    ctx.beginPath();
    ctx.moveTo(0, -lenPx(1.8));
    ctx.lineTo(lenPx(0.72), 0);
    ctx.lineTo(0, lenPx(1.8));
    ctx.lineTo(-lenPx(0.72), 0);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  };
  drawDiamond(-23.5, 2.6, Math.PI / 2);
  drawDiamond(-23.5, 5.8, Math.PI / 2);
  drawDiamond(23.5, -2.6, Math.PI / 2);
  drawDiamond(23.5, -5.8, Math.PI / 2);
  drawDiamond(3.0, 23.5, 0);
  drawDiamond(6.0, 23.5, 0);

  return finalizeTexture(canvas);
}

/** 将用户上传的图片或默认海报图片转为适配大屏比例（居中裁切 cover）的高清纹理 */
export function createCoverPosterTexture(
  img: HTMLImageElement | ImageBitmap,
  targetAspect = 0.8,
  overlayLabel?: { text: string; bg: string }
): THREE.CanvasTexture {
  const w = 768;
  const h = Math.round(w / targetAspect);
  const { canvas, ctx } = makeCanvas(w, h);

  const imgW = img.width || 1;
  const imgH = img.height || 1;
  const imgAspect = imgW / imgH;

  let sx = 0;
  let sy = 0;
  let sw = imgW;
  let sh = imgH;

  if (imgAspect > targetAspect) {
    sw = imgH * targetAspect;
    sx = (imgW - sw) * 0.5;
  } else {
    sh = imgW / targetAspect;
    sy = (imgH - sh) * 0.24; // 人像偏上构图，确保头顶与五官完整居中
  }

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);

  // 极克制微暗角，让照片原色通透干净
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.28, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(4, 6, 12, 0.16)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  if (overlayLabel) {
    const barH = Math.round(h * 0.1);
    ctx.fillStyle = overlayLabel.bg;
    ctx.fillRect(0, h - barH, w, barH);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(barH * 0.52)}px "Yu Gothic", sans-serif`;
    ctx.fillText(overlayLabel.text, w * 0.5, h - barH * 0.48);
  }

  return finalizeTexture(canvas);
}

/** 兜底高级艺术海报（在网络图片加载前或加载失败时绝不黑屏） */
export function createFallbackHeroPoster(
  title: string,
  subtitle: string,
  palette: [string, string, string]
): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(768, 960);
  const g = ctx.createLinearGradient(0, 0, 768, 960);
  g.addColorStop(0, palette[0]);
  g.addColorStop(0.55, palette[1]);
  g.addColorStop(1, palette[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 768, 960);

  const glow = ctx.createRadialGradient(384, 380, 30, 384, 380, 380);
  glow.addColorStop(0, 'rgba(255, 245, 225, 0.52)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 768, 960);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 96px system-ui, sans-serif';
  ctx.fillText(title, 384, 460);
  ctx.font = '600 34px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText(subtitle, 384, 540);
  return finalizeTexture(canvas);
}

/** 透明底高质感发光立体招牌字（贴在 3D 镂空玻璃幕墙外侧，绝不遮挡室内 3D 书架与吊灯！） */
export function createTransparentGlowTextTexture(
  text: string,
  options?: { width?: number; height?: number; fontSize?: number; color?: string; glow?: string }
): THREE.CanvasTexture {
  const w = options?.width ?? 1024;
  const h = options?.height ?? 256;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${options?.fontSize ?? 108}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.shadowColor = options?.glow ?? 'rgba(255, 245, 225, 0.92)';
  ctx.shadowBlur = 24;
  ctx.fillStyle = options?.color ?? '#ffffff';
  ctx.fillText(text, w * 0.5, h * 0.52);
  ctx.restore();

  return finalizeTexture(canvas);
}


/** 12. 5 套 1024x512 照片级东京商业实景店铺内景纹理（彻底告别红蓝黄绿积木方块！） */
export function createTokyoShopInteriorTexture(
  kind: 'starbucks_books' | 'share_lounge' | 'fruits_cafe' | 'bookstore' | 'fashion_boutique'
): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const { canvas, ctx } = makeCanvas(w, h);

  let seed = kind.length * 917 + 131;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  if (kind === 'starbucks_books') {
    // 茑屋书店 × STARBUCKS 经典温暖高大实木书墙 + 射灯光晕 + 密密麻麻真实书脊！
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#2a1c14');
    bg.addColorStop(0.5, '#3b2619');
    bg.addColorStop(1, '#1e140e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 柔和顶部暖金射灯光锥
    for (let i = 0; i < 8; i++) {
      const gx = 64 + i * 128;
      const rg = ctx.createRadialGradient(gx, 40, 8, gx, 160, 175);
      rg.addColorStop(0, 'rgba(255, 224, 168, 0.42)');
      rg.addColorStop(0.6, 'rgba(235, 166, 92, 0.16)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(gx - 180, 0, 360, h);
    }

    // 7 排精细实木层板 + 数百本细密自然书脊（带轻微斜靠、不同高度、暖木质色调）
    const spineCols = ['#8c382e', '#d6cbb8', '#2a4259', '#526853', '#b88b52', '#4a3a35', '#c9a684', '#2d313d', '#9e5c3e', '#e3dccb'];
    const rows = 7;
    const rowH = h / rows;
    for (let r = 0; r < rows; r++) {
      const yTop = r * rowH;
      const yShelf = yTop + rowH - 10;
      // 层板下沿暖色隐形灯带
      ctx.fillStyle = 'rgba(255, 206, 138, 0.28)';
      ctx.fillRect(0, yTop + 2, w, 5);

      let bx = 10;
      while (bx < w - 12) {
        if (rand() < 0.08) {
          bx += 14 + rand() * 20;
          continue;
        }
        const bw = 6 + rand() * 11;
        const bh = rowH * (0.48 + rand() * 0.34);
        ctx.fillStyle = spineCols[Math.floor(rand() * spineCols.length)];
        ctx.fillRect(bx, yShelf - bh, bw, bh);
        // 细微白色/金色书脊标题横线
        if (bw > 9 && rand() < 0.65) {
          ctx.fillStyle = 'rgba(255,248,236,0.45)';
          ctx.fillRect(bx + 2, yShelf - bh + 8, bw - 4, 2);
          ctx.fillRect(bx + 2, yShelf - bh + 14, bw - 4, 6);
        }
        bx += bw + 1.5;
      }
      // 实体深胡桃木厚层板
      ctx.fillStyle = '#24150d';
      ctx.fillRect(0, yShelf, w, 10);
      ctx.fillStyle = '#4f3322';
      ctx.fillRect(0, yShelf, w, 2);
    }

    // 竖向实木立柱隔断
    for (let c = 0; c <= 8; c++) {
      ctx.fillStyle = '#21130b';
      ctx.fillRect(c * 128 - 5, 0, 10, h);
    }

    // 前景微弱温暖顾客坐姿剪影
    ctx.fillStyle = 'rgba(18, 12, 10, 0.62)';
    for (const px of [180, 390, 620, 840]) {
      ctx.beginPath();
      ctx.arc(px, h - 98, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(px - 34, h - 76, 68, 80, [24, 24, 0, 0]);
      ctx.fill();
    }
  } else if (kind === 'share_lounge') {
    // 二层 SHARE LOUNGE：现代东京暖蓝紫与木质共享阅读空间
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#181c36');
    bg.addColorStop(0.55, '#2b2848');
    bg.addColorStop(1, '#1c1828');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 6; i++) {
      const gx = 85 + i * 170;
      const rg = ctx.createRadialGradient(gx, 120, 10, gx, 220, 190);
      rg.addColorStop(0, 'rgba(170, 188, 255, 0.34)');
      rg.addColorStop(0.55, 'rgba(255, 196, 152, 0.16)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(gx - 200, 0, 400, h);
    }

    // 精致现代展示书格 + 艺术画框 + 暖色落地台灯
    for (let col = 0; col < 6; col++) {
      const x = 18 + col * 168;
      ctx.fillStyle = '#241e2e';
      ctx.fillRect(x, 38, 142, 340);
      for (let r = 0; r < 4; r++) {
        const y = 52 + r * 80;
        ctx.fillStyle = 'rgba(255, 226, 186, 0.22)';
        ctx.fillRect(x + 8, y, 126, 3);
        for (let b = 0; b < 9; b++) {
          ctx.fillStyle = b % 3 === 0 ? '#9ab0d6' : b % 2 === 0 ? '#c9b39c' : '#584b68';
          ctx.fillRect(x + 10 + b * 13, y + 18, 9, 48);
        }
        ctx.fillStyle = '#141220';
        ctx.fillRect(x, y + 68, 142, 8);
      }
    }
  } else if (kind === 'fruits_cafe') {
    // 渋谷西村水果甜品店一楼橱窗：暖金玻璃甜品冷藏柜 + 水果礼盒展陈 + 咖啡吧
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#2a221c');
    bg.addColorStop(0.5, '#423225');
    bg.addColorStop(1, '#1f1814');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 暖白柜台射灯与水果甜品展柜
    for (let i = 0; i < 4; i++) {
      const x = 36 + i * 244;
      const g = ctx.createLinearGradient(x, 60, x, 390);
      g.addColorStop(0, 'rgba(255, 232, 188, 0.35)');
      g.addColorStop(1, 'rgba(255, 200, 140, 0.08)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 76, 212, 310);

      // 三层透明玻璃甜品盘
      for (let s = 0; s < 3; s++) {
        const sy = 155 + s * 86;
        ctx.fillStyle = 'rgba(255, 250, 240, 0.55)';
        ctx.fillRect(x + 12, sy, 188, 5);
        for (let p = 0; p < 5; p++) {
          ctx.fillStyle = p % 2 === 0 ? '#f29f4b' : '#e65a6e';
          ctx.beginPath();
          ctx.arc(x + 34 + p * 36, sy - 14, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff4e6';
          ctx.fillRect(x + 22 + p * 36, sy - 10, 24, 9);
        }
      }
    }
    ctx.fillStyle = '#2d1c14';
    ctx.fillRect(0, 396, w, 116);
  } else if (kind === 'bookstore') {
    // 大盛堂書店一楼实景橱窗：亮白日光灯书架 + 新刊海报与杂志平铺台
    ctx.fillStyle = '#25262e';
    ctx.fillRect(0, 0, w, h);
    const ceil = ctx.createLinearGradient(0, 0, 0, 180);
    ceil.addColorStop(0, 'rgba(235, 244, 255, 0.42)');
    ceil.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ceil;
    ctx.fillRect(0, 0, w, 200);

    const coverCols = ['#d9dee8', '#b84248', '#2c548a', '#d9a441', '#2c6b54', '#e8dfd1', '#453c5c'];
    for (let r = 0; r < 5; r++) {
      const y = 52 + r * 86;
      ctx.fillStyle = '#181a22';
      ctx.fillRect(0, y + 66, w, 10);
      for (let c = 0; c < 18; c++) {
        const cx = 16 + c * 55;
        ctx.fillStyle = coverCols[Math.floor(rand() * coverCols.length)];
        ctx.fillRect(cx, y + 8, 42, 56);
        ctx.fillStyle = 'rgba(20,24,32,0.35)';
        ctx.fillRect(cx + 5, y + 15, 32, 10);
      }
    }
  } else {
    // 西武百货 / MAGNET 现代高级时尚橱窗：暗调聚光灯 + 时装假人剪影 + 金属衣架
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#161b28');
    bg.addColorStop(0.6, '#232a3c');
    bg.addColorStop(1, '#10141f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 4; i++) {
      const cx = 128 + i * 256;
      // 橱窗射灯锥光
      const spot = ctx.createRadialGradient(cx, 35, 10, cx, 260, 220);
      spot.addColorStop(0, 'rgba(245, 240, 232, 0.45)');
      spot.addColorStop(0.55, 'rgba(180, 200, 235, 0.16)');
      spot.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = spot;
      ctx.fillRect(cx - 120, 0, 240, h);

      // 精致极简时装假人/风衣展台轮廓
      ctx.fillStyle = '#0d1018';
      ctx.beginPath();
      ctx.arc(cx, 178, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = i % 2 === 0 ? '#c4b8a6' : '#354056';
      ctx.beginPath();
      ctx.moveTo(cx - 32, 206);
      ctx.lineTo(cx + 32, 206);
      ctx.lineTo(cx + 46, 396);
      ctx.lineTo(cx - 46, 396);
      ctx.closePath();
      ctx.fill();
      // 白色展台底座
      ctx.fillStyle = '#d4d9e2';
      ctx.fillRect(cx - 72, 412, 144, 62);
    }
  }

  return finalizeTexture(canvas);
}
