import { exec, execFile } from "child_process";
import util from "util";

const interfacename = "wlp0s20f3"; // adjust for Pi Zero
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
        return reject(new Error(`Exec error: ${error.message}`));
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

// ----------------- ADD WIFI -----------------
export function addNetwork(
  ssid: string,
  password?: string,
  security: WifiSecurity = "WPA",
): Promise<string> {
  const networkSsid = ssid.trim();
  const networkSecurity = normalizeWifiSecurity(security);

  if (!networkSsid) {
    return Promise.reject(new Error("SSID is required"));
  }

  if (networkSecurity === "WPA" && (!password || password.length === 0)) {
    return Promise.reject(new Error("Password is required for WPA networks"));
  }

  const args = [
    "connection",
    "add",
    "type",
    "wifi",
    "ifname",
    interfacename,
    "ssid",
    networkSsid,
  ];

  if (networkSecurity === "WPA") {
    args.push(
      "wifi-sec.key-mgmt",
      "wpa-psk",
      "wifi-sec.psk",
      password as string,
    );
  }

  return runNmcli(args);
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
