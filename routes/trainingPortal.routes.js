import express from "express";
import { protect, authorizeRoles } from "../middleware/auth.middleware.js";
import { requireTrainingAccess } from "../middleware/Trainingaccess.middleware.js";
import { uploadAssignmentFile } from "../config/cloudinary.js";
import * as c from "../controllers/trainingPortal.controller.js";

const router = express.Router();

const admin = [protect, authorizeRoles("admin")];
const trainee = [protect, requireTrainingAccess];

// ─── Admin: batches ──────────────────────────────────────────────────────────
router.get("/admin/batches", ...admin, c.listBatches);
router.post("/admin/batches", ...admin, c.createBatch);
router.put("/admin/batches/:id", ...admin, c.updateBatch);
router.delete("/admin/batches/:id", ...admin, c.deleteBatch);
router.post("/admin/batches/:id/trainees", ...admin, c.assignTrainees);
router.post("/admin/batches/:id/trainees/remove", ...admin, c.unassignTrainees);
router.get("/admin/trainees", ...admin, c.listTrainees);

// ─── Admin: study material ───────────────────────────────────────────────────
router.get("/admin/materials", ...admin, c.adminListMaterials);
router.post("/admin/materials", ...admin, uploadAssignmentFile.array("files", 10), c.adminCreateMaterial);
router.delete("/admin/materials/:id", ...admin, c.adminDeleteMaterial);

// ─── Admin: doubts ───────────────────────────────────────────────────────────
router.get("/admin/doubts", ...admin, c.adminListDoubts);
router.post("/admin/doubts/:id/reply", ...admin, c.adminReplyDoubt);
router.patch("/admin/doubts/:id/resolve", ...admin, c.adminResolveDoubt);

// ─── Admin: quizzes ──────────────────────────────────────────────────────────
router.get("/admin/quizzes", ...admin, c.adminListQuizzes);
router.post("/admin/quizzes", ...admin, c.adminCreateQuiz);
router.get("/admin/quizzes/:id", ...admin, c.adminGetQuiz);
router.put("/admin/quizzes/:id", ...admin, c.adminUpdateQuiz);
router.delete("/admin/quizzes/:id", ...admin, c.adminDeleteQuiz);
router.get("/admin/quizzes/:id/attempts", ...admin, c.adminQuizAttempts);

// ─── Admin: assignments ──────────────────────────────────────────────────────
router.get("/admin/assignments", ...admin, c.adminListAssignments);
router.post("/admin/assignments", ...admin, uploadAssignmentFile.array("attachments", 5), c.adminCreateAssignment);
router.put("/admin/assignments/:id", ...admin, uploadAssignmentFile.array("attachments", 5), c.adminUpdateAssignment);
router.delete("/admin/assignments/:id", ...admin, c.adminDeleteAssignment);
router.get("/admin/assignments/:id/submissions", ...admin, c.adminSubmissions);
router.patch("/admin/assignments/:id/submissions/:sid/grade", ...admin, c.adminGradeSubmission);

// ─── Trainee ─────────────────────────────────────────────────────────────────
router.get("/materials", ...trainee, c.myMaterials);

router.get("/doubts", ...trainee, c.myDoubts);
router.post("/doubts", ...trainee, c.askDoubt);
router.post("/doubts/:id/reply", ...trainee, c.replyMyDoubt);

router.get("/attendance", ...trainee, c.myAttendance);

router.get("/quizzes", ...trainee, c.myQuizzes);
router.post("/quizzes/:id/start", ...trainee, c.startQuiz);
router.post("/quizzes/:id/submit", ...trainee, c.submitQuiz);

router.get("/assignments", ...trainee, c.myAssignments);
router.post("/assignments/:id/submit", ...trainee, uploadAssignmentFile.array("files", 10), c.submitMyAssignment);

export default router;