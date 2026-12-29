import { missReasonLabel } from '@move/shared';

/** Read-only reflection for a missed day: reason, what got in the way, plan for next time. */
export function ReflectionView({ entry }) {
  const reason = missReasonLabel(entry.failureCategory);
  if (!reason && !entry.failureReason && !entry.recoveryStrategy) return null;
  return (
    <dl className="reflection-view">
      {reason && (
        <>
          <dt>Main reason</dt>
          <dd>{reason}</dd>
        </>
      )}
      {entry.failureReason && (
        <>
          <dt>What got in the way</dt>
          <dd>{entry.failureReason}</dd>
        </>
      )}
      {entry.recoveryStrategy && (
        <>
          <dt>Next time</dt>
          <dd>{entry.recoveryStrategy}</dd>
        </>
      )}
    </dl>
  );
}

export const hasReflection = (entry) =>
  Boolean(entry?.failureCategory || entry?.failureReason || entry?.recoveryStrategy);
