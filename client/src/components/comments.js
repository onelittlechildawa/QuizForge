import { api } from '../api.js';
import { refreshIcons } from '../icons.js';
import { openProfileModal } from './profile-modal.js';
import { getProfile } from '../utils/profile.js';
import { REACTION_META, escapeHtml, formatCount, formatRelativeTime } from '../utils/dom.js';
import { showToast } from '../utils/toast.js';

export function renderReactionsBar(reactions = { counts: {}, mine: [] }) {
  const mineSet = new Set(reactions.mine || []);
  return `
    <div class="reaction-strip" aria-label="社区快捷表态">
      ${REACTION_META.map((item) => {
        const active = mineSet.has(item.key);
        const count = Number(reactions.counts?.[item.key] || 0);
        return `
          <button
            type="button"
            class="reaction-pill ${active ? 'is-active' : ''}"
            data-reaction="${item.key}"
            aria-pressed="${active}"
          >
            <span class="reaction-emoji" aria-hidden="true">${item.emoji}</span>
            <span>${item.label}</span>
            <strong data-reaction-count>${formatCount(count)}</strong>
          </button>
        `;
      }).join('')}
    </div>
  `;
}

export function bindReactionsBar(container, quizId) {
  if (!container) return;
  container.querySelectorAll('[data-reaction]').forEach((button) => {
    button.addEventListener('click', async () => {
      const reaction = button.dataset.reaction;
      button.disabled = true;
      try {
        const { reactions } = await api.toggleReaction(quizId, reaction);
        const mineSet = new Set(reactions.mine || []);
        container.querySelectorAll('[data-reaction]').forEach((pill) => {
          const key = pill.dataset.reaction;
          const active = mineSet.has(key);
          pill.classList.toggle('is-active', active);
          pill.setAttribute('aria-pressed', String(active));
          const countEl = pill.querySelector('[data-reaction-count]');
          if (countEl) countEl.textContent = formatCount(reactions.counts?.[key] || 0);
        });
      } catch (error) {
        showToast(error.message || '互动失败', { tone: 'error' });
      } finally {
        button.disabled = false;
      }
    });
  });
}

function renderCommentItems(comments = []) {
  if (!comments.length) {
    return `
      <div class="comment-empty">
        <i data-lucide="message-square-dashed"></i>
        <p>还没有人留言，发一条评论晒出你的结果或吐槽吧！</p>
      </div>
    `;
  }

  return comments.map((comment) => `
    <article class="comment-item">
      <div class="comment-avatar" aria-hidden="true">${escapeHtml(comment.authorAvatar || '✨')}</div>
      <div class="comment-body">
        <div class="comment-meta">
          <strong>${escapeHtml(comment.authorName)}</strong>
          ${comment.typeCode ? `
            <span class="comment-type-badge">
              ${escapeHtml(comment.typeCode)}${comment.typeName ? ` · ${escapeHtml(comment.typeName)}` : ''}
            </span>
          ` : ''}
          <span class="comment-time">${escapeHtml(formatRelativeTime(comment.createdAt))}</span>
        </div>
        <p class="comment-text">${escapeHtml(comment.content)}</p>
        <div class="comment-actions">
          <button type="button" class="comment-like-btn" data-comment-like="${escapeHtml(comment.id)}">
            <i data-lucide="thumbs-up"></i>
            <span>${formatCount(comment.likeCount)}</span>
          </button>
        </div>
      </div>
    </article>
  `).join('');
}

