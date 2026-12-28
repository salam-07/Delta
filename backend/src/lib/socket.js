import { Server } from "socket.io";
import http from "http";
import express from "express";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import User from "../models/user.model.js";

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
export const onlineParticipants = new Set();
const cookies = cookieParser();
io.use((socket, next) => cookies(socket.request, {}, next));

io.use(async (socket, next) => {
    try {
        const { userId } = jwt.verify(socket.request.cookies.jwt, process.env.JWT_SECRET);
        const user = await User.findById(userId).select("role").lean();
        if (!user) return next(new Error("Unknown account"));
        socket.data.userId = String(user._id);
        socket.data.admin = user.role === "admin";
        next();
    } catch {
        next(new Error("Sign in to connect"));
    }
});

// Coalesce classroom sign-ins. Only the admin screens need roster IDs.
let rosterTimer;
function publishRoster() {
    if (rosterTimer) return;
    rosterTimer = setTimeout(() => {
        rosterTimer = null;
        io.to("admins").emit("getOnlineUsers", [...onlineParticipants]);
    }, 200);
}

io.on("connection", (socket) => {
    const { userId, admin } = socket.data;
    const room = `account:${userId}`;
    socket.join(room);
    if (admin) {
        socket.join("admins");
        socket.emit("getOnlineUsers", [...onlineParticipants]);
        return;
    }
    if (!onlineParticipants.has(userId)) {
        onlineParticipants.add(userId);
        publishRoster();
    }
    socket.on("disconnect", () => {
        if (!io.sockets.adapter.rooms.has(room)) {
            onlineParticipants.delete(userId);
            publishRoster();
        }
    });
});

export function emitQuotes(quotes) {
    io.to("admins").emit("stockPricesUpdated", quotes);
    io.except("admins").emit("stockPricesUpdated", quotes.map(({ stockId, price, priceAt }) => ({ stockId, price, priceAt })));
}

// Helper function to emit to specific user
export function emitToUser(userId, event, data) {
    io.to(`account:${userId}`).emit(event, data);
}

// Helper function to emit to all users
export function emitToAll(event, data) {
    io.emit(event, data);
}

export { io, app, server };
