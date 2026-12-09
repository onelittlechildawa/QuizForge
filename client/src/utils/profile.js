const PROFILE_KEY = 'qf_profile_v1';
const HISTORY_KEY = 'qf_result_history_v1';
const CREATED_KEY = 'qf_created_quizzes_v1';

export const AVATAR_CHOICES = [
  '🦊', '🐱', '🐻', '🦉', '🦄', '🐼',
  '☕', '🌙', '⚡', '🎯', '🎨', '🚀',
  '🌊', '🌸', '🎮', '🎬', '🔮', '✨'
];

const ADJECTIVES = ['星夜', '拿铁', '雾岛', '微风', '琥珀', '极光', '青柠', '银河', '暖阳', '蓝鲸'];
const NOUNS = ['漫游者', '观察员', '收藏家', '探索者', '发想家', '旅人', '捕梦人', '研究员'];

function randomId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `v_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
  }
  return `v_${Math.random().toString(36).slice(2, 16)}`;
}

function generateDefaultProfile() {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  const avatar = AVATAR_CHOICES[Math.floor(Math.random() * AVATAR_CHOICES.length)];
  return {
    visitorId: randomId(),
    name: `${adj}${noun}`,
    avatar,
    bio: '热爱一切有趣的灵魂测评',
    customized: false
  };
}

export function getProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.visitorId) {
        return {
          visitorId: parsed.visitorId,
          name: parsed.name || '星夜旅人',
          avatar: parsed.avatar || '✨',
          bio: parsed.bio || '热爱一切有趣的灵魂测评',
          customized: Boolean(parsed.customized)
        };
      }
    }
  } catch {
    // Ignore storage errors
  }
  const fresh = generateDefaultProfile();
  saveProfile(fresh);
  return fresh;
}

export function saveProfile(updates) {
  const current = (() => {
    try {
      return JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}');
    } catch {
      return {};
    }
  })();

  const next = {
    visitorId: current.visitorId || updates.visitorId || randomId(),
    name: String(updates.name ?? current.name ?? '星夜旅人').trim().slice(0, 24) || '星夜旅人',
    avatar: String(updates.avatar ?? current.avatar ?? '✨').trim().slice(0, 8) || '✨',
    bio: String(updates.bio ?? current.bio ?? '').trim().slice(0, 80),
    customized: updates.customized ?? current.customized ?? false
  };

  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  window.dispatchEvent(new CustomEvent('qf:profile-updated', { detail: next }));
  return next;
}

export function getResultHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function recordResultHistory(entry) {
  const list = getResultHistory().filter((item) => item.resultId !== entry.resultId);
  list.unshift({
    resultId: entry.resultId,
    quizId: entry.quizId,
    quizTitle: entry.quizTitle || '',
    quizCategory: entry.quizCategory || '性格趣味',
    typeCode: entry.typeCode || '',
    resultName: entry.resultName || entry.typeCode || '',
    resultEmoji: entry.resultEmoji || '✨',
    createdAt: entry.createdAt || new Date().toISOString()
  });
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 40)));
  } catch {
    // Ignore storage errors
  }
}

export function getLatestResultForQuiz(quizId) {
  return getResultHistory().find((item) => item.quizId === quizId) || null;
}

export function getCreatedQuizIds() {
  try {
    const raw = localStorage.getItem(CREATED_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function recordCreatedQuiz(quizId) {
  if (!quizId) return;
  const list = [quizId, ...getCreatedQuizIds().filter((id) => id !== quizId)].slice(0, 40);
  try {
    localStorage.setItem(CREATED_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage errors
  }
}
