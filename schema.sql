-- 课题组文献协作库 · 版本 1（function_backend 专用，固定私有访问策略）
-- 认证三表沿用密码实验室体例；业务六表：papers/collections/shares/notes/comments/attachments。

CREATE TABLE app.users (
  id uuid PRIMARY KEY,
  username text NOT NULL UNIQUE,
  display_name text NOT NULL,
  role text NOT NULL DEFAULT 'member',
  password_salt text NOT NULL,
  password_hash text NOT NULL,
  password_iterations integer NOT NULL,
  must_change_password boolean NOT NULL DEFAULT true,
  is_demo boolean NOT NULL DEFAULT false,
  disabled_at timestamptz,
  created_at timestamptz NOT NULL
);

CREATE TABLE app.sessions (
  token_digest text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app.users (id),
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);

CREATE TABLE app.auth_limiter (
  key text PRIMARY KEY,
  window_started_at timestamptz NOT NULL,
  attempt_count integer NOT NULL
);

CREATE TABLE app.papers (
  id uuid PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  doi text,
  title text NOT NULL,
  title_en text,
  authors text,
  year integer,
  venue text,
  category text NOT NULL,
  tags text NOT NULL DEFAULT '',
  topics text NOT NULL DEFAULT '',
  metrics text,
  fit text NOT NULL DEFAULT '',
  coverage text NOT NULL DEFAULT '',
  owner_id uuid,
  hidden boolean NOT NULL DEFAULT false,
  visibility text NOT NULL DEFAULT 'group',
  created_at timestamptz NOT NULL
);
CREATE INDEX papers_category_idx ON app.papers (category);

CREATE TABLE app.collections (
  user_id uuid NOT NULL REFERENCES app.users (id),
  paper_id uuid NOT NULL REFERENCES app.papers (id),
  read_status text NOT NULL DEFAULT 'unread',
  created_at timestamptz NOT NULL,
  PRIMARY KEY (user_id, paper_id)
);

CREATE TABLE app.shares (
  id uuid PRIMARY KEY,
  paper_id uuid NOT NULL REFERENCES app.papers (id),
  shared_by uuid NOT NULL REFERENCES app.users (id),
  source text NOT NULL DEFAULT 'manual',
  reason text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL,
  published_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid
);
CREATE INDEX shares_status_idx ON app.shares (status, created_at);
CREATE INDEX shares_paper_idx ON app.shares (paper_id, status);

CREATE TABLE app.notes (
  id uuid PRIMARY KEY,
  paper_id uuid NOT NULL REFERENCES app.papers (id),
  owner_id uuid NOT NULL REFERENCES app.users (id),
  visibility text NOT NULL DEFAULT 'private',
  body text NOT NULL,
  anchor text,
  color text NOT NULL DEFAULT 'amber',
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  deleted_at timestamptz
);
CREATE INDEX notes_paper_idx ON app.notes (paper_id, visibility);
CREATE INDEX notes_owner_idx ON app.notes (owner_id, created_at);

CREATE TABLE app.comments (
  id uuid PRIMARY KEY,
  share_id uuid NOT NULL REFERENCES app.shares (id),
  author_id uuid NOT NULL REFERENCES app.users (id),
  body text NOT NULL,
  created_at timestamptz NOT NULL,
  deleted_at timestamptz
);
CREATE INDEX comments_share_idx ON app.comments (share_id, created_at);

CREATE TABLE app.attachments (
  id uuid PRIMARY KEY,
  paper_id uuid NOT NULL REFERENCES app.papers (id),
  owner_id uuid NOT NULL REFERENCES app.users (id),
  visibility text NOT NULL DEFAULT 'group',
  kind text NOT NULL,
  object_path text NOT NULL UNIQUE,
  filename text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL
);
CREATE INDEX attachments_paper_idx ON app.attachments (paper_id, kind, status);

-- 组员投稿：成员提交自己的文献与精读诉求，管理员排入「精读队列」并交 AI 产出精读稿。
-- 状态：pending 待精读 / reading 精读中 / done 已上架 / returned 已退回 / withdrawn 已撤回。
CREATE TABLE app.submissions (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES app.users (id),
  title text NOT NULL,
  title_en text NOT NULL DEFAULT '',
  authors text NOT NULL DEFAULT '',
  year integer,
  venue text NOT NULL DEFAULT '',
  doi text NOT NULL DEFAULT '',
  link text NOT NULL DEFAULT '',
  category text NOT NULL,
  reason text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending',
  admin_note text NOT NULL DEFAULT '',
  paper_id uuid,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);
CREATE INDEX submissions_status_idx ON app.submissions (status, created_at);
CREATE INDEX submissions_owner_idx ON app.submissions (owner_id, created_at);
-- 成员自定义标签（只影响本人筛选与展示，不改公共元数据）。
CREATE TABLE app.paper_tags (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app.users (id),
  paper_id uuid NOT NULL REFERENCES app.papers (id),
  tag text NOT NULL,
  created_at timestamptz NOT NULL,
  deleted_at timestamptz
);
CREATE INDEX paper_tags_user_idx ON app.paper_tags (user_id, paper_id);

-- 成员上传的精读 HTML（正文直接存库，避免依赖存储上传通道）。
CREATE TABLE app.paper_docs (
  id uuid PRIMARY KEY,
  paper_id uuid NOT NULL REFERENCES app.papers (id),
  kind text NOT NULL,
  html text NOT NULL,
  filename text NOT NULL,
  created_at timestamptz NOT NULL
);
CREATE UNIQUE INDEX paper_docs_paper_kind_idx ON app.paper_docs (paper_id, kind);

-- 组员 AI 上传密钥：只允许投递私人精读与回读自己的上传，不能推荐或管理。
CREATE TABLE app.api_keys (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app.users (id),
  key_hash text NOT NULL UNIQUE,
  label text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL,
  last_used_at timestamptz,
  revoked_at timestamptz
);
