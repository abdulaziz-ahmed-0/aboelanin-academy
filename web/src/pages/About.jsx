import { Link } from 'react-router-dom';
import { usePageMeta } from '../lib/meta';
import { CONTACT, LTR_ISOLATE } from '../lib/contact';

export default function About() {
  usePageMeta('عن المستر');
  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <span className="eyebrow">عن المستر</span>
          <h1>محمد أبوالعنين</h1>
          <p>مدرس العلوم للمرحلة الإعدادية، والعلوم المتكاملة والفيزياء والكيمياء للمرحلة الثانوية.</p>
        </div>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <h3 style={{ marginBottom: 10 }}>طريقة الشرح</h3>
          <p className="muted">
            كل درس فيديو واحد مرتب: الشرح من الأول، وبعدين أمثلة من الكتاب، وبعدين مسائل زي اللي في الامتحان.
            والمذكرة جنب الفيديو في نفس الصفحة، مش في مكان تاني.
          </p>
          <p className="muted">
            بعد كل درس كويز قصير، وواجب من غير ضغط درجات، وحل الكويز في فيديو لوحدي عشان تراجع لوحدك.
          </p>
        </div>
        <div className="card">
          <h3 style={{ marginBottom: 10 }}>المراحل</h3>
          <ul className="hero-list" style={{ color: 'var(--muted)' }}>
            <li>العلوم — الصف الأول والثاني والثالث الإعدادي.</li>
            <li>العلوم المتكاملة — الصف الأول الثانوي.</li>
            <li>الفيزياء والكيمياء — الصف الثاني والثالث الثانوي.</li>
          </ul>
          <Link className="btn btn-ghost btn-sm" to="/" style={{ marginTop: 12 }}>اختار صفك</Link>
        </div>
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <h3 style={{ marginBottom: 8 }}>تواصل</h3>
        <p className="muted small" style={{ margin: 0 }}>
          واتساب: <a href={CONTACT.phoneHref} dir="ltr" style={LTR_ISOLATE}>{CONTACT.phone}</a> · البريد:{' '}
          <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a> · {CONTACT.address}
        </p>
      </div>
    </div>
  );
}
