import { api } from '../api.js';
import { refreshIcons } from '../icons.js';
import { bindQuizCardActions, renderQuizCard } from '../components/quiz-card.js';
import {
  CATEGORY_ICONS,
  QUIZ_CATEGORIES,
  escapeHtml,
  formatCount,
  formatRelativeTime,
  renderError,
  renderLoader
} from '../utils/dom.js';

const INSPIRATION_TOPICS = [
  { label: '你是哪种咖啡', icon: '☕' },
  { label: '你是霍格沃茨哪位巫师', icon: '🪄' },
  { label: '你的职场动物人格', icon: '🦊' },
  { label: '你适合定居哪座城市', icon: '🌆' },
  { label: '你是哪位二次元本命', icon: '✨' },
  { label: '你的周末充电模式', icon: '🔋' }
];

const SORT_TABS = [
  { key: 'hot', label: '🔥 热门飙升' },
  { key: 'latest', label: '🆕 最新发布' },
  { key: 'discussed', label: '💬 热议讨论' },
  { key: 'liked', label: '❤️ 最多点赞' }
];

function renderPlatformPulse(stats = {}) {
  return `
    <div class="pulse-stats-bar" aria-label="社区实时数据">
      <div class="pulse-stat">
        <strong>${formatCount(stats.quizCount)}</strong>
        <span>社区测评</span>
      </div>
      <div class="pulse-stat">
        <strong>${formatCount(stats.totalPlays)}</strong>
        <span>累计完成</span>
      </div>
      <div class="pulse-stat">
        <strong>${formatCount((stats.totalLikes || 0) + (stats.totalComments || 0))}</strong>
        <span>点赞与热评</span>
      </div>
      <div class="pulse-stat">
        <strong>${formatCount(stats.totalShares)}</strong>
        <span>多渠道分享</span>
      </div>
    </div>
  `;
}

function renderActivityFeed(activity = [], latestComments = []) {
  const resultItems = activity.slice(0, 6).map((item) => `
    <a class="activity-row" href="#/result/${encodeURIComponent(item.id)}">
      <span class="activity-emoji" aria-hidden="true">${escapeHtml(item.resultEmoji || '✨')}</span>
      <div class="activity-copy">
        <p>
          <strong>${escapeHtml(item.visitorName)}</strong>
          测出了 <span class="activity-type">${escapeHtml(item.typeCode)} · ${escapeHtml(item.resultName)}</span>
        </p>
        <small>《${escapeHtml(item.quizTitle)}》 · ${escapeHtml(formatRelativeTime(item.createdAt))}</small>
      </div>
      <i data-lucide="chevron-right"></i>
    </a>
  `).join('');

  const commentItems = latestComments.slice(0, 4).map((c) => `
    <a class="hot-comment-card" href="#/quiz/${encodeURIComponent(c.quizId)}#comments">
      <div class="hot-comment-head">
        <span>${escapeHtml(c.authorAvatar)} <strong>${escapeHtml(c.authorName)}</strong></span>
        ${c.typeCode ? `<span class="comment-type-badge">${escapeHtml(c.typeCode)}</span>` : ''}
      </div>
      <p>“${escapeHtml(c.content)}”</p>
      <small>评《${escapeHtml(c.quizTitle)}》 · ${escapeHtml(formatRelativeTime(c.createdAt))}</small>
    </a>
  `).join('');

  return `
    <aside class="community-sidebar">
      <section class="sidebar-card">
        <div class="sidebar-head">
          <h3><i data-lucide="activity"></i> 实时测试动态</h3>
          <span class="live-dot">LIVE</span>
        </div>
        <div class="activity-list">
          ${resultItems || '<p class="muted">快来完成第一份测评，登上实时动态！</p>'}
        </div>
      </section>

      ${latestComments.length ? `
        <section class="sidebar-card">
          <div class="sidebar-head">
            <h3><i data-lucide="message-square-heart"></i> 社区精选热评</h3>
          </div>
          <div class="hot-comment-list">${commentItems}</div>
        </section>
      ` : ''}

      <section class="sidebar-card" id="homeCreatorsCard">
        <div class="sidebar-head">
          <h3><i data-lucide="award"></i> 活跃创作者</h3>
          <a class="text-link-sm" href="#/discover">全部榜单</a>
        </div>
        <div id="homeCreatorsList" class="creator-mini-list"></div>
      </section>
    </aside>
  `;
}

