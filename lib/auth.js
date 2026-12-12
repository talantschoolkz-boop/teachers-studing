import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { q, hasDb } from "./db";

export const ROLES = {
  admin: "Директор / администратор платформы",
  manager: "Завуч (проверка, возврат, статистика)",
  reviewer: "Проверяющий (только проверка заданий)",
  viewer: "Наблюдатель (просмотр результатов)",
  employee: "Сотрудник",
};

export const can = {
  dashboard: (u) => ["admin", "manager", "viewer"].includes(u?.role),
  review: (u) => ["admin", "manager", "reviewer"].includes(u?.role),
  returnToLesson: (u) => ["admin", "manager"].includes(u?.role),
  manage: (u) => u?.role === "admin",
};

export async function hashPassword(p) {
  return bcrypt.hash(p, 10);
}
export async function checkPassword(p, h) {
  return bcrypt.compare(p, h);
}

export async function createSession(userId) {
  const sql = await q();
  const token = randomBytes(32).toString("hex");
  await sql`insert into sessions (token, user_id) values (${token}, ${userId})`;
  const c = await cookies();
  c.set("sid", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 60,
  });
}

export async function destroySession() {
  const c = await cookies();
  const token = c.get("sid")?.value;
  if (token && hasDb()) {
    const sql = await q();
    await sql`delete from sessions where token = ${token}`;
  }
  c.delete("sid");
}

export async function currentUser() {
  if (!hasDb()) return null;
  const c = await cookies();
  const token = c.get("sid")?.value;
  if (!token) return null;
  const sql = await q();
  const rows = await sql`
    select u.* from sessions s join users u on u.id = s.user_id
    where s.token = ${token} and u.active = true`;
  return rows[0] || null;
}

export async function requireUser(check) {
  if (!hasDb()) redirect("/setup");
  const u = await currentUser();
  if (!u) redirect("/login");
  if (check && !check(u)) redirect("/");
  return u;
}

export function randomPassword() {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  let s = "";
  const b = randomBytes(8);
  for (let i = 0; i < 8; i++) s += chars[b[i] % chars.length];
  return s;
}
