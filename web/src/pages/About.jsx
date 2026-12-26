import { Link } from 'react-router-dom';
import { usePageMeta } from '../lib/meta';
import { CONTACT, LTR_ISOLATE } from '../lib/contact';

const STAGES = [
  'العلوم — الصف الأول والثاني والثالث الإعدادي.',
  'العلوم المتكاملة — الصف الأول الثانوي.',
  'الفيزياء والكيمياء — الصف الثاني والثالث الثانوي.',
];

export default function About() {
  usePageMeta('عن المستر');
  return (
    <div className="container page">
      <section className="about-hero">
        <div className="about-intro">
          <span className="eyebrow">عن المستر</span>
          <h1>محمد أبوالعنين</h1>
          <p>مدرس العلوم للمرحلة الإعدادية، والعلوم المتكاملة والفيزياء والكيمياء للمرحلة الثانوية.</p>
        </div>
        <div className="hero-art about-art">
          <div className="disc" aria-hidden="true" />
          <div className="ring" aria-hidden="true" />
          <span className="about-clip">
            <img
              src="/teacher-office-cut.png"
              alt="المستر محمد أبوالعنين، مدرس العلوم للمرحلة الإعدادية والثانوية"
              width="900"
              height="900"
              loading="lazy"
              decoding="async"
            />
          </span>
        </div>
      </section>

      <section className="about-section">
        <h2 className="sec-head">طريقة الشرح</h2>
        <div className="grid grid-2">
          <div className="card">
            <p className="muted">
              كل درس فيديو واحد مرتب: الشرح من الأول، وبعدين أمثلة من الكتاب، وبعدين مسائل زي اللي في الامتحان.
              والمذكرة جنب الفيديو في نفس الصفحة، مش في مكان تاني.
            </p>
          </div>
          <div className="card">
            <p className="muted">
              بعد كل درس كويز قصير، وواجب من غير ضغط درجات، وحل الكويز في فيديو لوحدي عشان تراجع لوحدك.
            </p>
          </div>
        </div>
      </section>

      <section className="about-section">
        <h2 className="sec-head">المراحل</h2>
        <div className="stage-grid">
          {STAGES.map((line) => (
            <div className="stage-pill" key={line}>{line}</div>
          ))}
        </div>
        <div className="about-cta">
          <Link className="btn" to="/">اختار صفك</Link>
        </div>
      </section>

      <section className="about-section">
        <h2 className="sec-head">تواصل</h2>
        <div className="contact-chips">
          <span className="chip">
            واتساب: <a href={CONTACT.phoneHref} dir="ltr" style={LTR_ISOLATE}>{CONTACT.phone}</a>
          </span>
          <span className="chip">
            البريد: <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>
          </span>
          <span className="chip">{CONTACT.address}</span>
        </div>
      </section>
    </div>
  );
}
