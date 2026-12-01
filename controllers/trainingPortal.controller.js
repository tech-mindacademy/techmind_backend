// import mongoose from "mongoose";
// import Application, { DOMAINS } from "../models/IndustrialTrainingApplication.model.js";
// import TrainingBatch from "../models/TrainingBatch.model.js";
// import TrainingMaterial from "../models/TrainingMaterial.model.js";
// import TrainingDoubt from "../models/TrainingDoubt.model.js";
// import TrainingQuiz, { TrainingQuizAttempt } from "../models/TrainingQuiz.model.js";
// import TrainingAssignment from "../models/TrainingAssignment.model.js";
// import { asyncHandler, AppError } from "../middleware/error.middleware.js";
// import { cloudinary } from "../config/cloudinary.js";

// const isId = (v) => mongoose.isValidObjectId(v);
// const ELIGIBLE = ["PAID", "CREDENTIALS_SENT", "ACTIVE"];

// // ─── Helpers ─────────────────────────────────────────────────────────────────

// // Mongo filter for content a trainee may see: same domain, and either no batch
// // (everyone in the domain) or the trainee's own batch.
// const audience = (apps) => ({
//   $or: apps.map((a) => ({ domain: a.domain, batch: { $in: [null, a.batch || null] } })),
// });

// const inAudience = (apps, doc) =>
//   apps.some((a) => a.domain === doc.domain && (!doc.batch || String(doc.batch) === String(a.batch)));

// const loadForTrainee = async (Model, req) => {
//   if (!isId(req.params.id)) throw new AppError("Not found.", 404);
//   const doc = await Model.findById(req.params.id);
//   if (!doc || !inAudience(req.trainingApplications, doc)) throw new AppError("Not found.", 404);
//   return doc;
// };

// const resolveAudience = async (domain, batch) => {
//   if (!DOMAINS.includes(domain)) throw new AppError("Select a training domain.", 400);
//   if (!batch || batch === "all") return { domain, batch: null };
//   if (!isId(batch)) throw new AppError("Invalid batch.", 400);
//   const b = await TrainingBatch.findById(batch).select("domain");
//   if (!b || b.domain !== domain) throw new AppError("The selected batch does not belong to this domain.", 400);
//   return { domain, batch: b._id };
// };

// const mapFiles = (files = []) =>
//   files.map((f) => ({
//     title: f.originalname,
//     public_id: f.public_id,
//     url: f.path,
//     fileType: f.originalname.split(".").pop().toLowerCase(),
//     fileSize: f.size,
//   }));

// const destroyFiles = (files = []) =>
//   Promise.allSettled(
//     files
//       .filter((f) => f.public_id)
//       .map((f) => cloudinary.uploader.destroy(f.public_id, { resource_type: "raw" }))
//   );

// const parseList = (value, fallback) => {
//   try {
//     const parsed = typeof value === "string" ? JSON.parse(value) : value;
//     return Array.isArray(parsed) && parsed.length ? parsed : fallback;
//   } catch {
//     return fallback;
//   }
// };

// const DEFAULT_FILE_TYPES = ["pdf", "doc", "docx", "zip", "png", "jpg", "jpeg"];

// // ─────────────────────────────────────────────────────────────────────────────
// // BATCHES (admin)
// // ─────────────────────────────────────────────────────────────────────────────

// export const listBatches = asyncHandler(async (req, res) => {
//   const [batches, counts] = await Promise.all([
//     TrainingBatch.find().sort({ createdAt: -1 }).lean(),
//     Application.aggregate([
//       { $match: { batch: { $ne: null }, status: { $in: ELIGIBLE } } },
//       { $group: { _id: "$batch", n: { $sum: 1 } } },
//     ]),
//   ]);
//   const by = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
//   res.json({
//     success: true,
//     domains: DOMAINS,
//     batches: batches.map((b) => ({ ...b, traineeCount: by[String(b._id)] || 0 })),
//   });
// });

// export const createBatch = asyncHandler(async (req, res, next) => {
//   const { name, domain, description, startDate } = req.body;
//   if (!name?.trim()) return next(new AppError("Batch name is required.", 400));
//   if (!DOMAINS.includes(domain)) return next(new AppError("Select a training domain.", 400));
//   try {
//     const batch = await TrainingBatch.create({
//       name, domain, description, startDate: startDate || undefined, createdBy: req.user._id,
//     });
//     res.status(201).json({ success: true, batch });
//   } catch (e) {
//     if (e.code === 11000) return next(new AppError("A batch with this name already exists in this domain.", 409));
//     throw e;
//   }
// });

// export const updateBatch = asyncHandler(async (req, res, next) => {
//   const batch = isId(req.params.id) ? await TrainingBatch.findById(req.params.id) : null;
//   if (!batch) return next(new AppError("Batch not found.", 404));
//   ["name", "description", "startDate"].forEach((f) => {
//     if (req.body[f] !== undefined) batch[f] = req.body[f] || (f === "startDate" ? undefined : "");
//   });
//   try {
//     await batch.save();
//   } catch (e) {
//     if (e.code === 11000) return next(new AppError("A batch with this name already exists in this domain.", 409));
//     throw e;
//   }
//   res.json({ success: true, batch });
// });

// export const deleteBatch = asyncHandler(async (req, res, next) => {
//   const batch = isId(req.params.id) ? await TrainingBatch.findById(req.params.id) : null;
//   if (!batch) return next(new AppError("Batch not found.", 404));
//   const trainees = await Application.countDocuments({ batch: batch._id });
//   if (trainees > 0) return next(new AppError("Move or remove the trainees in this batch before deleting it.", 409));
//   await batch.deleteOne();
//   res.json({ success: true, message: "Batch deleted." });
// });

// // Trainees an admin can place in batches (payment verified, credentials sent or active).
// // ?domain=  ?batch=none | <batchId>  ?search=
// export const listTrainees = asyncHandler(async (req, res) => {
//   const { domain, batch, search } = req.query;
//   const q = { status: { $in: ELIGIBLE }, "payment.status": "paid" };
//   if (DOMAINS.includes(domain)) q.domain = domain;
//   if (batch === "none") q.batch = null;
//   else if (isId(batch)) q.batch = batch;
//   if (search) {
//     const rx = { $regex: String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
//     q.$or = [{ name: rx }, { email: rx }];
//   }
//   const trainees = await Application.find(q)
//     .select("name email phone domain duration status batch")
//     .populate("batch", "name")
//     .sort({ name: 1 })
//     .limit(500);
//   res.json({ success: true, trainees });
// });

// export const assignTrainees = asyncHandler(async (req, res, next) => {
//   const batch = isId(req.params.id) ? await TrainingBatch.findById(req.params.id) : null;
//   if (!batch) return next(new AppError("Batch not found.", 404));
//   const ids = (req.body.applicationIds || []).filter(isId);
//   if (!ids.length) return next(new AppError("Select at least one trainee.", 400));

//   const apps = await Application.find({ _id: { $in: ids }, status: { $in: ELIGIBLE } }).select("domain");
//   if (apps.some((a) => a.domain !== batch.domain)) {
//     return next(new AppError(`Only ${batch.domain} trainees can join this batch.`, 400));
//   }
//   await Application.updateMany({ _id: { $in: apps.map((a) => a._id) } }, { $set: { batch: batch._id } });
//   res.json({ success: true, message: `${apps.length} trainee${apps.length !== 1 ? "s" : ""} added.` });
// });

// export const unassignTrainees = asyncHandler(async (req, res, next) => {
//   const ids = (req.body.applicationIds || []).filter(isId);
//   if (!ids.length) return next(new AppError("Select at least one trainee.", 400));
//   await Application.updateMany({ _id: { $in: ids }, batch: req.params.id }, { $set: { batch: null } });
//   res.json({ success: true, message: "Removed from batch." });
// });

// // ─────────────────────────────────────────────────────────────────────────────
// // STUDY MATERIAL
// // ─────────────────────────────────────────────────────────────────────────────

// export const adminCreateMaterial = asyncHandler(async (req, res, next) => {
//   const { title, description, domain, batch } = req.body;
//   if (!title?.trim()) return next(new AppError("Title is required.", 400));
//   const aud = await resolveAudience(domain, batch);
//   const links = parseList(req.body.links, []).filter((l) => l?.url?.trim());
//   const files = mapFiles(req.files);
//   if (!files.length && !links.length) return next(new AppError("Add at least one file or link.", 400));

//   const material = await TrainingMaterial.create({
//     title, description, ...aud, files, links, createdBy: req.user._id,
//   });
//   res.status(201).json({ success: true, material });
// });

// export const adminListMaterials = asyncHandler(async (req, res) => {
//   const q = {};
//   if (DOMAINS.includes(req.query.domain)) q.domain = req.query.domain;
//   const materials = await TrainingMaterial.find(q).populate("batch", "name").sort({ createdAt: -1 });
//   res.json({ success: true, materials });
// });

// export const adminDeleteMaterial = asyncHandler(async (req, res, next) => {
//   const material = isId(req.params.id) ? await TrainingMaterial.findById(req.params.id) : null;
//   if (!material) return next(new AppError("Material not found.", 404));
//   await destroyFiles(material.files);
//   await material.deleteOne();
//   res.json({ success: true, message: "Material deleted." });
// });

// export const myMaterials = asyncHandler(async (req, res) => {
//   const materials = await TrainingMaterial.find(audience(req.trainingApplications))
//     .populate("batch", "name")
//     .sort({ createdAt: -1 });
//   res.json({ success: true, materials });
// });

// // ─────────────────────────────────────────────────────────────────────────────
// // DOUBTS
// // ─────────────────────────────────────────────────────────────────────────────

// const pushMessage = (doubt, userId, role, text) => {
//   doubt.messages.push({ sender: userId, senderRole: role, text });
//   doubt.lastMessageAt = new Date();
// };

// export const askDoubt = asyncHandler(async (req, res, next) => {
//   const { subject, message } = req.body;
//   if (!subject?.trim() || !message?.trim()) return next(new AppError("Subject and message are required.", 400));
//   const app = req.trainingApplications[0];
//   const doubt = await TrainingDoubt.create({
//     trainee: req.user._id,
//     domain: app.domain,
//     batch: app.batch || null,
//     subject,
//     messages: [{ sender: req.user._id, senderRole: "trainee", text: message }],
//     lastMessageAt: new Date(),
//   });
//   res.status(201).json({ success: true, doubt });
// });

// export const myDoubts = asyncHandler(async (req, res) => {
//   const doubts = await TrainingDoubt.find({ trainee: req.user._id }).sort({ lastMessageAt: -1 });
//   res.json({ success: true, doubts });
// });

// export const replyMyDoubt = asyncHandler(async (req, res, next) => {
//   const text = req.body.text?.trim();
//   if (!text) return next(new AppError("Write a message first.", 400));
//   const doubt = isId(req.params.id)
//     ? await TrainingDoubt.findOne({ _id: req.params.id, trainee: req.user._id })
//     : null;
//   if (!doubt) return next(new AppError("Doubt not found.", 404));
//   pushMessage(doubt, req.user._id, "trainee", text);
//   doubt.status = "open"; // replying reopens a resolved doubt
//   doubt.resolvedAt = undefined;
//   await doubt.save();
//   res.json({ success: true, doubt });
// });

