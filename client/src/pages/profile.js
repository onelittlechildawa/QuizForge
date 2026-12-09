import { api } from '../api.js';
import { refreshIcons } from '../icons.js';
import { openProfileModal } from '../components/profile-modal.js';
import { openShareModal } from '../components/share-modal.js';
import { bindQuizCardActions, renderQuizCard } from '../components/quiz-card.js';
import { buildShareUrl } from '../utils/share.js';
import { escapeHtml, formatRelativeTime, renderLoader } from '../utils/dom.js';
import { getCreatedQuizIds, getProfile, getResultHistory } from '../utils/profile.js';

export const profilePage = {
  async render() {
    const profile = getProfile();
    const history = getResultHistory();
    const createdIds = getCreatedQuizIds();

    return `
      <section class="profile-hero-card">
        <div class="profile-hero-main">
          <div class="profile-hero-avatar" id="meAvatar">${escapeHtml(profile.avatar)}</div>
          <div>
            <span class="eyebrow"><i data-lucide="sparkles"></i> 我的社区档案</span>
            <h1 id="meName">${escapeHtml(profile.name)}</h1>
            <p class="muted" id="meBio">${escapeHtml(profile.bio || '热爱一切有趣的灵魂测评')}</p>
          </div>
        </div>
        <div class="profile-hero-right">
          <div class="profile-mini-stats">
            <div><strong id="meHistoryCount">${history.length}</strong><span>测过</span></div>
            <div><strong id="meBookmarkCount">-</strong><span>收藏</span></div>
            <div><strong id="meCreatedCount">${createdIds.length}</strong><span>创建</span></div>
          </div>
          <button type="button" class="button button-secondary" id="editMeProfileBtn">
            <i data-lucide="pencil"></i>
            <span>编辑名片</span>
          </button>
        </div>
      </section>

      <div class="rank-tablist" role="tablist" aria-label="个人档案标签">
        <button type="button" role="tab" class="rank-tab" data-me-tab="history" aria-selected="true">🧭 我的测评记录</button>
        <button type="button" role="tab" class="rank-tab" data-me-tab="bookmarks" aria-selected="false">🔖 我的收藏清单</button>
        <button type="button" role="tab" class="rank-tab" data-me-tab="created" aria-selected="false">✨ 我创建的测评</button>
      </div>

      <section id="meTabMount" style="margin-top: 22px;">${renderLoader('正在读取档案')}</section>
    `;
  },

  async mount() {
    const mount = document.querySelector('#meTabMount');
    let activeTab = 'history';
    let bookmarkedQuizzes = null;
    let createdQuizzes = null;

    document.querySelector('#editMeProfileBtn')?.addEventListener('click', () => {
      openProfileModal((saved) => {
        document.querySelector('#meAvatar').textContent = saved.avatar;
        document.querySelector('#meName').textContent = saved.name;
        document.querySelector('#meBio').textContent = saved.bio || '热爱一切有趣的灵魂测评';
      });
    });

    const paintTab = async () => {
      if (activeTab === 'history') {
        const history = getResultHistory();
        if (!history.length) {
          mount.innerHTML = `
            <div class="empty-state">
              <i data-lucide="compass"></i>
              <p>你还没有完成过测评，去广场挑一份测测看吧！</p>
              <a class="button button-primary" href="#/">去首页发现测评</a>
            </div>
          `;
          refreshIcons();
          return;
        }
        mount.innerHTML = `
          <div class="history-grid">
            ${history.map((item) => `
              <article class="history-card">
                <div class="history-card-top">
                  <span class="history-emoji">${escapeHtml(item.resultEmoji || '✨')}</span>
                  <div>
                    <span class="comment-type-badge">${escapeHtml(item.typeCode)}</span>
                    <h3>${escapeHtml(item.resultName || item.typeCode)}</h3>
                    <p class="muted">《${escapeHtml(item.quizTitle)}》 · ${escapeHtml(formatRelativeTime(item.createdAt))}</p>
                  </div>
                </div>
                <div class="history-card-actions">
                  <a class="button button-small button-primary" href="#/result/${encodeURIComponent(item.resultId)}">
                    <span>查看报告</span>
                  </a>
                  <button
                    type="button"
                    class="button button-small button-secondary"
                    data-history-share="${escapeHtml(item.resultId)}"
                  >
                    <i data-lucide="share-2"></i>
                    <span>分享结果</span>
                  </button>
                </div>
              </article>
            `).join('')}
          </div>
        `;
        mount.querySelectorAll('[data-history-share]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const entry = history.find((h) => h.resultId === btn.dataset.historyShare);
            if (!entry) return;
            openShareModal({
              kind: 'result',
              quizId: entry.quizId,
              resultId: entry.resultId,
              title: entry.quizTitle,
              category: entry.quizCategory,
              typeCode: entry.typeCode,
              resultName: entry.resultName,
              emoji: entry.resultEmoji,
              url: buildShareUrl(`/result/${entry.resultId}`),
              compareUrl: buildShareUrl(`/quiz/${entry.quizId}?fromResult=${entry.resultId}`)
            });
          });
        });
        refreshIcons();
        return;
      }

      if (activeTab === 'bookmarks') {
        if (!bookmarkedQuizzes) {
          mount.innerHTML = renderLoader('正在读取收藏');
          refreshIcons();
          const res = await api.getBookmarks().catch(() => ({ quizzes: [] }));
          bookmarkedQuizzes = res.quizzes || [];
        }
        const countEl = document.querySelector('#meBookmarkCount');
        if (countEl) countEl.textContent = String(bookmarkedQuizzes.length);

        if (!bookmarkedQuizzes.length) {
          mount.innerHTML = `
            <div class="empty-state">
              <i data-lucide="bookmark"></i>
              <p>还没有收藏的测评，看到有趣的记得点一下书签图标哦。</p>
              <a class="button button-primary" href="#/">去逛逛广场</a>
            </div>
          `;
        } else {
          mount.innerHTML = `<div class="community-card-grid is-three-col">${bookmarkedQuizzes.map((q) => renderQuizCard(q)).join('')}</div>`;
          bindQuizCardActions(mount, bookmarkedQuizzes);
        }
        refreshIcons();
        return;
      }

      if (activeTab === 'created') {
        if (!createdQuizzes) {
          mount.innerHTML = renderLoader('正在读取你的创作');
          refreshIcons();
          const ids = getCreatedQuizIds();
          if (!ids.length) {
            createdQuizzes = [];
          } else {
            const res = await api.lookupQuizzes(ids).catch(() => ({ quizzes: [] }));
            createdQuizzes = res.quizzes || [];
          }
        }
        if (!createdQuizzes.length) {
          mount.innerHTML = `
            <div class="empty-state">
              <i data-lucide="wand-sparkles"></i>
              <p>你还没有发布过测评，输入一个灵感让 AI 帮你打造吧！</p>
              <a class="button button-primary" href="#/create">去创建第一份测评</a>
            </div>
          `;
        } else {
          mount.innerHTML = `<div class="community-card-grid is-three-col">${createdQuizzes.map((q) => renderQuizCard(q)).join('')}</div>`;
          bindQuizCardActions(mount, createdQuizzes);
        }
        refreshIcons();
      }
    };

    document.querySelectorAll('[data-me-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.meTab;
        document.querySelectorAll('[data-me-tab]').forEach((el) => {
          el.setAttribute('aria-selected', String(el === btn));
        });
        paintTab();
      });
    });

    // Preload bookmark count in background
    api.getBookmarks().then((res) => {
      bookmarkedQuizzes = res.quizzes || [];
      const countEl = document.querySelector('#meBookmarkCount');
      if (countEl) countEl.textContent = String(bookmarkedQuizzes.length);
    }).catch(() => {});

    await paintTab();
  }
};
