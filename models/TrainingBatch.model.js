import mongoose from "mongoose";
import { DOMAINS } from "./IndustrialTrainingApplication.model.js";

const schema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    domain: { type: String, required: true, enum: DOMAINS },
    description: { type: String, trim: true, maxlength: 500, default: "" },
    startDate: Date,
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

// One batch name per domain, case-insensitive. Duplicate -> error code 11000.
schema.index({ domain: 1, name: 1 }, { unique: true, collation: { locale: "en", strength: 2 } });

export default mongoose.model("TrainingBatch", schema);