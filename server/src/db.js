import mongoose from "mongoose";

let connectionPromise;

export async function connectToDatabase() {
  if (connectionPromise) {
    return connectionPromise;
  }

  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error("MONGODB_URI is required in server/.env");
  }

  connectionPromise = mongoose.connect(uri, {
    dbName: process.env.MONGODB_DB_NAME || undefined
  });

  return connectionPromise;
}