// export const adminListDoubts = asyncHandler(async (req, res) => {
//   const { status, batch } = req.query;
//   const q = {};
//   if (["open", "answered", "resolved"].includes(status)) q.status = status;
//   if (isId(batch)) q.batch = batch;
//   const [doubts, grouped] = await Promise.all([
//     TrainingDoubt.find(q)
//       .populate("trainee", "name email avatar")
//       .populate("batch", "name")
//       .sort({ lastMessageAt: -1 })
//       .limit(200),
//     TrainingDoubt.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
//   ]);
//   const counts = { open: 0, answered: 0, resolved: 0 };
//   grouped.forEach((g) => (counts[g._id] = g.n));
//   res.json({ success: true, doubts, counts });
// });

// export const adminReplyDoubt = asyncHandler(async (req, res, next) => {
//   const text = req.body.text?.trim();
//   if (!text) return next(new AppError("Write a message first.", 400));
//   const doubt = isId(req.params.id) ? await TrainingDoubt.findById(req.params.id) : null;
//   if (!doubt) return next(new AppError("Doubt not found.", 404));
//   pushMessage(doubt, req.user._id, "admin", text);
//   doubt.status = "answered";
//   await doubt.save();
//   await doubt.populate([{ path: "trainee", select: "name email avatar" }, { path: "batch", select: "name" }]);
//   res.json({ success: true, doubt });
// });

// export const adminResolveDoubt = asyncHandler(async (req, res, next) => {
//   const doubt = isId(req.params.id) ? await TrainingDoubt.findById(req.params.id) : null;
//   if (!doubt) return next(new AppError("Doubt not found.", 404));
//   doubt.status = "resolved";
//   doubt.resolvedAt = new Date();
//   await doubt.save();
//   await doubt.populate([{ path: "trainee", select: "name email avatar" }, { path: "batch", select: "name" }]);
//   res.json({ success: true, doubt });
// });

// // ─────────────────────────────────────────────────────────────────────────────
// // ATTENDANCE (trainee)
// // ─────────────────────────────────────────────────────────────────────────────

// // The attendance model comes from the live class feature. It is looked up by
// // name so this file never breaks server start-up if the file name differs.
// // Assumed fields: liveClass, user, status (present | late | absent),
// // totalDurationSeconds. Adjust the query below if yours differ.
// export const myAttendance = asyncHandler(async (req, res) => {
//   const LiveClass = mongoose.model("LiveClass");
//   const classes = await LiveClass.find({
//     ...audience(req.trainingApplications),
//     status: { $in: ["completed", "live"] },
//   })
//     .sort({ scheduledDate: -1 })
//     .select("title scheduledDate scheduledStartTime scheduledEndTime status")
//     .lean();

//   const modelName = mongoose.modelNames().find((n) => /attendance/i.test(n));
//   let records = [];
//   if (modelName && classes.length) {
//     records = await mongoose
//       .model(modelName)
//       .find({ liveClass: { $in: classes.map((c) => c._id) }, user: req.user._id })
//       .lean();
//   }
//   const byClass = Object.fromEntries(records.map((r) => [String(r.liveClass), r]));

//   const rows = classes.map((c) => {
//     const r = byClass[String(c._id)];
//     return {
//       _id: c._id,
//       title: c.title,
//       scheduledDate: c.scheduledDate,
//       scheduledStartTime: c.scheduledStartTime,
//       scheduledEndTime: c.scheduledEndTime,
//       classStatus: c.status,
//       status: r?.status || (c.status === "completed" ? "absent" : "pending"),
//       durationSeconds: r?.totalDurationSeconds || 0,
//     };
//   });

//   const done = rows.filter((r) => r.classStatus === "completed");
//   const present = done.filter((r) => r.status === "present").length;
//   const late = done.filter((r) => r.status === "late").length;
//   const absent = done.filter((r) => r.status === "absent").length;
//   res.json({
//     success: true,
//     summary: {
//       total: done.length,
//       present,
//       late,
//       absent,
//       percent: done.length ? Math.round(((present + late) / done.length) * 100) : null,
//     },
//     records: rows,
//   });
// });

// // ─────────────────────────────────────────────────────────────────────────────
// // QUIZZES
// // ─────────────────────────────────────────────────────────────────────────────

// const validateQuestions = (questions) => {
//   if (!Array.isArray(questions) || !questions.length) throw new AppError("At least one question is required.", 400);
//   for (const q of questions) {
//     if (!q.questionText?.trim()) throw new AppError("Each question needs text.", 400);
//     if (q.questionType !== "short_answer" && !q.options?.some((o) => o.isCorrect)) {
//       throw new AppError(`Question "${q.questionText}" needs at least one correct option.`, 400);
//     }
//     if (q.questionType === "short_answer" && !q.correctAnswers?.length) {
//       throw new AppError(`Question "${q.questionText}" needs at least one accepted answer.`, 400);
//     }
//   }
// };

// const QUIZ_FIELDS = ["title", "description", "timeLimit", "passMark", "maxAttempts", "shuffleQuestions", "showAnswersAfter", "dueDate", "isPublished"];

// export const adminCreateQuiz = asyncHandler(async (req, res) => {
//   const b = req.body;
//   if (!b.title?.trim()) throw new AppError("Quiz title is required.", 400);
//   validateQuestions(b.questions);
//   const aud = await resolveAudience(b.domain, b.batch);
//   const data = { ...aud, createdBy: req.user._id, questions: b.questions.map((q, i) => ({ ...q, order: i })) };
//   QUIZ_FIELDS.forEach((f) => { if (b[f] !== undefined && b[f] !== "") data[f] = b[f]; });
//   const quiz = await TrainingQuiz.create(data);
//   res.status(201).json({ success: true, quiz });
// });

// export const adminListQuizzes = asyncHandler(async (req, res) => {
//   const [quizzes, stats] = await Promise.all([
//     TrainingQuiz.find().populate("batch", "name").sort({ createdAt: -1 }).lean(),
//     TrainingQuizAttempt.aggregate([
//       { $match: { status: "graded" } },
//       { $group: { _id: "$quiz", attempts: { $sum: 1 }, avg: { $avg: "$scorePercent" } } },
//     ]),
//   ]);
//   const by = Object.fromEntries(stats.map((s) => [String(s._id), s]));
//   res.json({
//     success: true,
//     quizzes: quizzes.map((q) => ({
//       ...q,
//       questionCount: q.questions.length,
//       questions: undefined,
//       attempts: by[String(q._id)]?.attempts || 0,
//       avgScore: by[String(q._id)] ? Math.round(by[String(q._id)].avg) : null,
//     })),
//   });
// });

// export const adminGetQuiz = asyncHandler(async (req, res, next) => {
//   const quiz = isId(req.params.id) ? await TrainingQuiz.findById(req.params.id) : null;
//   if (!quiz) return next(new AppError("Quiz not found.", 404));
//   res.json({ success: true, quiz });
// });

// export const adminUpdateQuiz = asyncHandler(async (req, res, next) => {
//   const quiz = isId(req.params.id) ? await TrainingQuiz.findById(req.params.id) : null;
//   if (!quiz) return next(new AppError("Quiz not found.", 404));
//   QUIZ_FIELDS.forEach((f) => { if (req.body[f] !== undefined) quiz[f] = req.body[f] === "" ? undefined : req.body[f]; });
//   if (req.body.questions) {
//     validateQuestions(req.body.questions);
//     quiz.questions = req.body.questions.map((q, i) => ({ ...q, order: i }));
//   }
//   await quiz.save();
//   res.json({ success: true, quiz });
// });

// export const adminDeleteQuiz = asyncHandler(async (req, res, next) => {
//   const quiz = isId(req.params.id) ? await TrainingQuiz.findById(req.params.id) : null;
//   if (!quiz) return next(new AppError("Quiz not found.", 404));
//   await TrainingQuizAttempt.deleteMany({ quiz: quiz._id });
//   await quiz.deleteOne();
//   res.json({ success: true, message: "Quiz deleted." });
// });

// export const adminQuizAttempts = asyncHandler(async (req, res, next) => {
//   const quiz = isId(req.params.id) ? await TrainingQuiz.findById(req.params.id).select("title passMark") : null;
//   if (!quiz) return next(new AppError("Quiz not found.", 404));
//   const attempts = await TrainingQuizAttempt.find({ quiz: quiz._id, status: "graded" })
//     .select("-answers")
//     .populate("student", "name email")
//     .sort({ createdAt: -1 });
//   res.json({ success: true, quiz, attempts });
// });

// // ─── Trainee quizzes ─────────────────────────────────────────────────────────

// const gradeAttempt = (quiz, submitted = []) => {
//   let totalPoints = 0;
//   let earnedPoints = 0;

//   const gradedAnswers = quiz.questions.map((question) => {
//     totalPoints += question.points;
//     const sub = submitted.find((a) => String(a.questionId) === String(question._id));
//     if (!sub) {
//       return { questionId: question._id, selectedOptions: [], textAnswer: "", isCorrect: false, pointsEarned: 0 };
//     }

//     let isCorrect = false;
//     if (question.questionType === "mcq") {
//       const correct = question.options.filter((o) => o.isCorrect).map((o) => String(o._id)).sort();
//       const chosen = (sub.selectedOptions || []).map(String).sort();
//       isCorrect = correct.length === chosen.length && correct.every((id, i) => id === chosen[i]);
//     } else if (question.questionType === "true_false") {
//       const correctId = question.options.find((o) => o.isCorrect)?._id;
//       isCorrect = !!correctId && String(correctId) === String(sub.selectedOptions?.[0]);
//     } else {
//       const typed = sub.textAnswer?.toLowerCase().trim();
//       isCorrect = !!typed && question.correctAnswers.some((a) => a.toLowerCase().trim() === typed);
//     }

//     const pts = isCorrect ? question.points : 0;
//     earnedPoints += pts;
//     return {
//       questionId: question._id,
//       selectedOptions: sub.selectedOptions || [],
//       textAnswer: sub.textAnswer || "",
//       isCorrect,
//       pointsEarned: pts,
//     };
//   });

//   const scorePercent = totalPoints ? Math.round((earnedPoints / totalPoints) * 100) : 0;
//   return { gradedAnswers, totalPoints, earnedPoints, scorePercent };
// };

// const safeQuestions = (quiz) => {
//   const list = quiz.questions.map((q) => ({
//     _id: q._id,
//     questionText: q.questionText,
//     questionType: q.questionType,
//     options: q.options.map((o) => ({ _id: o._id, text: o.text })),
//     points: q.points,
//     order: q.order,
//   }));
//   return quiz.shuffleQuestions ? list.sort(() => Math.random() - 0.5) : list;
// };

