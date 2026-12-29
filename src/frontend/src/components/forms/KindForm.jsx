import { ScoreHint } from '../ScoreHint.jsx';
import { HabitForm } from '../HabitForm.jsx';
import { GiveUpForm } from './GiveUpForm.jsx';
import { NewThingForm } from './NewThingForm.jsx';
import { PlanForm } from './PlanForm.jsx';
import { ReduceForm } from './ReduceForm.jsx';

const FORMS = {
  new: NewThingForm,
  giveup: GiveUpForm,
  reduce: ReduceForm,
  plan: PlanForm,
};

const LABELS = {
  habit: ['Create habit', 'Creating…'],
  new: ['Add it', 'Adding…'],
  giveup: ['Start the challenge', 'Starting…'],
  reduce: ['Start reducing', 'Starting…'],
  plan: ['Create plan', 'Creating…'],
};

/** The create/edit form for a category. `habit` = edit, `template` = prefill. */
export function KindForm({ kind, habit, template, onSubmit, onCancel }) {
  const [submitLabel, submittingLabel] = habit ? ['Save changes', 'Saving…'] : LABELS[kind];
  const props = { habit, template, onSubmit, onCancel, submitLabel, submittingLabel };
  const Form = kind === 'habit' ? HabitForm : FORMS[kind];
  return (
    <>
      {!habit && kind !== 'plan' && kind !== 'new' && <ScoreHint />}
      <Form {...props} {...(kind === 'habit' && { className: 'stack' })} />
    </>
  );
}
