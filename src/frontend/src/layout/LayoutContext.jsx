import { normalizeLayout, SIDE_LISTS, toggleList } from '@move/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { api } from '../api/client.js';
import { useNotify } from '../toast/ToastContext.jsx';

const LayoutContext = createContext({ layout: normalizeLayout(null), setLayout: () => {} });

// A copy in the browser, so the lists don't jump while the account's layout loads.
const cacheKey = (userId) => `move-layout-${userId}`;
function readCache(userId) {
  try {
    return normalizeLayout(JSON.parse(localStorage.getItem(cacheKey(userId))));
  } catch {
    return normalizeLayout(null);
  }
}
function writeCache(userId, layout) {
  try {
    localStorage.setItem(cacheKey(userId), JSON.stringify(layout));
  } catch {
    // Without storage the layout still comes from the account.
  }
}

/** The signed-in user's arrangement of the side lists. */
export function LayoutProvider({ userId, children }) {
  const notify = useNotify();
  const [layout, setShown] = useState(() => readCache(userId));

  useEffect(() => {
    let cancelled = false;
    api
      .getLayout()
      .then((res) => {
        if (cancelled) return;
        const saved = normalizeLayout(res.layout);
        setShown(saved);
        writeCache(userId, saved);
      })
      .catch(() => {}); // keep the cached layout
    return () => {
      cancelled = true;
    };
  }, [userId]);

  /** Shows the new layout at once and saves it to the account. */
  const setLayout = useCallback(
    async (next) => {
      setShown(next);
      writeCache(userId, next);
      try {
        await api.saveLayout(next);
      } catch (e) {
        notify(`Your lists couldn’t be saved: ${e.message}`, 'error');
      }
    },
    [userId, notify],
  );

  const value = useMemo(() => ({ layout, setLayout }), [layout, setLayout]);
  return <LayoutContext.Provider value={value}>{children}</LayoutContext.Provider>;
}

export const useLayout = () => useContext(LayoutContext);

// Hidden, these still do their job: the "Habit completed!" pop-up and the
// award notifications come from them.
const KEEP_RUNNING = new Set(['climb', 'awards']);

/**
 * The lists of one side in the user's order. Each has a Hide button; the hidden
 * ones wait at the end, one click away. lists: { key: element }.
 */
export function SideLists({ side, lists }) {
  const { layout, setLayout } = useLayout();
  const boxRef = useRef(null);
  const focusNext = useRef(null);
  const labelOf = (key) => SIDE_LISTS[side].find((l) => l.key === key).label;
  const hidden = layout[side].filter((key) => layout.hidden.includes(key));

  // The button just used is gone: go on at its counterpart.
  useEffect(() => {
    if (!focusNext.current) return;
    boxRef.current?.querySelector(`[data-toggle="${focusNext.current}"]`)?.focus();
    focusNext.current = null;
  }, [layout]);
  const toggle = (key) => {
    focusNext.current = key;
    setLayout(toggleList(layout, key));
  };

  return (
    <div ref={boxRef} className="side-lists">
      {layout[side].map((key) => {
        const isHidden = layout.hidden.includes(key);
        if (isHidden && !KEEP_RUNNING.has(key)) return null;
        return (
          <div key={key} className="side-list" data-list={key} hidden={isHidden}>
            {!isHidden && (
              <button
                type="button"
                className="side-list__hide"
                data-toggle={key}
                aria-label={`Hide ${labelOf(key)}`}
                onClick={() => toggle(key)}
              >
                Hide
              </button>
            )}
            {lists[key]}
          </div>
        );
      })}
      {hidden.length > 0 && (
        <div className="side-hidden" role="group" aria-label="Hidden lists">
          <span aria-hidden="true">Hidden:</span>
          {hidden.map((key) => (
            <button
              key={key}
              type="button"
              className="chip"
              data-toggle={key}
              aria-label={`Show ${labelOf(key)}`}
              onClick={() => toggle(key)}
            >
              + {labelOf(key)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** True when the user hid every list of a side, so its column can go. */
export function useSideHidden(side) {
  const { layout } = useLayout();
  return layout[side].every((key) => layout.hidden.includes(key));
}
