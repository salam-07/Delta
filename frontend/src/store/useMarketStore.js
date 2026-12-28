import { create } from "zustand";
import toast from "react-hot-toast";
import { axiosInstance } from "../lib/axios";

function mergeQuotes(stocks, latest) {
    return stocks.map(stock => {
        const quote = latest.get(stock._id);
        if (!quote || quote.priceAt <= (stock.priceAt ?? 0)) return stock;
        return { ...stock, price: quote.price, basePrice: quote.basePrice,
            priceAt: quote.priceAt, tick: Math.sign(quote.price - stock.price) };
    });
}

let newsRequest = 0;

export const useMarketStore = create((set, get) => ({
    marketOpen: false,
    endedAt: null,
    resultsReady: false,
    isEnding: false,
    loanRate: null,
    volatility: null,

    setVolatility: async volatility => {
        try {
            const { data } = await axiosInstance.put("/admin/volatility", { volatility });
            set({ volatility: data.volatility });
            toast.success(volatility ? `Market volatility set to ±${volatility}%.` : "Market volatility off.");
            return true;
        } catch (error) {
            toast.error(error.response?.data?.message || "Could not update volatility.");
            return false;
        }
    },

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
    stocksError: false,
    newsError: false,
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

    updateMarketStatus: (isOpen, endedAt, resultsReady) => {
        // A delayed account or status request cannot reopen a finished market.
        set(state => ({
            marketOpen: !state.endedAt && !endedAt && isOpen,
            endedAt: state.endedAt ?? endedAt ?? null,
            resultsReady: state.resultsReady || !!resultsReady,
        }));
    },

    finishMarket: async () => {
        if (get().isEnding || get().resultsReady) return;
        set({ isEnding: true });
        try {
            const { data } = await axiosInstance.post("/admin/market/end", { confirm: true });
            get().updateMarketStatus(false, data.endedAt, data.resultsReady);
            await get().fetchAllStocks();
        } catch (error) {
            await get().fetchMarketStatus();
            if (!get().resultsReady) toast.error(error.response?.data?.message || "Could not verify Market End. Refresh the overview.");
        } finally {
            set({ isEnding: false });
        }
    },

    // Fetch market status from backend
    fetchMarketStatus: async () => {
        set({ isMarketStatusLoading: true });
        try {
            const res = await axiosInstance.get("/market/status");
            get().updateMarketStatus(res.data.isOpen, res.data.endedAt, res.data.resultsReady);
            set({ loanRate: res.data.loanRate, volatility: res.data.volatility ?? null });
        } catch (error) {
            toast.error("Failed to fetch market status");
            console.error("Error fetching market status:", error);
        } finally {
            set({ isMarketStatusLoading: false });
        }
    },

    // Set market status (admin only)
    setMarketStatus: async (isOpen) => {
        if (get().endedAt || get().isEnding) return;
        set({ isMarketStatusLoading: true });
        try {
            const res = await axiosInstance.put("/admin/marketstatus", { isOpen });
            get().updateMarketStatus(isOpen);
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
            set({ stocks: mergeQuotes(res.data, get().latestQuotes), stocksError: false });
        } catch (error) {
            set({ stocksError: true });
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
        const request = ++newsRequest;
        set({ isDevsLoading: true });
        try {
            const res = await axiosInstance.get("/market/viewdevs");
            if (request === newsRequest) set({ devs: res.data, newsError: false });
        } catch (error) {
            if (request !== newsRequest) return;
            set({ newsError: true });
            toast.error(error.response?.data?.message || "Failed to fetch developments");
            console.error("Error fetching developments:", error);
        } finally {
            if (request === newsRequest) set({ isDevsLoading: false });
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
