import { requireUser, ROLES } from "@/lib/auth";
import ActionForm from "@/components/ActionForm";
import { changePassword } from "@/app/login/actions";

export default async function Account() {
  const u = await requireUser();
  return (
    <main className="page narrow">
      <h1>{u.name}</h1>
      <p className="muted">{u.email} · {u.position || ROLES[u.role]}</p>
      <div className="card" style={{ maxWidth: 460 }}>
        <h2>Сменить пароль</h2>
        <ActionForm action={changePassword} submit="Сменить пароль">
          <label className="f"><span>Текущий пароль</span><input type="password" name="old" required /></label>
          <label className="f"><span>Новый пароль</span><input type="password" name="p1" minLength={8} required /></label>
          <label className="f"><span>Повторите новый пароль</span><input type="password" name="p2" minLength={8} required /></label>
        </ActionForm>
      </div>
    </main>
  );
}
