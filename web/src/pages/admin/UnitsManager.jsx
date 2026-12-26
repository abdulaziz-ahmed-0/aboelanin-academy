import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { api } from '../../api/client';
import { useConfirm } from '../../components/ConfirmDialog';

/**
 * Units of one subject: create, rename, reorder, delete.
 *
 * A unit is created with one section inside it (the server does that), so the
 * lesson editor always has somewhere to file a lesson. Deleting a unit that has
 * lessons stops first and says how many, then the teacher chooses whether to
 * move them into another unit or delete them with it.
 */
export default function UnitsManager({ subjects, units, sections, subjectId, onChanged }) {
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState({ id: '', title: '' });

  const subject = subjects.find((entry) => entry._id === subjectId) || null;
  const list = useMemo(
    () => units.filter((unit) => !subjectId || String(unit.subject) === subjectId).sort((a, b) => (a.order || 0) - (b.order || 0)),
    [units, subjectId]
  );
  const lessonCountOf = useMemo(() => {
    const map = new Map();
    for (const section of sections) {
      const unit = String(section.unit || '');
      if (!unit) continue;
      map.set(unit, (map.get(unit) || 0) + (section.lessonCount || 0));
    }
    return map;
  }, [sections]);

  async function createUnit(event) {
    event.preventDefault();
    if (!subjectId) {
      toast.error('اختار المادة الأول من الفلتر');
      return;
    }
    if (title.trim().length < 2) {
      toast.error('اكتب اسم الوحدة');
      return;
    }
    setBusy(true);
    try {
      const order = list.length;
      await api('/admin/units', { method: 'POST', body: { title: title.trim(), subject: subjectId, order } });
      setTitle('');
      toast.success('الوحدة اتضافت، جاهزة تستقبل دروس');
      await onChanged();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function rename(unit) {
    if (editing.title.trim().length < 2) return;
    setBusy(true);
    try {
      await api(`/admin/units/${unit._id}`, { method: 'PATCH', body: { title: editing.title.trim() } });
      setEditing({ id: '', title: '' });
      toast.success('اسم الوحدة اتغير');
      await onChanged();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function move(unit, direction) {
    const ordered = [...list];
    const index = ordered.findIndex((entry) => entry._id === unit._id);
    const swapWith = index + direction;
    if (swapWith < 0 || swapWith >= ordered.length) return;
    [ordered[index], ordered[swapWith]] = [ordered[swapWith], ordered[index]];
    setBusy(true);
    try {
      await api('/admin/units/reorder', { method: 'POST', body: { ids: ordered.map((entry) => entry._id) } });
      await onChanged();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(unit) {
    const count = lessonCountOf.get(String(unit._id)) || 0;
    const others = list.filter((entry) => entry._id !== unit._id);
    setBusy(true);
    try {
      const first = await api(`/admin/units/${unit._id}`, { method: 'DELETE' }).catch((err) => err);
      if (first && first.status === 409) {
        const inside = count || Number((first.message.match(/(\d+)/) || [])[1] || 0);
        const moveTo = await confirm({
          title: `الوحدة «${unit.title}» فيها ${inside} درس`,
          body: others.length
            ? 'الدروس هتتنقل لوحدة تانية، والوحدة نفسها هتتشال.'
            : 'مفيش وحدة تانية تنقلهم لها، فالوحدة ودروسها هيتشالوا مع بعض.',
          confirmLabel: others.length ? 'انقلهم واحذف الوحدة' : 'امسح الوحدة ودروسها',
          danger: true,
        });
        // cancelling means nothing happens: the unit and its lessons stay as they are
        if (!moveTo) return;
        const query = moveTo && others.length ? `?lessons=move&target=${others[0]._id}` : '?lessons=delete';
        await api(`/admin/units/${unit._id}${query}`, { method: 'DELETE' });
        toast.success(moveTo && others.length ? 'الوحدة اتشالت والدروس اتنقلت' : 'الوحدة ودروسها اتشالوا');
      } else if (first && first.status) {
        throw first;
      } else {
        toast.success('الوحدة اتشالت');
      }
      await onChanged();
    } catch (err) {
      toast.error(err.message || 'مش قادرين نمسح الوحدة');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card" style={{ marginBottom: 14, boxShadow: 'none' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <strong>الوحدات</strong>
        <span className="small muted">
          {subject ? `داخل مادة ${subject.title}` : 'اختار مادة من الفلتر عشان تضيف وحدة'}
        </span>
        <button type="button" className="btn btn-ghost btn-sm" style={{ marginInlineStart: 'auto' }} onClick={() => setOpen((value) => !value)}>
          {open ? 'إخفاء' : 'إدارة الوحدات'}
        </button>
      </div>

      {open ? (
        <div style={{ marginTop: 12 }}>
          <form onSubmit={createUnit} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="اسم الوحدة الجديدة، مثال: الوحدة الثانية: القوى"
              aria-label="اسم الوحدة الجديدة"
              style={{ flex: 1, minWidth: 220 }}
            />
            <button className="btn btn-sm" type="submit" disabled={busy || !subjectId}>ضيف وحدة</button>
          </form>

          {list.length === 0 ? (
            <p className="small muted">مفيش وحدات في المادة دي لسه. أول وحدة بتتضاف ومعاها قسم جاهز للدروس.</p>
          ) : (
            <div className="table-card">
              <table className="lesson-table">
                <thead>
                  <tr><th>الوحدة</th><th>الدروس</th><th>الترتيب</th><th /></tr>
                </thead>
                <tbody>
                  {list.map((unit, index) => (
                    <tr key={unit._id}>
                      <td className="cell-main">
                        {editing.id === unit._id ? (
                          <input
                            value={editing.title}
                            onChange={(event) => setEditing({ id: unit._id, title: event.target.value })}
                            aria-label="اسم الوحدة"
                          />
                        ) : unit.title}
                      </td>
                      <td className="small" data-label="الدروس">
                        <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{lessonCountOf.get(String(unit._id)) || 0}</span>
                      </td>
                      <td className="small muted" data-label="الترتيب">
                        <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{index + 1}</span>
                      </td>
                      <td className="cell-actions" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => move(unit, -1)} disabled={busy || index === 0} aria-label="اطلع لفوق">↑</button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => move(unit, 1)} disabled={busy || index === list.length - 1} aria-label="انزل تحت">↓</button>
                        {editing.id === unit._id ? (
                          <>
                            <button type="button" className="btn btn-sm" onClick={() => rename(unit)} disabled={busy}>احفظ</button>
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing({ id: '', title: '' })}>إلغاء</button>
                          </>
                        ) : (
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing({ id: unit._id, title: unit.title })}>غيّر الاسم</button>
                        )}
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => remove(unit)} disabled={busy}>امسح</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
