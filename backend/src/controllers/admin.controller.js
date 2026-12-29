import { isObjectIdOrHexString } from "mongoose";
import { SPEEDS } from "../lib/pricePath.js";
import { priceWrite, setManualPrice, startMoves, stopMoves, applyVolatility, syncPriceClock } from "../lib/priceEngine.js";
import Stock from "../models/stock.model.js";
import User from "../models/user.model.js";
import Development from "../models/development.model.js";
import History from "../models/history.model.js";
import Trade from "../models/trade.model.js";
import { cents, changeMarketStatus, settleDueLoans } from "../lib/loans.js";
import Market, { DEFAULT_LOAN_RATE } from "../models/market.model.js";
import { emitToAll, io } from "../lib/socket.js";
import { suggest } from "../lib/tvNews.js";

export const createStock = async (req, res) => {

    const { ticker, name, price } = req.body; // takes ticker, name, price
    try {
        // validation checks

        // if any field empty
        if (!ticker || !name || price == null) {
            return res.status(400).json({ message: "All fields required" });
        }
        if (!Number.isFinite(price) || price < 0.01 || cents(price) !== price || !Number.isSafeInteger(Math.round(price * 100))) {
            return res.status(400).json({ message: "Enter a positive price with up to two decimal places." });
        }

        // check if stock ticker already exists
        const stock = await Stock.findOne({ ticker }).lean();

        // if stock already exists, then show message
        if (stock) return res.status(400).json({ message: "Stock already exists" });

        // create new stock
        const newStock = new Stock(
            {
                ticker: ticker,
                name: name,
                openingPrice: price,
                basePrice: price,
                price: price,
            }
        );

        const newHistory = new History(
            {
                stockId: newStock._id,
                price: price
            }
        );

        if (newStock) {
            await newStock.save();
            await newHistory.save();
            emitToAll("listingsChanged");
            res.status(201).json({
                _id: newStock._id,
                ticker: newStock.ticker,
                name: newStock.name,
                price: newStock.price,
            });

        } else {
            res.status(400).json({ message: "Invalid Stock Data" });
        }

    } catch (error) {
        console.log("Error in createStock controller", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
};

export const updatePrice = async (req, res) => {
    try {
        const { newPrice, speed } = req.body;
        const { id } = req.params;
        const price = cents(Number(newPrice));
        if (!isObjectIdOrHexString(id) || !Number.isSafeInteger(Math.round(price * 100)) || price < 0.01) {
            return res.status(400).json({ message: "Enter a positive price." });
        }
        if (speed !== undefined && (typeof speed !== "string" || !Object.hasOwn(SPEEDS, speed) || price !== newPrice)) {
            return res.status(400).json({ message: "Choose a pace and a price with up to two decimal places." });
        }
        const updatedStock = await priceWrite(async () => {
            if (speed === undefined) return setManualPrice(id, price);
            const prices = await startMoves({ stockPriceChanges: [{ stockId: id, newPrice: price, speed }] });
            if (prices.has(id.toLowerCase())) return { _id: id, price: prices.get(id.toLowerCase()), newPrice: price, speed };
        });
        if (!updatedStock) return res.status(404).json({ message: "Stock not found." });

        emitToAll("priceMovesChanged");
        res.status(200).json(updatedStock);

    } catch (error) {
        console.log("error in updatePrice", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
};

// Only administrators can see destinations. Clients advance the countdown
// from the same priceAt ticks as the trading screens, without polling.
export const showPriceMoves = async (_req, res) => {
    const stocks = await Stock.find({ "movement.nextAt": { $exists: true } }).select("+movement").lean();
    res.json(stocks.map(({ _id, movement: { developmentId, prices, startedAt } }) => ({
        stockId: _id, developmentId, target: prices.at(-1), startedAt, endsAt: startedAt + prices.length * 1000,
    })));
};

export const deleteStock = async (req, res) => {
    try {
        const { id } = req.params;
        const deletedStock = await priceWrite(() => Stock.findByIdAndDelete(id));
        if (!deletedStock) return res.status(404).json({ message: "Stock not found" });

        emitToAll("listingsChanged");
        res.status(200).json({ message: "Stock Deleted!" });
    } catch (error) {
        console.error("Error in deleteStock controller", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
};

async function validTargets(changes) {
    if (!Array.isArray(changes)) return false;
    if (!changes.length) return true;
    if (changes.some(change => !isObjectIdOrHexString(change?.stockId) ||
        !Number.isFinite(change.newPrice) || change.newPrice < 0.01 || cents(change.newPrice) !== change.newPrice ||
        (change.speed !== undefined && (typeof change.speed !== "string" || !Object.hasOwn(SPEEDS, change.speed))))) return false;
    const stocks = await Stock.find({ _id: { $in: changes.map(c => c.stockId) } }).select("ticker").lean();
    const tickers = new Map(stocks.map(stock => [String(stock._id), stock.ticker]));
    return stocks.length === changes.length && changes.every(c => tickers.get(c.stockId) === c.ticker);
}

export const newDevelopment = async (req, res) => {
    try {
        const { title, content, stockPriceChanges = [] } = req.body;
        if (!title || !content) {
            return res.status(400).json({ message: "Title and content are required" });
        }

        // check if development already exists
        const development = await Development.findOne({ title }).lean();

        // if development already exists, then show message
        if (development) return res.status(400).json({ message: "Development already exists" });

        if (!await validTargets(stockPriceChanges)) {
            return res.status(400).json({ message: "Choose a listed stock, a positive price with up to two decimal places and a valid speed for each target." });
        }

        // create new development
        const newDev = new Development({
            title: title,
            content: content,
            stockPriceChanges: stockPriceChanges
        });

        if (newDev) {
            await newDev.save();
            emitToAll("draftsChanged");
            res.status(201).json({
                _id: newDev._id,
                title: newDev.title,
                content: newDev.content,
                stockPriceChanges: newDev.stockPriceChanges,
                posted: newDev.posted
            });
        }
    } catch (error) {
        console.log("error in newDevelopment", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
};

export const editDevelopment = async (req, res) => {
    try {
        const { id } = req.params;
        const { title, content, stockPriceChanges = [] } = req.body;

        if (!content) {
            return res.status(400).json({ message: "Content is required" });
        }

        if (!await validTargets(stockPriceChanges)) {
            return res.status(400).json({ message: "Choose a listed stock, a positive price in cents and a valid speed for each target." });
        }

        const updateData = {
            content: content,
            stockPriceChanges: stockPriceChanges
        };

        // Only update title if provided and different
        if (title) {
            // Check if title already exists for another development
            const existingDev = await Development.findOne({
                title: title,
                _id: { $ne: id }
            }).lean();

            if (existingDev) {
                return res.status(400).json({ message: "Development with this title already exists" });
            }

            updateData.title = title;
        }

        const updatedDev = await Development.findByIdAndUpdate(id, updateData, { new: true });
        if (!updatedDev) return res.status(404).json({ message: "Development not found" });
        emitToAll(updatedDev.posted ? "developmentsChanged" : "draftsChanged");
        res.status(200).json(updatedDev);

    } catch (error) {
        console.log("error in editDevelopment", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
};

export const deleteDevelopment = async (req, res) => {
    try {
        const { id } = req.params;
        const deletedDev = await priceWrite(async () => {
            const deleted = await Development.findByIdAndDelete(id);
            if (deleted) await stopMoves(id);
            return deleted;
        });
        if (!deletedDev) return res.status(404).json({ message: "Development not found" });

        emitToAll(deletedDev.posted ? "developmentsChanged" : "draftsChanged");
        res.status(200).json({ message: "Development deleted successfully!" });
    } catch (error) {
        console.error("Error in deleteDevelopment controller", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
};

// Administrators see every development, draft or published. The participant
// endpoints in market.controller.js are filtered to posted only, so the admin
// portal reads its list and detail views from here.
export const showDevelopments = async (req, res) => {
    try {
        const devs = await Development.find({}).select("+publishedTargets").sort({ createdAt: -1, _id: -1 }).lean();
        res.status(200).json(devs);
    } catch (error) {
        console.error("Error in showDevelopments controller", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
};

export const showDevelopment = async (req, res) => {
    try {
        const { id } = req.params;
        const dev = await Development.findById(id).lean();
        if (!dev) return res.status(404).json({ message: "Development not found" });

        res.status(200).json(dev);
    } catch (error) {
        console.error("Error in showDevelopment controller", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
};

export const postDevelopment = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        if (typeof status !== "boolean") return res.status(400).json({ message: "Invalid publish state." });
        const updatedDev = await priceWrite(async () => {
            const development = await Development.findById(id).lean();
            if (!development || development.posted === status) return development;
            if (status) await startMoves(development);
            else await stopMoves(id);
            const update = status
                ? { posted: true, publishedAt: new Date(), publishedTargets: development.stockPriceChanges }
                : { posted: false, $unset: { publishedAt: 1, publishedTargets: 1 } };
            const published = await Development.findByIdAndUpdate(id, update, { new: true }).lean();
            if (status && published) suggest("Development", published.title);
            return published;
        });
        if (!updatedDev) return res.status(404).json({ message: "Development not found" });
        emitToAll("developmentsChanged");
        res.json(updatedDev);
    } catch (error) {
        console.log("error in postDevelopment", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
};


export const showUsers = async (req, res) => {
    try {
        await settleDueLoans();
        const users = await User.find({ role: { $ne: "admin" } }).select("-password -loanHistory -pendingDividends").lean();
        res.json(users.map(({ loan, ...user }) => ({
            ...user, debt: loan?.repayment ?? 0, overdue: loan?.status === "overdue",
        })));
    } catch (error) {
        console.log("Error in showUsers controller", error);
        res.status(500).json({ error: "Internal Server Error" });
    }
};

export const showTradingHistory = async (req, res) => {
    try {
        const history = await Trade.find({})
            .populate('traderId', 'fullName name email')
            .populate('stockId', 'ticker name')
            .sort({ createdAt: -1 })
            .lean();
        res.status(200).json(history);

    } catch (error) {
        console.log("Error in showTradingHistory controller", error);
        res.status(500).json({ error: "Internal Server Error" });
    }
};

export async function setLoanRate(req, res) {
    const rate = req.body?.rate;
    if (!Number.isFinite(rate) || rate < 0 || rate !== cents(rate) || !Number.isSafeInteger(Math.round(rate * 3000))) {
        return res.status(400).json({ message: "Enter a non-negative rate with up to two decimal places." });
    }
    await Market.findOneAndUpdate({}, { $set: { loanRate: rate } }, { upsert: true, runValidators: true });
    emitToAll("loanRateChanged", { loanRate: rate });
    res.json({ loanRate: rate });
}

export async function setVolatility(req, res) {
    const volatility = req.body?.volatility;
    if (!Number.isFinite(volatility) || volatility < 0 || volatility > 100 || cents(volatility) !== volatility) {
        return res.status(400).json({ message: "Enter a percentage from 0 to 100 with up to two decimal places." });
    }
    try {
        await priceWrite(async () => {
            const market = await Market.findOneAndUpdate({}, { $set: { volatility } },
                { upsert: true, new: true, runValidators: true }).lean();
            await applyVolatility(market);
            io.to("admins").emit("volatilityChanged", { volatility });
        });
        res.json({ volatility });
    } catch (error) {
        console.error("Volatility update failed", error);
        res.status(503).json({ message: "Couldn’t confirm volatility. Refresh and retry." });
    }
}

export const setMarketStatus = async (req, res) => {
    try {
        const { isOpen } = req.body;

        if (typeof isOpen !== 'boolean') {
            return res.status(400).json({ message: "isOpen must be a boolean value" });
        }

        const market = await priceWrite(async () => {
            const status = await changeMarketStatus(isOpen);
            syncPriceClock(status);
            return status;
        });

        // Emit real-time market status update to all connected clients
        emitToAll("marketStatusChanged", {
            isOpen: market.isOpen,
            message: `Market ${isOpen ? 'opened' : 'closed'}`
        });

        res.status(200).json({
            message: `Market ${isOpen ? 'opened' : 'closed'} successfully`,
            isOpen: market.isOpen
        });

    } catch (error) {
        console.log("Error in setMarketStatus controller", error);
        res.status(500).json({ error: "Internal Server Error" });
    }
};

export const getAnalytics = async (req, res) => {
    try {
        await settleDueLoans();
        // === USER ANALYTICS ===
        const totalUsers = await User.countDocuments({ role: { $ne: "admin" } });

        // User balances and portfolio analytics
        const users = await User.find({ role: { $ne: "admin" } }).lean();
        const totalCashBalance = users.reduce((sum, user) => sum + (user.balance || 0), 0);
        const outstanding = users.flatMap(user => user.loan ? [user.loan] : []);
        const overdue = outstanding.filter(loan => loan.status === "overdue");
        const repaid = users.flatMap(user => user.loanHistory ?? []);
        const sumLoans = (loans, value) => cents(loans.reduce((sum, loan) => sum + value(loan), 0));
        const totalDebt = sumLoans(outstanding, loan => loan.repayment);
        const usersWithPortfolio = users.filter(user => user.portfolio && user.portfolio.length > 0).length;

        // === STOCK ANALYTICS ===
        const totalStocks = await Stock.countDocuments({});
        const stocks = await Stock.find({}).lean();
        const stocksWithPriceIncrease = stocks.filter(stock =>
            stock.price > stock.openingPrice
        ).length;
        const stocksWithPriceDecrease = stocks.filter(stock =>
            stock.price < stock.openingPrice
        ).length;

        // === TRADING ANALYTICS ===
        const totalTrades = await Trade.countDocuments({});

        // Trade volume analytics
        const allTrades = await Trade.find({}).lean();
        const totalTradeVolume = allTrades.reduce((sum, trade) =>
            sum + ((trade.tradePrice || 0) * (trade.amount || 0)), 0
        );
        const buyTrades = allTrades.filter(trade => trade.type === 'buy').length;
        const sellTrades = allTrades.filter(trade => trade.type === 'sell').length;

        // Calculate average trade size
        const averageTradeSize = totalTrades > 0 ? (totalTradeVolume / totalTrades) : 0;

        // === MARKET ANALYTICS ===
        const marketStatus = await Market.findOne({}).lean();
        const isMarketOpen = marketStatus ? marketStatus.isOpen : false;

        // === DEVELOPMENT ANALYTICS ===
        const totalDevelopments = await Development.countDocuments({});
        const publishedDevelopments = await Development.countDocuments({ posted: true });
        const draftDevelopments = await Development.countDocuments({ posted: false });

        // === PORTFOLIO ANALYTICS ===
        let totalPortfolioValue = 0;
        let totalInvestedUsers = 0;
        let mostHeldStock = { ticker: 'N/A', count: 0 };
        const stockHoldings = {};
        const sharesByTicker = new Map();
        const listings = new Map(stocks.map(stock => [stock.ticker, stock]));

        for (const user of users) {
            if (user.portfolio && user.portfolio.length > 0) {
                totalInvestedUsers++;

                for (const holding of user.portfolio) {
                    const stock = listings.get(holding.ticker);
                    if (stock) {
                        const currentValue = stock.price * holding.amount;
                        totalPortfolioValue += currentValue;
                        sharesByTicker.set(holding.ticker, (sharesByTicker.get(holding.ticker) ?? 0) + holding.amount);

                        // Track stock popularity
                        stockHoldings[holding.ticker] = (stockHoldings[holding.ticker] || 0) + 1;
                    }
                }
            }
        }

        // Find most held stock
        if (Object.keys(stockHoldings).length > 0) {
            const mostHeld = Object.entries(stockHoldings).reduce((a, b) =>
                stockHoldings[a[0]] > stockHoldings[b[0]] ? a : b
            );
            mostHeldStock = { ticker: mostHeld[0], count: mostHeld[1] };
        }

        // Calculate trading activity rate
        const tradingActivityRate = totalUsers > 0 ? ((totalInvestedUsers / totalUsers) * 100) : 0;

        // === RECENT ACTIVITY ===
        const recentTrades = await Trade.find({})
            .populate('traderId', 'fullName')
            .populate('stockId', 'ticker')
            .sort({ createdAt: -1 })
            .limit(5)
            .lean();

        // === TOP PERFORMING STOCKS ===
        const topPerformingStocks = stocks
            .map(stock => ({
                ticker: stock.ticker,
                name: stock.name,
                currentPrice: stock.price,
                openingPrice: stock.openingPrice,
                change: stock.price - stock.openingPrice,
                changePercent: stock.openingPrice > 0 ?
                    (((stock.price - stock.openingPrice) / stock.openingPrice) * 100) : 0
            }))
            .sort((a, b) => b.changePercent - a.changePercent)
            .slice(0, 5);

        const totalNetWorth = cents(totalCashBalance + totalPortfolioValue - totalDebt);
        // Compile comprehensive analytics response
        const analytics = {
            overview: {
                totalUsers,
                totalStocks,
                totalTrades,
                totalTradeVolume,
                totalCashBalance,
                totalPortfolioValue,
                totalDebt,
                totalNetWorth,
                totalAssets: totalCashBalance + totalPortfolioValue,
                marketOpen: isMarketOpen
            },
            loanMetrics: {
                rate: marketStatus?.loanRate ?? DEFAULT_LOAN_RATE,
                outstanding: outstanding.length,
                overdue: overdue.length,
                repaid: repaid.length,
                principal: sumLoans(outstanding, loan => loan.principal),
                interestDue: sumLoans(outstanding, loan => loan.repayment - loan.principal),
                overdueDebt: sumLoans(overdue, loan => loan.repayment),
                interestCollected: sumLoans(repaid, loan => loan.repayment - loan.principal),
            },
            userMetrics: {
                totalUsers,
                usersWithPortfolio,
                totalInvestedUsers,
                tradingActivityRate: parseFloat(tradingActivityRate.toFixed(2)),
            },
            tradingMetrics: {
                totalTrades,
                buyTrades,
                sellTrades,
                totalTradeVolume,
                averageTradeSize: parseFloat(averageTradeSize.toFixed(2))
            },
            stockMetrics: {
                sharesByTicker: Object.fromEntries(sharesByTicker),
                totalStocks,
                stocksWithPriceIncrease,
                stocksWithPriceDecrease,
                mostHeldStock,
                topPerformingStocks
            },
            contentMetrics: {
                totalDevelopments,
                publishedDevelopments,
                draftDevelopments
            },
            recentActivity: {
                recentTrades: recentTrades.map(trade => ({
                    traderName: trade.traderId?.fullName || 'Unknown',
                    stockTicker: trade.stockId?.ticker || 'Unknown',
                    type: trade.type,
                    amount: trade.amount,
                    price: trade.tradePrice,
                    date: trade.createdAt
                }))
            },
            systemHealth: {
                marketOpen: isMarketOpen,
                totalSystemValue: totalNetWorth,
                activeUsersPercentage: parseFloat(tradingActivityRate.toFixed(2)),
            }
        };

        res.status(200).json(analytics);

    } catch (error) {
        console.log("Error in getAnalytics controller", error);
        res.status(500).json({ error: "Internal Server Error" });
    }
};
