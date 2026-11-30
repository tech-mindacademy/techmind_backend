import mongoose from "mongoose";

// Shared by TrainingMaterial (files) and TrainingAssignment (attachments + submission files).
export const trainingFileSchema = new mongoose.Schema({
  title: { type: String, trim: true },
  public_id: String,
  url: { type: String, required: true },
  resourceType: { type: String, enum: ["image", "video", "raw"], default: "raw" },
  fileType: String,
  fileSize: Number,
});