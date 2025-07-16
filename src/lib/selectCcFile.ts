import { Reader, Protocol } from "pcsclite";
import transmitCommand from "./transmitCommand.js";

/**
 * Selects the Capability Container (CC) file on a Type 4 NFC card.
 *
 * The CC file (usually with file ID `E103`) contains metadata that describes
 * the structure and access conditions of the NDEF application, such as maximum
 * NDEF size, version, and read/write permissions.
 *
 * This is an essential step before reading the CC file to determine if the card
 * is writable or to validate its capabilities.
 *
 * @param reader - The connected PC/SC reader instance.
 * @param protocol - The protocol used during connection (usually T=1 for NFC Type 4).
 * @throws If the CC file could not be selected (status code is not `9000`).
 */
export default async function selectCcFile(
  reader: Reader,
  protocol: Protocol
): Promise<void> {
  const selectCcCmd = Buffer.from([
    0x00,
    0xa4,
    0x00,
    0x0c,
    0x02,
    0xe1,
    0x03, // File ID = E103
  ]);

  const response = await transmitCommand(reader, selectCcCmd, protocol);
  const status = response.subarray(response.length - 2).toString("hex");

  if (status !== "9000") {
    throw new Error(`Failed to select CC file. Status Code: ${status}`);
  }
}
