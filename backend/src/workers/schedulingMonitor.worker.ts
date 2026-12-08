import { AppDataSource } from "../config/data-source";
import { SchedulingStatusService } from "../services/schedulingStatusService";

/**
 * Scheduling Monitor Worker
 * Background process that monitors and updates assignment statuses automatically
 * Runs as a separate Node.js process
 */
async function startMonitoring() {
  console.log("[SchedulingMonitor] Starting scheduling monitor worker...");

  try {
    // Initialize database connection
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
      console.log("[SchedulingMonitor] Database connection initialized");
    }

    // Run status check immediately on startup
    console.log("[SchedulingMonitor] Running initial status check...");
    await SchedulingStatusService.checkAndUpdateStatuses();

    // Set up interval to check every minute
    const checkInterval = setInterval(async () => {
      try {
        console.log(`[SchedulingMonitor] Checking statuses at ${new Date().toISOString()}`);
        const result = await SchedulingStatusService.checkAndUpdateStatuses();
        
        if (result.updated > 0) {
          console.log(`[SchedulingMonitor] Updated ${result.updated} assignment(s)`);
        }
        
        if (result.notifications.length > 0) {
          console.log(`[SchedulingMonitor] Generated ${result.notifications.length} notification(s)`);
          // Notifications will be handled by the main server or WebSocket
        }
      } catch (error: any) {
        console.error("[SchedulingMonitor] Error in status check:", error);
      }
    }, 60000); // Every minute

    console.log("[SchedulingMonitor] Monitor started. Checking statuses every minute.");

    // Handle graceful shutdown
    process.on("SIGTERM", () => {
      console.log("[SchedulingMonitor] SIGTERM received, shutting down gracefully...");
      clearInterval(checkInterval);
      AppDataSource.destroy()
        .then(() => {
          console.log("[SchedulingMonitor] Database connection closed");
          process.exit(0);
        })
        .catch((err) => {
          console.error("[SchedulingMonitor] Error closing database:", err);
          process.exit(1);
        });
    });

    process.on("SIGINT", () => {
      console.log("[SchedulingMonitor] SIGINT received, shutting down gracefully...");
      clearInterval(checkInterval);
      AppDataSource.destroy()
        .then(() => {
          console.log("[SchedulingMonitor] Database connection closed");
          process.exit(0);
        })
        .catch((err) => {
          console.error("[SchedulingMonitor] Error closing database:", err);
          process.exit(1);
        });
    });

    // Handle uncaught errors
    process.on("uncaughtException", (error) => {
      console.error("[SchedulingMonitor] Uncaught exception:", error);
      clearInterval(checkInterval);
      AppDataSource.destroy()
        .then(() => process.exit(1))
        .catch(() => process.exit(1));
    });

    process.on("unhandledRejection", (reason, promise) => {
      console.error("[SchedulingMonitor] Unhandled rejection at:", promise, "reason:", reason);
      clearInterval(checkInterval);
      AppDataSource.destroy()
        .then(() => process.exit(1))
        .catch(() => process.exit(1));
    });
  } catch (error: any) {
    console.error("[SchedulingMonitor] Failed to start monitor:", error);
    process.exit(1);
  }
}

// Start the monitor
startMonitoring().catch((error) => {
  console.error("[SchedulingMonitor] Fatal error:", error);
  process.exit(1);
});
