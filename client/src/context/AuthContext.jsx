import { createContext, useContext, useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { createSocket } from "../lib/socket.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const socketRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [workspace, setWorkspace] = useState({
    user: null,
    users: [],
    groups: [],
    callHistory: []
  });
  const [onlineUserIds, setOnlineUserIds] = useState([]);

  useEffect(() => {
    if (!socketRef.current) {
      socketRef.current = createSocket();
    }

    const socket = socketRef.current;
    const handlePresence = ({ onlineUserIds: ids }) => setOnlineUserIds(ids);

    socket.on("presence:update", handlePresence);
    return () => socket.off("presence:update", handlePresence);
  }, []);

  useEffect(() => {
    async function bootstrap() {
      try {
        const data = await api.get("/auth/me");
        setWorkspace(data);
        socketRef.current.connect();
      } catch {
        socketRef.current?.disconnect();
      } finally {
        setLoading(false);
      }
    }

    bootstrap();
  }, []);

  const login = async (payload) => {
    const data = await api.post("/auth/login", payload);
    setWorkspace(data.workspace);
    socketRef.current.connect();
  };

  const signup = async (payload) => {
    const data = await api.post("/auth/signup", payload);
    setWorkspace(data.workspace);
    socketRef.current.connect();
  };

  const logout = async () => {
    await api.post("/auth/logout", {});
    socketRef.current.disconnect();
    setWorkspace({ user: null, users: [], groups: [], callHistory: [] });
    setOnlineUserIds([]);
  };

  const refreshWorkspace = async () => {
    const data = await api.get("/auth/me");
    setWorkspace(data);
    return data;
  };

  return (
    <AuthContext.Provider
      value={{
        ...workspace,
        loading,
        login,
        signup,
        logout,
        refreshWorkspace,
        socket: socketRef.current,
        onlineUserIds,
        isAuthenticated: Boolean(workspace.user)
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
