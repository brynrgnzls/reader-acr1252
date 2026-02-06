import os from "os";
import https from "https";
import { exec } from "child_process";

interface ActiveInterfaceInfo {
  interface: string;
  mac: string;
  ipv4Addr: string;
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
 * Uses platform-specific commands:
 *  - Linux: Reads from /proc/cpuinfo (works for Raspberry Pi)
 *  - macOS: Uses system_profiler
 *  - Windows: Uses WMIC
 * Returns a Promise that resolves to the serial number as a string.
 */
export function getSerialNumber(): Promise<string | null> {
  return new Promise((resolve) => {
    const platform = os.platform();
    let cmd: string | null = null;

    if (platform === "linux") {
      // Extract only the serial number field
      cmd = "sudo dmidecode -t system | grep Serial | awk '{print $3}'";
    } else if (platform === "darwin") {
      cmd =
        "system_profiler SPHardwareDataType | awk '/Serial Number/ {print $4}'";
    } else if (platform === "win32") {
      cmd = "wmic bios get serialnumber";
    }

    if (!cmd) {
      resolve(null);
      return;
    }

    exec(cmd, (err, stdout) => {
      if (err) {
        resolve(null);
        return;
      }

      let output = stdout.trim();

      if (!output) {
        resolve(null);
        return;
      }

      if (platform === "win32") {
        // Windows: header + value
        const lines = output
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean);
        resolve(lines[1] || null);
      } else {
        // macOS and Linux: already just the SN
        resolve(output);
      }
    });
  });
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