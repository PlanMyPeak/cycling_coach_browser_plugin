import { describe, it, expect } from 'vitest';
import {
  matchTrainingPeaksWorkoutView,
  matchTrainingPeaksWorkoutWrite,
  readJsonBody,
  readWorkoutIdFromResponse,
  safeParseJson,
  takeRequestBodyHandle,
} from '@/content/workoutCaptureDetection';
import { extractRequestMethod } from '@/content/requestInfo';

const PROD = 'https://tpapi.trainingpeaks.com';
const SANDBOX = 'https://tpapi.sandbox.trainingpeaks.com';

describe('matchTrainingPeaksWorkoutWrite', () => {
  it('matches a workout create on the production host', () => {
    expect(
      matchTrainingPeaksWorkoutWrite(
        'POST',
        `${PROD}/fitness/v6/athletes/4830660/workouts`
      )
    ).toEqual({
      kind: 'create',
      athleteId: 4830660,
      workoutId: null,
      environment: 'production',
    });
  });

  it('matches a workout update and reads the workout id', () => {
    expect(
      matchTrainingPeaksWorkoutWrite(
        'put',
        `${PROD}/fitness/v6/athletes/4830660/workouts/987`
      )
    ).toEqual({
      kind: 'update',
      athleteId: 4830660,
      workoutId: 987,
      environment: 'production',
    });
  });

  it('tags the sandbox host', () => {
    expect(
      matchTrainingPeaksWorkoutWrite(
        'POST',
        `${SANDBOX}/fitness/v6/athletes/1/workouts`
      )?.environment
    ).toBe('sandbox');
  });

  it('does not match sibling routes under a workout id', () => {
    expect(
      matchTrainingPeaksWorkoutWrite(
        'POST',
        `${PROD}/fitness/v6/athletes/4830660/workouts/123/comments`
      )
    ).toBeNull();
    expect(
      matchTrainingPeaksWorkoutWrite(
        'PUT',
        `${PROD}/fitness/v6/athletes/4830660/workouts/123/details`
      )
    ).toBeNull();
  });

  it('does not match a GET or a DELETE', () => {
    expect(
      matchTrainingPeaksWorkoutWrite(
        'GET',
        `${PROD}/fitness/v6/athletes/4830660/workouts`
      )
    ).toBeNull();
    expect(
      matchTrainingPeaksWorkoutWrite(
        'DELETE',
        `${PROD}/fitness/v6/athletes/4830660/workouts/1`
      )
    ).toBeNull();
    expect(
      matchTrainingPeaksWorkoutWrite(
        undefined,
        `${PROD}/fitness/v6/athletes/4830660/workouts`
      )
    ).toBeNull();
  });

  it('does not match other hosts, lookalikes, or relative URLs', () => {
    expect(
      matchTrainingPeaksWorkoutWrite(
        'POST',
        'https://portal.planmypeak.com/fitness/v6/athletes/1/workouts'
      )
    ).toBeNull();
    expect(
      matchTrainingPeaksWorkoutWrite(
        'POST',
        'https://tpapi.trainingpeaks.com.evil.test/fitness/v6/athletes/1/workouts'
      )
    ).toBeNull();
    expect(
      matchTrainingPeaksWorkoutWrite('POST', '/fitness/v6/athletes/1/workouts')
    ).toBeNull();
  });

  it('does not match a PUT on the collection or a POST on an item', () => {
    expect(
      matchTrainingPeaksWorkoutWrite(
        'PUT',
        `${PROD}/fitness/v6/athletes/1/workouts`
      )
    ).toBeNull();
    expect(
      matchTrainingPeaksWorkoutWrite(
        'POST',
        `${PROD}/fitness/v6/athletes/1/workouts/5`
      )
    ).toBeNull();
  });
});

