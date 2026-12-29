import {
  localDateString,
  MILESTONE_EMOJI,
  milestoneLabel,
  giveUpProgram,
  programStats,
} from '@move/shared';
import { useState } from 'react';
import { api } from '../api/client.js';
import { useClimb } from '../climb/ClimbContext.jsx';
import { formatWeekdayLong } from '../lib/format.js';
import { CravingModal } from './CravingModal.jsx';
import { Emoji } from './HabitEmoji.jsx';
import { ErrorToast } from '../toast/ToastContext.jsx';
import { Emergency } from './Emergency.jsx';

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function trendText({ thisWeek, lastWeek }) {
  if (!lastWeek) return null;
  const diff = lastWeek - thisWeek;
  if (diff === 0) return 'Same as last week';
  return diff > 0 ? `${diff} fewer than last week` : `${-diff} more than last week`;
}

/**
 * What a give-up habit shows on Today: your goals and triggers, days free,
 * cravings and their trend, the program's results, a question about an
 * unanswered yesterday, and the Emergency and Log craving buttons.
 */
export function GiveUpPanel({ habit, stats, date, labels, onSlipped, onSlippedYesterday }) {
  const { dataChanged } = useClimb();
  const [open, setOpen] = useState(null); // null | 'craving' | 'emergency'
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const d = habit.details ?? {};
  const triggers = [...(d.triggers?.emotions ?? []), ...(d.triggers?.situations ?? [])];
  const program = giveUpProgram(d.program);
  const { cravings, yesterday } = stats;
  const isToday = date === localDateString();
  const trend = cravings && trendText(cravings);

  const answerYesterday = async (status) => {
    setSaving(true);
    setError(null);
    try {
      await api.saveEntry(habit.id, yesterday, { status });
      // After a slip the coach opens; Today is reloaded when it closes.
      if (status === 'missed') onSlippedYesterday(yesterday);
      else dataChanged(habit.id);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="giveup">
      {yesterday && isToday && (
        <div className="giveup__yesterday" role="group" aria-label="How was yesterday?">
          <p>
            <b>How was yesterday?</b> You haven’t answered for {formatWeekdayLong(yesterday)} yet.
          </p>
          <div className="giveup__buttons">
            <button
              type="button"
              className="chip"
              disabled={saving}
              onClick={() => answerYesterday('completed')}
            >
              {labels[0]} yesterday
            </button>
            <button
              type="button"
              className="chip"
              disabled={saving}
              onClick={() => answerYesterday('missed')}
            >
              {labels[1]} yesterday
            </button>
          </div>
          <ErrorToast message={error} />
        </div>
      )}

      <ul className="giveup__stats" aria-label="Your progress">
        <li>
          <b>{stats.daysFree}</b> {stats.daysFree === 1 ? 'day' : 'days'} free in a row
        </li>
        <li>
          <b>{stats.totalFree}</b> free {stats.totalFree === 1 ? 'day' : 'days'}
        </li>
        <li>
          <b>{stats.setbacks}</b> {stats.setbacks === 1 ? 'setback' : 'setbacks'}
        </li>
        {cravings && (
          <li>
            <b>{cravings.thisWeek}</b> {cravings.thisWeek === 1 ? 'craving' : 'cravings'} resisted
            this week{cravings.today > 0 && ` (${cravings.today} today)`}
          </li>
        )}
      </ul>
      {(trend || cravings?.weaker) && (
        <p className="giveup__line giveup__good">
          {[trend, cravings.weaker && 'Your cravings are getting weaker']
            .filter(Boolean)
            .join('. ')}
          .
        </p>
      )}
      {program && (
        <ul className="giveup__program" aria-label={program.name}>
          {programStats(d.program, stats).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      {d.goals?.length > 0 && (
        <p className="giveup__line">
          <b>Goals:</b> {d.goals.join(', ')}
        </p>
      )}
      {triggers.length > 0 && (
        <p className="giveup__line">
          <b>Triggers:</b> {triggers.join(', ')}
        </p>
      )}
      {stats.nextMilestone && (
        <p className="giveup__line">
          <b>Next milestone:</b> <Emoji>{MILESTONE_EMOJI[stats.nextMilestone]}</Emoji>
          {milestoneLabel(stats.nextMilestone)}, in{' '}
          {count(stats.nextMilestone - stats.daysFree, 'day')}
        </p>
      )}

      {!habit.achieved && (
        <div className="giveup__buttons">
          {isToday && (
            <button
              type="button"
              className="button button--urgent"
              aria-label={`Emergency: ${d.badHabit ?? habit.name}`}
              onClick={() => setOpen('emergency')}
            >
              Emergency
            </button>
          )}
          <button type="button" className="button button--quiet" onClick={() => setOpen('craving')}>
            Log craving
          </button>
        </div>
      )}

      {open === 'craving' && (
        <CravingModal habit={habit} date={date} onClose={() => setOpen(null)} />
      )}
      {open === 'emergency' && (
        <Emergency
          item={{ habit, giveUp: stats }}
          onSlipped={onSlipped}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
