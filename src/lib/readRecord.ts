import parseNdefRecords from "../lib/parseNdefRecords.js";
import readNdefData from "../lib/readNdefData.js";
import { Protocol, Reader } from "pcsclite";

export default async function handleCardRead(
  reader: Reader,
  protocol: Protocol
): Promise<Array<{
  type: string;
  tnf: number;
  payload: unknown;
}> | null> {
  const ndefData = await readNdefData(reader, protocol);

  if (!ndefData || ndefData.length === 0) return null;

  const parsedRecords = parseNdefRecords(ndefData);

  const results: Array<{
    type: string;
    tnf: number;
    payload: unknown;
  }> = [];

  for (const record of parsedRecords) {
    let payload: unknown = record.payload;

    if (record.tnf === 0x02 && record.type === "application/json") {
      try {
        payload = JSON.parse(record.payload);
      } catch {
        console.warn(`⚠️ Invalid JSON, returning raw payload instead.`);
      }
    }

    results.push({
      type: record.type,
      tnf: record.tnf,
      payload,
    });
  }

  return results;
}
