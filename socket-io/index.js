import { Server } from "socket.io";
import { authenticateSocket } from "./middleware.js";
import {
  broadcastMessage,
  initializeChat,
  registerChatHandlers,
} from "./handlers/chat.js";

const attachChatSocket = (server) => {
  const io = new Server(server, { maxHttpBufferSize: 16_384 });
  initializeChat(io);
  io.use(authenticateSocket);
  io.on("connection", registerChatHandlers);
};

export { attachChatSocket, broadcastMessage };
