import { useState } from 'react';

/**
 * A password field with a show/hide button inside it.
 *
 * The button is type="button", so pressing it never submits the form. It sits at
 * the end of the field (the left side in RTL) over the input, absolutely placed,
 * so the field keeps its height and nothing around it moves.
 */
export default function PasswordField({
  id,
  name,
  value,
  onChange,
  autoComplete,
  placeholder,
  required,
  minLength,
  ariaInvalid,
  disabled,
  autoFocus,
}) {
  const [shown, setShown] = useState(false);
  const label = shown ? 'إخفاء كلمة السر' : 'إظهار كلمة السر';

  return (
    <span className="password-wrap">
      <input
        id={id}
        name={name}
        className="password-input"
        type={shown ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        placeholder={placeholder}
        required={required}
        minLength={minLength}
        aria-invalid={ariaInvalid ? 'true' : undefined}
        disabled={disabled}
        autoFocus={autoFocus}
      />
      <button
        type="button"
        className="password-eye"
        onClick={() => setShown((current) => !current)}
        aria-label={label}
        aria-pressed={shown}
        title={label}
      >
        {shown ? (
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            <path d="M3 12s3.6-6.5 9-6.5c1.5 0 2.9.4 4.1 1" />
            <path d="M21 12s-3.6 6.5-9 6.5c-1.5 0-2.9-.4-4.1-1" />
            <path d="M4 4l16 16" />
            <circle cx="12" cy="12" r="2.6" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
            <circle cx="12" cy="12" r="2.6" />
          </svg>
        )}
      </button>
    </span>
  );
}
