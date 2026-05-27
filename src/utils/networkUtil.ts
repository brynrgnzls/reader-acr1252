import { exec, execFile } from "child_process";
import util from "util";

const DEFAULT_WIFI_INTERFACE = "wlan0";
const USABLE_WIFI_STATES = ["connected", "disconnected", "connecting"];
const WIFI_ACTIVATION_TIMEOUT_MS = 45000;
const execAsync = util.promisify(exec);

export type WifiSecurity = "NONE" | "WPA";

export interface AvailableNetwork {
  ssid: string;
  security: WifiSecurity;
  requiresPassword: boolean;
}

export function normalizeWifiSecurity(security?: string | null): WifiSecurity {
  const normalized = security?.trim().toUpperCase();

  if (!normalized || normalized === "--" || normalized === "NONE") {
    return "NONE";
  }

  return "WPA";
}

function parseNmcliTerseLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let isEscaped = false;

  for (const char of line) {
    if (isEscaped) {
      current += char;
      isEscaped = false;
      continue;
    }

    if (char === "\\") {
      isEscaped = true;
      continue;
    }

    if (char === ":") {
      fields.push(current);
      current = "";
      continue;
    }

    current += char;
  }

  if (isEscaped) {
    current += "\\";
  }

  fields.push(current);
  return fields;
}

function runNmcli(args: string[], timeoutMs = 5000): Promise<string> {
  return new Promise((resolve, reject) => {
    let timeout: ReturnType<typeof setTimeout> | undefined;

    const childProcess = execFile("nmcli", args, (error, stdout, stderr) => {
      if (timeout) clearTimeout(timeout);

      if (error) {
        const message = stderr.trim() || error.message;
        return reject(new Error(`Exec error: ${message}`));
      }

      if (stderr) {
        console.warn("Stderr:", stderr);
      }

      resolve(stdout.trim());
    });

    timeout = setTimeout(() => {
      childProcess.kill();
      reject(new Error("Exec timeout: nmcli took too long"));
    }, timeoutMs);
  });
}

async function resolveWifiInterface(): Promise<string> {
  try {
    const output = await runNmcli([
      "-t",
      "-f",
      "DEVICE,TYPE,STATE",
      "device",
      "status",
    ]);

    const wifiDevices = output
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((line) => {
        const [device = "", type = "", state = ""] =
          parseNmcliTerseLine(line);
        return {
          device: device.trim(),
          type: type.trim(),
          state: state.trim(),
        };
      })
      .filter(
        (device) =>
          device.device && device.type.toLowerCase() === "wifi",
      );

    const preferredDevice = wifiDevices.find((device) => {
      const state = device.state.toLowerCase();
      return USABLE_WIFI_STATES.some((usableState) =>
        state.startsWith(usableState),
      );
    });

    return (
      preferredDevice?.device ||
      wifiDevices[0]?.device ||
      DEFAULT_WIFI_INTERFACE
    );
  } catch {
    return DEFAULT_WIFI_INTERFACE;
  }
}

function getConnectionSelector(
  connectionUuid: string | null,
  ssid: string,
): string[] {
  return connectionUuid ? ["uuid", connectionUuid] : ["id", ssid];
}

function parseConnectionUuid(output: string): string | null {
  return output.match(/\(([0-9a-fA-F-]{36})\)/)?.[1] ?? null;
}

// ----------------- ADD WIFI -----------------
export async function addNetwork(
  ssid: string,
  password?: string,
  security: WifiSecurity = "WPA",
): Promise<string> {
  const networkSsid = ssid.trim();
  const networkSecurity = normalizeWifiSecurity(security);

  if (!networkSsid) {
    throw new Error("SSID is required");
  }

  if (networkSecurity === "WPA" && (!password || password.length === 0)) {
    throw new Error("Password is required for WPA networks");
  }

  const wifiInterface = await resolveWifiInterface();
  const args = [
    "connection",
    "add",
    "type",
    "wifi",
    "ifname",
    wifiInterface,
    "con-name",
    networkSsid,
    "ssid",
    networkSsid,
    "connection.autoconnect",
    "yes",
  ];

  if (networkSecurity === "WPA") {
    args.push(
      "wifi-sec.key-mgmt",
      "wpa-psk",
      "wifi-sec.psk",
      password as string,
    );
  }

  const addResult = await runNmcli(args);
  const connectionUuid = parseConnectionUuid(addResult);
  const connectionSelector = getConnectionSelector(
    connectionUuid,
    networkSsid,
  );

  try {
    const activationResult = await runNmcli(
      [
        "connection",
        "up",
        ...connectionSelector,
        "ifname",
        wifiInterface,
      ],
      WIFI_ACTIVATION_TIMEOUT_MS,
    );

    return `${addResult}\n${activationResult}`;
  } catch (error) {
    try {
      await runNmcli(["connection", "delete", ...connectionSelector], 10000);
    } catch (cleanupError) {
      console.warn(
        "Failed to clean up WiFi connection after activation error:",
        cleanupError,
      );
    }

    throw error;
  }
}

