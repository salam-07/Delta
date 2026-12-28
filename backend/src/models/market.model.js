import mongoose from "mongoose";

export const DEFAULT_LOAN_RATE = 10;
export const DEFAULT_VOLATILITY = 10;

const marketSchema = new mongoose.Schema(
    {
        elapsedMs: { type: Number, default: 0 },
        loanRate: { type: Number, min: 0, default: DEFAULT_LOAN_RATE },
        volatility: { type: Number, min: 0, max: 100, default: DEFAULT_VOLATILITY },
        openedAt: Date,
        endedAt: Date,
        resultsReady: { type: Boolean, default: false },
        isOpen: {
            type: Boolean,
            default: false
        },
    }
);

const Market = new mongoose.model("Market", marketSchema);
export default Market;
