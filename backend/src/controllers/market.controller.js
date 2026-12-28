import Stock from "../models/stock.model.js";
import History from "../models/history.model.js";
import Development from "../models/development.model.js";
import Market, { DEFAULT_LOAN_RATE, DEFAULT_VOLATILITY } from "../models/market.model.js";


export const viewAllStocks = async (req, res) => {
    try {
        const query = Stock.find({});
        if (req.user.role === "admin") query.select("+basePrice");
        const stocks = await query.lean();
        res.status(200).json(stocks);
    } catch (error) {
        console.log("Error in viewAllStocks Controller", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
};

export const viewStock = async (req, res) => {
    try {
        const { id } = req.params;
        const query = Stock.findById(id);
        if (req.user.role === "admin") query.select("+basePrice");
        const stockInfo = await query.lean();
        res.status(200).json(stockInfo);
    } catch (error) {
        console.log("Error in viewStock Controller", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
};

export const viewStockHistory = async (req, res) => {
    try {
        const { id } = req.params;
        const minutes = Number(req.query.minutes ?? 10);
        if (![10, 20, 40, 60, 120].includes(minutes)) {
            return res.status(400).json({ message: "Invalid chart range." });
        }
        const now = Date.now();
        const since = new Date(now - minutes * 60000);
        // Keep the last price before the window so quiet periods are flat.
        const [prior, history] = await Promise.all([
            History.findOne({ stockId: id, createdAt: { $lt: since } })
                .sort({ createdAt: -1 }).select("price createdAt -_id").lean(),
            History.find({ stockId: id, createdAt: { $gte: since } })
                .sort({ createdAt: 1 }).select("price createdAt -_id").lean(),
        ]);
        if (prior) history.unshift(prior);
        res.set("X-Market-Time", String(now)).json(history);
    } catch (error) {
        console.log("Error in viewStockHistory controller", error);
        res.status(500).json({ error: "Internal Server Error" });
    }
};

export const getStockCompanyInfo = async (req, res) => {
    try {
        const { id } = req.params;
        const stock = await Stock.findById(id).select("ticker name companyInfo").lean();

        if (!stock) {
            return res.status(404).json({ message: "Stock not found" });
        }

        res.status(200).json({
            ticker: stock.ticker,
            name: stock.name,
            companyInfo: stock.companyInfo || ""
        });
    } catch (error) {
        console.log("Error in getStockCompanyInfo controller", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
};

// Participants only ever see published developments. A development carries the
// price changes it will trigger, so an unposted draft is pending market-moving
// news: serving it here let any participant read it early by hitting the
// endpoint directly. Administrators read drafts through /api/admin/devs.
export const viewAllDevelopments = async (req, res) => {
    try {
        const devs = await Development.find({ posted: true }).select("-stockPriceChanges -publishedTargets")
            .sort({ publishedAt: -1, createdAt: -1 }).lean();
        res.status(200).json(devs);
    } catch (error) {
        console.log("Error in viewAllDevelopments Controller", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
};

export const viewDevelopment = async (req, res) => {
    try {
        const { id } = req.params;
        const dev = await Development.findOne({ _id: id, posted: true }).select("-stockPriceChanges -publishedTargets").lean();
        if (!dev) {
            return res.status(404).json({ message: "Development not found" });
        }
        res.status(200).json(dev);

    } catch (error) {
        console.log("Error in viewDevelopment Controller", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
};

export const getMarketStatus = async (req, res) => {
    try {
        const market = await Market.findOne({}).lean();
        res.json({
            isOpen: Boolean(market?.isOpen), loanRate: market?.loanRate ?? DEFAULT_LOAN_RATE,
            ...(req.user.role === "admin" && { volatility: market?.volatility ?? DEFAULT_VOLATILITY }),
            endedAt: market?.endedAt ?? null, resultsReady: Boolean(market?.resultsReady),
        });

    } catch (error) {
        console.log("Error in getMarketStatus controller", error);
        res.status(500).json({ error: "Internal Server Error" });
    }
};
