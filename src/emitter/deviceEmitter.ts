import { EmitterError, NdefRecordInput } from "@/types/CardReader.js";
import { Socket } from "socket.io-client";

/**
 * The active Socket.IO client instance used to emit NFC events.
 *
 * @type {Socket | null}
 */
let io: Socket | null = null;

/**
 * The channel namespace for NFC data events.
 *
 * Example emitted event: `nfc:data`
 */
const channel = "nfc";

/**
 * Standardized error thrown when trying to emit before initializing the emitter.
 */
const initError = new Error("Device Emitter Not initialized");

/**
 * Initialize the NFC Device Emitter with a connected Socket.IO client.
 *
 * This must be called before using `smartcardReaderEmitter`.
 *
 * @example
 * ```ts
 * import { io as createSocket } from "socket.io-client";
 * import { innitDeviceEmitter } from "./deviceEmitter";
 *
 * const socket = createSocket("http://localhost:3000");
 * innitDeviceEmitter(socket);
 * ```
 *
 * @param {Socket} ioAux - The Socket.IO client instance.
 */
export function initDeviceEmitter(ioAux: Socket) {
  io = ioAux;
}

/**
 * Emit an NFC card read event with the provided NDEF data.
 *
 * If the emitter has not been initialized, this will throw an error.
 *
 * @example
 * ```ts
 * import { smarcardReaderEmitter } from "./deviceEmitter";
 *
 * @param {NdefRecordInput} data - The card data to emit.
 * @throws {Error} Throws if the emitter was not initialized.
 */
export function readEmitter(data: NdefRecordInput) {
  if (!io) throw initError;

  io.emit(`${channel}:read`, data);
}

export function readErrorEmitter(data: EmitterError) {
  if (!io) throw initError;

  io.emit(`${channel}:read-error`, data);
}

export function deviceErrorEmitter(data: EmitterError) {
  if (!io) throw initError;

  io.emit(`${channel}:device-error`, data);
}
