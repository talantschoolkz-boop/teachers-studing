import { redirect } from "next/navigation";
import { hasDb, q } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import ActionForm from "@/components/ActionForm";
import { login } from "./actions";

export default async function LoginPage() {
  if (!hasDb()) redirect("/setup");
  const sql = await q();
  const [{ n }] = await sql`select count(*)::int n from users`;
  if (n === 0) redirect("/setup");
  if (await currentUser()) redirect("/");
  return (
    <main className="page">
      <div className="card auth">
        <h1>Вход</h1>
        <p className="muted">Платформа обучения сотрудников Talant School</p>
        <ActionForm action={login} submit="Войти">
          <label className="f"><span>Email</span><input type="email" name="email" required autoComplete="username" /></label>
          <label className="f"><span>Пароль</span><input type="password" name="password" required autoComplete="current-password" /></label>
        </ActionForm>
        <p className="muted small" style={{ marginTop: 14 }}>Забыли пароль? Обратитесь к администрации школы — вам выдадут новый.</p>
      </div>
    </main>
  );
}
