import { accountView, cents, repaymentUpdate, TERMS, updateAccount } from "../lib/loans.js";

export const account = (req, res) => res.json(accountView(req.user, req.clock));

export async function borrow(req, res) {
    const { user, clock } = req;
    if (user.loan) return res.status(409).json({ message: "Repay your current loan first." });
    const principal = req.body?.amount;
    if (!Number.isFinite(principal) || principal <= 0 || principal > TERMS.maxPrincipal || cents(principal) !== principal) {
        return res.status(400).json({ message: "Enter a loan amount from $0.01 to $3,000.00." });
    }
    const { rate } = clock;
    if (req.body.rate !== rate) {
        return res.status(409).json({ message: "The interest rate changed. Review the updated total." });
    }
    const { termMs } = TERMS;
    const interestCents = Math.round(Math.round(principal * 100) * Math.round(rate * 100) / 10000);
    const loan = {
        principal, rate, termMs,
        repayment: cents(principal + interestCents / 100),
        nextCheckMs: clock.time + termMs,
        borrowedAt: new Date(),
        dueAtMarketMs: clock.time + termMs,
        status: "active",
    };
    const updated = await updateAccount(user, { $set: { loan, balance: cents(user.balance + principal) } });
    if (!updated) return res.status(409).json({ message: "Account changed. Review the loan again." });
    res.status(201).json(accountView(updated, clock));
}

export async function repay(req, res) {
    const { user, clock } = req;
    if (!user.loan || String(user.loan._id) !== req.params.id) {
        return res.status(409).json({ message: "This loan is no longer active." });
    }
    if (cents(user.balance) < user.loan.repayment) {
        return res.status(409).json({ message: "You need more cash to repay this loan." });
    }
    const updated = await updateAccount(user, repaymentUpdate(user, false));
    if (!updated) return res.status(409).json({ message: "Account changed. Check the current balance." });
    res.json(accountView(updated, clock));
}
