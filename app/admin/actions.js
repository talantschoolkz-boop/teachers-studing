"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { q } from "@/lib/db";
import { requireUser, can, hashPassword, randomPassword, ROLES } from "@/lib/auth";
import { uploadFile } from "@/lib/upload";
import { loadWorld, buildTrack } from "@/lib/data";

const ids = (fd, name) => fd.getAll(name).map(Number).filter(Boolean);
const str = (fd, name) => String(fd.get(name) || "").trim();
const dateOrNull = (v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

// ───────── Сотрудники ─────────

export async function createUser(prev, fd) {
  await requireUser(can.manage);
  const sql = await q();
  const name = str(fd, "name");
  const email = str(fd, "email").toLowerCase();
  const position = str(fd, "position");
  const role = ROLES[str(fd, "role")] ? str(fd, "role") : "employee";
  const password = str(fd, "password") || randomPassword();
  if (!name || !email.includes("@")) return { error: "Укажите ФИО и email" };
  const [ex] = await sql`select id from users where lower(email) = ${email}`;
  if (ex) return { error: "Сотрудник с таким email уже есть" };
  const [u] = await sql`insert into users (email, name, position, password_hash, role)
    values (${email}, ${name}, ${position}, ${await hashPassword(password)}, ${role}) returning id`;
  for (const g of ids(fd, "groups")) await sql`insert into user_groups values (${u.id}, ${g}) on conflict do nothing`;
  revalidatePath("/admin/people");
  return { ok: `Сотрудник добавлен. Логин: ${email} · пароль: ${password}` };
}

export async function bulkCreate(prev, fd) {
  await requireUser(can.manage);
  const sql = await q();
  const groups = ids(fd, "groups");
  const lines = str(fd, "list").split("\n").map((l) => l.trim()).filter(Boolean);
  const created = [];
  const errors = [];
  for (const line of lines) {
    const parts = line.split(/[;\t]/).map((s) => s.trim());
    const [name, emailRaw, position = ""] = parts;
    const email = (emailRaw || "").toLowerCase();
    if (!name || !email.includes("@")) {
      errors.push(`Не понял строку: «${line}»`);
      continue;
    }
    const [ex] = await sql`select id from users where lower(email) = ${email}`;
    if (ex) {
      errors.push(`${email} уже есть — пропущен`);
      continue;
    }
    const password = randomPassword();
    const [u] = await sql`insert into users (email, name, position, password_hash)
      values (${email}, ${name}, ${position}, ${await hashPassword(password)}) returning id`;
    for (const g of groups) await sql`insert into user_groups values (${u.id}, ${g}) on conflict do nothing`;
    created.push({ name, email, password });
  }
  revalidatePath("/admin/people");
  return { created, errors };
}

export async function updateUser(prev, fd) {
  const me = await requireUser(can.manage);
  const sql = await q();
  const id = Number(fd.get("id"));
  const name = str(fd, "name");
  const email = str(fd, "email").toLowerCase();
  const position = str(fd, "position");
  let role = ROLES[str(fd, "role")] ? str(fd, "role") : "employee";
  const active = fd.get("active") === "on";
  if (id === me.id) role = "admin";
  if (!name || !email.includes("@")) return { error: "Укажите ФИО и email" };
  const [ex] = await sql`select id from users where lower(email) = ${email} and id <> ${id}`;
  if (ex) return { error: "Этот email уже занят" };
  const scope = ids(fd, "review_courses");
  await sql`update users set name = ${name}, email = ${email}, position = ${position}, role = ${role},
    active = ${id === me.id ? true : active}, review_course_ids = ${scope.length ? scope : null} where id = ${id}`;
  await sql`delete from user_groups where user_id = ${id}`;
  for (const g of ids(fd, "groups")) await sql`insert into user_groups values (${id}, ${g}) on conflict do nothing`;
  if (!active) await sql`delete from sessions where user_id = ${id}`;
  revalidatePath(`/admin/people/${id}`);
  return { ok: "Сохранено" };
}

export async function resetPassword(prev, fd) {
  await requireUser(can.manage);
  const sql = await q();
  const id = Number(fd.get("id"));
  const password = randomPassword();
  await sql`update users set password_hash = ${await hashPassword(password)} where id = ${id}`;
  await sql`delete from sessions where user_id = ${id}`;
  return { ok: `Новый пароль: ${password} — передайте его сотруднику` };
}

export async function assignCourse(fd) {
  await requireUser(can.manage);
  const sql = await q();
  const userId = Number(fd.get("user_id"));
  const courseId = Number(fd.get("course_id"));
  const deadline = dateOrNull(str(fd, "deadline"));
  if (courseId) {
    await sql`insert into user_courses (user_id, course_id, deadline) values (${userId}, ${courseId}, ${deadline})
      on conflict (user_id, course_id) do update set deadline = excluded.deadline`;
  }
  revalidatePath(`/admin/people/${userId}`);
}

export async function unassignCourse(fd) {
  await requireUser(can.manage);
  const sql = await q();
  const userId = Number(fd.get("user_id"));
  await sql`delete from user_courses where user_id = ${userId} and course_id = ${Number(fd.get("course_id"))}`;
  revalidatePath(`/admin/people/${userId}`);
}

export async function returnToLesson(prev, fd) {
  const me = await requireUser(can.returnToLesson);
  const sql = await q();
  const userId = Number(fd.get("user_id"));
  const lessonId = Number(fd.get("lesson_id"));
  const comment = str(fd, "comment");
  const due = dateOrNull(str(fd, "due_date"));
  if (!lessonId) return { error: "Выберите пункт правил" };
  if (comment.length < 5) return { error: "Опишите, что именно нарушено — сотрудник увидит этот комментарий" };
  const w = await loadWorld(sql, userId);
  const tr = buildTrack(w, userId);
  if (!tr.courses.some((c) => c.lessons.some((x) => x.lesson.id === lessonId))) {
    const [l] = await sql`select course_id from lessons where id = ${lessonId}`;
    await sql`insert into user_courses (user_id, course_id) values (${userId}, ${l.course_id}) on conflict do nothing`;
  }
  const [old] = await sql`select * from progress where user_id = ${userId} and lesson_id = ${lessonId}`;
  if (old && (old.answers && Object.keys(old.answers).length || old.practice_text)) {
    await sql`insert into history (user_id, lesson_id, event, detail, actor_id)
      values (${userId}, ${lessonId}, 'archived', ${JSON.stringify({ answers: old.answers, practice_text: old.practice_text, practice_file_url: old.practice_file_url })}, ${me.id})`;
  }
  await sql`
    insert into progress (user_id, lesson_id, status, due_date, cycle)
    values (${userId}, ${lessonId}, 'retake', ${due}, 2)
    on conflict (user_id, lesson_id) do update set
      status = 'retake', test_passed = false, answers = '{}', practice_text = '', practice_file_url = '',
      submitted_at = null, reviewed_at = null, review_comment = '', due_date = ${due}, cycle = progress.cycle + 1`;
  await sql`insert into returns (user_id, lesson_id, created_by, kind, comment, due_date) values (${userId}, ${lessonId}, ${me.id}, 'retake', ${comment}, ${due})`;
  await sql`insert into history (user_id, lesson_id, event, detail, actor_id) values (${userId}, ${lessonId}, 'retake', ${comment}, ${me.id})`;
  revalidatePath(`/admin/people/${userId}`);
  return { ok: "Сотрудник возвращён на переизучение пункта. Он увидит это первым при входе." };
}

// ───────── Программа обучения ─────────

export async function createGroup(fd) {
  await requireUser(can.manage);
  const sql = await q();
  const name = str(fd, "name");
  if (name) {
    await sql`insert into groups (code, name, position) values (${"g" + Date.now()}, ${name}, 100)`;
  }
  revalidatePath("/admin/content");
}

export async function renameGroup(fd) {
  await requireUser(can.manage);
  const sql = await q();
  const name = str(fd, "name");
  if (name) await sql`update groups set name = ${name} where id = ${Number(fd.get("id"))}`;
  revalidatePath("/admin/content");
}

export async function createCourse(fd) {
  await requireUser(can.manage);
  const sql = await q();
  const title = str(fd, "title");
  if (!title) return;
  const [{ m }] = await sql`select coalesce(max(position), 0) + 10 as m from courses`;
  const [c] = await sql`insert into courses (title, description, position) values (${title}, '', ${m}) returning id`;
  redirect(`/admin/content/${c.id}`);
}

export async function updateCourse(prev, fd) {
  await requireUser(can.manage);
  const sql = await q();
  const id = Number(fd.get("id"));
  const title = str(fd, "title");
  if (!title) return { error: "Название обязательно" };
  await sql`update courses set title = ${title}, description = ${str(fd, "description")}, active = ${fd.get("active") === "on"} where id = ${id}`;
  // Группы и сроки
  const groups = await sql`select id from groups`;
  await sql`delete from course_groups where course_id = ${id}`;
  for (const g of groups) {
    if (fd.get(`g_${g.id}`) === "on") {
      await sql`insert into course_groups (course_id, group_id, deadline) values (${id}, ${g.id}, ${dateOrNull(str(fd, `d_${g.id}`))})`;
    }
  }
  revalidatePath(`/admin/content/${id}`);
  revalidatePath("/admin/content");
  return { ok: "Сохранено" };
}

export async function moveCourse(fd) {
  await requireUser(can.manage);
  const sql = await q();
  await swap(sql, "courses", Number(fd.get("id")), str(fd, "dir"));
  revalidatePath("/admin/content");
}

export async function deleteCourse(fd) {
  await requireUser(can.manage);
  const sql = await q();
  await sql`delete from courses where id = ${Number(fd.get("id"))}`;
  redirect("/admin/content");
}

async function swap(sql, table, id, dir) {
  const t = sql(table);
  const [cur] = await sql`select * from ${t} where id = ${id}`;
  if (!cur) return;
  const scope = table === "lessons" ? sql`and course_id = ${cur.course_id}` : sql``;
  const [other] =
    dir === "up"
      ? await sql`select * from ${t} where (position < ${cur.position} or (position = ${cur.position} and id < ${cur.id})) ${scope} order by position desc, id desc limit 1`
      : await sql`select * from ${t} where (position > ${cur.position} or (position = ${cur.position} and id > ${cur.id})) ${scope} order by position, id limit 1`;
  if (!other) return;
  let a = cur.position, b = other.position;
  if (a === b) b = dir === "up" ? a - 1 : a + 1;
  await sql`update ${t} set position = ${b} where id = ${cur.id}`;
  await sql`update ${t} set position = ${a} where id = ${other.id}`;
}

export async function createLesson(fd) {
  await requireUser(can.manage);
  const sql = await q();
  const courseId = Number(fd.get("course_id"));
  const title = str(fd, "title");
  if (!title) return;
  const [{ m }] = await sql`select coalesce(max(position), 0) + 10 as m from lessons where course_id = ${courseId}`;
  const [l] = await sql`insert into lessons (course_id, title, position) values (${courseId}, ${title}, ${m}) returning id`;
  redirect(`/admin/lesson/${l.id}`);
}

export async function moveLesson(fd) {
  await requireUser(can.manage);
  const sql = await q();
  await swap(sql, "lessons", Number(fd.get("id")), str(fd, "dir"));
  revalidatePath(`/admin/content/${Number(fd.get("course_id"))}`);
}

export async function deleteLesson(fd) {
  await requireUser(can.manage);
  const sql = await q();
  const [l] = await sql`delete from lessons where id = ${Number(fd.get("id"))} returning course_id`;
  redirect(`/admin/content/${l?.course_id || ""}`);
}

export async function updateLesson(prev, fd) {
  await requireUser(can.manage);
  const sql = await q();
  const id = Number(fd.get("id"));
  const title = str(fd, "title");
  if (!title) return { error: "Название обязательно" };
  let image = str(fd, "image_url");
  let attach = str(fd, "attachment_url");
  try {
    const img = await uploadFile(fd.get("image_file"), `lessons/${id}`);
    if (img) image = img;
    const att = await uploadFile(fd.get("attachment_file"), `lessons/${id}`);
    if (att) attach = att;
  } catch (e) {
    return { error: e.message };
  }
  await sql`update lessons set title = ${title}, source = ${str(fd, "source")}, goal = ${str(fd, "goal")},
    body = ${String(fd.get("body") || "")}, video_url = ${str(fd, "video_url")}, image_url = ${image},
    attachment_url = ${attach}, practice = ${str(fd, "practice")}, practice_file = ${fd.get("practice_file") === "on"}
    where id = ${id}`;
  revalidatePath(`/admin/lesson/${id}`);
  return { ok: "Сохранено" };
}

function parseOptions(text) {
  return String(text || "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => ({ text: s.replace(/^\*\s*/, ""), correct: s.startsWith("*") }));
}

export async function saveQuestion(prev, fd) {
  await requireUser(can.manage);
  const sql = await q();
  const id = Number(fd.get("id")) || null;
  const lessonId = Number(fd.get("lesson_id"));
  const text = str(fd, "text");
  let kind = str(fd, "kind") === "open" ? "open" : "test";
  if (!text) return { error: "Введите текст вопроса" };
  let options = [];
  if (kind === "test") {
    options = parseOptions(fd.get("options"));
    const nCorrect = options.filter((o) => o.correct).length;
    if (options.length < 2) return { error: "Нужно минимум 2 варианта ответа (каждый с новой строки)" };
    if (!nCorrect) return { error: "Отметьте правильный ответ звёздочкой * в начале строки" };
    kind = nCorrect > 1 ? "multi" : "single";
  }
  const explanation = str(fd, "explanation");
  if (id) {
    await sql`update questions set kind = ${kind}, text = ${text}, options = ${sql.json(options)}, explanation = ${explanation} where id = ${id}`;
  } else {
    const [{ m }] = await sql`select coalesce(max(position), 0) + 1 as m from questions where lesson_id = ${lessonId}`;
    await sql`insert into questions (lesson_id, kind, text, options, explanation, position)
      values (${lessonId}, ${kind}, ${text}, ${sql.json(options)}, ${explanation}, ${m})`;
  }
  revalidatePath(`/admin/lesson/${lessonId}`);
  return { ok: id ? "Вопрос сохранён" : "Вопрос добавлен" };
}

export async function deleteQuestion(fd) {
  await requireUser(can.manage);
  const sql = await q();
  const [r] = await sql`delete from questions where id = ${Number(fd.get("id"))} returning lesson_id`;
  revalidatePath(`/admin/lesson/${r?.lesson_id}`);
}
