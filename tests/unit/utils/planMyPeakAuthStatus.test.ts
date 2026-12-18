import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  buildProviderStatusLabel,
  planMyPeakRowError,
  planMyPeakSignInHint,
  PLANMYPEAK_AUTH_ERRORS,
} from '@/utils/uiStrings';
import { isPlanMyPeakNonCoachSession } from '@/schemas/planMyPeakApi.schema';
import {
  getRememberedNotCoachAccount,
  validateToken,
} from '@/services/myPeakAuthService';
import { useMyPeakAuthStore } from '@/store/myPeakAuthStore';

function tokenFor(subject: string): string {
  const payload = btoa(JSON.stringify({ sub: subject }))
    .replace(/=+$/, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `header.${payload}.signature`;
}

describe('PlanMyPeak athlete (non-coach) sign-in', () => {
  describe('remembered account kind', () => {
    beforeEach(async () => {
      await chrome.storage.local.clear();
      useMyPeakAuthStore.setState({ isNotCoachAccount: null });
    });

    it('should use the record made for the same account', async () => {
      await chrome.storage.local.set({
        mypeak_auth_token: tokenFor('user-1'),
        mypeak_account_kind: { subject: 'user-1', kind: 'athlete' },
      });
      expect(await getRememberedNotCoachAccount()).toBe(true);

      await useMyPeakAuthStore.getState().loadRememberedAccountKind();
      expect(useMyPeakAuthStore.getState().isNotCoachAccount).toBe(true);
    });

    it('should remember a coach as not an athlete', async () => {
      await chrome.storage.local.set({
        mypeak_auth_token: tokenFor('user-1'),
        mypeak_account_kind: { subject: 'user-1', kind: 'coach' },
      });
      expect(await getRememberedNotCoachAccount()).toBe(false);
    });

    it('should ignore a record made for another account', async () => {
      await chrome.storage.local.set({
        mypeak_auth_token: tokenFor('user-2'),
        mypeak_account_kind: { subject: 'user-1', kind: 'athlete' },
      });
      expect(await getRememberedNotCoachAccount()).toBeNull();

      await useMyPeakAuthStore.getState().loadRememberedAccountKind();
      expect(useMyPeakAuthStore.getState().isNotCoachAccount).toBeNull();
    });

    it('should ignore a malformed record or a missing token', async () => {
      await chrome.storage.local.set({
        mypeak_account_kind: { subject: 'user-1', kind: 'athlete' },
      });
      expect(await getRememberedNotCoachAccount()).toBeNull();

      await chrome.storage.local.set({
        mypeak_auth_token: tokenFor('user-1'),
        mypeak_account_kind: { subject: 'user-1', kind: 'admin' },
      });
      expect(await getRememberedNotCoachAccount()).toBeNull();
    });

    it('should not override an answer validation already gave', async () => {
      await chrome.storage.local.set({
        mypeak_auth_token: tokenFor('user-1'),
        mypeak_account_kind: { subject: 'user-1', kind: 'athlete' },
      });
      useMyPeakAuthStore.setState({ isNotCoachAccount: false });

      await useMyPeakAuthStore.getState().loadRememberedAccountKind();
      expect(useMyPeakAuthStore.getState().isNotCoachAccount).toBe(false);
    });
  });

  describe('isPlanMyPeakNonCoachSession', () => {
    it('should recognise an explicit coach: null', () => {
      expect(
        isPlanMyPeakNonCoachSession({ roles: ['athlete'], coach: null })
      ).toBe(true);
    });

    it.each([{ roles: ['athlete'] }, { coach: { id: 'c' } }, null, 'x'])(
      'should not treat %j as an athlete session',
      (body) => {
        expect(isPlanMyPeakNonCoachSession(body)).toBe(false);
      }
    );
  });

  describe('status row strings', () => {
    it('should say the account is an athlete account, not an error', () => {
      expect(
        buildProviderStatusLabel(
          'PlanMyPeak',
          false,
          false,
          PLANMYPEAK_AUTH_ERRORS.NOT_COACH
        )
      ).toBe('PlanMyPeak: Signed in as an athlete');
      expect(
        planMyPeakSignInHint(
          'portal.example.com',
          PLANMYPEAK_AUTH_ERRORS.NOT_COACH
        )
      ).toBe(
        'The athlete panel works with this account. Importing workouts needs a coach account'
      );
      expect(planMyPeakRowError(PLANMYPEAK_AUTH_ERRORS.NOT_COACH)).toBeNull();
      expect(planMyPeakRowError(PLANMYPEAK_AUTH_ERRORS.VALIDATION_FAILED)).toBe(
        PLANMYPEAK_AUTH_ERRORS.VALIDATION_FAILED
      );
    });

    it('should keep the generic wording for other failures', () => {
      expect(
        buildProviderStatusLabel(
          'PlanMyPeak',
          false,
          false,
          PLANMYPEAK_AUTH_ERRORS.VALIDATION_FAILED
        )
      ).toBe('PlanMyPeak: Validation Needed');
      expect(
        planMyPeakSignInHint(
          'portal.example.com',
          PLANMYPEAK_AUTH_ERRORS.VALIDATION_FAILED
        )
      ).toBe('Open portal.example.com and sign in');
    });
  });

  describe('validateToken and the auth store', () => {
    beforeEach(async () => {
      await chrome.storage.local.set({ mypeak_auth_token: 'user-token' });
    });

    it('should map the background reason to not_coach', async () => {
      vi.mocked(chrome.runtime.sendMessage).mockResolvedValueOnce({
        valid: false,
        reason: 'not_coach',
      });
      expect(await validateToken()).toBe('not_coach');
    });

    it('should store the not-coach error', async () => {
      vi.mocked(chrome.runtime.sendMessage).mockResolvedValueOnce({
        valid: false,
        reason: 'not_coach',
      });
      await useMyPeakAuthStore.getState().validateAuth();
      expect(useMyPeakAuthStore.getState()).toMatchObject({
        isAuthenticated: false,
        isNotCoachAccount: true,
        error: PLANMYPEAK_AUTH_ERRORS.NOT_COACH,
      });
    });

    it('should store the generic error for any other failure', async () => {
      vi.mocked(chrome.runtime.sendMessage).mockResolvedValueOnce({
        valid: false,
      });
      await useMyPeakAuthStore.getState().validateAuth();
      expect(useMyPeakAuthStore.getState()).toMatchObject({
        isNotCoachAccount: false,
        error: PLANMYPEAK_AUTH_ERRORS.VALIDATION_FAILED,
      });
    });

    it('should leave the athlete layout once a coach session validates', async () => {
      useMyPeakAuthStore.setState({ isNotCoachAccount: true });
      vi.mocked(chrome.runtime.sendMessage).mockResolvedValueOnce({
        valid: true,
        userId: 'coach-1',
      });
      await useMyPeakAuthStore.getState().validateAuth();
      expect(useMyPeakAuthStore.getState().isNotCoachAccount).toBe(false);
    });
  });
});
