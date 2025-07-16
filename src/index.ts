import { initCardReader } from "./services/initCardReader.js";
import initSocketClient from "./services/initSocketClient.js";
import { initSystemState } from "./services/systemState.js";
import "dotenv/config";

await initSystemState();
initSocketClient();
initCardReader();
