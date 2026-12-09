import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { nanoid } from 'nanoid';
import { AppError } from './errors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, 'data');
const dbPath = path.join(dataDir, 'quizforge.db');
const D1_API_BASE = 'https://api.cloudflare.com/client/v4';

export const QUIZ_CATEGORIES = [
  '二次元',
  '游戏电竞',
  '影视文学',
  '生活方式',
  '职场学习',
  '性格趣味'
];

export const VALID_REACTIONS = ['accurate', 'funny', 'share', 'mindblown'];

const LOCAL_SCHEMA_SQL = `
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS quizzes (
    id TEXT PRIMARY KEY,
    schema_version INTEGER NOT NULL DEFAULT 1,
    title TEXT NOT NULL,
    topic TEXT NOT NULL,
    intro TEXT,
    dimensions TEXT NOT NULL,
    questions TEXT NOT NULL,
    results TEXT NOT NULL,
    generation_model TEXT NOT NULL,
    raw_ai_response TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    play_count INTEGER NOT NULL DEFAULT 0,
    category TEXT NOT NULL DEFAULT '性格趣味',
    tags TEXT NOT NULL DEFAULT '[]',
    author_name TEXT NOT NULL DEFAULT '测趣创作者',
    author_avatar TEXT NOT NULL DEFAULT '✨',
    like_count INTEGER NOT NULL DEFAULT 0,
    comment_count INTEGER NOT NULL DEFAULT 0,
    share_count INTEGER NOT NULL DEFAULT 0,
    bookmark_count INTEGER NOT NULL DEFAULT 0,
    is_featured INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS quiz_results (
    id TEXT PRIMARY KEY,
    quiz_id TEXT NOT NULL,
    answers TEXT NOT NULL,
    scores TEXT NOT NULL,
    type_code TEXT NOT NULL,
    visitor_name TEXT NOT NULL DEFAULT '匿名旅人',
    visitor_id TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS quiz_comments (
    id TEXT PRIMARY KEY,
    quiz_id TEXT NOT NULL,
    author_name TEXT NOT NULL,
    author_avatar TEXT NOT NULL DEFAULT '✨',
    type_code TEXT DEFAULT '',
    type_name TEXT DEFAULT '',
    content TEXT NOT NULL,
    like_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS quiz_likes (
    id TEXT PRIMARY KEY,
    quiz_id TEXT NOT NULL,
    visitor_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(quiz_id, visitor_id),
    FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS quiz_bookmarks (
    id TEXT PRIMARY KEY,
    quiz_id TEXT NOT NULL,
    visitor_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(quiz_id, visitor_id),
    FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS quiz_reactions (
    id TEXT PRIMARY KEY,
    quiz_id TEXT NOT NULL,
    reaction TEXT NOT NULL,
    visitor_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(quiz_id, reaction, visitor_id),
    FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS quiz_shares (
    id TEXT PRIMARY KEY,
    quiz_id TEXT NOT NULL,
    result_id TEXT DEFAULT '',
    channel TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_quiz_results_quiz_id ON quiz_results(quiz_id);
  CREATE INDEX IF NOT EXISTS idx_quiz_results_created_at ON quiz_results(created_at);
  CREATE INDEX IF NOT EXISTS idx_quizzes_created_at ON quizzes(created_at);
  CREATE INDEX IF NOT EXISTS idx_quizzes_play_count ON quizzes(play_count);
  CREATE INDEX IF NOT EXISTS idx_quizzes_category ON quizzes(category);
  CREATE INDEX IF NOT EXISTS idx_quizzes_like_count ON quizzes(like_count);
  CREATE INDEX IF NOT EXISTS idx_quiz_comments_quiz_id ON quiz_comments(quiz_id);
  CREATE INDEX IF NOT EXISTS idx_quiz_comments_created_at ON quiz_comments(created_at);
  CREATE INDEX IF NOT EXISTS idx_quiz_likes_quiz_id ON quiz_likes(quiz_id);
  CREATE INDEX IF NOT EXISTS idx_quiz_bookmarks_visitor_id ON quiz_bookmarks(visitor_id);
  CREATE INDEX IF NOT EXISTS idx_quiz_reactions_quiz_id ON quiz_reactions(quiz_id);
  CREATE INDEX IF NOT EXISTS idx_quiz_shares_quiz_id ON quiz_shares(quiz_id);
`;

let localDb = null;
let schemaReadyPromise = null;

function encode(value) {
  return JSON.stringify(value);
}

