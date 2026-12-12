import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { loadWorld, buildTrack, fmtDate, STATUS } from "@/lib/data";
import { Progress, StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function LearnPage() {
  const u = await requireUser();
  const sql = await q();
  const w = await loadWorld(sql, u.id);
  const tr = buildTrack(w, u.id);
  const comments = tr.attention.length
    ? await sql`select lesson_id, comment, kind from returns where user_id = ${u.id} and resolved_at is null order by created_at desc`
    : [];
  const commentBy = new Map(comments.map((c) => [c.lesson_id, c]));

  if (!tr.courses.length) {
    return (
      <main className="page narrow">
        <h1>Моё обучение</h1>
        <div className="card empty">
          Вам пока не назначено обучение. Администрация добавит вас в нужную группу — и здесь появятся курсы.
        </div>
      </main>
    );
  }

  let n = 0;
  return (
    <main className="page narrow">
      <div className="card hero">
        <div className="row between">
          <div>
            <h1 style={{ marginBottom: 2 }}>Здравствуйте, {u.name}!</h1>
            <div className="muted">
              Принято {tr.totals.accepted} из {tr.totals.total} пунктов · на проверке {tr.totals.submitted}
            </div>
          </div>
          <div style={{ fontSize: 34, fontWeight: 700 }}>{tr.pct}%</div>
        </div>
        <div style={{ marginTop: 12 }}>
          <Progress accepted={tr.totals.accepted} submitted={tr.totals.submitted} total={tr.totals.total} />
        </div>
        {tr.next && !tr.attention.length && (
          <div style={{ marginTop: 16 }}>
            <Link href={`/learn/${tr.next.lesson.id}`} className="btn secondary" style={{ background: "#fff" }}>
              Продолжить: {tr.next.lesson.title} →
            </Link>
          </div>
        )}
      </div>

      {tr.attention.length > 0 && (
        <div className="card attention">
          <h2>Требует вашего внимания</h2>
          {tr.attention.map((a) => {
            const c = commentBy.get(a.lesson.id);
            return (
              <div key={a.lesson.id} style={{ padding: "8px 0" }}>
                <div className="row between">
                  <div>
                    <StatusBadge state={a.prog.status} />{" "}
                    <Link href={`/learn/${a.lesson.id}`}><b>{a.lesson.title}</b></Link>
                    <div className="muted small">{a.course.title}</div>
                  </div>
                  {a.due && (
                    <span className={`badge ${a.overdue ? "bad" : "muted"}`}>
                      {a.overdue ? "Просрочено: " : "Срок: "}
                      {fmtDate(a.due)}
                    </span>
                  )}
                </div>
                {c?.comment && <div className="answer small">💬 {c.comment}</div>}
              </div>
            );
          })}
        </div>
      )}

      {tr.courses.map((c) => (
        <section className="card course" key={c.course.id}>
          <div className="course-head">
            <div>
              <h2 style={{ marginBottom: 4 }}>{c.course.title}</h2>
              <div className="muted small">
                Пройдено {c.counts.done} из {c.counts.total}
                {c.deadline && (
                  <>
                    {" · "}
                    <span style={{ color: c.overdue ? "var(--bad)" : undefined, fontWeight: c.overdue ? 600 : 400 }}>
                      {c.overdue ? "Срок истёк " : "Срок до "}
                      {fmtDate(c.deadline)}
                    </span>
                  </>
                )}
              </div>
            </div>
            <div style={{ width: 160 }}>
              <Progress accepted={c.counts.accepted} submitted={c.counts.done - c.counts.accepted} total={c.counts.total} />
            </div>
          </div>
          <ul className="lessons">
            {c.lessons.map((x) => {
              n++;
              const tone = STATUS[x.state]?.tone || "muted";
              return (
                <li key={x.lesson.id} className={x.unlocked ? "" : "locked"}>
                  <span className={`num ${tone}`}>{x.state === "accepted" ? "✓" : x.unlocked ? n : "🔒"}</span>
                  <div className="grow">
                    {x.unlocked ? (
                      <Link href={`/learn/${x.lesson.id}`}>{x.lesson.title}</Link>
                    ) : (
                      <span>{x.lesson.title}</span>
                    )}
                    <div className="muted small">{x.lesson.source}</div>
                  </div>
                  {x.unlocked && x.state !== "new" && <StatusBadge state={x.state} />}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <p className="muted small">
        Пункты открываются по порядку: следующий становится доступен, когда вы сдали предыдущий на проверку.
      </p>
    </main>
  );
}
