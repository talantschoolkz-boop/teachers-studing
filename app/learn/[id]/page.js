import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { loadWorld, buildTrack, fmtDate, fmtDateTime } from "@/lib/data";
import Material from "@/components/Material";
import { uploadsEnabled } from "@/lib/upload";
import { StatusBadge } from "@/components/ui";
import TestForm from "@/components/TestForm";
import AnswerForm from "@/components/AnswerForm";
import { submitTest, submitAnswers } from "../actions";

export const dynamic = "force-dynamic";

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

export default async function LessonPage({ params }) {
  const { id } = await params;
  const lessonId = Number(id);
  const u = await requireUser();
  const sql = await q();
  const w = await loadWorld(sql, u.id);
  const tr = buildTrack(w, u.id);
  const all = tr.courses.flatMap((c) => c.lessons.map((x) => ({ ...x, course: c.course })));
  const idx = all.findIndex((x) => x.lesson.id === lessonId);
  if (idx < 0) notFound();
  const item = all[idx];
  if (!item.unlocked) redirect("/learn");

  const [lesson] = await sql`select * from lessons where id = ${lessonId}`;
  let [p] = await sql`select * from progress where user_id = ${u.id} and lesson_id = ${lessonId}`;
  if (!p) {
    [p] = await sql`insert into progress (user_id, lesson_id) values (${u.id}, ${lessonId})
      on conflict do nothing returning *`;
    if (!p) [p] = await sql`select * from progress where user_id = ${u.id} and lesson_id = ${lessonId}`;
  }
  const questions = await sql`select * from questions where lesson_id = ${lessonId} order by position, id`;
  const open = questions.filter((x) => x.kind === "open");
  const test = questions.filter((x) => x.kind !== "open");
  const [ret] = await sql`select r.*, a.name as author from returns r left join users a on a.id = r.created_by
    where r.user_id = ${u.id} and r.lesson_id = ${lessonId} and r.resolved_at is null order by r.created_at desc limit 1`;

  const rand = rng(u.id * 7919 + lessonId * 104729 + p.test_attempts * 31 + p.cycle * 17);
  const testQs = test.map((t) => {
    const opts = t.options.map((o, i) => ({ i, text: o.text }));
    for (let k = opts.length - 1; k > 0; k--) {
      const j = Math.floor(rand() * (k + 1));
      [opts[k], opts[j]] = [opts[j], opts[k]];
    }
    return { id: t.id, kind: t.kind, text: t.text, options: opts };
  });

  const submitted = p.status === "submitted" || p.status === "accepted";
  const step = submitted ? 5 : !p.test_passed && test.length ? 2 : 3;
  const next = all.slice(idx + 1).find(Boolean);
  const pos = idx + 1;

  return (
    <main className="page narrow">
      <p className="small"><Link href="/learn">← Моё обучение</Link> · {item.course.title}</p>
      <div className="row between">
        <h1>{pos}. {lesson.title}</h1>
        <StatusBadge state={p.status} />
      </div>
      <div className="muted small">{lesson.source}</div>

      {ret && (
        <div className={`alert ${ret.kind === "retake" ? "bad" : "warn"}`}>
          <b>{ret.kind === "retake" ? "Вас вернули на переизучение этого пункта" : "Задание возвращено на доработку"}</b>
          {ret.author && <> · {ret.author}</>}
          {ret.due_date && <> · срок до {fmtDate(ret.due_date)}</>}
          {ret.comment && <div style={{ marginTop: 6, color: "var(--text)" }}>💬 {ret.comment}</div>}
        </div>
      )}

      <div className="steps">
        <div className={`step ${step > 1 ? "done" : "current"}`}><b>1. Изучить</b>текст, видео, схемы</div>
        <div className={`step ${step > 2 ? "done" : step === 2 ? "current" : ""}`}><b>2. Тест</b>нужно 100%</div>
        <div className={`step ${step > 3 ? "done" : step === 3 ? "current" : ""}`}><b>3–4. Понимание и практика</b>ответы и задание</div>
        <div className={`step ${p.status === "accepted" ? "done" : step === 5 ? "current" : ""}`}><b>5. Проверка</b>руководитель</div>
      </div>

      <div className="card">
        <h2>Шаг 1. Изучите пункт правил</h2>
        <Material lesson={lesson} />
      </div>

      {test.length > 0 && (
        <div className="card">
          <div className="card-title">
            <h2 style={{ margin: 0 }}>Шаг 2. Тест на понимание</h2>
            {p.test_passed && <span className="badge good">Пройден на 100%</span>}
          </div>
          {p.test_passed ? (
            <p className="muted">Тест пройден{p.test_attempts > 1 ? ` с ${p.test_attempts}-й попытки` : " с первой попытки"}.</p>
          ) : (
            <>
              <p className="muted small">Ситуации из жизни школы. Чтобы перейти дальше, нужно ответить правильно на все вопросы. Попыток — сколько угодно.</p>
              <TestForm action={submitTest} lessonId={lessonId} questions={testQs} attempts={p.test_attempts} />
            </>
          )}
        </div>
      )}

      {!submitted && (p.test_passed || !test.length) && (
        <AnswerForm
          action={submitAnswers}
          lessonId={lessonId}
          open={open.map((o) => ({ id: o.id, text: o.text }))}
          practice={lesson.practice}
          practiceFile={lesson.practice_file}
          uploads={uploadsEnabled()}
          prev={{ answers: p.answers, practice_text: p.practice_text, practice_file_url: p.practice_file_url }}
        />
      )}

      {submitted && (
        <div className="card">
          <h2>{p.status === "accepted" ? "Пункт принят ✓" : "Ответы на проверке"}</h2>
          {p.status === "submitted" && <p className="muted">Сдано {fmtDateTime(p.submitted_at)}. Руководитель проверит ответы и практическое задание. Следующий пункт уже открыт.</p>}
          {p.status === "accepted" && p.review_comment && <div className="alert good">💬 {p.review_comment}</div>}
          {open.map((o, i) => (
            <div key={o.id}>
              <div className="small"><b>{i + 1}. {o.text}</b></div>
              <div className="answer">{p.answers?.[o.id] || "—"}</div>
            </div>
          ))}
          {lesson.practice && (
            <>
              <div className="small"><b>Практическое задание</b></div>
              <div className="answer">
                {p.practice_text || "—"}
                {p.practice_file_url && (<><br /><a href={p.practice_file_url} target="_blank" rel="noopener">📎 Приложенный файл</a></>)}
              </div>
            </>
          )}
          {next && next.unlocked && (
            <Link className="btn" href={`/learn/${next.lesson.id}`}>Следующий пункт: {next.lesson.title} →</Link>
          )}
        </div>
      )}
    </main>
  );
}
