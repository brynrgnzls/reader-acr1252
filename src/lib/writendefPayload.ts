import { Reader, Protocol } from "pcsclite";
import transmitCommand from "./transmitCommand.js";

/**
 * Writes the NDEF payload starting at offset 0x02 of the NDEF file.
 * Splits the payload into chunks if needed.
 *
 * @param reader - The smart card reader
 * @param protocol - Protocol obtained from connectToCard
 * @param payload - The NDEF message (excluding the 2-byte length header)
 */
export default async function writeNdefPayload(
  reader: Reader,
  protocol: Protocol,
  payload: Buffer
): Promise<void> {
  const maxChunkSize = 240; // 255 - overhead, safe limit

  let offset = 2;
  for (let i = 0; i < payload.length; i += maxChunkSize) {
    const chunk = payload.subarray(i, i + maxChunkSize);
    const cmd = Buffer.concat([
      Buffer.from([
        0x00, // CLA
        0xd6, // INS: UPDATE BINARY
        (offset >> 8) & 0xff, // P1: Offset high byte
        offset & 0xff, // P2: Offset low byte
        chunk.length, // Lc: Length of data
      ]),
      chunk,
    ]);

    const response = await transmitCommand(reader, cmd, protocol);

    // Last 2 bytes are always status word
    const sw1 = response[response.length - 2];
    const sw2 = response[response.length - 1];
    const statusWord = (sw1 << 8) | sw2;

    if (statusWord !== 0x9000) {
      throw new Error(
        `Failed to write chunk at offset ${offset}: ${sw1.toString(
          16
        )}${sw2.toString(16)}`
      );
    }

    offset += chunk.length;
  }
}
