/**
 * Zustand store for MyPeak authentication state
 */

import { create } from 'zustand';
import * as myPeakAuthService from '@/services/myPeakAuthService';
import { PLANMYPEAK_AUTH_ERRORS } from '@/utils/uiStrings';

interface MyPeakAuthState {
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  token: string | null;
  tokenAge: number | null;
  isRefreshing: boolean;
  /**
   * Whether the session is a real one without a coach profile (an athlete).
   * Null until known: first from the background's record of the last
   * validation for this same account, then from validation itself. Never
   * reset by a re-read of the token, so the popup layout does not flip.
   */
  isNotCoachAccount: boolean | null;

  loadRememberedAccountKind: () => Promise<void>;
  refreshAuth: () => Promise<void>;
  validateAuth: () => Promise<void>;
  clearAuth: () => Promise<void>;
  setError: (error: string | null) => void;
  setAuthState: (
    isAuthenticated: boolean,
    token: string | null,
    tokenAge: number | null
  ) => void;
}

export const useMyPeakAuthStore = create<MyPeakAuthState>((set, get) => ({
  isAuthenticated: false,
  isLoading: false,
  error: null,
  token: null,
  tokenAge: null,
  isRefreshing: false,
  isNotCoachAccount: null,

  loadRememberedAccountKind: async () => {
    try {
      const remembered = await myPeakAuthService.getRememberedNotCoachAccount();
      // Validation may already have answered; it wins.
      if (get().isNotCoachAccount === null && remembered !== null) {
        set({ isNotCoachAccount: remembered });
      }
    } catch {
      // Only a head start: validation still answers.
    }
  },

  refreshAuth: async () => {
    if (get().isRefreshing) {
      return;
    }

    set({ isLoading: true, isRefreshing: true, error: null });

    try {
      const token = await myPeakAuthService.getAuthToken();

      if (!token) {
        set({
          isAuthenticated: false,
          token: null,
          tokenAge: null,
          isLoading: false,
          isRefreshing: false,
        });
        return;
      }

      const tokenAge = await myPeakAuthService.getTokenAge();
      const isExpired = await myPeakAuthService.isTokenExpired();

      if (isExpired) {
        // The background owns the credential: it removes it only if it is
        // still the stale one, so a replacement captured meanwhile survives.
        await myPeakAuthService.discardStaleToken();
        set({
          isAuthenticated: false,
          token: null,
          tokenAge: null,
          isLoading: false,
          isRefreshing: false,
        });
        return;
      }

      set({
        isAuthenticated: true,
        token,
        tokenAge,
        isLoading: false,
        isRefreshing: false,
        error: null,
      });
    } catch (error) {
      set({
        isLoading: false,
        isRefreshing: false,
        error:
          error instanceof Error
            ? error.message
            : 'Failed to check PlanMyPeak authentication',
      });
    }
  },

  validateAuth: async () => {
    set({ isLoading: true, error: null });

    try {
      const hasToken = await myPeakAuthService.isAuthenticated();
      if (!hasToken) {
        set({
          isAuthenticated: false,
          token: null,
          tokenAge: null,
          isLoading: false,
          isNotCoachAccount: false,
        });
        return;
      }

      const validity = await myPeakAuthService.validateToken();

      if (validity !== 'valid') {
        const token = await myPeakAuthService.getAuthToken();
        const tokenAge = await myPeakAuthService.getTokenAge();
        set({
          isAuthenticated: false,
          token,
          tokenAge,
          isLoading: false,
          isNotCoachAccount: !!token && validity === 'not_coach',
          error: !token
            ? PLANMYPEAK_AUTH_ERRORS.TOKEN_MISSING
            : validity === 'not_coach'
              ? PLANMYPEAK_AUTH_ERRORS.NOT_COACH
              : PLANMYPEAK_AUTH_ERRORS.VALIDATION_FAILED,
        });
        return;
      }

      const token = await myPeakAuthService.getAuthToken();
      const tokenAge = await myPeakAuthService.getTokenAge();
      set({
        isAuthenticated: !!token,
        token,
        tokenAge,
        isLoading: false,
        isNotCoachAccount: false,
        error: null,
      });
    } catch (error) {
      set({
        isLoading: false,
        // Settle an unknown kind so the popup does not wait forever.
        isNotCoachAccount: get().isNotCoachAccount ?? false,
        error:
          error instanceof Error
            ? error.message
            : 'Failed to validate PlanMyPeak authentication',
      });
    }
  },

  clearAuth: async () => {
    set({ isLoading: true, error: null });
    try {
      await myPeakAuthService.clearAuth();
      set({
        isAuthenticated: false,
        token: null,
        tokenAge: null,
        isLoading: false,
        isNotCoachAccount: false,
      });
    } catch (error) {
      set({
        isLoading: false,
        error:
          error instanceof Error
            ? error.message
            : 'Failed to clear PlanMyPeak authentication',
      });
    }
  },

  setError: (error: string | null) => set({ error }),

  setAuthState: (
    isAuthenticated: boolean,
    token: string | null,
    tokenAge: number | null
  ) => {
    set({
      isAuthenticated,
      token,
      tokenAge,
      error: null,
      // A cleared token is no longer an athlete session.
      ...(token === null ? { isNotCoachAccount: false } : {}),
    });
  },
}));