export function mountCommentsSection(container, {
  quizId,
  initialComments = [],
  userTypeCode = '',
  userTypeName = ''
}) {
  if (!container) return;

  let comments = [...initialComments];
  let sort = 'latest';
  let onlySameType = false;

  const paint = () => {
    const profile = getProfile();
    container.innerHTML = `
      <section class="community-panel" id="comments">
        <div class="panel-head">
          <div>
            <h2>社区讨论区</h2>
            <p class="muted" style="margin-top: 4px; font-size: 14px;">共 <strong id="commentTotalCount">${comments.length}</strong> 条讨论 · 晒结果、找同型搭子</p>
          </div>
          <div class="comment-toolbar">
            ${userTypeCode ? `
              <button type="button" class="pill-choice ${onlySameType ? 'is-active' : ''}" id="filterSameTypeBtn">
                只看 ${escapeHtml(userTypeCode)} 同型
              </button>
            ` : ''}
            <div class="segmented-control" role="group" aria-label="评论排序">
              <button type="button" class="${sort === 'latest' ? 'is-active' : ''}" data-comment-sort="latest">最新</button>
              <button type="button" class="${sort === 'hot' ? 'is-active' : ''}" data-comment-sort="hot">最热</button>
            </div>
          </div>
        </div>

        <form class="comment-composer" id="commentComposerForm">
          <div class="composer-identity">
            <button type="button" class="identity-pill" id="composerEditIdentity" title="点击修改社区昵称与头像">
              <span>${escapeHtml(profile.avatar)}</span>
              <strong>${escapeHtml(profile.name)}</strong>
              ${userTypeCode ? `<span class="comment-type-badge">${escapeHtml(userTypeCode)}${userTypeName ? ` · ${escapeHtml(userTypeName)}` : ''}</span>` : ''}
              <i data-lucide="pencil"></i>
            </button>
            <span class="composer-hint">最多 300 字</span>
          </div>
          <div class="composer-input-row">
            <textarea
              id="commentTextarea"
              rows="2"
              maxlength="300"
              placeholder="${userTypeCode ? `作为 ${userTypeCode}，来聊聊准不准，或者寻找同型搭子…` : '聊聊这份测评的脑洞、吐槽或晒出你的结果…'}"
            ></textarea>
            <button type="submit" class="button button-primary" id="submitCommentBtn">
              <i data-lucide="send"></i>
              <span>发布评论</span>
            </button>
          </div>
        </form>

        <div class="comment-list" id="commentListWrap">
          ${renderCommentItems(comments)}
        </div>
      </section>
    `;

    container.querySelector('#composerEditIdentity')?.addEventListener('click', () => {
      openProfileModal(() => paint());
    });

    container.querySelector('#filterSameTypeBtn')?.addEventListener('click', async () => {
      onlySameType = !onlySameType;
      await reloadComments();
    });

    container.querySelectorAll('[data-comment-sort]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        sort = btn.dataset.commentSort;
        await reloadComments();
      });
    });

    container.querySelector('#commentComposerForm')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const textarea = container.querySelector('#commentTextarea');
      const submitBtn = container.querySelector('#submitCommentBtn');
      const content = textarea.value.trim();
      if (!content) {
        showToast('先写点想法再发布吧', { tone: 'error' });
        textarea.focus();
        return;
      }

      submitBtn.disabled = true;
      try {
        const res = await api.postComment(quizId, {
          content,
          typeCode: userTypeCode,
          typeName: userTypeName
        });
        comments.unshift(res.comment);
        textarea.value = '';
        paint();
        showToast('评论已发布！', { tone: 'success' });
      } catch (error) {
        showToast(error.message || '评论发布失败', { tone: 'error' });
      } finally {
        submitBtn.disabled = false;
      }
    });

    container.querySelectorAll('[data-comment-like]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const commentId = btn.dataset.commentLike;
        btn.disabled = true;
        try {
          const updated = await api.likeComment(quizId, commentId);
          btn.classList.add('is-liked');
          const span = btn.querySelector('span');
          if (span) span.textContent = formatCount(updated.likeCount);
          const target = comments.find((item) => item.id === commentId);
          if (target) target.likeCount = updated.likeCount;
        } catch (error) {
          showToast(error.message || '点赞失败', { tone: 'error' });
        } finally {
          btn.disabled = false;
        }
      });
    });

    refreshIcons();
  };

  const reloadComments = async () => {
    try {
      const res = await api.getComments(quizId, {
        sort,
        typeCode: onlySameType ? userTypeCode : ''
      });
      comments = res.comments || [];
      paint();
    } catch (error) {
      showToast(error.message || '加载评论失败', { tone: 'error' });
    }
  };

  paint();
}
