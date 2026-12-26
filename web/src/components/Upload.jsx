import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { checkFile, ruleFor, uploadFile, MAX_IMAGES_PER_QUESTION } from '../lib/upload';
import { formatBytes } from './bits';
import Lightbox from './Lightbox';

function UploadIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 16V4" />
      <path d="m7 9 5-5 5 5" />
      <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
    </svg>
  );
}

export function fileIcon(filename) {
  const extension = String(filename || '').split('.').pop().toLowerCase();
  if (extension === 'pdf') return 'PDF';
  if (['doc', 'docx'].includes(extension)) return 'DOC';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(extension)) return 'IMG';
  return 'FILE';
}

/**
 * A real drop zone: drag over state, click to pick, and a clear Arabic reason when the
 * server has no Blob token yet (the link field keeps working in that case).
 */
export function DropZone({
  kind = 'resource',
  multiple = false,
  onFiles,
  title,
  hint,
  configured,
  compact = false,
  disabled = false,
  accept,
}) {
  const inputRef = useRef(null);
  const [over, setOver] = useState(false);
  const rule = ruleFor(kind);

  if (configured === false) {
    return (
      <div className={`dropzone is-off ${compact ? 'is-compact' : ''}`}>
        <span className="dropzone-icon">!</span>
        <div>
          <strong>الرفع مش مفعّل على السيرفر ده</strong>
          <span className="tiny muted">
            ضيف <code>BLOB_READ_WRITE_TOKEN</code> في إعدادات Vercel (الخطوات في DEPLOY.md)، أو استخدم خانة اللينك تحت.
          </span>
        </div>
      </div>
    );
  }

  if (configured === null || configured === undefined) {
    return <div className={`dropzone is-off ${compact ? 'is-compact' : ''}`}>بنتحقق من إعداد الرفع…</div>;
  }

  function pick(event) {
    if (disabled) return;
    // The file input sits inside this clickable box, so the click it opens bubbles
    // back here. Opening the picker again from that click, and cancelling the same
    // event, is what kept the chooser from ever appearing.
    if (event && event.target === inputRef.current) return;
    // only a keyboard press needs the default stopped (space would scroll the page)
    if (event && event.type === 'keydown') event.preventDefault();
    if (inputRef.current) inputRef.current.click();
  }

  return (
    <div
      className={`dropzone ${over ? 'is-over' : ''} ${compact ? 'is-compact' : ''} ${disabled ? 'is-disabled' : ''}`}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        if (disabled) return;
        const files = Array.from(event.dataTransfer.files || []);
        if (files.length) onFiles(multiple ? files : [files[0]]);
      }}
      onClick={pick}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') pick(event);
      }}
      role="button"
      tabIndex={0}
      aria-label={title || 'ارفع ملف'}
    >
      <span className="dropzone-icon"><UploadIcon /></span>
      <div className="dropzone-text">
        <strong>{title || (over ? 'سيب الملف هنا' : 'اسحب الملف هنا أو اضغط للاختيار')}</strong>
        <span className="tiny muted">{hint || `${rule.label} · حتى ${rule.maxMb} ميجا`}</span>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        hidden
        onClick={(event) => event.stopPropagation()}
        onChange={(event) => {
          const files = Array.from(event.target.files || []);
          event.target.value = '';
          if (files.length) onFiles(files);
        }}
      />
    </div>
  );
}

function ProgressBar({ value }) {
  return (
    <div className="upload-progress" aria-label={`${value}%`}>
      <div className="upload-progress-fill" style={{ width: `${value}%` }} />
      <span dir="ltr">{value}%</span>
    </div>
  );
}

