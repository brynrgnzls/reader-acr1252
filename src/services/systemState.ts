import {
  getActiveWiredInterface,
  getActiveWirelessInterface,
  getPublicIP,
  getSerialNumber,
} from "../utils/systemInfoUtil.js";

export interface SystemInfo {
  type: string;
  sn: string | null;
  wMacAddress: string | null;
  ethMacAddress: string | null;
  privateIpv4: string | null;
  publicIpv4: string | null;
}

const systemInfo: SystemInfo = {
  type: "nfc",
  sn: null,
  wMacAddress: null,
  ethMacAddress: null,
  privateIpv4: null,
  publicIpv4: null,
};

export async function initSystemState() {
  const [activeWireless, activeWired] = await Promise.all([
    getActiveWirelessInterface(),
    getActiveWiredInterface(),
  ]);

  systemInfo.sn = await getSerialNumber();
  systemInfo.wMacAddress = activeWireless?.mac ?? null;
  systemInfo.ethMacAddress = activeWired?.mac ?? null;
  systemInfo.privateIpv4 =
    activeWireless?.ipv4Addr ?? activeWired?.ipv4Addr ?? null;
  systemInfo.publicIpv4 = await getPublicIP();
}

export function getSystemState() {
  return systemInfo;
}
