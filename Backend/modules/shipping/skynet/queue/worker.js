import dotenv from "dotenv";
dotenv.config();
import dns from "dns";
try {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
} catch (_) {}

import mongoose from "mongoose";
import { validateSkyNetConfigOnStartup } from "../client/endpoint.config.js";
import { startShipmentWorker, stopShipmentWorker } from "./shipmentQueue.js";

/**
 * Standalone Render Background Worker entrypoint:
 *   node modules/shipping/skynet/queue/worker.js
 */
const mongoUri = process.env.MONGODB_URI.includes("/nashyol")
  ? process.env.MONGODB_URI
  : `${process.env.MONGODB_URI.replace(/\/+$/, "")}/nashyol?retryWrites=true&w=majority`;

async function bootWorker() {
  await mongoose.connect(mongoUri, { dbName: "nashyol" });
  console.log("✅ SkyNet Worker connected to MongoDB:", mongoose.connection.name);
  await validateSkyNetConfigOnStartup();
  await startShipmentWorker();
}

process.on("SIGTERM", () => {
  stopShipmentWorker();
  mongoose.disconnect().finally(() => process.exit(0));
});

process.on("SIGINT", () => {
  stopShipmentWorker();
  mongoose.disconnect().finally(() => process.exit(0));
});

bootWorker().catch((err) => {
  console.error("❌ SkyNet standalone worker failed:", err);
  process.exit(1);
});

