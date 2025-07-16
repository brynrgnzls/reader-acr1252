import { Reader } from "pcsclite";

/**
 * Promise-based function to get and parse the ATS (Answer To Select) info from an NFC card.
 *
 * @param reader - The PCSC reader instance.
 * @param protocol - The protocol returned from reader.connect().
 * @returns Promise resolving to parsed ATS metadata.
 */
async function getParsedATS(
  reader: Reader,
  protocol: number
): Promise<{
  atsHex: string | null;
  isLikelyNDEF: boolean;
  maxBitrate: number;
  supportsNAD: boolean;
  timeoutMS: number;
  historicalBytes: string;
}> {
  const getATSCommand = Buffer.from([0xff, 0xca, 0x01, 0x00, 0x00]);

  return new Promise((resolve) => {
    reader.transmit(getATSCommand, 40, protocol, (err, response) => {
      if (err) {
        console.error("❌ Transmit failed:", err);
        return resolve({
          atsHex: null,
          isLikelyNDEF: false,
          maxBitrate: 106,
          supportsNAD: false,
          timeoutMS: 0,
          historicalBytes: "",
        });
      }

      const [sw1, sw2] = response.subarray(-2);
      if (sw1 !== 0x90 || sw2 !== 0x00) {
        console.warn(
          `⚠️ Unexpected status: ${sw1.toString(16)} ${sw2.toString(16)}`
        );
        return resolve({
          atsHex: null,
          isLikelyNDEF: false,
          maxBitrate: 106,
          supportsNAD: false,
          timeoutMS: 0,
          historicalBytes: "",
        });
      }

      const ats = response.subarray(0, -2);
      const atsHex = ats.toString("hex").toUpperCase();
      console.log("📡 Raw ATS:", atsHex);

      if (ats.length < 2) {
        return resolve({
          atsHex,
          isLikelyNDEF: false,
          maxBitrate: 106,
          supportsNAD: false,
          timeoutMS: 0,
          historicalBytes: "",
        });
      }

      const t0 = ats[1];
      const interfaceFlags = t0 >> 4;
      const historicalLength = t0 & 0x0f;

      let index = 2;
      let ta1 = 0,
        tb1 = 0,
        tc1 = 0;

      if (interfaceFlags & 0x01) ta1 = ats[index++] ?? 0;
      if (interfaceFlags & 0x02) tb1 = ats[index++] ?? 0;
      if (interfaceFlags & 0x04) tc1 = ats[index++] ?? 0;

      const historical = ats.subarray(index, index + historicalLength);

      const bitrateMap: Record<number, number> = {
        0x00: 106,
        0x01: 212,
        0x02: 424,
        0x03: 848,
      };
      const maxBitrate = bitrateMap[ta1 & 0x03] || 106;

      const fwi = tb1 & 0x0f;
      const timeoutMS = fwi ? Math.round(256 * Math.pow(2, fwi) * 1e-3) : 0;

      const supportsNAD = !!(tc1 & 0x01);
      const isLikelyNDEF = historical.length > 0 && historical[0] === 0x80;

      return resolve({
        atsHex,
        isLikelyNDEF,
        maxBitrate,
        supportsNAD,
        timeoutMS,
        historicalBytes: historical.toString("hex").toUpperCase(),
      });
    });
  });
}
