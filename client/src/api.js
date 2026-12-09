import { getProfile } from './utils/profile.js';

async function request(path, options = {}) {
  const response = await fetch(path, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(payload.error || '请求失败，请稍后重试。');
    error.details = payload.details;
    error.status = response.status;
    throw error;
  }

  return payload;
}

function visitorParam() {
  const { visitorId } = getProfile();
  return encodeURIComponent(visitorId);
}

export const api = {
  createQuiz(topic, meta = {}) {
    const profile = getProfile();
    return request('/api/quizzes', {
      method: 'POST',
      body: JSON.stringify({
        topic,
        category: meta.category || '',
        tags: meta.tags || [],
        authorName: meta.authorName || profile.name,
        authorAvatar: meta.authorAvatar || profile.avatar
      })
    });
  },
  async createQuizJob(topic, options = {}) {
    const profile = getProfile();
    const meta = options.meta || {};
    const response = await fetch('/api/quizzes/jobs', {
      method: 'POST',
      signal: options.signal,
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        topic,
        category: meta.category || '',
        tags: meta.tags || [],
        authorName: meta.authorName || profile.name,
        authorAvatar: meta.authorAvatar || profile.avatar
      })
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      const error = new Error(payload.error || '请求失败，请稍后重试。');
      error.details = payload.details;
      error.status = response.status;
      throw error;
    }
    if (!response.body) {
      throw new Error('当前浏览器不支持读取生成进度，请更换现代浏览器后重试。');
    }
    return response;
  },
  getQuiz(id) {
    return request(`/api/quizzes/${encodeURIComponent(id)}?visitorId=${visitorParam()}`);
  },
  updateQuiz(id, data) {
    return request(`/api/quizzes/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    });
  },
  getPopularQuizzes(limit = 12) {
    return request(`/api/quizzes/popular?limit=${limit}&visitorId=${visitorParam()}`);
  },
  submitAnswers(id, answers) {
    const profile = getProfile();
    return request(`/api/quizzes/${encodeURIComponent(id)}/submit`, {
      method: 'POST',
      body: JSON.stringify({
        answers,
        visitorName: profile.name,
        visitorId: profile.visitorId
      })
    });
  },
  getResult(id) {
    return request(`/api/results/${encodeURIComponent(id)}?visitorId=${visitorParam()}`);
  },
  getStats(id) {
    return request(`/api/quizzes/${encodeURIComponent(id)}/stats`);
  },
  getCommunityOverview() {
    return request('/api/community/overview');
  },
  getCommunityFeed({ sort = 'hot', category = '', q = '', author = '', limit = 18, offset = 0 } = {}) {
    const params = new URLSearchParams({
      sort,
      limit: String(limit),
      offset: String(offset),
      visitorId: getProfile().visitorId
    });
    if (category && category !== '全部') params.set('category', category);
    if (q && q.trim()) params.set('q', q.trim());
    if (author && author.trim()) params.set('author', author.trim());
    return request(`/api/community/feed?${params.toString()}`);
  },
  getCommunityRankings() {
    return request(`/api/community/rankings?visitorId=${visitorParam()}`);
  },
  getBookmarks() {
    return request(`/api/community/bookmarks?visitorId=${visitorParam()}`);
  },
  lookupQuizzes(ids = []) {
    return request('/api/community/lookup', {
      method: 'POST',
      body: JSON.stringify({
        ids,
        visitorId: getProfile().visitorId
      })
    });
  },
  toggleLike(quizId) {
    return request(`/api/quizzes/${encodeURIComponent(quizId)}/like`, {
      method: 'POST',
      body: JSON.stringify({ visitorId: getProfile().visitorId })
    });
  },
  toggleBookmark(quizId) {
    return request(`/api/quizzes/${encodeURIComponent(quizId)}/bookmark`, {
      method: 'POST',
      body: JSON.stringify({ visitorId: getProfile().visitorId })
    });
  },
  toggleReaction(quizId, reaction) {
    return request(`/api/quizzes/${encodeURIComponent(quizId)}/reactions`, {
      method: 'POST',
      body: JSON.stringify({
        reaction,
        visitorId: getProfile().visitorId
      })
    });
  },
  getComments(quizId, { sort = 'latest', typeCode = '' } = {}) {
    const params = new URLSearchParams({ sort });
    if (typeCode) params.set('typeCode', typeCode);
    return request(`/api/quizzes/${encodeURIComponent(quizId)}/comments?${params.toString()}`);
  },
  postComment(quizId, { content, typeCode = '', typeName = '' }) {
    const profile = getProfile();
    return request(`/api/quizzes/${encodeURIComponent(quizId)}/comments`, {
      method: 'POST',
      body: JSON.stringify({
        content,
        authorName: profile.name,
        authorAvatar: profile.avatar,
        typeCode,
        typeName
      })
    });
  },
  likeComment(quizId, commentId) {
    return request(`/api/quizzes/${encodeURIComponent(quizId)}/comments/${encodeURIComponent(commentId)}/like`, {
      method: 'POST'
    });
  },
  recordShare(quizId, { channel = 'link', resultId = '' } = {}) {
    return request(`/api/quizzes/${encodeURIComponent(quizId)}/share`, {
      method: 'POST',
      body: JSON.stringify({ channel, resultId })
    }).catch(() => ({}));
  }
};
