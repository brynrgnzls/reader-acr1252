import { Reader, Protocol } from "pcsclite";
import transmitCommand from "./transmitCommand.js";

/**
 * Reads NDEF data from a Type 4 NFC tag using APDU commands.
 *
 * First, it sends a `READ BINARY` command to read 2 bytes representing the NDEF message length.
 * Then, it issues another `READ BINARY` command to fetch the actual NDEF message.
 *
 * Assumes the NDEF file is already selected (via `SELECT FILE` with E104).
 *
 * @param {Reader} reader - The PCSC reader instance.
 * @param {Protocol} protocol - The communication protocol used with the card.
 * @returns {Promise<Buffer>} A promise that resolves to the raw NDEF message buffer.
 *
 * @throws {Error} If the NDEF length is invalid or exceeds 512 bytes.
 *
 * @example
 * const ndefData = await readNdefData(reader, protocol);
 * console.log("NDEF Data:", ndefData.toString('hex'));
 */
export default async function readNdefData(
  reader: Reader,
  protocol: Protocol
): Promise<Buffer> {
  const getNdefLengthCmd = Buffer.from([0x00, 0xb0, 0x00, 0x00, 0x02]);
  const lengthData = await transmitCommand(reader, getNdefLengthCmd, protocol);

  const ndefLength = lengthData.readUInt16BE(0);

  if (ndefLength === 0) {
    return Buffer.alloc(0); // ✅ return empty
  }

  if (ndefLength > 512) {
    throw new Error("Invalid NDEF length detected");
  }

  const getNdefMessageCmd = Buffer.from([0x00, 0xb0, 0x00, 0x02, ndefLength]);
  return transmitCommand(reader, getNdefMessageCmd, protocol);
}
