import { initCardReader } from "./services/initCardReader.js";
import initSocketClient from "./services/initSocketClient.js";
import { initSystemState } from "./services/systemState.js";
import "dotenv/config";

const GATEWAY_URL = process.env.GATEWAY_URL;

if (!GATEWAY_URL)
    console.warn('🚧 GATEWAY_URL environment variable is not set.')
else
    console.info(`🟢 GATEWAY_URL is set to: ${GATEWAY_URL}`);

await initSystemState();
initSocketClient();
initCardReader();
