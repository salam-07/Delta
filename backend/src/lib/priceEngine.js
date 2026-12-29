import Stock from "../models/stock.model.js";
import History from "../models/history.model.js";
import Trade from "../models/trade.model.js";
import Market, { DEFAULT_VOLATILITY } from "../models/market.model.js";
import { emitQuotes, onlineParticipants } from "./socket.js";
import { DemandBook, demandWindowMs, marketPrice } from "./demand.js";
import { marketClock, tradingTime } from "./loans.js";
import { pricePath } from "./pricePath.js";
import { priceNews } from "./tvNews.js";

// One clock for the market. All price writes share a queue so an in-flight
// tick cannot overwrite a newer development, withdrawal or manual quote.
let pending = Promise.resolve();
export function priceWrite(work) {
    const result = pending.then(work);
    pending = result.catch(() => {});
    return result;
}

const demand = new DemandBook();
const moving = new Set();
const dirty = new Set();
let market;
let timer;
let frozen = false;

export async function freezePrices() {
    frozen = true;
    clearTimeout(timer);
    demand.stocks.clear();
    moving.clear();
    dirty.clear();
    await Stock.updateMany({ movement: { $exists: true } }, { $unset: { movement: 1 } });
}

// Share a heartbeat across all moves and all trades. A busy stock still
// produces at most one combined quote per tick. An idle market has no timer.
function schedule(delay = 1000) {
    if (timer || frozen || !(moving.size || dirty.size || (market?.isOpen && demand.stocks.size))) return;
    timer = setTimeout(async () => {
        const start = Date.now();
        try {
            await priceWrite(() => advancePrices());
        } catch (error) {
            console.error("Price update failed", error);
        } finally {
            timer = null;
            schedule(Math.max(1, start + 1000 - Date.now()));
        }
    }, delay);
    timer.unref();
}

export function recordTrade(trade) {
    if (frozen) return;
    demand.record(trade);
    schedule();
}

export function syncPriceClock(status) {
    market = status;
    schedule();
}

// Reconstruct only the last minute of open trading, including across pauses.
// Older deployments have no basePrice, so their current quote is their base.
export async function resumePrices() {
    const clock = await marketClock();
    if (clock.endedAt) return;
    market = await Market.findOne().lean();
    const stocks = await Stock.find().select("price +basePrice +movement").lean();
    for (const stock of stocks) {
        const id = String(stock._id);
        if (stock.movement) moving.add(id);
        if (stock.basePrice && stock.basePrice !== stock.price) {
            const state = demand.entry(id);
            state.offset = state.target = stock.price / stock.basePrice - 1;
        }
    }
    // Stream recovery in batches to avoid holding a second copy of the window.
    const trades = Trade.find({ marketMs: { $gt: clock.time - demandWindowMs } })
        .select("stockId traderId amount type +marketMs").lean().cursor();
    for await (const trade of trades) demand.record(trade);
    const changes = demand.clamp(market?.volatility ?? DEFAULT_VOLATILITY);
    for (const id of moving) changes.add(id);
    await writeQuotes(changes, Date.now());
    schedule();
}

export async function applyVolatility(status) {
    market = status;
    const changes = demand.clamp(market.volatility);
    await writeQuotes(changes, Date.now());
    schedule();
}

export async function startMoves({ _id: developmentId, stockPriceChanges: changes }) {
    if (!changes.length) return;
    const stocks = await Stock.find({ _id: { $in: changes.map(c => c.stockId) } }).select("price +basePrice").lean();
    const start = new Map(stocks.map(stock => [String(stock._id), stock.basePrice ?? stock.price]));
    const startedAt = Date.now();
    const writes = [];
    for (const change of changes) {
        const current = start.get(String(change.stockId));
        if (current == null) continue;
        const prices = pricePath(current, change.newPrice, change.speed ?? "normal");
        const movement = { developmentId, startedAt, nextAt: startedAt + 1000, cursor: 0, prices };
        writes.push({ updateOne: {
            filter: { _id: change.stockId },
            update: prices.length ? { $set: { movement } } : { $unset: { movement: 1 } },
        } });
    }
    if (writes.length) await Stock.bulkWrite(writes);
    for (const { updateOne } of writes) {
        const id = String(updateOne.filter._id);
        if (updateOne.update.$set) moving.add(id);
        else moving.delete(id);
    }
    schedule();
    return start;
}

