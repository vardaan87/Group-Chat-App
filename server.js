import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import sequelize from "./config/database.js";
import userRoutes from "./routes/userRoute.js";

const app = express();
const port = process.env.PORT;

//Middlewares
app.use(express.json());

//To join static files
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use(express.static(path.join(__dirname, "public")));

app.use("/api", userRoutes);

const connection = async () => {
  try {
    await sequelize.authenticate();
    console.log("MySQL connection established.");

    await sequelize.sync();
    console.log("Database tables are ready.");

    app.listen(port, () => {
      console.log(`Server is listening on port http://localhost:${port}`);
    });
  } catch (error) {
    console.log(error);
  }
};

connection();
