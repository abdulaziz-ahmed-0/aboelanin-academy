import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCatalog } from '../lib/catalog';
import { CONTACT, LTR_ISOLATE } from '../lib/contact';

export default function Footer() {
  const { user, isAdmin } = useAuth();
  // the catalog is already filtered for a student, so their footer shows their grade only
  const { grades: catalogGrades } = useCatalog();
  // every grade the catalog knows, in its order: a grade added in the admin area shows up here too
  const grades = (catalogGrades || []).slice(0, 12);
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div>
          <div className="brand brand-footer">
            <img className="brand-mark" src="/logo.svg" alt="" width="38" height="38" aria-hidden="true" />
            <span className="brand-text">
              <strong>أبوالعنين أكاديمي</strong>
              <small>منصة العلوم</small>
            </span>
          </div>
          <p className="muted small">
            علوم المرحلة الإعدادية والمرحلة الثانوية: شرح، ومذكرة، وكويز في مكان واحد.
          </p>
        </div>
        <div>
          <h3>الصفوف</h3>
          <ul>
            {grades.map((grade) => (
              <li key={grade.slug}><Link to={`/grade/${grade.slug}`}>{grade.title}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <h3>المنصة</h3>
          <ul>
            <li><Link to="/about">عن المستر</Link></li>
            <li><Link to="/account">حسابي</Link></li>
            {user ? (
              isAdmin ? <li><Link to="/admin">لوحة التحكم</Link></li> : null
            ) : (
              <>
                <li><Link to="/login">تسجيل الدخول</Link></li>
                <li><Link to="/register">إنشاء حساب</Link></li>
              </>
            )}
          </ul>
        </div>
        <div>
          <h3>تواصل</h3>
          <ul>
            <li>
              <a href={CONTACT.phoneHref} dir="ltr" style={LTR_ISOLATE}>{CONTACT.phone}</a>
            </li>
            <li><a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a></li>
            <li>{CONTACT.address}</li>
          </ul>
        </div>
      </div>
      <div className="container footer-bottom">
        <span>© {new Date().getFullYear()} أبوالعنين أكاديمي — كل الحقوق محفوظة.</span>
        <span>{CONTACT.address}</span>
      </div>
    </footer>
  );
}
