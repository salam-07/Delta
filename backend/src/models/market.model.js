import mongoose from "mongoose";

export const DEFAULT_LOAN_RATE = 10;

const marketSchema = new mongoose.Schema(
    {
        elapsedMs: { type: Number, default: 0 },
        loanRate: { type: Number, min: 0, default: DEFAULT_LOAN_RATE },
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
