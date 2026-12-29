import { localDateString } from '@move/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client.js';

const ClimbContext = createContext({
  climbs: null,
  active: null,
  selectedId: null,
  select: () => {},
  refreshClimb: () => {},
  startRound: async () => {},
  raiseTarget: async () => {},
  dataChanged: () => {},
  roundsKey: 0,
  walk: null,
  startWalk: () => {},
  endWalk: () => {},
});

let walkCounter = 0;

/**
 * Every habit has its own climb. Pages call refreshClimb(habitId) after
 * tracking a habit; the panel then switches to that habit's climb.
 *
 * A "walk" is the little person leaving a habit's Done/Missed buttons and
 * walking to the stairs. While it lasts, the climber in the panel waits; when
 * it ends, the climber steps up or down.
 */
export function ClimbProvider({ children }) {
  const [climbs, setClimbs] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [version, setVersion] = useState(0);
  const [walk, setWalk] = useState(null);
  // Bumped when a habit changes outside the Today list, so Today can show the habit again.
  const [roundsKey, setRoundsKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api
      .climb(localDateString())
      .then((data) => !cancelled && setClimbs(data.climbs))
      .catch(() => {}); // the climber is a bonus; never block the page
    return () => {
      cancelled = true;
    };
  }, [version]);

  const refreshClimb = useCallback((habitId) => {
    if (habitId) setSelectedId(habitId);
    setVersion((v) => v + 1);
  }, []);

  /** A habit was changed outside the Today list: reload the climbs and Today. */
  const dataChanged = useCallback(
    (habitId) => {
      refreshClimb(habitId);
      setRoundsKey((k) => k + 1);
    },
    [refreshClimb],
  );

  /** Take an achieved habit on again; its climb is selected. */
  const startRound = useCallback(
    async (habitId) => {
      await api.startRound(habitId);
      dataChanged(habitId);
    },
    [dataChanged],
  );

  /** Give an achieved habit a bigger target; its climb goes on. */
  const raiseTarget = useCallback(
    async (habitId, targetDays) => {
      await api.updateHabit(habitId, { targetDays });
      dataChanged(habitId);
    },
    [dataChanged],
  );

  /** from: the sitting person's screen rectangle; direction: 'up' or 'down'. */
  const startWalk = useCallback((habitId, from, direction) => {
    walkCounter += 1;
    setSelectedId(habitId);
    setWalk({ id: walkCounter, habitId, from, direction });
  }, []);
  const endWalk = useCallback((id) => {
    setWalk((current) => (current && current.id === id ? null : current));
  }, []);

  // Achieved habits leave the challenges; they wait in Achievements.
  const active = useMemo(() => climbs?.filter((c) => !c.achieved) ?? null, [climbs]);

  // Fall back to the first challenge when nothing (or an achieved or removed
  // habit) is selected.
  const current = active?.some((c) => c.habitId === selectedId)
    ? selectedId
    : (active?.[0]?.habitId ?? null);

  const value = useMemo(
    () => ({
      climbs,
      active,
      selectedId: current,
      select: setSelectedId,
      refreshClimb,
      startRound,
      raiseTarget,
      dataChanged,
      roundsKey,
      walk,
      startWalk,
      endWalk,
    }),
    [
      climbs,
      active,
      current,
      refreshClimb,
      startRound,
      raiseTarget,
      dataChanged,
      roundsKey,
      walk,
      startWalk,
      endWalk,
    ],
  );
  return <ClimbContext.Provider value={value}>{children}</ClimbContext.Provider>;
}

export const useClimb = () => useContext(ClimbContext);
