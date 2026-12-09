PRAGMA foreign_keys = ON;

-- Extend quizzes with community metadata
ALTER TABLE quizzes ADD COLUMN category TEXT NOT NULL DEFAULT '性格趣味';
ALTER TABLE quizzes ADD COLUMN tags TEXT NOT NULL DEFAULT '[]';
ALTER TABLE quizzes ADD COLUMN author_name TEXT NOT NULL DEFAULT '测趣创作者';
ALTER TABLE quizzes ADD COLUMN author_avatar TEXT NOT NULL DEFAULT '✨';
ALTER TABLE quizzes ADD COLUMN like_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE quizzes ADD COLUMN comment_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE quizzes ADD COLUMN share_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE quizzes ADD COLUMN bookmark_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE quizzes ADD COLUMN is_featured INTEGER NOT NULL DEFAULT 0;

-- Extend quiz_results with optional visitor profile for friend PK and live activity
ALTER TABLE quiz_results ADD COLUMN visitor_name TEXT NOT NULL DEFAULT '匿名旅人';
ALTER TABLE quiz_results ADD COLUMN visitor_id TEXT DEFAULT '';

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

CREATE INDEX IF NOT EXISTS idx_quiz_comments_quiz_id ON quiz_comments(quiz_id);
CREATE INDEX IF NOT EXISTS idx_quiz_comments_created_at ON quiz_comments(created_at);
CREATE INDEX IF NOT EXISTS idx_quiz_likes_quiz_id ON quiz_likes(quiz_id);
CREATE INDEX IF NOT EXISTS idx_quiz_bookmarks_visitor_id ON quiz_bookmarks(visitor_id);
CREATE INDEX IF NOT EXISTS idx_quiz_reactions_quiz_id ON quiz_reactions(quiz_id);
CREATE INDEX IF NOT EXISTS idx_quiz_shares_quiz_id ON quiz_shares(quiz_id);
CREATE INDEX IF NOT EXISTS idx_quizzes_category ON quizzes(category);
CREATE INDEX IF NOT EXISTS idx_quizzes_like_count ON quizzes(like_count);
