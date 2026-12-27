import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import UserLayout from "../../layouts/UserLayout";
import { useTradeStore } from "../../store/useTradeStore";
import { useMarketStore } from "../../store/useMarketStore";
import { Panel, PanelHeader } from "../../components/ui/Panel";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { TextField } from "../../components/ui/Field";
import { LoadingPanel } from "../../components/ui/Feedback";
import LoanClock from "../../components/user/LoanClock";
import { dateTime, money, signedMoney } from "../../lib/format";

const Line = ({ label, value, highlight = false }) => (
    <div className="flex items-baseline justify-between gap-2 py-2 sm:py-3">
        <dt className="text-xs text-phosphor-mid">{label}</dt>
        <dd className={highlight ? "text-base text-phosphor" : "text-sm text-phosphor-bright"}>{value}</dd>
    </div>
);

function LoanTicket() {
    const { terms, balance, portfolio, loan, updateLoan, isUpdatingLoan, accountError } = useTradeStore();
    const { marketOpen, loanRate } = useMarketStore();
    const heading = useRef(null);
    const [amount, setAmount] = useState("1000");
    const [confirm, setConfirm] = useState(null);
    const rate = loan?.rate ?? loanRate ?? terms.rate;
    const principal = loan?.principal ?? Number(amount);
    const valid = principal > 0 && principal <= terms.maxPrincipal && Math.round(principal * 100) / 100 === principal;
    const minutes = (loan?.termMs ?? terms.termMs) / 60000;
    const interestCents = Math.round(Math.round(principal * 100) * Math.round(rate * 100) / 10000);
    const repayment = loan?.repayment ?? principal + interestCents / 100;
    const interest = repayment - principal;
    const overdue = loan?.status === "overdue";
    const shortfall = repayment - balance;
    const canAct = !accountError && marketOpen && valid && (!loan || shortfall <= 0);
    const action = loan ? `Repay ${money(repayment)}` : valid ? `Borrow ${money(principal)}` : "Borrow";
    const reference = loan ? `${loan._id}:${repayment}` : `${principal}:${rate}`;

    return (
        <Panel ticks>
            <PanelHeader label={loan ? "Quick loan" : "Quick loan offer"}>
                <span className={`font-term text-xs ${overdue ? "text-signal-down" : "text-phosphor-mid"}`}>
                    {overdue ? "Overdue" : loan ? "Active" : marketOpen ? "Available" : "Market closed"}
                </span>
            </PanelHeader>
            <div className="grid gap-px bg-phosphor/15 font-term md:grid-cols-2">
                <div className="bg-ink-panel p-4 sm:p-6">
                    <h2 ref={heading} tabIndex={-1} className="text-balance text-lg text-phosphor-bright sm:text-xl">
                        {loan ? (
                            <>{overdue ? "Overdue" : "Repayment in"} <span className="text-phosphor"><LoanClock loan={loan} /></span></>
                        ) : `Borrow up to ${money(terms.maxPrincipal)}`}
                    </h2>
                    {!loan && (
                        <TextField label="Loan amount" prefix="$" type="number" min="0.01" step="0.01"
                            max={terms.maxPrincipal} inputMode="decimal" value={amount} containerClassName="mt-4"
                            onChange={event => setAmount(event.target.value)} aria-invalid={!valid}
                            hint={valid ? "One loan at a time, at any cash balance." : `Enter $0.01 to ${money(terms.maxPrincipal)} in dollars and cents.`} />
                    )}
                    <div className="mt-4 max-w-prose space-y-3 text-xs leading-relaxed text-phosphor-bright sm:text-sm">
                        {overdue ? (
                            <>
                                <p>Next collection in <LoanClock loan={loan} next />. You can still trade and repay manually.</p>
                                <p className="text-phosphor-mid">
                                    Original rate {rate}%. {loan.doublings ? `You missed ${loan.doublings} ${loan.doublings === 1 ? "retry" : "retries"}.` : "Interest has not increased yet."}
                                </p>
                            </>
                        ) : (
                            <p>We collect from cash after {minutes} minutes of open trading. You can repay early.
                                We’ll remind you every {terms.reminderMs / 60000} minutes.</p>
                        )}
                        <p className="border-t border-phosphor/20 pt-3">
                            {overdue
                                ? `If cash is short at the next retry, interest doubles and you’ll owe ${money(Math.min(Number.MAX_SAFE_INTEGER / 100, principal + 2 * interest))}.`
                                : "Short on cash at the deadline? We retry every 15 trading minutes. Interest doubles after each failed retry."}
                        </p>
                        <p className="text-phosphor-mid">Principal and interest count against your net worth. The clock pauses at market close.</p>
                    </div>
                </div>

                <div className="bg-ink-panel px-4 pb-4 pt-2 sm:px-6 sm:pb-6 sm:pt-3">
                    <dl className="divide-y divide-phosphor/15">
                        <Line label={loan ? "Borrowed" : "Loan amount"} value={valid ? money(principal) : "—"} />
                        <Line label={overdue ? "Interest now" : `Interest (${rate}%)`} value={valid ? signedMoney(interest) : "—"} />
                        <Line label="Total due" value={valid ? money(repayment) : "—"} highlight />
                        <Line label="Cash now" value={money(balance)} />
                        {!loan ? <Line label="Cash after loan" value={valid ? money(balance + principal) : "—"} /> : (
                            shortfall > 0 ? <Line label="Cash shortfall" value={money(shortfall)} /> :
                                <Line label="Cash after repayment" value={money(balance - repayment)} />
                        )}
                    </dl>
                    <div className="mt-3 space-y-3 text-xs leading-relaxed text-phosphor-mid">
                        {loan && shortfall > 0 && marketOpen && portfolio.length > 0 ? (
                            <Button as={Link} to="/user/trade" variant="primary" size="lg" className="w-full">Sell shares</Button>
                        ) : (
                            <Button className="w-full" variant="primary" size="lg" disabled={!canAct}
                                loading={isUpdatingLoan} onClick={() => setConfirm(reference)}>
                                {action}
                            </Button>
                        )}
                        {!marketOpen ? <p>Loan actions resume when the market opens.</p>
                            : loan && shortfall > 0 ? <p>Raise {money(shortfall)} before collection. Shares are never sold automatically.</p>
                            : loan ? <p>Keep {money(repayment)} in cash for automatic repayment.</p>
                            : null}
                    </div>
                </div>
            </div>
            <ConfirmDialog
                open={confirm === reference && canAct}
                title={`${action}?`}
                description={loan
                    ? `This clears your debt and leaves ${money(balance - repayment)} in cash. Your net worth stays the same.`
                    : `You owe ${money(repayment)} including ${money(interest)} interest. Collection is in ${minutes} trading minutes. Each failed 15-minute retry doubles the interest.`}
                confirmLabel={loan ? "Repay now" : "Accept loan"}
                variant="primary"
                loading={isUpdatingLoan}
                onCancel={() => setConfirm(null)}
                onConfirm={async () => {
                    await updateLoan(loan?._id, principal, rate);
                    setConfirm(null);
                    requestAnimationFrame(() => {
                        heading.current?.focus({ preventScroll: true });
                        heading.current?.scrollIntoView({ block: "nearest" });
                    });
                }}
            />
        </Panel>
    );
}

export default function UserLoans() {
    const { terms, loanHistory: history, accountError } = useTradeStore();
    return (
        <UserLayout title="Loans">
            {!terms ? (accountError ? null : <LoadingPanel label="Loading loans" />) : (
                <div className="mx-auto max-w-5xl space-y-6">
                    <LoanTicket />
                    <Panel>
                        <PanelHeader label="Loan history" />
                        {history.length === 0 ? (
                            <p className="px-4 py-5 font-term text-xs text-phosphor-mid">No settled loans yet.</p>
                        ) : (
                            <ul className="divide-y divide-phosphor/15 font-term text-xs">
                                {history.map(item => (
                                    <li key={item._id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 text-phosphor-mid">
                                        <span>Borrowed {money(item.principal)} · {dateTime(item.borrowedAt)}</span>
                                        <span className="text-phosphor-bright">
                                            {item.automatic ? "Auto-paid" : "Repaid"} {money(item.repayment)} · {money(item.repayment - item.principal)} interest
                                        </span>
                                        <span>{dateTime(item.settledAt)}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Panel>
                </div>
            )}
        </UserLayout>
    );
}
