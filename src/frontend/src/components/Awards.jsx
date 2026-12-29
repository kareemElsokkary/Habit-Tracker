import { AWARDS, formatSteps } from '@move/shared';
import { useEffect, useState } from 'react';
import { useClimb } from '../climb/ClimbContext.jsx';
import { formatDayMonth } from '../lib/format.js';
import { playAward } from '../sound/sounds.js';
import { useNotify } from '../toast/ToastContext.jsx';

const ICONS = {
  firstSpark: 'M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8z',
  halfway: 'M5 21V4M5 4h11l-2.5 4L16 12H5',
  eighty: 'M4 20l6-10 3 5 2-3 5 8z',
  completed:
    'M7 4h10v3a5 5 0 0 1-10 0zM5 5H3v2a4 4 0 0 0 4 4M19 5h2v2a4 4 0 0 1-4 4M10 14h4l1 4H9zM8 20h8',
};
const PARTY_MS = 5000;

/** The habit that just earned awards since the climbs were last seen, or null. */
function findNewAwards(before, now) {
  for (const climb of now) {
    const old = before.find((c) => c.habitId === climb.habitId && c.round === climb.round);
    const keys = old
      ? AWARDS.map((a) => a.key).filter((k) => climb.awards?.[k] && !old.awards?.[k])
      : [];
    if (keys.length > 0) return { climb, keys };
  }
  return null;
}

function statusOf(award, climb) {
  const earnedOn = climb.awards?.[award.key];
  if (earnedOn) return `Earned ${formatDayMonth(earnedOn)}`;
  if (award.key === 'firstSpark') return 'Mark it done once';
  if (!climb.targetDays) return 'Set target days to unlock';
  const left = Math.max(0, climb.targetDays * award.share - climb.score);
  const days = Math.ceil(left * 2) / 2;
  return `${formatSteps(days)} ${days === 1 ? 'day' : 'days'} to go`;
}

/**
 * One award. Click it: an earned one zooms and sparkles, one still to earn
 * shakes its head; both say what it is for.
 */
function Award({ award, climb, isNew }) {
  const [clicks, setClicks] = useState(0);
  const [open, setOpen] = useState(false);
  const earned = Boolean(climb.awards?.[award.key]);
  const playing = isNew ? ' is-new' : clicks > 0 ? ' is-clicked' : '';
  return (
    <li className={`award award--${award.key}${earned ? ' is-earned' : ''}${playing}`}>
      <button
        type="button"
        className="award__button"
        aria-expanded={open}
        onClick={() => {
          setClicks(clicks + 1);
          setOpen(!open);
        }}
      >
        <span key={clicks} className="award__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d={ICONS[award.key]} />
          </svg>
          {earned &&
            Array.from({ length: 8 }, (_, i) => (
              <i key={i} className="award__spark" style={{ '--angle': `${i * 45}deg` }} />
            ))}
        </span>
        <span className="award__text">
          <b>{award.label}</b>
          <small>{statusOf(award, climb)}</small>
          {open && <small className="award__hint">{award.hint}</small>}
        </span>
        <span className="visually-hidden">{earned ? ', earned' : ', not earned yet'}</span>
      </button>
    </li>
  );
}

/** The selected challenge's four awards, in Today's right column. */
export function Awards() {
  const { climbs, selectedId, walk } = useClimb();
  const notify = useNotify();
  const [{ seen, party }, setState] = useState({ seen: climbs, party: null });

  // Celebrate once the climber has arrived on his new step.
  if (climbs && climbs !== seen && !walk) {
    setState({ seen: climbs, party: (seen && findNewAwards(seen, climbs)) ?? party });
  }

  useEffect(() => {
    if (!party) return undefined;
    const labels = AWARDS.filter((a) => party.keys.includes(a.key)).map((a) => a.label);
    const word = labels.length === 1 ? 'Award' : 'Awards';
    notify(`${word} earned: ${labels.join(', ')} (${party.climb.name})`, 'win');
    if (!party.keys.includes('completed')) playAward(); // the summit has its own fanfare
    const timer = setTimeout(() => setState((s) => ({ ...s, party: null })), PARTY_MS);
    return () => clearTimeout(timer);
  }, [party, notify]);

  if (!climbs) return null;
  // A finished habit leaves the challenges; its last award still gets its moment.
  const c = party?.climb ?? climbs.find((x) => x.habitId === selectedId);
  const earnedCount = AWARDS.filter((a) => c?.awards?.[a.key]).length;
  // Each completed round earned all four awards.
  const total = climbs.reduce(
    (sum, x) =>
      sum +
      (x.completions?.length ?? 0) * AWARDS.length +
      (x.achieved ? 0 : AWARDS.filter((a) => x.awards?.[a.key]).length),
    0,
  );

  return (
    <section className="side-card awards" aria-labelledby="awards-title">
      <div className="awards__head">
        <h2 id="awards-title" className="awards__title">
          Awards
        </h2>
        {c && <span className="awards__count">{earnedCount}/4</span>}
      </div>
      {c ? (
        <>
          <p className="awards__for">
            {c.name}
            {c.round > 1 && ` · round ${c.round} (completed ${c.completions.length}×)`}
          </p>
          <ul className="awards__list">
            {AWARDS.map((a) => (
              <Award
                key={`${c.habitId}-${a.key}`}
                award={a}
                climb={c}
                isNew={Boolean(party?.keys.includes(a.key))}
              />
            ))}
          </ul>
        </>
      ) : (
        <p className="side-card__empty">Take on a challenge to earn its four awards.</p>
      )}
      <p className="awards__total">
        {total === 1 ? '1 award' : `${total} awards`} earned across all habits
      </p>
    </section>
  );
}