export async function stopMoves(developmentId) {
    await Stock.updateMany({ "movement.developmentId": developmentId }, { $unset: { movement: 1 } });
    // The next tick drops withdrawn or delisted stocks from the active set.
}

export async function advancePrices(now = Date.now()) {
    if (frozen) return;
    const changes = market?.isOpen
        ? demand.advance(tradingTime(market, now), onlineParticipants, market.volatility ?? DEFAULT_VOLATILITY)
        : new Set();
    for (const id of moving) changes.add(id);
    await writeQuotes(changes, now);
}

async function writeQuotes(changes, now) {
    for (const id of changes) dirty.add(id);
    if (!dirty.size) return;
    const stocks = await Stock.find({ _id: { $in: [...dirty] } })
        .select("ticker openingPrice price priceAt +basePrice +movement").lean();
    const changesForNews = [];
    const writes = [], history = [], quotes = [];
    const stillMoving = new Set();
    const volatility = market?.volatility ?? DEFAULT_VOLATILITY;
    for (const stock of stocks) {
        const id = String(stock._id);
        const offset = demand.offset(id);
        const move = stock.movement;
        const fields = {};
        const update = { $set: fields };
        let base = stock.basePrice ?? stock.price;
        let advanced = false;
        if (move && move.nextAt <= now) {
            const { startedAt, cursor, prices } = move;
            const end = Math.min(prices.length, Math.floor((now - startedAt) / 1000));
            for (let i = cursor; i < end - 1; i++) {
                const at = startedAt + (i + 1) * 1000;
                if (at > (stock.priceAt ?? 0)) history.push({
                    stockId: stock._id, price: marketPrice(prices[i], offset, volatility), createdAt: new Date(at),
                });
            }
            base = prices[end - 1];
            advanced = true;
            if (end === prices.length) update.$unset = { movement: 1 };
            else {
                fields["movement.cursor"] = end;
                fields["movement.nextAt"] = startedAt + (end + 1) * 1000;
            }
        }
        if (move && !update.$unset) stillMoving.add(id);
        const price = marketPrice(base, offset, volatility);
        if (!advanced && price === stock.price) continue;
        const priceAt = Math.max(now, (stock.priceAt ?? 0) + 1);
        Object.assign(fields, { price, priceAt, basePrice: base });
        writes.push({ updateOne: { filter: { _id: stock._id }, update } });
        quotes.push({ stockId: stock._id, price, priceAt, basePrice: base });
        changesForNews.push({ stock, price });
        history.push({ stockId: stock._id, price, createdAt: new Date(priceAt) });
    }

    if (writes.length) await Stock.bulkWrite(writes);
    for (const id of dirty) if (!stillMoving.has(id)) moving.delete(id);
    dirty.clear();
    if (quotes.length) {
        emitQuotes(quotes);
        priceNews(changesForNews);
        await History.insertMany(history);
    }
}

export async function setManualPrice(id, basePrice) {
    const price = marketPrice(basePrice, demand.offset(String(id).toLowerCase()), market?.volatility ?? DEFAULT_VOLATILITY);
    const priceAt = Date.now();
    const previous = await Stock.findByIdAndUpdate(id, {
        $set: { basePrice, price, priceAt }, $unset: { movement: 1 },
    }, { new: false }).lean();
    const stock = previous && { ...previous, price, priceAt, basePrice };
    if (stock) {
        priceNews([{ stock: previous, price }]);
        moving.delete(String(stock._id));
        emitQuotes([{ stockId: stock._id, price, priceAt, basePrice }]);
        await History.create({ stockId: id, price, createdAt: new Date(priceAt) });
    }
    return stock;
}
