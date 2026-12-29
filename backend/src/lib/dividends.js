import Dividend from "../models/dividend.model.js";
import User from "../models/user.model.js";
import { emitToUser } from "./socket.js";
import { suggest } from "./tvNews.js";

// One atomic operation per account, including the receipt and revision.
// Conditional writes also make partial bulk writes safe to resume on standalone MongoDB.
export async function payDividend(dividend) {
    if (dividend.paid) return;
    const { _id, ticker, perShare, recipients } = dividend;
    const credits = recipients.map(({ _id: userId, shares, amount }) => ({
        updateOne: {
            filter: { _id: userId, dividendIds: { $ne: _id } },
            update: [{ $set: {
                balance: { $round: [{ $add: ["$balance", amount] }, 2] },
                __v: { $add: [{ $ifNull: ["$__v", 0] }, 1] },
                dividendIds: { $concatArrays: [{ $ifNull: ["$dividendIds", []] }, [_id]] },
                pendingDividends: { $concatArrays: [
                    { $ifNull: ["$pendingDividends", []] },
                    { $literal: [{ _id, ticker, perShare, shares, amount }] },
                ] },
            } }],
        },
    }));
    if (credits.length) await User.bulkWrite(credits);
    const result = await Dividend.updateOne({ _id, paid: false }, { paid: true });
    if (result.modifiedCount) {
        suggest("Dividend", ticker + " pays a dividend of $" + perShare.toFixed(2) + " per share");
        for (const recipient of recipients) emitToUser(String(recipient._id), "dividendPaid");
    }
}

export async function resumeDividends() {
    for (const dividend of await Dividend.find({ paid: false }).lean()) {
        await payDividend(dividend);
    }
}
