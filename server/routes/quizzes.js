import express from 'express';
import { nanoid } from 'nanoid';
import { asyncRoute, AppError } from '../errors.js';
import { generateQuiz } from '../engine/generator.js';
import { scoreQuiz } from '../engine/scorer.js';
import {
  getQuiz,
  getQuizStats,
  getQuizWithCommunityMeta,
  incrementPlayCount,
  insertQuiz,
  insertQuizComment,
  insertResult,
  likeQuizComment,
  listPopularQuizzes,
  listQuizComments,
  recordQuizShare,
  toggleQuizBookmark,
  toggleQuizLike,
  toggleQuizReaction,
  updateQuizEditable
} from '../db.js';

export const quizzesRouter = express.Router();
const HEARTBEAT_INTERVAL_MS = 15000;

function publicQuizPayload(id, quiz) {
  return {
    id,
    title: quiz.title,
    topic: quiz.topic,
    intro: quiz.intro,
    category: quiz.category,
    tags: quiz.tags,
    authorName: quiz.authorName,
    authorAvatar: quiz.authorAvatar,
    dimensions: quiz.dimensions,
    questions: quiz.questions,
    results: quiz.results,
    generationModel: quiz.generationModel
  };
}

function sendEvent(res, event, payload) {
  if (res.writableEnded || res.destroyed) return;
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function sendProgress(res, jobId, update) {
  const payload = {
    id: jobId,
    status: 'running',
    step: update.step,
    progress: update.progress,
    message: update.message,
    detail: update.detail
  };
  if (Object.prototype.hasOwnProperty.call(update, 'preview')) {
    payload.preview = update.preview;
  }
  sendEvent(res, 'progress', payload);
}

function writeSseHeaders(res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  res.write('\n');
  res.flushHeaders?.();
}

async function streamGenerationJob(topic, meta, res, jobId) {
  sendEvent(res, 'progress', {
    id: jobId,
    status: 'queued',
    step: 'queued',
    progress: 0,
    message: '任务已创建',
    detail: '等待后端开始生成。'
  });

  sendProgress(res, jobId, {
    step: 'connect',
    progress: 5,
    message: '已连接 AI 模型',
    detail: '后端已接收主题，准备分块生成。'
  });

  const quiz = await generateQuiz(topic, (progress) => {
    sendProgress(res, jobId, progress);
  });

  sendProgress(res, jobId, {
    step: 'saving',
    progress: 94,
    message: '正在保存并发布到社区',
    detail: '写入数据库并生成短链接。'
  });

  const quizId = `q_${nanoid(8)}`;
  const finalCategory = meta.category || quiz.category;
  const finalTags = meta.tags?.length ? meta.tags : quiz.tags;
  const authorName = meta.authorName || '测趣创作者';
  const authorAvatar = meta.authorAvatar || '✨';

  await insertQuiz({
    id: quizId,
    title: quiz.title,
    topic: quiz.topic,
    intro: quiz.intro,
    category: finalCategory,
    tags: finalTags,
    authorName,
    authorAvatar,
    dimensions: quiz.dimensions,
    questions: quiz.questions,
    results: quiz.results,
    generationModel: quiz.generationModel,
    rawAiResponse: quiz.rawAiResponse
  });

  const savedQuiz = {
    ...quiz,
    category: finalCategory,
    tags: finalTags,
    authorName,
    authorAvatar
  };

  sendEvent(res, 'done', {
    id: jobId,
    status: 'done',
    step: 'done',
    progress: 100,
    message: '生成完成',
    detail: '问卷已发布，可以编辑或一键多渠道分享。',
    quiz: publicQuizPayload(quizId, savedQuiz)
  });
}

function normalizeTopic(topic) {
  const value = String(topic || '').trim();
  if (value.length < 2) {
    throw new AppError(400, '请输入至少 2 个字符的测评主题。');
  }
  if (value.length > 48) {
    throw new AppError(400, '测评主题请控制在 48 个字符以内。');
  }
  return value;
}

function cleanText(value, maxLength, label) {
  const text = String(value || '').trim();
  if (!text) {
    throw new AppError(400, `${label}不能为空。`);
  }
  if (text.length > maxLength) {
    throw new AppError(400, `${label}请控制在 ${maxLength} 个字符以内。`);
  }
  return text;
}

function normalizeVisitorId(raw) {
  const value = String(raw || '').trim();
  if (!value || value.length < 4 || value.length > 64) {
    throw new AppError(400, '缺少有效的访客标识，请刷新页面后重试。');
  }
  return value;
}

function extractCreatorMeta(body = {}) {
  const category = String(body.category || '').trim();
  const rawTags = Array.isArray(body.tags)
    ? body.tags
    : typeof body.tags === 'string'
      ? body.tags.split(/[,，#、\s]+/)
      : [];
  const tags = rawTags
    .map((item) => String(item || '').replace(/^#+/, '').trim())
    .filter((item) => item.length >= 1 && item.length <= 16)
    .slice(0, 5);
  const authorName = String(body.authorName || '').trim().slice(0, 24);
  const authorAvatar = String(body.authorAvatar || '').trim().slice(0, 8);
  return { category, tags, authorName, authorAvatar };
}

function mergeEditableQuestions(existingQuestions, incomingQuestions) {
  if (!Array.isArray(incomingQuestions) || incomingQuestions.length !== existingQuestions.length) {
    throw new AppError(400, '题目结构不完整，请刷新后重试。');
  }

  return existingQuestions.map((question) => {
    const incoming = incomingQuestions.find((item) => item.id === question.id);
    if (!incoming) {
      throw new AppError(400, '题目结构不完整，请刷新后重试。');
    }

    if (!Array.isArray(incoming.options) || incoming.options.length !== question.options.length) {
      throw new AppError(400, '选项结构不完整，请刷新后重试。');
    }

    return {
      ...question,
      text: cleanText(incoming.text, 120, '题目文案'),
      options: question.options.map((option) => {
        const incomingOption = incoming.options.find((item) => item.id === option.id);
        if (!incomingOption) {
          throw new AppError(400, '选项结构不完整，请刷新后重试。');
        }
        return {
          ...option,
          text: cleanText(incomingOption.text, 80, '选项文案')
        };
      })
    };
  });
}

quizzesRouter.get('/popular', asyncRoute(async (req, res) => {
  const requestedLimit = Number(req.query.limit || 12);
  const limit = Number.isFinite(requestedLimit) ? Math.min(requestedLimit, 30) : 12;
  const visitorId = String(req.query.visitorId || '').trim();
  const { quizzes } = await listPopularQuizzes(limit, visitorId);
  res.json({ quizzes });
}));

quizzesRouter.post('/jobs', asyncRoute(async (req, res) => {
  const topic = normalizeTopic(req.body?.topic);
  const meta = extractCreatorMeta(req.body);
  const jobId = `g_${nanoid(8)}`;
  let responseClosed = false;

  res.on('close', () => {
    responseClosed = true;
  });

  writeSseHeaders(res);
  const heartbeat = setInterval(() => {
    if (!responseClosed && !res.writableEnded && !res.destroyed) {
      res.write(': heartbeat\n\n');
    }
  }, HEARTBEAT_INTERVAL_MS);

  try {
    await streamGenerationJob(topic, meta, res, jobId);
  } catch (error) {
    sendEvent(res, 'failed', {
      id: jobId,
      status: 'failed',
      step: 'failed',
      progress: 0,
      message: '生成失败',
      detail: error.message || '生成失败，请重试。'
    });
  } finally {
    clearInterval(heartbeat);
    if (!responseClosed && !res.writableEnded && !res.destroyed) {
      res.end();
    }
  }
}));

quizzesRouter.post('/', asyncRoute(async (req, res) => {
  const topic = normalizeTopic(req.body?.topic);
  const meta = extractCreatorMeta(req.body);
  const quiz = await generateQuiz(topic);
  const id = `q_${nanoid(8)}`;

  const finalCategory = meta.category || quiz.category;
  const finalTags = meta.tags?.length ? meta.tags : quiz.tags;
  const authorName = meta.authorName || '测趣创作者';
  const authorAvatar = meta.authorAvatar || '✨';

  await insertQuiz({
    id,
    title: quiz.title,
    topic: quiz.topic,
    intro: quiz.intro,
    category: finalCategory,
    tags: finalTags,
    authorName,
    authorAvatar,
    dimensions: quiz.dimensions,
    questions: quiz.questions,
    results: quiz.results,
    generationModel: quiz.generationModel,
    rawAiResponse: quiz.rawAiResponse
  });

  res.status(201).json({
    quiz: {
      ...publicQuizPayload(id, {
        ...quiz,
        category: finalCategory,
        tags: finalTags,
        authorName,
        authorAvatar
      })
    }
  });
}));

quizzesRouter.get('/:id', asyncRoute(async (req, res) => {
  const visitorId = String(req.query.visitorId || '').trim();
  const quiz = await getQuizWithCommunityMeta(req.params.id, visitorId);
  if (!quiz) {
    throw new AppError(404, '没有找到这个测评。');
  }
  res.json({ quiz });
}));

quizzesRouter.patch('/:id', asyncRoute(async (req, res) => {
  const quiz = await getQuiz(req.params.id);
  if (!quiz) {
    throw new AppError(404, '没有找到这个测评。');
  }

  const title = cleanText(req.body?.title || quiz.title, 64, '测评标题');
  const intro = String(req.body?.intro || quiz.intro || '').trim().slice(0, 120);
  const questions = mergeEditableQuestions(quiz.questions, req.body?.questions);
  const category = req.body?.category ? String(req.body.category).trim() : quiz.category;
  const tags = req.body?.tags !== undefined ? req.body.tags : quiz.tags;

  await updateQuizEditable(quiz.id, { title, intro, questions, category, tags });
  const refreshed = await getQuiz(quiz.id);

  res.json({ quiz: refreshed });
}));

quizzesRouter.post('/:id/submit', asyncRoute(async (req, res) => {
  const quiz = await getQuiz(req.params.id);
  if (!quiz) {
    throw new AppError(404, '没有找到这个测评。');
  }

  const scored = scoreQuiz(quiz, req.body?.answers);
  const resultId = `r_${nanoid(8)}`;
  const visitorName = String(req.body?.visitorName || '匿名旅人').trim().slice(0, 24) || '匿名旅人';
  const visitorId = String(req.body?.visitorId || '').trim().slice(0, 40);

  await insertResult({
    id: resultId,
    quizId: quiz.id,
    answers: req.body.answers,
    scores: scored,
    typeCode: scored.typeCode,
    visitorName,
    visitorId
  });
  await incrementPlayCount(quiz.id);

  res.status(201).json({
    resultId,
    typeCode: scored.typeCode,
    scores: scored
  });
}));

quizzesRouter.get('/:id/stats', asyncRoute(async (req, res) => {
  const quiz = await getQuiz(req.params.id);
  if (!quiz) {
    throw new AppError(404, '没有找到这个测评。');
  }
  res.json({ stats: await getQuizStats(quiz.id) });
}));

quizzesRouter.post('/:id/like', asyncRoute(async (req, res) => {
  const quiz = await getQuiz(req.params.id);
  if (!quiz) {
    throw new AppError(404, '没有找到这个测评。');
  }
  const visitorId = normalizeVisitorId(req.body?.visitorId);
  const result = await toggleQuizLike(quiz.id, visitorId);
  res.json(result);
}));

quizzesRouter.post('/:id/bookmark', asyncRoute(async (req, res) => {
  const quiz = await getQuiz(req.params.id);
  if (!quiz) {
    throw new AppError(404, '没有找到这个测评。');
  }
  const visitorId = normalizeVisitorId(req.body?.visitorId);
  const result = await toggleQuizBookmark(quiz.id, visitorId);
  res.json(result);
}));

quizzesRouter.post('/:id/reactions', asyncRoute(async (req, res) => {
  const quiz = await getQuiz(req.params.id);
  if (!quiz) {
    throw new AppError(404, '没有找到这个测评。');
  }
  const visitorId = normalizeVisitorId(req.body?.visitorId);
  const reaction = String(req.body?.reaction || '').trim();
  const reactions = await toggleQuizReaction(quiz.id, reaction, visitorId);
  res.json({ reactions });
}));

quizzesRouter.get('/:id/comments', asyncRoute(async (req, res) => {
  const quiz = await getQuiz(req.params.id);
  if (!quiz) {
    throw new AppError(404, '没有找到这个测评。');
  }
  const sort = String(req.query.sort || 'latest');
  const typeCode = String(req.query.typeCode || '');
  const limit = Number(req.query.limit || 40);
  const comments = await listQuizComments(quiz.id, { sort, typeCode, limit });
  res.json({ comments });
}));

quizzesRouter.post('/:id/comments', asyncRoute(async (req, res) => {
  const quiz = await getQuiz(req.params.id);
  if (!quiz) {
    throw new AppError(404, '没有找到这个测评。');
  }
  const content = cleanText(req.body?.content, 300, '评论内容');
  const authorName = String(req.body?.authorName || '匿名旅人').trim().slice(0, 24) || '匿名旅人';
  const authorAvatar = String(req.body?.authorAvatar || '✨').trim().slice(0, 8) || '✨';
  const typeCode = String(req.body?.typeCode || '').trim().toUpperCase().slice(0, 8);
  const typeName = String(req.body?.typeName || '').trim().slice(0, 24);

  const saved = await insertQuizComment({
    id: `c_${nanoid(8)}`,
    quizId: quiz.id,
    authorName,
    authorAvatar,
    typeCode,
    typeName,
    content
  });
  res.status(201).json(saved);
}));

quizzesRouter.post('/:id/comments/:cid/like', asyncRoute(async (req, res) => {
  const updated = await likeQuizComment(req.params.cid);
  res.json(updated);
}));

quizzesRouter.post('/:id/share', asyncRoute(async (req, res) => {
  const quiz = await getQuiz(req.params.id);
  if (!quiz) {
    throw new AppError(404, '没有找到这个测评。');
  }
  const channel = String(req.body?.channel || 'link').trim().slice(0, 32) || 'link';
  const resultId = String(req.body?.resultId || '').trim().slice(0, 32);
  const updated = await recordQuizShare({
    id: `sh_${nanoid(8)}`,
    quizId: quiz.id,
    resultId,
    channel
  });
  res.json(updated);
}));
