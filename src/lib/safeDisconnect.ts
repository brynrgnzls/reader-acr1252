import { Reader } from "pcsclite";

/**
 * Safely disconnects the card from the NFC reader.
 *
 * This function attempts to unpower and disconnect the card using the `SCARD_UNPOWER_CARD` mode.
 * It gracefully handles the `SCARD_W_RESET_CARD` warning, which indicates the card was already reset.
 *
 * @param {Reader} reader - The NFC reader instance from which the card should be disconnected.
 * @returns {Promise<void>} A promise that resolves when disconnection is complete or safely skipped.
 *
 * @example
 * await safeDisconnect(reader);
 */
export default function safeDisconnect(reader: Reader): Promise<void> {
  return new Promise<void>((resolve) => {
    reader.disconnect(reader.SCARD_UNPOWER_CARD, (err) => {
      if (err) {
        if (err.message.includes("SCARD_W_RESET_CARD")) {
          console.warn("Card was reset, skipping disconnect.");
          return resolve();
        }
        console.error("Error disconnecting card:", err);
      }
      resolve();
    });
  });
}
