import { Sequelize } from "sequelize";

const sequelize = new Sequelize("group_chat", "root", "Vardaan@870", {
  host: "localhost",
  dialect: "mysql",
  logging: false,
});

export default sequelize;
