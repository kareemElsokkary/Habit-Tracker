import { BAD_HABIT_EMOJIS, badHabitEmoji, habitEmoji } from '@move/shared';

/** The picture next to a habit to give up or reduce. The name already says it. */
export function HabitEmoji({ habit }) {
  const emoji = habit.emoji ?? habitEmoji(habit);
  if (!emoji) return null;
  return (
    <span className="habit-emoji" aria-hidden="true">
      {emoji}
    </span>
  );
}

/** The bad habit a good one replaces: its picture, and its name crossed out. */
export function BadHabit({ habit }) {
  return (
    <span className="bad-habit">
      <span className="habit-emoji" aria-hidden="true">
        {badHabitEmoji(habit)}
      </span>
      <s>{habit.details?.badHabit ?? habit.name}</s>
    </span>
  );
}

/** An emoji in front of a chip or label; screen readers skip it. */
export function Emoji({ children }) {
  if (!children) return null;
  return (
    <span className="chip-emoji" aria-hidden="true">
      {children}
    </span>
  );
}

/** Pick the picture; it follows the habit's name until you choose one. */
export function EmojiPicker({ value, onChange, legend = 'Choose an emoji' }) {
  return (
    <fieldset className="field">
      <legend>{legend}</legend>
      <div className="emoji-picker">
        {BAD_HABIT_EMOJIS.map(({ emoji, label }) => (
          <button
            key={emoji}
            type="button"
            className="emoji-picker__option"
            aria-label={label}
            title={label}
            aria-pressed={value === emoji}
            onClick={() => onChange(emoji)}
          >
            {emoji}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
