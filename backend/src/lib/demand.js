export const demandWindowMs = 60_000;
const RESPONSE_TICKS = 10;
const MIN_TRADERS = 3;

// The cap applies to the underlying price, never to the previous quote.
// Round the allowed movement inward so a rounded cent cannot breach the cap.
export function marketPrice(base, offset, volatility) {
    const cents = Math.round(base * 100);
    const limit = Math.floor(cents * Math.round(volatility * 100) / 10_000);
    const delta = Math.round(cents * offset);
    return Math.max(1, cents + Math.max(-limit, Math.min(limit, delta))) / 100;
}

function accumulate(map, key, delta) {
    const next = (map.get(key) ?? 0) + delta;
    if (next) map.set(key, next);
    else map.delete(key);
}

// One window per active listing. Bucket expirations by second, but keep the
// exact cutoff inside each bucket. Net shares determine direction, not weight.
export class DemandBook {
    stocks = new Map();

    entry(id) {
        if (!this.stocks.has(id)) this.stocks.set(id, {
            buckets: new Map(), net: new Map(), offset: 0, target: 0, ticks: 0,
        });
        return this.stocks.get(id);
    }

    record({ stockId, traderId, type, amount, marketMs }) {
        const state = this.entry(String(stockId));
        const expires = marketMs + demandWindowMs;
        const bucket = Math.floor(expires / 1000) * 1000;
        if (!state.buckets.has(bucket)) state.buckets.set(bucket, []);
        const delta = type === "buy" ? amount : -amount;
        const id = String(traderId);
        state.buckets.get(bucket).push({ expires, id, delta });
        accumulate(state.net, id, delta);
    }

    offset(id) {
        return this.stocks.get(id)?.offset ?? 0;
    }

    // A reduced ceiling takes effect immediately, including during a pause.
    clamp(volatility) {
        const limit = volatility / 100;
        const changed = new Set();
        for (const [id, state] of this.stocks) {
            const offset = Math.max(-limit, Math.min(limit, state.offset));
            if (offset !== state.offset) changed.add(id);
            state.offset = offset;
            state.target = offset;
            state.ticks = 0;
        }
        return changed;
    }

    advance(time, online, volatility) {
        const changed = new Set();
        for (const [id, state] of this.stocks) {
            for (const [bucket, orders] of state.buckets) {
                if (bucket > time) continue;
                let remaining = 0;
                for (const order of orders) {
                    if (order.expires > time) orders[remaining++] = order;
                    else accumulate(state.net, order.id, -order.delta);
                }
                if (remaining) orders.length = remaining;
                else state.buckets.delete(bucket);
            }

            let traders = 0, direction = 0;
            if (volatility && online.size >= MIN_TRADERS && state.net.size >= MIN_TRADERS) {
                for (const [user, quantity] of state.net) {
                    if (!online.has(user)) continue;
                    traders++;
                    direction += Math.sign(quantity);
                }
            }
            const target = traders >= MIN_TRADERS ? direction / online.size * (volatility / 100) : 0;
            if (target !== state.target) {
                state.target = target;
                state.ticks = RESPONSE_TICKS;
            }
            if (state.ticks) {
                // Uneven steps and occasional small pullbacks. Land exactly on
                // the target after ten stable ticks, even when returning to zero.
                const previous = state.offset;
                const step = (target - previous) / state.ticks;
                const pullback = state.ticks < RESPONSE_TICKS && state.ticks > 2 && Math.random() < 0.15;
                const variation = pullback ? -0.35 : 0.85 + Math.random() * 0.6;
                const next = state.ticks === 1 ? target : previous + step * variation;
                state.offset = Math.max(-volatility / 100, Math.min(volatility / 100, next));
                state.ticks--;
                if (previous !== state.offset) changed.add(id);
            }
            if (!state.buckets.size && !state.offset && !state.ticks) this.stocks.delete(id);
        }
        return changed;
    }
}
