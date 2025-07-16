import { Protocol, Reader } from "pcsclite";
import transmitCommand from "./transmitCommand.js";

/**
 * Sends an APDU command to retrieve the UID (Unique Identifier) of an NFC card.
 *
 * This uses the standard `GET DATA` command (FF CA 00 00 00) for contactless cards,
 * as supported by readers like the ACR1252U.
 *
 * @param {Reader} reader - The connected PCSC reader instance.
 * @param {Protocol} protocol - The communication protocol returned by the connection.
 * @returns {Promise<string>} A promise that resolves to the card's UID in hexadecimal string format.
 *
 * @throws Will propagate errors from `transmitCommand` if the transmission fails.
 *
 * @example
 * const uid = await readCardUID(reader, protocol);
 * console.log("Card UID:", uid.toUpperCase());
 */
export default async function readCardUID(
  reader: Reader,
  protocol: Protocol
): Promise<string> {
  const getUIDCmd = Buffer.from([0xff, 0xca, 0x00, 0x00, 0x00]);

  const response = await transmitCommand(reader, getUIDCmd, protocol);

  return response.subarray(0, response.length - 2).toString("hex");
}
