import "dotenv/config";
import express from "express";
import { createServer } from "node:http";
import path from "path";
import { fileURLToPath } from "url";
import { CronJob } from "cron";
import sequelize from "./config/database.js";
import {
  archiveOldChatMessages,
  ensureChatMessageArchiveIndex,
} from "./services/chatArchiveService.js";
import { attachChatSocket } from "./socket-io/index.js";
import userRoutes from "./routes/userRoute.js";

const app = express();
const server = createServer(app);
const port = process.env.PORT || 3000;

const chatArchiveJob = CronJob.from({
  cronTime: "0 0 * * *",
  onTick: async () => {
    try {
      const archivedCount = await archiveOldChatMessages();
      console.info(`Archived ${archivedCount} old chat messages.`);
    } catch (error) {
      console.error("Unable to archive old chat messages:", error);
    }
  },
  start: false,
  timeZone: process.env.CHAT_ARCHIVE_TIME_ZONE || "Asia/Kolkata",
  waitForCompletion: true,
});

//Middlewares
app.use(express.json());

//To join static files
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use(express.static(path.join(__dirname, "public")));

app.use("/api", userRoutes);
app.set("io", attachChatSocket(server));

const connection = async () => {
  try {
    await sequelize.authenticate();
    console.log("MySQL connection established.");

    await sequelize.sync();
    await ensureChatMessageArchiveIndex();
    console.log("Database tables are ready.");

    chatArchiveJob.start();
    console.log("Chat message archiving is scheduled for midnight.");

    server.listen(port, () => {
      console.log(`Server is listening on port http://localhost:${port}`);
    });
  } catch (error) {
    console.log(error);
  }
};

connection();
