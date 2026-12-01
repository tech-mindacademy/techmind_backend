// One-off: moves submissions that are embedded inside TrainingAssignment documents
// into the new TrainingSubmission collection. Safe to run more than once.
//
//   node scripts/migrateAssignmentSubmissions.js
//
// Run it AFTER deploying the new models (so the unique index exists) and adjust
// the env variable name below if your project uses a different one.
import "dotenv/config";
import mongoose from "mongoose";
import TrainingSubmission from "../models/TrainingSubmission.model.js";

await mongoose.connect(process.env.MONGO_URI);
await TrainingSubmission.init(); // make sure indexes exist

const assignments = mongoose.connection.collection("trainingassignments");
let moved = 0;

for await (const a of assignments.find({ "submissions.0": { $exists: true } })) {
  const docs = a.submissions.map((s) => ({
    ...s, // keeps the original _id, so nothing referencing a submission breaks
    assignment: a._id,
    revision: s.revision || 1,
    createdAt: s.submittedAt || new Date(),
    updatedAt: s.gradedAt || s.submittedAt || new Date(),
  }));
  try {
    await TrainingSubmission.collection.insertMany(docs, { ordered: false });
  } catch (e) {
    if (!e.writeErrors || e.writeErrors.some((w) => w.code !== 11000)) throw e; // duplicates = already moved
  }
  await assignments.updateOne({ _id: a._id }, { $unset: { submissions: "" } });
  moved += docs.length;
}

console.log(`Moved ${moved} submission(s).`);
await mongoose.disconnect();