import os from "os";
import cron from "node-cron";
import Shipment from "../../../../models/Shipment.js";
import ShipmentJob from "../../../../models/ShipmentJob.js";
import Order from "../../../../models/Order.js";
import { getSkyNetRuntimeConfig } from "../client/endpoint.config.js";
import {
  isOrderEligibleForBooking,
  findOrderByIdOrNumber,
  findReturnByIdOrCode,
  ensureShipmentForOrder,
  ensureShipmentForReturn,
  executeSkyNetShipmentBooking,
  reconcileShipmentWithSkyNet,
} from "../services/shipment.service.js";
import { syncShipmentTracking, pollDueShipmentsTracking } from "../services/tracking.service.js";
import { computeNextBackoffDate } from "../utils/retry.js";
import { SkyNetUncertainBookingError, redactSensitiveData } from "../utils/error.handler.js";

const WORKER_ID = `worker-${os.hostname()}-${process.pid}`;
const LOCK_TTL_MS = 120 * 1000; // 2 minutes per locked job
const MAX_CONCURRENCY = Math.max(1, Number(process.env.SKYNET_WORKER_CONCURRENCY || 2));

let pollTimer = null;
let trackingCronTask = null;
let activeJobs = 0;

/**
 * Non-blocking hook called after successful payment capture or COD confirmation.
 * NEVER throws into customer checkout — safely persists a durable Shipment & ShipmentJob.
 */
export const enqueueShipmentBookingForOrder = async (
  orderId,
  { trigger = "auto", force = false, actor = null } = {}
) => {
  try {
    const cfg = await getSkyNetRuntimeConfig();
    if (!force && (!cfg.enabled || !cfg.autoBookingEnabled)) {
      return { enqueued: false, reason: "SkyNet auto-booking disabled" };
    }

    const order = await findOrderByIdOrNumber(orderId);
    const eligibility = isOrderEligibleForBooking(order);
    if (!eligibility.eligible) {
      return { enqueued: false, reason: eligibility.reason };
    }

    const { shipment } = await ensureShipmentForOrder(order._id, { actor });

    if (shipment.bookingStatus === "booked") {
      return { enqueued: false, reason: "Already booked", shipment };
    }
    if (shipment.bookingStatus === "unknown") {
      return {
        enqueued: false,
        reason: "Shipment is in Booking Unknown state; reconcile before retrying",
        shipment,
      };
    }

    const idempotencyKey = `book:${shipment._id}:${shipment.bookingAttempts?.length || 0}`;
    try {
      const job = await ShipmentJob.create({
        jobType: "book_shipment",
        shipment: shipment._id,
        order: order._id,
        idempotencyKey,
        status: "pending",
        maxAttempts: 1, // CRITICAL: Never auto-retry mutating booking jobs blindly
        nextRunAt: new Date(),
        payload: { trigger },
      });
      // Kick queue immediately instead of waiting for the next 5s polling tick
      processShipmentQueueTick().catch(() => {});
      return { enqueued: true, job, shipment };
    } catch (dupErr) {
      if (dupErr?.code === 11000) {
        const existingJob = await ShipmentJob.findOne({ idempotencyKey });
        return { enqueued: false, duplicate: true, job: existingJob, shipment };
      }
      throw dupErr;
    }
  } catch (err) {
    console.error("Non-fatal enqueueShipmentBookingForOrder error:", redactSensitiveData(err?.message || err));
    return { enqueued: false, error: redactSensitiveData(err?.message || "Enqueue failed") };
  }
};

/**
 * Non-blocking hook called when a return request is approved (or force-returned).
 * Safely creates a UAE domestic return pickup Shipment (EDOR) & durable ShipmentJob.
 */
