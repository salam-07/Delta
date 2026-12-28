import { money } from "../lib/format.js";
import { holdingsValue, netWorth } from "../lib/valuation.js";
import { create } from "zustand";
import toast from "react-hot-toast";
import { axiosInstance } from "../lib/axios.js";
import { useMarketStore } from "./useMarketStore.js";
import { playTradeSuccessSound } from "../lib/audio.js";

/**
 * Every participant is credited this much cash at signup, so it is the basis
 * for profit and loss. Mirrors the `balance` default in
 * `backend/src/models/user.model.js` — `getProfitLoss` and
 * `getProfitLossPercentage` previously used 3000 and 1000 for the same figure,
 * which reported every return at three times its real value.
 */
const STARTING_CASH = 3000;

const emptyAccount = {
    balance: 0, portfolio: [], loan: null, loanHistory: [], debt: 0, terms: null,
    revision: -1, accountError: false, isUpdatingLoan: false, pendingDividends: [],
};

let session = 0;

export const useTradeStore = create((set, get) => ({
    // State
    ...emptyAccount,
    tradeHistory: [],
    historyError: false,
    portfolioStock: null,

    // Loading states
    isLoadingHistory: false,
    isLoadingPortfolioStock: false,
    isTrading: false, // For buy/sell operations

    // Trade Actions
    buyStock: async (ticker, amount) => {
        set({ isTrading: true });
        try {
            const res = await axiosInstance.post("/trade/buy", {
                ticker,
                amount: Number(amount)
            });

            toast.success(`Bought ${amount} ${ticker} at ${money(res.data.tradePrice)} · ${money(res.data.total)} total`);

            // Play success sound effect
            playTradeSuccessSound();

            await get().refreshAccount();

            return res.data;
        } catch (error) {
            const errorMessage = error.response?.data?.message || "Failed to buy stock";
            toast.error(errorMessage);
            console.error("Error buying stock:", error);
            await get().refreshAccount();
            return null;
        } finally {
            set({ isTrading: false });
        }
    },

    sellStock: async (ticker, amount) => {
        set({ isTrading: true });
        try {
            const res = await axiosInstance.post("/trade/sell", {
                ticker,
                amount: Number(amount)
            });

            toast.success(`Sold ${amount} ${ticker} at ${money(res.data.tradePrice)} · ${money(res.data.total)} total`);

            // Play success sound effect
            playTradeSuccessSound();

            await get().refreshAccount();

            return res.data;
        } catch (error) {
            const errorMessage = error.response?.data?.message || "Failed to sell stock";
            toast.error(errorMessage);
            console.error("Error selling stock:", error);
            await get().refreshAccount();
            return null;
        } finally {
            set({ isTrading: false });
        }
    },

    // Cash, holdings and debt must come from the same account revision.
    applyAccount: (data, requestSession) => {
        if (requestSession !== session || data.revision < get().revision) return;
        const { marketOpen, endedAt, resultsReady, loan, ...account } = data;
        useMarketStore.getState().updateMarketStatus(marketOpen, endedAt, resultsReady);
        const market = useMarketStore.getState();
        if (market.resultsReady && !resultsReady) return;
        const previous = get().loan;
        if (previous && !loan && account.loanHistory[0]?.automatic) {
            toast.success("Loan repaid automatically.");
        }
        // Notify once per open-trading interval, even when the participant changes tabs.
        if (loan && !market.endedAt) {
            const period = Math.floor((loan.termMs - loan.remainingMs) / account.terms.reminderMs);
            const last = previous?._id === loan._id ? previous.lastReminder : 0;
            loan.lastReminder = Math.max(period, last);
            if (period > last) {
                const message = loan.status === "overdue"
                    ? `Loan overdue. Repay ${money(loan.repayment)} before the next collection attempt.`
                    : `Repay ${money(loan.repayment)} in ${Math.ceil(loan.remainingMs / 60000)} trading minutes.`;
                toast(message, { duration: 10000, id: "loan-reminder" });
            }
        } else if (previous) {
            toast.dismiss("loan-reminder");
        }
        set({
            ...account, accountError: false,
            loan: loan && { ...loan, syncedAt: Date.now(), running: market.marketOpen },
        });
        useMarketStore.setState({ loanRate: account.terms.rate });
    },

    refreshAccount: async () => {
        const requestSession = session;
        try {
            const { data } = await axiosInstance.get("/trade/account");
            get().applyAccount(data, requestSession);
        } catch {
            if (requestSession === session) set({ accountError: true });
        }
    },

    removeDividendNotice: id => set(state => ({
        pendingDividends: state.pendingDividends.filter(item => item._id !== id),
    })),

    dismissDividend: async id => {
        const requestSession = session;
        try {
            await axiosInstance.delete(`/trade/dividends/${id}/notice`);
            if (requestSession === session) get().removeDividendNotice(id);
        } catch {
            toast.error("Couldn’t dismiss this dividend. Try again.");
        }
    },

    updateLoan: async (loanId, amount, rate) => {
        if (get().isUpdatingLoan) return;
        const requestSession = session;
        set({ isUpdatingLoan: true });
        try {
            const url = loanId ? `/trade/loans/${loanId}/repay` : "/trade/loans";
            const { data } = await axiosInstance.post(url, loanId ? {} : { amount, rate });
            get().applyAccount(data, requestSession);
            toast.success(loanId ? "Loan repaid." : "Loan added to cash.");
        } catch (error) {
            toast.error(error.response?.data?.message || "Unable to confirm. Check your loan status.");
            await get().refreshAccount();
        } finally {
            set({ isUpdatingLoan: false });
        }
    },

    // Trade History
    viewHistory: async () => {
        set({ isLoadingHistory: true });
        try {
            const res = await axiosInstance.get("/trade/history");
            const tradeHistory = res.data || [];

            set({ tradeHistory, historyError: false });
            return tradeHistory;
        } catch (error) {
            console.error("Error fetching trade history:", error);
            toast.error("Failed to fetch trade history");
            set({ historyError: true });
            return [];
        } finally {
            set({ isLoadingHistory: false });
        }
    },

    // Portfolio Stock Details
    viewPortfolioStock: async (ticker) => {
        set({ isLoadingPortfolioStock: true, portfolioStock: null });
        try {
            const res = await axiosInstance.get(`/trade/view-portfolio-stock/${ticker}`);
            const portfolioStock = res.data?.stock || null;

            set({ portfolioStock });
            return portfolioStock;
        } catch (error) {
            console.error("Error fetching portfolio stock:", error);
            const errorMessage = error.response?.data?.message || "Failed to fetch stock details";
            toast.error(errorMessage);
            set({ portfolioStock: null });
            return null;
        } finally {
            set({ isLoadingPortfolioStock: false });
        }
    },

    // Helper Methods
    getPortfolioValue: () => holdingsValue(get().portfolio, useMarketStore.getState().stocks),

    getStockInPortfolio: (ticker) => {
        const { portfolio } = get();
        return portfolio.find(stock => stock.ticker === ticker) || null;
    },

    getTotalInvested: () => {
        const { portfolio } = get();
        return portfolio.reduce((total, stock) => {
            const investedValue = (stock.amount || 0) * (stock.tradePrice || 0);
            return total + investedValue;
        }, 0);
    },

    getNetWorth: () => netWorth(get(), get().getPortfolioValue()),

    getProfitLoss: () => get().getNetWorth() - STARTING_CASH,

    getProfitLossPercentage: () => (get().getProfitLoss() / STARTING_CASH) * 100,

    // Reset Methods
    resetTradeStore: () => {
        session++;
        toast.dismiss("loan-reminder");
        set({ ...emptyAccount, historyError: false, tradeHistory: [], portfolioStock: null, isTrading: false });
    },
}));
