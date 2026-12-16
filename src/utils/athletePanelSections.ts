/**
 * Which parts of the athlete side panel a coach has chosen to see.
 *
 * Stored as the list of hidden sections, so a section added in a later
 * version is visible until the coach hides it. This is a display preference
 * and says nothing about any athlete.
 */

export const ATHLETE_PANEL_SECTIONS = [
  'fitness',
  'fatigue',
  'form',
  'restingHr',
  'thisWeek',
  'loadCheck',
  'rangePeaks',
  'dailyPeaks',
  'powerLevels',
  'powerCurve',
  'fatigueResistance',
] as const;

export type AthletePanelSectionKey = (typeof ATHLETE_PANEL_SECTIONS)[number];

export type AthletePanelSectionVisibility = Record<
  AthletePanelSectionKey,
  boolean
>;

export const ATHLETE_PANEL_SECTION_LABELS: Record<
  AthletePanelSectionKey,
  string
> = {
  fitness: 'Fitness (CTL)',
  fatigue: 'Fatigue (ATL)',
  form: 'Form (TSB)',
  restingHr: 'Resting HR 7D',
  thisWeek: 'This week',
  loadCheck: 'Next week load check',
  rangePeaks: 'Peaks, last 90 days',
  dailyPeaks: 'Daily peaks',
  powerLevels: 'Power levels',
  powerCurve: 'Power-duration curve',
  fatigueResistance: 'Fatigue resistance',
};

/** The load check is drawn inside the This week card and needs its week. */
export const ATHLETE_PANEL_SECTION_PARENT: Partial<
  Record<AthletePanelSectionKey, AthletePanelSectionKey>
> = { loadCheck: 'thisWeek' };

function isSectionKey(value: unknown): value is AthletePanelSectionKey {
  return (
    typeof value === 'string' &&
    (ATHLETE_PANEL_SECTIONS as readonly string[]).includes(value)
  );
}

/** The hidden sections in a stored value; anything unrecognised is ignored. */
export function parseHiddenAthletePanelSections(
  stored: unknown
): AthletePanelSectionKey[] {
  if (!Array.isArray(stored)) {
    return [];
  }
  return ATHLETE_PANEL_SECTIONS.filter((key) =>
    stored.some((entry) => isSectionKey(entry) && entry === key)
  );
}

/** Every section visible except the hidden ones. */
export function athletePanelSectionVisibility(
  hidden: readonly AthletePanelSectionKey[]
): AthletePanelSectionVisibility {
  return Object.fromEntries(
    ATHLETE_PANEL_SECTIONS.map((key) => [key, !hidden.includes(key)])
  ) as AthletePanelSectionVisibility;
}

/**
 * What is actually drawn: a section hidden through its parent is not shown
 * even when its own setting is on.
 */
export function effectiveAthletePanelSections(
  visibility: AthletePanelSectionVisibility
): AthletePanelSectionVisibility {
  return Object.fromEntries(
    ATHLETE_PANEL_SECTIONS.map((key) => {
      const parent = ATHLETE_PANEL_SECTION_PARENT[key];
      return [key, visibility[key] && (parent ? visibility[parent] : true)];
    })
  ) as AthletePanelSectionVisibility;
}

export const ALL_ATHLETE_PANEL_SECTIONS_VISIBLE: AthletePanelSectionVisibility =
  athletePanelSectionVisibility([]);
