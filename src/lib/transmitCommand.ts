import { Reader, Protocol } from "pcsclite";

export default async function transmitCommand(
  reader: Reader,
  command: Buffer,
  protocol: Protocol
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    reader.transmit(command, 256, protocol, (err, response) => {
      if (err) reject(new Error(`Transmission error: ${err.message || err}`));
      else resolve(response);
    });
  });
}
