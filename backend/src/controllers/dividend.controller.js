import { isObjectIdOrHexString } from "mongoose";
import Dividend from "../models/dividend.model.js";
import Stock from "../models/stock.model.js";
import User from "../models/user.model.js";
import { payDividend } from "../lib/dividends.js";
import { settleDueLoans } from "../lib/loans.js";
import { priceWrite } from "../lib/priceEngine.js";
import { emitToUser } from "../lib/socket.js";

export async function sendDividend(req, res) {
    const { id } = req.params;
    const { perShare, requestId } = req.body ?? {};
    if (!isObjectIdOrHexString(id) || typeof requestId !== "string" || !/^[a-f0-9]{32}$/.test(requestId)) {
        return res.status(400).json({ message: "Invalid stock or dividend request." });
    }
    const rate = Number.isFinite(perShare) ? Math.round(perShare * 100) : NaN;
    if (!Number.isSafeInteger(rate) || rate < 1 || rate / 100 !== perShare) {
        return res.status(400).json({ message: "Enter a positive dividend with up to two decimal places." });
    }
    try {
        await settleDueLoans();
        // Serialize the record date with listing changes and duplicate requests.
        const dividend = await priceWrite(async () => {
            const existing = await Dividend.findById(requestId).lean();
            if (existing) {
                if (String(existing.stockId) !== id.toLowerCase() || existing.perShare !== perShare) {
                    res.status(409).json({ message: "That request belongs to another dividend." });
                    return;
                }
                return existing;
            }
            const stock = await Stock.findById(id).select("ticker").lean();
            if (!stock) {
                res.status(404).json({ message: "Stock not found." });
                return;
            }
            const { ticker } = stock;
            const holders = await User.find({
                role: { $ne: "admin" },
                portfolio: { $elemMatch: { ticker, amount: { $gt: 0 } } },
            }).select("balance portfolio.$").lean();
            const recipients = [];
            let totalCents = 0;
            for (const holder of holders) {
                const shares = holder.portfolio[0].amount;
                const credit = shares * rate;
                totalCents += credit;
                if (!Number.isSafeInteger(totalCents) || !Number.isSafeInteger(Math.round(holder.balance * 100) + credit)) {
                    res.status(400).json({ message: "Dividend is too large." });
                    return;
                }
                recipients.push({ _id: holder._id, shares, amount: credit / 100 });
            }
            return Dividend.create({ _id: requestId, stockId: id, ticker, perShare, recipients, total: totalCents / 100 });
        });
        if (!dividend) return;
        await payDividend(dividend);
        res.json({ ticker: dividend.ticker, holders: dividend.recipients.length, total: dividend.total });
    } catch (error) {
        console.error("Could not complete dividend", error);
        res.status(503).json({ message: "Couldn’t confirm payment. Retry the same dividend." });
    }
}

export async function dismissDividend(req, res) {
    const result = await User.updateOne(
        { _id: req.user._id, "pendingDividends._id": req.params.id },
        { $pull: { pendingDividends: { _id: req.params.id } } }
    );
    if (result.modifiedCount) emitToUser(String(req.user._id), "dividendDismissed", req.params.id);
    res.sendStatus(204);
}
