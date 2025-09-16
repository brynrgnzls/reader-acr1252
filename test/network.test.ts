import { exec } from "child_process";

const interfacename = "wlan0"; // adjust for Pi Zero

// ----------------- ADD WIFI -----------------
export function addWifi(ssid: string, password: string): Promise<string> {
  const cmd = `nmcli connection add type wifi ifname ${interfacename} ssid "${ssid}" \
wifi-sec.key-mgmt wpa-psk wifi-sec.psk "${password}"`;

  return new Promise((resolve, reject) => {
    exec(cmd, (error, stdout, stderr) => {
      if (error) return reject(new Error(`Exec error: ${error.message}`));
      if (stderr) console.warn("Stderr:", stderr);
      resolve(stdout.trim());
    });
  });
}

// ----------------- REMOVE WIFI -----------------
export function removeWifi(ssid: string): Promise<string> {
  const cmd = `nmcli connection delete id "${ssid}"`;

  return new Promise((resolve, reject) => {
    exec(cmd, (error, stdout, stderr) => {
      if (error) return reject(new Error(`Exec error: ${error.message}`));
      if (stderr) console.warn("Stderr:", stderr);
      resolve(stdout.trim());
    });
  });
}

// ----------------- LIST WIFI -----------------
export function listWifi(): Promise<string[]> {
  const cmd = `nmcli -t -f NAME connection show`;

  return new Promise((resolve, reject) => {
    exec(cmd, (error, stdout, stderr) => {
      if (error) return reject(new Error(`Exec error: ${error.message}`));
      if (stderr) console.warn("Stderr:", stderr);
      // Returns array of connection names
      const connections = stdout
        .split("\n")
        .map(line => line.trim())
        .filter(line => line.length > 0);
      resolve(connections);
    });
  });
}

// ----------------- EXAMPLE USAGE -----------------
async function main() {
  try {

    // Remove Wi-Fi
    const removeResult = await removeWifi("HotShit");
    console.log("Removed:", removeResult);
  } catch (err: any) {
    console.error("Error:", err.message);
  }
}

main();
