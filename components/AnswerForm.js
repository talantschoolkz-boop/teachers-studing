"use client";
import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import FileInput from "./FileInput";

export default function AnswerForm({ action, lessonId, open, practice, practiceFile, prev, uploads }) {
  const [state, formAction, pending] = useActionState(action, null);
  const router = useRouter();
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);
  return (
    <form action={formAction}>
      <input type="hidden" name="lesson_id" value={lessonId} />
      {open.length > 0 && (
        <div className="card">
          <h2>Шаг 3. Вопросы на понимание</h2>
          <p className="muted small">Отвечайте своими словами, с примерами из своей работы. Ответы читает руководитель.</p>
          {open.map((o, i) => (
            <label key={o.id} className="f">
              <span>{i + 1}. {o.text}</span>
              <textarea name={`open_${o.id}`} defaultValue={prev.answers?.[o.id] || ""} required minLength={20} />
            </label>
          ))}
        </div>
      )}
      {practice && (
        <div className="card">
          <h2>Шаг 4. Практическое задание</h2>
          <div className="callout"><p>{practice}</p></div>
          <label className="f">
            <span>Описание выполнения</span>
            <textarea name="practice_text" defaultValue={prev.practice_text || ""} style={{ minHeight: 140 }} />
          </label>
          <div className="grid cols-2">
            {uploads && (
              <label className="f">
                <span>Фото или файл {practiceFile ? "(обязательно)" : "(по желанию)"}</span>
                <FileInput name="practice_file" />
              </label>
            )}
            <label className="f">
              <span>{uploads ? "…или ссылка (Google Диск и т. п.)" : `Ссылка на фото/файл (Google Диск и т. п.)${practiceFile ? " — обязательно" : ""}`}</span>
              <input type="url" name="practice_link" placeholder="https://" defaultValue={prev.practice_file_url && !prev.practice_file_url.includes("blob.vercel-storage") ? prev.practice_file_url : ""} />
            </label>
          </div>
          {prev.practice_file_url && (
            <p className="small">Ранее приложено: <a href={prev.practice_file_url} target="_blank" rel="noopener">открыть файл</a></p>
          )}
        </div>
      )}
      {state?.error && <div className="alert bad">{state.error}</div>}
      <button className="btn" disabled={pending}>{pending ? "Отправляем…" : "Сдать на проверку"}</button>
    </form>
  );
}
