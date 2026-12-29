if (process.env.NODE_ENV !== "production") {
  require("dns").setServers(["8.8.8.8", "1.1.1.1"]);
}
const mongoose = require("mongoose");

async function connectDB() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI || "mongodb://127.0.0.1:27017/yellow_ochre_gas";
  mongoose.set("strictQuery", true);
  await mongoose.connect(uri);
  return mongoose.connection;
}

module.exports = connectDB;
