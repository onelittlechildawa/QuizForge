import QRCode from 'qrcode';

export const POSTER_THEMES = {
  minimal: {
    id: 'minimal',
    label: '极简白昼',
    bgTop: '#f1f5ff',
    bgBottom: '#ecfeff',
    cardBg: '#ffffff',
    cardBorder: '#dbe3ef',
    accent: '#2563eb',
    accentSecondary: '#0f766e',
    ink: '#0f172a',
    muted: '#475569',
    subtle: '#64748b',
    trackBg: '#e2e8f0',
    pillBg: '#eff6ff',
    pillInk: '#1d4ed8',
    qrDark: '#0f172a',
    qrLight: '#ffffff'
  },
  neon: {
    id: 'neon',
    label: '午夜霓虹',
    bgTop: '#0b1120',
    bgBottom: '#172554',
    cardBg: '#0f172a',
    cardBorder: '#1e3a8a',
    accent: '#38bdf8',
    accentSecondary: '#2dd4bf',
    ink: '#f8fafc',
    muted: '#cbd5e1',
    subtle: '#94a3b8',
    trackBg: '#1e293b',
    pillBg: 'rgba(56, 189, 248, 0.16)',
    pillInk: '#7dd3fc',
    qrDark: '#0f172a',
    qrLight: '#ffffff'
  },
  editorial: {
    id: 'editorial',
    label: '暖阳复古',
    bgTop: '#fff7ed',
    bgBottom: '#fef3c7',
    cardBg: '#fffdf9',
    cardBorder: '#fed7aa',
    accent: '#ea580c',
    accentSecondary: '#b45309',
    ink: '#292524',
    muted: '#57534e',
    subtle: '#78716c',
    trackBg: '#fde68a',
    pillBg: '#ffedd5',
    pillInk: '#c2410c',
    qrDark: '#292524',
    qrLight: '#ffffff'
  }
};

export const POSTER_RATIOS = {
  card: { id: 'card', label: '3:4 小红书海报', width: 1080, height: 1440 },
  story: { id: 'story', label: '9:16 竖屏壁纸', width: 1080, height: 1920 }
};

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
  }
  ctx.closePath();
}

function wrapLines(ctx, text, maxWidth, maxLines = 4) {
  const lines = [];
  let line = '';
  for (const char of String(text || '')) {
    if (char === '\n') {
      lines.push(line);
      line = '';
      if (lines.length >= maxLines) break;
      continue;
    }
    const candidate = line + char;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = char;
      if (lines.length >= maxLines) {
        lines[lines.length - 1] = `${lines[lines.length - 1].slice(0, -1)}…`;
        return lines;
      }
    } else {
      line = candidate;
    }
  }
  if (line && lines.length < maxLines) {
    lines.push(line);
  }
  return lines;
}

