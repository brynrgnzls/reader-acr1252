import io, { Socket } from "socket.io-client";
import { getSystemState } from "./systemState.js";
import { initDeviceEmitter } from "@/emitter/deviceEmitter.js";
import "dotenv/config";

const gatewayHost = process.env.GATEWAY_HOST;
const gatewayPort = process.env.GATEWAY_PORT;

if (!gatewayHost) throw new Error("GATEWAY_HOST env var missing");
if (!gatewayPort) throw new Error("GATEWAY_PORT env var missing");

export default function initSocketClient(): Socket {
  // ✅ Now this runs *after* initSystemState

  const deviceSocket = io(`ws://127.77.0.254:2000/device`, {
    reconnection: true,
    reconnectionDelay: 1250,
    auth: {
      type: getSystemState().type,
      sn: getSystemState().sn,
    },
  });

  initDeviceEmitter(deviceSocket);

  deviceSocket.on("connect", () => {
    console.log(`🔌 Connected to ws://${gatewayHost}:${gatewayPort}/device`);
  });

  deviceSocket.on("ping-all", (systemSerialNumber) => {
    deviceSocket.emit("pong", {
      to: systemSerialNumber,
      ...getSystemState(),
    });
  });

  deviceSocket.on(`ping:${getSystemState().sn}`, (sysem_sn) => {
    deviceSocket.emit("pong", {
      status: "active",
      to: sysem_sn,
      ...getSystemState(),
    });
  });

  deviceSocket.on("connect_error", (err) => {
    console.error(`🚫 Connection error: ${err.message || err}`);
  });

  deviceSocket.on("disconnect", (reason) => {
    console.log(`🔌 Disconnected: ${reason}`);
  });

  deviceSocket.on("ping", (payload) => {
    const { to } = payload || {};
    console.log(`↔️ Ping received for: ${to}`);
    deviceSocket.emit("pong", {
      to,
      status: "active",
      ...getSystemState(),
    });
  });

  console.log("✅ Socket client initialized");

  return deviceSocket;
}
