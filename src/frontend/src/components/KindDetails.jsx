import { everyText, GIVEUP_WHEN, giveUpProgram, kindInfo, PLAN_CATEGORIES } from '@move/shared';
import { BadHabit } from './HabitEmoji.jsx';
import { formatLongDate } from '../lib/format.js';

/** Category-specific rows for the habit detail list (<dl>). */
export function KindDetails({ habit }) {
  const d = habit.details ?? {};
  const rows = [['Category', kindInfo(habit.kind).label]];
  if (habit.kind === 'new') {
    rows.push(['When', d.tryDate ? formatLongDate(d.tryDate) : 'Not planned yet']);
  }
  if (habit.kind === 'habit' && d.goals?.length) rows.push(['Goals', d.goals.join(', ')]);
  if (habit.kind === 'giveup') {
    rows.push(['Bad habit', <BadHabit key="bad" habit={habit} />]);
    rows.push(['Good habit instead', habit.name]);
    const program = giveUpProgram(d.program);
    if (program) {
      const numbers = program.fields.map((f) => `${f.label}: ${d.program[f.key]}`).join(', ');
      rows.push(['Program', `${program.name} (${numbers})`]);
    }
    if (d.goals?.length) rows.push(['Goals', d.goals.join(', ')]);
    const t = d.triggers ?? {};
    const when = GIVEUP_WHEN.find((w) => w.key === t.when)?.label;
    const triggers = [when, t.why, ...(t.emotions ?? []), ...(t.situations ?? []), d.place]
      .filter(Boolean)
      .join(', ');
    if (triggers) rows.push(['Triggers', triggers]);
  }
  if (habit.kind === 'reduce') {
    rows.push([
      'Plan',
      `From ${d.start} to ${d.target} ${d.unit} a day, ${d.step} less ${everyText(d.every)}, starting ${formatLongDate(d.from)}`,
    ]);
  }
  if (habit.kind === 'plan') {
    rows.push(['Plan category', PLAN_CATEGORIES.find((c) => c.key === d.category)?.label]);
    rows.push([
      'Dates',
      `${formatLongDate(d.startDate)}${d.endDate ? ` to ${formatLongDate(d.endDate)}` : ''}`,
    ]);
  }
  return rows.map(([label, value]) => (
    <div key={label} className={label === 'Category' ? undefined : 'details__wide'}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  ));
}
