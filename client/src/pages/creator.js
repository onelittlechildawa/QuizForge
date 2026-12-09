import { api } from '../api.js';
import { refreshIcons } from '../icons.js';
import { openShareModal } from '../components/share-modal.js';
import { openProfileModal } from '../components/profile-modal.js';
import { buildShareUrl, copyText } from '../utils/share.js';
import { getProfile, recordCreatedQuiz } from '../utils/profile.js';
import { QUIZ_CATEGORIES, escapeHtml, renderError } from '../utils/dom.js';
import { showToast } from '../utils/toast.js';

const CREATOR_CATEGORIES = QUIZ_CATEGORIES.filter((c) => c !== '全部');

function renderDimensions(dimensions) {
  return `
    <div class="dimension-grid">
      ${dimensions.map((dimension) => `
        <div class="dimension-item">
          <strong>${escapeHtml(dimension.name)}</strong>
          <span>${escapeHtml(dimension.positiveLabel)} / ${escapeHtml(dimension.negativeLabel)}</span>
        </div>
      `).join('')}
    </div>
  `;
}

const generationSteps = [
  { key: 'connect', icon: 'plug', title: '连接 AI 模型' },
  { key: 'plan', icon: 'scan-search', title: '生成设定' },
  { key: 'dimensions', icon: 'git-branch', title: '确定维度' },
  { key: 'parallel', icon: 'blocks', title: '并行批处理' },
  { key: 'questions-d1', icon: 'list-checks', title: '第 1 组题目' },
  { key: 'questions-d2', icon: 'list-checks', title: '第 2 组题目' },
  { key: 'questions-d3', icon: 'list-checks', title: '第 3 组题目' },
  { key: 'questions-d4', icon: 'list-checks', title: '第 4 组题目' },
  { key: 'results-1', icon: 'sparkles', title: '结果解析 1' },
  { key: 'results-2', icon: 'sparkles', title: '结果解析 2' },
  { key: 'results-3', icon: 'sparkles', title: '结果解析 3' },
  { key: 'results-4', icon: 'sparkles', title: '结果解析 4' },
  { key: 'saving', icon: 'database', title: '发布到社区' }
];

function resolveStepKey(step = '') {
  if (step.endsWith('-done')) {
    return step.replace('-done', '');
  }
  return step;
}

function getStepIndex(step = '') {
  step = resolveStepKey(step);
  if (step === 'results') {
    step = 'results-1';
  }
  const exact = generationSteps.findIndex((item) => item.key === step);
  return exact >= 0 ? exact : 0;
}

function isParallelTaskKey(key) {
  return key.startsWith('questions-') || key.startsWith('results-');
}

function createGenerationPreview() {
  return {
    dimensions: [],
    questionBatches: [],
    resultBatches: [],
    completedSteps: [],
    parallel: null
  };
}

function upsertBatch(items, batch) {
  const index = items.findIndex((item) => item.index === batch.index);
  const next = [...items];
  if (index >= 0) {
    next[index] = batch;
  } else {
    next.push(batch);
  }
  return next.sort((a, b) => a.index - b.index);
}

function mergeGenerationPreview(current, incoming) {
  if (!incoming) return current;

  if (Array.isArray(incoming.dimensions)) {
    current.dimensions = incoming.dimensions;
  }
  if (incoming.questionBatch) {
    current.questionBatches = upsertBatch(current.questionBatches, incoming.questionBatch);
  }
  if (incoming.resultBatch) {
    current.resultBatches = upsertBatch(current.resultBatches, incoming.resultBatch);
  }
  if (incoming.parallel) {
    current.parallel = incoming.parallel;
  }

  const completedSteps = new Set(current.completedSteps);
  if (Array.isArray(incoming.completedSteps)) {
    incoming.completedSteps.forEach((step) => completedSteps.add(step));
  }
  if (incoming.completedStep) {
    completedSteps.add(incoming.completedStep);
  }
  current.completedSteps = [...completedSteps];
  return current;
}

