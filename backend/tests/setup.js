import http from "node:http";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "../app.js";
import { initSocket } from "../sockets/socket.js";
import User from "../models/UserModel.js";
import generateToken from "../utils/generateToken.js";

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-key-123456";
process.env.JWT_EXPIRES_IN = "1d";
process.env.NODE_ENV = "test";
process.env.DEBOUNCE_MS = "1500";
process.env.AUTO_APPROVE_STUDENTS = "true";

let mongod = null;
let server = null;
let io = null;
let app = null;
let baseUrl = "";

export async function startTestEnv() {
  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  await mongoose.connect(uri);

  const created = createApp();
  app = created.app;
  server = http.createServer(app);
  io = initSocket(server);

  await new Promise((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });

  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;

  return { app, server, io, baseUrl, port };
}

export async function resetDb() {
  const collections = mongoose.connection.collections;
  await Promise.all(
    Object.values(collections).map((c) => c.deleteMany({}))
  );
}

export async function stopTestEnv() {
  if (io) {
    await new Promise((resolve) => io.close(() => resolve()));
    io = null;
  }
  if (server) {
    await new Promise((resolve) => server.close(() => resolve()));
    server = null;
  }
  await mongoose.disconnect();
  if (mongod) {
    await mongod.stop();
    mongod = null;
  }
}

export async function createUserWithToken({
  name,
  email,
  password = "Password@123",
  role = "student",
  approved = true,
}) {
  const user = await User.create({
    name,
    email,
    password,
    role,
    approved,
  });
  const token = generateToken(user);
  return { user, token };
}
