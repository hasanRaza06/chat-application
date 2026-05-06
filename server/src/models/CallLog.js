import mongoose from "mongoose";

const callLogSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, unique: true },
    initiatorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    targetType: { type: String, enum: ["direct", "group"], required: true },
    targetUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    groupId: { type: mongoose.Schema.Types.ObjectId, ref: "Group", default: null },
    mode: { type: String, enum: ["audio", "video"], required: true },
    status: {
      type: String,
      enum: ["ringing", "active", "missed", "declined", "ended"],
      default: "ringing"
    },
    participantIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    startedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

export const CallLog = mongoose.model("CallLog", callLogSchema);
