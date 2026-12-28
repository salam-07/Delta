import mongoose from "mongoose";

// Save the share counts before crediting anyone. A retry must use the same
// holders even if some of them have traded or the stock has been delisted.
const dividendSchema = new mongoose.Schema({
    _id: String,
    stockId: { type: mongoose.Schema.Types.ObjectId, required: true },
    ticker: { type: String, required: true },
    perShare: { type: Number, required: true },
    recipients: [{
        _id: mongoose.Schema.Types.ObjectId,
        shares: Number,
        amount: Number,
    }],
    total: Number,
    paid: { type: Boolean, default: false },
}, { timestamps: true, versionKey: false });

export default mongoose.model("Dividend", dividendSchema);
