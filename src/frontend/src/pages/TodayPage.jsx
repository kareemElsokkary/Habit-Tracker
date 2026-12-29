import {
  badHabitEmoji,
  daysBetween,
  GIVEUP_TEMPLATES,
  HABIT_TEMPLATES,
  isValidDateString,
  KINDS,
  kindInfo,
  localDateString,
  PLAN_TEMPLATES,
  REDUCE_TEMPLATES,
  solutionsBelow,
} from '@move/shared';
import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useClimb } from '../climb/ClimbContext.jsx';
import { Achievements, CompletedSolutions } from '../components/Achievements.jsx';
import { ArrangeLists } from '../components/ArrangeLists.jsx';
import { Awards } from '../components/Awards.jsx';
import { CalendarOverview } from '../components/CalendarOverview.jsx';
import { KindForm } from '../components/forms/KindForm.jsx';
import { MissedList } from '../components/MissedList.jsx';
import { Modal } from '../components/Modal.jsx';
import { PlanCard } from '../components/PlanCard.jsx';
import { ReduceCard } from '../components/ReduceCard.jsx';
import { TodoList } from '../components/TodoList.jsx';
import { TrackingRow } from '../components/TrackingRow.jsx';
import { WeekStrip } from '../components/WeekStrip.jsx';
import { ErrorMessage, Loading } from '../components/ui.jsx';
import { SideLists, useSideHidden } from '../layout/LayoutContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { Emoji, HabitEmoji } from '../components/HabitEmoji.jsx';
import { useNotify } from '../toast/ToastContext.jsx';
import { formatDayMonth, formatWeekdayLong } from '../lib/format.js';

const TEMPLATES = {
  habit: HABIT_TEMPLATES,
  giveup: GIVEUP_TEMPLATES,
  reduce: REDUCE_TEMPLATES,
  plan: PLAN_TEMPLATES,
};

const NEW_HINTS = {
  all: 'A habit, a habit to give up, something to reduce, or a plan',
  habit: 'Every day, on set days, or a number of times a week',
  giveup: 'Replace a bad habit with a good one, in six steps',
  reduce: 'Cut something down, step by step',
  plan: 'A goal with dated tasks',
};

const EMPTY = {
  all: 'Nothing to track yet. Add a habit and it shows up here every day it’s scheduled.',
  habit: 'No habits yet.',
  solution: 'No open solutions.',
  giveup: 'No habits to give up yet.',
  reduce: 'Nothing to reduce yet.',
  plan: 'No plans yet.',
};

// Rows that leave the list once marked done/missed. Plans leave when completed;
// reduce goals stay.
const HIDE_WHEN_TRACKED = new Set(['habit', 'giveup']);

const kindOf = (item) => item.habit.kind ?? 'habit';

// The categories, with the habits made in the mind coach on a tab of their own.
const SOLUTION_TAB = { key: 'solution', label: 'Solutions' };
const TABS = [
  { key: 'all', label: 'All' },
  ...KINDS.flatMap((k) => (k.key === 'habit' ? [k, SOLUTION_TAB] : [k])),
];
const tabOf = (item) => (item.habit.solutionFor ? SOLUTION_TAB.key : kindOf(item));

function doneWord(kind, status) {
  if (kind === 'giveup') return status === 'completed' ? 'marked stayed free' : 'marked slipped';
  return status === 'completed' ? 'marked done' : 'marked missed';
}

