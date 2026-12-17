import type { KeyboardEvent, ReactElement } from 'react';
import { useRef, useState } from 'react';

import { useAthletePanelSections } from '@/hooks/useAthletePanelSections';
import { isAthletePanelSupported } from '@/services/athletePanelService';
import {
  ATHLETE_PANEL_SECTION_LABELS,
  ATHLETE_PANEL_SECTION_PARENT,
  ATHLETE_PANEL_SECTION_VIEWS,
  athletePanelViewSections,
  type AthletePanelSectionKey,
  type AthletePanelSectionView,
  type AthletePanelSectionVisibility,
} from '@/utils/athletePanelSections';
import { ATHLETE_PANEL_STRINGS } from '@/utils/uiStrings';

interface SectionCheckboxProps {
  sectionKey: AthletePanelSectionKey;
  visibility: AthletePanelSectionVisibility;
  onChange: (key: AthletePanelSectionKey, visible: boolean) => void;
}

function SectionCheckbox({
  sectionKey,
  visibility,
  onChange,
}: SectionCheckboxProps): ReactElement {
  const parent = ATHLETE_PANEL_SECTION_PARENT[sectionKey];
  const parentHidden = parent !== undefined && !visibility[parent];

  return (
    // A section drawn inside another takes two columns for its note.
    <li className={parent !== undefined ? 'col-span-2' : undefined}>
      <label
        className={`inline-flex items-center gap-2 text-xs font-medium ${
          parentHidden
            ? 'cursor-not-allowed text-gray-400'
            : 'cursor-pointer text-gray-700'
        }`}
      >
        <input
          type="checkbox"
          checked={visibility[sectionKey]}
          disabled={parentHidden}
          onChange={(event) => {
            onChange(sectionKey, event.target.checked);
          }}
          className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
        />
        <span>
          {ATHLETE_PANEL_SECTION_LABELS[sectionKey]}
          {parent !== undefined ? (
            <span className="font-normal text-gray-500">
              {' '}
              · {ATHLETE_PANEL_STRINGS.SECTION_INSIDE}{' '}
              {ATHLETE_PANEL_SECTION_LABELS[parent]}
            </span>
          ) : null}
        </span>
      </label>
    </li>
  );
}

/**
 * Lets the coach choose what the athlete side panel shows. The panel's two
 * views are two tabs, so only one view's list takes room in the popup: the
 * athlete view, and the workout view that replaces it while a workout is
 * open. A hidden section is not requested from PlanMyPeak either. Hidden in
 * a browser without a side panel.
 */
export function AthletePanelSectionsCard(): ReactElement | null {
  const { isLoaded, visibility, setVisible, setManyVisible } =
    useAthletePanelSections();
  const [activeViewId, setActiveViewId] =
    useState<AthletePanelSectionView['id']>('athlete');
  const tabRefs = useRef<Partial<Record<string, HTMLButtonElement | null>>>({});

  if (!isAthletePanelSupported()) {
    return null;
  }

  const views = ATHLETE_PANEL_SECTION_VIEWS;
  const activeView = views.find((view) => view.id === activeViewId) ?? views[0];
  const activeKeys = athletePanelViewSections(activeView);
  const allShown = activeKeys.every((key) => visibility[key]);

  const handleChange = (
    key: AthletePanelSectionKey,
    visible: boolean
  ): void => {
    void setVisible(key, visible);
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
      return;
    }
    event.preventDefault();
    const index = views.findIndex((view) => view.id === activeView.id);
    const step = event.key === 'ArrowRight' ? 1 : -1;
    const next = views[(index + step + views.length) % views.length];
    setActiveViewId(next.id);
    tabRefs.current[next.id]?.focus();
  };

  return (
    <fieldset
      disabled={!isLoaded}
      className="space-y-2.5 rounded-lg border border-gray-200 bg-white px-3 pb-3 pt-3"
    >
      <legend className="sr-only">
        {ATHLETE_PANEL_STRINGS.SECTIONS_SETTING_TITLE}
      </legend>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold text-gray-800">
          {ATHLETE_PANEL_STRINGS.SECTIONS_SETTING_TITLE}
        </p>
        <p className="text-xs text-gray-500">
          {ATHLETE_PANEL_STRINGS.SECTIONS_SETTING_DESCRIPTION}
        </p>
      </div>

      <div
        role="tablist"
        aria-label={ATHLETE_PANEL_STRINGS.SECTIONS_VIEW_TABS}
        className="grid grid-cols-2 gap-1 rounded-lg bg-gray-100 p-1"
      >
        {views.map((view) => {
          const keys = athletePanelViewSections(view);
          const shown = keys.filter((key) => visibility[key]).length;
          const selected = view.id === activeView.id;
          return (
            <button
              key={view.id}
              ref={(element) => {
                tabRefs.current[view.id] = element;
              }}
              type="button"
              role="tab"
              id={`athlete-panel-tab-${view.id}`}
              aria-selected={selected}
              aria-controls={`athlete-panel-tabpanel-${view.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => {
                setActiveViewId(view.id);
              }}
              onKeyDown={handleTabKeyDown}
              className={`min-h-9 rounded-md px-2.5 py-1.5 text-[13px] font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                selected
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {view.title}
              <span className="font-normal text-gray-500">
                {' '}
                ·{' '}
                {shown === keys.length
                  ? keys.length
                  : `${shown}/${keys.length}`}
              </span>
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`athlete-panel-tabpanel-${activeView.id}`}
        aria-labelledby={`athlete-panel-tab-${activeView.id}`}
        className="space-y-2.5"
      >
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-xs text-gray-600">{activeView.description}.</p>
          <button
            type="button"
            onClick={() => {
              void setManyVisible(activeKeys, !allShown);
            }}
            aria-label={`${
              allShown
                ? ATHLETE_PANEL_STRINGS.HIDE_ALL
                : ATHLETE_PANEL_STRINGS.SHOW_ALL
            } (${activeView.title})`}
            className="shrink-0 py-1 text-xs font-medium text-blue-600 hover:text-blue-800 disabled:text-gray-400"
          >
            {allShown
              ? ATHLETE_PANEL_STRINGS.HIDE_ALL
              : ATHLETE_PANEL_STRINGS.SHOW_ALL}
          </button>
        </div>

        {activeView.groups.map((group) => (
          <div key={group.title ?? activeView.id} className="space-y-1">
            {group.title !== null ? (
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                {group.title}
              </p>
            ) : null}
            <ul className="grid grid-cols-3 gap-x-3 gap-y-1.5">
              {group.sections.map((key) => (
                <SectionCheckbox
                  key={key}
                  sectionKey={key}
                  visibility={visibility}
                  onChange={handleChange}
                />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </fieldset>
  );
}
