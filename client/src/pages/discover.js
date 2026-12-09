import { api } from '../api.js';
import { refreshIcons } from '../icons.js';
import { bindQuizCardActions, renderQuizCard } from '../components/quiz-card.js';
import { escapeHtml, formatCount, renderError, renderLoader } from '../utils/dom.js';

const RANK_TABS = [
  { key: 'hot', label: '🔥 人气总榜', desc: '综合完成人次、点赞、讨论与分享热度' },
  { key: 'discussed', label: '💬 热议讨论榜', desc: '社区讨论最热烈、最容易找到同型搭子' },
  { key: 'liked', label: '❤️ 口碑点赞榜', desc: '大家测完直呼太准的高口碑神测' },
  { key: 'latest', label: '🆕 新锐发布榜', desc: '社区创作者刚刚发布的新鲜脑洞' },
  { key: 'creators', label: '🏆 创作者名人堂', desc: '灵感源源不断的社区人气测评师' }
];

function renderCreatorsLeaderboard(creators = []) {
  if (!creators.length) {
    return '<div class="empty-state"><p>暂无创作者数据</p></div>';
  }
  return `
    <div class="creators-board-grid">
      ${creators.map((creator, idx) => `
        <a class="creator-board-card" href="#/discover?author=${encodeURIComponent(creator.name)}">
          <div class="creator-board-rank ${idx < 3 ? `is-top-${idx + 1}` : ''}">#${idx + 1}</div>
          <div class="creator-board-avatar">${escapeHtml(creator.avatar || '✨')}</div>
          <div class="creator-board-body">
            <strong>${escapeHtml(creator.name)}</strong>
            <div class="creator-board-stats">
              <span>${creator.quizCount} 份测评</span>
              <span>·</span>
              <span>${formatCount(creator.totalPlays)} 人测过</span>
              <span>·</span>
              <span>${formatCount(creator.totalLikes)} 赞</span>
            </div>
          </div>
          <span class="text-link-sm">看作品 →</span>
        </a>
      `).join('')}
    </div>
  `;
}

export const discoverPage = {
  async render(context) {
    const author = context.query.get('author') || '';
    return `
      <section class="page-banner">
        <div>
          <span class="eyebrow"><i data-lucide="trophy"></i> 社区广场与全站榜单</span>
          <h1>${author ? `创作者「${escapeHtml(author)}」的作品集` : '发现最火的脑洞测评与神仙创作者'}</h1>
          <p class="lead">
            ${author
              ? `浏览 ${escapeHtml(author)} 在测趣工坊发布的全部趣味测评。`
              : '实时追踪社区人气飙升、讨论最热与高口碑测评，一键开测或分享给好友。'}
          </p>
        </div>
        ${author ? `
          <a class="button button-secondary" href="#/discover">
            <i data-lucide="arrow-left"></i>
            <span>返回全站榜单</span>
          </a>
        ` : `
          <a class="button button-primary" href="#/create">
            <i data-lucide="wand-sparkles"></i>
            <span>我也来出一套题</span>
          </a>
        `}
      </section>

      ${author ? '' : `
        <div class="rank-tablist" role="tablist" aria-label="排行榜单">
          ${RANK_TABS.map((tab, idx) => `
            <button
              type="button"
              role="tab"
              class="rank-tab"
              data-rank-tab="${tab.key}"
              aria-selected="${idx === 0 ? 'true' : 'false'}"
            >${tab.label}</button>
          `).join('')}
        </div>
        <p class="muted" id="rankDescText" style="margin: 14px 0 22px;">${RANK_TABS[0].desc}</p>
      `}

      <section id="discoverMount">${renderLoader('正在加载全站榜单')}</section>
    `;
  },

  async mount(context) {
    const mount = document.querySelector('#discoverMount');
    const author = context.query.get('author') || '';

    if (author) {
      try {
        const res = await api.getCommunityFeed({ author, sort: 'latest', limit: 40 });
        if (!res.quizzes.length) {
          mount.innerHTML = '<div class="empty-state"><p>这位创作者还没有公开作品。</p></div>';
        } else {
          mount.innerHTML = `<div class="community-card-grid is-three-col">${res.quizzes.map((q) => renderQuizCard(q)).join('')}</div>`;
          bindQuizCardActions(mount, res.quizzes);
        }
        refreshIcons();
      } catch (error) {
        mount.innerHTML = renderError(error.message);
        refreshIcons();
      }
      return;
    }

    let rankingsData = null;
    let activeKey = 'hot';

    const paintRank = () => {
      if (!rankingsData) return;
      const descEl = document.querySelector('#rankDescText');
      const tabMeta = RANK_TABS.find((t) => t.key === activeKey);
      if (descEl && tabMeta) descEl.textContent = tabMeta.desc;

      if (activeKey === 'creators') {
        mount.innerHTML = renderCreatorsLeaderboard(rankingsData.creators);
        refreshIcons();
        return;
      }

      const list = rankingsData[activeKey] || [];
      if (!list.length) {
        mount.innerHTML = '<div class="empty-state"><p>榜单暂无数据，快来抢占榜首！</p></div>';
        refreshIcons();
        return;
      }

      mount.innerHTML = `
        <div class="community-card-grid is-three-col">
          ${list.map((quiz, idx) => renderQuizCard(quiz, { badge: `TOP ${idx + 1}` })).join('')}
        </div>
      `;
      bindQuizCardActions(mount, list);
      refreshIcons();
    };

    document.querySelectorAll('[data-rank-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeKey = btn.dataset.rankTab;
        document.querySelectorAll('[data-rank-tab]').forEach((el) => {
          el.setAttribute('aria-selected', String(el === btn));
        });
        paintRank();
      });
    });

    try {
      rankingsData = await api.getCommunityRankings();
      paintRank();
    } catch (error) {
      mount.innerHTML = renderError(error.message);
      refreshIcons();
    }
  }
};
