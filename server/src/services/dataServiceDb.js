import mongoose from "mongoose";
import { Group } from "../models/Group.js";
import { Message } from "../models/Message.js";
import { User } from "../models/User.js";
import { CallLog } from "../models/CallLog.js";

export function sanitizeUser(user) {
  if (!user) {
    return null;
  }

  const normalized = user.toObject ? user.toObject() : user;
  const { passwordHash, __v, ...safeUser } = normalized;
  safeUser.id = String(safeUser._id || safeUser.id);
  delete safeUser._id;
  return safeUser;
}

function toId(id) {
  return new mongoose.Types.ObjectId(id);
}

function mapGroup(group) {
  if (!group) {
    return null;
  }

  const item = group.toObject ? group.toObject() : group;
  return {
    ...item,
    id: String(item._id || item.id),
    createdBy: String(item.createdBy),
    memberIds: item.memberIds.map((memberId) => String(memberId))
  };
}

function mapMessage(message) {
  const item = message.toObject ? message.toObject() : message;
  return {
    id: String(item._id || item.id),
    kind: item.kind,
    fromUserId: String(item.fromUserId),
    toUserId: item.toUserId ? String(item.toUserId) : null,
    groupId: item.groupId ? String(item.groupId) : null,
    content: item.content,
    attachments: item.attachments || [],
    createdAt: item.createdAt,
    updatedAt: item.updatedAt
  };
}

function mapCallLog(call) {
  const item = call.toObject ? call.toObject() : call;
  return {
    id: String(item._id || item.id),
    roomId: item.roomId,
    initiatorId: String(item.initiatorId),
    targetType: item.targetType,
    targetUserId: item.targetUserId ? String(item.targetUserId) : null,
    groupId: item.groupId ? String(item.groupId) : null,
    mode: item.mode,
    status: item.status,
    participantIds: (item.participantIds || []).map((participantId) => String(participantId)),
    startedAt: item.startedAt,
    endedAt: item.endedAt,
    createdAt: item.createdAt
  };
}

export async function getUsers() {
  return User.find().sort({ createdAt: 1 });
}

export async function createUser({ name, email, passwordHash, isAdmin }) {
  const user = await User.create({
    name,
    email: email.toLowerCase(),
    passwordHash,
    isAdmin,
    avatarSeed: name.slice(0, 2).toUpperCase()
  });

  return sanitizeUser(user);
}

export async function findUserByEmail(email) {
  const user = await User.findOne({ email: email.toLowerCase() });
  return sanitizeUser(user);
}

export async function findUserById(id) {
  const user = await User.findById(id);
  return sanitizeUser(user);
}

export async function getUserWithPasswordById(id) {
  return User.findById(id);
}

export async function ensureAdminByEmail(email) {
  return User.exists({ email: email.toLowerCase(), isAdmin: true });
}

export async function listVisibleUsers(currentUserId) {
  const users = await User.find({ _id: { $ne: toId(currentUserId) } }).sort({ name: 1 });
  return users.map(sanitizeUser);
}

export async function createGroup({ name, description, memberIds, createdBy }) {
  const group = await Group.create({
    name,
    description,
    memberIds: memberIds.map(toId),
    createdBy: toId(createdBy)
  });

  return mapGroup(group);
}

export async function getGroupById(groupId) {
  const group = await Group.findById(groupId);
  return mapGroup(group);
}

export async function listGroupsForUser(userId) {
  const groups = await Group.find({ memberIds: toId(userId) }).sort({ updatedAt: -1 });
  return groups.map(mapGroup);
}

export async function addMembersToGroup(groupId, memberIds) {
  const group = await Group.findByIdAndUpdate(
    groupId,
    { $addToSet: { memberIds: { $each: memberIds.map(toId) } } },
    { new: true }
  );
  return mapGroup(group);
}

export async function removeMemberFromGroup(groupId, memberId) {
  const group = await Group.findByIdAndUpdate(
    groupId,
    { $pull: { memberIds: toId(memberId) } },
    { new: true }
  );
  return mapGroup(group);
}

