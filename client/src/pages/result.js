import {
  Chart,
  Filler,
  Legend,
  LineElement,
  PointElement,
  RadarController,
  RadialLinearScale,
  Tooltip
} from 'chart.js';
import { api } from '../api.js';
import { refreshIcons } from '../icons.js';
import { openShareModal } from '../components/share-modal.js';
import { bindQuizCardActions, renderQuizCard } from '../components/quiz-card.js';
import { bindReactionsBar, mountCommentsSection, renderReactionsBar } from '../components/comments.js';
import { buildShareUrl, copyText } from '../utils/share.js';
import { getProfile, recordResultHistory } from '../utils/profile.js';
import { escapeHtml, formatCount, renderError, renderLoader } from '../utils/dom.js';
import { showToast } from '../utils/toast.js';

Chart.register(RadarController, RadialLinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

let activeChart = null;

function computeRarity(stats, typeCode) {
  if (!stats?.total) {
    return { badge: '✨ 先锋探索者', text: '全站首批解锁此结果' };
  }
  const current = stats.distribution.find((item) => item.typeCode === typeCode);
  const pct = current?.percentage ?? 0;
  if (stats.total < 3) {
    return { badge: `🌟 早期稀有 · ${pct || 100}%`, text: `全站已有 ${stats.total} 人完成` };
  }
  if (pct <= 8) {
    return { badge: `💎 稀有灵魂 Top ${Math.max(1, pct)}%`, text: `全站仅 ${pct}% 的人测出 ${typeCode}` };
  }
  if (pct <= 18) {
    return { badge: `✨ 小众宝藏 · ${pct}%`, text: `全站 ${pct}% 的人与你同型` };
  }
  return { badge: `🔥 人气阵营 · ${pct}%`, text: `全站 ${pct}% 的人与你同型` };
}

function computeCompatibility(resultA, resultB) {
  const dimsA = resultA.scores?.dimensions || [];
  const dimsB = resultB.scores?.dimensions || [];
  if (!dimsA.length || !dimsB.length) return null;

  const byIdB = new Map(dimsB.map((d) => [d.id, d]));
  const details = [];
  let sumSimilarity = 0;

  for (const dimA of dimsA) {
    const dimB = byIdB.get(dimA.id);
    if (!dimB) continue;
    // Signed position on [-100, +100]
    const posA = dimA.selectedCode === dimA.positiveCode ? dimA.selectedPercentage : -dimA.selectedPercentage;
    const posB = dimB.selectedCode === dimB.positiveCode ? dimB.selectedPercentage : -dimB.selectedPercentage;
    const similarity = Math.max(0, Math.round(100 - (Math.abs(posA - posB) / 2)));
    const sameSide = dimA.selectedCode === dimB.selectedCode;
    sumSimilarity += similarity;
    details.push({
      name: dimA.name,
      similarity,
      sameSide,
      labelA: `${dimA.selectedLabel} ${dimA.selectedPercentage}%`,
      labelB: `${dimB.selectedLabel} ${dimB.selectedPercentage}%`,
      tag: similarity >= 80 ? '高度同频' : sameSide ? '志同道合' : '奇妙互补'
    });
  }

  const score = details.length ? Math.round(sumSimilarity / details.length) : 75;
  let title = '灵魂双子星';
  let summary = '你们在多数维度上高度同频，一个眼神就能懂彼此的想法！';
  if (score < 55) {
    title = '黄金互补拍档';
    summary = '你们像磁铁的两极，视角截然不同却能互相补全盲区，碰撞出意想不到的火花！';
  } else if (score < 78) {
    title = '默契共鸣搭子';
    summary = '既有让人安心的共同语言，又保留了刚刚好的新鲜感与互补空间！';
  }

  return { score, title, summary, details };
}

function renderComparisonCard(mine, other, compat) {
  if (!other || !compat) return '';
  return `
    <section class="pk-report-card">
      <div class="pk-report-head">
        <div>
          <span class="eyebrow"><i data-lucide="swords"></i> 双人默契度 PK 报告</span>
          <h2>${escapeHtml(compat.title)} · 契合度 ${compat.score}%</h2>
          <p class="muted">${escapeHtml(compat.summary)}</p>
        </div>
        <div class="pk-score-ring">
          <strong>${compat.score}%</strong>
          <span>默契指数</span>
        </div>
      </div>

      <div class="pk-versus-grid">
        <div class="pk-person-card is-me">
          <span class="pk-role-tag">你 · ${escapeHtml(mine.visitorName)}</span>
          <div class="pk-person-main">
            <span class="pk-emoji">${escapeHtml(mine.result?.emoji || '✨')}</span>
            <div>
              <strong>${escapeHtml(mine.result?.name || mine.typeCode)}</strong>
              <span>${escapeHtml(mine.typeCode)}</span>
            </div>
          </div>
        </div>
        <div class="pk-vs-badge">VS</div>
        <div class="pk-person-card is-other">
          <span class="pk-role-tag">TA · ${escapeHtml(other.visitorName)}</span>
          <div class="pk-person-main">
            <span class="pk-emoji">${escapeHtml(other.result?.emoji || '✨')}</span>
            <div>
              <strong>${escapeHtml(other.result?.name || other.typeCode)}</strong>
              <span>${escapeHtml(other.typeCode)}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="pk-dim-grid">
        ${compat.details.map((item) => `
          <div class="pk-dim-row">
            <div class="pk-dim-top">
              <strong>${escapeHtml(item.name)}</strong>
              <span class="pk-tag ${item.sameSide ? 'is-sync' : 'is-comp'}">${escapeHtml(item.tag)} · ${item.similarity}%</span>
            </div>
            <div class="pk-dim-labels">
              <span>你：${escapeHtml(item.labelA)}</span>
              <span>TA：${escapeHtml(item.labelB)}</span>
            </div>
          </div>
        `).join('')}
      </div>

      <div class="action-row" style="margin-top: 16px;">
        <button type="button" class="button button-small button-primary" id="copyPkReportBtn">
          <i data-lucide="share-2"></i>
          <span>复制双人默契战报</span>
        </button>
      </div>
    </section>
  `;
}

function renderDistributionBoard(stats, resultData) {
  if (!stats?.total || !stats.distribution?.length) {
    return '<p class="muted">你是首批完成者，更多社区分布数据正在汇集中。</p>';
  }
  const resultMap = new Map((resultData.quiz.results || []).map((item) => [item.typeCode, item]));
  const items = stats.distribution.slice(0, 8);

  return `
    <div class="dist-board">
      ${items.map((item) => {
        const matched = resultMap.get(item.typeCode);
        const isMine = item.typeCode === resultData.typeCode;
        return `
          <div class="dist-bar-row ${isMine ? 'is-mine' : ''}">
            <div class="dist-bar-label">
              <span>${escapeHtml(matched?.emoji || '✨')}</span>
              <strong>${escapeHtml(item.typeCode)}</strong>
              <small>${escapeHtml(matched?.name || '')}</small>
              ${isMine ? '<em class="mine-tag">你在这</em>' : ''}
            </div>
            <div class="dist-bar-track">
              <span style="width: ${Math.max(4, item.percentage)}%"></span>
            </div>
            <span class="dist-bar-pct">${item.percentage}%</span>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function renderResultPage(resultData, stats, compareData, compat) {
  const result = resultData.result;
  const scores = resultData.scores.dimensions || [];
  const rarity = computeRarity(stats, resultData.typeCode);
  const url = buildShareUrl(`/result/${resultData.id}`);
  const profile = getProfile();
  const isOwner = !resultData.visitorId || resultData.visitorId === profile.visitorId;

  return `
    <section class="result-page-shell">
      <div class="quiz-breadcrumb">
        <a class="text-link" href="#/quiz/${encodeURIComponent(resultData.quizId)}">
          <i data-lucide="chevron-left"></i> 返回《${escapeHtml(resultData.quiz.title)}》
        </a>
        <div class="result-top-actions">
          <a class="button button-small button-secondary" href="#/quiz/${encodeURIComponent(resultData.quizId)}?start=1">
            <i data-lucide="rotate-ccw"></i>
            <span>重测一次</span>
          </a>
          <button type="button" class="button button-small button-primary" id="topShareHubBtn">
            <i data-lucide="share-2"></i>
            <span>多渠道分享</span>
          </button>
        </div>
      </div>

      ${renderComparisonCard(resultData, compareData, compat)}

      <article class="result-summary" id="resultCard">
        <div class="result-summary-top">
          <span class="eyebrow" style="margin-bottom: 0;"><i data-lucide="trophy"></i> ${escapeHtml(resultData.quiz.title)}</span>
          <span class="rarity-pill">${escapeHtml(rarity.badge)}</span>
        </div>
        <div class="result-title-row">
          <span class="result-emoji">${escapeHtml(result?.emoji || '✨')}</span>
          <div>
            <div class="result-owner-line">
              <span>${escapeHtml(resultData.visitorName || '匿名旅人')} 的专属结果</span>
              <span>·</span>
              <span>${escapeHtml(rarity.text)}</span>
            </div>
            <h1>${escapeHtml(result?.name || resultData.typeCode)}</h1>
            <p>${escapeHtml(result?.summary || '这是你的本次测评结果。')}</p>
          </div>
        </div>
        <div class="result-badge-row">
          <span class="type-badge">${escapeHtml(resultData.typeCode)}</span>
          <div class="quick-share-pills">
            <button type="button" class="quick-channel-btn" data-quick-share="channels">
              <i data-lucide="send"></i><span>微信 / 小红书 / 微博</span>
            </button>
            <button type="button" class="quick-channel-btn is-accent" data-quick-share="poster">
              <i data-lucide="image"></i><span>生成炫耀海报</span>
            </button>
            <button type="button" class="quick-channel-btn" id="quickCopyLinkBtn">
              <i data-lucide="link"></i><span>复制链接</span>
            </button>
          </div>
        </div>
      </article>

      <section class="pk-invite-bar">
        <div class="pk-invite-copy">
          <span class="pk-invite-icon">🤝</span>
          <div>
            <strong>${isOwner ? '想看看好友和你有多默契？' : `测测你和 ${escapeHtml(resultData.visitorName)} 的默契度！`}</strong>
            <p class="muted">${isOwner ? '发给好友或群聊，对方测完立即生成双人叠加雷达图与四维默契打分。' : '1 分钟答完同款 12 题，立即解锁你们的双人四维默契度报告。'}</p>
          </div>
        </div>
        <div class="pk-invite-actions">
          <a class="button button-primary" href="#/quiz/${encodeURIComponent(resultData.quizId)}?fromResult=${encodeURIComponent(resultData.id)}">
            <i data-lucide="swords"></i>
            <span>${isOwner ? '换朋友来测并 PK' : '立即测测我和 TA 的默契度'}</span>
          </a>
          <button type="button" class="button button-secondary" id="invitePkShareBtn">
            <i data-lucide="share-2"></i>
            <span>发送 PK 邀请</span>
          </button>
        </div>
      </section>

      <div class="result-layout">
        <section class="result-panel">
          <div class="panel-head">
            <h2>${compareData ? '双人四维叠加画像' : '四维人格画像'}</h2>
            <span>${escapeHtml(resultData.quiz.topic)}</span>
          </div>
          <canvas id="radarChart" width="520" height="360"></canvas>
          <div class="score-list">
            ${scores.map((score) => `
              <div class="score-item">
                <div>
                  <strong>${escapeHtml(score.name)}</strong>
                  <span>${escapeHtml(score.selectedLabel)} ${score.selectedPercentage}%</span>
                </div>
                <div class="score-track">
                  <span style="width: ${score.selectedPercentage}%"></span>
                </div>
              </div>
            `).join('')}
          </div>
        </section>

        <div class="result-right-stack">
          <section class="result-panel">
            <div class="panel-head">
              <h2>深度结果解读</h2>
              <span>${escapeHtml(resultData.typeCode)}</span>
            </div>
            <div class="insight-grid">
              <div>
                <h3>✨ 核心优势</h3>
                <ul>${(result?.strengths || []).map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
              </div>
              <div>
                <h3>🧭 现实生活建议</h3>
                <ul>${(result?.suggestions || []).map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
              </div>
            </div>
          </section>

          <section class="result-panel">
            <div class="panel-head">
              <h2>全站人群分布</h2>
              <span><i data-lucide="users" style="width: 14px; height: 14px; vertical-align: -2px;"></i> ${formatCount(stats.total)} 人完成</span>
            </div>
            ${renderDistributionBoard(stats, resultData)}
          </section>
        </div>
      </div>

      <section class="result-panel result-community-bar">
        <div class="panel-head" style="margin-bottom: 12px;">
          <h2>准不准？给这份测评表个态</h2>
          <div class="quiz-utility-actions">
            <button type="button" class="button button-small button-secondary ${resultData.quiz.likedByMe ? 'is-liked-btn' : ''}" id="resultLikeQuizBtn">
              <i data-lucide="heart"></i>
              <span>${resultData.quiz.likedByMe ? '已赞' : '点赞'} (<em id="resultQuizLikes">${formatCount(resultData.quiz.likeCount)}</em>)</span>
            </button>
            <button type="button" class="button button-small button-secondary ${resultData.quiz.bookmarkedByMe ? 'is-bookmarked-btn' : ''}" id="resultBookmarkQuizBtn">
              <i data-lucide="bookmark"></i>
              <span>${resultData.quiz.bookmarkedByMe ? '已收藏' : '收藏'}</span>
            </button>
          </div>
        </div>
        <div id="resultReactionsMount">
          ${renderReactionsBar(resultData.reactions)}
        </div>
        <div class="share-strip" style="margin-top: 16px;">
          <code>${escapeHtml(url)}</code>
          <button class="button button-small button-primary" id="openFullShareHub" type="button">
            <i data-lucide="share-2"></i>
            <span>打开 8 渠道分享与海报工坊</span>
          </button>
        </div>
      </section>

      <div id="resultCommentsMount"></div>

      ${resultData.related?.length ? `
        <section class="related-section">
          <div class="section-head">
            <div>
              <span class="eyebrow">Next Challenge</span>
              <h2>意犹未尽？顺手再测一份</h2>
            </div>
            <a class="text-link" href="#/discover">全部测评 <i data-lucide="arrow-right"></i></a>
          </div>
          <div class="community-card-grid" id="resultRelatedGrid">
            ${resultData.related.map((item) => renderQuizCard(item)).join('')}
          </div>
        </section>
      ` : ''}
    </section>
  `;
}

function drawChart(scores, compareScores = null, compareName = 'TA') {
  const canvas = document.querySelector('#radarChart');
  if (!canvas) return;
  activeChart?.destroy();

  const datasets = [{
    label: '你的倾向',
    data: scores.map((score) => score.selectedPercentage),
    borderColor: '#2563eb',
    backgroundColor: 'rgba(37, 99, 235, 0.16)',
    pointBackgroundColor: '#2563eb',
    pointBorderColor: '#ffffff',
    pointRadius: 4,
    borderWidth: 2.5,
    fill: true
  }];

  if (Array.isArray(compareScores) && compareScores.length === scores.length) {
    datasets.push({
      label: `${compareName} 的倾向`,
      data: compareScores.map((score) => score.selectedPercentage),
      borderColor: '#f97363',
      backgroundColor: 'rgba(249, 115, 99, 0.16)',
      pointBackgroundColor: '#f97363',
      pointBorderColor: '#ffffff',
      pointRadius: 4,
      borderWidth: 2.5,
      fill: true
    });
  }

  activeChart = new Chart(canvas, {
    type: 'radar',
    data: {
      labels: scores.map((score) => score.name),
      datasets
    },
    options: {
      responsive: true,
      scales: {
        r: {
          min: 0,
          max: 100,
          ticks: { stepSize: 25, color: '#64748b', backdropColor: 'transparent' },
          grid: { color: '#e2e8f0' },
          angleLines: { color: '#e2e8f0' },
          pointLabels: { color: '#0f172a', font: { size: 13, weight: '600' } }
        }
      },
      plugins: {
        legend: {
          display: datasets.length > 1,
          position: 'bottom'
        }
      }
    }
  });
}

export const resultPage = {
  async render() {
    return `<section id="resultMount">${renderLoader('正在生成专属结果报告')}</section>`;
  },

  async mount(context) {
    const mount = document.querySelector('#resultMount');
    const compareId = context.query.get('compare') || '';

    try {
      const { result } = await api.getResult(context.params.id);
      const [statsPayload, commentsPayload, comparePayload] = await Promise.all([
        api.getStats(result.quizId),
        api.getComments(result.quizId, { sort: 'latest' }),
        compareId && compareId !== result.id ? api.getResult(compareId).catch(() => null) : Promise.resolve(null)
      ]);

      const stats = statsPayload.stats;
      const compareResult = comparePayload?.result?.quizId === result.quizId ? comparePayload.result : null;
      const compat = compareResult ? computeCompatibility(result, compareResult) : null;
      const rarity = computeRarity(stats, result.typeCode);

      if (result.visitorId === getProfile().visitorId) {
        recordResultHistory({
          resultId: result.id,
          quizId: result.quizId,
          quizTitle: result.quiz.title,
          quizCategory: result.quiz.category,
          typeCode: result.typeCode,
          resultName: result.result?.name || result.typeCode,
          resultEmoji: result.result?.emoji || '✨',
          createdAt: result.createdAt
        });
      }

      const sharePayload = {
        kind: 'result',
        quizId: result.quizId,
        resultId: result.id,
        title: result.quiz.title,
        subtitle: result.result?.summary || '',
        category: result.quiz.category,
        tags: result.quiz.tags || [],
        typeCode: result.typeCode,
        resultName: result.result?.name || result.typeCode,
        emoji: result.result?.emoji || '✨',
        rarityText: rarity.text,
        scores: result.scores.dimensions || [],
        strengths: result.result?.strengths || [],
        url: buildShareUrl(`/result/${result.id}`),
        compareUrl: buildShareUrl(`/quiz/${result.quizId}?fromResult=${result.id}`)
      };

      mount.innerHTML = renderResultPage(result, stats, compareResult, compat);
      drawChart(
        result.scores.dimensions || [],
        compareResult?.scores?.dimensions || null,
        compareResult?.visitorName || 'TA'
      );

      mount.querySelector('#topShareHubBtn')?.addEventListener('click', () => openShareModal(sharePayload));
      mount.querySelector('#openFullShareHub')?.addEventListener('click', () => openShareModal(sharePayload));
      mount.querySelector('#invitePkShareBtn')?.addEventListener('click', () => openShareModal(sharePayload, { initialTab: 'channels' }));

      mount.querySelector('#copyPkReportBtn')?.addEventListener('click', async () => {
        if (!compareResult || !compat) return;
        const pkUrl = buildShareUrl(`/result/${result.id}?compare=${compareResult.id}`);
        const text = `🤝 我和 ${compareResult.visitorName} 在《${result.quiz.title}》的默契度高达 ${compat.score}%（${compat.title}）！\n我是 ${result.result?.emoji || '✨'}${result.result?.name || result.typeCode}（${result.typeCode}），TA 是 ${compareResult.result?.emoji || '✨'}${compareResult.result?.name || compareResult.typeCode}（${compareResult.typeCode}）\n点击围观战报或测测你和我的默契度 👉 ${pkUrl}`;
        await copyText(text);
        api.recordShare(result.quizId, { channel: 'pk-report', resultId: result.id });
        showToast('双人默契战报文案与链接已复制！', { tone: 'success' });
      });

      mount.querySelectorAll('[data-quick-share]').forEach((btn) => {
        btn.addEventListener('click', () => {
          openShareModal(sharePayload, { initialTab: btn.dataset.quickShare });
        });
      });

      mount.querySelector('#quickCopyLinkBtn')?.addEventListener('click', async () => {
        await copyText(sharePayload.url);
        api.recordShare(result.quizId, { channel: 'link', resultId: result.id });
        showToast('结果报告链接已复制！', { tone: 'success' });
      });

      mount.querySelector('#resultLikeQuizBtn')?.addEventListener('click', async (event) => {
        const btn = event.currentTarget;
        btn.disabled = true;
        try {
          const res = await api.toggleLike(result.quizId);
          btn.classList.toggle('is-liked-btn', res.liked);
          btn.querySelector('span').innerHTML = `${res.liked ? '已赞' : '点赞'} (<em id="resultQuizLikes">${formatCount(res.likeCount)}</em>)`;
        } catch (error) {
          showToast(error.message || '点赞失败', { tone: 'error' });
        } finally {
          btn.disabled = false;
        }
      });

      mount.querySelector('#resultBookmarkQuizBtn')?.addEventListener('click', async (event) => {
        const btn = event.currentTarget;
        btn.disabled = true;
        try {
          const res = await api.toggleBookmark(result.quizId);
          btn.classList.toggle('is-bookmarked-btn', res.bookmarked);
          btn.querySelector('span').textContent = res.bookmarked ? '已收藏' : '收藏';
          showToast(res.bookmarked ? '已收藏到「我的档案」' : '已取消收藏', { tone: 'success' });
        } catch (error) {
          showToast(error.message || '收藏失败', { tone: 'error' });
        } finally {
          btn.disabled = false;
        }
      });

      bindReactionsBar(mount.querySelector('#resultReactionsMount'), result.quizId);

      mountCommentsSection(mount.querySelector('#resultCommentsMount'), {
        quizId: result.quizId,
        initialComments: commentsPayload.comments || [],
        userTypeCode: result.typeCode,
        userTypeName: result.result?.name || ''
      });

      bindQuizCardActions(mount.querySelector('#resultRelatedGrid'), result.related || []);
      refreshIcons();
    } catch (error) {
      mount.innerHTML = renderError(error.message);
      refreshIcons();
    }
  }
};
