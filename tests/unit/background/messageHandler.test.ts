/**
 * Unit tests for background message handler
 *
 * Tests message routing and API integration
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { handleMessage } from '@/background/messageHandler';
import * as trainingPeaksApi from '@/background/api/trainingPeaks';
import type {
  GetUserMessage,
  GetLibrariesMessage,
  GetLibraryItemsMessage,
  GetAthleteGroupsMessage,
} from '@/types';
import type {
  UserProfile,
  Library,
  LibraryItem,
  AthleteGroup,
} from '@/types/api.types';

// Mock the TrainingPeaks API module
vi.mock('@/background/api/trainingPeaks');

describe('messageHandler', () => {
  const mockSender: chrome.runtime.MessageSender = {
    id: 'test-extension-id',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('GET_USER message', () => {
    it('should return user data when API call succeeds', async () => {
      // Arrange
      const message: GetUserMessage = { type: 'GET_USER' };
      const mockUserData: UserProfile = {
        userId: 12345,
        email: 'test@example.com',
        firstName: 'John',
        lastName: 'Doe',
        timeZone: 'America/New_York',
      };

      vi.spyOn(trainingPeaksApi, 'fetchUser').mockResolvedValue({
        success: true,
        data: mockUserData,
      });

      // Act
      const result = await handleMessage(message, mockSender);

      // Assert
      expect(result).toEqual({ success: true, data: mockUserData });
      expect(trainingPeaksApi.fetchUser).toHaveBeenCalledTimes(1);
    });

    it('should return error when API call fails', async () => {
      // Arrange
      const message: GetUserMessage = { type: 'GET_USER' };

      vi.spyOn(trainingPeaksApi, 'fetchUser').mockResolvedValue({
        success: false,
        error: { message: 'Not authenticated', code: 'NO_TOKEN' },
      });

      // Act
      const result = await handleMessage(message, mockSender);

      // Assert
      expect(result).toEqual({
        success: false,
        error: { message: 'Not authenticated', code: 'NO_TOKEN' },
      });
      expect(trainingPeaksApi.fetchUser).toHaveBeenCalledTimes(1);
    });
  });

  describe('GET_LIBRARIES message', () => {
    it('should return libraries array when API call succeeds', async () => {
      // Arrange
      const message: GetLibrariesMessage = { type: 'GET_LIBRARIES' };
      const mockLibraries: Library[] = [
        {
          exerciseLibraryId: 1,
          libraryName: 'My Workouts',
          ownerId: 12345,
          ownerName: 'John Doe',
          imageUrl: null,
          isDefaultContent: false,
        },
        {
          exerciseLibraryId: 2,
          libraryName: 'TrainingPeaks Workouts',
          ownerId: 1,
          ownerName: 'TrainingPeaks',
          imageUrl: 'https://example.com/image.png',
          isDefaultContent: true,
        },
      ];

      vi.spyOn(trainingPeaksApi, 'fetchLibraries').mockResolvedValue({
        success: true,
        data: mockLibraries,
      });

      // Act
      const result = await handleMessage(message, mockSender);

      // Assert
      expect(result).toEqual({ success: true, data: mockLibraries });
      expect(trainingPeaksApi.fetchLibraries).toHaveBeenCalledTimes(1);
    });

    it('should return error when API call fails', async () => {
      // Arrange
      const message: GetLibrariesMessage = { type: 'GET_LIBRARIES' };

      vi.spyOn(trainingPeaksApi, 'fetchLibraries').mockResolvedValue({
        success: false,
        error: { message: 'HTTP 401', status: 401 },
      });

      // Act
      const result = await handleMessage(message, mockSender);

      // Assert
      expect(result).toEqual({
        success: false,
        error: { message: 'HTTP 401', status: 401 },
      });
      expect(trainingPeaksApi.fetchLibraries).toHaveBeenCalledTimes(1);
    });
  });

  describe('GET_ATHLETE_GROUPS message', () => {
    it('should return athlete groups when API call succeeds', async () => {
      // Arrange
      const message: GetAthleteGroupsMessage = {
        type: 'GET_ATHLETE_GROUPS',
        coachId: 6469888,
      };
      const mockGroups: AthleteGroup[] = [
        {
          id: 340276,
          coachId: 6469888,
          name: 'My Athletes',
          athleteIds: [],
          isDefault: true,
        },
        {
          id: 340617,
          coachId: 6469888,
          name: 'Group1',
          athleteIds: [6469889],
          isDefault: false,
        },
      ];

      vi.spyOn(trainingPeaksApi, 'fetchAthleteGroups').mockResolvedValue({
        success: true,
        data: mockGroups,
      });

      // Act
      const result = await handleMessage(message, mockSender);

      // Assert
      expect(result).toEqual({ success: true, data: mockGroups });
      expect(trainingPeaksApi.fetchAthleteGroups).toHaveBeenCalledWith(6469888);
      expect(trainingPeaksApi.fetchAthleteGroups).toHaveBeenCalledTimes(1);
    });

    it('should return error when API call fails', async () => {
      // Arrange
      const message: GetAthleteGroupsMessage = {
        type: 'GET_ATHLETE_GROUPS',
        coachId: 6469888,
      };

      vi.spyOn(trainingPeaksApi, 'fetchAthleteGroups').mockResolvedValue({
        success: false,
        error: { message: 'HTTP 401', status: 401 },
      });

      // Act
      const result = await handleMessage(message, mockSender);

      // Assert
      expect(result).toEqual({
        success: false,
        error: { message: 'HTTP 401', status: 401 },
      });
      expect(trainingPeaksApi.fetchAthleteGroups).toHaveBeenCalledTimes(1);
    });
  });

  describe('GET_LIBRARY_ITEMS message', () => {
    it('should return library items when API call succeeds', async () => {
      // Arrange
      const message: GetLibraryItemsMessage = {
        type: 'GET_LIBRARY_ITEMS',
        libraryId: 123,
      };
      const mockItems: LibraryItem[] = [
        {
          exerciseLibraryId: 123,
          exerciseLibraryItemId: 456,
          exerciseLibraryItemType: 'Workout',
          itemName: 'Interval Training',
          workoutTypeId: 1,
          distancePlanned: 10000,
          totalTimePlanned: 3600,
          caloriesPlanned: 600,
          tssPlanned: 85,
          ifPlanned: 0.85,
          velocityPlanned: 25.5,
          energyPlanned: 2500,
          elevationGainPlanned: 150,
          description: 'Hard interval session',
          coachComments: 'Focus on form',
        },
      ];

      vi.spyOn(trainingPeaksApi, 'fetchLibraryItems').mockResolvedValue({
        success: true,
        data: mockItems,
      });

      // Act
      const result = await handleMessage(message, mockSender);

      // Assert
      expect(result).toEqual({ success: true, data: mockItems });
      expect(trainingPeaksApi.fetchLibraryItems).toHaveBeenCalledWith(123);
      expect(trainingPeaksApi.fetchLibraryItems).toHaveBeenCalledTimes(1);
    });

    it('should return error when API call fails', async () => {
      // Arrange
      const message: GetLibraryItemsMessage = {
        type: 'GET_LIBRARY_ITEMS',
        libraryId: 999,
      };

      vi.spyOn(trainingPeaksApi, 'fetchLibraryItems').mockResolvedValue({
        success: false,
        error: { message: 'HTTP 404', status: 404 },
      });

      // Act
      const result = await handleMessage(message, mockSender);

      // Assert
      expect(result).toEqual({
        success: false,
        error: { message: 'HTTP 404', status: 404 },
      });
      expect(trainingPeaksApi.fetchLibraryItems).toHaveBeenCalledWith(999);
      expect(trainingPeaksApi.fetchLibraryItems).toHaveBeenCalledTimes(1);
    });
  });

  describe('existing message types', () => {
    it('should still handle TOKEN_FOUND message', async () => {
      // Arrange
      const mockSet = vi.fn().mockResolvedValue(undefined);
      const mockGet = vi.fn().mockResolvedValue({
        auth_token: 'test-token-123',
        token_timestamp: Date.now(),
      });

      global.chrome = {
        storage: {
          local: {
            set: mockSet,
            get: mockGet,
          },
        },
      } as any;

      const message = {
        type: 'TOKEN_FOUND' as const,
        token: 'test-token-123',
        timestamp: Date.now(),
      };

      // Act
      const result = await handleMessage(message, mockSender);

      // Assert
      expect(result).toEqual({ success: true });
      expect(mockSet).toHaveBeenCalled();
    });

    it('should still handle GET_TOKEN message', async () => {
      // Arrange
      const mockToken = 'test-token-123';
      const mockTimestamp = Date.now();

      const mockGet = vi.fn().mockResolvedValue({
        auth_token: mockToken,
        token_timestamp: mockTimestamp,
      });

      global.chrome = {
        storage: {
          local: {
            get: mockGet,
          },
        },
      } as any;

      const message = { type: 'GET_TOKEN' as const };

      // Act
      const result = await handleMessage(message, mockSender);

      // Assert
      expect(result).toEqual({
        token: mockToken,
        timestamp: mockTimestamp,
      });
    });

    it('should still handle CLEAR_TOKEN message', async () => {
      // Arrange
      const mockRemove = vi.fn();

      global.chrome = {
        storage: {
          local: {
            remove: mockRemove,
          },
        },
      } as any;

      const message = { type: 'CLEAR_TOKEN' as const };

      // Act
      const result = await handleMessage(message, mockSender);

      // Assert
      expect(result).toEqual({ success: true });
      expect(mockRemove).toHaveBeenCalledWith([
        'auth_token',
        'token_timestamp',
      ]);
    });

    it('should still handle VALIDATE_TOKEN message', async () => {
      // Arrange
      const mockToken = 'valid-token-123';
      const mockGet = vi.fn().mockResolvedValue({ auth_token: mockToken });

      global.chrome = {
        storage: {
          local: {
            get: mockGet,
          },
        },
      } as any;

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ user: { userId: 12345 } }),
      });

      const message = { type: 'VALIDATE_TOKEN' as const };

      // Act
      const result = await handleMessage(message, mockSender);

      // Assert
      expect(result).toEqual({ valid: true, userId: 12345 });
    });

    it('should clear token and return invalid on VALIDATE_TOKEN 401', async () => {
      const mockToken = 'expired-token-123';
      const mockGet = vi.fn().mockResolvedValue({ auth_token: mockToken });
      const mockRemove = vi.fn().mockResolvedValue(undefined);

      global.chrome = {
        storage: {
          local: {
            get: mockGet,
            remove: mockRemove,
          },
        },
      } as any;

      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        text: async () => 'Unauthorized',
      });

      const message = { type: 'VALIDATE_TOKEN' as const };

      const result = await handleMessage(message, mockSender);

      expect(result).toEqual({ valid: false });
      expect(mockRemove).toHaveBeenCalledWith([
        'auth_token',
        'token_timestamp',
      ]);
    });
  });

  describe('VALIDATE_MY_PEAK_TOKEN message', () => {
    it('should return invalid without calling fetch when no token is stored', async () => {
      global.chrome = {
        storage: {
          local: {
            get: vi.fn().mockResolvedValue({}),
          },
        },
      } as any;
      const fetchMock = vi.fn();
      global.fetch = fetchMock as any;

      const result = await handleMessage(
        { type: 'VALIDATE_MY_PEAK_TOKEN' as const },
        mockSender
      );

      expect(result).toEqual({ valid: false });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('should validate via the app backend without requiring a Supabase anon key (local build)', async () => {
      global.chrome = {
        storage: {
          local: {
            get: vi.fn().mockResolvedValue({ mypeak_auth_token: 'user-token' }),
          },
        },
      } as any;
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          userId: 'user-123',
          roles: ['coach'],
          coach: { id: 'coach-123' },
          athlete: null,
        }),
      });
      global.fetch = fetchMock as any;

      const result = await handleMessage(
        { type: 'VALIDATE_MY_PEAK_TOKEN' as const },
        mockSender
      );

      expect(result).toEqual({ valid: true, userId: 'coach-123' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('should validate against the app backend /me endpoint with Bearer token (local build)', async () => {
      global.chrome = {
        storage: {
          local: {
            get: vi.fn().mockResolvedValue({
              mypeak_auth_token: 'user-token',
            }),
          },
        },
      } as any;
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          userId: 'user-123',
          roles: ['coach'],
          coach: { id: 'coach-123' },
          athlete: null,
        }),
      });
      global.fetch = fetchMock as any;

      const result = await handleMessage(
        { type: 'VALIDATE_MY_PEAK_TOKEN' as const },
        mockSender
      );

      expect(result).toEqual({ valid: true, userId: 'coach-123' });
      const [endpoint, init] = fetchMock.mock.calls[0];
      expect(endpoint).toMatch(/\/api\/backend\/me$/);
      expect(init.headers.authorization).toBe('Bearer user-token');
    });

    it('should report an athlete session (coach: null) as not a coach, keep its token and remember the kind', async () => {
      const payload = btoa(JSON.stringify({ sub: 'user-1' }))
        .replace(/=+$/, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
      const token = `header.${payload}.signature`;
      const mockRemove = vi.fn();
      const mockSet = vi.fn().mockResolvedValue(undefined);
      global.chrome = {
        storage: {
          local: {
            get: vi.fn().mockResolvedValue({ mypeak_auth_token: token }),
            set: mockSet,
            remove: mockRemove,
          },
        },
      } as any;
      global.fetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            userId: 'user-123',
            roles: ['athlete'],
            coach: null,
            athlete: { id: 'athlete-1' },
          })
        )
      );

      expect(
        await handleMessage({ type: 'VALIDATE_MY_PEAK_TOKEN' }, mockSender)
      ).toEqual({ valid: false, reason: 'not_coach' });
      expect(mockRemove).not.toHaveBeenCalled();
      expect(mockSet).toHaveBeenCalledWith({
        mypeak_account_kind: { subject: 'user-1', kind: 'athlete' },
      });
    });

    it.each([undefined, { email: 'coach@example.com' }])(
      'should reject validation without a usable coach profile (%j)',
      async (coach) => {
        global.chrome = {
          storage: {
            local: {
              get: vi
                .fn()
                .mockResolvedValue({ mypeak_auth_token: 'user-token' }),
            },
          },
        } as any;
        global.fetch = vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              userId: 'user-123',
              roles: ['athlete'],
              coach,
            })
          )
        );
        expect(
          await handleMessage({ type: 'VALIDATE_MY_PEAK_TOKEN' }, mockSender)
        ).toEqual({ valid: false });
      }
    );

    it('should clear the stored MyPeak token on a 401 response', async () => {
      const mockRemove = vi.fn().mockResolvedValue(undefined);
      global.chrome = {
        storage: {
          local: {
            get: vi.fn().mockResolvedValue({
              mypeak_auth_token: 'expired-token',
              mypeak_supabase_api_key: 'anon-key',
            }),
            remove: mockRemove,
          },
        },
      } as any;
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        text: async () => 'Unauthorized',
      }) as any;

      const result = await handleMessage(
        { type: 'VALIDATE_MY_PEAK_TOKEN' as const },
        mockSender
      );

      expect(result).toEqual({ valid: false });
      expect(mockRemove).toHaveBeenCalledWith([
        'mypeak_auth_token',
        'mypeak_token_timestamp',
        'mypeak_token_environment',
      ]);
    });
  });
});
