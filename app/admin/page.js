import Link from "next/link";
import { requireUser, can } from "@/lib/auth";
import { q } from "@/lib/db";
import { loadWorld, buildTrack, indexWorld, fmtDate, today } from "@/lib/data";
import { Progress } from "@/components/ui";

export const dynamic = "force-dynamic";

function pct(a, b) {
  return b ? Math.round((a / b) * 100) : 0;
}

function HBar({ rows }) {
  return (
    <div className="hbar">
      {rows.map((r) => (
        <div key={r.key} style={{ display: "contents" }}>
          <div className="lbl" title={r.label}>{r.href ? <Link href={r.href}>{r.label}</Link> : r.label}</div>
          <div className="bar" data-tip={r.tip}>
            {r.a > 0 && <i className="a" style={{ width: `${r.a}%` }} />}
            {r.s > 0 && <i className="s" style={{ width: `${r.s}%` }} />}
          </div>
          <div className="val">{r.a}%</div>
        </div>
      ))}
    </div>
  );
}

export default async function Dashboard({ searchParams }) {
  await requireUser(can.dashboard);
  const sp = await searchParams;
  const gFilter = sp?.g ? Number(sp.g) : null;
  const sql = await q();
  const w = await loadWorld(sql);
  const idx = indexWorld(w);
  const t = today();

  const people = w.users
    .filter((u) => u.active)
    .filter((u) => !gFilter || (idx.groupsByUser.get(u.id) || []).includes(gFilter))
    .map((u) => ({ u, tr: buildTrack(w, u.id) }))
    .filter((x) => x.tr.totals.total > 0);

  const n = people.length;
  const avg = n ? Math.round(people.reduce((s, x) => s + x.tr.pct, 0) / n) : 0;
  const finished = people.filter((x) => x.tr.totals.accepted === x.tr.totals.total).length;
  const overdue = people.filter((x) => x.tr.overdue);
  const pending = people.reduce((s, x) => s + x.tr.totals.submitted, 0);
  const returned = people.reduce((s, x) => s + x.tr.totals.retake + x.tr.totals.rework, 0);
  const notStarted = people.filter((x) => x.tr.totals.done === 0 && !x.tr.courses.some((c) => c.lessons.some((l) => l.prog))).length;

  // По курсам
  const courseAgg = new Map();
  for (const { tr } of people) {
    for (const c of tr.courses) {
      const a = courseAgg.get(c.course.id) || { course: c.course, total: 0, acc: 0, sub: 0, people: 0, done: 0, deadline: c.deadline };
      a.total += c.counts.total;
      a.acc += c.counts.accepted;
      a.sub += c.counts.done - c.counts.accepted;
      a.people += 1;
      if (c.counts.total && c.counts.accepted === c.counts.total) a.done += 1;
      courseAgg.set(c.course.id, a);
    }
  }
  const courseRows = [...courseAgg.values()]
    .sort((x, y) => x.course.position - y.course.position)
    .map((a) => ({
      key: a.course.id,
      label: a.course.title,
      a: pct(a.acc, a.total),
      s: pct(a.sub, a.total),
      tip: `${a.course.title}\nПринято: ${pct(a.acc, a.total)}%  ·  на проверке: ${pct(a.sub, a.total)}%\nПрошли полностью: ${a.done} из ${a.people} чел.`,
    }));

  // По группам
  const groupRows = w.groups
    .map((g) => {
      const members = people.filter((x) => (idx.groupsByUser.get(x.u.id) || []).includes(g.id));
      const total = members.reduce((s, x) => s + x.tr.totals.total, 0);
      const acc = members.reduce((s, x) => s + x.tr.totals.accepted, 0);
      const sub = members.reduce((s, x) => s + x.tr.totals.submitted, 0);
      return {
        key: g.id,
        label: `${g.name} (${members.length})`,
        href: `/admin?g=${g.id}`,
        a: pct(acc, total),
        s: pct(sub, total),
        tip: `${g.name}: ${members.length} чел.\nПринято: ${pct(acc, total)}%  ·  на проверке: ${pct(sub, total)}%`,
        n: members.length,
      };
    })
    .filter((r) => r.n > 0);

  // Активность по неделям (последние 8 недель)
  const ids = people.map((x) => x.u.id);
  const weekly = ids.length
    ? await sql`
      select date_trunc('week', created_at + interval '5 hours')::date as wk, count(*)::int as n
      from history where event = 'submitted' and user_id = any(${ids})
        and created_at > now() - interval '56 days'
      group by 1 order by 1`
    : [];
  const weeks = [];
  const monday = new Date(t + "T00:00:00Z");
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  for (let i = 7; i >= 0; i--) {
    const d = new Date(monday);
    d.setUTCDate(d.getUTCDate() - i * 7);
    const key = d.toISOString().slice(0, 10);
    const found = weekly.find((r) => new Date(r.wk).toISOString().slice(0, 10) === key);
    weeks.push({ key, n: found ? found.n : 0 });
  }
  const maxW = Math.max(1, ...weeks.map((x) => x.n));

  // Сложные пункты
  const hard = ids.length
    ? await sql`
      select l.id, l.title, c.title as course,
             round(avg(p.test_attempts) filter (where p.test_passed), 1) as avg_attempts,
             count(*) filter (where p.test_passed)::int as passed,
             (select count(*)::int from returns r where r.lesson_id = l.id and r.user_id = any(${ids})) as returns
      from progress p join lessons l on l.id = p.lesson_id join courses c on c.id = l.course_id
      where p.user_id = any(${ids})
      group by l.id, l.title, c.title
      having count(*) filter (where p.test_passed) > 0
      order by avg(p.test_attempts) filter (where p.test_passed) desc nulls last, returns desc
      limit 8`
    : [];
  const violations = ids.length
    ? await sql`
      select l.id, l.title, count(*)::int n from returns r join lessons l on l.id = r.lesson_id
      where r.kind = 'retake' and r.user_id = any(${ids})
      group by l.id, l.title order by n desc limit 6`
    : [];

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>Статистика обучения</h1>
          <p className="muted">Кто сколько прошёл, кто отстаёт и какие правила даются труднее всего.</p>
        </div>
        <Link href="/admin/people" className="btn secondary">Все сотрудники →</Link>
      </div>

      <div className="pill-tabs">
        <Link href="/admin" className={!gFilter ? "active" : ""}>Все группы</Link>
        {w.groups.map((g) => (
          <Link key={g.id} href={`/admin?g=${g.id}`} className={gFilter === g.id ? "active" : ""}>{g.name}</Link>
        ))}
      </div>

      <div className="kpis">
        <div className="kpi"><div className="v">{n}</div><div className="l">сотрудников обучаются</div></div>
        <div className="kpi"><div className="v">{avg}%</div><div className="l">средний прогресс (принято)</div></div>
        <div className="kpi"><div className="v">{finished}</div><div className="l">прошли всё полностью</div></div>
        <div className={`kpi ${overdue.length ? "bad" : ""}`}><div className="v">{overdue.length}</div><div className="l">с просроченными сроками</div></div>
        <div className={`kpi ${pending ? "warn" : ""}`}><div className="v">{pending}</div><div className="l">заданий ждут проверки</div></div>
        <div className="kpi"><div className="v">{returned}</div><div className="l">на доработке / переизучении</div></div>
        <div className="kpi"><div className="v">{notStarted}</div><div className="l">ещё не начали</div></div>
      </div>

      {n === 0 ? (
        <div className="card empty">
          Пока нет сотрудников в обучении. <Link href="/admin/people">Добавьте сотрудников</Link> и назначьте им группы.
        </div>
      ) : (
        <>
          <div className="grid cols-2">
            <div className="card">
              <h2>Прогресс по курсам</h2>
              <div className="legend">
                <span><i style={{ background: "var(--seq-strong)" }} />Принято</span>
                <span><i style={{ background: "var(--seq-mid)" }} />На проверке</span>
                <span><i style={{ background: "var(--track)" }} />Не пройдено</span>
              </div>
              <HBar rows={courseRows} />
            </div>
            <div className="card">
              <h2>Прогресс по группам</h2>
              <div className="legend">
                <span><i style={{ background: "var(--seq-strong)" }} />Принято</span>
                <span><i style={{ background: "var(--seq-mid)" }} />На проверке</span>
              </div>
              <HBar rows={groupRows} />
              <h2 style={{ marginTop: 24 }}>Сдано пунктов по неделям</h2>
              <div className="cols">
                {weeks.map((x) => (
                  <div className="c" key={x.key} data-tip={`Неделя с ${fmtDate(x.key)}: ${x.n}`}>
                    <span className="n">{x.n || ""}</span>
                    <i style={{ height: `${(x.n / maxW) * 100}%` }} />
                  </div>
                ))}
              </div>
              <div className="cols-x">{weeks.map((x) => <span key={x.key}>{fmtDate(x.key).slice(0, 5)}</span>)}</div>
            </div>
          </div>

          <div className="grid cols-2">
            <div className="card">
              <h2>Нужно внимание: просрочки</h2>
              {overdue.length === 0 ? (
                <div className="empty">Просрочек нет</div>
              ) : (
                <table className="t">
                  <tbody>
                    {overdue.slice(0, 15).map(({ u, tr }) => {
                      const oc = tr.courses.filter((c) => c.overdue);
                      const ol = tr.attention.filter((a) => a.overdue);
                      return (
                        <tr key={u.id}>
                          <td><Link href={`/admin/people/${u.id}`}><b>{u.name}</b></Link><div className="muted small">{u.position}</div></td>
                          <td className="small">
                            {oc.map((c) => <div key={c.course.id}>{c.course.title}: {c.counts.done}/{c.counts.total}, срок {fmtDate(c.deadline)}</div>)}
                            {ol.map((a) => <div key={a.lesson.id} style={{ color: "var(--bad)" }}>Возврат: {a.lesson.title} (до {fmtDate(a.due)})</div>)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
            <div className="card">
              <h2>Какие пункты даются труднее</h2>
              <p className="muted small">Среднее число попыток теста до 100% и количество возвратов.</p>
              {hard.length === 0 ? (
                <div className="empty">Данных пока нет</div>
              ) : (
                <table className="t">
                  <thead><tr><th>Пункт</th><th>Попыток</th><th>Возвратов</th></tr></thead>
                  <tbody>
                    {hard.map((h) => (
                      <tr key={h.id}>
                        <td>{h.title}<div className="muted small">{h.course}</div></td>
                        <td>{h.avg_attempts}</td>
                        <td>{h.returns}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {violations.length > 0 && (
                <>
                  <h3 style={{ marginTop: 18 }}>Чаще всего возвращали на переизучение</h3>
                  {violations.map((v) => (
                    <div key={v.id} className="row between small" style={{ padding: "3px 0" }}><span>{v.title}</span><b>{v.n}</b></div>
                  ))}
                </>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-title">
              <h2 style={{ margin: 0 }}>Отстающие</h2>
              <Link href="/admin/people" className="small">Полный список →</Link>
            </div>
            <table className="t">
              <tbody>
                {[...people].sort((a, b) => a.tr.pctDone - b.tr.pctDone).slice(0, 10).map(({ u, tr }) => (
                  <tr key={u.id}>
                    <td style={{ width: "40%" }}><Link href={`/admin/people/${u.id}`}>{u.name}</Link><div className="muted small">{u.position}</div></td>
                    <td><Progress accepted={tr.totals.accepted} submitted={tr.totals.submitted} total={tr.totals.total} /></td>
                    <td className="small" style={{ whiteSpace: "nowrap" }}>{tr.totals.accepted}/{tr.totals.total} принято</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </main>
  );
}
