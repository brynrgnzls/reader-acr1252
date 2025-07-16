import { Reader, Protocol } from "pcsclite";
import transmitCommand from "./transmitCommand.js";

/**
 * Reads and logs the Capability Container (CC) file from a Type 4 NFC card.
 *
 * The CC file contains key metadata such as:
 * - NDEF Mapping version
 * - Maximum read/write size
 * - Access conditions
 *
 * @param reader - The connected PC/SC reader instance.
 * @param protocol - The protocol used during the connection (typically T=1).
 * @returns A Promise that resolves with the CC file as a hex string.
 */
export default async function readCcData(
  reader: Reader,
  protocol: Protocol
): Promise<string> {
  const response = await transmitCommand(
    reader,
    Buffer.from([0x00, 0xb0, 0x00, 0x00, 0x0f]), // Read 15 bytes from CC file
    protocol
  );

  const hex = response.toString("hex").toUpperCase();

  console.log("📄 Raw CC File:", hex);

  // Parse known CC fields
  if (response.length >= 15) {
    const mappingVersion = response[2].toString(16);
    const maxReadSize = response.readUInt16BE(3);
    const maxWriteSize = response.readUInt16BE(5);
    const tlvTag = response[7];
    const tlvLength = response[8];
    const fileID = response.subarray(9, 11).toString("hex").toUpperCase();
    const ndefSize = response.readUInt16BE(11);
    const readAccess = response[13];
    const writeAccess = response[14];

    console.log(`🔍 Parsed CC File:
  ▸ Mapping Version: 0x${mappingVersion}
  ▸ Max Read Size: ${maxReadSize} bytes
  ▸ Max Write Size: ${maxWriteSize} bytes
  ▸ TLV Tag: 0x${tlvTag.toString(16)}
  ▸ TLV Length: ${tlvLength}
  ▸ NDEF File ID: 0x${fileID}
  ▸ NDEF File Size: ${ndefSize} bytes
  ▸ Read Access: 0x${readAccess.toString(16)} ${
      readAccess === 0x00 ? "(allowed)" : "(restricted)"
    }
  ▸ Write Access: 0x${writeAccess.toString(16)} ${
      writeAccess === 0x00 ? "(allowed)" : "(restricted)"
    }`);
  } else {
    console.warn("⚠️ CC file response too short to parse standard fields.");
  }

  return hex;
}
