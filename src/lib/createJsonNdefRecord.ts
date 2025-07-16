/**
 * Creates an NDEF record containing a JSON payload with MIME type `application/json`.
 *
 * This function constructs a compliant NDEF record with proper flags for message structure,
 * including Message Begin (MB) and Message End (ME) bits. It uses the Short Record (SR) flag
 * for payloads less than 256 bytes, and a Type Name Format (TNF) of 0x01 for MIME media type.
 *
 * The resulting buffer can be used as part of an NDEF message, which may consist of one or more records.
 *
 * @param {string} json - The JSON string payload to include in the NDEF record.
 * @param {boolean} isFirst - Whether this is the first record in the NDEF message (sets the MB flag).
 * @param {boolean} isLast - Whether this is the last record in the NDEF message (sets the ME flag).
 * @returns {Buffer} A buffer representing the encoded NDEF record ready to be written to a Type 4 NFC tag.
 *
 * @example
 * const record = createJsonNdefRecord(JSON.stringify({ name: "Bryan" }), true, true);
 * // Use this buffer in a multi-record NDEF payload or as a standalone record
 *
 * @note
 * - The function assumes the payload is less than 256 bytes (uses the SR flag).
 * - Proper setting of `isFirst` and `isLast` ensures compliance with NDEF message framing.
 */
export default function createJsonNdefRecord(
  json: string,
  isFirst: boolean,
  isLast: boolean
): Buffer {
  const payload = Buffer.from(json, "utf-8");
  const type = Buffer.from("application/json", "utf-8");

  const MB = isFirst ? 0x80 : 0x00; // Message Begin
  const ME = isLast ? 0x40 : 0x00; // Message End
  const SR = 0x10; // Short Record
  const TNF = 0x01; // Type Name Format: MIME media type

  const header = MB | ME | SR | TNF;

  return Buffer.concat([
    Buffer.from([header, type.length, payload.length]),
    type,
    payload,
  ]);
}
