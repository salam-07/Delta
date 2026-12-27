import { create } from "zustand";
import toast from "react-hot-toast";
import { axiosInstance } from "../lib/axios";

function mergeQuotes(stocks, latest) {
    return stocks.map(stock => {
        const quote = latest.get(stock._id);
        if (!quote || quote.priceAt <= (stock.priceAt ?? 0)) return stock;
        return { ...stock, price: quote.price, priceAt: quote.priceAt, tick: Math.sign(quote.price - stock.price) };
    });
}

export const useMarketStore = create((set, get) => ({
    marketOpen: false,
    loanRate: null,

    setLoanRate: async (rate) => {
        try {
            const { data } = await axiosInstance.put("/admin/loan-rate", { rate });
            set({ loanRate: data.loanRate });
            toast.success(`New loans now use ${data.loanRate}% interest.`);
            return true;
        } catch (error) {
            toast.error(error.response?.data?.message || "Could not update the loan rate.");
            return false;
        }
    },
    isMarketStatusLoading: false,

    stocks: [],
    isStocksLoading: false,

    devs: [],
    dev: null,
    isDevsLoading: false,
    isDevLoading: false,

    // One state change per batch. A late HTTP snapshot must never roll back
    // a tick that arrived while the request was in flight.
    latestQuotes: new Map(),
    applyQuotes: quotes => {
        const latest = get().latestQuotes;
        for (const quote of quotes) {
            if ((latest.get(quote.stockId)?.priceAt ?? 0) < quote.priceAt) latest.set(quote.stockId, quote);
        }
        set({ stocks: mergeQuotes(get().stocks, latest) });
    },

    updateMarketStatus: (isOpen) => {
        set({ marketOpen: isOpen });
    },

    // Fetch market status from backend
    fetchMarketStatus: async () => {
        set({ isMarketStatusLoading: true });
        try {
            const res = await axiosInstance.get("/market/status");
            set({ marketOpen: res.data.isOpen, loanRate: res.data.loanRate });
        } catch (error) {
            toast.error("Failed to fetch market status");
            console.error("Error fetching market status:", error);
        } finally {
            set({ isMarketStatusLoading: false });
        }
    },

    // Set market status (admin only)
    setMarketStatus: async (isOpen) => {
        set({ isMarketStatusLoading: true });
        try {
            const res = await axiosInstance.put("/admin/marketstatus", { isOpen });
            set({ marketOpen: isOpen });
            toast.success(res.data.message);
        } catch (error) {
            toast.error(error.response?.data?.message || "Failed to change market status");
            console.error("Error setting market status:", error);
        } finally {
            set({ isMarketStatusLoading: false });
        }
    },

    // Toggle market status (admin only)
    toggleMarketStatus: async () => {
        const { marketOpen, setMarketStatus, fetchMarketStatus } = get();
        await setMarketStatus(!marketOpen);
        // Refresh the market status from backend to ensure consistency
        await fetchMarketStatus();
    },

    fetchAllStocks: async () => {
        set({ isStocksLoading: true });
        try {
            const res = await axiosInstance.get("/market/viewstocks");
            set({ stocks: mergeQuotes(res.data, get().latestQuotes) });
        } catch (error) {
            toast.error(error.response?.data?.message || "Failed to fetch stocks");
            console.error("Error fetching stocks:", error);
        } finally {
            set({ isStocksLoading: false });
        }
    },

    fetchStockCompanyInfo: async (stockId) => {
        try {
            const res = await axiosInstance.get(`/market/company-info/${stockId}`);
            return res.data;
        } catch (error) {
            console.error("Error fetching company info:", error);
            return { companyInfo: "" };
        }
    },

    fetchAllDev: async () => {
        set({ isDevsLoading: true });
        try {
            const res = await axiosInstance.get("/market/viewdevs");
            set({ devs: res.data });
        } catch (error) {
            toast.error(error.response?.data?.message || "Failed to fetch developments");
            console.error("Error fetching developments:", error);
        } finally {
            set({ isDevsLoading: false });
        }
    },

    fetchDev: async (devId) => {
        set({ isDevLoading: true });
        try {
            const res = await axiosInstance.get(`/market/viewdev/${devId}`);
            set({ dev: res.data });
        } catch (error) {
            set({ dev: null });
            toast.error(error.response?.data?.message || "Failed to fetch development");
            console.error("Error fetching development:", error);
        } finally {
            set({ isDevLoading: false });
        }
    },

    /**
     * The admin variants of the two reads above.
     * `/market/viewdevs` and `/market/viewdev/:id` are filtered to published
     * developments — a draft carries the price changes it will trigger, so it is
     * market-moving news participants must not read early. The admin portal
     * needs drafts, so it reads from the admin routes instead.
     */
    fetchAllDevsAsAdmin: async () => {
        set({ isDevsLoading: true });
        try {
            const res = await axiosInstance.get("/admin/devs");
            set({ devs: res.data });
        } catch (error) {
            toast.error(error.response?.data?.message || "Failed to fetch developments");
            console.error("Error fetching developments:", error);
        } finally {
            set({ isDevsLoading: false });
        }
    },

    fetchDevAsAdmin: async (devId) => {
        set({ isDevLoading: true });
        try {
            const res = await axiosInstance.get(`/admin/dev/${devId}`);
            set({ dev: res.data });
        } catch (error) {
            set({ dev: null });
            toast.error(error.response?.data?.message || "Failed to fetch development");
            console.error("Error fetching development:", error);
        } finally {
            set({ isDevLoading: false });
        }
    },

}));
