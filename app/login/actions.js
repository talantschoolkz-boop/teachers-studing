"use server";
import { redirect } from "next/navigation";
import { q } from "@/lib/db";
import { checkPassword, createSession, destroySession, hashPassword, currentUser } from "@/lib/auth";
import { seedContent } from "@/content";

export async function login(prev, formData) {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");
  const sql = await q();
  const [u] = await sql`select * from users where lower(email) = ${email} and active = true`;
  if (!u || !(await checkPassword(password, u.password_hash))) {
    return { error: "Неверный email или пароль" };
  }
  await createSession(u.id);
  redirect("/");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

export async function setupDirector(prev, formData) {
  const sql = await q();
  const [{ n }] = await sql`select count(*)::int n from users`;
  if (n > 0) redirect("/login");
  const name = String(formData.get("name") || "").trim();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");
  if (!name || !email.includes("@")) return { error: "Укажите имя и email" };
  if (password.length < 8) return { error: "Пароль — не короче 8 символов" };
  await seedContent(sql);
  const hash = await hashPassword(password);
  const [u] = await sql`insert into users (email, name, position, password_hash, role)
    values (${email}, ${name}, 'Генеральный директор', ${hash}, 'admin') returning id`;
  await createSession(u.id);
  redirect("/admin");
}

export async function changePassword(prev, formData) {
  const u = await currentUser();
  if (!u) redirect("/login");
  const oldp = String(formData.get("old") || "");
  const p1 = String(formData.get("p1") || "");
  const p2 = String(formData.get("p2") || "");
  if (!(await checkPassword(oldp, u.password_hash))) return { error: "Текущий пароль неверный" };
  if (p1.length < 8) return { error: "Новый пароль — не короче 8 символов" };
  if (p1 !== p2) return { error: "Пароли не совпадают" };
  const sql = await q();
  await sql`update users set password_hash = ${await hashPassword(p1)} where id = ${u.id}`;
  return { ok: "Пароль изменён" };
}
