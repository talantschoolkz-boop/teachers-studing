import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser, can } from "@/lib/auth";
import { q } from "@/lib/db";
import { uploadsEnabled } from "@/lib/upload";
import ActionForm from "@/components/ActionForm";
import FileInput from "@/components/FileInput";
import Material from "@/components/Material";
import { updateLesson, saveQuestion, deleteQuestion, deleteLesson } from "../../actions";

export const dynamic = "force-dynamic";

function optionsText(opts) {
  return (opts || []).map((o) => (o.correct ? "* " : "") + o.text).join("\n");
}

function QuestionFields({ qq, lessonId }) {
  const isOpen = qq?.kind === "open";
  return (
    <>
      <input type="hidden" name="lesson_id" value={lessonId} />
      {qq && <input type="hidden" name="id" value={qq.id} />}
      {qq ? (
        <input type="hidden" name="kind" value={isOpen ? "open" : "test"} />
      ) : (
        <label className="f"><span>Тип</span>
          <select name="kind" defaultValue="test">
            <option value="test">Тестовый вопрос (варианты ответа)</option>
            <option value="open">Вопрос на понимание (развёрнутый ответ)</option>
          </select>
        </label>
      )}
      <label className="f"><span>Вопрос</span><textarea name="text" defaultValue={qq?.text || ""} style={{ minHeight: 60 }} required /></label>
      {!isOpen && (
        <>
          <label className="f">
            <span>Варианты — каждый с новой строки; правильные отметьте * в начале (можно несколько)</span>
            <textarea name="options" defaultValue={optionsText(qq?.options)} style={{ minHeight: 100 }} placeholder={"* Правильный ответ\nНеправильный ответ\nЕщё вариант"} />
          </label>
          <label className="f"><span>Пояснение (для себя)</span><input type="text" name="explanation" defaultValue={qq?.explanation || ""} /></label>
        </>
      )}
    </>
  );
}

