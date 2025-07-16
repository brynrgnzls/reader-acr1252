/**
 * Parses multiple NDEF records and returns them as an array of structured objects.
 * Supports JSON, URI, Text, and unknown binary payloads.
 */
export interface NdefRecord {
  tnf: number;
  type: string;
  payload: string; // Keep as string; consumer can parse if needed
  rawPayload: Buffer;
}

export default function parseNdefRecords(data: Buffer): NdefRecord[] {
  let index = 0;
  const records: NdefRecord[] = [];

  while (index < data.length) {
    const flags = data[index];
    const tnf = flags & 0x07;

    const typeLength = data[index + 1];
    const payloadLength = data[index + 2];
    const headerSize = 3;

    const totalLength = headerSize + typeLength + payloadLength;
    if (index + totalLength > data.length) break;

    const type = data
      .subarray(index + 3, index + 3 + typeLength)
      .toString("utf-8");

    const payloadStart = index + 3 + typeLength;
    const payloadEnd = payloadStart + payloadLength;
    const payloadBuffer = data.subarray(payloadStart, payloadEnd);

    // ✅ Handle URI Record (type === "U")
    let payloadText: string;
    if (type === "U" && payloadBuffer.length > 0) {
      const prefixByte = payloadBuffer[0];
      const uriRest = payloadBuffer.subarray(1).toString("utf-8");
      payloadText = (uriPrefixMap[prefixByte] || "") + uriRest;
    } else {
      payloadText = payloadBuffer.toString("utf-8");
    }

    records.push({
      tnf,
      type,
      payload: payloadText,
      rawPayload: payloadBuffer,
    });

    index += totalLength;
    if (flags & 0x40) break; // ME = Message End
  }

  return records;
}

const uriPrefixMap: Record<number, string> = {
  0x00: "", // No prefix
  0x01: "http://www.",
  0x02: "https://www.",
  0x03: "http://",
  0x04: "https://",
  0x05: "tel:",
  0x06: "mailto:",
  0x07: "ftp://anonymous:anonymous@",
  0x08: "ftp://ftp.",
  0x09: "ftps://",
  0x0a: "sftp://",
  0x0b: "smb://",
  0x0c: "nfs://",
  0x0d: "ftp://",
  0x0e: "dav://",
  0x0f: "news:",
  0x10: "telnet://",
  0x11: "imap:",
  0x12: "rtsp://",
  0x13: "urn:",
  0x14: "pop:",
  0x15: "sip:",
  0x16: "sips:",
  0x17: "tftp:",
  0x18: "btspp://",
  0x19: "btl2cap://",
  0x1a: "btgoep://",
  0x1b: "tcpobex://",
  0x1c: "irdaobex://",
  0x1d: "file://",
  0x1e: "urn:epc:id:",
  0x1f: "urn:epc:tag:",
  0x20: "urn:epc:pat:",
  0x21: "urn:epc:raw:",
  0x22: "urn:epc:",
  0x23: "urn:nfc:",
};
