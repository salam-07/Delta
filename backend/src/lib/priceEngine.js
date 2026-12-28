import Stock from "../models/stock.model.js";
import History from "../models/history.model.js";
import { emitToAll } from "./socket.js";
import { pricePath } from "./pricePath.js";

// One clock for the market. All price writes share a queue so an in-flight
// tick cannot overwrite a newer development, withdrawal or manual quote.
let pending = Promise.resolve();
export function priceWrite(work) {
    const result = pending.then(work);
    pending = result.catch(() => {});
    return result;
}

let timer;
let frozen = false;

export async function freezePrices() {
    frozen = true;
    clearTimeout(timer);
    await Stock.updateMany({ movement: { $exists: true } }, { $unset: { movement: 1 } });
}

function wakeAt(at) {
    clearTimeout(timer);
    if (!at || frozen) return;
    timer = setTimeout(() => {
        priceWrite(async () => {
            await advancePrices();
            await resumePrices();
        }).catch(error => {
            console.error("Price update failed", error);
            wakeAt(Date.now() + 1000);
        });
    }, Math.max(0, at - Date.now()));
    timer.unref();
}

// The indexed deadline and the precomputed path survive a server restart.
// An idle market has neither a running timer nor a polling query.
export async function resumePrices() {
    const first = await Stock.findOne({ "movement.nextAt": { $exists: true } })
        .sort({ "movement.nextAt": 1 }).select("+movement").lean();
    wakeAt(first?.movement.nextAt);
}

export async function startMoves({ _id: developmentId, stockPriceChanges: changes }) {
    if (!changes.length) return;
    const stocks = await Stock.find({ _id: { $in: changes.map(c => c.stockId) } }).select("price").lean();
    const start = new Map(stocks.map(stock => [String(stock._id), stock.price]));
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
    await resumePrices();
    return start;
}

export async function stopMoves(developmentId) {
    await Stock.updateMany({ "movement.developmentId": developmentId }, { $unset: { movement: 1 } });
    await resumePrices();
}

export async function advancePrices(now = Date.now()) {
    if (frozen) return;
    const due = await Stock.find({ "movement.nextAt": { $lte: now } }).select("+movement").lean();
    if (!due.length) return;

    const writes = [];
    const history = [];
    const quotes = [];
    for (const stock of due) {
        const { startedAt, cursor, prices } = stock.movement;
        const end = Math.min(prices.length, Math.floor((now - startedAt) / 1000));
        // Fill gaps after a delayed wake-up without broadcasting stale quotes.
        for (let i = cursor; i < end; i++) {
            history.push({ stockId: stock._id, price: prices[i], createdAt: new Date(startedAt + (i + 1) * 1000) });
        }
        const price = prices[end - 1];
        const priceAt = startedAt + end * 1000;
        const update = { $set: { price, priceAt } };
        if (end === prices.length) update.$unset = { movement: 1 };
        else Object.assign(update.$set, { "movement.cursor": end, "movement.nextAt": priceAt + 1000 });
        writes.push({ updateOne: { filter: { _id: stock._id }, update } });
        quotes.push({ stockId: stock._id, price, priceAt });
    }

    await Stock.bulkWrite(writes);
    emitToAll("stockPricesUpdated", quotes);
    await History.insertMany(history);
}

export async function setManualPrice(id, price) {
    const priceAt = Date.now();
    const stock = await Stock.findByIdAndUpdate(id, {
        $set: { price, priceAt }, $unset: { movement: 1 },
    }, { new: true }).lean();
    if (stock) {
        emitToAll("stockPricesUpdated", [{ stockId: stock._id, price, priceAt }]);
        await History.create({ stockId: id, price, createdAt: new Date(priceAt) });
    }
    return stock;
}