// ----------------- REMOVE WIFI -----------------
export async function removeNetworkBySSID(ssid: string): Promise<string> {
  // Step 1: list all saved Wi-Fi connections
  const { stdout } = await execAsync(`nmcli -t -f NAME,TYPE connection show`);
  const connections = stdout
    .split("\n")
    .map((line) => line.trim())
    .map((line) => {
      const [name, type] = line.split(":");
      return { name, type };
    })
    .filter(
      (c) =>
        c.type && ["wifi", "802-11-wireless"].includes(c.type.toLowerCase()),
    );

  // Step 2: find the connection(s) that match the given SSID
  for (const conn of connections) {
    try {
      const { stdout: ssidOut } = await execAsync(
        `nmcli -g 802-11-wireless.ssid connection show "${conn.name}"`,
      );
      const profileSSID = ssidOut.trim();
      if (profileSSID === ssid) {
        // Step 3: delete the connection by its name
        const { stdout: delOut } = await execAsync(
          `nmcli connection delete id "${conn.name}"`,
        );
        return `Deleted connection "${conn.name}" for SSID "${ssid}": ${delOut.trim()}`;
      }
    } catch (error: any) {
      // Only return "not found" for specific errors, rethrow others
      if (
        error?.message?.includes("not found") ||
        error?.message?.includes("No such")
      ) {
        continue; // Try next connection
      }
      throw new Error(
        `Failed to check connection "${conn.name}": ${error?.message || error}`,
      );
    }
  }

  return `No saved Network found for SSID ${ssid}`;
}

// ----------------- LIST AVAILABLE NETWORK -----------------
export function listAvailableNetworks(): Promise<AvailableNetwork[]> {
  const cmd = `nmcli -t -f SSID,SECURITY device wifi list`;

  return new Promise((resolve, reject) => {
    exec(cmd, (error, stdout, stderr) => {
      if (error) return reject(new Error(`Exec error: ${error.message}`));
      if (stderr) console.warn("Stderr:", stderr);

      const networksBySsid = stdout
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
        .reduce<Map<string, AvailableNetwork>>((networks, line) => {
          const [ssid, rawSecurity = ""] = parseNmcliTerseLine(line);
          const networkSsid = ssid.trim();

          if (!networkSsid) {
            return networks;
          }

          const security = normalizeWifiSecurity(rawSecurity);
          const existingNetwork = networks.get(networkSsid);

          if (!existingNetwork || existingNetwork.security === "NONE") {
            networks.set(networkSsid, {
              ssid: networkSsid,
              security,
              requiresPassword: security !== "NONE",
            });
          }

          return networks;
        }, new Map());

      resolve([...networksBySsid.values()]);
    });
  });
}

export async function listSavedNetworks(): Promise<string[]> {
  try {
    const { stdout } = await execAsync(`nmcli -t -f NAME,TYPE connection show`);

    const profiles = stdout
      .split("\n")
      .map((line) => line.trim())
      .map((line) => {
        const [name, type] = line.split(":");
        return { name, type };
      })
      // Accept both "802-11-wireless" and "wifi" types
      .filter(
        (p) =>
          p.type && ["wifi", "802-11-wireless"].includes(p.type.toLowerCase()),
      )
      .map((p) => p.name);

    if (profiles.length === 0) return [];

    const ssidPromises = profiles.map(async (profile) => {
      try {
        const { stdout: out } = await execAsync(
          `nmcli -g 802-11-wireless.ssid connection show "${profile}"`,
        );
        return out.trim() || null;
      } catch {
        return null;
      }
    });

    const ssids = (await Promise.all(ssidPromises)).filter((s): s is string =>
      Boolean(s),
    );

    return [...new Set(ssids)];
  } catch (error: any) {
    throw new Error(`Failed to list saved networks: ${error.message}`);
  }
}

export async function getCurrentNetworkSsid(): Promise<string | null> {
  try {
    const { stdout } = await execAsync(
      `nmcli -t -f ACTIVE,SSID dev wifi | grep '^yes:' | cut -d':' -f2`,
    );

    const ssid = stdout.trim();
    return ssid || null;
  } catch {
    return null;
  }
}

export default {
  addNetwork,
  listAvailableNetworks,
  getCurrentNetworkSsid,
  listSavedNetworks,
  normalizeWifiSecurity,
  removeNetworkBySSID,
};
