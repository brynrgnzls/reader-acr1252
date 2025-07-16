import { Reader, Protocol } from "pcsclite";
import transmitCommand from "./transmitCommand.js";

/**
 * Selects a file on a Type 4 NFC tag using its File ID.
 *
 * @param {Reader} reader - The PCSC reader instance.
 * @param {Protocol} protocol - The protocol used during connection (e.g., T=1).
 * @param {Buffer} fileId - A 2-byte Buffer representing the file ID (e.g., Buffer.from([0xE1, 0x04])).
 * @returns {Promise<void>} Resolves when the file is successfully selected.
 *
 * @throws {Error} If fileId is invalid or file selection fails.
 */
export default async function selectNdefFile(
  reader: Reader,
  protocol: Protocol,
  fileId: Buffer
): Promise<void> {
  if (!Buffer.isBuffer(fileId) || fileId.length !== 2) {
    throw new Error("fileId must be a Buffer of length 2");
  }

  const cmd = Buffer.concat([
    Buffer.from([0x00, 0xa4, 0x00, 0x0c, 0x02]),
    fileId,
  ]);

  const response = await transmitCommand(reader, cmd, protocol);
  const status = response.subarray(response.length - 2).toString("hex");

  if (status !== "9000") {
    throw new Error(`Failed to select file. Status Code: ${status}`);
  }
}
