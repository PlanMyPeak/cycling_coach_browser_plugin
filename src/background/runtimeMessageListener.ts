/**
 * The service worker's `runtime.onMessage` listener.
 *
 * One message is handled here, synchronously, before anything is handed to
 * the async router: the chip's OPEN_ATHLETE_PANEL. `sidePanel.open()` only
 * works while the user gesture that sent the message is still in effect, and
 * an `await` in between would end it.
 */

import { handleMessage } from '@/background/messageHandler';
import { openAthletePanelFromMessage } from '@/services/athletePanelService';
import { logger } from '@/utils/logger';

export function onRuntimeMessage(
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: unknown) => void
): boolean {
  if (openAthletePanelFromMessage(message, sender)) {
    sendResponse({ success: true });
    return false;
  }

  logger.debug('📨 Message received:', {
    type: (message as { type?: unknown } | undefined)?.type,
    from: sender.tab ? `tab ${sender.tab.id}` : 'popup',
    url: sender.tab?.url || sender.url,
  });

  // Handle message asynchronously
  handleMessage(message as Parameters<typeof handleMessage>[0], sender)
    .then((response) => {
      logger.debug('✅ Message handled successfully, response:', response);
      sendResponse(response);
    })
    .catch((error: unknown) => {
      console.error('Error handling message:', error);
      sendResponse({
        success: false,
        error: error instanceof Error ? error.message : String(error),
      });
    });

  // Return true to indicate we'll send a response asynchronously
  return true;
}
