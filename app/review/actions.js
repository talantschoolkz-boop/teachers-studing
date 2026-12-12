"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { q } from "@/lib/db";
import { requireUser, can } from "@/lib/auth";

async function canReviewLesson(sql, user, lessonId) {
  if (!can.review(user)) return false;
  if (user.role !== "reviewer" || !user.review_course_ids?.length) return true;
  const [l] = await sql`select course_id from lessons where id = ${lessonId}`;
  return l && user.review_course_ids.includes(l.course_id);
}

export async function reviewDecision(formData) {
  const me = await requireUser(can.review);
  const sql = await q();
  const userId = Number(formData.get("user_id"));
  const lessonId = Number(formData.get("lesson_id"));
  const decision = String(formData.get("decision"));
  const comment = String(formData.get("comment") || "").trim();
  const due = String(formData.get("due_date") || "") || null;
  if (!(await canReviewLesson(sql, me, lessonId))) redirect("/review");
  if (decision === "accept") {
    await sql`update progress set status = 'accepted', reviewed_at = now(), reviewed_by = ${me.id}, review_comment = ${comment}
      where user_id = ${userId} and lesson_id = ${lessonId}`;
    await sql`insert into history (user_id, lesson_id, event, detail, actor_id) values (${userId}, ${lessonId}, 'accepted', ${comment || "Принято"}, ${me.id})`;
  } else if (decision === "rework") {
    await sql`update progress set status = 'rework', reviewed_at = now(), reviewed_by = ${me.id}, review_comment = ${comment}, due_date = ${due}
      where user_id = ${userId} and lesson_id = ${lessonId}`;
    await sql`insert into returns (user_id, lesson_id, created_by, kind, comment, due_date) values (${userId}, ${lessonId}, ${me.id}, 'rework', ${comment}, ${due})`;
    await sql`insert into history (user_id, lesson_id, event, detail, actor_id) values (${userId}, ${lessonId}, 'rework', ${comment || "На доработку"}, ${me.id})`;
  }
  revalidatePath("/review");
  const next = String(formData.get("next") || "");
  redirect(next || "/review");
}
