import { Link } from 'react-router-dom';

/** 4300800 -> «4.2 ميجا» */
export function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (!value) return '0 كيلو';
  if (value < 1024 * 1024) return `${Math.max(1, Math.round(value / 1024))} كيلو`;
  return `${(value / (1024 * 1024)).toFixed(1)} ميجا`;
}

export function Progress({ value = 0, color }) {
  return (
    <span className="progress" aria-label={`${value}%`}>
      <span className="progress-fill" style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: color }} />
    </span>
  );
}

export function Empty({ title, body, action }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      {body ? <p>{body}</p> : null}
      {action}
    </div>
  );
}

export function Badge({ children, tone = 'neutral' }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Spinner({ label = 'بيحمّل…' }) {
  return <div className="page-loading">{label}</div>;
}

export function Crumb({ items }) {
  return (
    <nav className="crumb" aria-label="مسار">
      {items.map((item, index) => (
        <span key={`${item.label}-${index}`}>
          {item.to ? <Link to={item.to}>{item.label}</Link> : <span>{item.label}</span>}
          {index < items.length - 1 ? <i aria-hidden="true">/</i> : null}
        </span>
      ))}
    </nav>
  );
}

export const SECTION_LABELS = { week: 'أسبوع', month: 'شهر', workshop: 'ورشة', summary: 'ملخص', exam: 'امتحان' };
export const KIND_LABELS = { quiz: 'كويز', homework: 'واجب', exam: 'امتحان' };
export const KIND_TONE = { quiz: 'teal', homework: 'amber', exam: 'rose' };

// Arabic dates print with bidi marks that flip the day and the year inside an RTL
// paragraph, so every date we show is built here and rendered in an LTR isolate.
export function formatDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const day = `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const suffix = hours < 12 ? 'ص' : 'م';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${day} · ${hour12}:${minutes} ${suffix}`;
}

export function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
}