export const enqueueReturnShipmentBooking = async (
  returnId,
  { trigger = "return_approved", force = false, actor = null } = {}
) => {
  try {
    const cfg = await getSkyNetRuntimeConfig();
    if (!force && (!cfg.enabled || !cfg.autoBookingEnabled)) {
      return { enqueued: false, reason: "SkyNet auto-booking disabled" };
    }

    const returnDoc = await findReturnByIdOrCode(returnId);
    if (!returnDoc) {
      return { enqueued: false, reason: "Return not found" };
    }
    const status = String(returnDoc.status || "").toLowerCase();
    // Always enforce admin verification & approval gate (even when force=true)
    if (status !== "approved" && !returnDoc.isForce) {
      return {
        enqueued: false,
        reason: `Return status "${status}" requires admin verification and approval before SkyNet pickup booking`,
      };
    }

    const { shipment } = await ensureShipmentForReturn(returnDoc._id, { actor });

    if (shipment.bookingStatus === "booked") {
      return { enqueued: false, reason: "Return pickup already booked", shipment };
    }
    if (shipment.bookingStatus === "unknown") {
      return {
        enqueued: false,
        reason: "Return shipment is in Booking Unknown state; reconcile before retrying",
        shipment,
      };
    }

    const idempotencyKey = `book-ret:${shipment._id}:${shipment.bookingAttempts?.length || 0}`;
    try {
      const job = await ShipmentJob.create({
        jobType: "book_shipment",
        shipment: shipment._id,
        order: shipment.order,
        idempotencyKey,
        status: "pending",
        maxAttempts: 1,
        nextRunAt: new Date(),
        payload: { trigger, shipmentType: "return", returnOrderId: String(returnDoc._id) },
      });
      processShipmentQueueTick().catch(() => {});
      return { enqueued: true, job, shipment };
    } catch (dupErr) {
      if (dupErr?.code === 11000) {
        const existingJob = await ShipmentJob.findOne({ idempotencyKey });
        return { enqueued: false, duplicate: true, job: existingJob, shipment };
      }
      throw dupErr;
    }
  } catch (err) {
    console.error("Non-fatal enqueueReturnShipmentBooking error:", redactSensitiveData(err?.message || err));
    return { enqueued: false, error: redactSensitiveData(err?.message || "Return enqueue failed") };
  }
};

export const enqueueReconcileJob = async (shipmentId) => {
  const shipment = await Shipment.findById(shipmentId);
  if (!shipment) return null;
  const idempotencyKey = `reconcile:${shipment._id}:${Math.floor(Date.now() / 60000)}`;
  try {
    return await ShipmentJob.create({
      jobType: "reconcile_booking",
      shipment: shipment._id,
      order: shipment.order,
      idempotencyKey,
      status: "pending",
      maxAttempts: 3,
      nextRunAt: new Date(),
    });
  } catch (err) {
    if (err?.code === 11000) return ShipmentJob.findOne({ idempotencyKey });
    throw err;
  }
};

/**
 * Recovers jobs whose worker crashed / restarted while holding a lock.
 * - For mutating book_shipment jobs: marks job `halted_unknown` and shipment `Booking Unknown`
 *   so we NEVER accidentally submit a duplicate shipment after an unclean restart!
 * - For safe idempotent jobs (sync_tracking / reconcile_booking): re-queues cleanly.
 */
export const recoverStaleShipmentJobs = async () => {
  const now = new Date();
  const staleJobs = await ShipmentJob.find({
    status: "processing",
    lockExpiresAt: { $lte: now },
  });

  let recoveredUnknown = 0;
  let requeuedSafe = 0;

  for (const job of staleJobs) {
    if (job.jobType === "book_shipment") {
      job.status = "halted_unknown";
      job.lockedAt = null;
      job.lockExpiresAt = null;
      job.lastError = {
        code: "WORKER_RESTART_UNCERTAIN_BOOKING",
        message: "Worker restarted while booking job was in flight. Marked Booking Unknown for safe reconciliation.",
        timestamp: now,
      };
      await job.save();

      await Shipment.updateOne(
        { _id: job.shipment, bookingStatus: "processing" },
        {
          $set: {
            bookingStatus: "unknown",
            shipmentStatus: "Booking Unknown",
            lastError: {
              code: "WORKER_RESTART_UNCERTAIN_BOOKING",
              message: "Worker restarted during SkyNet booking. Run Reconcile before retrying.",
              correlationId: job.correlationId || "",
              soapFault: false,
              timestamp: now,
            },
          },
        }
      );
      recoveredUnknown += 1;
    } else {
      job.status = "pending";
      job.lockedAt = null;
      job.lockExpiresAt = null;
      job.nextRunAt = computeNextBackoffDate(job.attempts + 1);
      await job.save();
      requeuedSafe += 1;
    }
  }

  return { recoveredUnknown, requeuedSafe };
};

const claimNextJob = async () => {
  const now = new Date();
  return ShipmentJob.findOneAndUpdate(
    {
      status: "pending",
      nextRunAt: { $lte: now },
    },
    {
      $set: {
        status: "processing",
        lockedAt: now,
        lockExpiresAt: new Date(now.getTime() + LOCK_TTL_MS),
        workerId: WORKER_ID,
      },
      $inc: { attempts: 1 },
    },
    { sort: { nextRunAt: 1, createdAt: 1 }, new: true }
  );
};

