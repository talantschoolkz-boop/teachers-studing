"use server";
import { revalidatePath } from "next/cache";
import { q } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { uploadFile } from "@/lib/upload";
import { loadWorld, buildTrack } from "@/lib/data";

async function lessonAccess(sql, user, lessonId) {
  const w = await loadWorld(sql, user.id);
  const tr = buildTrack(w, user.id);
  const item = tr.courses.flatMap((c) => c.lessons).find((x) => x.lesson.id === lessonId);
  return item && item.unlocked ? item : null;
}

export async function submitTest(prev, formData) {
  const u = await requireUser();
  const sql = await q();
  const lessonId = Number(formData.get("lesson_id"));
  const item = await lessonAccess(sql, u, lessonId);
  if (!item) return { error: "Этот пункт сейчас недоступен" };
  const [p] = await sql`select * from progress where user_id = ${u.id} and lesson_id = ${lessonId}`;
  if (p?.test_passed) return { ok: true };
  if (p && p.status === "submitted") return { ok: true };
  const qs = await sql`select id, kind, options from questions where lesson_id = ${lessonId} and kind in ('single','multi') order by position, id`;
  const wrong = [];
  const missing = [];
  for (const qq of qs) {
    const chosen = formData.getAll(`q_${qq.id}`).map(Number).sort();
    if (!chosen.length) missing.push(qq.id);
    const correct = qq.options.map((o, i) => (o.correct ? i : -1)).filter((i) => i >= 0).sort();
    if (chosen.length !== correct.length || chosen.some((v, i) => v !== correct[i])) wrong.push(qq.id);
  }
  if (missing.length) return { error: "Ответьте на все вопросы теста", wrong: missing };
  const correctN = qs.length - wrong.length;
  await sql`insert into test_attempts (user_id, lesson_id, correct, total) values (${u.id}, ${lessonId}, ${correctN}, ${qs.length})`;
  const passed = wrong.length === 0;
  await sql`
    insert into progress (user_id, lesson_id, status, test_passed, test_attempts)
    values (${u.id}, ${lessonId}, 'in_progress', ${passed}, 1)
    on conflict (user_id, lesson_id) do update
      set test_attempts = progress.test_attempts + 1,
          test_passed = ${passed}`;
  if (passed) {
    await sql`insert into history (user_id, lesson_id, event, detail) values (${u.id}, ${lessonId}, 'test_passed', ${`Тест пройден на 100% (попытка ${(p?.test_attempts || 0) + 1})`})`;
  }
  revalidatePath(`/learn/${lessonId}`);
  return passed ? { ok: true } : { error: `Правильно ${correctN} из ${qs.length}. Нужно 100%. Перечитайте материал и попробуйте ещё раз.`, wrong };
}

export async function submitAnswers(prev, formData) {
  const u = await requireUser();
  const sql = await q();
  const lessonId = Number(formData.get("lesson_id"));
  const item = await lessonAccess(sql, u, lessonId);
  if (!item) return { error: "Этот пункт сейчас недоступен" };
  const [p] = await sql`select * from progress where user_id = ${u.id} and lesson_id = ${lessonId}`;
  if (!p?.test_passed) return { error: "Сначала пройдите тест на 100%" };
  if (p.status === "submitted" || p.status === "accepted") return { error: "Ответы уже сданы" };
  const [lesson] = await sql`select * from lessons where id = ${lessonId}`;
  const open = await sql`select id from questions where lesson_id = ${lessonId} and kind = 'open' order by position, id`;
  const answers = {};
  for (const o of open) {
    const v = String(formData.get(`open_${o.id}`) || "").trim();
    if (v.length < 20) return { error: "Ответьте на каждый вопрос развёрнуто (хотя бы пару предложений)." };
    answers[o.id] = v;
  }
  const practice = String(formData.get("practice_text") || "").trim();
  const link = String(formData.get("practice_link") || "").trim();
  let fileUrl = p.practice_file_url || "";
  try {
    const up = await uploadFile(formData.get("practice_file"), `practice/${u.id}/${lessonId}`);
    if (up) fileUrl = up;
  } catch (e) {
    return { error: e.message };
  }
  if (link) fileUrl = link;
  if (lesson.practice && practice.length < 20 && !fileUrl) {
    return { error: "Опишите выполнение практического задания (и приложите файл/ссылку, если требуется)." };
  }
  if (lesson.practice_file && !fileUrl) {
    return { error: "К этому заданию нужно приложить фото/файл или ссылку на него." };
  }
  await sql`
    update progress set status = 'submitted', answers = ${sql.json(answers)}, practice_text = ${practice},
      practice_file_url = ${fileUrl}, submitted_at = now()
    where user_id = ${u.id} and lesson_id = ${lessonId}`;
  await sql`update returns set resolved_at = now() where user_id = ${u.id} and lesson_id = ${lessonId} and resolved_at is null`;
  await sql`insert into history (user_id, lesson_id, event, detail) values (${u.id}, ${lessonId}, 'submitted', 'Ответы и практическое задание сданы на проверку')`;
  revalidatePath("/learn");
  revalidatePath(`/learn/${lessonId}`);
  return { ok: true };
}
