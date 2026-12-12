// Runs an async function when its inputs change and keeps { data, loading, error }.
// The previous data stays visible while new data loads, so the screen does not flash empty.
// Answers that arrive late (after the inputs changed again) are ignored.
import { useEffect, useState } from 'react';

export function useLoader(load, deps) {
  const [state, setState] = useState({ data: null, loading: true, error: null });

  useEffect(() => {
    if (!load) return undefined;
    let current = true;
    setState((s) => ({ ...s, loading: true }));
    load().then(
      (data) => current && setState({ data, loading: false, error: null }),
      (error) => current && setState((s) => ({ ...s, loading: false, error }))
    );
    return () => {
      current = false;
    };
  }, deps); // the caller lists what should trigger a reload

  return state;
}
