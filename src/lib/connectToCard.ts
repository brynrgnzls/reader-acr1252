import { Reader, Protocol } from "pcsclite";
import selectNdefApplication from "./selectNdefApplication.js";
import selectNdefFile from "./selectNdefFile.js";

/**
 * Establishes an exclusive connection to the inserted smart card using the provided reader.
 *
 * Uses PCSC `SCARD_SHARE_EXCLUSIVE` mode to ensure no other application can access the card.
 *
 * @param {Reader} reader - The PCSC reader instance (from `pcsclite`).
 * @returns {Promise<Protocol>} Resolves with the communication protocol (e.g., SCARD_PROTOCOL_T0 or T1).
 *
 * @throws {string} Descriptive error if the card is removed or connection fails.
 *
 * @example
 * const protocol = await connectToCard(reader);
 * console.log("Connected using protocol:", protocol);
 */
export default function connectToCard(reader: Reader): Promise<Protocol> {
  return new Promise((resolve, reject) => {
    reader.connect(
      { share_mode: reader.SCARD_SHARE_EXCLUSIVE },
      async (err, protocol) => {
        if (err) {
          if (
            err.message.includes("SCARD_W_REMOVED_CARD") ||
            err.message.includes("SCARD_E_PROTO_MISMATCH")
          ) {
            console.warn("Transient connection issue:", err.message);
            return reject("Please reinsert the card and try again.");
          }
          return reject(`Card connection error: ${err.message}`);
        }

        if (typeof protocol !== "number") {
          return reject("Invalid protocol returned");
        }
        try {
          await selectNdefApplication(reader, protocol);
          await selectNdefFile(reader, protocol, Buffer.from([0xe1, 0x04]));
        } catch (error) {
          return reject(error);
        }
        resolve(protocol);
      }
    );
  });
}
