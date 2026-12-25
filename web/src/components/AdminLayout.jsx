import { NavLink, Outlet } from 'react-router-dom';

const LINKS = [
  { to: '/admin', label: 'نظرة عامة', end: true },
  { to: '/admin/lessons', label: 'الدروس' },
  { to: '/admin/questions', label: 'بنك الأسئلة' },
  { to: '/admin/quizzes', label: 'الكويزات' },
  { to: '/admin/review', label: 'محتاج تصحيح' },
  { to: '/admin/students', label: 'الطلاب' },
];

export default function AdminLayout() {
  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <span className="eyebrow">لوحة المستر</span>
          <h1>إدارة المنصة</h1>
        </div>
      </div>
      <div className="admin-layout">
        <nav className="admin-nav">
          {LINKS.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end} className={({ isActive }) => (isActive ? 'active' : '')}>
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div>
          <Outlet />
        </div>
      </div>
    </div>
  );
}
