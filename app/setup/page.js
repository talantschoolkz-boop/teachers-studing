import { redirect } from "next/navigation";
import { hasDb, q } from "@/lib/db";
import ActionForm from "@/components/ActionForm";
import { setupDirector } from "@/app/login/actions";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if (!hasDb()) {
    return (
      <main className="page narrow">
        <div className="card">
          <h1>Почти готово: подключите базу данных</h1>
          <p>Сайт работает, но ему нужна база данных, чтобы хранить сотрудников и результаты обучения.</p>
          <ol>
            <li>Откройте проект в Vercel → вкладка <b>Storage</b>.</li>
            <li>Нажмите <b>Create Database</b> → выберите <b>Neon (Postgres)</b> → бесплатный план → <b>Create</b>.</li>
            <li>Подключите базу к проекту (<b>Connect Project</b>).</li>
            <li>Откройте вкладку <b>Deployments</b> → у последнего развёртывания нажмите «⋯» → <b>Redeploy</b>.</li>
          </ol>
          <p className="muted">После этого обновите эту страницу — появится форма создания аккаунта директора.</p>
        </div>
      </main>
    );
  }
  let n = 0;
  let error = null;
  try {
    const sql = await q();
    [{ n }] = await sql`select count(*)::int n from users`;
  } catch (e) {
    error = String(e.message || e);
  }
  if (error) {
    return (
      <main className="page narrow">
        <div className="card"><h1>Не удаётся подключиться к базе</h1><p className="alert bad">{error}</p></div>
      </main>
    );
  }
  if (n > 0) redirect("/login");
  return (
    <main className="page">
      <div className="card auth">
        <h1>Первый запуск</h1>
        <p className="muted">Создайте аккаунт директора. Программа обучения по вашим правилам загрузится автоматически.</p>
        <ActionForm action={setupDirector} submit="Создать и войти">
          <label className="f"><span>Ваше имя</span><input type="text" name="name" required /></label>
          <label className="f"><span>Email (логин)</span><input type="email" name="email" required /></label>
          <label className="f"><span>Пароль (не короче 8 символов)</span><input type="password" name="password" minLength={8} required /></label>
        </ActionForm>
      </div>
    </main>
  );
}
