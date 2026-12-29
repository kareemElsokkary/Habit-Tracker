import { addDays, daysBetween, startOfIsoWeek } from '@move/shared';
import { dayOfMonth, formatLongDate, formatWeekdayShort } from '../lib/format.js';

/** Mon–Sun day picker for the week containing `selected`. Future days are disabled. */
export function WeekStrip({ selected, today, onSelect }) {
  const weekStart = startOfIsoWeek(selected);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const nextWeekStart = addDays(weekStart, 7);
  const canGoForward = daysBetween(nextWeekStart, today) >= 0;

  return (
    <div className="week">
      <button
        type="button"
        className="week__step"
        aria-label="Previous week"
        onClick={() => onSelect(addDays(selected, -7))}
      >
        <span aria-hidden="true">‹</span>
      </button>
      <ol className="week__days">
        {days.map((day) => {
          const future = daysBetween(today, day) > 0;
          const isSelected = day === selected;
          return (
            <li key={day}>
              <button
                type="button"
                className={`week__day${isSelected ? ' is-selected' : ''}${day === today ? ' is-today' : ''}`}
                aria-pressed={isSelected}
                aria-label={`${formatLongDate(day)}${day === today ? ' (today)' : ''}`}
                disabled={future}
                onClick={() => onSelect(day)}
              >
                <span className="week__weekday">{formatWeekdayShort(day)}</span>
                <span className="week__num">{dayOfMonth(day)}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        className="week__step"
        aria-label="Next week"
        disabled={!canGoForward}
        onClick={() => {
          const target = addDays(selected, 7);
          onSelect(daysBetween(target, today) >= 0 ? target : today);
        }}
      >
        <span aria-hidden="true">›</span>
      </button>
    </div>
  );
}
