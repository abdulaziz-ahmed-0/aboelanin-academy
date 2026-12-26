import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

/**
 * The catalog, shared by every part of the page that shows grades.
 *
 * The header, the footer, the home page and the stages page all ask for the same
 * thing, so one request serves them all and a normal load fetches it once. The
 * catalog is filtered on the server for the signed-in student, so the cache is
 * keyed by who is asking: signing in, registering, signing out or changing the
 * grade changes the key, which fetches the new list and drops the old one.
 */
const IDENTITY = (user) => (user ? `${user.id || user._id || user.email}:${user.role}:${user.grade || ''}` : 'guest');

let cache = null; // { identity, data }
let inflight = null; // { identity, promise }
const listeners = new Set();

function notify(data) {
  listeners.forEach((listener) => listener(data));
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function ensure(identity) {
  if (cache && cache.identity === identity) return Promise.resolve(cache.data);
  if (inflight && inflight.identity === identity) return inflight.promise;
  const promise = api('/catalog')
    .then((payload) => {
      const data = { grades: payload.grades || [], trialExams: payload.trialExams || [] };
      cache = { identity, data };
      inflight = null;
      notify(data);
      return data;
    })
    .catch((err) => {
      inflight = null;
      throw err;
    });
  inflight = { identity, promise };
  return promise;
}

/** The catalog for the current visitor, refetched when the visitor changes. */
export function useCatalog() {
  const { user, ready } = useAuth();
  const identity = IDENTITY(user);
  const [data, setData] = useState(() => (cache && cache.identity === identity ? cache.data : null));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!ready) return undefined;
    let alive = true;
    const unsubscribe = subscribe((next) => {
      if (alive) setData(next);
    });

    // a different identity means the old list is wrong: show the loading state
    // instead of the previous visitor's grades until the new one lands
    if (!(cache && cache.identity === identity)) setData(null);
    setFailed(false);
    ensure(identity)
      .then((next) => {
        if (alive) setData(next);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });

    return () => {
      alive = false;
      unsubscribe();
    };
  }, [ready, identity]);

  return { grades: data ? data.grades : null, trialExams: data ? data.trialExams : [], failed };
}
