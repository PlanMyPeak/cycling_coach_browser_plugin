import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { OpenAthletePanelButton } from '@/popup/components/OpenAthletePanelButton';

// Tests run as a local-target build. These cases are about what every coach
// gets, so the dev-only "any tab" switch is off unless a test turns it on.
const build = vi.hoisted(() => ({ devPanelAnywhere: false }));
vi.mock('@/utils/constants', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/constants')>();
  return {
    ...actual,
    get ATHLETE_LOOKUP_OVERRIDE_AVAILABLE(): boolean {
      return build.devPanelAnywhere;
    },
  };
});

type ChromeWithPanel = typeof chrome & {
  sidePanel?: {
    setOptions: ReturnType<typeof vi.fn>;
    open: ReturnType<typeof vi.fn>;
  };
};
const browser = chrome as ChromeWithPanel;

function activeTab(url: string | undefined, id: number | undefined = 7): void {
  vi.mocked(chrome.tabs.query).mockResolvedValue([{ id, url }] as never);
}

describe('OpenAthletePanelButton', () => {
  beforeEach(() => {
    browser.sidePanel = {
      setOptions: vi.fn(() => Promise.resolve()),
      open: vi.fn(() => Promise.resolve()),
    };
    vi.spyOn(window, 'close').mockImplementation(() => undefined);
  });

  afterEach(() => {
    delete browser.sidePanel;
    vi.restoreAllMocks();
  });

  it('should be shown when the active tab is a TrainingPeaks tab', async () => {
    activeTab('https://app.trainingpeaks.com/#home');

    render(<OpenAthletePanelButton />);

    expect(
      await screen.findByRole('button', { name: /open athlete panel/i })
    ).toBeInTheDocument();
    expect(chrome.tabs.query).toHaveBeenCalledWith({
      active: true,
      currentWindow: true,
    });
  });

  it('should open the panel for that tab in the click itself', async () => {
    activeTab('https://app.trainingpeaks.com/#calendar/athletes/4100001', 12);
    render(<OpenAthletePanelButton />);
    const button = await screen.findByRole('button', {
      name: /open athlete panel/i,
    });
    vi.mocked(chrome.tabs.query).mockClear();

    fireEvent.click(button);

    // Synchronously: no lookup of the tab between the click and open().
    expect(browser.sidePanel?.open).toHaveBeenCalledWith({ tabId: 12 });
    expect(chrome.tabs.query).not.toHaveBeenCalled();
  });

  it.each([
    'https://example.com/',
    'https://portal.planmypeak.com/athletes',
    undefined,
  ])('should be hidden when the active tab is %s', async (url) => {
    activeTab(url);

    const { container } = render(<OpenAthletePanelButton />);

    await waitFor(() => expect(chrome.tabs.query).toHaveBeenCalled());
    await Promise.resolve();
    expect(container).toBeEmptyDOMElement();
  });

  it('should be shown on any tab in a local-target build', async () => {
    build.devPanelAnywhere = true;
    try {
      activeTab('https://example.com/');

      render(<OpenAthletePanelButton />);

      expect(
        await screen.findByRole('button', { name: /open athlete panel/i })
      ).toBeInTheDocument();
    } finally {
      build.devPanelAnywhere = false;
    }
  });

  it('should be hidden when the browser has no side panel', async () => {
    delete browser.sidePanel;
    activeTab('https://app.trainingpeaks.com/#home');

    const { container } = render(<OpenAthletePanelButton />);

    await Promise.resolve();
    expect(container).toBeEmptyDOMElement();
    expect(chrome.tabs.query).not.toHaveBeenCalled();
  });
});