// export const myQuizzes = asyncHandler(async (req, res) => {
//   const quizzes = await TrainingQuiz.find({ ...audience(req.trainingApplications), isPublished: true })
//     .populate("batch", "name")
//     .sort({ createdAt: -1 })
//     .lean();
//   const attempts = await TrainingQuizAttempt.find({
//     student: req.user._id,
//     quiz: { $in: quizzes.map((q) => q._id) },
//   })
//     .select("-answers")
//     .sort({ createdAt: -1 })
//     .lean();

//   const by = {};
//   attempts.forEach((a) => (by[a.quiz] = [...(by[a.quiz] || []), a]));

//   res.json({
//     success: true,
//     quizzes: quizzes.map((q) => {
//       const mine = by[q._id] || [];
//       const graded = mine.filter((a) => a.status === "graded");
//       return {
//         _id: q._id,
//         title: q.title,
//         description: q.description,
//         batch: q.batch,
//         timeLimit: q.timeLimit,
//         passMark: q.passMark,
//         maxAttempts: q.maxAttempts,
//         dueDate: q.dueDate,
//         questionCount: q.questions.length,
//         totalPoints: q.questions.reduce((s, x) => s + x.points, 0),
//         attemptsUsed: graded.length,
//         bestScore: graded.length ? Math.max(...graded.map((a) => a.scorePercent)) : null,
//         passed: graded.some((a) => a.passed),
//         inProgress: mine.some((a) => a.status === "in_progress"),
//         attempts: graded.map((a) => ({
//           _id: a._id,
//           attemptNumber: a.attemptNumber,
//           scorePercent: a.scorePercent,
//           earnedPoints: a.earnedPoints,
//           totalPoints: a.totalPoints,
//           passed: a.passed,
//           submittedAt: a.submittedAt,
//           timeTakenSeconds: a.timeTakenSeconds,
//         })),
//       };
//     }),
//   });
// });

// export const startQuiz = asyncHandler(async (req, res, next) => {
//   const quiz = await loadForTrainee(TrainingQuiz, req);
//   if (!quiz.isPublished) return next(new AppError("This quiz is not available.", 404));

//   const existing = await TrainingQuizAttempt.findOne({ quiz: quiz._id, student: req.user._id, status: "in_progress" });
//   if (existing) {
//     return res.json({ success: true, resumed: true, attempt: existing, questions: safeQuestions(quiz), timeLimit: quiz.timeLimit });
//   }

//   const used = await TrainingQuizAttempt.countDocuments({ quiz: quiz._id, student: req.user._id, status: "graded" });
//   if (quiz.maxAttempts > 0 && used >= quiz.maxAttempts) {
//     return next(new AppError(`Maximum attempts (${quiz.maxAttempts}) reached.`, 400));
//   }

//   const attempt = await TrainingQuizAttempt.create({
//     quiz: quiz._id,
//     student: req.user._id,
//     attemptNumber: used + 1,
//     startedAt: new Date(),
//   });
//   res.status(201).json({ success: true, attempt, questions: safeQuestions(quiz), timeLimit: quiz.timeLimit });
// });

// export const submitQuiz = asyncHandler(async (req, res, next) => {
//   const quiz = await loadForTrainee(TrainingQuiz, req);
//   const { attemptId, answers, timeTakenSeconds } = req.body;
//   const attempt = isId(attemptId)
//     ? await TrainingQuizAttempt.findOne({ _id: attemptId, quiz: quiz._id, student: req.user._id, status: "in_progress" })
//     : null;
//   if (!attempt) return next(new AppError("Active attempt not found.", 404));

//   const { gradedAnswers, totalPoints, earnedPoints, scorePercent } = gradeAttempt(quiz, answers || []);
//   const passed = scorePercent >= quiz.passMark;

//   attempt.answers = gradedAnswers;
//   attempt.totalPoints = totalPoints;
//   attempt.earnedPoints = earnedPoints;
//   attempt.scorePercent = scorePercent;
//   attempt.passed = passed;
//   attempt.submittedAt = new Date();
//   attempt.timeTakenSeconds = Number(timeTakenSeconds) || 0;
//   attempt.status = "graded";
//   await attempt.save();

//   const showAnswers =
//     quiz.showAnswersAfter === "immediately" || (quiz.showAnswersAfter === "after_pass" && passed);

//   const questions = showAnswers
//     ? quiz.questions.map((q) => ({
//         _id: q._id,
//         questionText: q.questionText,
//         questionType: q.questionType,
//         options: q.options,
//         correctAnswers: q.correctAnswers,
//         explanation: q.explanation,
//         points: q.points,
//         studentAnswer: gradedAnswers.find((a) => String(a.questionId) === String(q._id)),
//       }))
//     : null;

//   res.json({
//     success: true,
//     result: {
//       attemptId: attempt._id,
//       scorePercent,
//       earnedPoints,
//       totalPoints,
//       passed,
//       passMark: quiz.passMark,
//       attemptNumber: attempt.attemptNumber,
//       timeTakenSeconds: attempt.timeTakenSeconds,
//     },
//     questions,
//   });
// });

// // ─────────────────────────────────────────────────────────────────────────────
// // ASSIGNMENTS
// // ─────────────────────────────────────────────────────────────────────────────

// const ASSIGNMENT_FIELDS = ["title", "description", "maxMarks", "dueDate"];

// export const adminCreateAssignment = asyncHandler(async (req, res) => {
//   const b = req.body;
//   if (!b.title?.trim() || !b.description?.trim()) throw new AppError("Title and instructions are required.", 400);
//   const aud = await resolveAudience(b.domain, b.batch);
//   const assignment = await TrainingAssignment.create({
//     title: b.title,
//     description: b.description,
//     ...aud,
//     maxMarks: Number(b.maxMarks) || 100,
//     dueDate: b.dueDate || null,
//     allowLateSubmission: b.allowLateSubmission !== "false",
//     allowedFileTypes: parseList(b.allowedFileTypes, DEFAULT_FILE_TYPES),
//     attachments: mapFiles(req.files),
//     createdBy: req.user._id,
//   });
//   res.status(201).json({ success: true, assignment });
// });

// export const adminListAssignments = asyncHandler(async (req, res) => {
//   const list = await TrainingAssignment.find().populate("batch", "name").sort({ createdAt: -1 }).lean();
//   res.json({
//     success: true,
//     assignments: list.map((a) => ({
//       ...a,
//       submissions: undefined,
//       submissionCount: a.submissions.length,
//       gradedCount: a.submissions.filter((s) => s.status === "graded").length,
//     })),
//   });
// });

// export const adminUpdateAssignment = asyncHandler(async (req, res, next) => {
//   const a = isId(req.params.id) ? await TrainingAssignment.findById(req.params.id) : null;
//   if (!a) return next(new AppError("Assignment not found.", 404));
//   ASSIGNMENT_FIELDS.forEach((f) => { if (req.body[f] !== undefined) a[f] = req.body[f] === "" ? null : req.body[f]; });
//   if (req.body.allowLateSubmission !== undefined) a.allowLateSubmission = req.body.allowLateSubmission !== "false";
//   if (req.body.allowedFileTypes) a.allowedFileTypes = parseList(req.body.allowedFileTypes, DEFAULT_FILE_TYPES);
//   if (req.files?.length) a.attachments.push(...mapFiles(req.files));
//   await a.save();
//   res.json({ success: true, assignment: a });
// });

// export const adminDeleteAssignment = asyncHandler(async (req, res, next) => {
//   const a = isId(req.params.id) ? await TrainingAssignment.findById(req.params.id) : null;
//   if (!a) return next(new AppError("Assignment not found.", 404));
//   await destroyFiles([...a.attachments, ...a.submissions.flatMap((s) => s.files)]);
//   await a.deleteOne();
//   res.json({ success: true, message: "Assignment deleted." });
// });

// export const adminSubmissions = asyncHandler(async (req, res, next) => {
//   const a = isId(req.params.id)
//     ? await TrainingAssignment.findById(req.params.id).populate("submissions.student", "name email")
//     : null;
//   if (!a) return next(new AppError("Assignment not found.", 404));
//   res.json({
//     success: true,
//     assignment: { _id: a._id, title: a.title, maxMarks: a.maxMarks, dueDate: a.dueDate },
//     submissions: a.submissions,
//   });
// });

// export const adminGradeSubmission = asyncHandler(async (req, res, next) => {
//   const a = isId(req.params.id) ? await TrainingAssignment.findById(req.params.id) : null;
//   if (!a) return next(new AppError("Assignment not found.", 404));
//   const sub = a.submissions.id(req.params.sid);
//   if (!sub) return next(new AppError("Submission not found.", 404));

//   const { grade, feedback, requestResubmit } = req.body;
//   if (requestResubmit) {
//     sub.status = "resubmit_requested";
//     sub.feedback = feedback || "Please resubmit with corrections.";
//   } else {
//     const g = Number(grade);
//     if (grade === undefined || grade === "" || Number.isNaN(g)) return next(new AppError("Grade is required.", 400));
//     if (g < 0 || g > a.maxMarks) return next(new AppError(`Grade must be between 0 and ${a.maxMarks}.`, 400));
//     sub.grade = g;
//     sub.feedback = feedback || "";
//     sub.status = "graded";
//     sub.gradedBy = req.user._id;
//     sub.gradedAt = new Date();
//   }
//   await a.save();
//   res.json({ success: true, submission: sub });
// });

// // ─── Trainee assignments ─────────────────────────────────────────────────────

// const mineOf = (a, userId) => a.submissions.find((s) => String(s.student) === String(userId)) || null;

// const traineeView = (a, userId) => ({
//   _id: a._id,
//   title: a.title,
//   description: a.description,
//   batch: a.batch,
//   maxMarks: a.maxMarks,
//   dueDate: a.dueDate,
//   allowLateSubmission: a.allowLateSubmission,
//   allowedFileTypes: a.allowedFileTypes,
//   attachments: a.attachments,
//   mySubmission: mineOf(a, userId),
// });

// export const myAssignments = asyncHandler(async (req, res) => {
//   const list = await TrainingAssignment.find(audience(req.trainingApplications))
//     .populate("batch", "name")
//     .sort({ createdAt: -1 })
//     .lean();
//   res.json({ success: true, assignments: list.map((a) => traineeView(a, req.user._id)) });
// });

// export const submitMyAssignment = asyncHandler(async (req, res, next) => {
//   const a = await loadForTrainee(TrainingAssignment, req);
//   const overdue = a.dueDate && new Date() > new Date(a.dueDate);
//   if (overdue && !a.allowLateSubmission) return next(new AppError("The deadline for this assignment has passed.", 400));

//   const textAnswer = req.body.textAnswer || "";
//   const files = mapFiles(req.files);
//   if (!files.length && !textAnswer.trim()) return next(new AppError("Attach a file or write an answer.", 400));

