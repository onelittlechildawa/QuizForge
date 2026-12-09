import express from 'express';
import { asyncRoute } from '../errors.js';
import {
  QUIZ_CATEGORIES,
  getCommunityOverview,
  getQuizzesByIds,
  getTopCreators,
  getVisitorBookmarks,
  listCommunityQuizzes
} from '../db.js';

export const communityRouter = express.Router();

communityRouter.get('/overview', asyncRoute(async (req, res) => {
  const overview = await getCommunityOverview();
  res.json(overview);
}));

communityRouter.get('/feed', asyncRoute(async (req, res) => {
  const sort = String(req.query.sort || 'hot');
  const category = String(req.query.category || '');
  const search = String(req.query.q || '');
  const author = String(req.query.author || '');
  const visitorId = String(req.query.visitorId || '').trim();
  const limit = Number(req.query.limit || 18);
  const offset = Number(req.query.offset || 0);

  const data = await listCommunityQuizzes({
    sort,
    category,
    search,
    author,
    limit,
    offset,
    visitorId
  });

  res.json({
    ...data,
    categories: QUIZ_CATEGORIES
  });
}));

communityRouter.get('/rankings', asyncRoute(async (req, res) => {
  const visitorId = String(req.query.visitorId || '').trim();
  const [hot, discussed, liked, latest, creators] = await Promise.all([
    listCommunityQuizzes({ sort: 'hot', limit: 12, visitorId }),
    listCommunityQuizzes({ sort: 'discussed', limit: 10, visitorId }),
    listCommunityQuizzes({ sort: 'liked', limit: 10, visitorId }),
    listCommunityQuizzes({ sort: 'latest', limit: 10, visitorId }),
    getTopCreators(10)
  ]);

  res.json({
    hot: hot.quizzes,
    discussed: discussed.quizzes,
    liked: liked.quizzes,
    latest: latest.quizzes,
    creators
  });
}));

communityRouter.get('/bookmarks', asyncRoute(async (req, res) => {
  const visitorId = String(req.query.visitorId || '').trim();
  const quizzes = await getVisitorBookmarks(visitorId);
  res.json({ quizzes });
}));

communityRouter.post('/lookup', asyncRoute(async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
  const visitorId = String(req.body?.visitorId || '').trim();
  const quizzes = await getQuizzesByIds(ids, visitorId);
  res.json({ quizzes });
}));
