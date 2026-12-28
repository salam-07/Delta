import { create } from "zustand";
import { io } from "socket.io-client";
import { useMarketStore } from "./useMarketStore.js";
import { axiosInstance } from "../lib/axios.js";
import toast from "react-hot-toast";

const BASE_URL = new URL(axiosInstance.defaults.baseURL, window.location.origin).origin;

export const useSocketStore = create((set, get) => ({
    socket: null,
    onlineUsers: [],
    isConnected: false,

    // Connect to socket
    connectSocket: (userId) => {
        if (!userId || get().socket) return;

        const socket = io(BASE_URL, { withCredentials: true });

        let connectedOnce = false;
        socket.on("connect", () => {
            // A market can end between the initial page read and the handshake.
            useMarketStore.getState().fetchMarketStatus();
            if (connectedOnce) useMarketStore.getState().fetchAllStocks();
            connectedOnce = true;
            console.log("Connected to server");
            set({ isConnected: true });
        });

        socket.on("disconnect", () => {
            console.log("Disconnected from server");
            set({ isConnected: false });
        });

        // Listen for online users updates
        socket.on("getOnlineUsers", (userIds) => {
            set({ onlineUsers: userIds });
        });

        socket.on("stockPricesUpdated", quotes => useMarketStore.getState().applyQuotes(quotes));
        socket.on("listingsChanged", () => useMarketStore.getState().fetchAllStocks());
        socket.on("developmentsChanged", () => {
            if (window.location.pathname.startsWith("/user")) useMarketStore.getState().fetchAllDev();
        });
        socket.on("loanRateChanged", ({ loanRate }) => useMarketStore.setState({ loanRate }));
        socket.on("volatilityChanged", ({ volatility }) => useMarketStore.setState({ volatility }));

        socket.on("marketEnded", ({ endedAt }) => {
            useMarketStore.getState().updateMarketStatus(false, endedAt, true);
            useMarketStore.getState().fetchAllStocks();
        });

        socket.on("marketStatusChanged", (data) => {
            useMarketStore.getState().updateMarketStatus(data.isOpen);
            toast.success(data.message, {
                duration: 4000,
            });
        });

        set({ socket });
    },

    // Disconnect socket
    disconnectSocket: () => {
        const socket = get().socket;
        if (socket) {
            socket.disconnect();
        }
        set({ socket: null, isConnected: false, onlineUsers: [] });
    },

    // Get online users count
    getOnlineUsersCount: () => {
        return get().onlineUsers.length;
    },

    // Check if user is online
    isUserOnline: (userId) => {
        return get().onlineUsers.includes(userId);
    }
}));
