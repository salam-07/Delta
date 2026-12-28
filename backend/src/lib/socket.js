import { Server } from "socket.io";
import http from "http";
import express from "express";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
    cors: {
        origin: ["http://localhost:5173"],
        credentials: true
    },
});

// A signed session owns the room. Every open tab gets the refresh signal,
// while balances and dividend amounts stay on the authenticated account API.
const online = new Set();
const cookies = cookieParser();
io.use((socket, next) => cookies(socket.request, {}, next));

io.on("connection", (socket) => {
    let userId;
    try {
        userId = jwt.verify(socket.request.cookies.jwt, process.env.JWT_SECRET).userId;
    } catch {
        return;
    }
    const room = `account:${userId}`;
    socket.join(room);
    online.add(userId);
    io.emit("getOnlineUsers", [...online]);
    socket.on("disconnect", () => {
        if (!io.sockets.adapter.rooms.has(room)) {
            online.delete(userId);
            io.emit("getOnlineUsers", [...online]);
        }
    });
});

// Helper function to emit to specific user
export function emitToUser(userId, event, data) {
    io.to(`account:${userId}`).emit(event, data);
}

// Helper function to emit to all users
export function emitToAll(event, data) {
    io.emit(event, data);
}

export { io, app, server };
