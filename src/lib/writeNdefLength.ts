import { Reader, Protocol } from "pcsclite";
import transmitCommand from "./transmitCommand.js";

export default async function writeNdefLength(
  reader: Reader,
  protocol: Protocol,
  length: number
): Promise<void> {
  const lengthBuffer = Buffer.alloc(2);
  lengthBuffer.writeUInt16BE(length);

  const cmd = Buffer.concat([
    Buffer.from([0x00, 0xd6, 0x00, 0x00, 0x02]), // UPDATE BINARY to offset 0
    lengthBuffer,
  ]);

  await transmitCommand(reader, cmd, protocol);
}
