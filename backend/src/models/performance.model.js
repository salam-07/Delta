import mongoose from "mongoose";

// The participant ID is the unique result ID for this single competition.
const performanceSchema = new mongoose.Schema({
    _id: mongoose.Schema.Types.ObjectId,
    fullName: String,
    endedAt: Date,
    startingCash: Number,
    cash: Number,
    holdings: Number,
    debt: Number,
    netWorth: Number,
    profit: Number,
    buys: Number,
    sells: Number,
    traded: Number,
}, { versionKey: false });

export default mongoose.model("Performance", performanceSchema);
