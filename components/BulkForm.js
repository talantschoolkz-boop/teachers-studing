"use client";
import { useActionState } from "react";

export default function BulkForm({ action, groups }) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction}>
      <label className="f">
        <span>Список: каждая строка — «ФИО; email; должность»</span>
        <textarea name="list" style={{ minHeight: 150 }} placeholder={"Иванова Айгуль Сериковна; aigul@talant.kz; учитель математики\nСериков Арман; arman@talant.kz; классный руководитель 5А"} />
      </label>
      <div className="f">
        <span style={{ fontWeight: 600, fontSize: 13 }}>Группы для всех из списка</span>
        <div className="checks">
          {groups.map((g) => (
            <label key={g.id}><input type="checkbox" name="groups" value={g.id} /> {g.name}</label>
          ))}
        </div>
      </div>
      <button className="btn" disabled={pending}>{pending ? "Создаём…" : "Создать аккаунты"}</button>
      {state?.errors?.length > 0 && <div className="alert warn">{state.errors.map((e, i) => <div key={i}>{e}</div>)}</div>}
      {state?.created?.length > 0 && (
        <div className="alert good" style={{ color: "var(--text)" }}>
          <b>Создано: {state.created.length}.</b> Сохраните пароли сейчас — они показываются один раз (потом можно только выдать новый).
          <table className="t" style={{ marginTop: 8 }}>
            <thead><tr><th>ФИО</th><th>Логин</th><th>Пароль</th></tr></thead>
            <tbody>
              {state.created.map((c) => (
                <tr key={c.email}><td>{c.name}</td><td>{c.email}</td><td><code className="pw">{c.password}</code></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </form>
  );
}