function renderGenerationInsights(preview = createGenerationPreview()) {
  const dimensions = preview.dimensions || [];
  const questionBatches = preview.questionBatches || [];
  const resultBatches = preview.resultBatches || [];
  const recentQuestions = questionBatches.flatMap((batch) => (
    (batch.questions || []).map((question) => ({
      ...question,
      dimensionName: batch.dimensionName
    }))
  )).slice(-6);
  const recentResults = resultBatches.flatMap((batch) => batch.results || []).slice(-8);
  const questionCount = preview.parallel?.questionCount ?? questionBatches.reduce((sum, batch) => sum + (batch.questions?.length || 0), 0);
  const resultCount = preview.parallel?.resultCount ?? resultBatches.reduce((sum, batch) => sum + (batch.results?.length || 0), 0);
  const completed = preview.parallel?.completed ?? 0;
  const total = preview.parallel?.total ?? 8;

  if (!dimensions.length && !recentQuestions.length && !recentResults.length && !preview.parallel) {
    return '';
  }

  return `
    <div class="generation-insights">
      <div class="generation-insight-head">
        <strong>实时生成预览</strong>
        <span>${completed}/${total} 批 · ${questionCount}/12 题 · ${resultCount}/16 结果</span>
      </div>
      ${dimensions.length ? `
        <div class="preview-section">
          <span class="preview-label">维度</span>
          <div class="preview-dimension-row">
            ${dimensions.map((dimension) => `
              <div class="preview-dimension">
                <strong>${escapeHtml(dimension.name)}</strong>
                <span>${escapeHtml(dimension.positiveLabel)} / ${escapeHtml(dimension.negativeLabel)}</span>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
      ${recentQuestions.length ? `
        <div class="preview-section">
          <span class="preview-label">题目片段</span>
          <div class="preview-snippet-list">
            ${recentQuestions.map((question) => `
              <div class="preview-snippet">
                <span>${escapeHtml(question.dimensionName)}</span>
                <p>${escapeHtml(question.text)}</p>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
      ${recentResults.length ? `
        <div class="preview-section">
          <span class="preview-label">结果解析</span>
          <div class="preview-result-grid">
            ${recentResults.map((result) => `
              <div class="preview-result">
                <span>${escapeHtml(result.emoji)} ${escapeHtml(result.typeCode)}</span>
                <strong>${escapeHtml(result.name)}</strong>
                <p>${escapeHtml(result.summary)}</p>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

function renderGenerating(state = {}, preview = createGenerationPreview()) {
  const activeKey = resolveStepKey(state.step || '');
  const activeIndex = getStepIndex(state.step);
  const progress = Math.max(0, Math.min(100, Number(state.progress || 0)));
  const completedSteps = new Set(preview.completedSteps || []);
  const parallelDone = preview.parallel?.total > 0 && preview.parallel.completed >= preview.parallel.total;
  const parallelRunning = !parallelDone && (activeKey === 'parallel' || isParallelTaskKey(activeKey));
  return `
    <div class="generating-panel">
      <div class="generation-head">
        <i data-lucide="loader-circle" class="spin"></i>
        <div>
          <h2>${escapeHtml(state.message || '正在生成测评')}</h2>
          <p>${escapeHtml(state.detail || '后端正在分块处理生成任务。')}</p>
        </div>
      </div>
      <div class="generation-progress">
        <span style="width: ${progress}%"></span>
      </div>
      <div class="generation-percent">${progress}%</div>
      <div class="generation-timeline">
        ${generationSteps.map((step, index) => {
          const isDone = completedSteps.has(step.key)
            || (step.key === 'parallel' && parallelDone)
            || (!isParallelTaskKey(step.key) && step.key !== 'parallel' && index < activeIndex);
          const isActive = !isDone && (step.key === activeKey || (step.key === 'parallel' && parallelRunning));
          return `
            <div class="generation-step ${isDone ? 'is-done' : ''} ${isActive ? 'is-active' : ''}">
              <span><i data-lucide="${step.icon}"></i></span>
              <strong>${escapeHtml(step.title)}</strong>
            </div>
          `;
        }).join('')}
      </div>
      ${renderGenerationInsights(preview)}
    </div>
  `;
}

function parseSseMessage(raw) {
  const lines = raw.split(/\r?\n/);
  let event = 'message';
  const data = [];

  for (const line of lines) {
    if (!line || line.startsWith(':')) continue;
    if (line.startsWith('event:')) {
      event = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      data.push(line.slice(5).trimStart());
    }
  }

  if (!data.length) return null;
  return {
    event,
    payload: JSON.parse(data.join('\n'))
  };
}

async function readSseStream(response, onEvent) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    let boundary = buffer.indexOf('\n\n');
    while (boundary >= 0) {
      const raw = buffer.slice(0, boundary).trim();
      buffer = buffer.slice(boundary + 2);
      const message = parseSseMessage(raw);
      if (message) {
        onEvent(message);
      }
      boundary = buffer.indexOf('\n\n');
    }
  }

  const tail = buffer.trim();
  if (tail) {
    const message = parseSseMessage(tail);
    if (message) {
      onEvent(message);
    }
  }
}

function renderScoreLabel(score, dimension) {
  const value = Number(score);
  if (value === 0) return '中间';
  const label = value > 0 ? dimension?.positiveLabel : dimension?.negativeLabel;
  return `${value > 0 ? '+' : ''}${value} · ${label || '倾向'}`;
}

function renderQuestionEditor(quiz) {
  return `
    <div class="question-editor">
      ${quiz.questions.map((question, index) => {
        const dimension = quiz.dimensions.find((item) => item.id === question.dimensionId);
        return `
          <article class="editor-question">
            <div class="editor-question-head">
              <span>${index + 1}</span>
              <strong>${escapeHtml(dimension?.name || '维度')}</strong>
            </div>
            <label for="question-${question.id}">题目</label>
            <textarea id="question-${question.id}" data-question-text="${escapeHtml(question.id)}" maxlength="120" rows="2">${escapeHtml(question.text)}</textarea>
            <div class="editor-options">
              ${question.options.map((option) => `
                <label class="editor-option">
                  <span>${escapeHtml(renderScoreLabel(option.score, dimension))}</span>
                  <input data-option-text="${escapeHtml(question.id)}:${escapeHtml(option.id)}" maxlength="80" value="${escapeHtml(option.text)}" />
                </label>
              `).join('')}
            </div>
          </article>
        `;
      }).join('')}
    </div>
  `;
}

function renderPreview(quiz, saved = true) {
  const shareUrl = buildShareUrl(`/quiz/${quiz.id}`);

  return `
    <form class="success-panel" id="editQuizForm">
      <div class="editor-topline">
        <span class="status-pill status-ready"><i data-lucide="check-circle-2"></i> 已发布到社区，可继续微调</span>
        <span class="save-state" id="saveState">${saved ? '已保存' : '有未保存修改'}</span>
      </div>

      <div class="publish-cta-banner">
        <div>
          <strong>🎉 你的测评已上线社区广场！</strong>
          <p class="muted">立即生成专属海报或一键转发到微信、小红书、微博和 QQ 群邀请好友开测。</p>
        </div>
        <div class="action-row" style="margin-top: 0;">
          <button type="button" class="button button-primary" id="openCreatorShareHub">
            <i data-lucide="share-2"></i>
            <span>一键多渠道分享 & 海报</span>
          </button>
          <a class="button button-secondary" href="#/quiz/${encodeURIComponent(quiz.id)}">
            <i data-lucide="play"></i>
            <span>进入测评页</span>
          </a>
        </div>
      </div>

      <label for="editTitle">标题</label>
      <input id="editTitle" maxlength="64" value="${escapeHtml(quiz.title)}" />
      <label for="editIntro">简介</label>
      <textarea id="editIntro" maxlength="120" rows="2">${escapeHtml(quiz.intro)}</textarea>

      <div class="editor-meta-grid">
        <div>
          <label for="editCategory">社区分类</label>
          <select id="editCategory" class="select-input">
            ${CREATOR_CATEGORIES.map((cat) => `<option value="${escapeHtml(cat)}" ${quiz.category === cat ? 'selected' : ''}>${escapeHtml(cat)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label for="editTags">话题标签（逗号分隔）</label>
          <input id="editTags" maxlength="60" value="${escapeHtml((quiz.tags || []).join(', '))}" placeholder="例如：咖啡, MBTI, 生活方式" />
        </div>
      </div>

      ${renderDimensions(quiz.dimensions)}
      <div class="panel-head editor-section-head">
        <h2>题目编辑</h2>
        <span>12 题 · 每题 5 档选择</span>
      </div>
      ${renderQuestionEditor(quiz)}

      <div class="share-strip" style="margin-top: 18px;">
        <code>${escapeHtml(shareUrl)}</code>
        <button class="icon-button" id="copyQuizLink" type="button" title="复制链接">
          <i data-lucide="copy"></i>
        </button>
      </div>
      <div class="action-row">
        <button class="button button-secondary" type="submit" id="saveQuizButton">
          <i data-lucide="save"></i>
          <span>保存修改</span>
        </button>
        <a class="button button-primary" href="#/quiz/${encodeURIComponent(quiz.id)}?start=1">
          <i data-lucide="play"></i>
          <span>立即亲自试答</span>
        </a>
        <a class="button button-secondary" href="#/">
          <i data-lucide="home"></i>
          <span>逛逛广场</span>
        </a>
      </div>
    </form>
  `;
}

export const creatorPage = {
  async render(context) {
    const topic = context.query.get('topic') || '';
    const profile = getProfile();

    return `
      <section class="workspace-layout">
        <div class="side-note">
          <span class="eyebrow"><i data-lucide="wand-sparkles"></i> 创作者工坊</span>
          <h1>创建一份新测评</h1>
          <p>只需输入一个主题，AI 将自动构建 4 维人格框架、12 道情景题与 16 型深度解析，并即时发布到测趣工坊社区。</p>

          <div class="creator-identity-card">
            <span class="creator-id-avatar" id="creatorAvatarPreview">${escapeHtml(profile.avatar)}</span>
            <div class="creator-id-copy">
              <small>将以以下创作者身份发布</small>
              <strong id="creatorNamePreview">${escapeHtml(profile.name)}</strong>
            </div>
            <button type="button" class="button button-small button-secondary" id="editCreatorProfileBtn">修改</button>
          </div>

          <div class="info-list">
            <span><i data-lucide="database"></i> 永久托管 · 自动登上社区广场</span>
            <span><i data-lucide="swords"></i> 内置好友默契度双人 PK</span>
            <span><i data-lucide="share-2"></i> 一键 8 渠道分享与高清海报</span>
          </div>
        </div>

        <div class="creator-stack">
          <form class="form-panel" id="creatorForm">
            <label for="creatorTopic">测评主题</label>
            <textarea id="creatorTopic" name="topic" maxlength="48" rows="3" placeholder="例如：你是哪种咖啡 / 你在霍格沃茨是哪位巫师">${escapeHtml(topic)}</textarea>

            <div class="creator-options-block">
              <label>社区分类（可选，默认 AI 自动识别）</label>
              <div class="poster-option-row" id="creatorCategoryPills">
                <button type="button" class="pill-choice is-active" data-creator-cat="">自动识别</button>
                ${CREATOR_CATEGORIES.map((cat) => `
                  <button type="button" class="pill-choice" data-creator-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>
                `).join('')}
              </div>
            </div>

            <div class="creator-options-block">
              <label for="creatorTags">自定义标签（选填，逗号或空格分隔）</label>
              <input id="creatorTags" type="text" maxlength="60" placeholder="例如：咖啡人格, 性格测试, 摸鱼必备" />
            </div>

            <button class="button button-primary button-wide" type="submit" id="generateButton" style="margin-top: 18px;">
              <i data-lucide="sparkles"></i>
              <span>AI 生成并发布到社区</span>
            </button>
          </form>
          <section id="creatorStatus" class="status-area"></section>
        </div>
      </section>
    `;
  },

  async mount(context) {
    const form = document.querySelector('#creatorForm');
    const input = document.querySelector('#creatorTopic');
    const tagsInput = document.querySelector('#creatorTags');
    const button = document.querySelector('#generateButton');
    const status = document.querySelector('#creatorStatus');
    let selectedCategory = '';
    let latestQuiz = null;
    let generationAbortController = null;
    let generationPreview = createGenerationPreview();

    document.querySelector('#editCreatorProfileBtn')?.addEventListener('click', () => {
      openProfileModal((saved) => {
        const av = document.querySelector('#creatorAvatarPreview');
        const nm = document.querySelector('#creatorNamePreview');
        if (av) av.textContent = saved.avatar;
        if (nm) nm.textContent = saved.name;
      });
    });

    document.querySelectorAll('[data-creator-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedCategory = btn.dataset.creatorCat;
        document.querySelectorAll('[data-creator-cat]').forEach((el) => {
          el.classList.toggle('is-active', el === btn);
        });
      });
    });

    function collectEditedQuiz() {
      return {
        title: document.querySelector('#editTitle').value.trim(),
        intro: document.querySelector('#editIntro').value.trim(),
        category: document.querySelector('#editCategory')?.value || latestQuiz.category,
        tags: document.querySelector('#editTags')?.value || '',
        questions: latestQuiz.questions.map((question) => ({
          id: question.id,
          text: document.querySelector(`[data-question-text="${question.id}"]`).value.trim(),
          options: question.options.map((option) => ({
            id: option.id,
            text: document.querySelector(`[data-option-text="${question.id}:${option.id}"]`).value.trim()
          }))
        }))
      };
    }

    function bindEditor() {
      const editForm = document.querySelector('#editQuizForm');
      const saveButton = document.querySelector('#saveQuizButton');
      const saveState = document.querySelector('#saveState');

      editForm.addEventListener('input', () => {
        saveState.textContent = '有未保存修改';
        saveState.classList.add('is-dirty');
      });

      editForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        saveButton.disabled = true;
        saveButton.querySelector('span').textContent = '保存中';
        try {
          const { quiz } = await api.updateQuiz(latestQuiz.id, collectEditedQuiz());
          latestQuiz = quiz;
          status.innerHTML = renderPreview(quiz, true);
          bindEditor();
          showToast('修改已保存！', { tone: 'success' });
        } catch (error) {
          status.insertAdjacentHTML('afterbegin', renderError(error.message));
        } finally {
          refreshIcons();
        }
      });

      document.querySelector('#copyQuizLink')?.addEventListener('click', async () => {
        await copyText(buildShareUrl(`/quiz/${latestQuiz.id}`));
        showToast('测评链接已复制！', { tone: 'success' });
      });

      document.querySelector('#openCreatorShareHub')?.addEventListener('click', () => {
        openShareModal({
          kind: 'quiz',
          quizId: latestQuiz.id,
          title: latestQuiz.title,
          subtitle: latestQuiz.intro,
          category: latestQuiz.category,
          tags: latestQuiz.tags || [],
          dimensions: latestQuiz.dimensions || [],
          url: buildShareUrl(`/quiz/${latestQuiz.id}`)
        });
      });
    }

    async function createQuiz() {
      const topic = input.value.trim();
      if (!topic) {
        input.focus();
        return;
      }

      button.disabled = true;
      generationPreview = createGenerationPreview();
      status.innerHTML = renderGenerating({
        step: 'connect',
        progress: 1,
        message: '正在创建任务',
        detail: '正在打开后端生成进度流。'
      }, generationPreview);
      refreshIcons();
      generationAbortController?.abort();
      generationAbortController = new AbortController();

      try {
        const response = await api.createQuizJob(topic, {
          signal: generationAbortController.signal,
          meta: {
            category: selectedCategory,
            tags: tagsInput?.value || ''
          }
        });
        let completed = false;
        let failedMessage = '';

        await readSseStream(response, ({ event, payload }) => {
          if (event === 'progress') {
            generationPreview = mergeGenerationPreview(generationPreview, payload.preview);
            status.innerHTML = renderGenerating(payload, generationPreview);
            refreshIcons();
            return;
          }

          if (event === 'done') {
            completed = true;
            latestQuiz = payload.quiz;
            recordCreatedQuiz(payload.quiz.id);
            status.innerHTML = renderPreview(payload.quiz);
            bindEditor();
            refreshIcons();
            showToast('测评已生成并发布到社区！', { tone: 'success' });
            return;
          }

          if (event === 'failed') {
            failedMessage = payload.detail || '生成失败，请重试。';
          }
        });

        if (failedMessage) {
          throw new Error(failedMessage);
        }
        if (!completed) {
          throw new Error('生成连接提前结束，请重试。');
        }
      } catch (error) {
        if (error.name !== 'AbortError') {
          status.innerHTML = renderError(error.message);
          refreshIcons();
        }
      } finally {
        generationAbortController = null;
        button.disabled = false;
      }
    }

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      createQuiz();
    });

    if (context.query.get('auto') === '1' && input.value.trim()) {
      createQuiz();
    }
  }
};