const executeClaimedJob = async (job) => {
  try {
    let result = null;
    if (job.jobType === "book_shipment") {
      const res = await executeSkyNetShipmentBooking(job.shipment);
      result = { awbNumber: res.shipment?.awbNumber || "", alreadyBooked: Boolean(res.alreadyBooked) };
    } else if (job.jobType === "sync_tracking") {
      const res = await syncShipmentTracking(job.shipment);
      result = { addedCount: res.addedCount, status: res.shipment?.shipmentStatus };
    } else if (job.jobType === "reconcile_booking") {
      const res = await reconcileShipmentWithSkyNet(job.shipment);
      result = { foundAtProvider: res.foundAtProvider, awbNumber: res.shipment?.awbNumber || "" };
    }

    job.status = "completed";
    job.result = result;
    job.lockedAt = null;
    job.lockExpiresAt = null;
    await job.save();
  } catch (err) {
    const safeMsg = redactSensitiveData(err?.message || "Job execution error");
    const isUncertain = err instanceof SkyNetUncertainBookingError || Boolean(err?.uncertainOutcome);
    const isSafeRetryableJob = job.jobType !== "book_shipment";
    const canRetry = isSafeRetryableJob && !isUncertain && Boolean(err?.retryable) && job.attempts < job.maxAttempts;

    job.lockedAt = null;
    job.lockExpiresAt = null;
    job.lastError = {
      code: err?.code || "JOB_FAILED",
      message: safeMsg,
      timestamp: new Date(),
    };

    if (isUncertain) {
      job.status = "halted_unknown";
    } else if (canRetry) {
      job.status = "pending";
      job.nextRunAt = computeNextBackoffDate(job.attempts);
    } else {
      job.status = job.attempts >= job.maxAttempts ? "dead_letter" : "failed";
    }
    await job.save();
  }
};

export const processShipmentQueueTick = async () => {
  if (activeJobs >= MAX_CONCURRENCY) return;
  while (activeJobs < MAX_CONCURRENCY) {
    const job = await claimNextJob();
    if (!job) break;
    activeJobs += 1;
    executeClaimedJob(job).finally(() => {
      activeJobs = Math.max(0, activeJobs - 1);
    });
  }
};

export const getQueueMonitoringStats = async () => {
  const [countsAgg, recentJobs] = await Promise.all([
    ShipmentJob.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    ShipmentJob.find()
      .populate("shipment", "internalReference orderNumber awbNumber shipmentStatus bookingStatus")
      .sort({ updatedAt: -1 })
      .limit(25)
      .lean(),
  ]);
  const counts = { pending: 0, processing: 0, completed: 0, failed: 0, dead_letter: 0, halted_unknown: 0 };
  for (const row of countsAgg) {
    if (row?._id in counts) counts[row._id] = row.count;
  }
  return {
    workerId: WORKER_ID,
    workerRunning: Boolean(pollTimer),
    concurrencyLimit: MAX_CONCURRENCY,
    activeJobs,
    counts,
    recentJobs,
  };
};

export const startShipmentWorker = async () => {
  if (pollTimer) return;
  try {
    // One-time safe migration: drop legacy order-only unique index so an order can hold both outbound + return shipments
    try {
      const existingIndexes = await Shipment.collection.indexes();
      const legacyIdx = existingIndexes.find((i) => i.name === "unique_active_shipment_per_order_provider");
      if (legacyIdx) {
        await Shipment.collection.dropIndex("unique_active_shipment_per_order_provider");
        await Shipment.syncIndexes();
        console.log("📦 Migrated Shipment unique index to support separate outbound + return shipments per order");
      }
    } catch (_) {}

    const rec = await recoverStaleShipmentJobs();
    if (rec.recoveredUnknown > 0 || rec.requeuedSafe > 0) {
      console.log(
        `📦 SkyNet Queue Recovery: unknown=${rec.recoveredUnknown}, requeued=${rec.requeuedSafe}`
      );
    }
  } catch (err) {
    console.error("SkyNet queue recovery notice:", err.message);
  }

  pollTimer = setInterval(() => {
    processShipmentQueueTick().catch((err) =>
      console.error("SkyNet queue tick error:", redactSensitiveData(err?.message || err))
    );
  }, 5000);

  // Scheduled tracking synchronization every 15 minutes (stops polling terminal statuses automatically)
  trackingCronTask = cron.schedule("*/15 * * * *", () => {
    pollDueShipmentsTracking(15).catch((err) =>
      console.error("SkyNet scheduled tracking sync error:", redactSensitiveData(err?.message || err))
    );
  });

  console.log(`📦 SkyNet durable shipment worker started (id=${WORKER_ID}, concurrency=${MAX_CONCURRENCY})`);
};

export const stopShipmentWorker = () => {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  if (trackingCronTask) {
    trackingCronTask.stop();
    trackingCronTask = null;
  }
};

