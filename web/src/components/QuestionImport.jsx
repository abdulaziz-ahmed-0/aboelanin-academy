import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { api, downloadFile } from '../api/client';
import { DropZone } from './Upload';
import { pdfToText } from '../lib/pdf';
import { subjectLabel } from '../lib/subjectLabel';

const TYPE_LABELS = { mcq: 'اختر من متعدد', truefalse: 'صح وغلط', fill: 'أكمل' };

function answerOf(row) {
  if (row.type === 'mcq') return row.correctIndex === null || row.correctIndex === undefined ? '—' : row.options[row.correctIndex] || '—';
  if (row.type === 'truefalse') return row.correctBoolean === true ? 'صح' : row.correctBoolean === false ? 'غلط' : '—';
  return (row.acceptedAnswers || []).join(' / ') || '—';
}

export default function QuestionImport({ subjects, grades = [], lessons, configured, defaultSubject, onSaved }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('file');
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [subject, setSubject] = useState(defaultSubject || '');
  const [lesson, setLesson] = useState('');
  const [readingPdf, setReadingPdf] = useState(false);

  const hasErrors = rows.some((row) => !row.ok);
  const ready = rows.filter((row) => row.ok).length;
  const canSave = rows.length > 0 && !hasErrors && Boolean(subject) && !busy;

  const lessonsForSubject = useMemo(
    () => lessons.filter((entry) => !subject || String(entry.subject && entry.subject._id ? entry.subject._id : entry.subject) === subject),
    [lessons, subject]
  );

  function reset() {
    setRows([]);
    setSummary(null);
    setNote('');
    setError('');
    setText('');
  }

  function applyPreview(payload) {
    setRows(payload.rows);
    setSummary(payload.summary);
    setNote(payload.note || '');
    if (payload.summary.failed) toast.message(`${payload.summary.failed} صف فيه مشكلة — راجعه قبل الحفظ`);
  }

  async function handleSpreadsheet(files) {
    const file = files[0];
    if (!file) return;
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      setError('الملف لازم يكون Excel أو CSV — نزّل التمبلت واملا فيه');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
        reader.onerror = () => reject(new Error('مش قادرين نقرا الملف'));
        reader.readAsDataURL(file);
      });
      applyPreview(await api('/admin/questions/import/preview', { method: 'POST', body: { kind: 'file', filename: file.name, base64 } }));
    } catch (err) {
      setError(err.message);
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handlePdf(files) {
    const file = files[0];
    if (!file) return;
    setReadingPdf(true);
    setError('');
    try {
      const extracted = await pdfToText(file);
      const response = await api('/admin/questions/import/preview', {
        method: 'POST',
        body: { kind: 'text', text: extracted },
      });
      applyPreview(response);
      toast.message('قراية الـPDF تقديرية — راجع كل سؤال قبل الحفظ');
    } catch (err) {
      setError(err.message || 'مش قادرين نقرا الـPDF ده');
      toast.error(err.message || 'مش قادرين نقرا الـPDF ده');
    } finally {
      setReadingPdf(false);
    }
  }

  async function handleText() {
    if (!text.trim()) {
      setError('الصق الأسئلة الأول');
      return;
    }
    setBusy(true);
    setError('');
    try {
      applyPreview(await api('/admin/questions/import/preview', { method: 'POST', body: { kind: 'text', text } }));
    } catch (err) {
      setError(err.message);
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveAll() {
    setBusy(true);
    setError('');
    try {
      const response = await api('/admin/questions/bulk', {
        method: 'POST',
        body: { subject, lesson: lesson || null, rows },
      });
      toast.success(`اتضاف ${response.added} سؤال للبنك`);
      reset();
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
          <h3 style={{ margin: 0 }}>استيراد أسئلة مرة واحدة</h3>
          <p className="small muted" style={{ margin: '4px 0 0' }}>
            نزّل التمبلت واملا فيه، أو الصق الأسئلة من وورد، أو ارفع ورقة أسئلة PDF — وكل سؤال بيتعرض عليك قبل الحفظ.
          </p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen((value) => !value)}>
          {open ? 'إلغاء' : 'ابدأ الاستيراد'}
        </button>
      </div>

      {open ? (
        <div style={{ marginTop: 14 }}>
          <div className="import-templates">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => downloadFile('/admin/questions/template', 'questions-template.xlsx').catch((err) => toast.error(err.message))}>
              نزّل التمبلت Excel
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => downloadFile('/admin/questions/template?format=csv', 'questions-template.csv').catch((err) => toast.error(err.message))}>
              نزّل التمبلت CSV
            </button>
            <span className="tiny muted">التمبلت فيه شيت «إرشادات» بيشرح كل عمود.</span>
          </div>

          <div className="segmented" role="tablist">
            {[
              ['file', 'ملف Excel أو CSV'],
              ['text', 'الصق الأسئلة'],
              ['pdf', 'ورقة أسئلة PDF'],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={mode === key}
                className={mode === key ? 'active' : ''}
                onClick={() => {
                  setMode(key);
                  setError('');
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {mode === 'file' ? (
            <DropZone
              configured={configured}
              kind="resource"
              accept=".xlsx,.xls,.csv"
              onFiles={handleSpreadsheet}
              title={busy ? 'بنقرا الملف…' : 'اسحب ملف التمبلت هنا أو اضغط للاختيار'}
              hint="Excel أو CSV · حتى 2 ميجا"
            />
          ) : null}

          {mode === 'text' ? (
            <div className="field">
              <label htmlFor="paste">الصق الأسئلة هنا</label>
              <textarea
                id="paste"
                rows={8}
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder={'ما هي وحدة قياس القوة؟\n- نيوتن *\n- جول\n- واط\nالدرجة: 1\n\nالسرعة كمية متجهة.\n- صح *\n- غلط'}
              />
              <span className="tiny muted">
                كل سؤال بلوك لوحده، والاختيار الصح بعلامة * في آخره. لسؤال «أكمل» اكتب: الإجابة: نيوتن | Newton
              </span>
              <button type="button" className="btn btn-sm" style={{ marginTop: 8, alignSelf: 'flex-start' }} onClick={handleText} disabled={busy}>
                {busy ? 'بنحلّل…' : 'حلّل النص'}
              </button>
            </div>
          ) : null}

          {mode === 'pdf' ? (
            <div>
              <DropZone
                configured={configured}
                kind="resource"
                accept=".pdf,application/pdf"
                onFiles={handlePdf}
                title={readingPdf ? 'بنقرا الـPDF…' : 'ارفع ورقة الأسئلة PDF'}
                hint="PDF · القراية تقديرية، فالأفضل التمبلت لو الملف مصمم أو فيه جداول"
              />
              <p className="tiny muted" style={{ marginTop: 6 }}>
                بنطلع نص الـPDF وبنحاول نفهم منه الأسئلة. الملفات المصممة أو الجداول أو الصور السكانر ممكن تتلخبط — راجع المعاينة.
              </p>
            </div>
          ) : null}

          {error ? <div className="form-error" style={{ marginTop: 10 }}>{error}</div> : null}

          {rows.length ? (
            <div className="preview-wrap">
              <div className="preview-summary">
                <span className="chip">إجمالي <b dir="ltr">{summary ? summary.total : rows.length}</b></span>
                <span className="chip is-ok">جاهز <b dir="ltr">{ready}</b></span>
                <span className={`chip ${hasErrors ? 'is-bad' : ''}`}>فيه مشكلة <b dir="ltr">{rows.length - ready}</b></span>
                {note ? <span className="tiny muted">{note}</span> : null}
                {hasErrors ? (
                  <button type="button" className="btn btn-ghost btn-sm" style={{ marginInlineStart: 'auto' }} onClick={() => setRows((current) => current.filter((row) => row.ok))}>
                    امسح الصفوف اللي فيها مشكلة
                  </button>
                ) : null}
              </div>

              <div className="preview-scroll">
                <table className="preview-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>السؤال</th>
                      <th>النوع</th>
                      <th>الإجابة الصح</th>
                      <th>الحالة</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, index) => (
                      <tr key={`${row.source}-${index}`} className={row.ok ? '' : 'row-error'}>
                        <td className="small muted" dir="ltr">{index + 1}</td>
                        <td>
                          <div className="preview-text">{row.text || <span className="muted">—</span>}</div>
                          <div className="tiny muted">{row.source}</div>
                        </td>
                        <td><span className="chip chip-soft">{TYPE_LABELS[row.type] || row.type}</span></td>
                        <td className="small">{answerOf(row)}</td>
                        <td>
                          {row.ok ? (
                            <span className="chip is-ok">جاهز</span>
                          ) : (
                            <div className="row-errors">
                              {row.errors.map((message) => (
                                <span key={message}>{message}</span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRows((current) => current.filter((_, position) => position !== index))} aria-label="امسح الصف">
                            ✕
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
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
                  {hasErrors ? <span className="tiny muted">صلّح أو امسح الصفوف اللي فيها مشكلة الأول</span> : null}
                  {!subject ? <span className="tiny muted">اختار المادة</span> : null}
                  <button type="button" className="btn" disabled={!canSave} onClick={saveAll}>
                    {busy ? 'بيحفظ…' : `احفظ الكل (${ready})`}
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
