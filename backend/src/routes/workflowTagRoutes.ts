import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth";
import { attachUserRole, checkRouteAccess } from "../middlewares/requireRole";
import { workflowTagController } from "../controllers/workflowTagController";

const router = Router();
const auth = [requireAuth, attachUserRole, checkRouteAccess];

router.get("/tags", ...auth, workflowTagController.listTags);
router.post("/tags", ...auth, workflowTagController.createTag);
router.put("/tags/:id", ...auth, workflowTagController.updateTag);
router.delete("/tags/:id", ...auth, workflowTagController.deleteTag);
router.post("/tags/:id/members", ...auth, workflowTagController.addMember);
router.delete("/tags/:id/members/:membershipId", ...auth, workflowTagController.removeMember);
router.put("/tags/:id/members/reorder", ...auth, workflowTagController.reorderMembers);

router.get("/sections", ...auth, workflowTagController.listSections);
router.get("/section-sequence", ...auth, workflowTagController.getSectionSequence);
router.put("/section-sequence", ...auth, workflowTagController.saveSectionSequence);
router.get("/section-rules", ...auth, workflowTagController.listSectionRules);
router.put("/section-rules", ...auth, workflowTagController.upsertSectionRule);
router.get("/tasks", ...auth, workflowTagController.tasks);
router.post("/tasks/pass", ...auth, workflowTagController.passTasks);
router.patch("/tasks/:id", ...auth, workflowTagController.setTaskStatus);
router.post("/request-access", ...auth, workflowTagController.requestAccess);
router.post("/acknowledge-override", ...auth, workflowTagController.acknowledgeOverride);
router.get("/overrides", ...auth, workflowTagController.overrides);
router.get("/entity-tags", ...auth, workflowTagController.entityPageTags);
router.get("/section-unlock", ...auth, workflowTagController.sectionUnlock);
router.get("/section-access", ...auth, workflowTagController.sectionAccess);
router.get("/my-tasks", ...auth, workflowTagController.myTasks);
router.get("/employee-tasks/:employeeId", ...auth, workflowTagController.employeeTasks);
router.patch("/my-tasks/:id", ...auth, workflowTagController.updateTaskStatus);

router.get("/transition-rules", ...auth, workflowTagController.listTransitionRules);
router.post("/transition-rules", ...auth, workflowTagController.upsertTransitionRule);
router.delete("/transition-rules/:id", ...auth, workflowTagController.deleteTransitionRule);

router.get("/my-permissions", ...auth, workflowTagController.myPermissions);
router.post("/handoff", ...auth, workflowTagController.handoff);
router.post("/assign-task", ...auth, workflowTagController.assignTask);
router.get("/tags/:tagId/assignable-members", ...auth, workflowTagController.assignableMembers);

router.get("/document-tags", ...auth, workflowTagController.listDocumentTags);
router.post("/document-tags", ...auth, workflowTagController.attachDocumentTag);
router.delete("/document-tags/:tagId", ...auth, workflowTagController.detachDocumentTag);

export default router;
