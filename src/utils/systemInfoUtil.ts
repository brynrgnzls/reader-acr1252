import os from "os";
import https from "https";
import { exec } from "child_process";

interface ActiveInterfaceInfo {
  interface: string;
  mac: string;
  ipv4Addr: string;
}

const INVALID_SERIAL_VALUES = new Set([
  "none",
  "unknown",
  "not specified",
  "to be filled by o.e.m.",
  "system serial number",
  "default string",
  "0000000000000000",
]);

function normalizeSerialValue(value: string | null): string | null {
  if (!value) return null;

  const sanitized = value.trim().replace(/\0/g, "");
  if (!sanitized) return null;

  if (INVALID_SERIAL_VALUES.has(sanitized.toLowerCase())) return null;
  return sanitized;
}

function runCommand(command: string): Promise<string | null> {
  return new Promise((resolve) => {
    exec(command, { timeout: 3000 }, (err, stdout) => {
      if (err) {
        resolve(null);
        return;
      }

      resolve(normalizeSerialValue(stdout));
    });
  });
}

async function getLinuxSerialNumber(): Promise<string | null> {
  const commands = [
    "cat /sys/class/dmi/id/product_serial 2>/dev/null",
    "cat /sys/class/dmi/id/board_serial 2>/dev/null",
    "awk -F': ' '/^Serial/ {print $2; exit}' /proc/cpuinfo 2>/dev/null",
    "cat /etc/machine-id 2>/dev/null",
    "dmidecode -t system 2>/dev/null | awk -F': ' '/Serial Number/ {print $2; exit}'",
  ];

  for (const command of commands) {
    const serial = await runCommand(command);
    if (serial) return serial;
  }

  return null;
}

/**
 * Get all non-internal IPv4 addresses for every network interface.
 * Returns an array of objects: [{ interface, ip }]
 */

/**
 * Get the public IP address by making an HTTPS request to ipify.org.
 * Returns a Promise that resolves to the public IP as a string.
 */
export function getPublicIP(): Promise<string | null> {
  return new Promise((resolve) => {
    https
      .get("https://api.ipify.org", (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => resolve(data.trim()));
      })
      .on("error", () => resolve(null));
  });
}

/**
 * Get the device's serial number.
 * Uses platform-specific commands and fallbacks.
 *  - Linux: tries non-privileged files/commands first, then dmidecode without sudo
 *  - macOS: Uses system_profiler
 *  - Windows: Uses WMIC
 * Returns a Promise that resolves to the serial number as a string.
 */
export async function getSerialNumber(): Promise<string | null> {
  const envSerial = normalizeSerialValue(
    process.env.DEVICE_SN || process.env.DEVICE_SERIAL || null
  );
  if (envSerial) return envSerial;

  const platform = os.platform();

  if (platform === "linux") {
    return getLinuxSerialNumber();
  }

  if (platform === "darwin") {
    return runCommand(
      "system_profiler SPHardwareDataType | awk -F': ' '/Serial Number/ {print $2; exit}'"
    );
  }

  if (platform === "win32") {
    const output = await runCommand("wmic bios get serialnumber");
    if (!output) return null;

    const serial = output
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line && line.toLowerCase() !== "serialnumber");

    return normalizeSerialValue(serial || null);
  }

  return null;
}


/**
 * Find an active wireless interface (wlan0 for Linux, Wi-Fi for Windows/macOS).
 * Returns an object with the interface name, MAC address, and IPv4 address.
 * Returns null if no active wireless interface is found.
 */
export function getActiveWirelessInterface(): ActiveInterfaceInfo | null {
  const netInterfaces = os.networkInterfaces();

  // Common wireless names
  const wlan = netInterfaces["wlan0"];
  const wifi = netInterfaces["Wi-Fi"];

  if (wlan) {
    const ipv4 = wlan.find((net) => net.family === "IPv4" && !net.internal);
    if (ipv4) {
      return {
        interface: "wlan0",
        mac: ipv4.mac,
        ipv4Addr: ipv4.address,
      };
    }
  }

  if (wifi) {
    const ipv4 = wifi.find((net) => net.family === "IPv4" && !net.internal);
    if (ipv4) {
      return {
        interface: "Wi-Fi",
        mac: ipv4.mac,
        ipv4Addr: ipv4.address,
      };
    }
  }

  return null;
}

export function getActiveWiredInterface(): ActiveInterfaceInfo | null {
  const nets = os.networkInterfaces();
  const wiredPrefixes = ["eth", "en", "Ethernet", "Local Area Connection"];

  for (const [name, addrs] of Object.entries(nets)) {
    if (!addrs) continue;

    // Try to match common wired naming patterns
    const isWired = wiredPrefixes.some((prefix) =>
      name.toLowerCase().startsWith(prefix.toLowerCase())
    );

    if (!isWired) continue;

    for (const addr of addrs) {
      if (addr.family === "IPv4" && !addr.internal) {
        console.log({
          interface: name,
          mac: addr.mac,
          ipv4Addr: addr.address,
        });
        return {
          interface: name,
          mac: addr.mac,
          ipv4Addr: addr.address,
        };
      }
    }
  }

  return null;
}

export function getPrivateIPv4(): string | null {
  const interfaces = os.networkInterfaces();
  for (const interfaceName of Object.keys(interfaces)) {
    for (const iface of interfaces[interfaceName] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address; // Return the first non-internal IPv4
      }
    }
  }
  return null; // Fallback if none found
}