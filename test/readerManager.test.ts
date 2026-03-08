import { strict as assert } from "node:assert";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import type { PCSCLite, Protocol, Reader } from "pcsclite";
import type {
  CardRead,
  CardReadErrorEvent,
  NdefRecordInput,
} from "../src/types/CardReader.js";
import {
  createReaderManager,
  type ReaderManagerDependencies,
} from "../src/services/readerManagerFactory.js";

const TAP_TOO_FAST_MESSAGE =
  "A communications error with the smart card has been detected. Retry the operation.";

const silentLogger = {
  error: () => {},
  log: () => {},
  warn: () => {},
};

class FakePcsc extends EventEmitter {
  addReader(reader: FakeReader): void {
    this.emit("reader", reader as unknown as Reader);
  }
}

class FakeReader extends EventEmitter {
  readonly SCARD_SHARE_SHARED = 1;
  readonly SCARD_SHARE_EXCLUSIVE = 2;
  readonly SCARD_SHARE_DIRECT = 3;
  readonly SCARD_PROTOCOL_T0 = 1;
  readonly SCARD_PROTOCOL_T1 = 2;
  readonly SCARD_PROTOCOL_RAW = 4;
  readonly SCARD_LEAVE_CARD = 0;
  readonly SCARD_RESET_CARD = 1;
  readonly SCARD_UNPOWER_CARD = 2;
  readonly SCARD_STATE_EMPTY = 0x10;
  readonly SCARD_STATE_PRESENT = 0x20;

  state = this.SCARD_STATE_EMPTY;

  constructor(readonly name: string) {
    super();
  }

  emitPresent(): void {
    this.emit("status", { state: this.SCARD_STATE_PRESENT });
  }

  emitEmpty(): void {
    this.emit("status", { state: this.SCARD_STATE_EMPTY });
  }

  emitEnd(): void {
    this.emit("end");
  }

  connect(): void {}

  disconnect(
    _disposition: number,
    callback: (err: Error | null) => void,
  ): void {
    callback(null);
  }

  transmit(): void {}

  control(): void {}
}

interface Harness {
  calls: {
    connect: string[];
    readRecords: string[];
    readUid: string[];
    safeDisconnect: string[];
  };
  createPcscCalls: () => number;
  manager: ReturnType<typeof createReaderManager>;
  pcsc: FakePcsc;
}

function createHarness(
  overrides: Partial<ReaderManagerDependencies> = {},
): Harness {
  const pcsc = new FakePcsc();
  const calls = {
    connect: [] as string[],
    readRecords: [] as string[],
    readUid: [] as string[],
    safeDisconnect: [] as string[],
  };
  let createPcscCalls = 0;

  const dependencies: ReaderManagerDependencies = {
    createPcsc: () => {
      createPcscCalls += 1;
      return pcsc as unknown as PCSCLite;
    },
    connectToCard: async (reader) => {
      calls.connect.push(reader.name);
      return 1 as unknown as Protocol;
    },
    readRecords: async (reader) => {
      calls.readRecords.push(reader.name);
      return [createRecord(`ndef:${reader.name}`)];
    },
    readCardUID: async (reader) => {
      calls.readUid.push(reader.name);
      return `uid:${reader.name}`;
    },
    safeDisconnect: async (reader) => {
      calls.safeDisconnect.push(reader.name);
    },
    ...overrides,
  };

  const manager = createReaderManager(dependencies, {
    disconnectedLogIntervalMs: null,
    logger: silentLogger,
    pcscReconnectDelayMs: 1,
  });

  manager.start();

  return {
    calls,
    createPcscCalls: () => createPcscCalls,
    manager,
    pcsc,
  };
}

test("reads from multiple non-SAM readers independently", async () => {
  const blockedRead = deferred<void>();
  const harness = createHarness({
    readRecords: async (reader) => {
      harness.calls.readRecords.push(reader.name);

      if (reader.name === "Reader A") {
        await blockedRead.promise;
      }

      return [createRecord(`ndef:${reader.name}`)];
    },
  });
  const readerA = new FakeReader("Reader A");
  const readerB = new FakeReader("Reader B");
  const reads: CardRead[] = [];

  harness.manager.cardReader.on("card-read", (read) => {
    reads.push(read);
  });

  harness.pcsc.addReader(readerA);
  harness.pcsc.addReader(readerB);

  readerA.emitPresent();
  readerB.emitPresent();

  await waitFor(() => reads.length === 1);
  assert.equal(reads[0].readerName, "Reader B");
  assert.equal(reads[0].readerId, "reader-b");

  blockedRead.resolve();
  await waitFor(() => reads.length === 2);

  assert.deepEqual(
    reads.map((read) => read.readerName).sort(),
    ["Reader A", "Reader B"],
  );

  harness.manager.stop();
});

