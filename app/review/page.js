import Link from "next/link";
import { requireUser, can } from "@/lib/auth";
import { q } from "@/lib/db";
import { fmtDateTime } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function ReviewQueue() {
  const me = await requireUser(can.review);
  const sql = await q();
  const scope = me.role === "reviewer" && me.review_course_ids?.length ? me.review_course_ids : null;
  const rows = await sql`
    select p.user_id, p.lesson_id, p.submitted_at, p.test_attempts, p.cycle,
           u.name, u.position, l.title, l.source, c.title as course
    from progress p
    join users u on u.id = p.user_id
    join lessons l on l.id = p.lesson_id
    join courses c on c.id = l.course_id
    where p.status = 'submitted' ${scope ? sql`and l.course_id = any(${scope})` : sql``}
    order by p.submitted_at asc`;
  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>Проверка заданий</h1>
          <p className="muted">Ответы на вопросы и практические задания, сданные сотрудниками. Сначала самые давние.</p>
        </div>
        <span className="badge warn" style={{ fontSize: 14 }}>Ждут проверки: {rows.length}</span>
      </div>
      <div className="card">
        {rows.length === 0 ? (
          <div className="empty">Всё проверено 🎉</div>
        ) : (
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Сотрудник</th><th>Пункт</th><th>Сдано</th><th>Попыток теста</th><th></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.user_id}-${r.lesson_id}`}>
                    <td><b>{r.name}</b><div className="muted small">{r.position}</div></td>
                    <td>{r.title}<div className="muted small">{r.course}{r.cycle > 1 ? " · повторное изучение" : ""}</div></td>
                    <td className="small">{fmtDateTime(r.submitted_at)}</td>
                    <td>{r.test_attempts}</td>
                    <td><Link className="btn sm" href={`/review/${r.user_id}/${r.lesson_id}`}>Проверить</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
