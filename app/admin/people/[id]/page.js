import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser, can, ROLES } from "@/lib/auth";
import { q } from "@/lib/db";
import { loadWorld, buildTrack, indexWorld, fmtDate, fmtDateTime } from "@/lib/data";
import { Progress, StatusBadge } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import { updateUser, resetPassword, assignCourse, unassignCourse, returnToLesson } from "../../actions";

export const dynamic = "force-dynamic";

const EVENTS = {
  submitted: "Сдал на проверку",
  accepted: "Принято",
  rework: "Возвращено на доработку",
  retake: "Возвращён на переизучение",
  test_passed: "Тест пройден",
};

export default async function Person({ params, searchParams }) {
  const { id } = await params;
  const sp = await searchParams;
  const me = await requireUser(can.dashboard);
  const sql = await q();
  const [u] = await sql`select * from users where id = ${Number(id)}`;
  if (!u) notFound();
  const w = await loadWorld(sql, u.id);
  const tr = buildTrack(w, u.id);
  const idx = indexWorld(w);
  const myGroups = new Set(idx.groupsByUser.get(u.id) || []);
  const allCourses = await sql`select id, title from courses order by position, id`;
  const allLessons = await sql`select l.id, l.title, l.course_id from lessons l join courses c on c.id = l.course_id order by c.position, c.id, l.position, l.id`;
  const individual = w.userCourses;
  const history = await sql`select h.*, l.title, a.name as actor from history h
    left join lessons l on l.id = h.lesson_id left join users a on a.id = h.actor_id
    where h.user_id = ${u.id} and h.event <> 'archived' order by h.created_at desc limit 40`;
  const returns = await sql`select r.*, l.title, a.name as author from returns r join lessons l on l.id = r.lesson_id
    left join users a on a.id = r.created_by where r.user_id = ${u.id} and r.kind = 'retake' order by r.created_at desc`;
  const preLesson = sp?.lesson ? Number(sp.lesson) : "";

  return (
    <main className="page">
      <p className="small"><Link href="/admin/people">← Сотрудники</Link></p>
      <div className="page-head">
        <div>
          <h1>{u.name}</h1>
          <div className="muted">{u.position} · {u.email} · {ROLES[u.role]}{!u.active && " · отключён"}</div>
        </div>
        <div style={{ minWidth: 220 }}>
          <div className="row between small"><span>Принято {tr.totals.accepted} из {tr.totals.total}</span><b>{tr.pct}%</b></div>
          <Progress accepted={tr.totals.accepted} submitted={tr.totals.submitted} total={tr.totals.total} />
        </div>
      </div>

      <div className="grid cols-2" style={{ alignItems: "start" }}>
        <div>
          {tr.courses.length === 0 && <div className="card empty">Обучение не назначено — добавьте сотрудника в группу или назначьте курс.</div>}
          {tr.courses.map((c) => (
            <div className="card" key={c.course.id}>
              <div className="card-title">
                <h3 style={{ margin: 0 }}>{c.course.title}</h3>
                <span className={`badge ${c.overdue ? "bad" : "muted"}`}>
                  {c.counts.done}/{c.counts.total}{c.deadline ? ` · до ${fmtDate(c.deadline)}` : ""}
                </span>
              </div>
              <table className="t">
                <tbody>
                  {c.lessons.map((x) => (
                    <tr key={x.lesson.id}>
                      <td className="small">
                        {x.prog && x.state !== "new" ? (
                          <Link href={`/review/${u.id}/${x.lesson.id}`}>{x.lesson.title}</Link>
                        ) : (
                          x.lesson.title
                        )}
                        {x.prog?.test_attempts > 1 && <span className="muted"> · попыток теста: {x.prog.test_attempts}</span>}
                        {x.prog?.cycle > 1 && <span className="muted"> · изучал {x.prog.cycle} раз(а)</span>}
                      </td>
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        <StatusBadge state={x.state} />
                        {can.returnToLesson(me) && (
                          <Link className="small" style={{ marginLeft: 8 }} href={`/admin/people/${u.id}?lesson=${x.lesson.id}#return`} title="Вернуть на переизучение">↺</Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>

        <div>
          {can.returnToLesson(me) && (
            <div className="card" id="return" style={{ borderColor: "#f3c1c1" }}>
              <h2>Вернуть на пункт правил</h2>
              <p className="muted small">
                Если сотрудник нарушает правило — верните его на этот пункт. Пункт полностью обнулится: заново материал, тест на 100%, вопросы и практика. Новые пункты не откроются, пока он не пройдёт этот. Сотрудник увидит ваш комментарий первым при входе.
              </p>
              <ActionForm action={returnToLesson} submit="Вернуть на переизучение" btnClass="btn danger">
                <input type="hidden" name="user_id" value={u.id} />
                <label className="f"><span>Пункт правил</span>
                  <select name="lesson_id" defaultValue={preLesson} required>
                    <option value="">— выберите —</option>
                    {allCourses.map((c) => (
                      <optgroup key={c.id} label={c.title}>
                        {allLessons.filter((l) => l.course_id === c.id).map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <label className="f"><span>Что нарушено (увидит сотрудник)</span>
                  <textarea name="comment" required placeholder="Например: 12.03 опоздание на 20 минут без предупреждения" />
                </label>
                <label className="f" style={{ maxWidth: 240 }}><span>Срок</span><input type="date" name="due_date" /></label>
              </ActionForm>
              <p className="muted small" style={{ marginTop: 8 }}>Если пункт из курса, который сотруднику не назначен, курс назначится ему автоматически.</p>
            </div>
          )}

          {returns.length > 0 && (
            <div className="card">
              <h3>История возвратов (нарушений)</h3>
              {returns.map((r) => (
                <div key={r.id} className="small" style={{ padding: "6px 0", borderBottom: "1px solid var(--line)" }}>
                  <b>{r.title}</b> — {fmtDateTime(r.created_at)}{r.author ? `, ${r.author}` : ""}
                  <div>{r.comment}</div>
                  <div className="muted">{r.resolved_at ? `Пройдено повторно ${fmtDateTime(r.resolved_at)}` : "Ещё не пройдено"}</div>
                </div>
              ))}
            </div>
          )}

          {can.manage(me) && (
            <>
              <div className="card">
                <h2>Данные и группы</h2>
                <ActionForm action={updateUser} submit="Сохранить">
                  <input type="hidden" name="id" value={u.id} />
                  <label className="f"><span>ФИО</span><input type="text" name="name" defaultValue={u.name} required /></label>
                  <label className="f"><span>Email (логин)</span><input type="email" name="email" defaultValue={u.email} required /></label>
                  <label className="f"><span>Должность</span><input type="text" name="position" defaultValue={u.position} /></label>
                  <label className="f"><span>Права на платформе</span>
                    <select name="role" defaultValue={u.role}>
                      {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </label>
                  <div className="f">
                    <span style={{ fontWeight: 600, fontSize: 13 }}>Группы</span>
                    <div className="checks">
                      {w.groups.map((g) => <label key={g.id}><input type="checkbox" name="groups" value={g.id} defaultChecked={myGroups.has(g.id)} /> {g.name}</label>)}
                    </div>
                  </div>
                  <details className="box">
                    <summary>Для роли «Проверяющий»: какие курсы может проверять</summary>
                    <p className="muted small">Например, юрист — только курс по общим правилам. Если ничего не отмечено — все курсы.</p>
                    <div className="checks">
                      {allCourses.map((c) => <label key={c.id}><input type="checkbox" name="review_courses" value={c.id} defaultChecked={u.review_course_ids?.includes(c.id)} /> {c.title}</label>)}
                    </div>
                  </details>
                  <label className="f row"><input type="checkbox" name="active" defaultChecked={u.active} style={{ width: "auto" }} /> Активен (снимите, если сотрудник уволился)</label>
                </ActionForm>
              </div>

              <div className="card">
                <h2>Дополнительный курс лично</h2>
                <p className="muted small">Курс сверх группы (например, правила классного руководителя для админ-сотрудника) — со своим сроком.</p>
                {individual.map((uc) => {
                  const c = allCourses.find((x) => x.id === uc.course_id);
                  return (
                    <form key={uc.course_id} action={unassignCourse} className="row between small" style={{ padding: "4px 0" }}>
                      <input type="hidden" name="user_id" value={u.id} />
                      <input type="hidden" name="course_id" value={uc.course_id} />
                      <span>{c?.title}{uc.deadline ? ` · до ${fmtDate(uc.deadline)}` : ""}</span>
                      <button className="btn ghost sm">Убрать</button>
                    </form>
                  );
                })}
                <form action={assignCourse} className="row" style={{ marginTop: 8 }}>
                  <input type="hidden" name="user_id" value={u.id} />
                  <select name="course_id" style={{ flex: 2, minWidth: 180 }} required>
                    <option value="">— курс —</option>
                    {allCourses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </select>
                  <input type="date" name="deadline" style={{ flex: 1, minWidth: 140 }} />
                  <button className="btn sm">Назначить</button>
                </form>
              </div>

              <div className="card">
                <h2>Пароль</h2>
                <ActionForm action={resetPassword} submit="Выдать новый пароль" btnClass="btn secondary" confirm="Выдать новый пароль? Старый перестанет работать.">
                  <input type="hidden" name="id" value={u.id} />
                </ActionForm>
              </div>
            </>
          )}

          <div className="card">
            <h3>История</h3>
            {history.length === 0 && <div className="muted small">Пока ничего</div>}
            {history.map((h) => (
              <div key={h.id} className="small" style={{ padding: "3px 0" }}>
                <span className="muted">{fmtDateTime(h.created_at)}</span> · {EVENTS[h.event] || h.event}: {h.title}
                {h.actor ? <span className="muted"> ({h.actor})</span> : ""}
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
