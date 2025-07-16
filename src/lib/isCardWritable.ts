import { Reader, Protocol } from "pcsclite";
import transmitCommand from "./transmitCommand.js";

/**
 * Checks if the NFC Type 4 card is writable by reading the Capability Container (CC) file.
 *
 * The function:
 * 1. Selects the CC file (E103)
 * 2. Reads 15 bytes from it
 * 3. Extracts the write access condition from byte 14 (index 13)
 *
 * According to the NFC Forum Type 4 Tag specification:
 * - A value of `0x00` indicates read-write access is allowed.
 * - Any other value means the card is read-only.
 *
 * @param {Reader} reader - The PCSC reader instance used to communicate with the card.
 * @param {Protocol} protocol - The communication protocol (T=0 or T=1).
 * @returns {Promise<boolean>} Resolves to `true` if the card is writable, `false` otherwise.
 * @throws {Error} If the CC file is too short or transmission fails.
 */
export default async function isCardWritable(
  reader: Reader,
  protocol: Protocol
): Promise<boolean> {
  // Select CC file (E103)
  await transmitCommand(
    reader,
    Buffer.from([0x00, 0xa4, 0x00, 0x0c, 0x02, 0xe1, 0x03]),
    protocol
  );

  // Read 15 bytes from CC
  const ccData = await transmitCommand(
    reader,
    Buffer.from([0x00, 0xb0, 0x00, 0x00, 0x0f]),
    protocol
  );

  if (ccData.length < 14) {
    throw new Error(
      `CC file too short: expected at least 14 bytes, got ${ccData.length}`
    );
  }

  const writeAccess = ccData[13];
  return writeAccess === 0x00;
}
