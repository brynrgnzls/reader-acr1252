import EventEmitter from "events";
import type { PCSCLite, Protocol, Reader, ReaderStatus } from "pcsclite";
import type {
  CardReadError,
  CardReadErrorEvent,
  CardReader,
  NdefRecordInput,
  ReaderEvent,
  ReaderErrorEvent,
} from "../types/CardReader.js";

type Logger = Pick<Console, "error" | "log" | "warn">;

export interface ReaderManagerDependencies {
  createPcsc: () => PCSCLite;
  connectToCard: (reader: Reader) => Promise<Protocol>;
  readCardUID: (reader: Reader, protocol: Protocol) => Promise<string>;
  readRecords: (
    reader: Reader,
    protocol: Protocol,
  ) => Promise<NdefRecordInput[] | null>;
  safeDisconnect: (reader: Reader) => Promise<void>;
}

export interface ReaderManagerOptions {
  disconnectedLogIntervalMs?: number | null;
  pcscReconnectDelayMs?: number;
  logger?: Logger;
}

export interface ReaderManager {
  cardReader: CardReader;
  getActiveReaders: () => ReaderEvent[];
  start: () => void;
  stop: () => void;
}

interface ReaderContext {
  reader: Reader;
  readerId: string;
  readerName: string;
  present: boolean;
  readInFlight: boolean;
  lastState: number;
}

const TAP_TOO_FAST_MESSAGE =
  "A communications error with the smart card has been detected. Retry the operation.";

const defaultOptions = {
  disconnectedLogIntervalMs: 3500,
  pcscReconnectDelayMs: 3000,
};

