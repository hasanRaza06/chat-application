import {
  addParticipantToCall,
  appendDirectMessage,
  appendGroupMessage,
  createCallLog,
  getGroupById,
  updateCallLog,
  deleteMessageById,
  clearDirectChat,
  clearGroupChat
} from "./dataServiceDb.js";

const onlineUsers = new Map();
const activeCalls = new Map();
const pendingCalls = new Map();

function addSocketToUser(userId, socketId) {
  if (!onlineUsers.has(userId)) {
    onlineUsers.set(userId, new Set());
  }

  onlineUsers.get(userId).add(socketId);
}

function removeSocketFromUser(userId, socketId) {
  const sockets = onlineUsers.get(userId);
  if (!sockets) {
    return;
  }

  sockets.delete(socketId);
  if (!sockets.size) {
    onlineUsers.delete(userId);
  }
}

function broadcastPresence(io) {
  io.emit("presence:update", {
    onlineUserIds: [...onlineUsers.keys()]
  });
}

function getCallParticipants(roomId) {
  if (!activeCalls.has(roomId)) {
    activeCalls.set(roomId, new Set());
  }

  return activeCalls.get(roomId);
}

function leaveAllCallRooms(io, socket) {
  for (const [roomId, participants] of activeCalls.entries()) {
    if (!participants.has(socket.user.id)) {
      continue;
    }

    participants.delete(socket.user.id);
    socket.to(roomId).emit("call:participant-left", { roomId, userId: socket.user.id });

    if (!participants.size) {
      activeCalls.delete(roomId);
    } else {
      io.to(roomId).emit("call:participants", { roomId, participantIds: [...participants] });
    }
  }
}

