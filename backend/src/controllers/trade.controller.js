import Stock from "../models/stock.model.js";
import Trade from "../models/trade.model.js";
import { cents, updateAccount } from "../lib/loans.js";
import { recordTrade } from "../lib/priceEngine.js";

const placeOrder = type => async (req, res) => {
    const { ticker, amount } = req.body;
    const quantity = Number(amount);
    const buying = type === "buy";
    if (typeof ticker !== "string" || !Number.isSafeInteger(quantity) || quantity <= 0) {
        return res.status(400).json({ message: "Invalid order." });
    }

    const stock = await Stock.findOne({ ticker }).select("price").lean();
    if (!stock) return res.status(404).json({ message: "Stock not found." });
    const total = cents(stock.price * quantity);
    if (!Number.isFinite(total) || total < 0) {
        return res.status(400).json({ message: "Invalid order value." });
    }

    const { user } = req;
    const balance = cents(user.balance + (buying ? -total : total));
    if (balance < 0) return res.status(400).json({ message: "Insufficient balance." });

    const portfolio = user.portfolio;
    const holding = portfolio.find(item => item.ticker === ticker);
    if (buying) {
        if (holding) {
            holding.amount += quantity;
            holding.tradePrice = stock.price;
        } else {
            portfolio.push({ ticker, tradePrice: stock.price, amount: quantity });
        }
    } else {
        if (!holding || holding.amount < quantity) {
            return res.status(400).json({ message: "Insufficient stocks to sell." });
        }
        holding.amount -= quantity;
    }

    const updated = await updateAccount(user, {
        $set: { balance, portfolio: portfolio.filter(item => item.amount > 0) },
    });
    if (!updated) return res.status(409).json({ message: "Account changed. Review your order again." });

    const trade = await Trade.create({
        marketMs: req.clock.time,
        traderId: user._id, stockId: stock._id, amount: quantity, type, tradePrice: stock.price, total,
    });
    recordTrade(trade);
    res.status(201).json(trade);
};

export const buy = placeOrder("buy");
export const sell = placeOrder("sell");

export const viewPortfolioStock = async (req, res) => {
    try {
        const { user } = req;
        const { id } = req.params; // This should be the ticker symbol

        // Find the specific stock in the portfolio by ticker
        const portfolioStock = user.portfolio.find(stock => stock.ticker === id);

        if (!portfolioStock) {
            return res.status(404).json({
                message: "Stock not found in portfolio"
            });
        }

        // Get current market data for the stock
        const currentStock = await Stock.findOne({ ticker: id }).lean();

        if (!currentStock) {
            return res.status(404).json({
                message: "Stock data not found"
            });
        }

        // Calculate current value and profit/loss
        const currentPrice = Number(currentStock.price);
        const averageBuyPrice = Number(portfolioStock.tradePrice);
        const quantity = Number(portfolioStock.amount);

        const currentValue = quantity * currentPrice;
        const totalInvested = quantity * averageBuyPrice;
        const profitLoss = currentValue - totalInvested;
        const profitLossPercentage = totalInvested > 0 ?
            ((profitLoss / totalInvested) * 100).toFixed(2) : 0;

        // Return detailed stock information
        res.status(200).json({
            stock: {
                ticker: portfolioStock.ticker,
                name: currentStock.name,
                currentPrice: currentPrice.toFixed(2),
                averageBuyPrice: averageBuyPrice.toFixed(2),
                quantity: quantity,
                totalInvested: totalInvested.toFixed(2),
                currentValue: currentValue.toFixed(2),
                profitLoss: profitLoss.toFixed(2),
                profitLossPercentage: profitLossPercentage,
                isProfit: profitLoss >= 0,
                priceChange: (currentPrice - averageBuyPrice).toFixed(2),
                priceChangePercentage: averageBuyPrice > 0 ?
                    (((currentPrice - averageBuyPrice) / averageBuyPrice) * 100).toFixed(2) : 0
            }
        });

    } catch (error) {
        console.log("Error in viewPortfolioStock controller", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
};

export const viewHistory = async (req, res) => {
    try {
        const traderId = req.user._id;
        const history = await Trade.find({ traderId: traderId })
            .populate('stockId', 'ticker name price')
            .sort({ createdAt: -1 })
            .lean(); // Sort by most recent first

        res.status(200).json(history);
    } catch (error) {
        console.log("Error in viewHistory controller", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
};
