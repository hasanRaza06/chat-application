import "dotenv/config";
import http from "http";
import path from "path";
import bcrypt from "bcryptjs";
import MongoStore from "connect-mongo";
import cors from "cors";
import express from "express";
import session from "express-session";
import helmet from "helmet";
import { Server } from "socket.io";
import { connectToDatabase } from "./db.js";
import {
  buildWorkspaceForUser,
  addMembersToGroup,
  createGroup,
  createUser,
  deleteGroup,
  ensureAdminByEmail,
  findUserByEmail,
  findUserById,
  getDirectMessages,
  getGroupById,
  getGroupMessages,
  getUserWithPasswordById,
  getUsers,
  removeMemberFromGroup,
  updateGroup,
  sanitizeUser
} from "./services/dataServiceDb.js";
import { requireAdmin, requireAuth } from "./middleware/auth.js";
import { registerSocketHandlers } from "./services/socketService.js";
import { buildAttachment, upload } from "./services/uploadService.js";

const app = express();
const server = http.createServer(app);

const sessionMiddleware = session({
  secret: process.env.SESSION_SECRET || "dev-secret-change-me",
  store: MongoStore.create({
    mongoUrl: process.env.MONGODB_URI,
    dbName: process.env.MONGODB_DB_NAME || undefined
  }),
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: false,
    maxAge: 1000 * 60 * 60 * 24 * 7
  }
});

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true
  })
);
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(express.json());
app.use(sessionMiddleware);
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

app.get("/api/health", (_, res) => {
  res.json({ status: "ok" });
});

app.post("/api/auth/signup", async (req, res) => {
  const { name, email, password } = req.body;

  if (!name?.trim() || !email?.trim() || !password?.trim()) {
    return res.status(400).json({ message: "Name, email, and password are required" });
  }

  const existingUser = await findUserByEmail(email);
  if (existingUser) {
    return res.status(409).json({ message: "Email is already registered" });
  }

  const users = await getUsers();
  const configuredAdminEmail = process.env.ADMIN_EMAIL?.toLowerCase();
  const isAdmin =
    (configuredAdminEmail && configuredAdminEmail === email.toLowerCase()) ||
    (!users.length && !(await ensureAdminByEmail(email)));

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await createUser({
    name: name.trim(),
    email,
    passwordHash,
    isAdmin
  });

  req.session.userId = user.id;
  req.session.user = user;

  res.status(201).json({
    message: "Account created",
    workspace: await buildWorkspaceForUser(user)
  });
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body;
  const user = await findUserByEmail(email || "");

  if (!user) {
    return res.status(401).json({ message: "Invalid credentials" });
  }

  const storedUser = await getUserWithPasswordById(user.id);
  const isValidPassword = await bcrypt.compare(password || "", storedUser.passwordHash);

  if (!isValidPassword) {
    return res.status(401).json({ message: "Invalid credentials" });
  }

  req.session.userId = user.id;
  req.session.user = sanitizeUser(storedUser);

  res.json({
    message: "Welcome back",
    workspace: await buildWorkspaceForUser(req.session.user)
  });
});

app.post("/api/auth/logout", requireAuth, (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("connect.sid");
    res.json({ message: "Logged out" });
  });
});

app.get("/api/auth/me", requireAuth, async (req, res) => {
  const user = await findUserById(req.session.userId);
  req.session.user = user;
  res.json(await buildWorkspaceForUser(user));
});

app.get("/api/users", requireAuth, async (req, res) => {
  const workspace = await buildWorkspaceForUser(req.session.user);
  res.json(workspace.users);
});

app.get("/api/groups", requireAuth, async (req, res) => {
  const workspace = await buildWorkspaceForUser(req.session.user);
  res.json(workspace.groups);
});

app.get("/api/history/calls", requireAuth, async (req, res) => {
  const workspace = await buildWorkspaceForUser(req.session.user);
  res.json(workspace.callHistory);
});

app.get("/api/chats/direct/:userId", requireAuth, async (req, res) => {
  res.json(await getDirectMessages(req.session.userId, req.params.userId));
});

app.get("/api/chats/group/:groupId", requireAuth, async (req, res) => {
  const group = await getGroupById(req.params.groupId);
  if (!group || !group.memberIds.includes(req.session.userId)) {
    return res.status(404).json({ message: "Group not found" });
  }

  res.json(await getGroupMessages(req.params.groupId));
});

app.post("/api/groups", requireAuth, requireAdmin, async (req, res) => {
  const { name, description, memberIds } = req.body;

  if (!name?.trim()) {
    return res.status(400).json({ message: "Group name is required" });
  }

  const users = await getUsers();
  const validMemberIds = [...new Set([...(memberIds || []), req.session.userId])].filter((id) =>
    users.some((user) => String(user._id) === id)
  );

  const group = await createGroup({
    name: name.trim(),
    description: description?.trim() || "",
    memberIds: validMemberIds,
    createdBy: req.session.userId
  });

  res.status(201).json(group);
});

app.patch("/api/groups/:groupId", requireAuth, requireAdmin, async (req, res) => {
  const group = await updateGroup(req.params.groupId, req.body);
  res.json(group);
});

app.post("/api/groups/:groupId/members", requireAuth, requireAdmin, async (req, res) => {
  const users = await getUsers();
  const memberIds = (req.body.memberIds || []).filter((id) => users.some((user) => String(user._id) === id));
  const group = await addMembersToGroup(req.params.groupId, memberIds);
  res.json(group);
});

app.delete("/api/groups/:groupId/members/:memberId", requireAuth, requireAdmin, async (req, res) => {
  const group = await removeMemberFromGroup(req.params.groupId, req.params.memberId);
  res.json(group);
});

app.delete("/api/groups/:groupId", requireAuth, requireAdmin, async (req, res) => {
  await deleteGroup(req.params.groupId);
  res.json({ message: "Group deleted" });
});

app.post("/api/uploads", requireAuth, upload.array("files"), async (req, res) => {
  res.status(201).json({
    attachments: (req.files || []).map((file) => buildAttachment(file, req))
  });
});

app.get("/api/admin/users", requireAuth, requireAdmin, async (_, res) => {
  const users = await getUsers();
  res.json(users.map(sanitizeUser));
});

// Serve frontend in production
if (process.env.NODE_ENV === "production") {
  const clientDistPath = path.join(process.cwd(), "../client/dist");
  app.use(express.static(clientDistPath));

  app.get("*", (req, res) => {
    res.sendFile(path.join(clientDistPath, "index.html"));
  });
}

const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true
  }
});

io.use((socket, next) => {
  sessionMiddleware(socket.request, {}, async () => {
    const userId = socket.request.session?.userId;

    if (!userId) {
      return next(new Error("Unauthorized"));
    }

    const user = await findUserById(userId);
    if (!user) {
      return next(new Error("Unauthorized"));
    }

    socket.user = user;
    next();
  });
});

registerSocketHandlers(io);

const port = Number(process.env.PORT) || 4000;
connectToDatabase()
  .then(() => {
    server.listen(port, () => {
      console.log(`Server running on http://localhost:${port}`);
    });
  })
  .catch((error) => {
    console.error("Database connection failed", error);
    process.exit(1);
  });
