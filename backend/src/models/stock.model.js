import mongoose from "mongoose";

// create the database collection (table) for a stock
const stockSchema = new mongoose.Schema(
    {
        ticker: {
            type: String,
            unique: true,
        },
        name: {
            type: String,
            required: true,
        },
        openingPrice: {
            type: Number,
        },
        price: {
            type: Number,
            required: true,
        },
        // Only admins and the price engine need the underlying development price.
        basePrice: { type: Number, select: false },
        priceAt: Number,
        // Future prices are server-only. Ordinary stock queries never return them.
        movement: {
            type: new mongoose.Schema({
                developmentId: mongoose.Schema.Types.ObjectId,
                prices: [Number],
                startedAt: Number,
                nextAt: Number,
                cursor: Number,
            }),
            select: false,
        },
        companyInfo: {
            type: String,
            default: "",
        },
    },
    { timestamps: true }
);

stockSchema.index({ "movement.nextAt": 1 }, { sparse: true });

const Stock = new mongoose.model("Stock", stockSchema);
export default Stock;
