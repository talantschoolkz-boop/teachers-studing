"use client";
import { useActionState } from "react";

// Форма с сообщением об ошибке/успехе от серверного действия
export default function ActionForm({ action, children, submit = "Сохранить", className = "", btnClass = "btn", confirm }) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form
      action={formAction}
      className={className}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {children}
      {state?.error && <div className="alert bad">{state.error}</div>}
      {state?.ok && <div className="alert good">{state.ok}</div>}
      {submit && (
        <button className={btnClass} disabled={pending}>
          {pending ? "Подождите…" : submit}
        </button>
      )}
    </form>
  );
}
