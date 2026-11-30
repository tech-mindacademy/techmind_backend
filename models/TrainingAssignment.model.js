import mongoose from "mongoose";
import { DOMAINS } from "./IndustrialTrainingApplication.model.js";
import { trainingFileSchema } from "./trainingFile.schema.js";

const submissionSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  files: [trainingFileSchema],
  textAnswer: { type: String, default: "", maxlength: 5000 },
  status: { type: String, enum: ["submitted", "graded", "resubmit_requested"], default: "submitted" },
  grade: { type: Number, default: null, min: 0 },
  feedback: { type: String, default: "", maxlength: 1000 },
  submittedAt: { type: Date, default: Date.now },
  isLate: { type: Boolean, default: false },
  gradedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  gradedAt: Date,
});

const schema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    domain: { type: String, required: true, enum: DOMAINS, index: true },
    batch: { type: mongoose.Schema.Types.ObjectId, ref: "TrainingBatch", default: null, index: true },
    maxMarks: { type: Number, default: 100, min: 1 },
    dueDate: { type: Date, default: null },
    allowLateSubmission: { type: Boolean, default: true },
    allowedFileTypes: [{ type: String, lowercase: true, trim: true }],
    attachments: [trainingFileSchema],
    submissions: [submissionSchema],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

export default mongoose.model("TrainingAssignment", schema);