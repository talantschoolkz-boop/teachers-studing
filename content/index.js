import common from "./01-common";
import pedagog from "./02-pedagog";
import teacher from "./03-teacher";
import klass from "./04-class";
import dop from "./05-dop";

export const GROUPS = [
  { code: "admin_staff", name: "Административный сотрудник" },
  { code: "teacher_primary", name: "Учитель начальных классов (1–4)" },
  { code: "teacher_middle", name: "Учитель-предметник 5–9 классов" },
  { code: "teacher_high", name: "Учитель-предметник 10–11 классов" },
  { code: "class_primary", name: "Классный руководитель 1–4 классов" },
  { code: "class_middle", name: "Классный руководитель 5–9 классов" },
  { code: "class_high", name: "Классный руководитель 10–11 классов" },
  { code: "dop_subject", name: "Педагог доп. предметных занятий" },
  { code: "dop_club", name: "Педагог кружка / секции" },
  { code: "selfprep", name: "Педагог самоподготовки" },
];

export const COURSES = [common, pedagog, ...teacher, ...klass, ...dop];

export async function seedContent(sql) {
  const existing = await sql`select count(*)::int as n from courses`;
  const groupIds = {};
  for (const [i, g] of GROUPS.entries()) {
    const [row] = await sql`
      insert into groups (code, name, position) values (${g.code}, ${g.name}, ${i})
      on conflict (code) do update set code = excluded.code
      returning id`;
    groupIds[g.code] = row.id;
  }
  if (existing[0].n > 0) return { skipped: true };

  await sql.begin(async (tx) => {
    for (const [ci, c] of COURSES.entries()) {
      const [course] = await tx`
        insert into courses (title, description, position)
        values (${c.title}, ${c.description || ""}, ${(ci + 1) * 10}) returning id`;
      const codes = c.groups === "all" ? GROUPS.map((g) => g.code) : c.groups;
      for (const code of codes) {
        await tx`insert into course_groups (course_id, group_id) values (${course.id}, ${groupIds[code]})`;
      }
      for (const [li, l] of c.lessons.entries()) {
        const [lesson] = await tx`
          insert into lessons (course_id, position, title, source, goal, body, practice, practice_file)
          values (${course.id}, ${(li + 1) * 10}, ${l.title}, ${l.source || ""}, ${l.goal || ""},
                  ${l.body || ""}, ${l.practice || ""}, ${Boolean(l.file)})
          returning id`;
        let pos = 0;
        for (const text of l.open || []) {
          await tx`insert into questions (lesson_id, kind, text, position) values (${lesson.id}, 'open', ${text}, ${pos++})`;
        }
        for (const t of l.test || []) {
          const correct = Array.isArray(t.a) ? t.a : [t.a];
          const options = t.o.map((text, i) => ({ text, correct: correct.includes(i) }));
          const kind = correct.length > 1 ? "multi" : "single";
          await tx`insert into questions (lesson_id, kind, text, options, explanation, position)
                   values (${lesson.id}, ${kind}, ${t.q}, ${tx.json(options)}, ${t.e || ""}, ${pos++})`;
        }
      }
    }
  });
  return { skipped: false };
}
