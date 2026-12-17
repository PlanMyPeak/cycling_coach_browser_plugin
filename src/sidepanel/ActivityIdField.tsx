import { useState, type FormEvent, type ReactElement } from 'react';

import { isPlanMyPeakActivityId } from '@/schemas/planMyPeakActivity.schema';

interface ActivityIdFieldProps {
  /** The id typed for this panel, or null while the mock file decides. */
  value: string | null;
  onChange: (activityId: string | null) => void;
}

/**
 * Development only: type the PlanMyPeak activity the activity view shows.
 *
 * It stands in for the lookup PlanMyPeak does not have yet, so a developer
 * can look at any activity of the mocked athlete without rebuilding. Rules:
 *
 * - **Local-target builds only.** It is rendered behind
 *   `ATHLETE_LOOKUP_OVERRIDE_AVAILABLE`, so a distribution build carries
 *   neither the field nor its strings (the bundle test asserts it).
 * - **In memory only.** The id lives in the panel's state: not in storage,
 *   not in a runtime message of its own, and no web page can set it.
 * - **Same checks as any activity.** The typed id goes through the ordinary
 *   review read, which is refused unless PlanMyPeak says the activity belongs
 *   to the athlete the panel resolved. Typing an id can never show another
 *   athlete's ride.
 */
export function ActivityIdField({
  value,
  onChange,
}: ActivityIdFieldProps): ReactElement {
  const [draft, setDraft] = useState(value ?? '');
  const [invalid, setInvalid] = useState(false);

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const typed = draft.trim();
    if (typed === '') {
      setInvalid(false);
      onChange(null);
      return;
    }
    if (!isPlanMyPeakActivityId(typed)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    onChange(typed.toLowerCase());
  };

  return (
    <form
      onSubmit={submit}
      data-testid="activity-id-field"
      className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-2"
    >
      <label
        htmlFor="dev-activity-id"
        className="block text-xs font-medium text-amber-800"
      >
        Development: PlanMyPeak activity id
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id="dev-activity-id"
          type="text"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          spellCheck={false}
          autoComplete="off"
          placeholder="00000000-0000-0000-0000-000000000000"
          className="min-w-0 flex-1 rounded border border-amber-300 bg-white px-2 py-1 font-mono text-xs text-[#1b2540]"
        />
        <button
          type="submit"
          className="rounded border border-amber-400 bg-white px-2 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
        >
          Show
        </button>
      </div>
      {invalid && (
        <p className="mt-1 text-xs text-[#b91c1c]">
          That is not a PlanMyPeak activity id.
        </p>
      )}
      <p className="mt-1 text-xs text-amber-800">
        Leave empty to use the activity from the mock file. Not saved.
      </p>
    </form>
  );
}
