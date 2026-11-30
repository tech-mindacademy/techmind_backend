import mongoose from "mongoose";
import { DOMAINS } from "./IndustrialTrainingApplication.model.js";

const optionSchema = new mongoose.Schema({
  text: { type: String, required: true, trim: true, maxlength: 500 },
  isCorrect: { type: Boolean, default: false },
});

const questionSchema = new mongoose.Schema({
  questionText: { type: String, required: true, trim: true, maxlength: 1000 },
  questionType: { type: String, enum: ["mcq", "true_false", "short_answer"], default: "mcq" },
  options: [optionSchema],
  correctAnswers: [{ type: String, trim: true }], // short_answer only
  explanation: { type: String, trim: true, maxlength: 1000, default: "" },
  points: { type: Number, default: 1, min: 1 },
  order: { type: Number, default: 0 },
});

const quizSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    description: { type: String, trim: true, maxlength: 1000, default: "" },
    domain: { type: String, required: true, enum: DOMAINS, index: true },
    batch: { type: mongoose.Schema.Types.ObjectId, ref: "TrainingBatch", default: null, index: true },
    questions: [questionSchema],
    timeLimit: { type: Number, default: 0, min: 0 },       // minutes, 0 = no limit
    passMark: { type: Number, default: 50, min: 0, max: 100 },
    maxAttempts: { type: Number, default: 0, min: 0 },      // 0 = unlimited
    shuffleQuestions: { type: Boolean, default: false },
    showAnswersAfter: { type: String, enum: ["immediately", "after_pass", "never"], default: "immediately" },
    dueDate: Date,
    isPublished: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

const answerSchema = new mongoose.Schema(
  {
    questionId: { type: mongoose.Schema.Types.ObjectId, required: true },
    selectedOptions: [{ type: mongoose.Schema.Types.ObjectId }],
    textAnswer: { type: String, default: "" },
    isCorrect: { type: Boolean, default: false },
    pointsEarned: { type: Number, default: 0 },
  },
  { _id: false }
);

const attemptSchema = new mongoose.Schema(
  {
    quiz: { type: mongoose.Schema.Types.ObjectId, ref: "TrainingQuiz", required: true, index: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    attemptNumber: { type: Number, default: 1 },
    status: { type: String, enum: ["in_progress", "graded"], default: "in_progress" },
    startedAt: { type: Date, default: Date.now },
    submittedAt: Date,
    timeTakenSeconds: { type: Number, default: 0 },
    answers: [answerSchema],
    totalPoints: { type: Number, default: 0 },
    earnedPoints: { type: Number, default: 0 },
    scorePercent: { type: Number, default: 0 },
    passed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// A student can only have one in-progress attempt per quiz (blocks double-click races).
attemptSchema.index(
  { quiz: 1, student: 1 },
  { unique: true, partialFilterExpression: { status: "in_progress" } }
);

export const TrainingQuizAttempt = mongoose.model("TrainingQuizAttempt", attemptSchema);
export default mongoose.model("TrainingQuiz", quizSchema);