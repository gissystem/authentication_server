import mongoose from 'mongoose';

const credentialSchema = new mongoose.Schema(
  {
    // Indexed (not unique), or a bulk upload reads every login once per row.
    userId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    password: {
      type: String,
      required: true,
    },
    url: {
      type: String,
      required: true,
      trim: true,
    },
    firstName: {
      type: String,
      trim: true,
    },
    lastName: {
      type: String,
      trim: true,
    },
    title: {
      type: String,
      trim: true,
    },
    appId: {
      type: [String],
      default: [],
    },
    deviceId: {
      type: String,
      default: '',
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      index: true,
    },
    schoolBranchId: {
      type: [String],
      default: [],
    },
    schoolId: {
      type: String,
      trim: true,
    },
    // Set only on credentials created by a bulk import, so a failed import can
    // be rolled back by deleting exactly the rows it inserted.
    importBatchId: {
      type: String,
      index: true,
    },
  },
  { timestamps: true }
);

// Removed unique index to allow fresh entries
// credentialSchema.index({ userId: 1, url: 1 }, { unique: true });

export const Credential = mongoose.model('Credential', credentialSchema);
