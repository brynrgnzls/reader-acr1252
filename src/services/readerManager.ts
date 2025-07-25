import EventEmitter from "events";
import type { CardReader } from "../types/CardReader.js";
import type { PCSCLite } from "pcsclite";
import connectToCard from "../lib/connectToCard.js";
import readCardUID from "../lib/readCardUID.js";
import handleCardRead from "../lib/readRecord.js";
import safeDisconnect from "../lib/safeDisconnect.js";
import pcsclite from "pcsclite";

export interface CardData {
  uuid: string;
  last_name: string;
  first_name: string;
  middle_name: string;
  birthday: string;
  uid: string;
}

const cardReader: CardReader = new EventEmitter();

let pcsc: PCSCLite | null = null;
let disconnectedLogIntervalId: NodeJS.Timeout | null = null;

// Track card connected state per reader by name
const readerStates = new Map<string, { sessionActive: boolean }>();

// Make sure we only re-init once if PCSC crashes
let isReinitializing = false;

initializePcsc();

function initializePcsc(): void {
  console.log("🔄 Initializing PCSC...");
  isReinitializing = false;

  // Clean up previous instance if it exists
  if (pcsc) {
    try {
      pcsc.removeAllListeners();
    } catch {}
    ``;
    pcsc = null;
  }

  pcsc = pcsclite();

  pcsc.on("reader", (reader) => {
    if (reader.name.includes("SAM")) {
      console.log("🚫 Skipping SAM slot:", reader.name);
      return;
    }

    console.log("💳 Using reader:", reader.name);
    cardReader.emit("connected", reader.name);

    readerStates.set(reader.name, {
      sessionActive: false,
    });

    reader.on("status", async (status) => {
      const stateForReader = readerStates.get(reader.name);

      try {
        const prevState = reader.state;
        const changes = status.state ^ prevState;

        if (!stateForReader) {
          console.warn("No state for reader:", reader.name);
          return;
        }

        const isCardInserted =
          changes & reader.SCARD_STATE_PRESENT &&
          status.state & reader.SCARD_STATE_PRESENT;
        const isCardRemoved =
          changes & reader.SCARD_STATE_EMPTY &&
          status.state & reader.SCARD_STATE_EMPTY;

        if (isCardInserted && !stateForReader.sessionActive) {
          console.log("⚡ Detected card insert — connecting...");
          cardReader.emit("card-inserted", reader.name);

          stateForReader.sessionActive = true;

          try {
            await safeDisconnect(reader);
            const protocol = await connectToCard(reader);
            const ndefRecord = await handleCardRead(reader, protocol);
            const uid = await readCardUID(reader, protocol);

            cardReader.emit("card-read", {
              uid,
              ndef: ndefRecord,
            });
          } catch (error) {
            const err = error as Error;
            if (
              err.message != null &&
              err.message.includes(
                "A communications error with the smart card has been detected. Retry the operation."
              )
            )
              cardReader.emit("read-error", "TAP_TOO_FAST");
            console.error("Service Error:", error);
          } finally {
            try {
              await safeDisconnect(reader);
            } catch (e) {
              console.log("Safe Disconnect Error");
            }
          }
        }

        if (isCardRemoved && stateForReader.sessionActive) {
          cardReader.emit("card-removed", reader.name);
          stateForReader.sessionActive = false;

          try {
            await safeDisconnect(reader);
          } catch (err) {
            console.warn("Safe disconnect error:", err);
          }
        }

        reader.state = status.state;
      } catch (err) {
        console.error("Status handler error:", err);
        await safeDisconnect(reader);
      } finally {
        if (stateForReader) stateForReader.sessionActive = false;
      }
    });

    reader.on("end", () => {
      console.log(`🔌 Reader ended: ${reader.name}`);
      cardReader.emit("disconnected", reader.name);
      reader.removeAllListeners();
      readerStates.delete(reader.name);

      if (!isReinitializing) {
        isReinitializing = true;
        console.log("♻️  Reinitializing PCSC in 3 seconds...");
        setTimeout(() => {
          initializePcsc();
        }, 3000);
      }
    });

    reader.on("error", (error) => {
      console.error(`🔴 Reader error (${reader.name}):`, error);
      cardReader.emit("reader-error", { reader: reader.name, error });
    });
  });

  pcsc.on("error", (error) => {
    console.error("🔴 PCSC layer error:", error);
    cardReader.emit("pcsc-error", error);

    if (!isReinitializing) {
      isReinitializing = true;
      console.log("♻️ Reinitializing PCSC in 3 seconds...");
      setTimeout(() => {
        initializePcsc();
      }, 3000);
    }
  });

  if (disconnectedLogIntervalId) {
    clearInterval(disconnectedLogIntervalId);
    disconnectedLogIntervalId = null;
  }

  disconnectedLogIntervalId = setInterval(() => {
    if (!pcsc || readerStates.size === 0) {
      console.error("🔴 No card readers detected!");
    }
  }, 3500);
}

// Global crash guard (optional during dev)
process.on("uncaughtException", (err) => {
  console.error("🚨 Uncaught Exception:", err);
});

export default {
  cardReader,
};
