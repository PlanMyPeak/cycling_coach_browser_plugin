import { describe, expect, it } from 'vitest';

import {
  ALL_ATHLETE_PANEL_SECTIONS_VISIBLE,
  ATHLETE_PANEL_SECTIONS,
  ATHLETE_PANEL_SECTION_LABELS,
  athletePanelSectionVisibility,
  effectiveAthletePanelSections,
  parseHiddenAthletePanelSections,
} from '@/utils/athletePanelSections';

describe('athletePanelSections', () => {
  it('should show every section by default', () => {
    expect(Object.values(ALL_ATHLETE_PANEL_SECTIONS_VISIBLE)).toEqual(
      ATHLETE_PANEL_SECTIONS.map(() => true)
    );
  });

  it('should label every section', () => {
    for (const key of ATHLETE_PANEL_SECTIONS) {
      expect(ATHLETE_PANEL_SECTION_LABELS[key]).toBeTruthy();
    }
  });

  it('should hide only the listed sections', () => {
    expect(athletePanelSectionVisibility(['form', 'restingHr'])).toEqual({
      fitness: true,
      fatigue: true,
      form: false,
      restingHr: false,
      thisWeek: true,
      loadCheck: true,
      rangePeaks: true,
      dailyPeaks: true,
      powerLevels: true,
      powerCurve: true,
      fatigueResistance: true,
      coachFeedback: true,
      activityProfile: true,
      aerobicDecoupling: true,
      similarEfforts: true,
      activityComparison: true,
      compliance: true,
    });
  });

  it('should know which sections belong to the activity view', async () => {
    const { ACTIVITY_VIEW_SECTIONS, isActivityViewSection } =
      await import('@/utils/athletePanelSections');

    expect([...ACTIVITY_VIEW_SECTIONS]).toEqual([
      'coachFeedback',
      'activityProfile',
      'aerobicDecoupling',
      'similarEfforts',
      'activityComparison',
      'compliance',
    ]);
    expect(isActivityViewSection('similarEfforts')).toBe(true);
    expect(isActivityViewSection('fitness')).toBe(false);
  });

  it.each([undefined, null, 'form', 7, { form: true }])(
    'should treat the stored value %j as nothing hidden',
    (stored) => {
      expect(parseHiddenAthletePanelSections(stored)).toEqual([]);
    }
  );

  it('should ignore unknown and duplicate entries and keep a stable order', () => {
    expect(
      parseHiddenAthletePanelSections([
        'loadCheck',
        'retired-section',
        42,
        'fitness',
        'loadCheck',
      ])
    ).toEqual(['fitness', 'loadCheck']);
  });

  it('should not draw the load check when its week is hidden', () => {
    const effective = effectiveAthletePanelSections(
      athletePanelSectionVisibility(['thisWeek'])
    );

    expect(effective.thisWeek).toBe(false);
    expect(effective.loadCheck).toBe(false);
    expect(effective.fitness).toBe(true);
  });
});

describe('ATHLETE_PANEL_SECTION_VIEWS', () => {
  it('should list every section exactly once, the workout view being the activity sections', async () => {
    const {
      ATHLETE_PANEL_SECTIONS,
      ATHLETE_PANEL_SECTION_VIEWS,
      ACTIVITY_VIEW_SECTIONS,
      athletePanelViewSections,
    } = await import('@/utils/athletePanelSections');

    const listed = ATHLETE_PANEL_SECTION_VIEWS.flatMap(
      athletePanelViewSections
    );
    expect([...listed].sort()).toEqual([...ATHLETE_PANEL_SECTIONS].sort());
    expect(new Set(listed).size).toBe(listed.length);

    const workout = ATHLETE_PANEL_SECTION_VIEWS.find((v) => v.id === 'workout');
    expect(workout && athletePanelViewSections(workout)).toEqual([
      ...ACTIVITY_VIEW_SECTIONS,
    ]);
  });
});
