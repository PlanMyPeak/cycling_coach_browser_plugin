import { useState, type FormEvent, type ReactElement } from 'react';

interface LookupOverrideFieldProps {
  onSave: (athleteId: string) => Promise<void>;
}

/**
 * Development-only stand-in for the athlete lookup: the developer types the
 * PlanMyPeak athlete id for the TrainingPeaks athlete on screen. Rendered
 * only when `useAthleteLookupOverride` offers it, which no distribution build
 * does.
 */
export function LookupOverrideField({
  onSave,
}: LookupOverrideFieldProps): ReactElement {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = (event: FormEvent): void => {
    event.preventDefault();
    setError(null);
    setIsSaving(true);
    void onSave(value)
      .catch((saveError: unknown) => {
        setError(
          saveError instanceof Error
            ? saveError.message
            : 'The id could not be saved'
        );
      })
      .finally(() => setIsSaving(false));
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-3 rounded-lg border border-dashed border-amber-400 bg-amber-50 p-3"
    >
      <label
        htmlFor="athlete-lookup-override"
        className="block text-xs font-semibold text-amber-900"
      >
        PlanMyPeak athlete id (development only)
      </label>
      <p className="mt-1 text-xs text-amber-800">
        Used in place of the athlete lookup until that exists. Paste the id of a
        real athlete of the signed-in coach on this environment.
      </p>
      <input
        id="athlete-lookup-override"
        type="text"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        autoComplete="off"
        spellCheck={false}
        className="mt-2 w-full rounded border border-amber-300 bg-white px-2 py-1 font-mono text-xs text-gray-900"
      />
      {error && (
        <p role="alert" className="mt-1 text-xs text-red-700">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={isSaving || value.trim() === ''}
        className="mt-2 rounded bg-amber-600 px-3 py-1 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-50"
      >
        Use this id
      </button>
    </form>
  );
}