function decode(value, fallback) {
  if (!value) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

export function inferCategory(title = '', topic = '') {
  const text = `${title} ${topic}`.toLowerCase();
  if (/(pjsk|世界计划|米哈游|原神|星铁|崩坏|二次元|动漫|番剧|manga|anime|初音|东方|fate|明日方舟|xp)/.test(text)) {
    return '二次元';
  }
  if (/(cs2|cs|电竞|守望先锋|ow|英雄联盟|lol|王者|游戏|steam|瓦罗兰特|minecraft|塞尔达|宝可梦|任天堂)/.test(text)) {
    return '游戏电竞';
  }
  if (/(电影|哈利波特|金庸|武侠|小说|文学|电视剧|漫威|权游|三体|宫崎骏|角色|银幕|红楼|三国)/.test(text)) {
    return '影视文学';
  }
  if (/(咖啡|茶|美食|城市|旅行|周末|穿搭|家居|猫|狗|宠物|音乐|酒|奶茶|生活|季节|颜色)/.test(text)) {
    return '生活方式';
  }
  if (/(职场|学习|工作|效率|老板|同事|专业|考研|编程|程序员|创业|领导|沟通|面试|大学)/.test(text)) {
    return '职场学习';
  }
  return '性格趣味';
}

export function inferTags(title = '', topic = '', category = '性格趣味') {
  const tags = new Set();
  if (category) tags.add(category);
  const text = `${title} ${topic}`;
  const candidates = [
    [/咖啡|拿铁|美式/i, '咖啡人格'],
    [/pjsk|世界计划/i, 'PJSK'],
    [/米哈游|原神|星铁/i, '米哈游'],
    [/cs2|cs|电竞/i, 'CS电竞'],
    [/守望先锋|ow/i, '守望先锋'],
    [/哈利波特|学院/i, '霍格沃茨'],
    [/金庸|大侠|武侠/i, '金庸武侠'],
    [/电影|银幕/i, '电影人格'],
    [/学习|知识/i, '学习风格'],
    [/城市|栖居/i, '城市灵魂'],
    [/机器人/i, '赛博人格'],
    [/职场|工作/i, '职场MBTI']
  ];
  for (const [pattern, tag] of candidates) {
    if (pattern.test(text)) tags.add(tag);
  }
  tags.add('16型测评');
  return [...tags].slice(0, 4);
}

export function normalizeCategory(value, title = '', topic = '') {
  const clean = String(value || '').trim();
  if (QUIZ_CATEGORIES.includes(clean)) return clean;
  return inferCategory(title, topic);
}

export function normalizeTags(value, title = '', topic = '', category = '性格趣味') {
  const raw = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[,，#、\s]+/)
      : [];
  const cleaned = [...new Set(raw.map((item) => String(item || '').replace(/^#+/, '').trim()).filter((item) => item.length >= 1 && item.length <= 16))];
  if (cleaned.length > 0) {
    return cleaned.slice(0, 5);
  }
  return inferTags(title, topic, category);
}

function d1Config() {
  return {
    accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
    databaseId: process.env.CLOUDFLARE_D1_DATABASE_ID,
    apiToken: process.env.CLOUDFLARE_API_TOKEN
  };
}

function hasAnyD1Config() {
  const config = d1Config();
  return Boolean(config.accountId || config.databaseId || config.apiToken);
}

function shouldUseD1() {
  if (process.env.QUIZFORGE_DB_DRIVER === 'sqlite') {
    return false;
  }
  return process.env.QUIZFORGE_DB_DRIVER === 'd1' || process.env.VERCEL === '1' || hasAnyD1Config();
}

function requireD1Config() {
  const config = d1Config();
  const envNames = {
    accountId: 'CLOUDFLARE_ACCOUNT_ID',
    databaseId: 'CLOUDFLARE_D1_DATABASE_ID',
    apiToken: 'CLOUDFLARE_API_TOKEN'
  };
  const missing = Object.entries(config)
    .filter(([, value]) => !value)
    .map(([key]) => envNames[key]);

  if (missing.length > 0) {
    throw new AppError(500, 'Cloudflare D1 未配置完整，请在 Vercel 环境变量中设置 D1 连接信息。', {
      missing,
      required: ['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_D1_DATABASE_ID', 'CLOUDFLARE_API_TOKEN']
    });
  }

  return config;
}

function getLocalDb() {
  if (!localDb) {
    fs.mkdirSync(dataDir, { recursive: true });
    localDb = new DatabaseSync(dbPath);
    localDb.exec(LOCAL_SCHEMA_SQL);
  }
  return localDb;
}

function normalizeParams(params = []) {
  return params.map((value) => (value === undefined ? null : value));
}

async function rawQueryD1(sql, params = []) {
  const { accountId, databaseId, apiToken } = requireD1Config();
  const response = await fetch(`${D1_API_BASE}/accounts/${accountId}/d1/database/${databaseId}/query`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      sql,
      params: normalizeParams(params)
    })
  });

  const payload = await response.json().catch(() => null);
  const firstResult = payload?.result?.[0];

  if (!response.ok || !payload?.success || !firstResult?.success) {
    throw new AppError(502, 'Cloudflare D1 查询失败，请检查数据库配置或稍后重试。', {
      status: response.status,
      errors: payload?.errors || null,
      messages: payload?.messages || null,
      sql: sql.slice(0, 160)
    });
  }

  return firstResult;
}

async function rawRun(sql, params = []) {
  if (shouldUseD1()) {
    await rawQueryD1(sql, params);
    return;
  }
  getLocalDb().prepare(sql).run(...normalizeParams(params));
}

async function rawAll(sql, params = []) {
  if (shouldUseD1()) {
    const result = await rawQueryD1(sql, params);
    return result.results || [];
  }
  return getLocalDb().prepare(sql).all(...normalizeParams(params));
}

async function safeAddColumn(table, column, definition, existingColumns) {
  if (existingColumns.has(column)) return;
  try {
    await rawRun(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  } catch (error) {
    const detailsText = JSON.stringify(error?.details || error?.message || '');
    if (!detailsText.toLowerCase().includes('duplicate column')) {
      throw error;
    }
  }
}

async function runSchemaBootstrap() {
  // Ensure base tables exist on fresh databases
  await Promise.all([
    rawRun(`
      CREATE TABLE IF NOT EXISTS quizzes (
        id TEXT PRIMARY KEY,
        schema_version INTEGER NOT NULL DEFAULT 1,
        title TEXT NOT NULL,
        topic TEXT NOT NULL,
        intro TEXT,
        dimensions TEXT NOT NULL,
        questions TEXT NOT NULL,
        results TEXT NOT NULL,
        generation_model TEXT NOT NULL,
        raw_ai_response TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        play_count INTEGER NOT NULL DEFAULT 0,
        category TEXT NOT NULL DEFAULT '性格趣味',
        tags TEXT NOT NULL DEFAULT '[]',
        author_name TEXT NOT NULL DEFAULT '测趣创作者',
        author_avatar TEXT NOT NULL DEFAULT '✨',
        like_count INTEGER NOT NULL DEFAULT 0,
        comment_count INTEGER NOT NULL DEFAULT 0,
        share_count INTEGER NOT NULL DEFAULT 0,
        bookmark_count INTEGER NOT NULL DEFAULT 0,
        is_featured INTEGER NOT NULL DEFAULT 0
      )
    `),
    rawRun(`
      CREATE TABLE IF NOT EXISTS quiz_results (
        id TEXT PRIMARY KEY,
        quiz_id TEXT NOT NULL,
        answers TEXT NOT NULL,
        scores TEXT NOT NULL,
        type_code TEXT NOT NULL,
        visitor_name TEXT NOT NULL DEFAULT '匿名旅人',
        visitor_id TEXT DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
      )
    `),
    rawRun(`
      CREATE TABLE IF NOT EXISTS quiz_comments (
        id TEXT PRIMARY KEY,
        quiz_id TEXT NOT NULL,
        author_name TEXT NOT NULL,
        author_avatar TEXT NOT NULL DEFAULT '✨',
        type_code TEXT DEFAULT '',
        type_name TEXT DEFAULT '',
        content TEXT NOT NULL,
        like_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
      )
    `),
    rawRun(`
      CREATE TABLE IF NOT EXISTS quiz_likes (
        id TEXT PRIMARY KEY,
        quiz_id TEXT NOT NULL,
        visitor_id TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(quiz_id, visitor_id),
        FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
      )
    `),
    rawRun(`
      CREATE TABLE IF NOT EXISTS quiz_bookmarks (
        id TEXT PRIMARY KEY,
        quiz_id TEXT NOT NULL,
        visitor_id TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(quiz_id, visitor_id),
        FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
      )
    `),
    rawRun(`
      CREATE TABLE IF NOT EXISTS quiz_reactions (
        id TEXT PRIMARY KEY,
        quiz_id TEXT NOT NULL,
        reaction TEXT NOT NULL,
        visitor_id TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(quiz_id, reaction, visitor_id),
        FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
      )
    `),
    rawRun(`
      CREATE TABLE IF NOT EXISTS quiz_shares (
        id TEXT PRIMARY KEY,
        quiz_id TEXT NOT NULL,
        result_id TEXT DEFAULT '',
        channel TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
      )
    `)
  ]);

  const [quizColsRows, resultColsRows] = await Promise.all([
    rawAll('PRAGMA table_info(quizzes)'),
    rawAll('PRAGMA table_info(quiz_results)')
  ]);
  const quizCols = new Set(quizColsRows.map((row) => row.name));
  const resultCols = new Set(resultColsRows.map((row) => row.name));

  const addedCategory = !quizCols.has('category');

  await safeAddColumn('quizzes', 'category', "TEXT NOT NULL DEFAULT '性格趣味'", quizCols);
  await safeAddColumn('quizzes', 'tags', "TEXT NOT NULL DEFAULT '[]'", quizCols);
  await safeAddColumn('quizzes', 'author_name', "TEXT NOT NULL DEFAULT '测趣创作者'", quizCols);
  await safeAddColumn('quizzes', 'author_avatar', "TEXT NOT NULL DEFAULT '✨'", quizCols);
  await safeAddColumn('quizzes', 'like_count', 'INTEGER NOT NULL DEFAULT 0', quizCols);
  await safeAddColumn('quizzes', 'comment_count', 'INTEGER NOT NULL DEFAULT 0', quizCols);
  await safeAddColumn('quizzes', 'share_count', 'INTEGER NOT NULL DEFAULT 0', quizCols);
  await safeAddColumn('quizzes', 'bookmark_count', 'INTEGER NOT NULL DEFAULT 0', quizCols);
  await safeAddColumn('quizzes', 'is_featured', 'INTEGER NOT NULL DEFAULT 0', quizCols);

  await safeAddColumn('quiz_results', 'visitor_name', "TEXT NOT NULL DEFAULT '匿名旅人'", resultCols);
  await safeAddColumn('quiz_results', 'visitor_id', "TEXT DEFAULT ''", resultCols);

  await Promise.all([
    rawRun('CREATE INDEX IF NOT EXISTS idx_quiz_comments_quiz_id ON quiz_comments(quiz_id)'),
    rawRun('CREATE INDEX IF NOT EXISTS idx_quiz_comments_created_at ON quiz_comments(created_at)'),
    rawRun('CREATE INDEX IF NOT EXISTS idx_quiz_likes_quiz_id ON quiz_likes(quiz_id)'),
    rawRun('CREATE INDEX IF NOT EXISTS idx_quiz_bookmarks_visitor_id ON quiz_bookmarks(visitor_id)'),
    rawRun('CREATE INDEX IF NOT EXISTS idx_quiz_reactions_quiz_id ON quiz_reactions(quiz_id)'),
    rawRun('CREATE INDEX IF NOT EXISTS idx_quiz_shares_quiz_id ON quiz_shares(quiz_id)'),
    rawRun('CREATE INDEX IF NOT EXISTS idx_quizzes_category ON quizzes(category)'),
    rawRun('CREATE INDEX IF NOT EXISTS idx_quizzes_like_count ON quizzes(like_count)')
  ]);

  // Backfill categories and tags for legacy rows if needed
  if (addedCategory) {
    const legacyRows = await rawAll('SELECT id, title, topic, category, tags FROM quizzes LIMIT 100');
    await Promise.all(legacyRows.map((row) => {
      const category = inferCategory(row.title, row.topic);
      const tags = inferTags(row.title, row.topic, category);
      return rawRun(
        'UPDATE quizzes SET category = ?, tags = ? WHERE id = ?',
        [category, encode(tags), row.id]
      );
    }));
  }
}

export async function ensureSchema() {
  if (!schemaReadyPromise) {
    schemaReadyPromise = runSchemaBootstrap().catch((error) => {
      schemaReadyPromise = null;
      throw error;
    });
  }
  await schemaReadyPromise;
}

async function run(sql, params = []) {
  await ensureSchema();
  return rawRun(sql, params);
}

async function get(sql, params = []) {
  await ensureSchema();
  if (shouldUseD1()) {
    const result = await rawQueryD1(sql, params);
    return result.results?.[0] || null;
  }
  return getLocalDb().prepare(sql).get(...normalizeParams(params));
}

async function all(sql, params = []) {
  await ensureSchema();
  return rawAll(sql, params);
}

function hydrateQuizSummary(row, likedSet = new Set(), bookmarkedSet = new Set()) {
  const category = normalizeCategory(row.category, row.title, row.topic);
  const parsedTags = decode(row.tags, []);
  const tags = Array.isArray(parsedTags) && parsedTags.length > 0
    ? parsedTags
    : inferTags(row.title, row.topic, category);

  return {
    id: row.id,
    title: row.title,
    topic: row.topic,
    intro: row.intro || '',
    category,
    tags,
    authorName: row.author_name || '测趣创作者',
    authorAvatar: row.author_avatar || '✨',
    createdAt: row.created_at,
    playCount: Number(row.play_count || 0),
    likeCount: Number(row.like_count || 0),
    commentCount: Number(row.comment_count || 0),
    shareCount: Number(row.share_count || 0),
    bookmarkCount: Number(row.bookmark_count || 0),
    isFeatured: Boolean(row.is_featured),
    likedByMe: likedSet.has(row.id),
    bookmarkedByMe: bookmarkedSet.has(row.id)
  };
}

function quizFromRow(row) {
  if (!row) return null;
  const category = normalizeCategory(row.category, row.title, row.topic);
  const parsedTags = decode(row.tags, []);
  const tags = Array.isArray(parsedTags) && parsedTags.length > 0
    ? parsedTags
    : inferTags(row.title, row.topic, category);

  return {
    id: row.id,
    schemaVersion: row.schema_version,
    title: row.title,
    topic: row.topic,
    intro: row.intro || '',
    category,
    tags,
    authorName: row.author_name || '测趣创作者',
    authorAvatar: row.author_avatar || '✨',
    dimensions: decode(row.dimensions, []),
    questions: decode(row.questions, []),
    results: decode(row.results, []),
    generationModel: row.generation_model,
    createdAt: row.created_at,
    playCount: Number(row.play_count || 0),
    likeCount: Number(row.like_count || 0),
    commentCount: Number(row.comment_count || 0),
    shareCount: Number(row.share_count || 0),
    bookmarkCount: Number(row.bookmark_count || 0),
    isFeatured: Boolean(row.is_featured)
  };
}

async function getVisitorStateSets(visitorId) {
  if (!visitorId) {
    return { likedSet: new Set(), bookmarkedSet: new Set() };
  }
  const [likes, bookmarks] = await Promise.all([
    all('SELECT quiz_id FROM quiz_likes WHERE visitor_id = ?', [visitorId]),
    all('SELECT quiz_id FROM quiz_bookmarks WHERE visitor_id = ?', [visitorId])
  ]);
  return {
    likedSet: new Set(likes.map((r) => r.quiz_id)),
    bookmarkedSet: new Set(bookmarks.map((r) => r.quiz_id))
  };
}

export async function insertQuiz({
  id,
  title,
  topic,
  intro,
  category,
  tags,
  authorName,
  authorAvatar,
  dimensions,
  questions,
  results,
  generationModel,
  rawAiResponse
}) {
  const resolvedCategory = normalizeCategory(category, title, topic);
  const resolvedTags = normalizeTags(tags, title, topic, resolvedCategory);

  await run(`
    INSERT INTO quizzes (
      id, schema_version, title, topic, intro, category, tags, author_name, author_avatar,
      dimensions, questions, results, generation_model, raw_ai_response
    )
    VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    id,
    title,
    topic,
    intro || '',
    resolvedCategory,
    encode(resolvedTags),
    String(authorName || '测趣创作者').trim().slice(0, 24) || '测趣创作者',
    String(authorAvatar || '✨').trim().slice(0, 8) || '✨',
    encode(dimensions),
    encode(questions),
    encode(results),
    generationModel,
    rawAiResponse || null
  ]);
}

export async function getQuiz(id) {
  return quizFromRow(await get('SELECT * FROM quizzes WHERE id = ?', [id]));
}

export async function getQuizWithCommunityMeta(id, visitorId = '') {
  const quiz = await getQuiz(id);
  if (!quiz) return null;

  const [stats, reactions, comments, related, visitorSets] = await Promise.all([
    getQuizStats(id),
    getQuizReactions(id, visitorId),
    listQuizComments(id, { sort: 'latest', limit: 30 }),
    getRelatedQuizzes(id, quiz.category, 4, visitorId),
    getVisitorStateSets(visitorId)
  ]);

  return {
    ...quiz,
    likedByMe: visitorSets.likedSet.has(id),
    bookmarkedByMe: visitorSets.bookmarkedSet.has(id),
    stats,
    reactions,
    comments,
    related
  };
}

export async function updateQuizEditable(id, { title, intro, questions, category, tags }) {
  const existing = await getQuiz(id);
  if (!existing) return;
  const resolvedCategory = category ? normalizeCategory(category, title, existing.topic) : existing.category;
  const resolvedTags = tags ? normalizeTags(tags, title, existing.topic, resolvedCategory) : existing.tags;

  await run(`
    UPDATE quizzes
    SET title = ?, intro = ?, questions = ?, category = ?, tags = ?
    WHERE id = ?
  `, [title, intro || '', encode(questions), resolvedCategory, encode(resolvedTags), id]);
}

export async function listPopularQuizzes(limit = 8, visitorId = '') {
  return listCommunityQuizzes({ sort: 'hot', limit, visitorId });
}

export async function listCommunityQuizzes({
  sort = 'hot',
  category = '',
  search = '',
  author = '',
  limit = 18,
  offset = 0,
  visitorId = ''
} = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 18, 1), 60);
  const safeOffset = Math.max(Number(offset) || 0, 0);

  const conditions = [];
  const params = [];

  if (category && category !== '全部' && QUIZ_CATEGORIES.includes(category)) {
    conditions.push('category = ?');
    params.push(category);
  }

  if (search && search.trim()) {
    const pattern = `%${search.trim()}%`;
    conditions.push('(title LIKE ? OR topic LIKE ? OR intro LIKE ? OR tags LIKE ? OR author_name LIKE ?)');
    params.push(pattern, pattern, pattern, pattern, pattern);
  }

  if (author && author.trim()) {
    conditions.push('author_name = ?');
    params.push(author.trim());
  }

  let orderBy = '(play_count * 3 + like_count * 5 + comment_count * 4 + share_count * 3 + is_featured * 20) DESC, created_at DESC';
  if (sort === 'latest') {
    orderBy = 'created_at DESC';
  } else if (sort === 'discussed') {
    orderBy = 'comment_count DESC, play_count DESC, created_at DESC';
  } else if (sort === 'liked') {
    orderBy = 'like_count DESC, play_count DESC, created_at DESC';
  } else if (sort === 'featured') {
    orderBy = 'is_featured DESC, (play_count * 2 + like_count * 4 + comment_count * 3) DESC, created_at DESC';
  } else if (sort === 'plays') {
    orderBy = 'play_count DESC, created_at DESC';
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const [rows, totalRow, visitorSets] = await Promise.all([
    all(`
      SELECT id, title, topic, intro, category, tags, author_name, author_avatar,
             created_at, play_count, like_count, comment_count, share_count, bookmark_count, is_featured
      FROM quizzes
      ${whereClause}
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?
    `, [...params, safeLimit, safeOffset]),
    get(`SELECT COUNT(*) AS total FROM quizzes ${whereClause}`, params),
    getVisitorStateSets(visitorId)
  ]);

  return {
    quizzes: rows.map((row) => hydrateQuizSummary(row, visitorSets.likedSet, visitorSets.bookmarkedSet)),
    total: Number(totalRow?.total || 0)
  };
}

export async function getRelatedQuizzes(quizId, category, limit = 4, visitorId = '') {
  const safeLimit = Math.min(Math.max(Number(limit) || 4, 1), 12);
  const [rows, visitorSets] = await Promise.all([
    all(`
      SELECT id, title, topic, intro, category, tags, author_name, author_avatar,
             created_at, play_count, like_count, comment_count, share_count, bookmark_count, is_featured
      FROM quizzes
      WHERE id != ?
      ORDER BY (CASE WHEN category = ? THEN 1 ELSE 0 END) DESC,
               (play_count * 2 + like_count * 4 + comment_count * 3) DESC,
               created_at DESC
      LIMIT ?
    `, [quizId, category || '性格趣味', safeLimit]),
    getVisitorStateSets(visitorId)
  ]);

  return rows.map((row) => hydrateQuizSummary(row, visitorSets.likedSet, visitorSets.bookmarkedSet));
}

export async function getQuizzesByIds(ids = [], visitorId = '') {
  const cleanIds = [...new Set(ids.map((id) => String(id || '').trim()).filter(Boolean))].slice(0, 40);
  if (!cleanIds.length) return [];
  const placeholders = cleanIds.map(() => '?').join(', ');
  const [rows, visitorSets] = await Promise.all([
    all(`
      SELECT id, title, topic, intro, category, tags, author_name, author_avatar,
             created_at, play_count, like_count, comment_count, share_count, bookmark_count, is_featured
      FROM quizzes
      WHERE id IN (${placeholders})
    `, cleanIds),
    getVisitorStateSets(visitorId)
  ]);
  const map = new Map(rows.map((row) => [row.id, hydrateQuizSummary(row, visitorSets.likedSet, visitorSets.bookmarkedSet)]));
  return cleanIds.map((id) => map.get(id)).filter(Boolean);
}

export async function getVisitorBookmarks(visitorId) {
  if (!visitorId) return [];
  const [rows, visitorSets] = await Promise.all([
    all(`
      SELECT q.id, q.title, q.topic, q.intro, q.category, q.tags, q.author_name, q.author_avatar,
             q.created_at, q.play_count, q.like_count, q.comment_count, q.share_count, q.bookmark_count, q.is_featured
      FROM quiz_bookmarks b
      JOIN quizzes q ON q.id = b.quiz_id
      WHERE b.visitor_id = ?
      ORDER BY b.created_at DESC
      LIMIT 40
    `, [visitorId]),
    getVisitorStateSets(visitorId)
  ]);
  return rows.map((row) => hydrateQuizSummary(row, visitorSets.likedSet, visitorSets.bookmarkedSet));
}

export async function getCommunityOverview() {
  const [agg, categoryRows, recentResults, recentComments, creators] = await Promise.all([
    get(`
      SELECT
        COUNT(*) AS quizCount,
        COALESCE(SUM(play_count), 0) AS totalPlays,
        COALESCE(SUM(like_count), 0) AS totalLikes,
        COALESCE(SUM(comment_count), 0) AS totalComments,
        COALESCE(SUM(share_count), 0) AS totalShares
      FROM quizzes
    `),
    all(`
      SELECT category, COUNT(*) AS count
      FROM quizzes
      GROUP BY category
    `),
    all(`
      SELECT r.id, r.quiz_id, r.type_code, r.visitor_name, r.created_at,
             q.title AS quiz_title, q.results AS quiz_results, q.category AS quiz_category
      FROM quiz_results r
      JOIN quizzes q ON q.id = r.quiz_id
      ORDER BY r.created_at DESC
      LIMIT 10
    `),
    all(`
      SELECT c.id, c.quiz_id, c.author_name, c.author_avatar, c.type_code, c.type_name,
             c.content, c.like_count, c.created_at, q.title AS quiz_title
      FROM quiz_comments c
      JOIN quizzes q ON q.id = c.quiz_id
      ORDER BY c.created_at DESC
      LIMIT 8
    `),
    getTopCreators(6)
  ]);

  const categoryCountMap = new Map(categoryRows.map((row) => [row.category, Number(row.count || 0)]));
  const categories = QUIZ_CATEGORIES.map((name) => ({
    name,
    count: categoryCountMap.get(name) || 0
  }));

  const activity = recentResults.map((row) => {
    const parsedResults = decode(row.quiz_results, []);
    const matched = Array.isArray(parsedResults)
      ? parsedResults.find((item) => item.typeCode === row.type_code)
      : null;
    return {
      type: 'result',
      id: row.id,
      quizId: row.quiz_id,
      quizTitle: row.quiz_title,
      quizCategory: row.quiz_category || '性格趣味',
      visitorName: row.visitor_name || '匿名旅人',
      typeCode: row.type_code,
      resultName: matched?.name || row.type_code,
      resultEmoji: matched?.emoji || '✨',
      createdAt: row.created_at
    };
  });

  const latestComments = recentComments.map((row) => ({
    id: row.id,
    quizId: row.quiz_id,
    quizTitle: row.quiz_title,
    authorName: row.author_name,
    authorAvatar: row.author_avatar || '✨',
    typeCode: row.type_code || '',
    typeName: row.type_name || '',
    content: row.content,
    likeCount: Number(row.like_count || 0),
    createdAt: row.created_at
  }));

  return {
    stats: {
      quizCount: Number(agg?.quizCount || 0),
      totalPlays: Number(agg?.totalPlays || 0),
      totalLikes: Number(agg?.totalLikes || 0),
      totalComments: Number(agg?.totalComments || 0),
      totalShares: Number(agg?.totalShares || 0)
    },
    categories,
    recentActivity: activity,
    latestComments,
    topCreators: creators
  };
}

export async function getTopCreators(limit = 8) {
  const safeLimit = Math.min(Math.max(Number(limit) || 8, 1), 20);
  const rows = await all(`
    SELECT
      author_name AS name,
      MAX(author_avatar) AS avatar,
      COUNT(*) AS quizCount,
      COALESCE(SUM(play_count), 0) AS totalPlays,
      COALESCE(SUM(like_count), 0) AS totalLikes,
      COALESCE(SUM(share_count), 0) AS totalShares
    FROM quizzes
    GROUP BY author_name
    ORDER BY (COALESCE(SUM(play_count), 0) * 2 + COALESCE(SUM(like_count), 0) * 4 + COUNT(*) * 3) DESC
    LIMIT ?
  `, [safeLimit]);

  return rows.map((row) => ({
    name: row.name || '测趣创作者',
    avatar: row.avatar || '✨',
    quizCount: Number(row.quizCount || 0),
    totalPlays: Number(row.totalPlays || 0),
    totalLikes: Number(row.totalLikes || 0),
    totalShares: Number(row.totalShares || 0)
  }));
}

export async function toggleQuizLike(quizId, visitorId) {
  const existing = await get(
    'SELECT id FROM quiz_likes WHERE quiz_id = ? AND visitor_id = ?',
    [quizId, visitorId]
  );

  let liked = false;
  if (existing) {
    await run('DELETE FROM quiz_likes WHERE id = ?', [existing.id]);
    liked = false;
  } else {
    await run(
      'INSERT INTO quiz_likes (id, quiz_id, visitor_id) VALUES (?, ?, ?)',
      [`lk_${nanoid(8)}`, quizId, visitorId]
    );
    liked = true;
  }

  const countRow = await get('SELECT COUNT(*) AS count FROM quiz_likes WHERE quiz_id = ?', [quizId]);
  const likeCount = Number(countRow?.count || 0);
  await run('UPDATE quizzes SET like_count = ? WHERE id = ?', [likeCount, quizId]);

  return { liked, likeCount };
}

export async function toggleQuizBookmark(quizId, visitorId) {
  const existing = await get(
    'SELECT id FROM quiz_bookmarks WHERE quiz_id = ? AND visitor_id = ?',
    [quizId, visitorId]
  );

  let bookmarked = false;
  if (existing) {
    await run('DELETE FROM quiz_bookmarks WHERE id = ?', [existing.id]);
    bookmarked = false;
  } else {
    await run(
      'INSERT INTO quiz_bookmarks (id, quiz_id, visitor_id) VALUES (?, ?, ?)',
      [`bm_${nanoid(8)}`, quizId, visitorId]
    );
    bookmarked = true;
  }

  const countRow = await get('SELECT COUNT(*) AS count FROM quiz_bookmarks WHERE quiz_id = ?', [quizId]);
  const bookmarkCount = Number(countRow?.count || 0);
  await run('UPDATE quizzes SET bookmark_count = ? WHERE id = ?', [bookmarkCount, quizId]);

  return { bookmarked, bookmarkCount };
}

export async function getQuizReactions(quizId, visitorId = '') {
  const [countsRows, mineRows] = await Promise.all([
    all('SELECT reaction, COUNT(*) AS count FROM quiz_reactions WHERE quiz_id = ? GROUP BY reaction', [quizId]),
    visitorId
      ? all('SELECT reaction FROM quiz_reactions WHERE quiz_id = ? AND visitor_id = ?', [quizId, visitorId])
      : Promise.resolve([])
  ]);

  const counts = Object.fromEntries(VALID_REACTIONS.map((key) => [key, 0]));
  for (const row of countsRows) {
    if (Object.prototype.hasOwnProperty.call(counts, row.reaction)) {
      counts[row.reaction] = Number(row.count || 0);
    }
  }

  return {
    counts,
    mine: mineRows.map((row) => row.reaction)
  };
}

export async function toggleQuizReaction(quizId, reaction, visitorId) {
  if (!VALID_REACTIONS.includes(reaction)) {
    throw new AppError(400, '不支持的互动表情类型。');
  }

  const existing = await get(
    'SELECT id FROM quiz_reactions WHERE quiz_id = ? AND reaction = ? AND visitor_id = ?',
    [quizId, reaction, visitorId]
  );

  if (existing) {
    await run('DELETE FROM quiz_reactions WHERE id = ?', [existing.id]);
  } else {
    await run(
      'INSERT INTO quiz_reactions (id, quiz_id, reaction, visitor_id) VALUES (?, ?, ?, ?)',
      [`rx_${nanoid(8)}`, quizId, reaction, visitorId]
    );
  }

  return getQuizReactions(quizId, visitorId);
}

export async function listQuizComments(quizId, { sort = 'latest', typeCode = '', limit = 40 } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 40, 1), 100);
  const conditions = ['quiz_id = ?'];
  const params = [quizId];

  if (typeCode && typeCode.trim()) {
    conditions.push('type_code = ?');
    params.push(typeCode.trim().toUpperCase());
  }

  const orderBy = sort === 'hot' ? 'like_count DESC, created_at DESC' : 'created_at DESC';
  const rows = await all(`
    SELECT id, quiz_id, author_name, author_avatar, type_code, type_name, content, like_count, created_at
    FROM quiz_comments
    WHERE ${conditions.join(' AND ')}
    ORDER BY ${orderBy}
    LIMIT ?
  `, [...params, safeLimit]);

  return rows.map((row) => ({
    id: row.id,
    quizId: row.quiz_id,
    authorName: row.author_name,
    authorAvatar: row.author_avatar || '✨',
    typeCode: row.type_code || '',
    typeName: row.type_name || '',
    content: row.content,
    likeCount: Number(row.like_count || 0),
    createdAt: row.created_at
  }));
}

export async function insertQuizComment({ id, quizId, authorName, authorAvatar, typeCode, typeName, content }) {
  await run(`
    INSERT INTO quiz_comments (id, quiz_id, author_name, author_avatar, type_code, type_name, content)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `, [
    id,
    quizId,
    authorName,
    authorAvatar || '✨',
    typeCode || '',
    typeName || '',
    content
  ]);

  const countRow = await get('SELECT COUNT(*) AS count FROM quiz_comments WHERE quiz_id = ?', [quizId]);
  const commentCount = Number(countRow?.count || 0);
  await run('UPDATE quizzes SET comment_count = ? WHERE id = ?', [commentCount, quizId]);

  return {
    comment: {
      id,
      quizId,
      authorName,
      authorAvatar: authorAvatar || '✨',
      typeCode: typeCode || '',
      typeName: typeName || '',
      content,
      likeCount: 0,
      createdAt: new Date().toISOString().replace('T', ' ').slice(0, 19)
    },
    commentCount
  };
}

export async function likeQuizComment(commentId) {
  const existing = await get('SELECT id, like_count FROM quiz_comments WHERE id = ?', [commentId]);
  if (!existing) {
    throw new AppError(404, '没有找到这条评论。');
  }
  await run('UPDATE quiz_comments SET like_count = like_count + 1 WHERE id = ?', [commentId]);
  return { id: commentId, likeCount: Number(existing.like_count || 0) + 1 };
}

export async function recordQuizShare({ id, quizId, resultId = '', channel = 'link' }) {
  await run(
    'INSERT INTO quiz_shares (id, quiz_id, result_id, channel) VALUES (?, ?, ?, ?)',
    [id, quizId, resultId || '', String(channel || 'link').slice(0, 32)]
  );
  await run('UPDATE quizzes SET share_count = share_count + 1 WHERE id = ?', [quizId]);
  const row = await get('SELECT share_count FROM quizzes WHERE id = ?', [quizId]);
  return { shareCount: Number(row?.share_count || 0) };
}

export async function incrementPlayCount(quizId) {
  await run('UPDATE quizzes SET play_count = play_count + 1 WHERE id = ?', [quizId]);
}

export async function insertResult({ id, quizId, answers, scores, typeCode, visitorName = '匿名旅人', visitorId = '' }) {
  await run(`
    INSERT INTO quiz_results (id, quiz_id, answers, scores, type_code, visitor_name, visitor_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `, [
    id,
    quizId,
    encode(answers),
    encode(scores),
    typeCode,
    String(visitorName || '匿名旅人').trim().slice(0, 24) || '匿名旅人',
    String(visitorId || '').trim().slice(0, 40)
  ]);
}

export async function getResult(resultId, visitorId = '') {
  const row = await get(`
    SELECT
      r.id,
      r.quiz_id,
      r.answers,
      r.scores,
      r.type_code,
      r.visitor_name,
      r.visitor_id,
      r.created_at,
      q.title,
      q.topic,
      q.intro,
      q.category,
      q.tags,
      q.author_name,
      q.author_avatar,
      q.play_count,
      q.like_count,
      q.comment_count,
      q.share_count,
      q.bookmark_count,
      q.dimensions,
      q.questions,
      q.results,
      q.generation_model
    FROM quiz_results r
    JOIN quizzes q ON q.id = r.quiz_id
    WHERE r.id = ?
  `, [resultId]);

  if (!row) return null;

  const quizResults = decode(row.results, []);
  const selectedResult = quizResults.find((item) => item.typeCode === row.type_code) || null;
  const category = normalizeCategory(row.category, row.title, row.topic);
  const parsedTags = decode(row.tags, []);
  const tags = Array.isArray(parsedTags) && parsedTags.length > 0
    ? parsedTags
    : inferTags(row.title, row.topic, category);

  const [visitorSets, reactions, related] = await Promise.all([
    getVisitorStateSets(visitorId),
    getQuizReactions(row.quiz_id, visitorId),
    getRelatedQuizzes(row.quiz_id, category, 4, visitorId)
  ]);

  return {
    id: row.id,
    quizId: row.quiz_id,
    typeCode: row.type_code,
    visitorName: row.visitor_name || '匿名旅人',
    visitorId: row.visitor_id || '',
    answers: decode(row.answers, []),
    scores: decode(row.scores, {}),
    createdAt: row.created_at,
    result: selectedResult,
    reactions,
    related,
    quiz: {
      id: row.quiz_id,
      title: row.title,
      topic: row.topic,
      intro: row.intro || '',
      category,
      tags,
      authorName: row.author_name || '测趣创作者',
      authorAvatar: row.author_avatar || '✨',
      playCount: Number(row.play_count || 0),
      likeCount: Number(row.like_count || 0),
      commentCount: Number(row.comment_count || 0),
      shareCount: Number(row.share_count || 0),
      bookmarkCount: Number(row.bookmark_count || 0),
      likedByMe: visitorSets.likedSet.has(row.quiz_id),
      bookmarkedByMe: visitorSets.bookmarkedSet.has(row.quiz_id),
      dimensions: decode(row.dimensions, []),
      questions: decode(row.questions, []),
      results: quizResults,
      generationModel: row.generation_model
    }
  };
}

export async function getQuizStats(quizId) {
  const [totalRow, distribution] = await Promise.all([
    get('SELECT COUNT(*) AS total FROM quiz_results WHERE quiz_id = ?', [quizId]),
    all(`
      SELECT type_code AS typeCode, COUNT(*) AS count
      FROM quiz_results
      WHERE quiz_id = ?
      GROUP BY type_code
      ORDER BY count DESC, type_code ASC
    `, [quizId])
  ]);

  const total = Number(totalRow?.total || 0);
  return {
    total,
    distribution: distribution.map((row) => ({
      typeCode: row.typeCode,
      count: Number(row.count || 0),
      percentage: total ? Math.round((Number(row.count || 0) / total) * 100) : 0
    }))
  };
}
