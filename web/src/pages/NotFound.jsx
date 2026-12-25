import { Link } from 'react-router-dom';
import { usePageMeta } from '../lib/meta';

export default function NotFound() {
  usePageMeta('الصفحة مش موجودة');
  return (
    <div className="container page">
      <div className="empty">
        <h1>الصفحة دي مش موجودة</h1>
        <p>يمكن اللينك قديم أو الدرس اتشال.</p>
        <Link className="btn" to="/">رجوع للرئيسية</Link>
      </div>
    </div>
  );
}
