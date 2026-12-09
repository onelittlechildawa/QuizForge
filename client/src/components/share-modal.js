import QRCode from 'qrcode';
import { api } from '../api.js';
import { refreshIcons } from '../icons.js';
import { escapeHtml } from '../utils/dom.js';
import { closeModalDialog, openModalDialog } from '../utils/dialog.js';
import { buildChannelCopy, buildExternalShareUrls, copyText, shareLink } from '../utils/share.js';
import {
  POSTER_RATIOS,
  POSTER_THEMES,
  buildPosterFile,
  copyPosterToClipboard,
  downloadPoster,
  renderPosterCanvas
} from '../utils/poster.js';

const SHARE_DIALOG_ID = 'qfShareHubDialog';

let activePayload = null;
let activeTab = 'channels';
let activeTheme = 'minimal';
let activeRatio = 'card';
let useCompareLink = true;

function getDialog() {
  let dialog = document.querySelector(`#${SHARE_DIALOG_ID}`);
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = SHARE_DIALOG_ID;
    dialog.className = 'qf-dialog share-hub-dialog';
    dialog.setAttribute('closedby', 'any');
    dialog.setAttribute('aria-labelledby', 'shareHubTitle');
    document.body.appendChild(dialog);
  }
  return dialog;
}

function getEffectivePayload() {
  if (!activePayload) return null;
  if (activePayload.kind === 'result' && !useCompareLink) {
    return { ...activePayload, compareUrl: activePayload.url };
  }
  return activePayload;
}

function setStatusBanner(dialog, text, tone = 'success') {
  const banner = dialog.querySelector('#shareStatusBanner');
  if (!banner) return;
  banner.className = `share-inline-status is-${tone}`;
  banner.textContent = text;
  banner.hidden = false;
}

function trackShare(channel) {
  if (!activePayload?.quizId) return;
  api.recordShare(activePayload.quizId, {
    channel,
    resultId: activePayload.resultId || ''
  });
}

async function renderQrAndPoster(dialog) {
  const payload = getEffectivePayload();
  if (!payload) return;

  const qrCanvas = dialog.querySelector('#shareHubQrCanvas');
  if (qrCanvas) {
    const qrUrl = payload.compareUrl || payload.url;
    await QRCode.toCanvas(qrCanvas, qrUrl, {
      margin: 1,
      width: 176,
      color: { dark: '#0f172a', light: '#ffffff' }
    });
  }

  const posterWrap = dialog.querySelector('#posterPreviewCanvasWrap');
  if (posterWrap && activeTab === 'poster') {
    posterWrap.innerHTML = '<div class="poster-loading">正在渲染高清海报…</div>';
    try {
      const rendered = await renderPosterCanvas(payload, {
        themeId: activeTheme,
        ratioId: activeRatio
      });
      rendered.className = 'poster-preview-canvas';
      posterWrap.innerHTML = '';
      posterWrap.appendChild(rendered);
    } catch (error) {
      posterWrap.innerHTML = `<p class="muted">${escapeHtml(error.message || '海报渲染失败')}</p>`;
    }
  }
}