export async function renderPosterCanvas(payload, { themeId = 'minimal', ratioId = 'card' } = {}) {
  const theme = POSTER_THEMES[themeId] || POSTER_THEMES.minimal;
  const ratio = POSTER_RATIOS[ratioId] || POSTER_RATIOS.card;
  const canvas = document.createElement('canvas');
  canvas.width = ratio.width;
  canvas.height = ratio.height;
  const ctx = canvas.getContext('2d');

  // Background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, ratio.width, ratio.height);
  bgGrad.addColorStop(0, theme.bgTop);
  bgGrad.addColorStop(1, theme.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, ratio.width, ratio.height);

  // Subtle decorative glow orbs
  ctx.save();
  ctx.globalAlpha = themeId === 'neon' ? 0.22 : 0.14;
  const orb1 = ctx.createRadialGradient(ratio.width * 0.85, ratio.height * 0.12, 20, ratio.width * 0.85, ratio.height * 0.12, 360);
  orb1.addColorStop(0, theme.accent);
  orb1.addColorStop(1, 'transparent');
  ctx.fillStyle = orb1;
  ctx.fillRect(0, 0, ratio.width, ratio.height);

  const orb2 = ctx.createRadialGradient(ratio.width * 0.14, ratio.height * 0.86, 20, ratio.width * 0.14, ratio.height * 0.86, 380);
  orb2.addColorStop(0, theme.accentSecondary);
  orb2.addColorStop(1, 'transparent');
  ctx.fillStyle = orb2;
  ctx.fillRect(0, 0, ratio.width, ratio.height);
  ctx.restore();

  // Main card container
  const pad = 64;
  const cardX = pad;
  const cardY = pad;
  const cardW = ratio.width - pad * 2;
  const cardH = ratio.height - pad * 2;

  ctx.save();
  ctx.shadowColor = themeId === 'neon' ? 'rgba(0, 0, 0, 0.45)' : 'rgba(15, 23, 42, 0.10)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 18;
  drawRoundRect(ctx, cardX, cardY, cardW, cardH, 40);
  ctx.fillStyle = theme.cardBg;
  ctx.fill();
  ctx.restore();

  drawRoundRect(ctx, cardX, cardY, cardW, cardH, 40);
  ctx.strokeStyle = theme.cardBorder;
  ctx.lineWidth = 3;
  ctx.stroke();

  const innerX = cardX + 64;
  const innerW = cardW - 128;
  let y = cardY + 76;

  // Brand header bar
  drawRoundRect(ctx, innerX, y - 34, 52, 52, 14);
  ctx.fillStyle = theme.accent;
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 28px Inter, Noto Sans SC, sans-serif';
  ctx.fillText('Q', innerX + 14, y + 3);

  ctx.fillStyle = theme.ink;
  ctx.font = '800 32px Inter, Noto Sans SC, sans-serif';
  ctx.fillText('QuizForge 测趣工坊', innerX + 68, y - 2);

  ctx.fillStyle = theme.subtle;
  ctx.font = '600 22px Noto Sans SC, sans-serif';
  ctx.fillText(payload.category ? `${payload.category} · 趣味社区测评` : 'AI 趣味人格测评社区', innerX + 68, y + 26);

  // Rarity / Type badge top right
  const badgeText = payload.typeCode || payload.category || '16型测评';
  ctx.font = '800 26px Inter, Noto Sans SC, sans-serif';
  const badgeW = ctx.measureText(badgeText).width + 44;
  drawRoundRect(ctx, innerX + innerW - badgeW, y - 30, badgeW, 50, 25);
  ctx.fillStyle = theme.pillBg;
  ctx.fill();
  ctx.fillStyle = theme.pillInk;
  ctx.fillText(badgeText, innerX + innerW - badgeW + 22, y + 4);

  y += 90;

  // Quiz title kicker
  ctx.fillStyle = theme.accentSecondary;
  ctx.font = '700 28px Noto Sans SC, sans-serif';
  const kickerLines = wrapLines(ctx, `《${payload.title || '趣味测评'}》`, innerW, 2);
  for (const line of kickerLines) {
    ctx.fillText(line, innerX, y);
    y += 40;
  }

  y += 20;

  // Big Hero section
  const isResult = payload.kind === 'result';
  if (isResult) {
    // Emoji box
    drawRoundRect(ctx, innerX, y, 132, 132, 32);
    ctx.fillStyle = theme.pillBg;
    ctx.fill();
    ctx.font = '76px Apple Color Emoji, Segoe UI Emoji, Noto Color Emoji, sans-serif';
    ctx.fillText(payload.emoji || '✨', innerX + 26, y + 94);

    // Result name & typeCode
    ctx.fillStyle = theme.ink;
    ctx.font = '800 62px Noto Sans SC, sans-serif';
    const nameLines = wrapLines(ctx, payload.resultName || payload.typeCode || '专属类型', innerW - 160, 2);
    let nameY = y + 60;
    for (const line of nameLines) {
      ctx.fillText(line, innerX + 160, nameY);
      nameY += 72;
    }

    if (payload.rarityText) {
      ctx.fillStyle = theme.accent;
      ctx.font = '700 26px Noto Sans SC, sans-serif';
      ctx.fillText(payload.rarityText, innerX + 160, Math.max(nameY - 12, y + 118));
    }

    y += 178;

    // Summary block
    ctx.fillStyle = theme.muted;
    ctx.font = '500 32px Noto Sans SC, sans-serif';
    const summaryLines = wrapLines(ctx, payload.subtitle || '这是你的专属人格测评报告。', innerW, ratioId === 'story' ? 5 : 4);
    for (const line of summaryLines) {
      ctx.fillText(line, innerX, y);
      y += 50;
    }

    y += 30;

    // Divider
    ctx.fillStyle = theme.cardBorder;
    ctx.fillRect(innerX, y, innerW, 2);
    y += 52;

    // Dimensions bars
    ctx.fillStyle = theme.ink;
    ctx.font = '800 30px Noto Sans SC, sans-serif';
    ctx.fillText('四维人格倾向', innerX, y);
    y += 48;

    const scores = (payload.scores || []).slice(0, 4);
    const barSpacing = ratioId === 'story' ? 124 : 96;
    for (const score of scores) {
      const pct = Math.max(10, Math.min(100, Number(score.selectedPercentage || 50)));
      ctx.fillStyle = theme.ink;
      ctx.font = '700 28px Noto Sans SC, sans-serif';
      ctx.fillText(`${score.name}`, innerX, y);

      const rightLabel = `${score.selectedLabel} ${pct}%`;
      ctx.fillStyle = theme.accent;
      ctx.font = '700 26px Inter, Noto Sans SC, sans-serif';
      const rightW = ctx.measureText(rightLabel).width;
      ctx.fillText(rightLabel, innerX + innerW - rightW, y);

      drawRoundRect(ctx, innerX, y + 18, innerW, 22, 11);
      ctx.fillStyle = theme.trackBg;
      ctx.fill();

      const fillGrad = ctx.createLinearGradient(innerX, 0, innerX + innerW, 0);
      fillGrad.addColorStop(0, theme.accent);
      fillGrad.addColorStop(1, theme.accentSecondary);
      drawRoundRect(ctx, innerX, y + 18, Math.max(36, innerW * (pct / 100)), 22, 11);
      ctx.fillStyle = fillGrad;
      ctx.fill();

      y += barSpacing;
    }

    // Extra highlights on 9:16 story mode
    if (ratioId === 'story' && Array.isArray(payload.strengths) && payload.strengths.length) {
      y += 24;
      ctx.fillStyle = theme.ink;
      ctx.font = '800 30px Noto Sans SC, sans-serif';
      ctx.fillText('核心闪光点', innerX, y);
      y += 46;
      ctx.fillStyle = theme.muted;
      ctx.font = '500 28px Noto Sans SC, sans-serif';
      for (const item of payload.strengths.slice(0, 3)) {
        const sLines = wrapLines(ctx, `✦ ${item}`, innerW, 2);
        for (const sl of sLines) {
          ctx.fillText(sl, innerX, y);
          y += 42;
        }
        y += 10;
      }
    }
  } else {
    // Quiz invitation poster
    ctx.fillStyle = theme.ink;
    ctx.font = '800 66px Noto Sans SC, sans-serif';
    const titleLines = wrapLines(ctx, payload.title || '趣味人格测评', innerW, 3);
    for (const line of titleLines) {
      ctx.fillText(line, innerX, y + 40);
      y += 84;
    }

    y += 24;
    ctx.fillStyle = theme.muted;
    ctx.font = '500 34px Noto Sans SC, sans-serif';
    const introLines = wrapLines(ctx, payload.subtitle || '12 道情景题，生成你的四维雷达图与专属 16 型结果。', innerW, 4);
    for (const line of introLines) {
      ctx.fillText(line, innerX, y + 20);
      y += 52;
    }

    y += 44;
    const dims = (payload.dimensions || []).slice(0, 4);
    const featureCards = dims.length
      ? dims.map((dim, idx) => ({
        title: dim.name || `维度 ${idx + 1}`,
        sub: `${dim.positiveLabel} / ${dim.negativeLabel}`
      }))
      : [
        { title: '12 道情景题', sub: '沉浸式 5 档倾向作答' },
        { title: '四维雷达画像', sub: '可视化呈现性格坐标' },
        { title: '16 型深度解析', sub: '专属角色、优势与建议' },
        { title: '好友默契度 PK', sub: '测完自动对比双人契合度' }
      ];

    ctx.fillStyle = theme.ink;
    ctx.font = '800 30px Noto Sans SC, sans-serif';
    ctx.fillText(dims.length ? '四大测评维度' : '测评亮点', innerX, y);
    y += 32;
    const colW = (innerW - 24) / 2;
    const boxH = 128;
    featureCards.forEach((card, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = innerX + col * (colW + 24);
      const by = y + row * (boxH + 20);
      drawRoundRect(ctx, bx, by, colW, boxH, 20);
      ctx.fillStyle = theme.pillBg;
      ctx.fill();
      ctx.fillStyle = theme.ink;
      ctx.font = '800 28px Noto Sans SC, sans-serif';
      ctx.fillText(card.title, bx + 24, by + 50);
      ctx.fillStyle = theme.muted;
      ctx.font = '600 23px Noto Sans SC, sans-serif';
      ctx.fillText(card.sub, bx + 24, by + 94);
    });
  }

  // Footer QR section pinned to bottom of card
  const footerH = 220;
  const footerY = cardY + cardH - footerH - 44;

  drawRoundRect(ctx, innerX, footerY, innerW, footerH, 26);
  ctx.fillStyle = themeId === 'neon' ? 'rgba(30, 41, 59, 0.85)' : theme.pillBg;
  ctx.fill();

  // Render QR code to offscreen canvas
  const qrCanvas = document.createElement('canvas');
  const qrTargetUrl = payload.compareUrl || payload.url || window.location.href;
  await QRCode.toCanvas(qrCanvas, qrTargetUrl, {
    width: 172,
    margin: 1,
    color: {
      dark: theme.qrDark,
      light: theme.qrLight
    }
  });

  const qrX = innerX + innerW - 196;
  const qrY = footerY + 24;
  drawRoundRect(ctx, qrX - 8, qrY - 8, 188, 188, 18);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.drawImage(qrCanvas, qrX, qrY, 172, 172);

  // Footer CTA copy
  ctx.fillStyle = theme.ink;
  ctx.font = '800 34px Noto Sans SC, sans-serif';
  ctx.fillText(isResult ? '长按扫码测测你是哪一型' : '长按扫码立即开始测评', innerX + 34, footerY + 78);

  ctx.fillStyle = theme.muted;
  ctx.font = '500 24px Noto Sans SC, sans-serif';
  ctx.fillText(
    isResult ? '测完还能自动对比你和 TA 的四维默契度' : '12 道题 · 四维雷达图 · 16 型深度解析',
    innerX + 34,
    footerY + 124
  );

  ctx.fillStyle = theme.subtle;
  ctx.font = '600 22px Inter, sans-serif';
  ctx.fillText(window.location.host || 'quiz.onelittlechild.cn', innerX + 34, footerY + 174);

  return canvas;
}

export async function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('海报生成失败'));
    }, 'image/png');
  });
}

export async function downloadPoster(payload, options) {
  const canvas = await renderPosterCanvas(payload, options);
  const link = document.createElement('a');
  const slug = (payload.typeCode || payload.quizId || 'quizforge').replace(/[^a-zA-Z0-9_-]/g, '');
  link.download = `quizforge-${slug}-${options?.ratioId || 'card'}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  return canvas;
}

export async function copyPosterToClipboard(payload, options) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
    throw new Error('当前浏览器不支持直接复制图片，请点击下载保存海报。');
  }
  const canvas = await renderPosterCanvas(payload, options);
  const blob = await canvasToBlob(canvas);
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  return canvas;
}

export async function buildPosterFile(payload, options) {
  const canvas = await renderPosterCanvas(payload, options);
  const blob = await canvasToBlob(canvas);
  const slug = (payload.typeCode || payload.quizId || 'quizforge').replace(/[^a-zA-Z0-9_-]/g, '');
  return new File([blob], `quizforge-${slug}.png`, { type: 'image/png' });
}
