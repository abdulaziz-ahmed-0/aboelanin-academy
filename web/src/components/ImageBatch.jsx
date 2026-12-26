import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { api } from '../api/client';
import { DropZone } from './Upload';
import Lightbox from './Lightbox';
import { checkFile, uploadFile } from '../lib/upload';
import { subjectLabel } from '../lib/subjectLabel';

function emptyRow(url) {
  return { url, text: '', options: ['', ''], correctIndex: 0, points: 1 };
}

function problemsOf(row) {
  const problems = [];
  if (String(row.text || '').trim().length < 5) problems.push('اكتب نص السؤال');
  const options = row.options.map((option) => String(option || '').trim()).filter(Boolean);
  if (options.length < 2) problems.push('اكتب اختيارين على الأقل');
  else if (!String(row.options[row.correctIndex] || '').trim()) problems.push('علّم على الإجابة الصح');
  return problems;
}

/**
 * The fast path for a paper exam: drop several photos, and each photo becomes its own
 * question with empty choices to fill in right here.
 */
export default function ImageBatch({ subjects, grades = [], lessons, configured, onSaved }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState([]);
  const [subject, setSubject] = useState('');
  const [lesson, setLesson] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(-1);

  const problems = useMemo(() => rows.map(problemsOf), [rows]);
  const hasErrors = problems.some((list) => list.length > 0);
  const canSave = rows.length > 0 && !hasErrors && Boolean(subject) && !busy;

  const lessonsForSubject = lessons.filter(
    (entry) => !subject || String(entry.subject && entry.subject._id ? entry.subject._id : entry.subject) === subject
  );

  async function handleImages(files) {
    const chosen = [];
    for (const file of files) {
      const problem = checkFile(file, 'image');
      if (problem) {
        setError(problem);
        continue;
      }
      chosen.push(file);
    }
    if (!chosen.length) return;
    setError('');
    const added = [];
    for (let index = 0; index < chosen.length; index += 1) {
      setProgress(Math.round((index / chosen.length) * 100));
      try {
        const uploaded = await uploadFile({
          file: chosen[index],
          folder: 'resources',
          kind: 'image',
          onProgress: (value) => setProgress(Math.round(((index + value / 100) / chosen.length) * 100)),
        });
        added.push(emptyRow(uploaded.url));
      } catch (err) {
        setError(err.message || 'الرفع فشل');
      }
    }
    setProgress(null);
    if (added.length) {
      setRows((current) => [...current, ...added]);
      toast.success(added.length === 1 ? 'الصورة جاهزة — اكتب السؤال والاختيارات' : `${added.length} صور جاهزة — كل صورة سؤال لوحده`);
    }
  }

  function updateRow(index, patch) {
    setRows((current) => current.map((row, position) => (position === index ? { ...row, ...patch } : row)));
  }

  async function saveAll() {
    setBusy(true);
    setError('');
    try {
      const payload = rows.map((row) => ({
        text: row.text,
        type: 'mcq',
        options: row.options.map((option) => option.trim()).filter(Boolean),
        correctIndex: row.correctIndex,
        points: row.points,
        images: [row.url],
      }));
      const response = await api('/admin/questions/bulk', { method: 'POST', body: { subject, lesson: lesson || null, rows: payload } });
      toast.success(`اتضاف ${response.added} سؤال بالصور`);
      setRows([]);
      setOpen(false);
      if (onSaved) onSaved();
    } catch (err) {
      setError(err.message);
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card import-card" style={{ marginBottom: 14 }}>
      <div className="import-head">
        <div>
          <h3 style={{ margin: 0 }}>أسئلة من صور</h3>
          <p className="small muted" style={{ margin: '4px 0 0' }}>
            صوّر الأسئلة من الورق، ارفع الصور مرة واحدة، وكل صورة تبقى سؤال بالاختيارات اللي تكتبها.
          </p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen((value) => !value)}>
          {open ? 'إلغاء' : 'ارفع صور'}
        </button>
      </div>

      {open ? (
        <div style={{ marginTop: 14 }}>
          <DropZone
            configured={configured}
            kind="image"
            multiple
            onFiles={handleImages}
            title={progress !== null ? `بيرفع… ${progress}%` : 'اسحب صور الأسئلة هنا أو اضغط للاختيار'}
            hint="أي عدد من الصور · حتى 10 ميجا للصورة · كل صورة تبقى سؤال لوحده"
            accept="image/png,image/jpeg,image/webp,image/gif"
          />

          {error ? <div className="form-error" style={{ marginTop: 10 }}>{error}</div> : null}

          {rows.length ? (
            <div className="preview-wrap">
              <div className="preview-summary">
                <span className="chip">صور <b dir="ltr">{rows.length}</b></span>
                <span className="chip is-ok">جاهز <b dir="ltr">{rows.filter((_, index) => problems[index].length === 0).length}</b></span>
                <span className={`chip ${hasErrors ? 'is-bad' : ''}`}>ناقص <b dir="ltr">{rows.filter((_, index) => problems[index].length > 0).length}</b></span>
              </div>

              <div className="batch-list">
                {rows.map((row, index) => (
                  <div className={`batch-row ${problems[index].length ? 'row-error' : ''}`} key={`${row.url}-${index}`}>
                    <button type="button" className="batch-thumb" onClick={() => setPreview(index)} aria-label="كبّر الصورة">
                      <img src={row.url} alt={`سؤال ${index + 1}`} loading="lazy" />
                    </button>
                    <div className="batch-body">
                      <div className="field">
                        <label htmlFor={`batch-text-${index}`}>نص السؤال</label>
                        <input
                          id={`batch-text-${index}`}
                          value={row.text}
                          onChange={(event) => updateRow(index, { text: event.target.value })}
                          placeholder="اكتب السؤال اللي في الصورة"
                        />
                      </div>
                      <div className="batch-options">
                        {row.options.map((option, optionIndex) => (
                          <label className="batch-option" key={optionIndex}>
                            <input
                              type="radio"
                              name={`batch-correct-${index}`}
                              checked={row.correctIndex === optionIndex}
                              onChange={() => updateRow(index, { correctIndex: optionIndex })}
                              aria-label="الإجابة الصح"
                            />
                            <input
                              value={option}
                              onChange={(event) => {
                                const options = [...row.options];
                                options[optionIndex] = event.target.value;
                                updateRow(index, { options });
                              }}
                              placeholder={`اختيار ${optionIndex + 1}`}
                            />
                          </label>
                        ))}
                        {row.options.length < 4 ? (
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => updateRow(index, { options: [...row.options, ''] })}>
                            أضف اختيار
                          </button>
                        ) : null}
                      </div>
                      {problems[index].length ? (
                        <div className="row-errors">{problems[index].map((message) => <span key={message}>{message}</span>)}</div>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setRows((current) => current.filter((_, position) => position !== index))}
                      aria-label="امسح الصورة"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>

              <div className="import-save">
                <div className="import-save-fields">
                  <select value={subject} onChange={(event) => setSubject(event.target.value)} aria-label="المادة">
                    <option value="">اختار المادة</option>
                    {subjects.map((entry) => (
                      <option key={entry._id} value={entry._id}>{subjectLabel(entry, grades)}</option>
                    ))}
                  </select>
                  <select value={lesson} onChange={(event) => setLesson(event.target.value)} aria-label="الدرس">
                    <option value="">بدون درس</option>
                    {lessonsForSubject.map((entry) => (
                      <option key={entry._id} value={entry._id}>{entry.title}</option>
                    ))}
                  </select>
                </div>
                <div className="import-save-action">
                  {hasErrors ? <span className="tiny muted">كمّل السؤال والاختيارات الأول</span> : null}
                  {!subject ? <span className="tiny muted">اختار المادة</span> : null}
                  <button type="button" className="btn" disabled={!canSave} onClick={saveAll}>
                    {busy ? 'بيحفظ…' : `احفظ الكل (${rows.length})`}
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {preview >= 0 ? <Lightbox images={rows.map((row) => row.url)} index={preview} onClose={() => setPreview(-1)} /> : null}
    </div>
  );
}
