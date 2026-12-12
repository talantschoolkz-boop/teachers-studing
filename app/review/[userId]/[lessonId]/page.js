import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser, can } from "@/lib/auth";
import { q } from "@/lib/db";
import { fmtDateTime } from "@/lib/data";
import { StatusBadge } from "@/components/ui";
import { reviewDecision } from "../../actions";

export const dynamic = "force-dynamic";

export default async function ReviewItem({ params }) {
  const { userId, lessonId } = await params;
  const me = await requireUser((u) => can.review(u) || can.dashboard(u));
  const sql = await q();
  const [p] = await sql`select * from progress where user_id = ${Number(userId)} and lesson_id = ${Number(lessonId)}`;
  if (!p) notFound();
  const [u] = await sql`select id, name, position, email from users where id = ${p.user_id}`;
  const [lesson] = await sql`select l.*, c.title as course from lessons l join courses c on c.id = l.course_id where l.id = ${p.lesson_id}`;
  const open = await sql`select * from questions where lesson_id = ${lesson.id} and kind = 'open' order by position, id`;
  const hist = await sql`select h.*, a.name as actor from history h left join users a on a.id = h.actor_id
    where h.user_id = ${u.id} and h.lesson_id = ${lesson.id} order by h.created_at desc limit 20`;
  const attempts = await sql`select correct, total, created_at from test_attempts where user_id = ${u.id} and lesson_id = ${lesson.id} order by created_at`;
  const canDecide = can.review(me) && p.status === "submitted" &&
    !(me.role === "reviewer" && me.review_course_ids?.length && !me.review_course_ids.includes(lesson.course_id));
  const isImg = p.practice_file_url && /\.(jpe?g|png|webp|gif)(\?|$)/i.test(p.practice_file_url);

  return (
    <main className="page narrow">
      <p className="small"><Link href="/review">← Очередь проверки</Link> · <Link href={`/admin/people/${u.id}`}>Карточка сотрудника</Link></p>
      <div className="row between">
        <div>
          <h1>{u.name}</h1>
          <div className="muted">{u.position}</div>
        </div>
        <StatusBadge state={p.status} />
      </div>
      <div className="card">
        <div className="muted small">{lesson.course}</div>
        <h2>{lesson.title}</h2>
        <div className="muted small">
          {lesson.source} · сдано {fmtDateTime(p.submitted_at)} · тест: {p.test_passed ? "100%" : "не пройден"}, попыток {p.test_attempts}
          {attempts.length > 1 && <> ({attempts.map((a) => `${a.correct}/${a.total}`).join(" → ")})</>}
          {p.cycle > 1 && <> · изучает повторно ({p.cycle}-й раз)</>}
        </div>
      </div>
      <div className="card">
        <h2>Вопросы на понимание</h2>
        {open.map((o, i) => (
          <div key={o.id}>
            <div className="small"><b>{i + 1}. {o.text}</b></div>
            <div className="answer">{p.answers?.[o.id] || "—"}</div>
          </div>
        ))}
        <h2 style={{ marginTop: 10 }}>Практическое задание</h2>
        <div className="callout"><p>{lesson.practice}</p></div>
        <div className="answer">{p.practice_text || "—"}</div>
        {p.practice_file_url && (
          <div>
            {isImg && <a href={p.practice_file_url} target="_blank" rel="noopener"><img className="lesson-img" style={{ maxHeight: 420 }} src={p.practice_file_url} alt="Файл сотрудника" /></a>}
            <p><a href={p.practice_file_url} target="_blank" rel="noopener">📎 Открыть приложенный файл</a></p>
          </div>
        )}
      </div>
      {canDecide && (
        <form action={reviewDecision} className="card">
          <h2>Решение</h2>
          <input type="hidden" name="user_id" value={u.id} />
          <input type="hidden" name="lesson_id" value={lesson.id} />
          <label className="f"><span>Комментарий сотруднику</span>
            <textarea name="comment" placeholder="Что хорошо, что доработать — конкретно" />
          </label>
          <label className="f" style={{ maxWidth: 260 }}><span>Срок доработки (если возвращаете)</span><input type="date" name="due_date" /></label>
          <div className="row">
            <button className="btn good" name="decision" value="accept">✓ Принять</button>
            <button className="btn danger" name="decision" value="rework">↺ Вернуть на доработку</button>
          </div>
          <p className="muted small" style={{ marginTop: 8 }}>«На доработку» — сотрудник переделает ответы и практику (тест повторно не нужен). Чтобы вернуть на полное переизучение пункта из-за нарушения правила — используйте карточку сотрудника.</p>
        </form>
      )}
      {p.status !== "submitted" && p.review_comment && <div className="alert info">Комментарий проверяющего: {p.review_comment}</div>}
      {hist.length > 0 && (
        <div className="card">
          <h3>История по пункту</h3>
          {hist.map((h) => (
            <div key={h.id} className="small" style={{ padding: "4px 0" }}>
              <span className="muted">{fmtDateTime(h.created_at)}</span> — {h.detail}{h.actor ? ` (${h.actor})` : ""}
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