/** One attached file (the lesson memo, or a resource): upload, replace, remove. */
export function SingleFileUpload({ configured, value, onChange, folder = 'memos', kind = 'memo', title, hint }) {
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const replaceRef = useRef(null);

  async function handleFiles(files) {
    const file = files[0];
    if (!file) return;
    const problem = checkFile(file, kind);
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setProgress(0);
    try {
      const uploaded = await uploadFile({ file, folder, kind, onProgress: setProgress });
      onChange(uploaded);
      toast.success('الملف اترفع');
    } catch (err) {
      setError(err.message || 'الرفع فشل، جرّب تاني');
      toast.error(err.message || 'الرفع فشل، جرّب تاني');
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="upload-field">
      {value && value.url ? (
        <div className="upload-file">
          <span className="upload-file-icon">{fileIcon(value.filename)}</span>
          <div className="upload-file-body">
            <strong className="upload-file-name">{value.filename || 'ملف'}</strong>
            <span className="tiny muted">
              <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{formatBytes(value.size)}</span>
              {' · '}
              <a href={value.url} target="_blank" rel="noreferrer">افتح الملف</a>
            </span>
          </div>
          <div className="upload-file-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => replaceRef.current && replaceRef.current.click()}>
              استبدال
            </button>
            <button type="button" className="btn btn-ghost btn-sm danger-text" onClick={() => onChange(null)}>
              حذف
            </button>
          </div>
          <input
            ref={replaceRef}
            type="file"
            hidden
            onChange={(event) => {
              const files = Array.from(event.target.files || []);
              event.target.value = '';
              if (files.length) handleFiles(files);
            }}
          />
        </div>
      ) : (
        <DropZone configured={configured} kind={kind} onFiles={handleFiles} title={title} hint={hint} />
      )}

      {progress !== null ? <ProgressBar value={progress} /> : null}
      {error ? <div className="field-error">{error}</div> : null}
    </div>
  );
}

/** Photos of a question: thumbnails, reorder, remove, tap to enlarge. */
export function ImageUploader({ configured, images = [], onChange, folder = 'resources', max = MAX_IMAGES_PER_QUESTION }) {
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(-1);

  async function handleFiles(files) {
    const room = max - images.length;
    if (room <= 0) {
      setError(`أقصى عدد صور للسؤال ${max}`);
      return;
    }
    const chosen = [];
    for (const file of Array.from(files).slice(0, room)) {
      const problem = checkFile(file, 'image');
      if (problem) {
        setError(problem);
        continue;
      }
      chosen.push(file);
    }
    if (!chosen.length) return;

    setError('');
    const uploaded = [];
    for (let index = 0; index < chosen.length; index += 1) {
      setProgress(Math.round((index / chosen.length) * 100));
      try {
        const result = await uploadFile({
          file: chosen[index],
          folder,
          kind: 'image',
          onProgress: (value) => setProgress(Math.round(((index + value / 100) / chosen.length) * 100)),
        });
        uploaded.push(result.url);
      } catch (err) {
        setError(err.message || 'الرفع فشل');
      }
    }
    setProgress(null);
    if (uploaded.length) {
      onChange([...images, ...uploaded]);
      toast.success(uploaded.length === 1 ? 'الصورة اترفعت' : `${uploaded.length} صور اترفعوا`);
    }
  }

  function move(index, direction) {
    const next = [...images];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }

  return (
    <div className="upload-field">
      {images.length ? (
        <div className="thumb-grid">
          {images.map((url, index) => (
            <div className="thumb" key={`${url}-${index}`}>
              <button type="button" className="thumb-img" onClick={() => setPreview(index)} aria-label={`كبّر الصورة ${index + 1}`}>
                <img src={url} alt={`صورة السؤال ${index + 1}`} loading="lazy" />
              </button>
              <div className="thumb-tools">
                <button type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label="قدّم الصورة">›</button>
                <button type="button" onClick={() => move(index, 1)} disabled={index === images.length - 1} aria-label="أخّر الصورة">‹</button>
                <button
                  type="button"
                  className="danger-text"
                  onClick={() => onChange(images.filter((_, position) => position !== index))}
                  aria-label="احذف الصورة"
                >
                  ✕
                </button>
              </div>
              <span className="thumb-index" dir="ltr">{index + 1}</span>
            </div>
          ))}
        </div>
      ) : null}

      {images.length < max ? (
        <DropZone
          configured={configured}
          kind="image"
          multiple
          compact={images.length > 0}
          onFiles={handleFiles}
          title={images.length ? 'ضيف صورة تانية للسؤال' : 'اسحب صورة السؤال هنا أو اضغط للاختيار'}
          hint={`صورة واحدة بتكفي · أقصى ${max} صور · حتى 10 ميجا للصورة`}
          accept="image/png,image/jpeg,image/webp,image/gif"
        />
      ) : (
        <p className="tiny muted" style={{ margin: 0 }}>وصلت لأقصى عدد صور للسؤال ({max}).</p>
      )}

      {progress !== null ? <ProgressBar value={progress} /> : null}
      {error ? <div className="field-error">{error}</div> : null}
      {preview >= 0 ? <Lightbox images={images} index={preview} onClose={() => setPreview(-1)} /> : null}
    </div>
  );
}
