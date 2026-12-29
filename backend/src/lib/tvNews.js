import mongoose from "mongoose";
import { io } from "./socket.js";

// Keep a small shared inbox even when no director has the TV tab open.
const Inbox = mongoose.model("TvInbox", new mongoose.Schema({
    _id: String, items: { type: Array, default: [] },
}));

export const newsItems = async () => (await Inbox.findById("desk").lean())?.items ?? [];

export async function dismissNews(id) {
    await Inbox.updateOne({ _id: "desk" }, { $pull: { items: { id } } });
    io.to("admins").emit("tvInbox");
}

function enqueue(items) {
    if (!items.length) return;
    // Never couple settlement or the pricing queue to the news desk.
    Inbox.updateOne({ _id: "desk" }, { $push: { items: {
        $each: items, $position: 0, $slice: 50,
    } } }, { upsert: true }).then(() => io.to("admins").emit("tvInbox"))
        .catch(error => console.error("Delta TV inbox", error));
}

export function suggest(source, text) {
    enqueue([{ id: new mongoose.Types.ObjectId().toString(), source, text: text.slice(0, 160), at: Date.now() }]);
}

// Crossings of 5 percentage point bands, throttled per listing so a
// one-second development path doesn't fill the inbox with the same story.
const lastNotice = new Map();
export function priceNews(changes) {
    const items = [];
    const at = Date.now();
    for (const { stock, price } of changes) {
        const { ticker, openingPrice: open } = stock;
        if (!(open > 0)) continue;
        const pct = p => (p - open) * 100 / open;
        const band = p => Math.trunc(pct(p) / 5);
        if (!band(price) || band(price) === band(stock.price) || at - (lastNotice.get(ticker) ?? 0) < 60000) continue;
        lastNotice.set(ticker, at);
        items.push({ id: new mongoose.Types.ObjectId().toString(), source: "Price move", at,
            text: ticker + " trades at $" + price.toFixed(2) + ", " + Math.abs(pct(price)).toFixed(2) +
                "% " + (price > open ? "above" : "below") + " the open" });
    }
    enqueue(items);
}
