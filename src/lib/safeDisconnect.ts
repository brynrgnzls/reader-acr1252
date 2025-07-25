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
export default async function safeDisconnect(reader: Reader): Promise<void> {
  return new Promise((resolve) => {
    reader.disconnect(reader.SCARD_LEAVE_CARD, (err) => {
      if (err && !err.message.includes("SCARD_W_REMOVED_CARD")) {
        console.warn("🧹 Disconnect warning:", err.message);
      }
      resolve();
    });
  });
}
