import mongoose from "mongoose";

export const STARTING_CASH = 3000;

const loanSchema = new mongoose.Schema({
    principal: { type: Number, required: true },
    rate: { type: Number, required: true },
    repayment: { type: Number, required: true },
    termMs: { type: Number, required: true },
    dueAtMarketMs: { type: Number, required: true },
    borrowedAt: { type: Date, required: true },
    status: { type: String, enum: ["active", "repaid", "overdue"], required: true },
    nextCheckMs: Number,
    doublings: { type: Number, default: 0 },
    settledAt: Date,
    automatic: Boolean,
});

// create the database collection (table) for a user
const userSchema = new mongoose.Schema(
    {
        email: {
            type: String,
            required: true,
            unique: true,
        },
        fullName: {
            type: String,
            required: true,
        },
        password: {
            type: String,
            required: true,
            minlength: 4
        },
        role: {
            type: String,
            default: "user"
        },
        balance: {
            type: Number,
            default: STARTING_CASH
        },
        loan: loanSchema,
        loanHistory: [loanSchema],
        dividendIds: { type: [String], select: false },
        pendingDividends: [{
            _id: String,
            ticker: String,
            shares: Number,
            perShare: Number,
            amount: Number,
        }],
        portfolio: [{
            ticker: {
                type: String,
                required: true
            },
            tradePrice: {
                type: Number,
                required: true
            },
            amount: {
                type: Number,
                required: true,
                default: 0
            }
        }]
    },
    { timestamps: true }
);

userSchema.index({ "loan.nextCheckMs": 1 }, { sparse: true });

const User = new mongoose.model("User", userSchema);
export default User;
