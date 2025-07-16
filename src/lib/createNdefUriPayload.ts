export default function createNdefUriPayload(uri: string): Buffer {
  // NDEF URI Record: [0xD1, 0x01, length, 0x55, uriIdentifierCode, ...uriBytes]
  // For simplicity, use 0x00 (no prefix) for uriIdentifierCode
  const uriBytes = Buffer.from(uri, "utf8");
  const payloadLength = 1 + uriBytes.length; // 1 byte for uriIdentifierCode
  const ndefMessage = Buffer.alloc(3 + payloadLength);
  ndefMessage[0] = 0xd1; // MB/ME/Short Record, TNF=1 (Well-known)
  ndefMessage[1] = 0x01; // Type Length
  ndefMessage[2] = payloadLength; // Payload Length
  ndefMessage[3] = 0x55; // Type 'U' (URI Record)
  ndefMessage[4] = 0x00; // URI Identifier Code (no prefix)
  uriBytes.copy(ndefMessage, 5);
  return ndefMessage;
}
