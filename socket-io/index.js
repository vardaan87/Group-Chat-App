import { Server } from "socket.io";
import { authenticateSocket } from "./middleware.js";
import {
  broadcastMessage,
  initializeChat,
  registerChatHandlers,
} from "./handlers/chat.js";
import {
  initializePersonalChat,
  registerPersonalChatHandlers,
} from "./handlers/personalChat.js";

const attachChatSocket = (server) => {
  const io = new Server(server, { maxHttpBufferSize: 16_384 });
  initializeChat(io);
  initializePersonalChat(io);
  io.use(authenticateSocket);
  io.on("connection", (socket) => {
    registerChatHandlers(socket);
    registerPersonalChatHandlers(socket);
  });
  return io;
};

export { attachChatSocket, broadcastMessage };
