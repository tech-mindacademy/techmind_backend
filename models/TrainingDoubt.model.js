import mongoose from "mongoose";
import { DOMAINS } from "./IndustrialTrainingApplication.model.js";

const messageSchema = new mongoose.Schema(
  {
    sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    senderRole: { type: String, enum: ["trainee", "admin"], required: true },
    text: { type: String, required: true, trim: true, maxlength: 2000 },
  },
  { timestamps: { createdAt: true, updatedAt: false } } // DoubtThread reads message.createdAt
);

const schema = new mongoose.Schema(
  {
    trainee: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    domain: { type: String, required: true, enum: DOMAINS },
    batch: { type: mongoose.Schema.Types.ObjectId, ref: "TrainingBatch", default: null, index: true },
    subject: { type: String, required: true, trim: true, maxlength: 150 },
    messages: [messageSchema],
    status: { type: String, enum: ["open", "answered", "resolved"], default: "open", index: true },
    lastMessageAt: { type: Date, default: Date.now, index: true },
    resolvedAt: Date,
  },
  { timestamps: true }
);

export default mongoose.model("TrainingDoubt", schema);