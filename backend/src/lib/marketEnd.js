import Market from "../models/market.model.js";
import Stock from "../models/stock.model.js";
import Trade from "../models/trade.model.js";
import User, { STARTING_CASH } from "../models/user.model.js";
import Performance from "../models/performance.model.js";
import { cents, changeMarketStatus, settleDueLoans } from "./loans.js";
import { freezePrices, priceWrite } from "./priceEngine.js";
import { emitToAll } from "./socket.js";
import { resumeDividends } from "./dividends.js";

// Like the price engine, this barrier runs in the one server process.
// Normal writes run concurrently. Ending drains accepted orders (including
// their history writes) and blocks further changes before taking the snapshot.
const pending = new Set();
let ending;

export function marketAction(handler) {
    return async (req, res) => {
        const reject = () => res.status(409).json({ message: "The market has ended. Results are final." });
        if (ending) return reject();
        const operation = Market.exists({ endedAt: { $ne: null } })
            .then(ended => ended ? reject() : handler(req, res));
        pending.add(operation);
        try {
            await operation;
        } finally {
            pending.delete(operation);
        }
    };
}

async function saveResults(endedAt) {
    const [stocks, users, activity] = await Promise.all([
        Stock.find().select("ticker price").lean(),
        User.find({ role: { $ne: "admin" } }).select("fullName balance portfolio loan").lean(),
        Trade.aggregate([{ $group: {
            _id: "$traderId",
            buys: { $sum: { $cond: [{ $eq: ["$type", "buy"] }, 1, 0] } },
            sells: { $sum: { $cond: [{ $eq: ["$type", "sell"] }, 1, 0] } },
            traded: { $sum: { $ifNull: ["$total", { $multiply: ["$tradePrice", "$amount"] }] } },
        } }]),
    ]);
    const prices = new Map(stocks.map(stock => [stock.ticker, stock.price]));
    const totals = new Map(activity.map(row => [String(row._id), row]));
    const writes = users.map(user => {
        const trades = totals.get(String(user._id));
        const cash = cents(user.balance);
        const holdings = cents(user.portfolio.reduce((sum, item) =>
            sum + (prices.get(item.ticker) ?? 0) * item.amount, 0));
        const debt = user.loan?.repayment ?? 0;
        const netWorth = cents(cash + holdings - debt);
        const result = {
            fullName: user.fullName, endedAt, cash, holdings, debt, netWorth,
            startingCash: STARTING_CASH, profit: cents(netWorth - STARTING_CASH),
            buys: trades?.buys ?? 0, sells: trades?.sells ?? 0, traded: cents(trades?.traded ?? 0),
        };
        return { updateOne: {
            filter: { _id: user._id }, update: { $setOnInsert: result }, upsert: true,
        } };
    });
    if (writes.length) await Performance.bulkWrite(writes);
}

async function finalize() {
    await Promise.allSettled([...pending]);
    return priceWrite(async () => {
        let market = await Market.findOne().lean();
        if (market?.resultsReady) return market;
        // Persist the cutoff before computing any cards. Interrupted finalization
        // resumes at this exact trading time and never advances a price again.
        if (!market?.endedAt) market = await changeMarketStatus(false, true);
        await freezePrices();
        await resumeDividends();
        await settleDueLoans();
        await saveResults(market.endedAt);
        const saved = await Market.findByIdAndUpdate(market._id, { resultsReady: true }, { new: true }).lean();
        emitToAll("marketEnded", { endedAt: saved.endedAt });
        return saved;
    });
}

export function endMarket() {
    if (!ending) ending = finalize().finally(() => { ending = null; });
    return ending;
}
