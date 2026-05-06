import { v4 as uuid } from "uuid";
import { readCollection, writeCollection } from "../utils/fileStore.js";

const USERS_FILE = "users.json";
const GROUPS_FILE = "groups.json";
const DIRECT_MESSAGES_FILE = "directMessages.json";
const GROUP_MESSAGES_FILE = "groupMessages.json";

function sanitizeUser(user) {
  if (!user) {
    return null;
  }

  const { passwordHash, ...safeUser } = user;
  return safeUser;
}

function sortMessages(messages) {
  return messages.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
}

export async function getUsers() {
  return readCollection(USERS_FILE, []);
}

export async function getGroups() {
  return readCollection(GROUPS_FILE, []);
}

export async function createUser({ name, email, passwordHash, isAdmin }) {
  const users = await getUsers();
  const user = {
    id: uuid(),
    name,
    email: email.toLowerCase(),
    passwordHash,
    isAdmin,
    avatarSeed: name.slice(0, 2).toUpperCase(),
    createdAt: new Date().toISOString()
  };

  users.push(user);
  await writeCollection(USERS_FILE, users);
  return sanitizeUser(user);
}

export async function findUserByEmail(email) {
  const users = await getUsers();
  return users.find((user) => user.email === email.toLowerCase()) || null;
}

export async function findUserById(id) {
  const users = await getUsers();
  const user = users.find((item) => item.id === id);
  return sanitizeUser(user);
}

export async function getUserWithPasswordById(id) {
  const users = await getUsers();
  return users.find((item) => item.id === id) || null;
}

export async function ensureAdminByEmail(email) {
  const users = await getUsers();
  return users.some((user) => user.email === email.toLowerCase() && user.isAdmin);
}

export async function listVisibleUsers(currentUserId) {
  const users = await getUsers();
  return users.filter((user) => user.id !== currentUserId).map(sanitizeUser);
}

export async function createGroup({ name, description, memberIds, createdBy }) {
  const groups = await getGroups();
  const group = {
    id: uuid(),
    name,
    description,
    memberIds,
    createdBy,
    createdAt: new Date().toISOString()
  };

  groups.push(group);
  await writeCollection(GROUPS_FILE, groups);
  return group;
}

export async function getGroupById(groupId) {
  const groups = await getGroups();
  return groups.find((group) => group.id === groupId) || null;
}

export async function listGroupsForUser(userId) {
  const groups = await getGroups();
  return groups.filter((group) => group.memberIds.includes(userId));
}

export async function appendDirectMessage({ fromUserId, toUserId, content }) {
  const conversations = await readCollection(DIRECT_MESSAGES_FILE, []);
  const conversationKey = [fromUserId, toUserId].sort().join(":");

  let conversation = conversations.find((item) => item.key === conversationKey);

  if (!conversation) {
    conversation = {
      key: conversationKey,
      participantIds: [fromUserId, toUserId],
      messages: []
    };
    conversations.push(conversation);
  }

  const message = {
    id: uuid(),
    fromUserId,
    toUserId,
    content,
    createdAt: new Date().toISOString()
  };

  conversation.messages.push(message);
  await writeCollection(DIRECT_MESSAGES_FILE, conversations);
  return message;
}

export async function getDirectMessages(userA, userB) {
  const conversations = await readCollection(DIRECT_MESSAGES_FILE, []);
  const conversationKey = [userA, userB].sort().join(":");
  const conversation = conversations.find((item) => item.key === conversationKey);
  return sortMessages(conversation?.messages || []);
}

export async function appendGroupMessage({ groupId, fromUserId, content }) {
  const records = await readCollection(GROUP_MESSAGES_FILE, []);
  let groupThread = records.find((item) => item.groupId === groupId);

  if (!groupThread) {
    groupThread = {
      groupId,
      messages: []
    };
    records.push(groupThread);
  }

  const message = {
    id: uuid(),
    groupId,
    fromUserId,
    content,
    createdAt: new Date().toISOString()
  };

  groupThread.messages.push(message);
  await writeCollection(GROUP_MESSAGES_FILE, records);
  return message;
}

export async function getGroupMessages(groupId) {
  const records = await readCollection(GROUP_MESSAGES_FILE, []);
  const thread = records.find((item) => item.groupId === groupId);
  return sortMessages(thread?.messages || []);
}

export async function buildWorkspaceForUser(user) {
  const [users, groups] = await Promise.all([
    listVisibleUsers(user.id),
    listGroupsForUser(user.id)
  ]);

  return {
    user,
    users,
    groups
  };
}

export { sanitizeUser };
