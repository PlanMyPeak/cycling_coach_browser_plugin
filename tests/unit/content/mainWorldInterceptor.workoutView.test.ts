/**
 * The main-world interceptor reports that the page read one workout: two ids,
 * never the response, and never as a capture.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

const VIEW_URL =
  'https://tpapi.sandbox.trainingpeaks.com/fitness/v6/athletes/4100001/workouts/9000001';

class FakeXHR extends EventTarget {
  status = 0;
  responseType = '';
  responseText = '';
  response: unknown = null;
  open(): void {}
  setRequestHeader(): void {}
  send(): void {}
}

const originalFetch = window.fetch;
const originalXHR = globalThis.XMLHttpRequest;

async function loadInterceptor(): Promise<{
  fetchMock: ReturnType<typeof vi.fn>;
  posts: () => Array<Record<string, unknown>>;
  response: { clone: ReturnType<typeof vi.fn>; json: ReturnType<typeof vi.fn> };
}> {
  const response = {
    ok: true,
    status: 200,
    clone: vi.fn(),
    json: vi.fn(),
  };
  const fetchMock = vi.fn(async () => response as unknown as Response);
  window.fetch = fetchMock as unknown as typeof fetch;
  // A fresh class each time: the interceptor patches the prototype on import.
  globalThis.XMLHttpRequest =
    class extends FakeXHR {} as unknown as typeof XMLHttpRequest;
  const spy = vi
    .spyOn(window, 'postMessage')
    .mockImplementation(() => undefined);

  vi.resetModules();
  await import('@/content/mainWorldInterceptor');

  return {
    fetchMock,
    response,
    posts: () =>
      spy.mock.calls.map((call) => call[0] as Record<string, unknown>),
  };
}

afterEach(() => {
  window.fetch = originalFetch;
  globalThis.XMLHttpRequest = originalXHR;
  vi.restoreAllMocks();
});

describe('mainWorldInterceptor workout view', () => {
  it('should report the two ids when the page fetches one workout', async () => {
    const { posts, response } = await loadInterceptor();

    const result = await window.fetch(VIEW_URL);

    expect(result).toBe(response);
    expect(posts()).toEqual([
      {
        type: 'TP_WORKOUT_VIEWED',
        athleteId: '4100001',
        workoutId: '9000001',
        source: 'trainingpeaks-extension-main',
      },
    ]);
  });

  it('should never read or clone the response', async () => {
    const { response } = await loadInterceptor();

    await window.fetch(VIEW_URL);

    expect(response.clone).not.toHaveBeenCalled();
    expect(response.json).not.toHaveBeenCalled();
  });

  it('should report a workout read over XHR as it is opened', async () => {
    const { posts } = await loadInterceptor();

    const xhr = new XMLHttpRequest();
    xhr.open('GET', VIEW_URL);

    expect(posts()).toEqual([
      expect.objectContaining({
        type: 'TP_WORKOUT_VIEWED',
        athleteId: '4100001',
        workoutId: '9000001',
      }),
    ]);
  });

  it.each([
    ['the details route', 'GET', `${VIEW_URL}/details`],
    ['an update of the workout', 'PUT', VIEW_URL],
    [
      'another site',
      'GET',
      'https://example.com/fitness/v6/athletes/1/workouts/2',
    ],
  ])('should report nothing for %s', async (_name, method, url) => {
    const { posts } = await loadInterceptor();

    await window.fetch(url, {
      method,
      body: method === 'PUT' ? '{}' : undefined,
    });
    new XMLHttpRequest().open(method, url);

    expect(posts().filter((post) => post.type === 'TP_WORKOUT_VIEWED')).toEqual(
      []
    );
  });

  it('should never post a workout read as a capture', async () => {
    const { posts } = await loadInterceptor();

    await window.fetch(VIEW_URL);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(
      posts().filter(
        (post) =>
          post.type === 'TP_WORKOUT_CREATED' ||
          post.type === 'TP_WORKOUT_UPDATED'
      )
    ).toEqual([]);
  });
});