export async function updateGroup(groupId, payload) {
  const group = await Group.findByIdAndUpdate(
    groupId,
    {
      ...(payload.name ? { name: payload.name.trim() } : {}),
      ...(payload.description !== undefined ? { description: payload.description.trim() } : {})
    },
    { new: true }
  );
  return mapGroup(group);
}

export async function deleteGroup(groupId) {
  await Message.deleteMany({ groupId: toId(groupId) });
  await Group.findByIdAndDelete(groupId);
}

export async function appendDirectMessage({ fromUserId, toUserId, content, attachments = [] }) {
  const message = await Message.create({
    kind: "direct",
    fromUserId: toId(fromUserId),
    toUserId: toId(toUserId),
    content,
    attachments
  });

  return mapMessage(message);
}

export async function getDirectMessages(userA, userB) {
  const messages = await Message.find({
    kind: "direct",
    $or: [
      { fromUserId: toId(userA), toUserId: toId(userB) },
      { fromUserId: toId(userB), toUserId: toId(userA) }
    ]
  }).sort({ createdAt: 1 });

  return messages.map(mapMessage);
}

export async function appendGroupMessage({ groupId, fromUserId, content, attachments = [] }) {
  const message = await Message.create({
    kind: "group",
    groupId: toId(groupId),
    fromUserId: toId(fromUserId),
    content,
    attachments
  });

  return mapMessage(message);
}

export async function getGroupMessages(groupId) {
  const messages = await Message.find({ kind: "group", groupId: toId(groupId) }).sort({ createdAt: 1 });
  return messages.map(mapMessage);
}

export async function deleteMessageById(messageId, userId) {
  const msg = await Message.findById(messageId);
  if (!msg) return { success: false, error: 'Not found' };
  if (String(msg.senderId) !== String(userId)) return { success: false, error: 'Unauthorized' };
  await Message.findByIdAndDelete(messageId);
  return { success: true, messageId };
}

export async function clearDirectChat(userA, userB) {
  await Message.deleteMany({
    kind: "direct",
    $or: [
      { senderId: toId(userA), receiverId: toId(userB) },
      { senderId: toId(userB), receiverId: toId(userA) }
    ]
  });
  return { success: true };
}

export async function clearGroupChat(groupId) {
  await Message.deleteMany({ kind: "group", groupId: toId(groupId) });
  return { success: true };
}

export async function createCallLog(payload) {
  const call = await CallLog.create({
    roomId: payload.roomId,
    initiatorId: toId(payload.initiatorId),
    targetType: payload.targetType,
    targetUserId: payload.targetUserId ? toId(payload.targetUserId) : null,
    groupId: payload.groupId ? toId(payload.groupId) : null,
    mode: payload.mode,
    participantIds: [toId(payload.initiatorId)]
  });

  return mapCallLog(call);
}

export async function updateCallLog(roomId, updates) {
  const call = await CallLog.findOneAndUpdate(
    { roomId },
    updates,
    { new: true }
  );
  return mapCallLog(call);
}

export async function getCallHistoryForUser(userId) {
  const calls = await CallLog.find({
    participantIds: toId(userId)
  }).sort({ createdAt: -1 }).limit(25);

  return calls.map(mapCallLog);
}

export async function addParticipantToCall(roomId, userId) {
  const call = await CallLog.findOneAndUpdate(
    { roomId },
    {
      $addToSet: { participantIds: toId(userId) },
      $setOnInsert: { startedAt: new Date() }
    },
    { new: true }
  );
  return mapCallLog(call);
}

export async function buildWorkspaceForUser(user) {
  const [users, groups, callHistory] = await Promise.all([
    listVisibleUsers(user.id),
    listGroupsForUser(user.id),
    getCallHistoryForUser(user.id)
  ]);

  return {
    user,
    users,
    groups,
    callHistory
  };
}
