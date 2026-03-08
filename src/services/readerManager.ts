import connectToCard from "../lib/connectToCard.js";
import readCardUID from "../lib/readCardUID.js";
import handleCardRead from "../lib/readRecord.js";
import safeDisconnect from "../lib/safeDisconnect.js";
import pcsclite from "pcsclite";
import { createReaderManager } from "./readerManagerFactory.js";

const readerManager = createReaderManager({
  createPcsc: pcsclite,
  connectToCard,
  readCardUID,
  readRecords: handleCardRead,
  safeDisconnect,
});

readerManager.start();

// Global crash guard (optional during dev)
process.on("uncaughtException", (err) => {
  console.error("🚨 Uncaught Exception:", err);
});

export { createReaderManager };
export default readerManager;
