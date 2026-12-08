import { Router } from "express";
import { schedulingController } from "../controllers/schedulingController";
import { requireAuth } from "../middlewares/requireAuth";
import { requireRole } from "../middlewares/requireRole";

const router = Router();

// Get all assignments
router.get("/assignments/all", requireAuth, schedulingController.listAll);

// Get assignments by machine
router.get("/assignments/machine/:machineId", requireAuth, schedulingController.getByMachine);

// Get unassigned jobs
router.get("/jobs/unassigned", requireAuth, schedulingController.getUnassignedJobs);

// Get assignment by ID
router.get("/assignments/:id", schedulingController.getById);

// Assign / unassign / update — admin & director only (blocks machinist prefix bypass on DELETE)
router.post("/assign", requireAuth, requireRole(["admin", "director"]), schedulingController.assignJob);
router.put("/assignments/:id", requireAuth, requireRole(["admin", "director"]), schedulingController.updateAssignment);
router.delete("/assignments/:id", requireAuth, requireRole(["admin", "director"]), schedulingController.unassignJob);

// Update sequence order (for drag-and-drop) - Director only
router.put("/assignments/sequence", requireAuth, requireRole(["director"]), schedulingController.updateSequence);

// Complete a Production Job
router.post("/jobs/:jobId/complete", requireAuth, schedulingController.completeJob);

// Get completed jobs
router.get("/jobs/completed", requireAuth, schedulingController.getCompletedJobs);

// Get timeline for assignment
router.get("/assignments/:id/timeline", requireAuth, schedulingController.getTimeline);

// Check for status updates (polling endpoint)
router.get("/status-updates", requireAuth, schedulingController.checkStatusUpdates);

// Queue management endpoints
router.get("/queue/:machineId", requireAuth, schedulingController.getMachineQueue);
router.post("/queue/reorder", requireAuth, requireRole(["admin", "director"]), schedulingController.reorderQueue);

// Task timer endpoints
router.get("/tasks/today", requireAuth, schedulingController.getTasksCompletingToday);
router.get("/tasks/:assignmentId/timer", requireAuth, schedulingController.getTaskTimer);

// Task completion endpoints
router.post("/tasks/:assignmentId/complete", requireAuth, schedulingController.completeTask);
router.post("/tasks/:assignmentId/complete-manual", requireAuth, schedulingController.completeTaskManual);
router.post("/tasks/:assignmentId/start-next", requireAuth, schedulingController.startNextTask);
router.post("/tasks/:assignmentId/break-setup", requireAuth, schedulingController.breakSetup);
router.post("/tasks/:assignmentId/finish-setup", requireAuth, schedulingController.finishSetup);
router.post("/tasks/:assignmentId/time-appeal", requireAuth, schedulingController.submitTimeAppeal);
router.post("/tasks/:assignmentId/mark-setup-complete", requireAuth, schedulingController.markSetupComplete);
router.post("/tasks/:assignmentId/pause", requireAuth, schedulingController.pauseTask);
router.post("/tasks/:assignmentId/resume", requireAuth, schedulingController.resumeTask);
router.post("/tasks/:assignmentId/takeover", requireAuth, schedulingController.takeoverTask);

export default router;