export function registerSocketHandlers(io) {
  io.on("connection", (socket) => {
    addSocketToUser(socket.user.id, socket.id);
    socket.join(`user:${socket.user.id}`);
    broadcastPresence(io);

    socket.on("chat:direct-send", async ({ toUserId, content, attachments }, callback = () => {}) => {
      if (!toUserId || (!content?.trim() && (!attachments || attachments.length === 0))) {
        callback({ ok: false, message: "Message content or attachment is required" });
        return;
      }

      const message = await appendDirectMessage({
        fromUserId: socket.user.id,
        toUserId,
        content: content?.trim() || "",
        attachments
      });

      io.to(`user:${socket.user.id}`).to(`user:${toUserId}`).emit("chat:direct-message", message);
      callback({ ok: true, message });
    });

    socket.on("chat:group-send", async ({ groupId, content, attachments }, callback = () => {}) => {
      const group = await getGroupById(groupId);

      if (!group || !group.memberIds.includes(socket.user.id)) {
        callback({ ok: false, message: "Group not found" });
        return;
      }

      if (!content?.trim() && (!attachments || attachments.length === 0)) {
        callback({ ok: false, message: "Message content or attachment is required" });
        return;
      }

      const message = await appendGroupMessage({
        groupId,
        fromUserId: socket.user.id,
        content: content?.trim() || "",
        attachments
      });

      io.to(`group:${groupId}`).emit("chat:group-message", message);
      callback({ ok: true, message });
    });

    socket.on("chat:delete-message", async ({ messageId, type, targetId }, callback = () => {}) => {
      const result = await deleteMessageById(messageId, socket.user.id);
      if (result.success) {
        if (type === 'group') {
          io.to(`group:${targetId}`).emit("chat:message-deleted", { messageId });
        } else {
          io.to(`user:${socket.user.id}`).to(`user:${targetId}`).emit("chat:message-deleted", { messageId });
        }
        callback({ ok: true });
      } else {
        callback({ ok: false, message: result.error });
      }
    });

    socket.on("chat:clear", async ({ type, targetId }, callback = () => {}) => {
      if (type === 'group') {
        await clearGroupChat(targetId);
        io.to(`group:${targetId}`).emit("chat:cleared", { type, targetId });
      } else {
        await clearDirectChat(socket.user.id, targetId);
        io.to(`user:${socket.user.id}`).to(`user:${targetId}`).emit("chat:cleared", { type, targetId: socket.user.id, originalTargetId: targetId });
      }
      callback({ ok: true });
    });

    socket.on("group:join", async ({ groupId }) => {
      const group = await getGroupById(groupId);
      if (group && group.memberIds.includes(socket.user.id)) {
        socket.join(`group:${groupId}`);
      }
    });

    socket.on("call:initiate", async ({ roomId, mode, targetType, targetUserId, groupId, label }) => {
      pendingCalls.set(roomId, {
        roomId,
        mode,
        targetType,
        targetUserId,
        groupId,
        label,
        initiatorId: socket.user.id
      });

      await createCallLog({
        roomId,
        initiatorId: socket.user.id,
        targetType,
        targetUserId,
        groupId,
        mode
      });

      if (targetType === "direct") {
        io.to(`user:${targetUserId}`).emit("call:incoming", {
          roomId,
          mode,
          targetType,
          targetUserId,
          groupId,
          label,
          fromUser: socket.user
        });
      } else if (groupId) {
        const group = await getGroupById(groupId);
        (group?.memberIds || [])
          .filter((memberId) => memberId !== socket.user.id)
          .forEach((memberId) => {
            io.to(`user:${memberId}`).emit("call:incoming", {
              roomId,
              mode,
              targetType,
              groupId,
              label,
              fromUser: socket.user
            });
          });
      }
    });

    socket.on("call:accept", async ({ roomId }, callback = () => {}) => {
      const invite = pendingCalls.get(roomId);
      if (!invite) {
        callback({ ok: false, message: "Call invite expired" });
        return;
      }

      await updateCallLog(roomId, {
        status: "active",
        startedAt: new Date(),
        $addToSet: { participantIds: socket.user.id }
      });

      io.to(`user:${invite.initiatorId}`).emit("call:accepted", {
        roomId,
        byUserId: socket.user.id
      });

      callback({ ok: true });
    });

    socket.on("call:decline", async ({ roomId }) => {
      const invite = pendingCalls.get(roomId);
      if (!invite) {
        return;
      }

      await updateCallLog(roomId, {
        status: "declined",
        endedAt: new Date()
      });

      io.to(`user:${invite.initiatorId}`).emit("call:declined", {
        roomId,
        byUserId: socket.user.id
      });
      pendingCalls.delete(roomId);
    });

    socket.on("call:join", async ({ roomId }, callback = () => {}) => {
      if (!roomId) {
        callback({ ok: false, message: "Room id is required" });
        return;
      }

      const participants = getCallParticipants(roomId);
      participants.add(socket.user.id);
      socket.join(roomId);
      await addParticipantToCall(roomId, socket.user.id);
      socket.to(roomId).emit("call:user-joined", { roomId, userId: socket.user.id });
      io.to(roomId).emit("call:participants", { roomId, participantIds: [...participants] });
      callback({ ok: true, participantIds: [...participants] });
    });

    socket.on("call:leave", ({ roomId }) => {
      if (!roomId) {
        return;
      }

      const participants = activeCalls.get(roomId);
      if (!participants) {
        return;
      }

      participants.delete(socket.user.id);
      socket.leave(roomId);
      socket.to(roomId).emit("call:participant-left", { roomId, userId: socket.user.id });

      if (!participants.size) {
        activeCalls.delete(roomId);
        pendingCalls.delete(roomId);
        updateCallLog(roomId, {
          status: "ended",
          endedAt: new Date()
        });
      } else {
        io.to(roomId).emit("call:participants", { roomId, participantIds: [...participants] });
      }
    });

    socket.on("call:signal", ({ roomId, toUserId, signal }) => {
      io.to(`user:${toUserId}`).emit("call:signal", {
        roomId,
        fromUserId: socket.user.id,
        signal
      });
    });

    socket.on("disconnect", () => {
      leaveAllCallRooms(io, socket);
      removeSocketFromUser(socket.user.id, socket.id);
      broadcastPresence(io);
    });
  });
}