//   const existing = a.submissions.find((s) => String(s.student) === String(req.user._id));
//   if (existing) {
//     await destroyFiles(existing.files);
//     existing.files = files;
//     existing.textAnswer = textAnswer;
//     existing.status = "submitted";
//     existing.grade = null;
//     existing.feedback = "";
//     existing.gradedAt = undefined;
//     existing.submittedAt = new Date();
//     existing.isLate = !!overdue;
//   } else {
//     a.submissions.push({
//       student: req.user._id, files, textAnswer, status: "submitted", submittedAt: new Date(), isLate: !!overdue,
//     });
//   }
//   await a.save();
//   res.json({
//     success: true,
//     message: existing ? "Assignment resubmitted." : "Assignment submitted.",
//     submission: mineOf(a, req.user._id),
//   });
// });
import mongoose from "mongoose";
import Application, { DOMAINS } from "../models/IndustrialTrainingApplication.model.js";
import TrainingBatch from "../models/TrainingBatch.model.js";
import TrainingMaterial from "../models/TrainingMaterial.model.js";
import TrainingDoubt from "../models/TrainingDoubt.model.js";
import TrainingQuiz, { TrainingQuizAttempt } from "../models/TrainingQuiz.model.js";
import TrainingAssignment from "../models/TrainingAssignment.model.js";
import { asyncHandler, AppError } from "../middleware/error.middleware.js";
import { cloudinary } from "../config/cloudinary.js";
import TrainingSubmission from "../models/TrainingSubmission.model.js";

const isId = (v) => mongoose.isValidObjectId(v);

// Statuses that can be placed in a new batch.
const ELIGIBLE = ["PAID", "CREDENTIALS_SENT", "ACTIVE"];
// Statuses that can already sit in a batch (completed trainees stay visible so a batch can be emptied and deleted).
const BATCHABLE = [...ELIGIBLE, "COMPLETED"];

// ─── Helpers ─────────────────────────────────────────────────────────────────

// Content a trainee may see: same domain, and either no batch (whole domain) or their own batch.
const audience = (apps) => {
  if (!apps?.length) return { _id: null }; // matches nothing; an empty $or would make Mongo throw
  return { $or: apps.map((a) => ({ domain: a.domain, batch: { $in: [null, a.batch || null] } })) };
};

const inAudience = (apps, doc) =>
  apps.some((a) => a.domain === doc.domain && (!doc.batch || String(doc.batch) === String(a.batch)));

const loadForTrainee = async (Model, req) => {
  if (!isId(req.params.id)) throw new AppError("Not found.", 404);
  const doc = await Model.findById(req.params.id);
  if (!doc || !inAudience(req.trainingApplications, doc)) throw new AppError("Not found.", 404);
  return doc;
};

const resolveAudience = async (domain, batch) => {
  if (!DOMAINS.includes(domain)) throw new AppError("Select a training domain.", 400);
  if (!batch || batch === "all") return { domain, batch: null };
  if (!isId(batch)) throw new AppError("Invalid batch.", 400);
  const b = await TrainingBatch.findById(batch).select("domain");
  if (!b || b.domain !== domain) throw new AppError("The selected batch does not belong to this domain.", 400);
  return { domain, batch: b._id };
};

