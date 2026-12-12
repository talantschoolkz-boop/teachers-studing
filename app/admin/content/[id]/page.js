import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser, can } from "@/lib/auth";
import { q } from "@/lib/db";
import { isoDate } from "@/lib/data";
import ActionForm from "@/components/ActionForm";
import { updateCourse, createLesson, moveLesson, deleteCourse } from "../../actions";

export const dynamic = "force-dynamic";

export default async function CourseEdit({ params }) {
  const { id } = await params;
  await requireUser(can.manage);
  const sql = await q();
  const [c] = await sql`select * from courses where id = ${Number(id)}`;
  if (!c) notFound();
  const lessons = await sql`select l.*, (select count(*)::int from questions qq where qq.lesson_id = l.id and qq.kind <> 'open') as nt,
    (select count(*)::int from questions qq where qq.lesson_id = l.id and qq.kind = 'open') as no
    from lessons l where course_id = ${c.id} order by position, id`;
  const groups = await sql`select * from groups order by position, id`;
  const cg = await sql`select * from course_groups where course_id = ${c.id}`;
  const cgBy = new Map(cg.map((x) => [x.group_id, x]));
  return (
    <main className="page">
      <p className="small"><Link href="/admin/content">← Программа обучения</Link></p>
      <h1>{c.title}</h1>
      <div className="grid cols-2" style={{ alignItems: "start" }}>
        <div className="card">
          <h2>Пункты курса</h2>
          <table className="t">
            <tbody>
              {lessons.map((l, i) => (
                <tr key={l.id}>
                  <td style={{ width: 70 }}>
                    <div className="row" style={{ gap: 2 }}>
                      <form action={moveLesson}><input type="hidden" name="id" value={l.id} /><input type="hidden" name="course_id" value={c.id} /><input type="hidden" name="dir" value="up" /><button className="btn ghost sm" disabled={i === 0}>↑</button></form>
                      <form action={moveLesson}><input type="hidden" name="id" value={l.id} /><input type="hidden" name="course_id" value={c.id} /><input type="hidden" name="dir" value="down" /><button className="btn ghost sm" disabled={i === lessons.length - 1}>↓</button></form>
                    </div>
                  </td>
                  <td>
                    <Link href={`/admin/lesson/${l.id}`}>{i + 1}. {l.title}</Link>
                    <div className="muted small">
                      {l.source} · тест: {l.nt} · вопросов: {l.no}{l.video_url ? " · 🎬 видео" : ""}{l.image_url ? " · 🖼 схема" : ""}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <form action={createLesson} className="row" style={{ marginTop: 12 }}>
            <input type="hidden" name="course_id" value={c.id} />
            <input type="text" name="title" placeholder="Название нового пункта" style={{ flex: 1, minWidth: 200 }} required />
            <button className="btn">+ Пункт</button>
          </form>
        </div>
        <div className="card">
          <h2>Настройки курса</h2>
          <ActionForm action={updateCourse} submit="Сохранить">
            <input type="hidden" name="id" value={c.id} />
            <label className="f"><span>Название</span><input type="text" name="title" defaultValue={c.title} required /></label>
            <label className="f"><span>Описание</span><textarea name="description" defaultValue={c.description} /></label>
            <label className="f row"><input type="checkbox" name="active" defaultChecked={c.active} style={{ width: "auto" }} /> Курс включён</label>
            <div className="f">
              <span style={{ fontWeight: 600, fontSize: 13 }}>Кому назначен и срок прохождения</span>
              <table className="t">
                <tbody>
                  {groups.map((g) => (
                    <tr key={g.id}>
                      <td><label className="row" style={{ gap: 6 }}><input type="checkbox" name={`g_${g.id}`} defaultChecked={cgBy.has(g.id)} style={{ width: "auto" }} /> {g.name}</label></td>
                      <td style={{ width: 160 }}><input type="date" name={`d_${g.id}`} defaultValue={isoDate(cgBy.get(g.id)?.deadline) || ""} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ActionForm>
          <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: "18px 0" }} />
          <form action={deleteCourse}>
            <input type="hidden" name="id" value={c.id} />
            <details>
              <summary className="small muted" style={{ cursor: "pointer" }}>Удалить курс</summary>
              <p className="small">Будут удалены все пункты и результаты сотрудников по этому курсу. Если нужно просто скрыть — снимите «Курс включён».</p>
              <button className="btn danger sm">Удалить навсегда</button>
            </details>
          </form>
        </div>
      </div>
    </main>
  );
}
