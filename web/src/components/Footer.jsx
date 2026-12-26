import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function Footer() {
  const { user, isAdmin } = useAuth();
  // the catalog is already filtered for a student, so their footer shows their grade only
  const [grades, setGrades] = useState([]);

  useEffect(() => {
    api("/catalog")
      .then((data) => setGrades((data.grades || []).slice(0, 6)))
      .catch(() => setGrades([]));
  }, [user]);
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
            {(grades.length
              ? grades
              : [
                  { slug: "prep-3", title: "الثالث الإعدادي" },
                  { slug: "sec-1", title: "الأول الثانوي" },
                  { slug: "sec-2", title: "الثاني الثانوي" },
                  { slug: "sec-3", title: "الثالث الثانوي" },
                ]
            ).map((grade) => (
              <li key={grade.slug}>
                <Link to={`/grade/${grade.slug}`}>{grade.title}</Link>
              </li>
            ))}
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
            <li>ميت غمر ، الدقهليه ، مصر</li>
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
