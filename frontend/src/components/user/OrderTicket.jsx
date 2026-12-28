import { useState } from "react";
import { Link } from "react-router-dom";
import { ChartLine, Minus, Plus } from "lucide-react";
import { useTradeStore } from "../../store/useTradeStore";
import { useMarketStore } from "../../store/useMarketStore";
import { count, money, priceChange, signedMoney, signedPercent } from "../../lib/format";
import { Button } from "../ui/Button";

export default function OrderTicket({ stock, quick = false, initialShares = "1" }) {
    const [input, setInput] = useState(initialShares);
    const [pending, setPending] = useState(null);
    const { balance, portfolio, terms, loan, accountError, isTrading, buyStock, sellStock } = useTradeStore();
    const open = useMarketStore(s => s.marketOpen);
    const endedAt = useMarketStore(s => s.endedAt);
    const stale = useMarketStore(s => s.stocksError);
    const holding = portfolio.find(item => item.ticker === stock.ticker);
    const owned = holding?.amount ?? 0;
    const change = priceChange(stock);
    const shares = Number(input);
    const valid = Number.isSafeInteger(shares) && shares > 0;
    const total = valid ? Math.round(stock.price * shares * 100) / 100 : 0;
    const maxBuy = stock.price >= 0.01 ? Math.floor(Math.round(balance * 100) / Math.round(stock.price * 100)) : 0;
    const ready = terms && !accountError && !stale;
    const available = ready && open && !isTrading && valid && total > 0;
    const enough = total <= balance;
    const canSell = owned >= shares;
    const buyAfter = balance - total;
    const hint = !ready ? "Waiting for current prices and balances."
        : endedAt ? "Trading has ended."
        : !open ? "Trading resumes when the market opens."
        : !valid || !total ? "Enter a whole number of shares above zero."
        : !enough ? `You need ${money(total - balance)} more to buy.`
        : loan && buyAfter < loan.repayment ? `Buying leaves you ${money(loan.repayment - buyAfter)} short of loan repayment.`
        : null;

    async function trade(side) {
        if (!available || (side === "buy" ? !enough : !canSell)) return;
        setPending(side);
        const result = await (side === "buy" ? buyStock : sellStock)(stock.ticker, shares);
        if (result) setInput("1");
        setPending(null);
    }

    return (
        <section aria-label={`Trade ${stock.ticker}`} className="ticket-reveal min-w-0 space-y-4 p-3 min-[370px]:p-4 xl:p-5">
            <div className={quick ? "" : "max-[879px]:hidden"}>
                <div className="flex flex-wrap items-center justify-between gap-x-2">
                    <h2 className="section-title break-all">{quick ? stock.ticker : `Trade ${stock.ticker}`}</h2>
                    {quick && <Link className="inline-action" to={`/user/trade?stock=${stock._id}`}
                        state={{ stock: stock._id, shares: valid ? input : "1" }}>
                        <ChartLine className="size-4" aria-hidden />View chart
                    </Link>}
                </div>
                {quick && <p className="truncate text-sm text-phosphor-mid" title={stock.name}>{stock.name}</p>}
                <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <strong className="text-2xl tracking-tight">{money(stock.price)}</strong>
                    {change.percent != null && <span className={`text-xs ${change.absolute < 0 ? "loss" : change.absolute > 0 ? "gain" : "text-phosphor-mid"}`}>
                        {signedPercent(change.percent)} since open
                    </span>}
                </div>
            </div>
            <div className={`border-y border-phosphor/15 py-3 ${quick ? "" : "max-[879px]:!mt-0 max-[879px]:border-t-0 max-[879px]:pt-0"}`}>
                <div className="mb-2 flex flex-wrap justify-between gap-1">
                    <label htmlFor="order-shares">Shares</label>
                    <span className="text-xs text-phosphor-mid">You own {ready ? count(owned) : "—"}</span>
                </div>
                <div className="flex gap-2">
                    <Button icon size="lg" aria-label="Remove one share" disabled={isTrading || !valid || shares <= 1}
                        onClick={() => setInput(String(shares - 1))}><Minus className="size-4" aria-hidden /></Button>
                    <input id="order-shares" type="number" inputMode="numeric" min="1" step="1" placeholder="0"
                        className="control text-center" value={input} onChange={e => setInput(e.target.value)}
                        disabled={isTrading} aria-invalid={!valid} />
                    <Button icon size="lg" aria-label="Add one share" disabled={isTrading || shares >= Number.MAX_SAFE_INTEGER}
                        onClick={() => setInput(String(valid ? shares + 1 : 1))}><Plus className="size-4" aria-hidden /></Button>
                </div>
                <div className="mt-1 flex flex-wrap justify-between gap-x-2">
                    <button className="inline-action disabled:!text-phosphor-mid" aria-label="Set maximum affordable shares"
                        disabled={!ready || !maxBuy || isTrading} onClick={() => setInput(String(maxBuy))}>Set buy max · {ready ? count(maxBuy) : "—"}</button>
                    <button className="inline-action disabled:!text-phosphor-mid" aria-label="Set all owned shares"
                        disabled={!ready || !owned || isTrading} onClick={() => setInput(String(owned))}>Set sell max · {ready ? count(owned) : "—"}</button>
                </div>
                <div className="flex flex-wrap items-baseline justify-between gap-1 pt-1">
                    <span className="text-phosphor-mid">Estimated total</span>
                    <strong className="break-all text-lg">{valid ? money(total) : "—"}</strong>
                </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-center">
                {["buy", "sell"].map(side => {
                    const buy = side === "buy";
                    const allowed = buy ? enough : canSell;
                    const after = buy ? buyAfter : balance + total;
                    return (
                        <div key={side} className="flex min-w-0 flex-col">
                            <div className="mb-2 flex-1 text-xs text-phosphor-mid">
                                {buy ? "Cash after buy" : "Cash after sale"}
                                <div className="mt-1 break-words text-sm text-phosphor-bright">
                                    {!valid || !ready ? "—" : allowed ? money(after) : buy ? "Short on cash" : owned ? "Too many shares" : "No shares"}
                                </div>
                            </div>
                            <Button size="lg" variant={side} className="w-full !px-2 !text-sm !tracking-normal"
                                disabled={!available || !allowed} loading={pending === side}
                                aria-label={`${buy ? "Buy" : "Sell"} ${valid ? count(shares) : ""} ${stock.ticker}`}
                                onClick={() => trade(side)}>{buy ? "Buy" : "Sell"} {stock.ticker}</Button>
                        </div>
                    );
                })}
            </div>
            {hint && <p className="text-xs leading-relaxed text-phosphor-mid">{hint}{" "}
                {ready && open && valid && !enough && !loan && <Link className="text-phosphor underline" to="/user/loans">View loans</Link>}
            </p>}
            {valid && ready && canSell && (
                <p className="text-xs text-phosphor-mid">Sale vs. last buy <span className="text-phosphor-bright">{signedMoney(total - holding.tradePrice * shares)}</span></p>
            )}
        </section>
    );
}