function renderCreatorsList(creators = []) {
  if (!creators.length) {
    return '<p class="muted">暂无创作者排行</p>';
  }
  return creators.slice(0, 5).map((creator, idx) => `
    <a class="creator-mini-row" href="#/discover?author=${encodeURIComponent(creator.name)}">
      <span class="creator-rank">${idx + 1}</span>
      <span class="creator-avatar-sm">${escapeHtml(creator.avatar || '✨')}</span>
      <div class="creator-mini-info">
        <strong>${escapeHtml(creator.name)}</strong>
        <small>${creator.quizCount} 份作品 · ${formatCount(creator.totalPlays)} 人测过</small>
      </div>
      <span class="creator-likes"><i data-lucide="heart"></i> ${formatCount(creator.totalLikes)}</span>
    </a>
  `).join('');
}

export const homePage = {
  async render() {
    return `
      <section class="hero-stage">
        <div class="hero-copy">
          <span class="eyebrow"><i data-lucide="sparkles"></i> 开放式 AI 趣味人格测评社区</span>
          <h1>把任何脑洞，变成刷屏社交圈的趣味测评</h1>
          <p class="lead">
            输入主题，几十秒生成 12 道情景题、四维雷达画像与 16 型深度解析。支持好友默契度 PK、社区同型讨论与一键多渠道海报分发。
          </p>
          <div id="platformPulseMount">
            ${renderPlatformPulse({ quizCount: 0, totalPlays: 0, totalLikes: 0, totalComments: 0, totalShares: 0 })}
          </div>
        </div>

        <form class="create-panel hero-create-card" id="homeCreateForm">
          <div class="hero-card-head">
            <label for="homeTopic">✨ 发起一份新测评</label>
            <span class="model-pill">DeepSeek 实时生成</span>
          </div>
          <div class="topic-row">
            <input
              id="homeTopic"
              name="topic"
              type="text"
              maxlength="48"
              placeholder="例如：你是哪种咖啡 / 你是动漫里的谁"
              autocomplete="off"
            />
            <button class="button button-primary" type="submit">
              <i data-lucide="wand-sparkles"></i>
              <span>立即生成</span>
            </button>
          </div>
          <div class="example-row" aria-label="灵感主题">
            ${INSPIRATION_TOPICS.map((item) => `
              <button type="button" class="chip" data-topic="${escapeHtml(item.label)}">
                <span>${item.icon}</span> ${escapeHtml(item.label)}
              </button>
            `).join('')}
          </div>
        </form>
      </section>

      <section class="community-workbench">
        <div class="feed-column">
          <div class="feed-controls-bar">
            <div class="search-box">
              <i data-lucide="search"></i>
              <input
                type="search"
                id="feedSearchInput"
                placeholder="搜索测评标题、主题、标签或创作者…"
                autocomplete="off"
              />
            </div>

            <div class="sort-tablist" role="tablist" aria-label="排序方式">
              ${SORT_TABS.map((tab, idx) => `
                <button
                  type="button"
                  role="tab"
                  class="sort-tab"
                  data-sort="${tab.key}"
                  aria-selected="${idx === 0 ? 'true' : 'false'}"
                >${tab.label}</button>
              `).join('')}
            </div>
          </div>

          <div class="category-scroller" id="categoryScroller" role="tablist" aria-label="测评分类">
            ${QUIZ_CATEGORIES.map((cat, idx) => `
              <button
                type="button"
                role="tab"
                class="category-tab"
                data-category="${escapeHtml(cat)}"
                aria-selected="${idx === 0 ? 'true' : 'false'}"
              >
                <i data-lucide="${CATEGORY_ICONS[cat] || 'sparkles'}"></i>
                <span>${escapeHtml(cat)}</span>
                <em data-cat-count="${escapeHtml(cat)}"></em>
              </button>
            `).join('')}
          </div>

          <div class="feed-status-row">
            <span id="feedCountLabel" class="muted">正在加载社区测评…</span>
            <a class="text-link" href="#/discover">查看全站榜单 <i data-lucide="arrow-right"></i></a>
          </div>

          <section id="communityFeedGrid">${renderLoader('正在读取社区广场')}</section>

          <div class="feed-load-more" id="feedLoadMoreWrap" hidden>
            <button type="button" class="button button-secondary" id="loadMoreBtn">
              <i data-lucide="plus"></i>
              <span>加载更多测评</span>
            </button>
          </div>
        </div>

        <div id="communitySidebarMount">
          <aside class="community-sidebar">
            <section class="sidebar-card">${renderLoader('正在连接实时动态')}</section>
          </aside>
        </div>
      </section>
    `;
  },

  async mount() {
    const form = document.querySelector('#homeCreateForm');
    const input = document.querySelector('#homeTopic');
    const feedMount = document.querySelector('#communityFeedGrid');
    const feedCountLabel = document.querySelector('#feedCountLabel');
    const loadMoreWrap = document.querySelector('#feedLoadMoreWrap');
    const loadMoreBtn = document.querySelector('#loadMoreBtn');
    const searchInput = document.querySelector('#feedSearchInput');

    let state = {
      sort: 'hot',
      category: '全部',
      q: '',
      offset: 0,
      limit: 12,
      total: 0,
      quizzes: []
    };

    form?.addEventListener('submit', (event) => {
      event.preventDefault();
      const topic = input.value.trim();
      window.location.hash = topic ? `#/create?topic=${encodeURIComponent(topic)}` : '#/create';
    });

    document.querySelectorAll('[data-topic]').forEach((chip) => {
      chip.addEventListener('click', () => {
        input.value = chip.dataset.topic;
        input.focus();
      });
    });

    const loadFeed = async ({ append = false } = {}) => {
      if (!append) {
        state.offset = 0;
        feedMount.innerHTML = renderLoader('正在筛选社区测评');
        refreshIcons();
      }
      try {
        const res = await api.getCommunityFeed({
          sort: state.sort,
          category: state.category,
          q: state.q,
          limit: state.limit,
          offset: state.offset
        });
        state.total = res.total || 0;
        state.quizzes = append ? [...state.quizzes, ...res.quizzes] : res.quizzes;

        if (!state.quizzes.length) {
          feedMount.innerHTML = `
            <div class="empty-state">
              <i data-lucide="search-x"></i>
              <p>这个条件下还没有测评，不如你用 AI 亲自创建一份？</p>
              <a class="button button-primary" href="#/create${state.q ? `?topic=${encodeURIComponent(state.q)}` : ''}">
                <i data-lucide="wand-sparkles"></i>
                <span>立即创建「${escapeHtml(state.q || state.category)}」测评</span>
              </a>
            </div>
          `;
        } else {
          feedMount.innerHTML = `<div class="community-card-grid">${state.quizzes.map((q) => renderQuizCard(q)).join('')}</div>`;
          bindQuizCardActions(feedMount, state.quizzes);
        }

        feedCountLabel.textContent = state.q
          ? `搜索「${state.q}」共找到 ${state.total} 份测评`
          : `${state.category === '全部' ? '全站' : state.category}共 ${state.total} 份测评`;

        loadMoreWrap.hidden = state.quizzes.length >= state.total;
        refreshIcons();
      } catch (error) {
        feedMount.innerHTML = renderError(error.message);
        refreshIcons();
      }
    };

    document.querySelectorAll('[data-sort]').forEach((tab) => {
      tab.addEventListener('click', () => {
        state.sort = tab.dataset.sort;
        document.querySelectorAll('[data-sort]').forEach((el) => {
          el.setAttribute('aria-selected', String(el === tab));
        });
        loadFeed();
      });
    });

    document.querySelectorAll('[data-category]').forEach((tab) => {
      tab.addEventListener('click', () => {
        state.category = tab.dataset.category;
        document.querySelectorAll('[data-category]').forEach((el) => {
          el.setAttribute('aria-selected', String(el === tab));
        });
        tab.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
        loadFeed();
      });
    });

    let searchTimer = null;
    searchInput?.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.q = searchInput.value.trim();
        loadFeed();
      }, 280);
    });

    loadMoreBtn?.addEventListener('click', async () => {
      state.offset += state.limit;
      loadMoreBtn.disabled = true;
      await loadFeed({ append: true });
      loadMoreBtn.disabled = false;
    });

    // Load overview + feed in parallel
    const overviewPromise = api.getCommunityOverview().then((overview) => {
      const pulseMount = document.querySelector('#platformPulseMount');
      if (pulseMount) {
        pulseMount.innerHTML = renderPlatformPulse(overview.stats);
      }

      const totalCount = overview.stats?.quizCount || 0;
      const allBadge = document.querySelector('[data-cat-count="全部"]');
      if (allBadge) allBadge.textContent = String(totalCount);
      for (const cat of overview.categories || []) {
        const el = document.querySelector(`[data-cat-count="${CSS.escape(cat.name)}"]`);
        if (el && cat.count > 0) el.textContent = String(cat.count);
      }

      const sidebarMount = document.querySelector('#communitySidebarMount');
      if (sidebarMount) {
        sidebarMount.innerHTML = renderActivityFeed(overview.recentActivity, overview.latestComments);
        const creatorsList = sidebarMount.querySelector('#homeCreatorsList');
        if (creatorsList) {
          creatorsList.innerHTML = renderCreatorsList(overview.topCreators);
        }
      }
      refreshIcons();
    }).catch(() => {});

    await Promise.all([overviewPromise, loadFeed()]);
  }
};
