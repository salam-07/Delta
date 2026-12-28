import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import UserLayout from "../../layouts/UserLayout";
import { useTradeStore } from "../../store/useTradeStore";
import { useMarketStore } from "../../store/useMarketStore";
import { Panel } from "../../components/ui/Panel";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { LoadingPanel } from "../../components/ui/Feedback";
import LoanClock from "../../components/user/LoanClock";
import { dateTime, money, signedMoney } from "../../lib/format";

function LoanTicket() {
    const { terms, balance, portfolio, loan, updateLoan, isUpdatingLoan, accountError } = useTradeStore();
    const { marketOpen, loanRate, endedAt } = useMarketStore();
    const heading = useRef(null);
    const [amount, setAmount] = useState("1000");
    const [confirm, setConfirm] = useState(null);
    if (endedAt) return (
        <Panel ticks className="space-y-2 p-5">
            <h2 className="section-title">Final debt</h2>
            <p className="text-2xl">{money(loan?.repayment ?? 0)}</p>
            {loan && <p className="text-sm text-phosphor-mid">{money(loan.principal)} borrowed + {money(loan.repayment - loan.principal)} interest</p>}
        </Panel>
    );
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
            <div className="grid md:grid-cols-2">
                <div className="min-w-0 p-4 sm:p-6">
                    <h2 ref={heading} tabIndex={-1} className="flex flex-wrap items-center justify-between gap-3 text-base font-bold">
                        {loan ? overdue ? "Loan overdue" : "Repayment in" : "Quick loan"}
                        {loan ? <span className="text-xl text-phosphor"><LoanClock loan={loan} /></span> :
                            <span className="text-sm font-normal text-phosphor-mid">{minutes} trading minutes</span>}
                    </h2>
                    {!loan ? <>
                        <label className="mt-5 block" htmlFor="principal">Loan amount ($)</label>
                        <input className="control mt-2 !text-lg" id="principal" type="number" min="0.01" step="0.01"
                            max={terms.maxPrincipal} inputMode="decimal" value={amount} disabled={isUpdatingLoan}
                            onChange={event => setAmount(event.target.value)} aria-invalid={!valid} aria-describedby="amount-guide" />
                        <div className="mt-2 flex gap-2">
                            {[500, 1000, terms.maxPrincipal].map(sum => (
                                <button key={sum} className="h-10 flex-1 border border-phosphor/25 text-xs hover:border-phosphor aria-pressed:bg-phosphor/10 aria-pressed:text-phosphor"
                                    aria-pressed={sum === principal} disabled={isUpdatingLoan} onClick={() => setAmount(String(sum))}>
                                    {sum === terms.maxPrincipal ? "Max" : `$${sum}`}
                                </button>
                            ))}
                        </div>
                        <p id="amount-guide" className={`mt-3 text-[13px] ${valid ? "text-phosphor-mid" : "loss"}`}>
                            {valid ? `Borrow up to ${money(terms.maxPrincipal)}. One loan at a time.` : `Enter $0.01 to ${money(terms.maxPrincipal)} in dollars and cents.`}
                        </p>
                    </> : <div className="mt-5 space-y-3">
                        <p className="text-2xl font-bold tracking-tight">{money(repayment)} due</p>
                        {overdue && <p>Next collection in <LoanClock loan={loan} next />.</p>}
                        <p className="text-phosphor-mid">{shortfall > 0 ? `You need ${money(shortfall)} more cash. Shares are never sold automatically.`
                            : "You have enough cash to repay now."}</p>
                        {overdue && <p className="text-[13px] text-phosphor-mid">Original rate {rate}%. Failed retries · {loan.doublings || 0}</p>}
                    </div>}
                </div>
                <div className="min-w-0 border-t border-phosphor/20 bg-ink-raised p-4 sm:p-6 md:border-l md:border-t-0">
                    <h2 className="section-title">{loan ? "Repayment" : "Loan preview"}</h2>
                    <dl className="lines mt-2">
                        <div><dt>{loan ? "Borrowed" : "Loan amount"}</dt><dd>{valid ? money(principal) : "—"}</dd></div>
                        <div><dt>{overdue ? "Interest now" : `Interest (${rate}%)`}</dt><dd>{valid ? signedMoney(interest) : "—"}</dd></div>
                        <div><dt>Total due</dt><dd className="text-lg font-bold text-phosphor">{valid ? money(repayment) : "—"}</dd></div>
                        <div><dt>Cash now</dt><dd>{money(balance)}</dd></div>
                        <div><dt>{!loan ? "Cash after loan" : shortfall > 0 ? "Cash needed" : "Cash after repayment"}</dt>
                            <dd className={loan && shortfall > 0 ? "loss" : ""}>{valid ? money(!loan ? balance + principal : Math.abs(shortfall)) : "—"}</dd>
                        </div>
                    </dl>
                    {loan && shortfall > 0 && marketOpen && portfolio.length > 0 ? (
                        <Button as={Link} to="/user/portfolio" variant="primary" size="lg" className="mt-3 w-full">View shares to sell</Button>
                    ) : (
                        <Button className="mt-3 w-full" variant="primary" size="lg" disabled={!canAct}
                            loading={isUpdatingLoan} onClick={() => setConfirm(reference)}>
                            {action}
                        </Button>
                    )}
                    {!marketOpen && <p className="mt-2 text-sm">Loan actions resume when trading opens.</p>}
                </div>
            </div>
            <div className="space-y-2 border-t border-phosphor/20 p-4 text-[13px] leading-relaxed sm:px-6">
                <p>{overdue ? `If the next collection fails, interest doubles and you’ll owe ${money(Math.min(Number.MAX_SAFE_INTEGER / 100, principal + 2 * interest))}. You can still trade or repay early.`
                    : `We collect from cash after ${minutes} trading minutes. If cash is short, we retry every ${minutes} trading minutes. Each failed retry doubles the interest.`}</p>
                <p className="text-phosphor-mid">You can repay early. Reminders arrive every {terms.reminderMs / 60000} trading minutes. The clock pauses when trading closes. We subtract the amount due from your net worth.</p>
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
                        <div className="section-bar"><h2 className="section-title">Loan history</h2></div>
                        {history.length === 0 ? (
                            <p className="px-4 py-5 text-sm text-phosphor-mid">Repaid loans will appear here.</p>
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
