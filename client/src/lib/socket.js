import { io } from "socket.io-client";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || (import.meta.env.PROD ? undefined : "http://localhost:4000");

export function createSocket() {
  return io(SOCKET_URL, {
    withCredentials: true,
    autoConnect: false
  });
}
