import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Footer() {
  const { user, isAdmin } = useAuth();
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div>
          <div className="brand brand-footer">
            <img
              className="brand-mark"
              src="/logo.svg"
              alt=""
              width="38"
              height="38"
              aria-hidden="true"
            />
            <span className="brand-text">
              <strong>أبوالعنين أكاديمي</strong>
              <small>منصة العلوم</small>
            </span>
          </div>
          <p className="muted small">
            علوم المرحلة الإعدادية، والعلوم المتكاملة والفيزياء والكيمياء
            للمرحلة الثانوية. شرح، ومذكرة، وكويز في مكان واحد.
          </p>
        </div>
        <div>
          <h3>الصفوف</h3>
          <ul>
            <li>
              <Link to="/grade/prep-1">الاول الإعدادي</Link>
            </li>{" "}
            <li>
              <Link to="/grade/prep-2">الثاني الإعدادي</Link>
            </li>
            <li>
              <Link to="/grade/prep-3">الثالث الإعدادي</Link>
            </li>
            <li>
              <Link to="/grade/sec-1">الأول الثانوي</Link>
            </li>
            <li>
              <Link to="/grade/sec-2">الثاني الثانوي</Link>
            </li>
            <li>
              <Link to="/grade/sec-3">الثالث الثانوي</Link>
            </li>
          </ul>
        </div>
        <div>
          <h3>المنصة</h3>
          <ul>
            <li>
              <Link to="/about">عن المستر</Link>
            </li>
            <li>
              <Link to="/account">حسابي</Link>
            </li>
            {user ? (
              isAdmin ? (
                <li>
                  <Link to="/admin">لوحة التحكم</Link>
                </li>
              ) : null
            ) : (
              <>
                <li>
                  <Link to="/login">تسجيل الدخول</Link>
                </li>
                <li>
                  <Link to="/register">إنشاء حساب</Link>
                </li>
              </>
            )}
          </ul>
        </div>
        <div>
          <h3>تواصل</h3>
          <ul>
            <li dir="rtl">6563 074 0122</li>
            <li>support@aboelanin.com</li>
            <li>ميت غمر ، الدقهلية ، مصر</li>
          </ul>
        </div>
      </div>
      <div className="container footer-bottom">
        <span>
          © {new Date().getFullYear()} أبوالعنين أكاديمي — كل الحقوق محفوظة.
        </span>
        <span>المنصورة، مصر</span>
      </div>
    </footer>
  );
}