export function TodayPage() {
  const today = localDateString();
  const [params, setParams] = useSearchParams();
  const requested = params.get('date');
  const date =
    requested && isValidDateString(requested) && daysBetween(requested, today) >= 0
      ? requested
      : today;
  const tab = TABS.some((t) => t.key === params.get('show')) ? params.get('show') : 'all';

  const { refreshClimb, roundsKey } = useClimb();
  const { data, loading, error, reload, setData } = useAsync(
    () => api.trackingDay(date),
    [date, roundsKey],
  );

  // Bumped after every save/undo so the calendar re-fetches its counts.
  const [calendarKey, setCalendarKey] = useState(0);
  // null | { kind: null } (choose a category) | { kind, template? }
  const [creating, setCreating] = useState(null);
  const notify = useNotify();
  const noSide = useSideHidden('right');
  // Done/missed rows leave the list unless "Show tracked" is on.
  const [showTracked, setShowTracked] = useState(false);
  // A habit whose mind coach is open stays visible until the coach closes.
  const [coachHabitId, setCoachHabitId] = useState(null);

  const setQuery = (next) => {
    const query = {};
    const d = next.date ?? date;
    const t = next.show ?? tab;
    if (d !== today) query.date = d;
    if (t !== 'all') query.show = t;
    setParams(query);
  };
  const selectDate = (next) => setQuery({ date: next });

  const refresh = (habitId) => {
    reload();
    setCalendarKey((k) => k + 1);
    refreshClimb(habitId);
  };

  const createHabit = async (payload) => {
    const { habit } = await api.createHabit(payload); // errors are shown inside the form
    setCreating(null);
    notify(`Created “${habit.name}”.`);
    refresh(habit.id);
  };

  // Update one row locally after a save, then refresh quietly.
  const handleChanged = (habitId, entry) => {
    const before = data?.habits.find((h) => h.habit.id === habitId);
    if (entry && before && before.entry?.status !== entry.status) {
      const word = doneWord(kindOf(before), entry.status);
      notify(
        showTracked
          ? `“${before.habit.name}” ${word}.`
          : `“${before.habit.name}” ${word} and moved to tracked habits.`,
      );
    }
    setData(
      (prev) =>
        prev && {
          ...prev,
          habits: prev.habits.map((h) => (h.habit.id === habitId ? { ...h, entry } : h)),
        },
    );
    refresh(habitId);
  };

  const handleCoachChange = useCallback(
    (habitId, open) =>
      setCoachHabitId((current) => (open ? habitId : current === habitId ? null : current)),
    [],
  );

  const isToday = date === today;
  const items = data?.date === date ? data.habits : null;
  const inTab = items?.filter((i) => tab === 'all' || tabOf(i) === tab) ?? [];
  const scheduled = items?.filter((i) => i.trackable.ok && kindOf(i) !== 'reduce') ?? [];
  const doneCount = scheduled.filter((i) => i.entry?.status === 'completed').length;
  const isTracked = (i) =>
    HIDE_WHEN_TRACKED.has(kindOf(i)) ? Boolean(i.entry) : Boolean(i.habit.completedOn);
  const trackedCount = inTab.filter(isTracked).length;
  const visible = inTab.filter((i) => !isTracked(i) || showTracked || i.habit.id === coachHabitId);
  const countOf = (key) => items?.filter((i) => tabOf(i) === key).length ?? 0;
  const newLabel = tab === 'all' ? 'New' : kindInfo(tab).newLabel;

  const renderItem = ({ item, nested }) => {
    const key = `${item.habit.id}-${date}`;
    const showKind = tab === 'all';
    switch (kindOf(item)) {
      case 'reduce':
        return (
          <ReduceCard
            key={key}
            item={item}
            date={date}
            onSaved={() => refresh(item.habit.id)}
            showKind={showKind}
          />
        );
      case 'plan':
        return (
          <PlanCard
            key={key}
            item={item}
            date={date}
            onSaved={() => refresh()}
            showKind={showKind}
          />
        );
      default:
        return (
          <TrackingRow
            key={key}
            item={item}
            date={date}
            onChanged={handleChanged}
            onCoachChange={handleCoachChange}
            showKind={showKind}
            nested={nested}
          />
        );
    }
  };

  return (
    <div className={`today-layout${noSide ? ' today-layout--no-side' : ''}`}>
      <section className="stack today-layout__main">
        <header className="day-head">
          <h1 className="day-head__title">
            <span className="day-head__weekday">{isToday ? 'Today' : formatWeekdayLong(date)}</span>
            <span className="day-head__date">
              {isToday
                ? `${formatWeekdayLong(date)}, ${formatDayMonth(date)}`
                : formatDayMonth(date)}
            </span>
          </h1>
          {items && scheduled.length > 0 && (
            <p className="day-head__tally">
              {doneCount} of {scheduled.length} done
            </p>
          )}
          <ArrangeLists />
        </header>

        <WeekStrip selected={date} today={today} onSelect={selectDate} />
        {!isToday && (
          <button
            type="button"
            className="button button--link back-to-today"
            onClick={() => selectDate(today)}
          >
            Back to today
          </button>
        )}

        <nav className="kind-tabs" aria-label="Categories">
          {TABS.map((k) => (
            <button
              key={k.key}
              type="button"
              className="kind-tab"
              aria-pressed={tab === k.key}
              onClick={() => setQuery({ show: k.key })}
            >
              {k.label}
              {items && (
                <span className="kind-tab__count">
                  {k.key === 'all' ? items.length : countOf(k.key)}
                </span>
              )}
            </button>
          ))}
        </nav>

        {tab === SOLUTION_TAB.key ? (
          <p className="solutions-hint">
            Solutions come from the Mind Coach. When you miss a habit, choose “Find a solution” and
            your plan shows up here.
          </p>
        ) : (
          <button
            type="button"
            className="add-habit"
            onClick={() => {
              setCreating({ kind: tab === 'all' ? null : tab });
            }}
          >
            <span className="add-habit__plus" aria-hidden="true">
              +
            </span>
            <span className="add-habit__text">
              <b>{newLabel}</b>
              <small>{NEW_HINTS[tab]}</small>
            </span>
          </button>
        )}

        {TEMPLATES[tab] && (
          <div className="ideas">
            <p className="ideas__title" id="ideas-title">
              Ideas to start from
            </p>
            <div className="coach__chips" role="group" aria-labelledby="ideas-title">
              {TEMPLATES[tab].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  className="chip idea-chip"
                  onClick={() => {
                    setCreating({ kind: tab, template: t });
                  }}
                >
                  {t.details?.badHabit ? (
                    // Giving up starts from the bad habit; the new one follows it.
                    <>
                      <b>
                        <Emoji>{badHabitEmoji(t)}</Emoji>
                        {t.details.badHabit}
                      </b>
                      <small>
                        Replace with <HabitEmoji habit={{ ...t, kind: tab }} />
                        {t.name}
                      </small>
                    </>
                  ) : (
                    <>
                      <b>
                        <HabitEmoji habit={{ ...t, kind: tab }} />
                        {t.name}
                      </b>
                      {t.tagline && <small>{t.tagline}</small>}
                    </>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {error ? (
          <ErrorMessage error={error} onRetry={reload} />
        ) : !items ? (
          <Loading label="Loading your habits…" />
        ) : inTab.length === 0 ? (
          <div className="empty">
            <p>{EMPTY[tab]}</p>
            {tab === 'all' && (
              <button
                type="button"
                className="button button--primary"
                onClick={() => setCreating({ kind: 'habit' })}
              >
                Create a habit
              </button>
            )}
          </div>
        ) : (
          <>
            {visible.length > 0 ? (
              <ul className="track-list" aria-busy={loading}>
                {solutionsBelow(visible, (i) => i.habit).map(renderItem)}
              </ul>
            ) : (
              <p className="empty empty--done">
                All habits are tracked for this day. Nicely done for showing up.
              </p>
            )}
            {trackedCount > 0 && (
              <button
                type="button"
                className="button button--quiet show-tracked"
                aria-expanded={showTracked}
                onClick={() => setShowTracked((v) => !v)}
              >
                {showTracked ? 'Hide tracked habits' : `Show tracked habits (${trackedCount})`}
              </button>
            )}
          </>
        )}
        {tab === SOLUTION_TAB.key && <CompletedSolutions />}
      </section>
      <aside className="today-layout__side" aria-label="Day overview">
        <SideLists
          side="right"
          lists={{
            todo: items && (
              <TodoList
                items={items.filter((i) => HIDE_WHEN_TRACKED.has(kindOf(i)))}
                date={date}
                isToday={isToday}
                onChanged={handleChanged}
              />
            ),
            missed: (
              <MissedList
                todo={items ?? []}
                today={today}
                refreshKey={`${calendarKey}-${roundsKey}`}
              />
            ),
            awards: <Awards />,
            calendar: (
              <CalendarOverview
                selectedDate={date}
                today={today}
                onSelect={selectDate}
                refreshKey={`${calendarKey}-${roundsKey}`}
              />
            ),
            achievements: <Achievements />,
          }}
        />
      </aside>

      {creating && !creating.kind && (
        <Modal title="What do you want to add?" onClose={() => setCreating(null)}>
          <ul className="kind-chooser">
            {KINDS.map((k) => (
              <li key={k.key}>
                <button
                  type="button"
                  className="kind-chooser__option"
                  onClick={() => setCreating({ kind: k.key })}
                >
                  <b>{k.newLabel}</b>
                  <small>{NEW_HINTS[k.key]}</small>
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
      {creating?.kind && (
        <Modal
          title={
            creating.template
              ? `${kindInfo(creating.kind).newLabel}: ${creating.template.details?.badHabit ?? creating.template.name}`
              : kindInfo(creating.kind).newLabel
          }
          onClose={() => setCreating(null)}
          wide={creating.kind !== 'habit'}
        >
          <KindForm
            kind={creating.kind}
            template={creating.template}
            onSubmit={createHabit}
            onCancel={() => setCreating(null)}
          />
        </Modal>
      )}
    </div>
  );
}
