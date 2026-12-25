/**
 * Remembering which groups a student opened, per user and per page.
 *
 * The state lives in localStorage under one key per user+page, so opening unit
 * three and closing unit one is what he sees next time he comes back.
 */
export function readCollapse(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeCollapse(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* a full or blocked storage is not worth breaking the page for */
  }
}

/** The group the student is working in: started but not finished, else the first unfinished one. */
export function defaultOpenId(groups) {
  const inProgress = groups.find((group) => group.percent > 0 && group.percent < 100);
  if (inProgress) return inProgress.id;
  const next = groups.find((group) => group.percent < 100);
  return next ? next.id : '';
}
