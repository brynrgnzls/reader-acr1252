import io, { Socket } from "socket.io-client";
import { getSystemState } from "./systemState.js";
import { initDeviceEmitter } from "@/emitter/deviceEmitter.js";
import "dotenv/config";
import networkUtil from "@/utils/networkUtil.js";

const gatewayUrl = process.env.GATEWAY_URL;

if (!gatewayUrl)
  throw new Error("GATEWAY_URL environment variable is not set.");

export default function initSocketClient(): Socket {
  const deviceSocket = io(`${gatewayUrl}/device`, {
    reconnection: true,
    reconnectionDelay: 1250,
    rejectUnauthorized: false,
    auth: {
      type: getSystemState().type,
      sn: getSystemState().sn,
      model: "ACR1252",
    },
  });

  initDeviceEmitter(deviceSocket);

  deviceSocket.on("connect", () => {
    console.log(`🔌 Connected to ${gatewayUrl}/device`);
  });

  deviceSocket.on("ping-all", (systemSerialNumber) => {
    deviceSocket.emit("pong-all", {
      to: systemSerialNumber,
      model: "ACR1252",
      ...getSystemState(),
    });
  });

  deviceSocket.on(`ping:${getSystemState().sn}`, (sysem_sn) => {
    deviceSocket.emit("pong", {
      status: "active",
      to: sysem_sn,
      ...getSystemState(),
      model: "ACR1252",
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

  // ============== TEST AREA =============== //
  deviceSocket.on(
    `network:add-${getSystemState().sn}`,
    (payload: { ssid: string; password: string }, responseToGateway) => {
      networkUtil.addWifi(payload.ssid, payload.password)
      .then(responseToGateway)
      .catch(responseToGateway)

    }
  );

  deviceSocket.on(`network:remove-${getSystemState().sn}`, (payload: {ssid: string}, responseToGateway) => {
    networkUtil.removeWifi(payload.ssid)
    .then(responseToGateway)
    .catch(responseToGateway)
  });
  
  deviceSocket.on(`network:list-${getSystemState().sn}`, (responseToGateway) => {
    networkUtil.listWifi()
    .then(responseToGateway)
    .catch(responseToGateway)
  });

  deviceSocket.on(`reciever:add-${getSystemState().sn}`, () => {});
  deviceSocket.on(`reciever:remove-${getSystemState().sn}`, () => {});
  deviceSocket.on(`recever:list-${getSystemState().sn}`, () => {});
  // ========================================= //

  return deviceSocket;
}
