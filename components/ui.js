import { STATUS } from "@/lib/data";

export function StatusBadge({ state }) {
  const s = STATUS[state] || STATUS.new;
  return <span className={`badge ${s.tone}`}>{s.label}</span>;
}

export function Progress({ accepted, submitted = 0, total }) {
  const a = total ? (accepted / total) * 100 : 0;
  const s = total ? (submitted / total) * 100 : 0;
  return (
    <div className="progress" title={`Принято ${accepted} из ${total}${submitted ? `, на проверке ${submitted}` : ""}`}>
      {a > 0 && <i className="a" style={{ width: `${a}%` }} />}
      {s > 0 && <i className="s" style={{ width: `${s}%` }} />}
    </div>
  );
}

export function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
