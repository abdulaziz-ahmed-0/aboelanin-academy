import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '../../api/client';
import { Badge, formatDate } from '../../components/bits';
import { SkeletonRows } from '../../components/Skeleton';
import { usePageMeta } from '../../lib/meta';

/**
 * Answers waiting for the teacher.
 *
 * A fill answer that does not match any accepted answer after normalisation is
 * not marked wrong: it waits here until the teacher says right or wrong, and
 * the attempt's score is recomputed the moment he decides.
 */
export default function AdminReview() {
  usePageMeta('محتاج تصحيح');
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  async function load() {
    try {
      const res = await api('/admin/attempts/pending');
      setItems(res.items);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function decide(item, isCorrect) {
    setBusy(`${item.attemptId}-${item.questionId}`);
    try {
      const res = await api(`/admin/attempts/${item.attemptId}/review`, {
        method: 'POST',
        body: { questionId: item.questionId, isCorrect },
      });
      toast.success(isCorrect ? 'اتحسبت صح، والدرجة اتحدثت' : 'اتحسبت غلط، والدرجة اتحدثت');
      if (res.attempt && res.attempt.needsReview === false) {
        toast(`المحاولة خلصت تصحيح — النسبة النهائية ${res.attempt.percent}%`);
      }
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  }

  return (
    <div>
      <div className="page-head" style={{ marginBottom: 14 }}>
        <div>
          <h2>محتاج تصحيح</h2>
          <p className="small muted">
            إجابات «أكمل» اللي مش مطابقة للإجابات المقبولة. مش محسوبة غلط لحد ما تقرر، والدرجة بتتحدث أول ما تصحح.
          </p>
        </div>
      </div>

      {error ? <div className="form-error">{error}</div> : null}

      <div className="card table-card">
        {!items ? (
          <SkeletonRows count={5} />
        ) : items.length === 0 ? (
          <div className="empty" style={{ border: 0 }}>
            <h2>مفيش حاجة مستنية التصحيح</h2>
            <p>كل الإجابات اللي محتاجة قرار اتظبطت. أول ما طالب يبعت إجابة «أكمل» مش مطابقة، هتلاقيها هنا.</p>
          </div>
        ) : (
          <table className="lesson-table">
            <thead>
              <tr><th>الطالب</th><th>السؤال</th><th>إجابته</th><th>المتوقع</th><th>الدرجة</th><th /></tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const key = `${item.attemptId}-${item.questionId}`;
                return (
                  <tr key={key}>
                    <td className="cell-main">
                      {item.student}
                      <div className="tiny muted">{item.quiz} · {formatDate(item.submittedAt)}</div>
                    </td>
                    <td className="cell-main">{item.question}</td>
                    <td className="cell-main"><strong>{item.given || '—'}</strong></td>
                    <td className="small muted">{(item.accepted || []).join(' · ') || '—'}</td>
                    <td className="small muted" data-label="الدرجة">
                      <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{item.points} / {item.maxPoints}</span>
                    </td>
                    <td className="cell-actions">
                      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                        <button type="button" className="btn btn-sm" disabled={busy === key} onClick={() => decide(item, true)}>صح</button>
                        <button type="button" className="btn btn-danger btn-sm" disabled={busy === key} onClick={() => decide(item, false)}>غلط</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      <p className="tiny muted" style={{ marginTop: 10 }}>
        <Badge tone="amber">{items ? items.length : 0}</Badge> إجابة مستنية قرارك.
      </p>
    </div>
  );
}
