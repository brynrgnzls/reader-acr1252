import io, { Socket } from "socket.io-client";
import { getSystemState } from "./systemState.js";
import { initDeviceEmitter } from "@/emitter/deviceEmitter.js";
import "dotenv/config";
import networkUtil from "@/utils/networkUtil.js";
import type { WifiSecurity } from "@/utils/networkUtil.js";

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
    async (
      payload: { ssid?: string; password?: string; security?: WifiSecurity },
      responseToGateway,
    ) => {
      try {
        const ssid = payload?.ssid?.trim();
        const security = networkUtil.normalizeWifiSecurity(
          payload?.security ?? "WPA",
        );

        if (!ssid) {
          return responseToGateway({
            status: "failure",
            message: "SSID is required",
          });
        }

        if (security === "WPA" && !payload.password) {
          return responseToGateway({
            status: "failure",
            message: "Password is required for WPA networks",
          });
        }

        const result = await networkUtil.addNetwork(
          ssid,
          payload.password,
          security,
        );

        responseToGateway({
          status: "successful",
          message: result,
        });
      } catch (err: any) {
        responseToGateway({
          status: "failure",
          message: err.message || "Unknown error while adding WiFi",
        });
      }
    },
  );

  deviceSocket.on(
    `network:remove-${getSystemState().sn}`,
    async (payload: { ssid: string }, responseToGateway) => {
      try {
        const result = await networkUtil.removeNetworkBySSID(payload.ssid);

        if (result.includes("Deleted connection"))
          responseToGateway({
            status: "successful",
            message: result,
          });
        else
          responseToGateway({
            status: "failure",
            message: result,
          });
      } catch (err: any) {
        console.log(err);
        responseToGateway({
          status: "failure",
          message: err.message || "Unknown error while removing WiFi",
        });
      }
    },
  );

  deviceSocket.on(
    `network:saved-${getSystemState().sn}`,
    async (payload, responseToGateway) => {
      try {
        const result = await networkUtil.listSavedNetworks();
        responseToGateway({
          status: "successful",
          message: result,
        });
      } catch (err: any) {
        responseToGateway({
          status: "failure",
          message: err.message || "Unknown error while listing WiFi",
        });
      }
    },
  );

  deviceSocket.on(
    `network:available-${getSystemState().sn}`,
    async (payload, responseToGateway) => {
      try {
        const result = await networkUtil.listAvailableNetworks();
        responseToGateway({
          status: "successful",
          message: result,
        });
      } catch (err: any) {
        responseToGateway({
          status: "failure",
          message: err.message || "Unknown error while listing networks",
        });
      }
    },
  );

  deviceSocket.on(
    `network:current-${getSystemState().sn}`,
    async (payload, responseToGateway) => {
      try {
        const result = await networkUtil.getCurrentNetworkSsid();
        responseToGateway({
          status: "successful",
          message: result,
        });
      } catch (err: any) {
        responseToGateway({
          status: "failure",
          message: err.message || "Unknown error while getting current network",
        });
      }
    },
  );

  deviceSocket.on(`reciever:add-${getSystemState().sn}`, () => {});
  deviceSocket.on(`reciever:remove-${getSystemState().sn}`, () => {});
  deviceSocket.on(`recever:list-${getSystemState().sn}`, () => {});
  // ========================================= //

  return deviceSocket;
}
