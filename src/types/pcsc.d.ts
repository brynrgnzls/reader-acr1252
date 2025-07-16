declare module "pcsclite" {
  import { EventEmitter } from "events";

  export interface Reader extends EventEmitter {
    name: string;
    state: number;
    SCARD_SHARE_SHARED: number;
    SCARD_SHARE_EXCLUSIVE: number;
    SCARD_SHARE_DIRECT: number;
    SCARD_PROTOCOL_T0: number;
    SCARD_PROTOCOL_T1: number;
    SCARD_PROTOCOL_RAW: number;
    SCARD_LEAVE_CARD: number;
    SCARD_RESET_CARD: number;
    SCARD_UNPOWER_CARD: number;
    SCARD_STATE_EMPTY: number;
    SCARD_STATE_PRESENT: number;

    connect(
      options: { share_mode: number },
      callback: (err: Error | null, protocol: number) => void
    ): void;

    disconnect(
      disposition: number,
      callback: (err: Error | null) => void
    ): void;

    transmit(
      command: Buffer,
      responseLength: number,
      protocol: number,
      callback: (err: Error | null, response: Buffer) => void
    ): void;

    control(
      buffer: Buffer,
      responseLength: number,
      callback: (err: Error | null, data: Buffer) => void
    ): void;
  }

  export interface ReaderStatus {
    state: number; // Bitmask representing the reader's current state
    atr?: Buffer; // Answer to Reset (ATR) data, if available
  }

  export type Protocol =
    | typeof this.Reader.SCARD_PROTOCOL_T0
    | typeof this.Reader.SCARD_PROTOCOL_T1
    | typeof this.Reader.SCARD_PROTOCOL_RAW;

  export interface PCSCLite extends EventEmitter {
    on(event: "reader", listener: (reader: Reader) => void): this;
    on(event: "error", listener: (error: Error) => void): this;
  }

  function pcsclite(): PCSCLite;
  export default pcsclite;
}
