import readerManager from "./readerManager.js";
import type {
  CardReadError,
  CardReadErrorEvent,
  CardReader,
} from "../types/CardReader.js";
import {
  deviceErrorEmitter,
  readEmitter,
  readErrorEmitter,
} from "@/emitter/deviceEmitter.js";

/**
 * Initialized card reader module
 */

export function initCardReader() {
  let cardReader: CardReader;

  cardReader = readerManager.cardReader;

  cardReader.on("card-read", (data) => {
    readEmitter(data);
  });

  cardReader.on("disconnected", () => {});

  cardReader.on("connected", () => {});

  cardReader.on("read-error", (error) => {
    const code = getReadErrorCode(error);
    const readerMetadata =
      typeof error === "string"
        ? {}
        : {
            readerId: error.readerId,
            readerName: error.readerName,
          };

    if (code === "TAP_TOO_FAST") {
      console.log("🟡 Card tapped too fast, please try again.");
      readErrorEmitter({
        severity: "warning",
        message: "Card tapped too fast, please try again",
        ...readerMetadata,
      });
    } else {
      readErrorEmitter({
        severity: "error",
        message: typeof error === "string" ? error : error.message,
        ...readerMetadata,
      });
    }
  });

  cardReader.on("pcsc-error", (error) => {
    deviceErrorEmitter({
      severity: "error",
      message: error.message,
    });
  });
}

function getReadErrorCode(
  error: CardReadError | CardReadErrorEvent,
): CardReadError {
  return typeof error === "string" ? error : error.code;
  ``;
}
