import Link from "next/link";
import { currentUser, can } from "@/lib/auth";
import { hasDb, q } from "@/lib/db";
import NavLinks from "./NavLinks";
import { logout } from "@/app/login/actions";

export default async function Nav() {
  let user = null;
  let pending = 0;
  try {
    user = hasDb() ? await currentUser() : null;
    if (user && can.review(user)) {
      const sql = await q();
      const [r] = await sql`select count(*)::int n from progress where status = 'submitted'`;
      pending = r.n;
    }
  } catch {
    user = null;
  }
  const links = [];
  if (user) {
    links.push({ href: "/learn", label: "Моё обучение" });
    if (can.review(user)) links.push({ href: "/review", label: "Проверка", count: pending });
    if (can.dashboard(user)) {
      links.push({ href: "/admin", label: "Статистика" });
      links.push({ href: "/admin/people", label: "Сотрудники" });
    }
    if (can.manage(user)) links.push({ href: "/admin/content", label: "Программа обучения" });
  }
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link href="/" className="logo">
          <span className="logo-mark">T</span> Talant School
        </Link>
        <NavLinks links={links} />
        {user && (
          <div className="userbox">
            <Link href="/account" className="muted">{user.name}</Link>
            <form action={logout}>
              <button className="btn ghost sm">Выйти</button>
            </form>
          </div>
        )}
      </div>
    </header>
  );
}
