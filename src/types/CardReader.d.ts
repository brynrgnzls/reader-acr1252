import EventEmitter from "events";

export interface SmartCardData {
  uuid: string;
  last_name: string;
  first_name: string;
  middle_name: string;
  birthday: string;
  uid: string;
}

export type NdefRecordInput = {
  type: "application/json" | "U" | "T" | "mime" | string;
  tnf: number;
  payload: unknown;
};

export interface ReaderEvent {
  readerId: string;
  readerName: string;
}

export interface CardRead extends ReaderEvent {
  uid: string;
  ndef: NdefRecordInput[] | null;
}

export type CardReaderStatus =
  | "connected"
  | "disconnected"
  | "error"
  | "not-detected";

export type CardReadError = "TAP_TOO_FAST" | "UNKNOWN_ERROR";

export interface CardReadErrorEvent extends Partial<ReaderEvent> {
  code: CardReadError;
  message: string;
}

export interface ReaderErrorEvent extends ReaderEvent {
  error: Error;
}

export interface CardWrite extends ReaderEvent {
  data: unknown;
}

export interface CardTap extends ReaderEvent {
  data?: unknown;
}

export type CardReader = EventEmitter & {
  on(
    event: "card-inserted" | "card-removed" | "connected" | "disconnected",
    listener: (data: ReaderEvent) => void,
  ): void;
  on(event: "card-read", listener: (data: CardRead) => void): void;
  on(event: "card-write", listener: (data: CardWrite) => void): void;
  on(event: "card-format", listener: (data: CardTap) => void): void;

  on(event: "error", listener: (_error: Error) => void): void;
  on(event: "reader-error", listener: (_error: ReaderErrorEvent) => void): void;
  on(event: "pcsc-error", listener: (_error: Error) => void): void;
  on(
    event: "read-error",
    listener: (_error: CardReadError | CardReadErrorEvent) => void,
  ): void;
  on(event: "not-detected", listener: () => void): void;
};

export interface EmitterError extends Partial<ReaderEvent> {
  severity: "error" | "warning";
  message: string;
}
