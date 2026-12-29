import { validateHabitInput } from '@move/shared';
import { useState } from 'react';

/**
 * Shared submit logic for the habit forms: validates the payload with the
 * same rules as the server, then calls `onSubmit` and shows server errors.
 */
export function useSubmit({ kind, editing, onSubmit }) {
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (payload) => {
    setFormError(null);
    const check = editing
      ? validateHabitInput(payload, { partial: true, kind })
      : validateHabitInput({ ...payload, kind });
    if (check.errors) {
      setErrors(check.errors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      await onSubmit(editing ? payload : { ...payload, kind });
    } catch (error) {
      setErrors(error.fields || {});
      setFormError(error.message);
      setSubmitting(false);
    }
  };

  return { errors, formError, submitting, submit };
}
