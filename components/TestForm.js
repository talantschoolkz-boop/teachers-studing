"use client";
import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";

export default function TestForm({ action, lessonId, questions, attempts }) {
  const [state, formAction, pending] = useActionState(action, null);
  const router = useRouter();
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);
  const wrong = new Set(state?.wrong || []);
  return (
    <form action={formAction} key={attempts}>
      <input type="hidden" name="lesson_id" value={lessonId} />
      {questions.map((qq, n) => (
        <div key={qq.id} className={`q ${wrong.has(qq.id) ? "wrong" : ""}`}>
          <div className="qt">
            {n + 1}. {qq.text}
          </div>
          {qq.kind === "multi" && <div className="hint" style={{ marginTop: -4, marginBottom: 6 }}>Выберите все правильные варианты</div>}
          {qq.options.map((o) => (
            <label key={o.i} className="opt">
              <input type={qq.kind === "multi" ? "checkbox" : "radio"} name={`q_${qq.id}`} value={o.i} />
              <span>{o.text}</span>
            </label>
          ))}
          {wrong.has(qq.id) && <div className="hint" style={{ color: "var(--bad)" }}>Здесь ошибка — перечитайте этот пункт правил.</div>}
        </div>
      ))}
      {state?.error && <div className="alert bad">{state.error}</div>}
      <button className="btn" disabled={pending}>{pending ? "Проверяем…" : "Проверить ответы"}</button>
      {attempts > 0 && <span className="muted small" style={{ marginLeft: 10 }}>Попыток: {attempts}</span>}
    </form>
  );
}
