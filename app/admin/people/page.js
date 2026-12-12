import Link from "next/link";
import { requireUser, can, ROLES } from "@/lib/auth";
import { q } from "@/lib/db";
import { loadWorld, buildTrack, indexWorld, userGroupNames, fmtDateTime } from "@/lib/data";
import { Progress } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import BulkForm from "@/components/BulkForm";
import { createUser, bulkCreate } from "../actions";

export const dynamic = "force-dynamic";

export default async function People({ searchParams }) {
  const me = await requireUser(can.dashboard);
  const sp = await searchParams;
  const gFilter = sp?.g ? Number(sp.g) : null;
  const status = sp?.s || "";
  const sql = await q();
  const w = await loadWorld(sql);
  const idx = indexWorld(w);
  const lastAct = await sql`select user_id, max(created_at) as t from history group by user_id`;
  const lastBy = new Map(lastAct.map((r) => [r.user_id, r.t]));

  let rows = w.users
    .filter((u) => !gFilter || (idx.groupsByUser.get(u.id) || []).includes(gFilter))
    .map((u) => ({ u, tr: buildTrack(w, u.id), groups: userGroupNames(w, u.id) }));
  if (status === "overdue") rows = rows.filter((r) => r.tr.overdue);
  if (status === "returned") rows = rows.filter((r) => r.tr.totals.rework + r.tr.totals.retake > 0);
  if (status === "done") rows = rows.filter((r) => r.tr.totals.total && r.tr.totals.accepted === r.tr.totals.total);
  if (status === "nogroup") rows = rows.filter((r) => !r.groups.length);
  const qs = (o) => {
    const p = new URLSearchParams();
    const g = o.g !== undefined ? o.g : gFilter;
    const s = o.s !== undefined ? o.s : status;
    if (g) p.set("g", g);
    if (s) p.set("s", s);
    const str = p.toString();
    return `/admin/people${str ? "?" + str : ""}`;
  };

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>Сотрудники</h1>
          <p className="muted">{w.users.filter((u) => u.active).length} активных. Нажмите на имя, чтобы открыть карточку, ответы и вернуть на пункт правил.</p>
        </div>
      </div>

      <div className="pill-tabs">
        <Link href={qs({ g: null })} className={!gFilter ? "active" : ""}>Все группы</Link>
        {w.groups.map((g) => <Link key={g.id} href={qs({ g: g.id })} className={gFilter === g.id ? "active" : ""}>{g.name}</Link>)}
      </div>
      <div className="pill-tabs">
        {[["", "Все"], ["overdue", "Просрочили"], ["returned", "На доработке / переизучении"], ["done", "Прошли всё"], ["nogroup", "Без группы"]].map(([k, l]) => (
          <Link key={k} href={qs({ s: k })} className={status === k ? "active" : ""}>{l}</Link>
        ))}
      </div>

      <div className="card">
        <div className="table-wrap">
          <table className="t">
            <thead>
              <tr><th>Сотрудник</th><th>Группы</th><th style={{ width: 180 }}>Прогресс</th><th>Принято</th><th>Статус</th><th>Активность</th></tr>
            </thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={6} className="empty">Никого не найдено</td></tr>}
              {rows.map(({ u, tr, groups }) => (
                <tr key={u.id} style={{ opacity: u.active ? 1 : 0.5 }}>
                  <td>
                    <Link href={`/admin/people/${u.id}`}><b>{u.name}</b></Link>
                    <div className="muted small">{u.position || ROLES[u.role]}{u.role !== "employee" ? ` · ${ROLES[u.role].split(" (")[0]}` : ""}</div>
                  </td>
                  <td className="small">{groups.join(", ") || <span className="badge muted">нет группы</span>}</td>
                  <td><Progress accepted={tr.totals.accepted} submitted={tr.totals.submitted} total={tr.totals.total} /></td>
                  <td className="small" style={{ whiteSpace: "nowrap" }}>{tr.totals.accepted}/{tr.totals.total}</td>
                  <td>
                    {!u.active && <span className="badge muted">отключён</span>}{" "}
                    {tr.overdue && <span className="badge bad">просрочка</span>}{" "}
                    {tr.totals.retake > 0 && <span className="badge bad">переизучение</span>}{" "}
                    {tr.totals.rework > 0 && <span className="badge warn">доработка</span>}{" "}
                    {tr.totals.submitted > 0 && <span className="badge info">проверка: {tr.totals.submitted}</span>}{" "}
                    {tr.totals.total > 0 && tr.totals.accepted === tr.totals.total && <span className="badge good">всё пройдено</span>}
                  </td>
                  <td className="small muted">{lastBy.get(u.id) ? fmtDateTime(lastBy.get(u.id)) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {can.manage(me) && (
        <div className="grid cols-2">
          <div className="card">
            <h2>Добавить сотрудника</h2>
            <ActionForm action={createUser} submit="Добавить">
              <label className="f"><span>ФИО</span><input type="text" name="name" required /></label>
              <label className="f"><span>Email (логин)</span><input type="email" name="email" required /></label>
              <label className="f"><span>Должность</span><input type="text" name="position" placeholder="Учитель математики, кл. рук. 6Б" /></label>
              <label className="f"><span>Пароль (оставьте пустым — сгенерируется)</span><input type="text" name="password" /></label>
              <label className="f"><span>Права на платформе</span>
                <select name="role" defaultValue="employee">
                  {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </label>
              <div className="f">
                <span style={{ fontWeight: 600, fontSize: 13 }}>Группы (определяют, какие правила изучать)</span>
                <div className="checks">
                  {w.groups.map((g) => <label key={g.id}><input type="checkbox" name="groups" value={g.id} /> {g.name}</label>)}
                </div>
              </div>
            </ActionForm>
          </div>
          <div className="card">
            <h2>Добавить списком</h2>
            <p className="muted small">Удобно для первичной загрузки всех сотрудников. Пароли сгенерируются автоматически.</p>
            <BulkForm action={bulkCreate} groups={w.groups.map((g) => ({ id: g.id, name: g.name }))} />
          </div>
        </div>
      )}
    </main>
  );
}
