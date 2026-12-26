import dotenv from "dotenv";
dotenv.config();

import dns from "dns";
try {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
} catch (_) {}

import { execSync } from "child_process";
import http from "http";
import mongoose from "mongoose";
import Category from "./models/Category.js";
import { ensureReferralIndexes } from "./models/Referral.js";
import app from "./app.js";
import { initSocket } from "./utils/socket.js";
import { validateSkyNetConfigOnStartup } from "./modules/shipping/skynet/client/endpoint.config.js";
import { startShipmentWorker } from "./modules/shipping/skynet/queue/shipmentQueue.js";

async function warmPublicStorefrontCaches(port) {
  const t0 = Date.now();
  const base = `http://127.0.0.1:${port}`;
  const urls = [
    `${base}/api/banners`,
    `${base}/api/categories?activeOnly=true`,
    `${base}/api/settings`,
    `${base}/api/cms/home-page`,
    `${base}/api/cms/home-page/top-bar-offers`,
    `${base}/api/products/featured?limit=12`,
  ];
  try {
    await Promise.allSettled(
      urls.map((u) => fetch(u, { headers: { "x-cache-warmup": "1" } }).then((r) => r.text()))
    );
    console.log(`⚡ Storefront L1 caches pre-warmed (${urls.length} routes) in ${Date.now() - t0}ms`);
  } catch (err) {
    console.warn("Cache warm-up notice:", err?.message);
  }
}

process.on("unhandledRejection", (err) => {
  console.error("⚠️ Unhandled Promise Rejection:", err);
});

process.on("uncaughtException", (err) => {
  console.error("⚠️ Uncaught Exception:", err);
});

const PORT = process.env.PORT || 5000;
const mongoUri = process.env.MONGODB_URI.includes("/nashyol")
  ? process.env.MONGODB_URI
  : `${process.env.MONGODB_URI.replace(/\/+$/, "")}/nashyol?retryWrites=true&w=majority`;

function freePort(port) {
  try {
    if (process.platform === "win32") {
      const output = execSync(`netstat -ano | findstr :${port}`).toString();
      const lines = output.split("\n").filter(line => line.includes(`:${port}`) && line.includes("LISTENING"));
      const pids = new Set();
      for (const line of lines) {
        const parts = line.trim().split(/\s+/);
        const pid = parts[parts.length - 1];
        if (pid && pid !== "0" && pid !== String(process.pid)) {
          pids.add(pid);
        }
      }
      for (const pid of pids) {
        try {
          execSync(`taskkill /F /PID ${pid}`);
          console.log(`⚠️ Terminated stale process (PID: ${pid}) holding port ${port}`);
        } catch (_) {}
      }
    } else {
      try {
        execSync(`fuser -k ${port}/tcp`);
      } catch (_) {
        try {
          execSync(`lsof -t -i:${port} | xargs kill -9 2>/dev/null || true`);
        } catch (_) {}
      }
    }
  } catch (_) {}
}

async function startServer() {
  try {
    freePort(PORT);
    await mongoose.connect(mongoUri, {
      dbName: "nashyol",
      maxPoolSize: 20,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
    });
    console.log("✅ MongoDB Connected to database:", mongoose.connection.name);
    const count = await Category.countDocuments();
    console.log("✅ Categories count on startup:", count);

    const listenWithRetry = (retries = 3) => {
      const httpServer = http.createServer(app);
      initSocket(httpServer);
      httpServer.listen(PORT, "0.0.0.0", () => {
        console.log(`🚀 Server running on port ${PORT} [Ready] with Socket.IO`);

        // Run non-blocking background initialization & pre-warm public L1 caches immediately
        Promise.allSettled([
          warmPublicStorefrontCaches(PORT),
          ensureReferralIndexes(),
          validateSkyNetConfigOnStartup().then(() => {
            if (String(process.env.SKYNET_EMBEDDED_WORKER || "true").toLowerCase() !== "false") {
              return startShipmentWorker();
            }
          }),
          (async () => {
            try {
              const activeParents = await Category.find({ isActive: true });
              for (const parent of activeParents) {
                let modified = false;
                if (Array.isArray(parent.subCategories)) {
                  parent.subCategories.forEach((sc) => {
                    if (sc.isActive !== true) {
                      sc.isActive = true;
                      modified = true;
                    }
                  });
                }
                if (modified) {
                  await parent.save();
                }
              }
            } catch (e) {
              console.warn("Category sync notice:", e.message);
            }
          })(),
        ]).catch(() => {});
      });

      httpServer.on("error", (err) => {
        if (err.code === "EADDRINUSE" && retries > 0) {
          console.warn(`⚠️ Port ${PORT} busy. Retrying in 1s (${retries} retries left)...`);
          freePort(PORT);
          setTimeout(() => {
            try { httpServer.close(); } catch (_) {}
            listenWithRetry(retries - 1);
          }, 1000);
        } else {
          console.error("Server error:", err);
        }
      });
    };

    listenWithRetry();
  } catch (err) {
    console.error("❌ DB Connection Failed", err);
  }
}

startServer(); 