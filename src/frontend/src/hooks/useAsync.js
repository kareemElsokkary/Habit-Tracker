import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Runs `load` whenever `deps` change and tracks loading / error / data.
 * Stale responses from earlier runs are ignored.
 */
export function useAsync(load, deps) {
  const [state, setState] = useState({ loading: true, error: null, data: null });
  const runId = useRef(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- callers pass explicit deps
  const stableLoad = useCallback(load, deps);

  const run = useCallback(async () => {
    const id = ++runId.current;
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const data = await stableLoad();
      if (id === runId.current) setState({ loading: false, error: null, data });
    } catch (error) {
      if (id === runId.current) setState((prev) => ({ ...prev, loading: false, error }));
    }
  }, [stableLoad]);

  useEffect(() => {
    run();
  }, [run]);

  const setData = useCallback((update) => {
    setState((prev) => ({
      ...prev,
      data: typeof update === 'function' ? update(prev.data) : update,
    }));
  }, []);

  return { ...state, reload: run, setData };
}
