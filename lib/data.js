// Общая логика: какие курсы и пункты назначены сотруднику, что открыто, что просрочено.

export const STATUS = {
  locked: { label: "Закрыт", tone: "muted" },
  new: { label: "Не начат", tone: "muted" },
  in_progress: { label: "В процессе", tone: "info" },
  submitted: { label: "На проверке", tone: "warn" },
  rework: { label: "На доработке", tone: "bad" },
  retake: { label: "На переизучении", tone: "bad" },
  accepted: { label: "Принят", tone: "good" },
};

export function today() {
  // Казахстан: UTC+5
  const d = new Date(Date.now() + 5 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

export function fmtDate(d) {
  if (!d) return "";
  const s = typeof d === "string" ? d.slice(0, 10) : isoDate(d);
  const [y, m, dd] = s.split("-");
  return `${dd}.${m}.${y}`;
}

export function isoDate(d) {
  if (!d) return null;
  if (typeof d === "string") return d.slice(0, 10);
  // postgres "date" приходит как Date в UTC-полночь
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  // Дата из timestamptz: берём по времени Казахстана
  if (d.getUTCHours() !== 0 || d.getUTCMinutes() !== 0) {
    return new Date(d.getTime() + 5 * 3600 * 1000).toISOString().slice(0, 10);
  }
  return `${y}-${m}-${dd}`;
}

export function fmtDateTime(d) {
  if (!d) return "";
  const t = new Date(new Date(d).getTime() + 5 * 3600 * 1000).toISOString();
  return `${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(0, 4)} ${t.slice(11, 16)}`;
}

export async function loadWorld(sql, userId = null) {
  const onlyUser = userId != null;
  const [users, groups, userGroups, courses, courseGroups, userCourses, lessons, progress] =
    await Promise.all([
      onlyUser
        ? sql`select id, name, email, position, role, active, created_at from users where id = ${userId}`
        : sql`select id, name, email, position, role, active, created_at from users order by name`,
      sql`select * from groups order by position, id`,
      onlyUser
        ? sql`select * from user_groups where user_id = ${userId}`
        : sql`select * from user_groups`,
      sql`select * from courses order by position, id`,
      sql`select * from course_groups`,
      onlyUser
        ? sql`select * from user_courses where user_id = ${userId}`
        : sql`select * from user_courses`,
      sql`select id, course_id, position, title, source from lessons order by position, id`,
      onlyUser
        ? sql`select user_id, lesson_id, status, test_passed, test_attempts, submitted_at, reviewed_at, due_date, cycle, started_at from progress where user_id = ${userId}`
        : sql`select user_id, lesson_id, status, test_passed, test_attempts, submitted_at, reviewed_at, due_date, cycle, started_at from progress`,
    ]);
  return { users, groups, userGroups, courses, courseGroups, userCourses, lessons, progress };
}

export function indexWorld(w) {
  if (w._idx) return w._idx;
  const lessonsByCourse = new Map();
  for (const l of w.lessons) {
    if (!lessonsByCourse.has(l.course_id)) lessonsByCourse.set(l.course_id, []);
    lessonsByCourse.get(l.course_id).push(l);
  }
  const groupsByUser = new Map();
  for (const ug of w.userGroups) {
    if (!groupsByUser.has(ug.user_id)) groupsByUser.set(ug.user_id, []);
    groupsByUser.get(ug.user_id).push(ug.group_id);
  }
  const cgByGroup = new Map();
  for (const cg of w.courseGroups) {
    if (!cgByGroup.has(cg.group_id)) cgByGroup.set(cg.group_id, []);
    cgByGroup.get(cg.group_id).push(cg);
  }
  const ucByUser = new Map();
  for (const uc of w.userCourses) {
    if (!ucByUser.has(uc.user_id)) ucByUser.set(uc.user_id, []);
    ucByUser.get(uc.user_id).push(uc);
  }
  const prog = new Map();
  for (const p of w.progress) prog.set(`${p.user_id}:${p.lesson_id}`, p);
  const groupById = new Map(w.groups.map((g) => [g.id, g]));
  w._idx = { lessonsByCourse, groupsByUser, cgByGroup, ucByUser, prog, groupById };
  return w._idx;
}

export function buildTrack(w, userId) {
  const idx = indexWorld(w);
  const t = today();
  const assigned = new Map(); // course_id -> deadline (iso or null)
  for (const gid of idx.groupsByUser.get(userId) || []) {
    for (const cg of idx.cgByGroup.get(gid) || []) {
      const d = isoDate(cg.deadline);
      if (!assigned.has(cg.course_id)) assigned.set(cg.course_id, d);
      else {
        const prev = assigned.get(cg.course_id);
        if (d && (!prev || d < prev)) assigned.set(cg.course_id, d);
      }
    }
  }
  for (const uc of idx.ucByUser.get(userId) || []) {
    assigned.set(uc.course_id, isoDate(uc.deadline) || assigned.get(uc.course_id) || null);
  }

  const courses = [];
  let blocked = false;
  const totals = { total: 0, done: 0, accepted: 0, submitted: 0, rework: 0, retake: 0 };
  let overdue = false;
  const attention = [];
  for (const c of w.courses) {
    if (!c.active || !assigned.has(c.id)) continue;
    const deadline = assigned.get(c.id);
    const lessons = [];
    const counts = { total: 0, done: 0, accepted: 0 };
    for (const l of idx.lessonsByCourse.get(c.id) || []) {
      const p = idx.prog.get(`${userId}:${l.id}`) || null;
      const st = p ? p.status : "new";
      const done = st === "submitted" || st === "accepted";
      const urgent = st === "rework" || st === "retake";
      const unlocked = !blocked || urgent || done;
      const state = unlocked ? st : "locked";
      const due = p?.due_date ? isoDate(p.due_date) : null;
      const lessonOverdue = urgent && due && due < t;
      if (lessonOverdue) overdue = true;
      if (urgent) attention.push({ lesson: l, course: c, prog: p, due, overdue: lessonOverdue });
      lessons.push({ lesson: l, prog: p, state, unlocked, done, due, overdue: lessonOverdue });
      counts.total++;
      totals.total++;
      if (done) {
        counts.done++;
        totals.done++;
      }
      if (st === "accepted") {
        counts.accepted++;
        totals.accepted++;
      }
      if (st === "submitted") totals.submitted++;
      if (st === "rework") totals.rework++;
      if (st === "retake") totals.retake++;
      if (!done) blocked = true;
    }
    const courseOverdue = Boolean(deadline && deadline < t && counts.done < counts.total);
    if (courseOverdue) overdue = true;
    courses.push({ course: c, deadline, lessons, counts, overdue: courseOverdue });
  }
  const next = courses.flatMap((c) => c.lessons).find((x) => x.unlocked && !x.done) || null;
  const pct = totals.total ? Math.round((totals.accepted / totals.total) * 100) : 0;
  const pctDone = totals.total ? Math.round((totals.done / totals.total) * 100) : 0;
  return { courses, totals, overdue, attention, next, pct, pctDone };
}

export function userGroupNames(w, userId) {
  const idx = indexWorld(w);
  return (idx.groupsByUser.get(userId) || [])
    .map((gid) => idx.groupById.get(gid)?.name)
    .filter(Boolean);
}
