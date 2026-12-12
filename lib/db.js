import postgres from "postgres";

// Vercel + Neon даёт DATABASE_URL, Vercel + Supabase — POSTGRES_URL (через пулер).
function findUrl() {
  const e = process.env;
  if (e.DATABASE_URL) return e.DATABASE_URL;
  if (e.POSTGRES_URL) return e.POSTGRES_URL;
  // Если при подключении задали префикс (например STORAGE_POSTGRES_URL)
  const k = Object.keys(e).find((x) => x.endsWith("_POSTGRES_URL") || x.endsWith("_DATABASE_URL"));
  return k ? e[k] : e.POSTGRES_URL_NON_POOLING;
}
const rawUrl = findUrl();

// Убираем параметры вроде ?sslmode=require&supa=base-pooler.x — SSL задаём сами ниже.
function cleanUrl(u) {
  if (!u) return u;
  const i = u.indexOf("?");
  return i >= 0 ? u.slice(0, i) : u;
}
const url = cleanUrl(rawUrl);

let _sql = null;
export function hasDb() {
  return Boolean(url);
}

export function db() {
  if (!url) throw new Error("NO_DB");
  if (!_sql) {
    const local = /localhost|127\.0\.0\.1|\/tmp/.test(url);
    _sql = postgres(url, {
      ssl: local ? false : "require",
      max: 5,
      idle_timeout: 20,
      prepare: false,
      onnotice: () => {},
    });
  }
  return _sql;
}

const SCHEMA = `
create table if not exists users (
  id serial primary key,
  email text unique not null,
  name text not null,
  position text default '',
  password_hash text not null,
  role text not null default 'employee',
  review_course_ids int[] default null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists sessions (
  token text primary key,
  user_id int not null references users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists groups (
  id serial primary key,
  code text unique not null,
  name text not null,
  position int not null default 0
);
create table if not exists user_groups (
  user_id int not null references users(id) on delete cascade,
  group_id int not null references groups(id) on delete cascade,
  primary key (user_id, group_id)
);
create table if not exists courses (
  id serial primary key,
  title text not null,
  description text default '',
  position int not null default 0,
  active boolean not null default true
);
create table if not exists course_groups (
  course_id int not null references courses(id) on delete cascade,
  group_id int not null references groups(id) on delete cascade,
  deadline date,
  primary key (course_id, group_id)
);
create table if not exists user_courses (
  user_id int not null references users(id) on delete cascade,
  course_id int not null references courses(id) on delete cascade,
  deadline date,
  primary key (user_id, course_id)
);
create table if not exists lessons (
  id serial primary key,
  course_id int not null references courses(id) on delete cascade,
  position int not null default 0,
  title text not null,
  source text default '',
  goal text default '',
  body text default '',
  video_url text default '',
  image_url text default '',
  attachment_url text default '',
  practice text default '',
  practice_file boolean not null default false
);
create table if not exists questions (
  id serial primary key,
  lesson_id int not null references lessons(id) on delete cascade,
  kind text not null,
  text text not null,
  options jsonb not null default '[]',
  explanation text default '',
  position int not null default 0
);
create table if not exists progress (
  user_id int not null references users(id) on delete cascade,
  lesson_id int not null references lessons(id) on delete cascade,
  status text not null default 'in_progress',
  test_passed boolean not null default false,
  test_attempts int not null default 0,
  answers jsonb not null default '{}',
  practice_text text default '',
  practice_file_url text default '',
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by int references users(id) on delete set null,
  review_comment text default '',
  due_date date,
  cycle int not null default 1,
  primary key (user_id, lesson_id)
);
create table if not exists test_attempts (
  id serial primary key,
  user_id int not null references users(id) on delete cascade,
  lesson_id int not null references lessons(id) on delete cascade,
  correct int not null,
  total int not null,
  created_at timestamptz not null default now()
);
create table if not exists returns (
  id serial primary key,
  user_id int not null references users(id) on delete cascade,
  lesson_id int not null references lessons(id) on delete cascade,
  created_by int references users(id) on delete set null,
  kind text not null default 'retake',
  comment text default '',
  due_date date,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create table if not exists history (
  id serial primary key,
  user_id int not null references users(id) on delete cascade,
  lesson_id int references lessons(id) on delete cascade,
  event text not null,
  detail text default '',
  actor_id int references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists progress_lesson_idx on progress(lesson_id);
create index if not exists returns_user_idx on returns(user_id);
create index if not exists history_user_idx on history(user_id);
`;

let schemaPromise = null;
export function ensureSchema() {
  if (!schemaPromise) {
    schemaPromise = db()
      .unsafe(SCHEMA)
      .catch((e) => {
        schemaPromise = null;
        throw e;
      });
  }
  return schemaPromise;
}

export async function q() {
  await ensureSchema();
  return db();
}
