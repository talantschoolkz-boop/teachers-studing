import Link from "next/link";
import { requireUser, can } from "@/lib/auth";
import { q } from "@/lib/db";
import { fmtDate } from "@/lib/data";
import { createCourse, moveCourse, createGroup, renameGroup } from "../actions";

export const dynamic = "force-dynamic";

export default async function Content() {
  await requireUser(can.manage);
  const sql = await q();
  const courses = await sql`
    select c.*, (select count(*)::int from lessons l where l.course_id = c.id) as n
    from courses c order by position, id`;
  const groups = await sql`select g.*, (select count(*)::int from user_groups ug where ug.group_id = g.id) as members from groups g order by position, id`;
  const cg = await sql`select * from course_groups`;
  const gName = new Map(groups.map((g) => [g.id, g.name]));
  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>Программа обучения</h1>
          <p className="muted">Курсы проходятся сверху вниз. Каждой группе сотрудников назначаются свои курсы и сроки.</p>
        </div>
      </div>
      <div className="card">
        <table className="t">
          <thead><tr><th style={{ width: 70 }}>Порядок</th><th>Курс</th><th>Пунктов</th><th>Для каких групп · срок</th></tr></thead>
          <tbody>
            {courses.map((c, i) => (
              <tr key={c.id} style={{ opacity: c.active ? 1 : 0.5 }}>
                <td>
                  <div className="row" style={{ gap: 2 }}>
                    <form action={moveCourse}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="dir" value="up" /><button className="btn ghost sm" disabled={i === 0} title="Выше">↑</button></form>
                    <form action={moveCourse}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="dir" value="down" /><button className="btn ghost sm" disabled={i === courses.length - 1} title="Ниже">↓</button></form>
                  </div>
                </td>
                <td><Link href={`/admin/content/${c.id}`}><b>{c.title}</b></Link>{!c.active && <span className="badge muted" style={{ marginLeft: 6 }}>выключен</span>}</td>
                <td>{c.n}</td>
                <td className="small">
                  {cg.filter((x) => x.course_id === c.id).map((x) => (
                    <div key={x.group_id}>{gName.get(x.group_id)}{x.deadline ? <span className="muted"> · до {fmtDate(x.deadline)}</span> : ""}</div>
                  ))}
                  {!cg.some((x) => x.course_id === c.id) && <span className="badge warn">не назначен</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <form action={createCourse} className="row" style={{ marginTop: 14 }}>
          <input type="text" name="title" placeholder="Название нового курса" style={{ flex: 1, minWidth: 220 }} required />
          <button className="btn">+ Новый курс</button>
        </form>
      </div>

      <div className="card">
        <h2>Группы сотрудников</h2>
        <p className="muted small">Группа определяет, какие курсы изучает сотрудник. Один человек может быть в нескольких группах (например, учитель начальных классов и классный руководитель 1–4).</p>
        <table className="t">
          <tbody>
            {groups.map((g) => (
              <tr key={g.id}>
                <td>
                  <form action={renameGroup} className="row">
                    <input type="hidden" name="id" value={g.id} />
                    <input type="text" name="name" defaultValue={g.name} style={{ flex: 1, minWidth: 200 }} />
                    <button className="btn ghost sm">Переименовать</button>
                  </form>
                </td>
                <td className="small muted" style={{ whiteSpace: "nowrap" }}>{g.members} чел.</td>
              </tr>
            ))}
          </tbody>
        </table>
        <form action={createGroup} className="row" style={{ marginTop: 12 }}>
          <input type="text" name="name" placeholder="Новая группа, например «Бухгалтерия»" style={{ flex: 1, minWidth: 220 }} required />
          <button className="btn secondary">+ Группа</button>
        </form>
      </div>
    </main>
  );
}
