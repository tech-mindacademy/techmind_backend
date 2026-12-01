import mongoose from "mongoose";
import { trainingFileSchema } from "./trainingFile.schema.js";

// One document per (assignment, student). Lives in its own collection so that
// two students submitting at the same moment never overwrite each other and the
// assignment document does not grow without limit.
const schema = new mongoose.Schema(
  {
    assignment: { type: mongoose.Schema.Types.ObjectId, ref: "TrainingAssignment", required: true, index: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    files: [trainingFileSchema],
    textAnswer: { type: String, default: "", maxlength: 5000 },
    status: { type: String, enum: ["submitted", "graded", "resubmit_requested"], default: "submitted", index: true },
    grade: { type: Number, default: null, min: 0 },
    feedback: { type: String, default: "", maxlength: 1000 },
    submittedAt: { type: Date, default: Date.now },
    isLate: { type: Boolean, default: false },
    // Number of times the student has submitted (1 = first submission).
    // No default on purpose: the submit handler increments it with $inc.
    revision: { type: Number },
    gradedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    gradedAt: Date,
  },
  { timestamps: true }
);

schema.index({ assignment: 1, student: 1 }, { unique: true });

export default mongoose.model("TrainingSubmission", schema);