// multer-storage-cloudinary: file.path = url, file.filename = public_id, file.size = bytes.
const resourceTypeOf = (url = "") => (url.match(/\/(image|video|raw)\/upload\//) || [])[1] || "raw";

const mapFiles = (files = []) =>
  files.map((f) => ({
    title: f.originalname,
    public_id: f.filename || f.public_id,
    url: f.path,
    resourceType: resourceTypeOf(f.path),
    fileType: f.originalname.includes(".") ? f.originalname.split(".").pop().toLowerCase() : "",
    fileSize: f.size,
  }));

const destroyFiles = (files = []) =>
  Promise.allSettled(
    files
      .filter((f) => f.public_id)
      .map((f) => cloudinary.uploader.destroy(f.public_id, { resource_type: f.resourceType || "raw" }))
  );

// If a handler fails after multer already uploaded files, remove them from Cloudinary.
const withUploadCleanup = (fn) =>
  asyncHandler(async (req, res, next) => {
    try {
      await fn(req, res, next);
    } catch (e) {
      await destroyFiles(mapFiles(req.files));
      throw e;
    }
  });

const parseList = (value, fallback) => {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(parsed) && parsed.length ? parsed : fallback;
  } catch {
    return fallback;
  }
};

// "2026-12-05" from a date input means the END of that day in IST, not midnight UTC.
const parseDue = (v) => {
  if (!v) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(`${v}T23:59:59.999+05:30`);
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const DEFAULT_FILE_TYPES = ["pdf", "doc", "docx", "zip", "png", "jpg", "jpeg"];

// ─────────────────────────────────────────────────────────────────────────────
// BATCHES (admin)
// ─────────────────────────────────────────────────────────────────────────────

export const listBatches = asyncHandler(async (req, res) => {
  const [batches, counts] = await Promise.all([
    TrainingBatch.find().sort({ createdAt: -1 }).lean(),
    Application.aggregate([
      { $match: { batch: { $ne: null }, status: { $in: BATCHABLE } } },
      { $group: { _id: "$batch", n: { $sum: 1 } } },
    ]),
  ]);
  const by = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
  res.json({
    success: true,
    domains: DOMAINS,
    batches: batches.map((b) => ({ ...b, traineeCount: by[String(b._id)] || 0 })),
  });
});

export const createBatch = asyncHandler(async (req, res, next) => {
  const { name, domain, description, startDate } = req.body;
  if (!name?.trim()) return next(new AppError("Batch name is required.", 400));
  if (!DOMAINS.includes(domain)) return next(new AppError("Select a training domain.", 400));
  try {
    const batch = await TrainingBatch.create({
      name: name.trim(), domain, description, startDate: startDate || undefined, createdBy: req.user._id,
    });
    res.status(201).json({ success: true, batch });
  } catch (e) {
    if (e.code === 11000) return next(new AppError("A batch with this name already exists in this domain.", 409));
    throw e;
  }
});

export const updateBatch = asyncHandler(async (req, res, next) => {
  const batch = isId(req.params.id) ? await TrainingBatch.findById(req.params.id) : null;
  if (!batch) return next(new AppError("Batch not found.", 404));
  if (req.body.name !== undefined && !String(req.body.name).trim()) {
    return next(new AppError("Batch name is required.", 400));
  }
  ["name", "description", "startDate"].forEach((f) => {
    if (req.body[f] !== undefined) {
      const v = typeof req.body[f] === "string" ? req.body[f].trim() : req.body[f];
      batch[f] = v || (f === "startDate" ? undefined : "");
    }
  });
  try {
    await batch.save();
  } catch (e) {
    if (e.code === 11000) return next(new AppError("A batch with this name already exists in this domain.", 409));
    throw e;
  }
  res.json({ success: true, batch });
});

export const deleteBatch = asyncHandler(async (req, res, next) => {
  const batch = isId(req.params.id) ? await TrainingBatch.findById(req.params.id) : null;
  if (!batch) return next(new AppError("Batch not found.", 404));

  const trainees = await Application.countDocuments({ batch: batch._id });
  if (trainees > 0) return next(new AppError("Move or remove the trainees in this batch before deleting it.", 409));

  // Content aimed at a deleted batch would become invisible to everyone, so block it.
  const [m, q, a] = await Promise.all([
    TrainingMaterial.countDocuments({ batch: batch._id }),
    TrainingQuiz.countDocuments({ batch: batch._id }),
    TrainingAssignment.countDocuments({ batch: batch._id }),
  ]);
  if (m + q + a > 0) {
    return next(new AppError("Delete the study material, quizzes and assignments sent to this batch first.", 409));
  }

  await batch.deleteOne();
  res.json({ success: true, message: "Batch deleted." });
});

// ?domain=  ?batch=none | <batchId>  ?search=
export const listTrainees = asyncHandler(async (req, res) => {
  const { domain, batch, search } = req.query;
  // The "available to add" pool only has people who can be added; batch members include completed trainees.
  const q = { status: { $in: batch === "none" ? ELIGIBLE : BATCHABLE }, "payment.status": "paid" };
  if (DOMAINS.includes(domain)) q.domain = domain;
  if (batch === "none") q.batch = null;
  else if (isId(batch)) q.batch = batch;
  if (search) {
    const rx = { $regex: String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
    q.$or = [{ name: rx }, { email: rx }];
  }
  const trainees = await Application.find(q)
    .select("name email phone domain duration status batch")
    .populate("batch", "name")
    .sort({ name: 1 })
    .limit(500);
  res.json({ success: true, trainees });
});

export const assignTrainees = asyncHandler(async (req, res, next) => {
  const batch = isId(req.params.id) ? await TrainingBatch.findById(req.params.id) : null;
  if (!batch) return next(new AppError("Batch not found.", 404));
  const ids = (req.body.applicationIds || []).filter(isId);
  if (!ids.length) return next(new AppError("Select at least one trainee.", 400));

  const apps = await Application.find({ _id: { $in: ids }, status: { $in: ELIGIBLE } }).select("domain");
  if (!apps.length) return next(new AppError("None of the selected trainees can be added to a batch.", 400));
  if (apps.some((a) => a.domain !== batch.domain)) {
    return next(new AppError(`Only ${batch.domain} trainees can join this batch.`, 400));
  }
  await Application.updateMany({ _id: { $in: apps.map((a) => a._id) } }, { $set: { batch: batch._id } });
  res.json({ success: true, message: `${apps.length} trainee${apps.length !== 1 ? "s" : ""} added.` });
});

export const unassignTrainees = asyncHandler(async (req, res, next) => {
  if (!isId(req.params.id)) return next(new AppError("Batch not found.", 404));
  const ids = (req.body.applicationIds || []).filter(isId);
  if (!ids.length) return next(new AppError("Select at least one trainee.", 400));
  await Application.updateMany({ _id: { $in: ids }, batch: req.params.id }, { $set: { batch: null } });
  res.json({ success: true, message: "Removed from batch." });
});

// ─────────────────────────────────────────────────────────────────────────────
// STUDY MATERIAL
// ─────────────────────────────────────────────────────────────────────────────

export const adminCreateMaterial = withUploadCleanup(async (req, res) => {
  const { title, description, domain, batch } = req.body;
  if (!title?.trim()) throw new AppError("Title is required.", 400);
  const aud = await resolveAudience(domain, batch);
  const links = parseList(req.body.links, [])
    .filter((l) => /^https?:\/\//i.test(l?.url?.trim() || ""))
    .map((l) => ({ title: (l.title || "").trim(), url: l.url.trim() }));
  const files = mapFiles(req.files);
  if (!files.length && !links.length) throw new AppError("Add at least one file or link.", 400);

  const material = await TrainingMaterial.create({
    title, description, ...aud, files, links, createdBy: req.user._id,
  });
  res.status(201).json({ success: true, material });
});

export const adminListMaterials = asyncHandler(async (req, res) => {
  const q = {};
  if (DOMAINS.includes(req.query.domain)) q.domain = req.query.domain;
  const materials = await TrainingMaterial.find(q).populate("batch", "name").sort({ createdAt: -1 });
  res.json({ success: true, materials });
});

export const adminDeleteMaterial = asyncHandler(async (req, res, next) => {
  const material = isId(req.params.id) ? await TrainingMaterial.findById(req.params.id) : null;
  if (!material) return next(new AppError("Material not found.", 404));
  await destroyFiles(material.files);
  await material.deleteOne();
  res.json({ success: true, message: "Material deleted." });
});

export const myMaterials = asyncHandler(async (req, res) => {
  const materials = await TrainingMaterial.find(audience(req.trainingApplications))
    .populate("batch", "name")
    .sort({ createdAt: -1 });
  res.json({ success: true, materials });
});

// ─────────────────────────────────────────────────────────────────────────────
// DOUBTS
// ─────────────────────────────────────────────────────────────────────────────

const pushMessage = (doubt, userId, role, text) => {
  doubt.messages.push({ sender: userId, senderRole: role, text });
  doubt.lastMessageAt = new Date();
};

export const askDoubt = asyncHandler(async (req, res, next) => {
  const subject = String(req.body.subject || "").trim();
  const message = String(req.body.message || "").trim();
  if (!subject || !message) return next(new AppError("Subject and message are required.", 400));
  const app = req.trainingApplications[0];
  const doubt = await TrainingDoubt.create({
    trainee: req.user._id,
    domain: app.domain,
    batch: app.batch || null,
    subject: subject.slice(0, 150),
    messages: [{ sender: req.user._id, senderRole: "trainee", text: message.slice(0, 2000) }],
    lastMessageAt: new Date(),
  });
  res.status(201).json({ success: true, doubt });
});

export const myDoubts = asyncHandler(async (req, res) => {
  const doubts = await TrainingDoubt.find({ trainee: req.user._id }).sort({ lastMessageAt: -1 });
  res.json({ success: true, doubts });
});

export const replyMyDoubt = asyncHandler(async (req, res, next) => {
  const text = String(req.body.text || "").trim().slice(0, 2000);
  if (!text) return next(new AppError("Write a message first.", 400));
  const doubt = isId(req.params.id)
    ? await TrainingDoubt.findOne({ _id: req.params.id, trainee: req.user._id })
    : null;
  if (!doubt) return next(new AppError("Doubt not found.", 404));
  pushMessage(doubt, req.user._id, "trainee", text);
  doubt.status = "open"; // replying reopens a resolved doubt
  doubt.resolvedAt = undefined;
  await doubt.save();
  res.json({ success: true, doubt });
});

export const adminListDoubts = asyncHandler(async (req, res) => {
  const { status, batch } = req.query;
  const q = {};
  if (["open", "answered", "resolved"].includes(status)) q.status = status;
  if (isId(batch)) q.batch = batch;
  const [doubts, grouped] = await Promise.all([
    TrainingDoubt.find(q)
      .populate("trainee", "name email avatar")
      .populate("batch", "name")
      .sort({ lastMessageAt: -1 })
      .limit(200),
    TrainingDoubt.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
  ]);
  const counts = { open: 0, answered: 0, resolved: 0 };
  grouped.forEach((g) => (counts[g._id] = g.n));
  res.json({ success: true, doubts, counts });
});

export const adminReplyDoubt = asyncHandler(async (req, res, next) => {
  const text = String(req.body.text || "").trim().slice(0, 2000);
  if (!text) return next(new AppError("Write a message first.", 400));
  const doubt = isId(req.params.id) ? await TrainingDoubt.findById(req.params.id) : null;
  if (!doubt) return next(new AppError("Doubt not found.", 404));
  pushMessage(doubt, req.user._id, "admin", text);
  doubt.status = "answered";
  doubt.resolvedAt = undefined;
  await doubt.save();
  await doubt.populate([{ path: "trainee", select: "name email avatar" }, { path: "batch", select: "name" }]);
  res.json({ success: true, doubt });
});

export const adminResolveDoubt = asyncHandler(async (req, res, next) => {
  const doubt = isId(req.params.id) ? await TrainingDoubt.findById(req.params.id) : null;
  if (!doubt) return next(new AppError("Doubt not found.", 404));
  doubt.status = "resolved";
  doubt.resolvedAt = new Date();
  await doubt.save();
  await doubt.populate([{ path: "trainee", select: "name email avatar" }, { path: "batch", select: "name" }]);
  res.json({ success: true, doubt });
});

// ─────────────────────────────────────────────────────────────────────────────
// ATTENDANCE (trainee)
// ─────────────────────────────────────────────────────────────────────────────

// Assumes LiveClass has `domain`, `batch`, `status`, `scheduledDate`, `scheduledStartTime`,
// `scheduledEndTime`, and the attendance model has `liveClass`, `user`, `status`, `totalDurationSeconds`.
export const myAttendance = asyncHandler(async (req, res) => {
  const LiveClass = mongoose.models.LiveClass;
  if (!LiveClass) throw new AppError("Attendance is not available right now.", 503);

  const classes = await LiveClass.find({
    ...audience(req.trainingApplications),
    status: { $in: ["completed", "live"] },
  })
    .sort({ scheduledDate: -1 })
    .select("title scheduledDate scheduledStartTime scheduledEndTime status")
    .lean();

  const modelName = mongoose.modelNames().find((n) => /attendance/i.test(n));
  let records = [];
  if (modelName && classes.length) {
    records = await mongoose
      .model(modelName)
      .find({ liveClass: { $in: classes.map((c) => c._id) }, user: req.user._id })
      .lean();
  }
  const byClass = Object.fromEntries(records.map((r) => [String(r.liveClass), r]));

  const rows = classes.map((c) => {
    const r = byClass[String(c._id)];
    return {
      _id: c._id,
      title: c.title,
      scheduledDate: c.scheduledDate,
      scheduledStartTime: c.scheduledStartTime,
      scheduledEndTime: c.scheduledEndTime,
      classStatus: c.status,
      status: r?.status || (c.status === "completed" ? "absent" : "pending"),
      durationSeconds: r?.totalDurationSeconds || 0,
    };
  });

  const done = rows.filter((r) => r.classStatus === "completed");
  const present = done.filter((r) => r.status === "present").length;
  const late = done.filter((r) => r.status === "late").length;
  const absent = done.filter((r) => r.status === "absent").length;
  res.json({
    success: true,
    summary: {
      total: done.length,
      present,
      late,
      absent,
      percent: done.length ? Math.round(((present + late) / done.length) * 100) : null,
    },
    records: rows,
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Paste this over the whole "QUIZZES" section of trainingPortal.controller.js
// (from the QUIZZES banner down to, but not including, the ASSIGNMENTS banner).
// Routes, models and the service file do not change.
//
// If your TrainingQuiz model restricts `showAnswersAfter` with an enum, make sure
// it contains: "immediately", "after_pass", "never".
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// QUIZZES
// ─────────────────────────────────────────────────────────────────────────────

const QUESTION_TYPES = ["mcq", "true_false", "short_answer"];
const ANSWER_MODES = ["immediately", "after_pass", "never"];
const MAX_QUESTIONS = 100;
// Network lag allowance: answers arriving this long after the timer ended still count.
const GRACE_MS = 60 * 1000;

const normText = (s) => String(s ?? "").toLowerCase().replace(/\s+/g, " ").trim();

// Validates and cleans questions; keeps existing _ids so old attempts still match their questions.
const normalizeQuestions = (questions) => {
  if (!Array.isArray(questions) || !questions.length) throw new AppError("At least one question is required.", 400);
  if (questions.length > MAX_QUESTIONS) throw new AppError(`A quiz can have at most ${MAX_QUESTIONS} questions.`, 400);

  return questions.map((q, i) => {
    const text = String(q.questionText || "").trim().slice(0, 1000);
    if (!text) throw new AppError(`Question ${i + 1} needs text.`, 400);
    const type = q.questionType || "mcq";
    if (!QUESTION_TYPES.includes(type)) throw new AppError(`Question ${i + 1} has an invalid type.`, 400);

    const out = {
      ...(q._id && isId(q._id) ? { _id: q._id } : {}),
      questionText: text,
      questionType: type,
      explanation: String(q.explanation || "").trim().slice(0, 1000),
      points: Math.min(100, Math.max(1, Math.round(Number(q.points)) || 1)),
      order: i,
      options: [],
      correctAnswers: [],
    };

    if (type === "short_answer") {
      out.correctAnswers = [...new Set((q.correctAnswers || []).map((a) => String(a).trim().slice(0, 200)).filter(Boolean))];
      if (!out.correctAnswers.length) throw new AppError(`Question ${i + 1} needs at least one accepted answer.`, 400);
    } else {
      out.options = (q.options || [])
        .filter((o) => o?.text?.trim())
        .map((o) => ({
          ...(o._id && isId(o._id) ? { _id: o._id } : {}),
          text: o.text.trim().slice(0, 300),
          isCorrect: !!o.isCorrect,
        }));
      if (out.options.length < 2) throw new AppError(`Question ${i + 1} needs at least two options.`, 400);
      const correct = out.options.filter((o) => o.isCorrect).length;
      if (!correct) throw new AppError(`Question ${i + 1} needs at least one correct option.`, 400);
      if (type === "true_false" && correct !== 1) throw new AppError(`Question ${i + 1} needs exactly one correct answer.`, 400);
    }
    return out;
  });
};

const intIn = (v, lo, hi, label) => {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < lo || n > hi) throw new AppError(`${label} must be between ${lo} and ${hi}.`, 400);
  return n;
};
const asBool = (v) => v === true || v === "true";

// Only fields that were sent are returned, so the same helper serves create and update.
const readQuizSettings = (b) => {
  const has = (k) => b[k] !== undefined && b[k] !== "" && b[k] !== null;
  const out = {};
  if (b.description !== undefined) out.description = String(b.description || "").trim().slice(0, 1000);
  if (has("timeLimit")) out.timeLimit = intIn(b.timeLimit, 0, 300, "Time limit");
  if (has("passMark")) out.passMark = intIn(b.passMark, 0, 100, "Pass mark");
  if (has("maxAttempts")) out.maxAttempts = intIn(b.maxAttempts, 0, 20, "Attempts");
  if (b.shuffleQuestions !== undefined) out.shuffleQuestions = asBool(b.shuffleQuestions);
  if (b.isPublished !== undefined) out.isPublished = asBool(b.isPublished);
  if (has("showAnswersAfter")) {
    if (!ANSWER_MODES.includes(b.showAnswersAfter)) throw new AppError("Choose when answers are shown.", 400);
    out.showAnswersAfter = b.showAnswersAfter;
  }
  return out;
};

export const adminCreateQuiz = asyncHandler(async (req, res) => {
  const b = req.body;
  const title = String(b.title || "").trim();
  if (!title) throw new AppError("Quiz title is required.", 400);
  if (title.length > 150) throw new AppError("Title must be 150 characters or fewer.", 400);
  const questions = normalizeQuestions(b.questions);
  const aud = await resolveAudience(b.domain, b.batch);
  const data = { ...aud, createdBy: req.user._id, title, questions, ...readQuizSettings(b) };
  if (b.dueDate) data.dueDate = parseDue(b.dueDate);
  const quiz = await TrainingQuiz.create(data);
  res.status(201).json({ success: true, quiz });
});

export const adminListQuizzes = asyncHandler(async (req, res) => {
  const [quizzes, stats] = await Promise.all([
    TrainingQuiz.find().populate("batch", "name").sort({ createdAt: -1 }).lean(),
    TrainingQuizAttempt.aggregate([
      { $match: { status: "graded" } },
      {
        $group: {
          _id: "$quiz",
          attempts: { $sum: 1 },
          avg: { $avg: "$scorePercent" },
          passed: { $sum: { $cond: ["$passed", 1, 0] } },
          students: { $addToSet: "$student" },
        },
      },
    ]),
  ]);
  const by = Object.fromEntries(stats.map((s) => [String(s._id), s]));
  res.json({
    success: true,
    quizzes: quizzes.map((q) => {
      const s = by[String(q._id)];
      return {
        ...q,
        questionCount: q.questions.length,
        totalPoints: q.questions.reduce((t, x) => t + (x.points || 1), 0),
        questions: undefined,
        attempts: s?.attempts || 0,
        studentCount: s?.students.length || 0,
        avgScore: s ? Math.round(s.avg) : null,
        passRate: s ? Math.round((s.passed / s.attempts) * 100) : null,
      };
    }),
  });
});

export const adminGetQuiz = asyncHandler(async (req, res, next) => {
  const quiz = isId(req.params.id) ? await TrainingQuiz.findById(req.params.id) : null;
  if (!quiz) return next(new AppError("Quiz not found.", 404));
  res.json({ success: true, quiz });
});

export const adminUpdateQuiz = asyncHandler(async (req, res, next) => {
  const quiz = isId(req.params.id) ? await TrainingQuiz.findById(req.params.id) : null;
  if (!quiz) return next(new AppError("Quiz not found.", 404));

  if (req.body.title !== undefined) {
    const t = String(req.body.title).trim();
    if (!t || t.length > 150) return next(new AppError("Title is required and must be 150 characters or fewer.", 400));
    quiz.title = t;
  }
  Object.assign(quiz, readQuizSettings(req.body));
  if (req.body.dueDate !== undefined) quiz.dueDate = parseDue(req.body.dueDate) || undefined;
  if (req.body.questions) quiz.questions = normalizeQuestions(req.body.questions);
  await quiz.save();
  res.json({ success: true, quiz });
});

export const adminDeleteQuiz = asyncHandler(async (req, res, next) => {
  const quiz = isId(req.params.id) ? await TrainingQuiz.findById(req.params.id) : null;
  if (!quiz) return next(new AppError("Quiz not found.", 404));
  await TrainingQuizAttempt.deleteMany({ quiz: quiz._id });
  await quiz.deleteOne();
  res.json({ success: true, message: "Quiz deleted." });
});

// Attempts plus how often each question was answered correctly (hardest questions are easy to spot).
export const adminQuizAttempts = asyncHandler(async (req, res, next) => {
  const quiz = isId(req.params.id)
    ? await TrainingQuiz.findById(req.params.id).select("title passMark questions.questionText questions.points").lean()
    : null;
  if (!quiz) return next(new AppError("Quiz not found.", 404));

  const [attempts, perQuestion] = await Promise.all([
    TrainingQuizAttempt.find({ quiz: quiz._id, status: "graded" })
      .select("-answers")
      .populate("student", "name email")
      .sort({ createdAt: -1 })
      .lean(),
    TrainingQuizAttempt.aggregate([
      { $match: { quiz: quiz._id, status: "graded" } },
      { $unwind: "$answers" },
      {
        $group: {
          _id: "$answers.questionId",
          answered: { $sum: 1 },
          correct: { $sum: { $cond: ["$answers.isCorrect", 1, 0] } },
        },
      },
    ]),
  ]);

  const by = Object.fromEntries(perQuestion.map((s) => [String(s._id), s]));
  const questionStats = quiz.questions.map((q, i) => {
    const s = by[String(q._id)];
    return {
      _id: q._id,
      number: i + 1,
      questionText: q.questionText,
      points: q.points,
      answered: s?.answered || 0,
      correctRate: s ? Math.round((s.correct / s.answered) * 100) : null,
    };
  });

  res.json({
    success: true,
    quiz: { _id: quiz._id, title: quiz.title, passMark: quiz.passMark },
    attempts,
    questionStats,
  });
});

// ─── Trainee quizzes ─────────────────────────────────────────────────────────

const gradeAttempt = (quiz, submitted = []) => {
  const list = Array.isArray(submitted) ? submitted : [];
  let totalPoints = 0;
  let earnedPoints = 0;

  const gradedAnswers = quiz.questions.map((question) => {
    totalPoints += question.points;
    const sub = list.find((a) => String(a.questionId) === String(question._id));
    if (!sub) {
      return { questionId: question._id, selectedOptions: [], textAnswer: "", isCorrect: false, pointsEarned: 0 };
    }

    // Only keep option ids that really belong to this question.
    const validIds = new Set(question.options.map((o) => String(o._id)));
    const chosen = (Array.isArray(sub.selectedOptions) ? sub.selectedOptions : [])
      .map(String)
      .filter((id) => validIds.has(id));
    const unique = [...new Set(chosen)].sort();

    let isCorrect = false;
    if (question.questionType === "mcq") {
      const correct = question.options.filter((o) => o.isCorrect).map((o) => String(o._id)).sort();
      isCorrect = correct.length === unique.length && correct.every((id, i) => id === unique[i]);
    } else if (question.questionType === "true_false") {
      const correctId = question.options.find((o) => o.isCorrect)?._id;
      isCorrect = !!correctId && unique.length === 1 && String(correctId) === unique[0];
    } else {
      const typed = normText(sub.textAnswer);
      isCorrect = !!typed && question.correctAnswers.some((a) => normText(a) === typed);
    }

    const pts = isCorrect ? question.points : 0;
    earnedPoints += pts;
    return {
      questionId: question._id,
      selectedOptions: unique,
      textAnswer: question.questionType === "short_answer" ? String(sub.textAnswer ?? "").slice(0, 500) : "",
      isCorrect,
      pointsEarned: pts,
    };
  });

  const scorePercent = totalPoints ? Math.round((earnedPoints / totalPoints) * 100) : 0;
  return { gradedAnswers, totalPoints, earnedPoints, scorePercent };
};

// Same attempt always sees the same order, so resuming never reshuffles the questions.
const seededRandom = (seed) => {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
};

const seededShuffle = (arr, seed) => {
  const rnd = seededRandom(String(seed));
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const safeQuestions = (quiz, attemptId) => {
  const list = quiz.questions.map((q) => ({
    _id: q._id,
    questionText: q.questionText,
    questionType: q.questionType,
    options: q.options.map((o) => ({ _id: o._id, text: o.text })),
    points: q.points,
    order: q.order,
  }));
  return quiz.shuffleQuestions ? seededShuffle(list, attemptId) : list;
};

const endsAt = (quiz, attempt) => new Date(attempt.startedAt).getTime() + quiz.timeLimit * 60000;
const secondsLeft = (quiz, attempt, now) =>
  quiz.timeLimit > 0 ? Math.max(0, Math.round((endsAt(quiz, attempt) - now) / 1000)) : null;
const isExpired = (quiz, attempt, now) => quiz.timeLimit > 0 && now > endsAt(quiz, attempt) + GRACE_MS;

// Grades and closes an attempt. The status filter makes it atomic: a double submit
// (two tabs, a retry) can only close the attempt once.
const finishAttempt = async (quiz, attempt, answers, now = Date.now()) => {
  const { gradedAnswers, totalPoints, earnedPoints, scorePercent } = gradeAttempt(quiz, answers);
  const passed = scorePercent >= quiz.passMark;
  const taken = Math.max(0, Math.round((now - new Date(attempt.startedAt).getTime()) / 1000));
  const done = await TrainingQuizAttempt.findOneAndUpdate(
    { _id: attempt._id, status: "in_progress" },
    {
      $set: {
        answers: gradedAnswers,
        totalPoints,
        earnedPoints,
        scorePercent,
        passed,
        submittedAt: new Date(now),
        timeTakenSeconds: quiz.timeLimit > 0 ? Math.min(taken, quiz.timeLimit * 60) : taken,
        status: "graded",
      },
    },
    { new: true }
  );
  return done ? { attempt: done, gradedAnswers, totalPoints, earnedPoints, scorePercent, passed } : null;
};

export const myQuizzes = asyncHandler(async (req, res) => {
  const quizzes = await TrainingQuiz.find({ ...audience(req.trainingApplications), isPublished: true })
    .populate("batch", "name")
    .sort({ createdAt: -1 })
    .lean();
  const attempts = await TrainingQuizAttempt.find({
    student: req.user._id,
    quiz: { $in: quizzes.map((q) => q._id) },
  })
    .select("-answers")
    .sort({ createdAt: -1 })
    .lean();

  const by = {};
  attempts.forEach((a) => {
    const k = String(a.quiz);
    by[k] = [...(by[k] || []), a];
  });

  const now = Date.now();
  res.json({
    success: true,
    quizzes: quizzes.map((q) => {
      const mine = by[String(q._id)] || [];
      const graded = mine.filter((a) => a.status === "graded");
      const open = mine.find((a) => a.status === "in_progress");
      // An abandoned attempt past its limit is closed the next time the quiz is started, so it is not "in progress".
      const inProgress = !!open && !isExpired(q, open, now);
      return {
        _id: q._id,
        title: q.title,
        description: q.description,
        batch: q.batch,
        timeLimit: q.timeLimit,
        passMark: q.passMark,
        maxAttempts: q.maxAttempts,
        dueDate: q.dueDate,
        closed: !!q.dueDate && now > new Date(q.dueDate).getTime() && !inProgress,
        questionCount: q.questions.length,
        totalPoints: q.questions.reduce((s, x) => s + x.points, 0),
        attemptsUsed: graded.length + (open && !inProgress ? 1 : 0),
        attemptsLeft: q.maxAttempts > 0 ? Math.max(0, q.maxAttempts - graded.length - (open && !inProgress ? 1 : 0)) : null,
        bestScore: graded.length ? Math.max(...graded.map((a) => a.scorePercent)) : null,
        passed: graded.some((a) => a.passed),
        inProgress,
        attempts: graded.map((a) => ({
          _id: a._id,
          attemptNumber: a.attemptNumber,
          scorePercent: a.scorePercent,
          earnedPoints: a.earnedPoints,
          totalPoints: a.totalPoints,
          passed: a.passed,
          submittedAt: a.submittedAt,
          timeTakenSeconds: a.timeTakenSeconds,
        })),
      };
    }),
  });
});

export const startQuiz = asyncHandler(async (req, res, next) => {
  const quiz = await loadForTrainee(TrainingQuiz, req);
  if (!quiz.isPublished || !quiz.questions.length) return next(new AppError("This quiz is not available.", 404));

  const now = Date.now();
  const payload = (attempt, resumed) => ({
    success: true,
    resumed,
    attempt,
    questions: safeQuestions(quiz, attempt._id),
    timeLimit: quiz.timeLimit,
    // The server's view of the clock, so a wrong device clock cannot give extra time.
    remainingSeconds: secondsLeft(quiz, attempt, now),
  });

  // Continue an attempt that is still running...
  const existing = await TrainingQuizAttempt.findOne({ quiz: quiz._id, student: req.user._id, status: "in_progress" });
  if (existing) {
    if (!isExpired(quiz, existing, now)) return res.json(payload(existing, true));
    await finishAttempt(quiz, existing, [], now); // ...or close one that was abandoned past its limit (counts as an attempt).
  }

  if (quiz.dueDate && now > new Date(quiz.dueDate).getTime()) {
    return next(new AppError("This quiz is closed. The due date has passed.", 400));
  }

  const used = await TrainingQuizAttempt.countDocuments({ quiz: quiz._id, student: req.user._id, status: "graded" });
  if (quiz.maxAttempts > 0 && used >= quiz.maxAttempts) {
    return next(new AppError(`Maximum attempts (${quiz.maxAttempts}) reached.`, 400));
  }

  try {
    const attempt = await TrainingQuizAttempt.create({
      quiz: quiz._id,
      student: req.user._id,
      attemptNumber: used + 1,
      startedAt: new Date(now),
    });
    return res.status(201).json(payload(attempt, false));
  } catch (e) {
    // A parallel request already created the in-progress attempt (unique partial index).
    if (e.code === 11000) {
      const again = await TrainingQuizAttempt.findOne({ quiz: quiz._id, student: req.user._id, status: "in_progress" });
      if (again) return res.json(payload(again, true));
    }
    throw e;
  }
});

export const submitQuiz = asyncHandler(async (req, res, next) => {
  const quiz = await loadForTrainee(TrainingQuiz, req);
  const { attemptId, answers } = req.body;
  const attempt = isId(attemptId)
    ? await TrainingQuizAttempt.findOne({ _id: attemptId, quiz: quiz._id, student: req.user._id, status: "in_progress" })
    : null;
  if (!attempt) return next(new AppError("Active attempt not found. It may already have been submitted.", 404));

  // The timer is enforced here too: answers that arrive well after the limit are ignored.
  const now = Date.now();
  const timedOut = isExpired(quiz, attempt, now);
  const done = await finishAttempt(quiz, attempt, timedOut ? [] : answers, now);
  if (!done) return next(new AppError("This attempt was already submitted.", 409));

  const { attempt: saved, gradedAnswers, totalPoints, earnedPoints, scorePercent, passed } = done;
  const showAnswers =
    quiz.showAnswersAfter === "immediately" || (quiz.showAnswersAfter === "after_pass" && passed);

  const questions = showAnswers
    ? quiz.questions.map((q) => ({
        _id: q._id,
        questionText: q.questionText,
        questionType: q.questionType,
        options: q.options,
        correctAnswers: q.correctAnswers,
        explanation: q.explanation,
        points: q.points,
        studentAnswer: gradedAnswers.find((a) => String(a.questionId) === String(q._id)),
      }))
    : null;

  res.json({
    success: true,
    result: {
      attemptId: saved._id,
      scorePercent,
      earnedPoints,
      totalPoints,
      passed,
      passMark: quiz.passMark,
      attemptNumber: saved.attemptNumber,
      timeTakenSeconds: saved.timeTakenSeconds,
      timedOut,
    },
    questions,
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// ASSIGNMENTS
// ─────────────────────────────────────────────────────────────────────────────

// export const adminCreateAssignment = withUploadCleanup(async (req, res) => {
//   const b = req.body;
//   if (!b.title?.trim() || !b.description?.trim()) throw new AppError("Title and instructions are required.", 400);
//   const aud = await resolveAudience(b.domain, b.batch);
//   const assignment = await TrainingAssignment.create({
//     title: b.title,
//     description: b.description,
//     ...aud,
//     maxMarks: Number(b.maxMarks) || 100,
//     dueDate: parseDue(b.dueDate),
//     allowLateSubmission: b.allowLateSubmission !== "false",
//     allowedFileTypes: parseList(b.allowedFileTypes, DEFAULT_FILE_TYPES),
//     attachments: mapFiles(req.files),
//     createdBy: req.user._id,
//   });
//   res.status(201).json({ success: true, assignment });
// });

// export const adminListAssignments = asyncHandler(async (req, res) => {
//   const list = await TrainingAssignment.find().populate("batch", "name").sort({ createdAt: -1 }).lean();
//   res.json({
//     success: true,
//     assignments: list.map((a) => ({
//       ...a,
//       submissions: undefined,
//       submissionCount: a.submissions.length,
//       gradedCount: a.submissions.filter((s) => s.status === "graded").length,
//     })),
//   });
// });

// export const adminUpdateAssignment = withUploadCleanup(async (req, res) => {
//   const a = isId(req.params.id) ? await TrainingAssignment.findById(req.params.id) : null;
//   if (!a) throw new AppError("Assignment not found.", 404);
//   ["title", "description"].forEach((f) => { if (req.body[f] !== undefined) a[f] = req.body[f]; });
//   if (req.body.maxMarks !== undefined) a.maxMarks = Number(req.body.maxMarks) || a.maxMarks;
//   if (req.body.dueDate !== undefined) a.dueDate = parseDue(req.body.dueDate);
//   if (req.body.allowLateSubmission !== undefined) a.allowLateSubmission = req.body.allowLateSubmission !== "false";
//   if (req.body.allowedFileTypes) a.allowedFileTypes = parseList(req.body.allowedFileTypes, DEFAULT_FILE_TYPES);
//   if (req.files?.length) a.attachments.push(...mapFiles(req.files));
//   await a.save();
//   res.json({ success: true, assignment: a });
// });

// export const adminDeleteAssignment = asyncHandler(async (req, res, next) => {
//   const a = isId(req.params.id) ? await TrainingAssignment.findById(req.params.id) : null;
//   if (!a) return next(new AppError("Assignment not found.", 404));
//   await destroyFiles([...a.attachments, ...a.submissions.flatMap((s) => s.files)]);
//   await a.deleteOne();
//   res.json({ success: true, message: "Assignment deleted." });
// });

// export const adminSubmissions = asyncHandler(async (req, res, next) => {
//   const a = isId(req.params.id)
//     ? await TrainingAssignment.findById(req.params.id).populate("submissions.student", "name email")
//     : null;
//   if (!a) return next(new AppError("Assignment not found.", 404));
//   res.json({
//     success: true,
//     assignment: { _id: a._id, title: a.title, maxMarks: a.maxMarks, dueDate: a.dueDate },
//     submissions: a.submissions,
//   });
// });

// export const adminGradeSubmission = asyncHandler(async (req, res, next) => {
//   const a = isId(req.params.id) ? await TrainingAssignment.findById(req.params.id) : null;
//   if (!a) return next(new AppError("Assignment not found.", 404));
//   const sub = isId(req.params.sid) ? a.submissions.id(req.params.sid) : null;
//   if (!sub) return next(new AppError("Submission not found.", 404));

//   const { grade, feedback, requestResubmit } = req.body;
//   const fb = String(feedback || "").slice(0, 1000);
//   if (requestResubmit) {
//     sub.status = "resubmit_requested";
//     sub.feedback = fb || "Please resubmit with corrections.";
//   } else {
//     const g = Number(grade);
//     if (grade === undefined || grade === "" || Number.isNaN(g)) return next(new AppError("Grade is required.", 400));
//     if (g < 0 || g > a.maxMarks) return next(new AppError(`Grade must be between 0 and ${a.maxMarks}.`, 400));
//     sub.grade = g;
//     sub.feedback = fb;
//     sub.status = "graded";
//     sub.gradedBy = req.user._id;
//     sub.gradedAt = new Date();
//   }
//   await a.save();
//   res.json({ success: true, submission: sub });
// });

// // ─── Trainee assignments ─────────────────────────────────────────────────────

// const mineOf = (a, userId) => (a.submissions || []).find((s) => String(s.student) === String(userId)) || null;

// const traineeView = (a, userId) => ({
//   _id: a._id,
//   title: a.title,
//   description: a.description,
//   batch: a.batch,
//   maxMarks: a.maxMarks,
//   dueDate: a.dueDate,
//   allowLateSubmission: a.allowLateSubmission,
//   allowedFileTypes: a.allowedFileTypes,
//   attachments: a.attachments,
//   mySubmission: mineOf(a, userId),
// });

// export const myAssignments = asyncHandler(async (req, res) => {
//   // Only this trainee's own submission is loaded, never other students' work.
//   const list = await TrainingAssignment.find(audience(req.trainingApplications))
//     .select({ submissions: { $elemMatch: { student: req.user._id } } })
//     .populate("batch", "name")
//     .sort({ createdAt: -1 })
//     .lean();
//   res.json({ success: true, assignments: list.map((a) => traineeView(a, req.user._id)) });
// });

// export const submitMyAssignment = withUploadCleanup(async (req, res) => {
//   const a = await loadForTrainee(TrainingAssignment, req);
//   const overdue = a.dueDate && new Date() > new Date(a.dueDate);
//   if (overdue && !a.allowLateSubmission) throw new AppError("The deadline for this assignment has passed.", 400);

//   const existing = a.submissions.find((s) => String(s.student) === String(req.user._id));
//   if (existing?.status === "graded") {
//     throw new AppError("This assignment is already graded. Ask your trainer to request a resubmission.", 400);
//   }

//   const textAnswer = String(req.body.textAnswer || "").slice(0, 5000);
//   const files = mapFiles(req.files);
//   if (!files.length && !textAnswer.trim()) throw new AppError("Attach a file or write an answer.", 400);

//   const allowed = (a.allowedFileTypes || []).map((t) => t.toLowerCase());
//   const bad = files.filter((f) => allowed.length && !allowed.includes(f.fileType));
//   if (bad.length) throw new AppError(`File type not allowed: ${bad.map((f) => f.title).join(", ")}.`, 400);

//   const oldFiles = existing ? existing.files.map((f) => ({ public_id: f.public_id, resourceType: f.resourceType })) : [];

//   if (existing) {
//     existing.files = files;
//     existing.textAnswer = textAnswer;
//     existing.status = "submitted";
//     existing.grade = null;
//     existing.feedback = "";
//     existing.gradedAt = undefined;
//     existing.gradedBy = undefined;
//     existing.submittedAt = new Date();
//     existing.isLate = !!overdue;
//   } else {
//     a.submissions.push({
//       student: req.user._id, files, textAnswer, status: "submitted", submittedAt: new Date(), isLate: !!overdue,
//     });
//   }
//   await a.save();
//   await destroyFiles(oldFiles); // only after the new submission is safely stored

//   res.json({
//     success: true,
//     message: existing ? "Assignment resubmitted." : "Assignment submitted.",
//     submission: mineOf(a, req.user._id),
//   });
// });
const MAX_ATTACHMENTS = 5;

const normalizeTypes = (list) => [
  ...new Set(list.map((t) => String(t).toLowerCase().replace(/^\./, "").trim()).filter(Boolean)),
];

const parseMarks = (value, fallback) => {
  if (value === undefined || value === "" || value === null) return fallback;
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n < 1 || n > 1000) throw new AppError("Max marks must be between 1 and 1000.", 400);
  return n;
};

// How many active trainees an assignment is aimed at. One aggregate for the whole list.
const expectedCounter = async () => {
  const rows = await Application.aggregate([
    { $match: { status: { $in: ELIGIBLE } } },
    { $group: { _id: { d: "$domain", b: "$batch" }, n: { $sum: 1 } } },
  ]);
  const byDomain = {};
  const byBatch = {};
  rows.forEach((r) => {
    byDomain[r._id.d] = (byDomain[r._id.d] || 0) + r.n;
    if (r._id.b) byBatch[String(r._id.b)] = r.n;
  });
  return (a) => (a.batch ? byBatch[String(a.batch._id || a.batch)] || 0 : byDomain[a.domain] || 0);
};

const submissionFiles = (docs) => docs.flatMap((s) => (s.files || []).map((f) => (f.toObject ? f.toObject() : f)));

export const adminCreateAssignment = withUploadCleanup(async (req, res) => {
  const b = req.body;
  const title = String(b.title || "").trim();
  const description = String(b.description || "").trim();
  if (!title || !description) throw new AppError("Title and instructions are required.", 400);
  if (title.length > 150) throw new AppError("Title must be 150 characters or fewer.", 400);
  if (req.files?.length > MAX_ATTACHMENTS) throw new AppError(`Attach at most ${MAX_ATTACHMENTS} reference files.`, 400);

  const aud = await resolveAudience(b.domain, b.batch);
  const assignment = await TrainingAssignment.create({
    title,
    description,
    ...aud,
    maxMarks: parseMarks(b.maxMarks, 100),
    dueDate: parseDue(b.dueDate),
    allowLateSubmission: b.allowLateSubmission !== "false",
    allowedFileTypes: normalizeTypes(parseList(b.allowedFileTypes, DEFAULT_FILE_TYPES)),
    attachments: mapFiles(req.files),
    createdBy: req.user._id,
  });
  res.status(201).json({ success: true, assignment });
});

export const adminListAssignments = asyncHandler(async (req, res) => {
  const [list, stats, expectedFor] = await Promise.all([
    TrainingAssignment.find().populate("batch", "name").sort({ createdAt: -1 }).lean(),
    TrainingSubmission.aggregate([{ $group: { _id: { a: "$assignment", s: "$status" }, n: { $sum: 1 } } }]),
    expectedCounter(),
  ]);

  const by = {};
  stats.forEach(({ _id, n }) => {
    const k = String(_id.a);
    by[k] = by[k] || { submitted: 0, graded: 0, resubmit_requested: 0 };
    by[k][_id.s] = n;
  });

  res.json({
    success: true,
    assignments: list.map((a) => {
      const s = by[String(a._id)] || { submitted: 0, graded: 0, resubmit_requested: 0 };
      return {
        ...a,
        submissionCount: s.submitted + s.graded + s.resubmit_requested,
        gradedCount: s.graded,
        pendingCount: s.submitted, // waiting for a grade
        resubmitCount: s.resubmit_requested,
        expectedCount: expectedFor(a),
      };
    }),
  });
});

export const adminUpdateAssignment = withUploadCleanup(async (req, res) => {
  const a = isId(req.params.id) ? await TrainingAssignment.findById(req.params.id) : null;
  if (!a) throw new AppError("Assignment not found.", 404);

  if (req.body.title !== undefined) {
    const t = String(req.body.title).trim();
    if (!t || t.length > 150) throw new AppError("Title is required and must be 150 characters or fewer.", 400);
    a.title = t;
  }
  if (req.body.description !== undefined) {
    const d = String(req.body.description).trim();
    if (!d) throw new AppError("Instructions are required.", 400);
    a.description = d;
  }

  if (req.body.maxMarks !== undefined) {
    const max = parseMarks(req.body.maxMarks, a.maxMarks);
    if (max < a.maxMarks) {
      const over = await TrainingSubmission.countDocuments({ assignment: a._id, status: "graded", grade: { $gt: max } });
      if (over) {
        throw new AppError(`${over} graded submission${over > 1 ? "s have" : " has"} more than ${max} marks. Regrade them first.`, 409);
      }
    }
    a.maxMarks = max;
  }

  if (req.body.dueDate !== undefined) a.dueDate = parseDue(req.body.dueDate);
  if (req.body.allowLateSubmission !== undefined) a.allowLateSubmission = req.body.allowLateSubmission !== "false";
  if (req.body.allowedFileTypes) a.allowedFileTypes = normalizeTypes(parseList(req.body.allowedFileTypes, DEFAULT_FILE_TYPES));

  // Reference files: remove the ones the admin ticked off, then add new uploads.
  const removeIds = new Set(parseList(req.body.removeAttachments, []).map(String));
  const removed = a.attachments.filter((f) => removeIds.has(String(f._id))).map((f) => f.toObject());
  const kept = a.attachments.filter((f) => !removeIds.has(String(f._id))).map((f) => f.toObject());
  const added = mapFiles(req.files);
  if (kept.length + added.length > MAX_ATTACHMENTS) {
    throw new AppError(`An assignment can have at most ${MAX_ATTACHMENTS} reference files.`, 400);
  }
  a.attachments = [...kept, ...added];

  await a.save();
  await destroyFiles(removed); // only after the save succeeded
  res.json({ success: true, assignment: a });
});

export const adminDeleteAssignment = asyncHandler(async (req, res, next) => {
  const a = isId(req.params.id) ? await TrainingAssignment.findById(req.params.id) : null;
  if (!a) return next(new AppError("Assignment not found.", 404));
  const subs = await TrainingSubmission.find({ assignment: a._id }).select("files");
  await destroyFiles([...a.attachments.map((f) => f.toObject()), ...submissionFiles(subs)]);
  await TrainingSubmission.deleteMany({ assignment: a._id });
  await a.deleteOne();
  res.json({ success: true, message: "Assignment deleted." });
});

export const adminSubmissions = asyncHandler(async (req, res, next) => {
  const a = isId(req.params.id) ? await TrainingAssignment.findById(req.params.id).lean() : null;
  if (!a) return next(new AppError("Assignment not found.", 404));
  const [submissions, expectedFor] = await Promise.all([
    TrainingSubmission.find({ assignment: a._id }).populate("student", "name email").sort({ submittedAt: -1 }).lean(),
    expectedCounter(),
  ]);
  res.json({
    success: true,
    assignment: {
      _id: a._id,
      title: a.title,
      maxMarks: a.maxMarks,
      dueDate: a.dueDate,
      domain: a.domain,
      expected: expectedFor(a),
    },
    submissions,
  });
});

export const adminGradeSubmission = asyncHandler(async (req, res, next) => {
  const a = isId(req.params.id) ? await TrainingAssignment.findById(req.params.id).select("maxMarks") : null;
  if (!a) return next(new AppError("Assignment not found.", 404));
  const sub = isId(req.params.sid) ? await TrainingSubmission.findOne({ _id: req.params.sid, assignment: a._id }) : null;
  if (!sub) return next(new AppError("Submission not found.", 404));

  const { grade, feedback, requestResubmit } = req.body;
  const fb = String(feedback || "").trim().slice(0, 1000);

  if (requestResubmit === true || requestResubmit === "true") {
    // The old grade and feedback stay visible so the trainee knows what to fix.
    sub.status = "resubmit_requested";
    sub.feedback = fb || "Please resubmit with corrections.";
  } else {
    const g = Number(grade);
    if (grade === undefined || grade === null || grade === "" || Number.isNaN(g)) {
      return next(new AppError("Grade is required.", 400));
    }
    if (g < 0 || g > a.maxMarks) return next(new AppError(`Grade must be between 0 and ${a.maxMarks}.`, 400));
    sub.grade = g;
    sub.feedback = fb;
    sub.status = "graded";
    sub.gradedBy = req.user._id;
    sub.gradedAt = new Date();
  }
  await sub.save();
  res.json({ success: true, submission: sub });
});

// ─── Trainee assignments ─────────────────────────────────────────────────────

const traineeView = (a, mine) => ({
  _id: a._id,
  title: a.title,
  description: a.description,
  batch: a.batch,
  maxMarks: a.maxMarks,
  dueDate: a.dueDate,
  createdAt: a.createdAt,
  allowLateSubmission: a.allowLateSubmission,
  allowedFileTypes: a.allowedFileTypes,
  attachments: a.attachments,
  mySubmission: mine || null,
});

export const myAssignments = asyncHandler(async (req, res) => {
  const list = await TrainingAssignment.find(audience(req.trainingApplications))
    .populate("batch", "name")
    .sort({ createdAt: -1 })
    .lean();
  // Only this trainee's own submissions are loaded, never other students' work.
  const mine = await TrainingSubmission.find({
    student: req.user._id,
    assignment: { $in: list.map((a) => a._id) },
  }).lean();
  const byAssignment = Object.fromEntries(mine.map((s) => [String(s.assignment), s]));
  res.json({ success: true, assignments: list.map((a) => traineeView(a, byAssignment[String(a._id)])) });
});

export const submitMyAssignment = withUploadCleanup(async (req, res) => {
  const a = await loadForTrainee(TrainingAssignment, req);
  const now = new Date();
  const overdue = !!(a.dueDate && now > new Date(a.dueDate));
  if (overdue && !a.allowLateSubmission) throw new AppError("The deadline for this assignment has passed.", 400);

  const existing = await TrainingSubmission.findOne({ assignment: a._id, student: req.user._id });
  if (existing?.status === "graded") {
    throw new AppError("This assignment is already graded. Ask your trainer to request a resubmission.", 400);
  }

  const textAnswer = String(req.body.textAnswer || "").trim().slice(0, 5000);
  const files = mapFiles(req.files);
  if (!files.length && !textAnswer) throw new AppError("Attach a file or write an answer.", 400);

  const allowed = (a.allowedFileTypes || []).map((t) => t.toLowerCase());
  const bad = files.filter((f) => allowed.length && !allowed.includes(f.fileType));
  if (bad.length) throw new AppError(`File type not allowed: ${bad.map((f) => f.title).join(", ")}.`, 400);

  let saved;
  try {
    // Atomic: the filter refuses to touch a submission that got graded in the meantime,
    // and the unique (assignment, student) index turns that case into a 11000 error.
    saved = await TrainingSubmission.findOneAndUpdate(
      { assignment: a._id, student: req.user._id, status: { $ne: "graded" } },
      {
        $set: { files, textAnswer, status: "submitted", grade: null, feedback: "", submittedAt: now, isLate: overdue },
        $unset: { gradedAt: 1, gradedBy: 1 },
        $inc: { revision: 1 },
      },
      { upsert: true, new: true }
    );
  } catch (e) {
    if (e.code === 11000) throw new AppError("This assignment was just graded. Ask your trainer to request a resubmission.", 409);
    throw e;
  }

  await destroyFiles(existing ? submissionFiles([existing]) : []); // only after the new work is stored
  res.json({
    success: true,
    message: existing ? "Assignment resubmitted." : "Assignment submitted.",
    submission: saved.toObject(),
  });
});