test("does not duplicate reads while the same card remains present", async () => {
  const harness = createHarness();
  const reader = new FakeReader("Reader A");
  const reads: CardRead[] = [];

  harness.manager.cardReader.on("card-read", (read) => {
    reads.push(read);
  });

  harness.pcsc.addReader(reader);

  reader.emitPresent();
  reader.emitPresent();

  await waitFor(() => reads.length === 1);
  await delay(20);
  assert.equal(reads.length, 1);

  reader.emitEmpty();
  reader.emitPresent();

  await waitFor(() => reads.length === 2);

  harness.manager.stop();
});

test("reader end removes only that reader context", async () => {
  const harness = createHarness();
  const readerA = new FakeReader("Reader A");
  const readerB = new FakeReader("Reader B");
  const reads: CardRead[] = [];

  harness.manager.cardReader.on("card-read", (read) => {
    reads.push(read);
  });

  harness.pcsc.addReader(readerA);
  harness.pcsc.addReader(readerB);
  readerA.emitEnd();

  assert.equal(harness.createPcscCalls(), 1);
  assert.deepEqual(harness.manager.getActiveReaders(), [
    { readerId: "reader-b", readerName: "Reader B" },
  ]);

  readerB.emitPresent();
  await waitFor(() => reads.length === 1);
  assert.equal(reads[0].readerName, "Reader B");

  harness.manager.stop();
});

test("skips SAM slots case-insensitively", async () => {
  const harness = createHarness();
  const reader = new FakeReader("ACR1252 sam slot");
  const connected: unknown[] = [];

  harness.manager.cardReader.on("connected", (event) => {
    connected.push(event);
  });

  harness.pcsc.addReader(reader);
  reader.emitPresent();
  await delay(20);

  assert.equal(reader.listenerCount("status"), 0);
  assert.equal(connected.length, 0);
  assert.deepEqual(harness.calls.connect, []);
  assert.deepEqual(harness.manager.getActiveReaders(), []);

  harness.manager.stop();
});

test("read errors include reader metadata and do not block other readers", async () => {
  const harness = createHarness({
    readRecords: async (reader) => {
      harness.calls.readRecords.push(reader.name);

      if (reader.name === "Reader A") {
        throw new Error(TAP_TOO_FAST_MESSAGE);
      }

      return [createRecord(`ndef:${reader.name}`)];
    },
  });
  const readerA = new FakeReader("Reader A");
  const readerB = new FakeReader("Reader B");
  const errors: CardReadErrorEvent[] = [];
  const reads: CardRead[] = [];

  harness.manager.cardReader.on("read-error", (error) => {
    if (typeof error !== "string") errors.push(error);
  });
  harness.manager.cardReader.on("card-read", (read) => {
    reads.push(read);
  });

  harness.pcsc.addReader(readerA);
  harness.pcsc.addReader(readerB);

  readerA.emitPresent();
  await waitFor(() => errors.length === 1);

  assert.equal(errors[0].code, "TAP_TOO_FAST");
  assert.equal(errors[0].readerId, "reader-a");
  assert.equal(errors[0].readerName, "Reader A");

  readerB.emitPresent();
  await waitFor(() => reads.length === 1);
  assert.equal(reads[0].readerName, "Reader B");

  harness.manager.stop();
});

function createRecord(payload: string): NdefRecordInput {
  return {
    payload,
    tnf: 1,
    type: "T",
  };
}

function deferred<T>(): {
  promise: Promise<T>;
  reject: (reason?: unknown) => void;
  resolve: (value: T | PromiseLike<T>) => void;
} {
  let reject!: (reason?: unknown) => void;
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>((innerResolve, innerReject) => {
    resolve = innerResolve;
    reject = innerReject;
  });

  return {
    promise,
    reject,
    resolve,
  };
}

async function waitFor(
  predicate: () => boolean,
  timeoutMs = 500,
): Promise<void> {
  const start = Date.now();

  while (Date.now() - start < timeoutMs) {
    if (predicate()) return;
    await delay(5);
  }

  throw new Error("Timed out waiting for condition");
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
