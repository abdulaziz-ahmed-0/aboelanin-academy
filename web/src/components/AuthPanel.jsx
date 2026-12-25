import { Link } from 'react-router-dom';

/** The branded half of the login and register screens. */
export default function AuthPanel({ title, body, points = [] }) {
  return (
    <aside className="auth-panel">
      <div className="auth-panel-inner">
        <Link to="/" className="auth-brand">
          <img className="brand-mark" src="/logo.svg" alt="" width="38" height="38" aria-hidden="true" />
          <span className="brand-text">
            <strong>أبوالعنين أكاديمي</strong>
            <small>منصة العلوم</small>
          </span>
        </Link>

        <h2>{title}</h2>
        <p>{body}</p>

        {points.length ? (
          <ul className="auth-points">
            {points.map((point) => (
              <li key={point}>
                <span className="auth-tick" aria-hidden="true">✓</span>
                {point}
              </li>
            ))}
          </ul>
        ) : null}

        <div className="auth-panel-foot">
          <span>إعدادي وثانوي</span>
          <span aria-hidden="true">·</span>
          <span>مجاني دلوقتي</span>
        </div>
      </div>
    </aside>
  );
}
