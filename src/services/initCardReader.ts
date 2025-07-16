import readerManager from "./readerManager.js";
import type { CardReader } from "../types/CardReader.js";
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
    if (error === "TAP_TOO_FAST") {
      console.log("🟡 Card tapped too fast, please try again.");
      readErrorEmitter({
        severity: "warning",
        message: "Card tapped too fast, please try again",
      });
    } else {
      readErrorEmitter({
        severity: "error",
        message: error,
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
