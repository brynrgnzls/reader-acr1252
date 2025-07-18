import EventEmitter from "events";

export interface SmartCardData {
  uuid: string;
  last_name: string;
  first_name: string;
  middle_name: string;
  birthday: string;
  uid: string;
}

type NdefRecordInput = {
  type: "application/json" | "U" | "T" | "mime"; // now supports plain Text or generic MIME
  tnf: number,
  payload: string | Record<string, unknown>;
};

interface CardRead {
  uid: string;

  ndef: NdefRecordInput[];
}

interface CardWrite { }

export type CardReaderStatus =
  | "connected"
  | "disconnected"
  | "error"
  | "not-detected";
export type CardReadError = "TAP_TOO_FAST" | "UKNOWN_ERROR";

export type CardReader = EventEmitter & {
  on(event: "card-inserted" | "card-removed", listener: () => void): void;
  on(event: "card-read", listener: (data: NdefRecordInputd) => void): void;
  on(event: "card-write", listener: (data: CardWrite) => void): void;
  on(event: "card-format", listener: (data: CardTap) => void): void;

  on(event: "error", listener: (_error: Error) => void): void;
  on(event: "reader-error", listener: (_error: Error) => void): void;
  on(event: "pcsc-error", listener: (_error: Error) => void): void;
  on(event: "read-error", listener: (_error: CardReadError) => void): void;
  on(event: "connected", listener: () => void);
  on(event: "disconnected", listener: () => void): void;
  on(event: "not-detected", listener: () => void): void;
};

interface EmitterError {
  severity: "error" | "warning";
  message: string;
}
