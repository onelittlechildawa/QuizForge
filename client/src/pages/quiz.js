import { api } from '../api.js';
import { refreshIcons } from '../icons.js';
import { renderProgressBar } from '../components/progress-bar.js';
import { openShareModal } from '../components/share-modal.js';
import { bindQuizCardActions, renderQuizCard } from '../components/quiz-card.js';
import { bindReactionsBar, mountCommentsSection, renderReactionsBar } from '../components/comments.js';
import { buildShareUrl } from '../utils/share.js';
import { getLatestResultForQuiz, recordResultHistory } from '../utils/profile.js';
import {
  CATEGORY_ICONS,
  escapeHtml,
  formatCount,
  formatRelativeTime,
  renderError,
  renderLoader
} from '../utils/dom.js';
import { showToast } from '../utils/toast.js';

function renderTopDistribution(quiz) {
  const stats = quiz.stats;
  if (!stats?.total || !stats.distribution?.length) {
    return '';
  }
  const resultMap = new Map((quiz.results || []).map((r) => [r.typeCode, r]));
  const top3 = stats.distribution.slice(0, 3);
  return `
    <div class="quiz-intro-dist">
      <div class="preview-label" style="margin-bottom: 10px;">全站最常测出的结果（共 ${formatCount(stats.total)} 人完成）</div>
      <div class="dist-chip-row">
        ${top3.map((item) => {
          const matched = resultMap.get(item.typeCode);
          return `
            <div class="dist-chip">
              <span>${escapeHtml(matched?.emoji || '✨')}</span>
              <strong>${escapeHtml(matched?.name || item.typeCode)}</strong>
              <em>${escapeHtml(item.typeCode)} · ${item.percentage}%</em>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function renderQuizLanding(quiz, challengeResult) {
  const icon = CATEGORY_ICONS[quiz.category] || 'sparkles';
  const myPast = getLatestResultForQuiz(quiz.id);

  return `
    <section class="quiz-landing">
      <div class="quiz-breadcrumb">
        <a class="text-link" href="#/"><i data-lucide="chevron-left"></i> 返回社区广场</a>
        <span class="category-pill"><i data-lucide="${icon}"></i> ${escapeHtml(quiz.category || '性格趣味')}</span>
      </div>

      ${challengeResult ? `
        <div class="challenge-banner">
          <div class="challenge-banner-left">
            <span class="challenge-emoji">${escapeHtml(challengeResult.result?.emoji || '🤝')}</span>
            <div>
              <span class="eyebrow" style="margin-bottom: 4px;"><i data-lucide="swords"></i> 好友默契度 PK 邀请</span>
              <strong>${escapeHtml(challengeResult.visitorName)} 测出了「${escapeHtml(challengeResult.result?.name || challengeResult.typeCode)}」(${escapeHtml(challengeResult.typeCode)})</strong>
              <p class="muted">完成这 12 道题后，系统将自动生成你们的双人四维默契度报告与叠加雷达图！</p>
            </div>
          </div>
          <button type="button" class="button button-primary" id="acceptChallengeBtn">
            <i data-lucide="play"></i>
            <span>接受挑战</span>
          </button>
        </div>
      ` : ''}

      <article class="quiz-hero-panel">
        <div class="quiz-hero-meta-row">
          <span class="author-chip">
            <span class="avatar-dot">${escapeHtml(quiz.authorAvatar || '✨')}</span>
            <a href="#/discover?author=${encodeURIComponent(quiz.authorName || '测趣创作者')}">${escapeHtml(quiz.authorName || '测趣创作者')}</a>
            <span>· 发布于 ${escapeHtml(formatRelativeTime(quiz.createdAt))}</span>
          </span>
          <div class="quiz-hero-counts">
            <span><i data-lucide="users"></i> ${formatCount(quiz.playCount)} 人完成</span>
            <span><i data-lucide="heart"></i> <em id="landingLikeCount">${formatCount(quiz.likeCount)}</em></span>
            <span><i data-lucide="message-circle"></i> ${formatCount(quiz.commentCount)}</span>
            <span><i data-lucide="share-2"></i> ${formatCount(quiz.shareCount)}</span>
          </div>
        </div>

        <h1>${escapeHtml(quiz.title)}</h1>
        <p class="quiz-hero-intro">${escapeHtml(quiz.intro || '用 12 道情景题，看看你更接近哪一种灵魂类型。')}</p>

        ${quiz.tags?.length ? `
          <div class="card-tag-row" style="margin-top: 14px;">
            ${quiz.tags.map((tag) => `<span class="mini-tag">#${escapeHtml(tag)}</span>`).join('')}
          </div>
        ` : ''}

        <div class="quiz-hero-actions">
          <button type="button" class="button button-primary button-lg" id="startQuizBtn">
            <i data-lucide="play"></i>
            <span>${challengeResult ? '开始 12 题 · 解锁双人默契度' : '立即开始测评（12 题 · 约 1 分钟）'}</span>
          </button>

          ${myPast && !challengeResult ? `
            <a class="button button-secondary" href="#/result/${encodeURIComponent(myPast.resultId)}">
              <i data-lucide="history"></i>
              <span>查看我上次的 ${escapeHtml(myPast.typeCode)} 报告</span>
            </a>
          ` : ''}

          <div class="quiz-utility-actions">
            <button type="button" class="button button-secondary ${quiz.likedByMe ? 'is-liked-btn' : ''}" id="landingLikeBtn" aria-pressed="${Boolean(quiz.likedByMe)}">
              <i data-lucide="heart"></i>
              <span>${quiz.likedByMe ? '已赞' : '点赞'}</span>
            </button>
            <button type="button" class="button button-secondary ${quiz.bookmarkedByMe ? 'is-bookmarked-btn' : ''}" id="landingBookmarkBtn" aria-pressed="${Boolean(quiz.bookmarkedByMe)}">
              <i data-lucide="bookmark"></i>
              <span>${quiz.bookmarkedByMe ? '已收藏' : '收藏'}</span>
            </button>
            <button type="button" class="button button-secondary" id="landingShareBtn">
              <i data-lucide="share-2"></i>
              <span>多渠道分享</span>
            </button>
          </div>
        </div>

        <div class="dimension-grid" style="margin-top: 24px; margin-bottom: 0;">
          ${(quiz.dimensions || []).map((dimension) => `
            <div class="dimension-item">
              <strong>${escapeHtml(dimension.name)}</strong>
              <span>${escapeHtml(dimension.positiveLabel)} (${escapeHtml(dimension.positiveCode)}) ↔ ${escapeHtml(dimension.negativeLabel)} (${escapeHtml(dimension.negativeCode)})</span>
              ${dimension.description ? `<small class="muted">${escapeHtml(dimension.description)}</small>` : ''}
            </div>
          `).join('')}
        </div>

        ${renderTopDistribution(quiz)}

        <div id="landingReactionsWrap" style="margin-top: 22px;">
          ${renderReactionsBar(quiz.reactions)}
        </div>
      </article>

      <div id="landingCommentsMount"></div>

      ${quiz.related?.length ? `
        <section class="related-section">
          <div class="section-head">
            <div>
              <span class="eyebrow">More To Play</span>
              <h2>测完大家还在玩</h2>
            </div>
            <a class="text-link" href="#/discover">探索更多 <i data-lucide="arrow-right"></i></a>
          </div>
          <div class="community-card-grid" id="landingRelatedGrid">
            ${quiz.related.map((item) => renderQuizCard(item)).join('')}
          </div>
        </section>
      ` : ''}
    </section>
  `;
}

function renderQuestion(quiz, index, answers, submitting = false, challengeResult = null) {
  const question = quiz.questions[index];
  const selected = answers[question.id];
  const isLast = index === quiz.questions.length - 1;
  const dimension = quiz.dimensions.find((item) => item.id === question.dimensionId);

  return `
    <section class="quiz-runner">
      <div class="quiz-header">
        <button type="button" class="text-link link-button" id="backToIntro">
          <i data-lucide="chevron-left"></i> 测评详情
        </button>
        <span>${escapeHtml(quiz.title)}</span>
      </div>

      ${challengeResult ? `
        <div class="runner-pk-strip">
          <i data-lucide="swords"></i>
          <span>正在与 <strong>${escapeHtml(challengeResult.visitorName)}</strong>（${escapeHtml(challengeResult.typeCode)}）进行默契度 PK</span>
        </div>
      ` : ''}

      ${renderProgressBar(index + 1, quiz.questions.length)}

      <article class="question-panel">
        <div class="question-top-meta">
          <span class="question-kicker">${escapeHtml(dimension?.name || '')}</span>
          <span class="kbd-hint">快捷键：按 1–5 速选 · ← / → 切题</span>
        </div>
        <h1>${escapeHtml(question.text)}</h1>
        <div class="option-list">
          ${question.options.map((option, optIdx) => `
            <button
              class="option-button ${selected === option.id ? 'is-selected' : ''}"
              type="button"
              data-option="${escapeHtml(option.id)}"
            >
              <span class="option-label-wrap">
                <kbd class="option-key">${optIdx + 1}</kbd>
                <span>${escapeHtml(option.text)}</span>
              </span>
              <i data-lucide="${selected === option.id ? 'check-circle-2' : 'circle'}"></i>
            </button>
          `).join('')}
        </div>
      </article>

      <div class="quiz-controls">
        <button class="button button-secondary" type="button" id="prevQuestion" ${index === 0 ? 'disabled' : ''}>
          <i data-lucide="chevron-left"></i>
          <span>上一题</span>
        </button>
        <button class="button button-primary" type="button" id="nextQuestion" ${!selected || submitting ? 'disabled' : ''}>
          <span>${submitting ? '正在生成画像…' : isLast ? (challengeResult ? '查看双人默契报告' : '揭晓我的结果') : '下一题'}</span>
          <i data-lucide="${submitting ? 'loader-circle' : 'arrow-right'}" class="${submitting ? 'spin' : ''}"></i>
        </button>
      </div>
      <div id="quizError"></div>
    </section>
  `;
}

export const quizPage = {
  async render() {
    return `<section id="quizMount">${renderLoader('正在加载测评')}</section>`;
  },

  async mount(context) {
    const mount = document.querySelector('#quizMount');
    const fromResultId = context.query.get('fromResult') || '';
    const autoStart = context.query.get('start') === '1';

    const answers = {};
    let quiz = null;
    let challengeResult = null;
    let index = 0;
    let mode = autoStart ? 'runner' : 'landing';
    let submitting = false;

    const handleKeydown = (event) => {
      if (mode !== 'runner' || !quiz || submitting) return;
      if (document.querySelector('dialog[open]')) return;
      const tag = event.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      const question = quiz.questions[index];
      if (!question) return;

      if (event.key >= '1' && event.key <= '5') {
        const opt = question.options[Number(event.key) - 1];
        if (opt) {
          event.preventDefault();
          selectOption(opt.id);
        }
      } else if (event.key === 'ArrowLeft' && index > 0) {
        event.preventDefault();
        index -= 1;
        drawRunner();
      } else if ((event.key === 'ArrowRight' || event.key === 'Enter') && answers[question.id]) {
        event.preventDefault();
        goNextOrSubmit();
      }
    };

    window.addEventListener('keydown', handleKeydown);
    window.addEventListener('hashchange', () => {
      window.removeEventListener('keydown', handleKeydown);
    }, { once: true });

    const selectOption = (optionId) => {
      answers[quiz.questions[index].id] = optionId;
      if (index < quiz.questions.length - 1) {
        index += 1;
      }
      drawRunner();
    };

    const goNextOrSubmit = async () => {
      if (!answers[quiz.questions[index].id] || submitting) return;
      if (index < quiz.questions.length - 1) {
        index += 1;
        drawRunner();
        return;
      }

      submitting = true;
      drawRunner();
      try {
        const res = await api.submitAnswers(quiz.id, answers);
        const matched = (quiz.results || []).find((item) => item.typeCode === res.typeCode);
        recordResultHistory({
          resultId: res.resultId,
          quizId: quiz.id,
          quizTitle: quiz.title,
          quizCategory: quiz.category,
          typeCode: res.typeCode,
          resultName: matched?.name || res.typeCode,
          resultEmoji: matched?.emoji || '✨'
        });
        window.removeEventListener('keydown', handleKeydown);
        const compareSuffix = fromResultId ? `?compare=${encodeURIComponent(fromResultId)}` : '';
        window.location.hash = `#/result/${encodeURIComponent(res.resultId)}${compareSuffix}`;
      } catch (error) {
        submitting = false;
        drawRunner();
        const errBox = mount.querySelector('#quizError');
        if (errBox) errBox.innerHTML = renderError(error.message);
        refreshIcons();
      }
    };

    const drawRunner = () => {
      mode = 'runner';
      mount.innerHTML = renderQuestion(quiz, index, answers, submitting, challengeResult);

      mount.querySelector('#backToIntro')?.addEventListener('click', () => {
        drawLanding();
      });

      mount.querySelectorAll('[data-option]').forEach((button) => {
        button.addEventListener('click', () => selectOption(button.dataset.option));
      });

      mount.querySelector('#prevQuestion')?.addEventListener('click', () => {
        index = Math.max(index - 1, 0);
        drawRunner();
      });

      mount.querySelector('#nextQuestion')?.addEventListener('click', goNextOrSubmit);
      refreshIcons();
    };

    const drawLanding = () => {
      mode = 'landing';
      mount.innerHTML = renderQuizLanding(quiz, challengeResult);

      const startRunner = () => {
        drawRunner();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      };

      mount.querySelector('#startQuizBtn')?.addEventListener('click', startRunner);
      mount.querySelector('#acceptChallengeBtn')?.addEventListener('click', startRunner);

      mount.querySelector('#landingLikeBtn')?.addEventListener('click', async (event) => {
        const btn = event.currentTarget;
        btn.disabled = true;
        try {
          const res = await api.toggleLike(quiz.id);
          quiz.likedByMe = res.liked;
          quiz.likeCount = res.likeCount;
          btn.classList.toggle('is-liked-btn', res.liked);
          btn.setAttribute('aria-pressed', String(res.liked));
          btn.querySelector('span').textContent = res.liked ? '已赞' : '点赞';
          const countEl = mount.querySelector('#landingLikeCount');
          if (countEl) countEl.textContent = formatCount(res.likeCount);
        } catch (error) {
          showToast(error.message || '点赞失败', { tone: 'error' });
        } finally {
          btn.disabled = false;
        }
      });

      mount.querySelector('#landingBookmarkBtn')?.addEventListener('click', async (event) => {
        const btn = event.currentTarget;
        btn.disabled = true;
        try {
          const res = await api.toggleBookmark(quiz.id);
          quiz.bookmarkedByMe = res.bookmarked;
          quiz.bookmarkCount = res.bookmarkCount;
          btn.classList.toggle('is-bookmarked-btn', res.bookmarked);
          btn.setAttribute('aria-pressed', String(res.bookmarked));
          btn.querySelector('span').textContent = res.bookmarked ? '已收藏' : '收藏';
          showToast(res.bookmarked ? '已加入「我的档案」收藏清单' : '已取消收藏', { tone: 'success' });
        } catch (error) {
          showToast(error.message || '收藏失败', { tone: 'error' });
        } finally {
          btn.disabled = false;
        }
      });

      mount.querySelector('#landingShareBtn')?.addEventListener('click', () => {
        openShareModal({
          kind: 'quiz',
          quizId: quiz.id,
          title: quiz.title,
          subtitle: quiz.intro,
          category: quiz.category,
          tags: quiz.tags || [],
          dimensions: quiz.dimensions || [],
          url: buildShareUrl(`/quiz/${quiz.id}`)
        });
      });

      bindReactionsBar(mount.querySelector('#landingReactionsWrap'), quiz.id);

      const past = getLatestResultForQuiz(quiz.id);
      mountCommentsSection(mount.querySelector('#landingCommentsMount'), {
        quizId: quiz.id,
        initialComments: quiz.comments || [],
        userTypeCode: past?.typeCode || '',
        userTypeName: past?.resultName || ''
      });

      bindQuizCardActions(mount.querySelector('#landingRelatedGrid'), quiz.related || []);
      refreshIcons();
    };

    try {
      const [quizPayload, challengePayload] = await Promise.all([
        api.getQuiz(context.params.id),
        fromResultId ? api.getResult(fromResultId).catch(() => null) : Promise.resolve(null)
      ]);
      quiz = quizPayload.quiz;
      if (challengePayload?.result && challengePayload.result.quizId === quiz.id) {
        challengeResult = challengePayload.result;
      }

      if (mode === 'runner') {
        drawRunner();
      } else {
        drawLanding();
      }
    } catch (error) {
      mount.innerHTML = renderError(error.message);
      refreshIcons();
    }
  }
};
