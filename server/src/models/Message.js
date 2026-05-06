import mongoose from "mongoose";

const attachmentSchema = new mongoose.Schema(
  {
    originalName: String,
    mimeType: String,
    size: Number,
    url: String
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: ["direct", "group"], required: true },
    fromUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    toUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    groupId: { type: mongoose.Schema.Types.ObjectId, ref: "Group", default: null },
    content: { type: String, default: "", trim: true },
    attachments: { type: [attachmentSchema], default: [] }
  },
  { timestamps: true }
);

export const Message = mongoose.model("Message", messageSchema);
