import mongoose from "mongoose";
import { DOMAINS } from "./IndustrialTrainingApplication.model.js";
import { trainingFileSchema } from "./trainingFile.schema.js";

const linkSchema = new mongoose.Schema({
  title: { type: String, trim: true, maxlength: 150, default: "" },
  url: { type: String, required: true, trim: true },
});

const schema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    description: { type: String, trim: true, maxlength: 1000, default: "" },
    domain: { type: String, required: true, enum: DOMAINS, index: true },
    batch: { type: mongoose.Schema.Types.ObjectId, ref: "TrainingBatch", default: null, index: true },
    files: [trainingFileSchema],
    links: [linkSchema],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

export default mongoose.model("TrainingMaterial", schema);