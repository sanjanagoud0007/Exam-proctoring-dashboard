import { io } from "socket.io-client";

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL || "http://localhost:5000";

/**
 * Create a Socket.IO client that authenticates via the JWT stored in localStorage.
 * The auth callback is evaluated on every (re)connection attempt so a token
 * refresh is picked up automatically.
 *
 * @returns {import("socket.io-client").Socket}
 */
export const createSocket = () =>
  io(SOCKET_URL, {
    auth: (cb) => {
      let token = null;
      try {
        const raw = localStorage.getItem("userInfo");
        if (raw) {
          const userInfo = JSON.parse(raw);
          token = userInfo?.token || null;
        }
      } catch {
        /* corrupted storage — connect without token so server rejects cleanly */
      }
      cb({ token });
    },
    reconnectionAttempts: 5,
    reconnectionDelay: 2000,
  });

export default createSocket;