export function createReaderManager(
  dependencies: ReaderManagerDependencies,
  options: ReaderManagerOptions = {},
): ReaderManager {
  const cardReader = new EventEmitter() as CardReader;
  const logger = options.logger ?? console;
  const disconnectedLogIntervalMs =
    options.disconnectedLogIntervalMs === undefined
      ? defaultOptions.disconnectedLogIntervalMs
      : options.disconnectedLogIntervalMs;
  const pcscReconnectDelayMs =
    options.pcscReconnectDelayMs ?? defaultOptions.pcscReconnectDelayMs;

  let pcsc: PCSCLite | null = null;
  let disconnectedLogIntervalId: NodeJS.Timeout | null = null;
  let isReinitializing = false;

  const readerContexts = new Map<string, ReaderContext>();
  const activeReaderIds = new Set<string>();

  function start(): void {
    if (pcsc) return;
    initializePcsc();
  }

  function stop(): void {
    if (disconnectedLogIntervalId) {
      clearInterval(disconnectedLogIntervalId);
      disconnectedLogIntervalId = null;
    }

    if (pcsc) {
      pcsc.removeAllListeners();
      pcsc = null;
    }

    clearReaderContexts();
    isReinitializing = false;
  }

  function initializePcsc(): void {
    logger.log("🔄 Initializing PCSC...");
    isReinitializing = false;

    if (pcsc) {
      pcsc.removeAllListeners();
      pcsc = null;
    }

    clearReaderContexts();

    pcsc = dependencies.createPcsc();
    pcsc.on("reader", registerReader);
    pcsc.on("error", handlePcscError);

    refreshDisconnectedLogger();
  }

  function registerReader(reader: Reader): void {
    if (reader.name.toLowerCase().includes("sam")) {
      logger.log("🚫 Skipping SAM slot:", reader.name);
      return;
    }

    const readerId = getUniqueReaderId(reader.name);
    const context: ReaderContext = {
      reader,
      readerId,
      readerName: reader.name,
      present: false,
      readInFlight: false,
      lastState: typeof reader.state === "number" ? reader.state : 0,
    };

    readerContexts.set(readerId, context);
    activeReaderIds.add(readerId);

    logger.log("💳 Using reader:", reader.name);
    cardReader.emit("connected", toReaderEvent(context));

    reader.on("status", (status: ReaderStatus) => {
      handleReaderStatus(context, status);
    });

    reader.on("end", () => {
      handleReaderEnd(context);
    });

    reader.on("error", (error: Error) => {
      handleReaderError(context, error);
    });
  }

  function handleReaderStatus(
    context: ReaderContext,
    status: ReaderStatus,
  ): void {
    if (readerContexts.get(context.readerId) !== context) return;

    const previousState = context.lastState;
    const nextState = status.state;
    const changes = nextState ^ previousState;

    context.lastState = nextState;
    context.reader.state = nextState;

    const cardIsPresent = Boolean(
      nextState & context.reader.SCARD_STATE_PRESENT,
    );
    const cardBecamePresent = Boolean(
      changes & context.reader.SCARD_STATE_PRESENT && cardIsPresent,
    );
    const cardBecameEmpty = Boolean(
      changes & context.reader.SCARD_STATE_EMPTY &&
        nextState & context.reader.SCARD_STATE_EMPTY,
    );

    if (context.present && (cardBecameEmpty || !cardIsPresent)) {
      context.present = false;
      cardReader.emit("card-removed", toReaderEvent(context));
      void disconnectReader(context);
      return;
    }

    if (cardIsPresent && (cardBecamePresent || !context.present)) {
      context.present = true;
      cardReader.emit("card-inserted", toReaderEvent(context));
      startCardRead(context);
    }
  }

  function startCardRead(context: ReaderContext): void {
    if (context.readInFlight || !context.present) return;

    context.readInFlight = true;
    logger.log(`⚡ Detected card insert on ${context.readerName} — reading...`);

    void (async () => {
      try {
        const protocol = await dependencies.connectToCard(context.reader);
        const ndefRecord = await dependencies.readRecords(
          context.reader,
          protocol,
        );
        const uid = await dependencies.readCardUID(context.reader, protocol);

        if (readerContexts.get(context.readerId) === context) {
          cardReader.emit("card-read", {
            ...toReaderEvent(context),
            uid,
            ndef: ndefRecord,
          });
        }
      } catch (error) {
        const readError = toReadErrorEvent(context, error);
        cardReader.emit("read-error", readError);
        logger.error("Service Error:", error);
      } finally {
        await disconnectReader(context);

        if (readerContexts.get(context.readerId) === context) {
          context.readInFlight = false;
        }
      }
    })();
  }

  async function disconnectReader(context: ReaderContext): Promise<void> {
    try {
      await dependencies.safeDisconnect(context.reader);
    } catch (error) {
      logger.warn("Safe disconnect error:", error);
    }
  }

  function handleReaderEnd(context: ReaderContext): void {
    if (readerContexts.get(context.readerId) !== context) return;

    logger.log(`🔌 Reader ended: ${context.readerName}`);
    cardReader.emit("disconnected", toReaderEvent(context));
    context.reader.removeAllListeners();
    readerContexts.delete(context.readerId);
    activeReaderIds.delete(context.readerId);
  }

  function handleReaderError(context: ReaderContext, error: Error): void {
    const payload: ReaderErrorEvent = {
      ...toReaderEvent(context),
      error,
    };

    logger.error(`🔴 Reader error (${context.readerName}):`, error);
    cardReader.emit("reader-error", payload);
  }

  function handlePcscError(error: Error): void {
    logger.error("🔴 PCSC layer error:", error);
    cardReader.emit("pcsc-error", error);

    if (isReinitializing) return;

    isReinitializing = true;
    logger.log(`♻️ Reinitializing PCSC in ${pcscReconnectDelayMs}ms...`);

    setTimeout(() => {
      initializePcsc();
    }, pcscReconnectDelayMs);
  }

  function refreshDisconnectedLogger(): void {
    if (disconnectedLogIntervalId) {
      clearInterval(disconnectedLogIntervalId);
      disconnectedLogIntervalId = null;
    }

    if (disconnectedLogIntervalMs === null) return;

    disconnectedLogIntervalId = setInterval(() => {
      if (!pcsc || readerContexts.size === 0) {
        logger.error("🔴 No card readers detected!");
      }
    }, disconnectedLogIntervalMs);
  }

  function getUniqueReaderId(readerName: string): string {
    const baseId = slugifyReaderName(readerName);

    if (!activeReaderIds.has(baseId)) return baseId;

    let suffix = 2;
    let candidate = `${baseId}-${suffix}`;

    while (activeReaderIds.has(candidate)) {
      suffix += 1;
      candidate = `${baseId}-${suffix}`;
    }

    return candidate;
  }

  function getActiveReaders(): ReaderEvent[] {
    return Array.from(readerContexts.values(), toReaderEvent);
  }

  function clearReaderContexts(): void {
    for (const context of readerContexts.values()) {
      context.reader.removeAllListeners();
    }

    readerContexts.clear();
    activeReaderIds.clear();
  }

  return {
    cardReader,
    getActiveReaders,
    start,
    stop,
  };
}

function slugifyReaderName(readerName: string): string {
  const slug = readerName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return slug || "reader";
}

function toReaderEvent(context: ReaderContext): ReaderEvent {
  return {
    readerId: context.readerId,
    readerName: context.readerName,
  };
}

function toReadErrorEvent(
  context: ReaderContext,
  error: unknown,
): CardReadErrorEvent {
  const message = getErrorMessage(error);
  const code: CardReadError = message.includes(TAP_TOO_FAST_MESSAGE)
    ? "TAP_TOO_FAST"
    : "UNKNOWN_ERROR";

  return {
    ...toReaderEvent(context),
    code,
    message,
  };
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "Unknown card read error";
}
