import { redirect } from "next/navigation";
import { hasDb, q } from "@/lib/db";
import { currentUser, can } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (!hasDb()) redirect("/setup");
  const sql = await q();
  const [{ n }] = await sql`select count(*)::int n from users`;
  if (n === 0) redirect("/setup");
  const u = await currentUser();
  if (!u) redirect("/login");
  if (can.dashboard(u)) redirect("/admin");
  if (u.role === "reviewer") redirect("/review");
  redirect("/learn");
}
