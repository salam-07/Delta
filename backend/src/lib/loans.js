import Market, { DEFAULT_LOAN_RATE } from "../models/market.model.js";
import User from "../models/user.model.js";

export const TERMS = Object.freeze({
    maxPrincipal: 3000,
    reminderMs: 5 * 60_000,
    termMs: 15 * 60_000,
});

export const cents = amount => Math.round(amount * 100) / 100;

export function tradingTime(market, now = Date.now()) {
    const running = market?.isOpen && market.openedAt ? Math.max(0, now - market.openedAt) : 0;
    return (market?.elapsedMs ?? 0) + running;
}

// Persist elapsed trading time across closures and restarts. Repeated open/close
// commands must not restart a term. Legacy open markets start their clock here.
export async function marketClock() {
    let market = await Market.findOne({}).lean();
    if (market?.isOpen && !market.openedAt) {
        await Market.updateOne({ _id: market._id, isOpen: true, openedAt: null }, { openedAt: new Date() });
        market = await Market.findById(market._id).lean();
    }
    return {
        isOpen: Boolean(market?.isOpen), time: tradingTime(market), rate: market?.loanRate ?? DEFAULT_LOAN_RATE,
        endedAt: market?.endedAt ?? null, resultsReady: Boolean(market?.resultsReady),
    };
}

export async function changeMarketStatus(isOpen, final = false) {
    const now = new Date();
    return Market.findOneAndUpdate({}, [{
        $set: {
            isOpen,
            elapsedMs: {
                $add: [
                    { $ifNull: ["$elapsedMs", 0] },
                    { $cond: ["$isOpen", { $max: [0, { $subtract: [now, { $ifNull: ["$openedAt", now] }] }] }, 0] },
                ],
            },
            openedAt: isOpen ? now : null,
            ...(final ? { endedAt: now, resultsReady: false } : {}),
        },
    }], { upsert: true, new: true }).lean();
}

export function accountView(user, clock) {
    const loan = user.loan;
    return {
        _id: user._id,
        revision: user.__v ?? 0,
        balance: user.balance,
        pendingDividends: user.pendingDividends ?? [],
        portfolio: user.portfolio,
        terms: { ...TERMS, rate: clock.rate },
        marketOpen: clock.isOpen,
        endedAt: clock.endedAt,
        resultsReady: clock.resultsReady,
        debt: loan?.repayment ?? 0,
        loan: loan ? {
            ...loan,
            remainingMs: loan.dueAtMarketMs - clock.time,
        } : null,
        loanHistory: user.loanHistory ?? [],
    };
}

// Trades, borrowing and settlement share one compare-and-swap. A stale order
// cannot restore money already collected or undo an interest charge in another request.
export function updateAccount(user, update) {
    return User.findOneAndUpdate(
        { _id: user._id, __v: user.__v ?? null },
        { ...update, $inc: { __v: 1 } },
        { new: true, runValidators: true }
    ).select("-password").lean();
}

export function repaymentUpdate(user, automatic) {
    const { loan, balance } = user;
    const result = { ...loan, status: "repaid", settledAt: new Date(), automatic };
    return {
        $set: { balance: cents(balance - loan.repayment) },
        $unset: { loan: 1 },
        $push: { loanHistory: { $each: [result], $position: 0 } },
    };
}

// Derive the number of charges from trading time, never the number of polls.
// Even after a restart only the interest doubles, never the principal.
export function dueUpdate(user, time) {
    const { loan } = user;
    if (!loan || time < (loan.nextCheckMs ?? loan.dueAtMarketMs)) return null;
    if (cents(user.balance) >= loan.repayment) return repaymentUpdate(user, true);

    const doublings = Math.floor((time - loan.dueAtMarketMs) / loan.termMs);
    const interest = Math.round((loan.repayment - loan.principal) * 100);
    const increased = interest === 0 ? 0 : interest * 2 ** (doublings - (loan.doublings ?? 0));
    // Keep monetary values JSON-safe even if a simulation runs unattended for days.
    const repayment = Math.min(Number.MAX_SAFE_INTEGER, Math.round(loan.principal * 100) + increased) / 100;
    return { $set: { loan: {
        ...loan, status: "overdue", doublings, repayment,
        nextCheckMs: loan.dueAtMarketMs + (doublings + 1) * loan.termMs,
    } } };
}

export async function settleIfDue(user, clock) {
    if (clock.resultsReady) return user;
    while (user) {
        const update = dueUpdate(user, clock.time);
        if (!update) break;
        const settled = await updateAccount(user, update);
        if (settled) return settled;
        user = await User.findById(user._id).select("-password").lean();
    }
    return user;
}

// The sweep covers signed-out participants. Reads and orders also settle
// synchronously, so there is no grace period between sweeps.
export async function settleDueLoans() {
    const clock = await marketClock();
    if (clock.resultsReady) return false;
    const due = await User.find({
        "loan.nextCheckMs": { $lte: clock.time },
    }).select("balance loan __v").lean();
    await Promise.all(due.map(user => settleIfDue(user, clock)));
    return !clock.endedAt;
}

export async function loadAccount(req, res, next) {
    req.clock = await marketClock();
    req.user = await settleIfDue(req.user, req.clock);
    if (!req.user) return res.status(404).json({ message: "Participant not found." });
    if (req.method === "POST") {
        if (req.user.role === "admin") return res.status(403).json({ message: "Participants only." });
        if (!req.clock.isOpen) return res.status(409).json({ message: "The market is closed." });
    }
    next();
}