function renderDialogMarkup() {
  const payload = getEffectivePayload();
  const copyMap = buildChannelCopy(payload);
  const targetUrl = payload.compareUrl || payload.url;
  const isResult = payload.kind === 'result';

  return `
    <div class="share-hub-shell">
      <header class="share-hub-header">
        <div>
          <span class="eyebrow"><i data-lucide="share-2"></i> 一键多渠道分享中心</span>
          <h2 id="shareHubTitle">${escapeHtml(isResult ? `分享「${payload.resultName || payload.typeCode}」结果` : `分享《${payload.title}》`)}</h2>
        </div>
        <button class="icon-button" type="button" id="closeShareHub" aria-label="关闭分享中心">
          <i data-lucide="x"></i>
        </button>
      </header>

      <div class="share-tab-bar" role="tablist" aria-label="分享方式">
        <button type="button" role="tab" class="share-tab" data-share-tab="channels" aria-selected="${activeTab === 'channels'}">
          <i data-lucide="send"></i>
          <span>多渠道分发</span>
        </button>
        <button type="button" role="tab" class="share-tab" data-share-tab="poster" aria-selected="${activeTab === 'poster'}">
          <i data-lucide="image"></i>
          <span>高清海报工坊</span>
        </button>
        <button type="button" role="tab" class="share-tab" data-share-tab="embed" aria-selected="${activeTab === 'embed'}">
          <i data-lucide="code-2"></i>
          <span>文案与嵌入</span>
        </button>
      </div>

      <div id="shareStatusBanner" class="share-inline-status" role="status" aria-live="polite" hidden></div>

      ${isResult && activePayload.compareUrl ? `
        <div class="share-pk-toggle">
          <div>
            <strong>好友默契度 PK 模式</strong>
            <small>开启后，好友点开链接可直接测完并与你自动对比四维默契度</small>
          </div>
          <label class="toggle-pill">
            <input type="checkbox" id="shareCompareToggle" ${useCompareLink ? 'checked' : ''} />
            <span>${useCompareLink ? '已开启 PK 邀请' : '仅展示结果'}</span>
          </label>
        </div>
      ` : ''}

      <div class="share-panel" role="tabpanel" ${activeTab !== 'channels' ? 'hidden' : ''}>
        <div class="channel-grid">
          <button type="button" class="channel-tile channel-wechat" data-channel="wechat">
            <span class="channel-icon">💬</span>
            <strong>微信 / 朋友圈</strong>
            <small>复制种草文案 + 扫码</small>
          </button>
          <button type="button" class="channel-tile channel-xhs" data-channel="xiaohongshu">
            <span class="channel-icon">📕</span>
            <strong>小红书笔记</strong>
            <small>爆款排版 + 话题标签</small>
          </button>
          <button type="button" class="channel-tile channel-weibo" data-channel="weibo">
            <span class="channel-icon">🔥</span>
            <strong>新浪微博</strong>
            <small>一键直发微博动态</small>
          </button>
          <button type="button" class="channel-tile channel-qq" data-channel="qzone">
            <span class="channel-icon">🐧</span>
            <strong>QQ / 空间</strong>
            <small>直达空间 & 群聊接龙</small>
          </button>
          <button type="button" class="channel-tile channel-x" data-channel="x">
            <span class="channel-icon">𝕏</span>
            <strong>X / Twitter</strong>
            <small>一键生成推文发布</small>
          </button>
          <button type="button" class="channel-tile channel-jike" data-channel="community">
            <span class="channel-icon">⚡</span>
            <strong>即刻 / 豆瓣 / B站</strong>
            <small>复制社区讨论短评</small>
          </button>
          <button type="button" class="channel-tile channel-poster-quick" data-channel="poster-jump">
            <span class="channel-icon">🎨</span>
            <strong>生成分享海报</strong>
            <small>3 套主题 · 含专属码</small>
          </button>
          <button type="button" class="channel-tile channel-native" data-channel="native">
            <span class="channel-icon">📲</span>
            <strong>系统原生分享</strong>
            <small>调用手机/系统面板</small>
          </button>
        </div>

        <div class="share-bottom-split">
          <div class="share-link-box">
            <label for="shareDirectUrl">专属分享链接</label>
            <div class="share-strip">
              <code id="shareDirectUrl">${escapeHtml(targetUrl)}</code>
              <button class="button button-small button-primary" id="copyDirectLinkBtn" type="button">
                <i data-lucide="copy"></i>
                <span>复制链接</span>
              </button>
            </div>
            <p class="muted share-tip-note">分享给好友后，社区将实时统计分享热度；点击任意渠道即自动为你备好对应平台文案。</p>
          </div>

          <div class="share-qr-box">
            <canvas id="shareHubQrCanvas" width="176" height="176"></canvas>
            <small>微信 / 手机扫码直达</small>
          </div>
        </div>
      </div>

      <div class="share-panel" role="tabpanel" ${activeTab !== 'poster' ? 'hidden' : ''}>
        <div class="poster-studio-layout">
          <div class="poster-stage">
            <div id="posterPreviewCanvasWrap" class="poster-preview-wrap"></div>
          </div>
          <div class="poster-controls">
            <div>
              <span class="preview-label">视觉主题</span>
              <div class="poster-option-row">
                ${Object.values(POSTER_THEMES).map((theme) => `
                  <button type="button" class="pill-choice ${activeTheme === theme.id ? 'is-active' : ''}" data-poster-theme="${theme.id}">
                    ${escapeHtml(theme.label)}
                  </button>
                `).join('')}
              </div>
            </div>

            <div>
              <span class="preview-label">画幅比例</span>
              <div class="poster-option-row">
                ${Object.values(POSTER_RATIOS).map((ratio) => `
                  <button type="button" class="pill-choice ${activeRatio === ratio.id ? 'is-active' : ''}" data-poster-ratio="${ratio.id}">
                    ${escapeHtml(ratio.label)}
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="poster-action-stack">
              <button type="button" class="button button-primary button-wide" id="downloadPosterBtn">
                <i data-lucide="download"></i>
                <span>保存高清 PNG 海报</span>
              </button>
              <button type="button" class="button button-secondary button-wide" id="copyPosterImgBtn">
                <i data-lucide="clipboard-copy"></i>
                <span>复制图片（可直接粘贴到微信/QQ）</span>
              </button>
              <button type="button" class="button button-secondary button-wide" id="copyXhsCaptionBtn">
                <i data-lucide="sparkles"></i>
                <span>顺手复制小红书配图文案</span>
              </button>
            </div>
            <p class="muted">海报内置实时高清二维码，长按或扫码即可进入测试。</p>
          </div>
        </div>
      </div>

      <div class="share-panel" role="tabpanel" ${activeTab !== 'embed' ? 'hidden' : ''}>
        <div class="embed-stack">
          <div class="copy-card">
            <div class="copy-card-head">
              <strong>小红书 / 朋友圈爆款文案</strong>
              <button type="button" class="button button-small button-secondary" data-copy-preset="xiaohongshu">
                <i data-lucide="copy"></i><span>复制</span>
              </button>
            </div>
            <textarea readonly rows="5">${escapeHtml(copyMap.xiaohongshu)}</textarea>
          </div>

          <div class="copy-card">
            <div class="copy-card-head">
              <strong>Markdown 分享卡片（适合博客 / Notion / GitHub）</strong>
              <button type="button" class="button button-small button-secondary" data-copy-preset="markdown">
                <i data-lucide="copy"></i><span>复制</span>
              </button>
            </div>
            <textarea readonly rows="3">${escapeHtml(copyMap.markdown)}</textarea>
          </div>

          <div class="copy-card">
            <div class="copy-card-head">
              <strong>网页嵌入代码（iframe）</strong>
              <button type="button" class="button button-small button-secondary" data-copy-preset="embed">
                <i data-lucide="copy"></i><span>复制</span>
              </button>
            </div>
            <textarea readonly rows="2">${escapeHtml(copyMap.embed)}</textarea>
          </div>
        </div>
      </div>
    </div>
  `;
}

function bindDialogEvents(dialog) {
  const payload = getEffectivePayload();
  const copyMap = buildChannelCopy(payload);
  const externalUrls = buildExternalShareUrls(payload);

  dialog.querySelector('#closeShareHub')?.addEventListener('click', () => closeModalDialog(dialog));

  dialog.querySelectorAll('[data-share-tab]').forEach((tab) => {
    tab.addEventListener('click', async () => {
      activeTab = tab.dataset.shareTab;
      await paintDialog(dialog);
    });
  });

  dialog.querySelector('#shareCompareToggle')?.addEventListener('change', async (event) => {
    useCompareLink = event.target.checked;
    await paintDialog(dialog);
  });

  dialog.querySelector('#copyDirectLinkBtn')?.addEventListener('click', async () => {
    await copyText(payload.compareUrl || payload.url);
    trackShare('link');
    setStatusBanner(dialog, '专属链接已复制，快发给好友或群聊吧！');
  });

  dialog.querySelectorAll('[data-channel]').forEach((button) => {
    button.addEventListener('click', async () => {
      const channel = button.dataset.channel;
      if (channel === 'poster-jump') {
        activeTab = 'poster';
        await paintDialog(dialog);
        return;
      }

      if (channel === 'weibo') {
        trackShare('weibo');
        window.open(externalUrls.weibo, '_blank', 'noopener,noreferrer');
        setStatusBanner(dialog, '已打开微博分享窗口，可随时编辑并发布！');
        return;
      }

      if (channel === 'qzone') {
        await copyText(copyMap.qq);
        trackShare('qq');
        window.open(externalUrls.qzone, '_blank', 'noopener,noreferrer');
        setStatusBanner(dialog, '已打开 QQ 空间分享，同时复制了 QQ 群聊接龙文案！');
        return;
      }

      if (channel === 'x') {
        trackShare('x');
        window.open(externalUrls.x, '_blank', 'noopener,noreferrer');
        setStatusBanner(dialog, '已打开 X (Twitter) 发帖窗口！');
        return;
      }

      if (channel === 'native') {
        try {
          let files = [];
          try {
            const file = await buildPosterFile(payload, { themeId: activeTheme, ratioId: activeRatio });
            files = [file];
          } catch {
            files = [];
          }
          const mode = await shareLink({
            title: payload.title,
            text: copyMap.wechat,
            url: payload.compareUrl || payload.url,
            files
          });
          trackShare('native');
          setStatusBanner(
            dialog,
            mode === 'copied'
              ? '当前桌面浏览器不支持原生分享，已自动为你复制分享文案与链接！'
              : '已唤起系统分享面板！'
          );
        } catch (error) {
          if (error?.name !== 'AbortError') {
            await copyText(copyMap.wechat);
            setStatusBanner(dialog, '已为你复制分享文案和链接！');
          }
        }
        return;
      }

      const presetText = copyMap[channel] || copyMap.wechat;
      await copyText(presetText);
      trackShare(channel);
      const tips = {
        wechat: '已复制微信/朋友圈种草文案与链接！打开微信粘贴发送，或让好友直接扫右侧二维码。',
        xiaohongshu: '已复制小红书爆款排版文案 + 话题标签！推荐切换到「高清海报工坊」保存 3:4 海报一起发笔记。',
        community: '已复制社区动态短评文案，可直接粘贴到即刻、豆瓣或 B 站动态！'
      };
      setStatusBanner(dialog, tips[channel] || '已复制分享文案！');
    });
  });

  dialog.querySelectorAll('[data-poster-theme]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      activeTheme = btn.dataset.posterTheme;
      await paintDialog(dialog);
    });
  });

  dialog.querySelectorAll('[data-poster-ratio]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      activeRatio = btn.dataset.posterRatio;
      await paintDialog(dialog);
    });
  });

  dialog.querySelector('#downloadPosterBtn')?.addEventListener('click', async () => {
    await downloadPoster(payload, { themeId: activeTheme, ratioId: activeRatio });
    trackShare('poster');
    setStatusBanner(dialog, '高清 PNG 海报已保存至本地，可直接发朋友圈 / 小红书！');
  });

  dialog.querySelector('#copyPosterImgBtn')?.addEventListener('click', async () => {
    try {
      await copyPosterToClipboard(payload, { themeId: activeTheme, ratioId: activeRatio });
      trackShare('poster-copy');
      setStatusBanner(dialog, '海报图片已复制到剪贴板！在微信 / QQ 聊天框按 Ctrl+V / ⌘+V 即可发送。');
    } catch (error) {
      setStatusBanner(dialog, error.message || '复制图片失败，请点击下载保存海报。', 'warn');
    }
  });

  dialog.querySelector('#copyXhsCaptionBtn')?.addEventListener('click', async () => {
    await copyText(copyMap.xiaohongshu);
    trackShare('xiaohongshu');
    setStatusBanner(dialog, '小红书配图文案和热门标签已复制！');
  });

  dialog.querySelectorAll('[data-copy-preset]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const key = btn.dataset.copyPreset;
      await copyText(copyMap[key] || '');
      trackShare(key);
      setStatusBanner(dialog, '内容已复制到剪贴板！');
    });
  });
}

async function paintDialog(dialog) {
  dialog.innerHTML = renderDialogMarkup();
  bindDialogEvents(dialog);
  refreshIcons();
  await renderQrAndPoster(dialog);
}

export async function openShareModal(payload, { initialTab = 'channels' } = {}) {
  activePayload = payload;
  activeTab = initialTab;
  useCompareLink = Boolean(payload?.compareUrl);
  const dialog = getDialog();
  openModalDialog(dialog);
  await paintDialog(dialog);
}
