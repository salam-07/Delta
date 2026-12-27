import mongoose from "mongoose";
import { SPEEDS } from "../lib/pricePath.js";

// create the database collection (table) for a development
const developmentSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            unique: true,
        },
        content: {
            type: String,
            required: true,
        },
        posted: {
            type: Boolean,
            default: false
        },
        publishedAt: Date,
        // Edits made after publication only affect a future publication.
        publishedTargets: { type: Array, default: undefined, select: false },
        stockPriceChanges: [
            {
                stockId: {
                    type: mongoose.Schema.Types.ObjectId,
                    ref: 'Stock',
                    required: true
                },
                ticker: {
                    type: String,
                    required: true
                },
                speed: { type: String, enum: Object.keys(SPEEDS), default: "normal" },
                newPrice: {
                    type: Number,
                    required: true,
                    min: 0.01
                }
            }
        ]
    },
    { timestamps: true }
);

const Development = new mongoose.model("Development", developmentSchema);
export default Development;
