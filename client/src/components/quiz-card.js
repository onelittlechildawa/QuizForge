import { api } from '../api.js';
import { openShareModal } from './share-modal.js';
import { buildShareUrl } from '../utils/share.js';
import { CATEGORY_ICONS, escapeHtml, formatCount, formatRelativeTime } from '../utils/dom.js';
import { showToast } from '../utils/toast.js';

export function renderQuizCard(quiz, { badge = '' } = {}) {
  const icon = CATEGORY_ICONS[quiz.category] || 'sparkles';
  const tags = (quiz.tags || []).slice(0, 3);
  const isHot = quiz.playCount >= 3 || quiz.likeCount >= 2;

  return `
    <article class="quiz-card-shell" data-quiz-card="${escapeHtml(quiz.id)}">
      <div class="quiz-card">
        <div class="quiz-card-top">
          <span class="category-pill">
            <i data-lucide="${icon}"></i>
            <span>${escapeHtml(quiz.category || '性格趣味')}</span>
          </span>
          <div class="card-badges">
            ${badge ? `<span class="rank-pill">${escapeHtml(badge)}</span>` : ''}
            ${!badge && (quiz.isFeatured || isHot) ? '<span class="hot-pill">🔥 热门</span>' : ''}
          </div>
        </div>

        <a class="quiz-card-body" href="#/quiz/${encodeURIComponent(quiz.id)}">
          <h3 class="quiz-card-title">${escapeHtml(quiz.title)}</h3>
          <p class="quiz-card-intro">${escapeHtml(quiz.intro || '12 道趣味情景题，解锁四维雷达图与 16 型深度解析。')}</p>
        </a>

        ${tags.length ? `
          <div class="card-tag-row">
            ${tags.map((tag) => `<span class="mini-tag">#${escapeHtml(tag)}</span>`).join('')}
          </div>
        ` : ''}

        <div class="quiz-card-author">
          <span class="author-chip">
            <span class="avatar-dot" aria-hidden="true">${escapeHtml(quiz.authorAvatar || '✨')}</span>
            <span>${escapeHtml(quiz.authorName || '测趣创作者')}</span>
          </span>
          <span class="card-time">${escapeHtml(formatRelativeTime(quiz.createdAt))}</span>
        </div>

        <div class="quiz-card-footer">
          <div class="card-metrics">
            <span title="完成人次"><i data-lucide="users"></i> ${formatCount(quiz.playCount)}</span>
            <button
              type="button"
              class="metric-action ${quiz.likedByMe ? 'is-active' : ''}"
              data-card-like="${escapeHtml(quiz.id)}"
              aria-pressed="${Boolean(quiz.likedByMe)}"
              title="点赞测评"
            >
              <i data-lucide="heart"></i>
              <span data-like-count>${formatCount(quiz.likeCount)}</span>
            </button>
            <a class="metric-action" href="#/quiz/${encodeURIComponent(quiz.id)}#comments" title="参与讨论">
              <i data-lucide="message-circle"></i>
              <span>${formatCount(quiz.commentCount)}</span>
            </a>
            <button
              type="button"
              class="metric-action ${quiz.bookmarkedByMe ? 'is-bookmarked' : ''}"
              data-card-bookmark="${escapeHtml(quiz.id)}"
              aria-pressed="${Boolean(quiz.bookmarkedByMe)}"
              title="收藏测评"
            >
              <i data-lucide="bookmark"></i>
            </button>
          </div>

          <div class="card-cta-group">
            <button
              type="button"
              class="card-share-btn"
              data-card-share="${escapeHtml(quiz.id)}"
              title="一键多渠道分享"
              aria-label="分享《${escapeHtml(quiz.title)}》"
            >
              <i data-lucide="share-2"></i>
            </button>
            <a class="card-play-btn" href="#/quiz/${encodeURIComponent(quiz.id)}">
              <span>去测</span>
              <i data-lucide="arrow-right"></i>
            </a>
          </div>
        </div>
      </div>
    </article>
  `;
}

export function bindQuizCardActions(container, quizList = []) {
  if (!container) return;
  const quizMap = new Map(quizList.map((item) => [item.id, item]));

  container.querySelectorAll('[data-card-like]').forEach((button) => {
    button.addEventListener('click', async (event) => {
      event.preventDefault();
      const quizId = button.dataset.cardLike;
      button.disabled = true;
      try {
        const res = await api.toggleLike(quizId);
        button.classList.toggle('is-active', res.liked);
        button.setAttribute('aria-pressed', String(res.liked));
        const countEl = button.querySelector('[data-like-count]');
        if (countEl) countEl.textContent = formatCount(res.likeCount);
        const item = quizMap.get(quizId);
        if (item) {
          item.likedByMe = res.liked;
          item.likeCount = res.likeCount;
        }
      } catch (error) {
        showToast(error.message || '点赞失败', { tone: 'error' });
      } finally {
        button.disabled = false;
      }
    });
  });

  container.querySelectorAll('[data-card-bookmark]').forEach((button) => {
    button.addEventListener('click', async (event) => {
      event.preventDefault();
      const quizId = button.dataset.cardBookmark;
      button.disabled = true;
      try {
        const res = await api.toggleBookmark(quizId);
        button.classList.toggle('is-bookmarked', res.bookmarked);
        button.setAttribute('aria-pressed', String(res.bookmarked));
        const item = quizMap.get(quizId);
        if (item) {
          item.bookmarkedByMe = res.bookmarked;
          item.bookmarkCount = res.bookmarkCount;
        }
        showToast(res.bookmarked ? '已收藏到「我的」清单' : '已取消收藏', { tone: 'success' });
      } catch (error) {
        showToast(error.message || '收藏失败', { tone: 'error' });
      } finally {
        button.disabled = false;
      }
    });
  });

  container.querySelectorAll('[data-card-share]').forEach((button) => {
    button.addEventListener('click', async (event) => {
      event.preventDefault();
      const quizId = button.dataset.cardShare;
      const item = quizMap.get(quizId);
      if (!item) return;
      openShareModal({
        kind: 'quiz',
        quizId: item.id,
        title: item.title,
        subtitle: item.intro,
        category: item.category,
        tags: item.tags || [],
        url: buildShareUrl(`/quiz/${item.id}`)
      });
    });
  });
}
