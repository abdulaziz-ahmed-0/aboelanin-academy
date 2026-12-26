import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

/**
 * One in-site confirm for the whole app.
 *
 * The browser's own window.confirm sits outside the page: it says the site's domain,
 * ignores the theme, and looks nothing like the rest of the platform. This renders the
 * same question inside the app with the site's card and buttons.
 *
 * Usage: const confirm = useConfirm(); if (!(await confirm({ title: '…', danger: true }))) return;
 * `requireText` adds the typed-name box the student delete used to get from window.prompt.
 */
const ConfirmContext = createContext(null);

export function ConfirmProvider({ children }) {
  const [request, setRequest] = useState(null);
  const [typed, setTyped] = useState('');
  const resolver = useRef(null);

  const confirm = useCallback((options) => {
    const next = typeof options === 'string' ? { title: options } : options || {};
    return new Promise((resolve) => {
      resolver.current = resolve;
      setTyped('');
      setRequest(next);
    });
  }, []);

  const close = useCallback((answer) => {
    const resolve = resolver.current;
    resolver.current = null;
    setRequest(null);
    setTyped('');
    if (resolve) resolve(answer);
  }, []);

  const needsText = Boolean(request && request.requireText);
  const textOk = !needsText || typed.trim() === String(request.requireText).trim();

  useEffect(() => {
    if (!request) return undefined;
    function onKey(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        close(false);
      }
      if (event.key === 'Enter' && !needsText) {
        event.preventDefault();
        close(true);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [request, needsText, close]);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {request ? (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={request.title || 'تأكيد'}
          onClick={() => close(false)}
        >
          <div className="modal-card confirm-card" onClick={(event) => event.stopPropagation()}>
            {request.title ? <h3 className="confirm-title">{request.title}</h3> : null}
            {request.body ? <p className="small muted confirm-body">{request.body}</p> : null}

            {needsText ? (
              <div className="field" style={{ marginTop: 14 }}>
                <label htmlFor="confirm-text">اكتب «{request.requireText}» عشان تتأكد</label>
                <input
                  id="confirm-text"
                  value={typed}
                  onChange={(event) => setTyped(event.target.value)}
                  autoFocus
                  autoComplete="off"
                />
              </div>
            ) : null}

            <div className="confirm-actions">
              <button
                type="button"
                className={`btn btn-sm${request.danger ? ' btn-danger' : ''}`}
                onClick={() => close(true)}
                disabled={!textOk}
              >
                {request.confirmLabel || 'أيوه، كمّل'}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => close(false)} autoFocus={!needsText}>
                {request.cancelLabel || 'إلغاء'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const confirm = useContext(ConfirmContext);
  // a page rendered outside the provider still gets a working confirm instead of a crash
  return confirm || (() => Promise.resolve(window.confirm('تأكيد؟')));
}
