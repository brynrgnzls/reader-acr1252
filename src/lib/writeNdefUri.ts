import { Protocol, Reader } from "pcsclite";
import writeNdefLength from "./writeNdefLength.js";
import createNdefUriPayload from "./createNdefUriPayload.js";
import writeNdefPayload from "./writendefPayload.js";

/**
 * Writes a single NDEF URI record to a Type 4 NFC card.
 *
 * The function:
 * 1. Converts the provided URI into an NDEF-compliant payload.
 * 2. Validates the payload size (must not exceed 512 bytes).
 * 3. Writes the NDEF message length to the card.
 * 4. Writes the NDEF payload itself.
 *
 * Assumes the NDEF file has already been selected via a prior `selectNdefFile()` call.
 *
 * @param {Reader} reader - The PCSC reader instance used to communicate with the NFC card.
 * @param {Protocol} protocol - The communication protocol (T=0 or T=1).
 * @param {string} uri - The URI string to encode and write (e.g., "https://example.com").
 * @returns {Promise<void>} Resolves when the URI is successfully written.
 * @throws {Error} If the payload exceeds 512 bytes or any transmission step fails.
 */
export default async function writeNdefUri(
  reader: Reader,
  protocol: Protocol,
  uri: string
): Promise<void> {
  const payload = createNdefUriPayload(uri);
  const totalLength = payload.length;

  if (totalLength > 512) throw new Error("NDEF message too large");

  writeNdefLength(reader, protocol, totalLength);
  await writeNdefPayload(reader, protocol, payload);

  console.log("✅ NDEF URI written successfully.");
}
