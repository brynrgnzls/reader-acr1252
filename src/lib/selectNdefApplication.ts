import { Reader, Protocol } from "pcsclite";
import transmitCommand from "./transmitCommand.js";

/**
 * Selects the NDEF (NFC Data Exchange Format) application on a Type 4 NFC tag.
 *
 * This is the first APDU command typically sent to a tag before accessing any NDEF data.
 * The AID (Application Identifier) for NDEF is `D2760000850101` (7 bytes),
 * which is standardized by the NFC Forum.
 *
 * @param {Reader} reader - The PCSC smart card reader instance.
 * @param {Protocol} protocol - The communication protocol (T=0 or T=1).
 * @returns {Promise<void>} Resolves when the NDEF application is selected successfully.
 * @throws {Error} If the response status code is not 0x9000 (success).
 *
 * @example
 * await selectNdefApplication(reader, protocol);
 */
export default async function selectNdefApplication(
  reader: Reader,
  protocol: Protocol
): Promise<void> {
  const selectNdefAppCmd = Buffer.from([
    0x00,
    0xa4,
    0x04,
    0x00,
    0x07, // CLA, INS, P1, P2, Lc
    0xd2,
    0x76,
    0x00,
    0x00,
    0x85,
    0x01,
    0x01, // NDEF AID
    0x00, // Le: Max expected length of response
  ]);

  let response: Buffer<ArrayBufferLike>;
  response = await transmitCommand(reader, selectNdefAppCmd, protocol);
  const status = response.subarray(response.length - 2).toString("hex");

  if (status !== "9000") {
    throw new Error(
      `Failed to select NDEF application. Status Code: ${status}`
    );
  }
}
