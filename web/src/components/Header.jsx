import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCatalog } from '../lib/catalog';
import { useConfirm } from './ConfirmDialog';

function Icon({ name }) {
  const paths = {
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19" /></>,
    moon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />,
    user: <><circle cx="12" cy="8" r="3.6" /><path d="M4.8 20c.9-3.6 3.7-5.4 7.2-5.4s6.3 1.8 7.2 5.4" /></>,
    menu: <path d="M4 7h16M4 12h16M4 17h16" />,
    close: <path d="M6 6l12 12M18 6L6 18" />,
    chevron: <path d="M6 9l6 6 6-6" />,
    logout: <><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 8l-4 4 4 4" /><path d="M6 12h9" /></>,
  };
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

const STAGE_LABELS = { prep: 'إعدادي', secondary: 'ثانوي' };

export default function Header() {
  const { user, isAdmin, logout, theme, toggleTheme } = useAuth();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [openStage, setOpenStage] = useState('');
  // the shared catalog: one request for the whole page, refetched when the
  // visitor or their grade changes
  const { grades: catalogGrades } = useCatalog();
  const grades = catalogGrades || [];

  const stages = ['prep', 'secondary']
    .map((key) => ({ key, label: STAGE_LABELS[key], items: grades.filter((grade) => grade.stage === key) }))
    .filter((stage) => stage.items.length > 0);

  const accountHref = isAdmin ? '/admin' : '/account';

  return (
    <header className="site-header">
      <div className="container header-inner">
        <button className="icon-btn menu-btn" type="button" onClick={() => setOpen((v) => !v)} aria-label="القائمة" aria-expanded={open}>
          <Icon name={open ? 'close' : 'menu'} />
        </button>

        <Link to="/" className="brand" onClick={() => setOpen(false)}>
          <img className="brand-mark" src="/logo.svg" alt="" width="38" height="38" aria-hidden="true" />
          <span className="brand-text">
            <strong>أبوالعنين أكاديمي</strong>
            <small>منصة العلوم</small>
          </span>
        </Link>

        <nav className={`nav ${open ? 'open' : ''}`} onClick={() => setOpen(false)}>
          <NavLink to="/" end>الرئيسية</NavLink>
          {stages.map((stage) => (
            <div className={`nav-group ${openStage === stage.key ? 'is-open' : ''}`} key={stage.key}>
              <button
                type="button"
                className="nav-group-btn"
                aria-expanded={openStage === stage.key}
                onClick={(event) => {
                  event.stopPropagation();
                  setOpenStage((current) => (current === stage.key ? '' : stage.key));
                }}
              >
                {stage.label}
                <Icon name="chevron" />
              </button>
              <div className="nav-menu">
                {stage.items.map((grade) => (
                  <Link key={grade.slug} to={`/grade/${grade.slug}`} className="nav-menu-item">
                    <span>{grade.title}</span>
                    <span className="small muted">
                      {grade.subjects.length === 0 ? 'قريب' : `${grade.subjects.length} مادة`}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
          <NavLink to="/stages">كل الصفوف</NavLink>
          <NavLink to="/about">عن المستر</NavLink>
          {user ? <NavLink to="/account">حسابي</NavLink> : null}
          {isAdmin ? <NavLink to="/admin">لوحة التحكم</NavLink> : null}
        </nav>

        <div className="header-actions">
          <button className="icon-btn" type="button" onClick={toggleTheme} aria-label="الوضع الليلي">
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          {user ? (
            <div className="user-chip">
              <Link
                to={accountHref}
                className="avatar-link"
                aria-label={isAdmin ? 'لوحة المستر' : 'حسابي'}
                title={isAdmin ? 'لوحة المستر' : 'حسابي'}
              >
                <span className="avatar" style={{ background: user.avatarColor }}>
                  {user.name.trim().charAt(0)}
                </span>
              </Link>
              <button
                type="button"
                className="icon-btn logout-btn"
                aria-label="تسجيل الخروج"
                title="تسجيل الخروج"
                onClick={async () => {
                  // logging out by accident costs the student their place in a quiz:
                  // ask first, and the tap target is a full 44px like every other button
                  const sure = await confirm({
                    title: 'تسجيل الخروج من حسابك؟',
                    body: 'لو كنت في نص كويز أو امتحان، الوقت بيكمل. الإجابات المحفوظة بتفضل في مكانها.',
                    confirmLabel: 'أيوه، اخرج',
                  });
                  if (!sure) return;
                  logout();
                  navigate('/');
                }}
              >
                <Icon name="logout" />
                <span className="logout-label">خروج</span>
              </button>
            </div>
          ) : (
            <Link to="/login" className="btn btn-sm">
              <Icon name="user" />
              دخول
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
