import mongoose from "mongoose";
import { DOMAINS } from "./IndustrialTrainingApplication.model.js";
import { trainingFileSchema } from "./trainingFile.schema.js";

// Submissions now live in TrainingSubmission (one document per student).
const schema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    domain: { type: String, required: true, enum: DOMAINS, index: true },
    batch: { type: mongoose.Schema.Types.ObjectId, ref: "TrainingBatch", default: null, index: true },
    maxMarks: { type: Number, default: 100, min: 1, max: 1000 },
    dueDate: { type: Date, default: null },
    allowLateSubmission: { type: Boolean, default: true },
    allowedFileTypes: [{ type: String, lowercase: true, trim: true }],
    attachments: [trainingFileSchema],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

export default mongoose.model("TrainingAssignment", schema);