describe('body helpers', () => {
  it('parses a string body', async () => {
    await expect(readJsonBody('{"title":"x"}')).resolves.toEqual({
      title: 'x',
    });
  });

  it('parses a Request body', async () => {
    const request = new Request(`${PROD}/fitness/v6/athletes/1/workouts`, {
      method: 'POST',
      body: JSON.stringify({ title: 'from request' }),
    });
    await expect(readJsonBody(request)).resolves.toEqual({
      title: 'from request',
    });
  });

  it('skips a FormData body and other non-string bodies', async () => {
    await expect(readJsonBody(new FormData())).resolves.toBeUndefined();
    await expect(readJsonBody(new Blob(['{}']))).resolves.toBeUndefined();
    await expect(readJsonBody(undefined)).resolves.toBeUndefined();
  });

  it('yields undefined for invalid JSON', async () => {
    expect(safeParseJson('not json')).toBeUndefined();
    await expect(readJsonBody('{oops')).resolves.toBeUndefined();
  });

  it('takes a string body from init and clones a Request otherwise', () => {
    expect(takeRequestBodyHandle('https://x', { body: '{"a":1}' })).toBe(
      '{"a":1}'
    );
    expect(
      takeRequestBodyHandle('https://x', { body: new FormData() })
    ).toBeUndefined();

    const request = new Request(`${PROD}/fitness/v6/athletes/1/workouts`, {
      method: 'POST',
      body: '{"b":2}',
    });
    const handle = takeRequestBodyHandle(request);
    expect(handle).toBeInstanceOf(Request);
    expect(handle).not.toBe(request);
    // The original is still readable: only the clone will be consumed.
    expect(request.bodyUsed).toBe(false);
  });

  it('prefers init.body over a Request body', () => {
    const request = new Request(`${PROD}/fitness/v6/athletes/1/workouts`, {
      method: 'POST',
      body: '{"b":2}',
    });
    expect(takeRequestBodyHandle(request, { body: '{"c":3}' })).toBe('{"c":3}');
  });

  it('reads a numeric workout id from a response body', () => {
    expect(readWorkoutIdFromResponse({ workoutId: 42 })).toBe(42);
    expect(readWorkoutIdFromResponse({ workoutId: '42' })).toBeNull();
    expect(readWorkoutIdFromResponse(null)).toBeNull();
  });
});

describe('extractRequestMethod', () => {
  it('reads init.method, a Request method, and defaults to GET', () => {
    expect(extractRequestMethod('https://x', { method: 'post' })).toBe('POST');
    expect(
      extractRequestMethod(new Request('https://x', { method: 'PUT' }))
    ).toBe('PUT');
    expect(
      extractRequestMethod(new Request('https://x', { method: 'PUT' }), {
        method: 'POST',
      })
    ).toBe('POST');
    expect(extractRequestMethod('https://x')).toBe('GET');
  });
});

describe('matchTrainingPeaksWorkoutView', () => {
  it.each([PROD, SANDBOX])('matches reading one workout on %s', (host) => {
    expect(
      matchTrainingPeaksWorkoutView(
        'GET',
        `${host}/fitness/v6/athletes/4100001/workouts/9000001`
      )
    ).toEqual({ athleteId: '4100001', workoutId: '9000001' });
  });

  it("matches an athlete opening a workout on their own calendar, which uses the coach's path", () => {
    expect(
      matchTrainingPeaksWorkoutView(
        'GET',
        `${PROD}/fitness/v6/athletes/4100001/workouts/9000002`
      )
    ).toEqual({ athleteId: '4100001', workoutId: '9000002' });
  });

  it('treats a missing method as a GET', () => {
    expect(
      matchTrainingPeaksWorkoutView(
        undefined,
        `${PROD}/fitness/v6/athletes/4100001/workouts/9000001/`
      )
    ).toEqual({ athleteId: '4100001', workoutId: '9000001' });
  });

  it.each([
    [
      'the details route',
      'GET',
      '/fitness/v6/athletes/4100001/workouts/9000001/details',
    ],
    [
      'the comments route',
      'GET',
      '/fitness/v6/athletes/4100001/workouts/9000001/comments',
    ],
    [
      'the date-range listing',
      'GET',
      '/fitness/v6/athletes/4100001/workouts/2026-12-01/2026-12-31',
    ],
    ['the collection', 'GET', '/fitness/v6/athletes/4100001/workouts'],
    [
      'a non-numeric workout',
      'GET',
      '/fitness/v6/athletes/4100001/workouts/abc',
    ],
    ['an update', 'PUT', '/fitness/v6/athletes/4100001/workouts/9000001'],
    ['a delete', 'DELETE', '/fitness/v6/athletes/4100001/workouts/9000001'],
  ])('does not match %s', (_name, method, path) => {
    expect(matchTrainingPeaksWorkoutView(method, `${PROD}${path}`)).toBeNull();
  });

  it('does not match another host or an unparseable URL', () => {
    expect(
      matchTrainingPeaksWorkoutView(
        'GET',
        'https://tpapi.trainingpeaks.com.evil.test/fitness/v6/athletes/1/workouts/2'
      )
    ).toBeNull();
    expect(matchTrainingPeaksWorkoutView('GET', 'not a url')).toBeNull();
  });

  it('never matches what the write matcher captures', () => {
    const url = `${PROD}/fitness/v6/athletes/4100001/workouts/9000001`;

    expect(matchTrainingPeaksWorkoutWrite('GET', url)).toBeNull();
    expect(matchTrainingPeaksWorkoutView('PUT', url)).toBeNull();
  });
});