export default async function LessonEdit({ params, searchParams }) {
  const { id } = await params;
  const sp = await searchParams;
  await requireUser(can.manage);
  const sql = await q();
  const [l] = await sql`select l.*, c.title as course from lessons l join courses c on c.id = l.course_id where l.id = ${Number(id)}`;
  if (!l) notFound();
  const questions = await sql`select * from questions where lesson_id = ${l.id} order by position, id`;
  const open = questions.filter((x) => x.kind === "open");
  const test = questions.filter((x) => x.kind !== "open");
  const uploads = uploadsEnabled();
  const preview = sp?.preview === "1";

  return (
    <main className="page">
      <p className="small"><Link href={`/admin/content/${l.course_id}`}>← {l.course}</Link></p>
      <div className="page-head">
        <h1>{l.title}</h1>
        <Link className="btn secondary" href={preview ? `/admin/lesson/${l.id}` : `/admin/lesson/${l.id}?preview=1`}>
          {preview ? "Закрыть предпросмотр" : "👁 Как видит сотрудник"}
        </Link>
      </div>
      {preview && (
        <div className="card" style={{ borderColor: "var(--brand)" }}>
          <Material lesson={l} />
        </div>
      )}

      <div className="grid cols-2" style={{ alignItems: "start" }}>
        <div className="card">
          <h2>Материал пункта</h2>
          <ActionForm action={updateLesson} submit="Сохранить пункт">
            <input type="hidden" name="id" value={l.id} />
            <label className="f"><span>Название</span><input type="text" name="title" defaultValue={l.title} required /></label>
            <label className="f"><span>Источник (пункт документа)</span><input type="text" name="source" defaultValue={l.source} /></label>
            <label className="f"><span>Зачем это нужно (одна фраза)</span><input type="text" name="goal" defaultValue={l.goal} /></label>
            <label className="f">
              <span>Текст</span>
              <textarea className="big" name="body" defaultValue={l.body} />
              <span className="muted small" style={{ fontWeight: 400 }}>
                Разметка: <code>## Заголовок</code>, <code>- пункт списка</code>, <code>1. нумерованный</code>, <code>**жирный**</code>, <code>&gt; выделенный блок</code>, пустая строка — новый абзац.
              </span>
            </label>
            <label className="f">
              <span>Видео — ссылка YouTube, Google Диск или Vimeo</span>
              <input type="url" name="video_url" defaultValue={l.video_url} placeholder="https://youtu.be/…" />
              <span className="muted small" style={{ fontWeight: 400 }}>Совет: загрузите видео на YouTube с доступом «по ссылке» и вставьте ссылку сюда.</span>
            </label>
            <div className="f">
              <span style={{ fontWeight: 600, fontSize: 13 }}>Схема / картинка</span>
              {uploads && <FileInput name="image_file" accept="image/*" />}
              <input type="url" name="image_url" defaultValue={l.image_url} placeholder={uploads ? "…или ссылка на картинку" : "Ссылка на картинку"} style={{ marginTop: 6 }} />
            </div>
            <div className="f">
              <span style={{ fontWeight: 600, fontSize: 13 }}>Доп. материал (PDF, презентация, документ)</span>
              {uploads && <FileInput name="attachment_file" />}
              <input type="url" name="attachment_url" defaultValue={l.attachment_url} placeholder={uploads ? "…или ссылка" : "Ссылка на файл"} style={{ marginTop: 6 }} />
            </div>
            <label className="f"><span>Практическое задание</span><textarea name="practice" defaultValue={l.practice} style={{ minHeight: 110 }} /></label>
            <label className="f row"><input type="checkbox" name="practice_file" defaultChecked={l.practice_file} style={{ width: "auto" }} /> Обязательно приложить фото/файл</label>
          </ActionForm>
          {!uploads && <p className="muted small">Загрузка файлов с компьютера включится после подключения хранилища Vercel Blob. Пока можно вставлять ссылки.</p>}
        </div>

        <div>
          <div className="card">
            <h2>Тест ({test.length})</h2>
            <p className="muted small">Сотрудник должен ответить на все вопросы правильно. Варианты перемешиваются при каждой попытке.</p>
            {test.map((qq, i) => (
              <details className="box" key={qq.id}>
                <summary>{i + 1}. {qq.text}</summary>
                <ActionForm action={saveQuestion} submit="Сохранить" btnClass="btn sm">
                  <QuestionFields qq={qq} lessonId={l.id} />
                </ActionForm>
                <form action={deleteQuestion} style={{ marginTop: 8 }}>
                  <input type="hidden" name="id" value={qq.id} />
                  <button className="btn ghost sm">Удалить вопрос</button>
                </form>
              </details>
            ))}
          </div>
          <div className="card">
            <h2>Вопросы на понимание ({open.length})</h2>
            <p className="muted small">Развёрнутый ответ своими словами. Читает проверяющий.</p>
            {open.map((qq, i) => (
              <details className="box" key={qq.id}>
                <summary>{i + 1}. {qq.text}</summary>
                <ActionForm action={saveQuestion} submit="Сохранить" btnClass="btn sm">
                  <QuestionFields qq={qq} lessonId={l.id} />
                </ActionForm>
                <form action={deleteQuestion} style={{ marginTop: 8 }}>
                  <input type="hidden" name="id" value={qq.id} />
                  <button className="btn ghost sm">Удалить вопрос</button>
                </form>
              </details>
            ))}
          </div>
          <div className="card">
            <h2>Добавить вопрос</h2>
            <ActionForm action={saveQuestion} submit="Добавить">
              <QuestionFields lessonId={l.id} />
            </ActionForm>
          </div>
          <form action={deleteLesson} className="card tight">
            <input type="hidden" name="id" value={l.id} />
            <details>
              <summary className="small muted" style={{ cursor: "pointer" }}>Удалить пункт</summary>
              <p className="small">Удалятся вопросы и результаты сотрудников по этому пункту.</p>
              <button className="btn danger sm">Удалить навсегда</button>
            </details>
          </form>
        </div>
      </div>
    </main>
  );
}
