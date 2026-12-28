import { Link } from "react-router-dom";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import LoanClock from "../../components/user/LoanClock";
import UserLayout from "../../layouts/UserLayout";
import { useTradeStore } from "../../store/useTradeStore";
import { useMarketStore } from "../../store/useMarketStore";
import { Panel } from "../../components/ui/Panel";
import { SkeletonRows } from "../../components/ui/Feedback";
import { Notice, Refresh } from "../../components/user/ParticipantTools";
import { count, money, signedMoney, signedPercent } from "../../lib/format";

function Holdings({ portfolio, stocks, ready, value }) {
    const byTicker = new Map(stocks.map(stock => [stock.ticker, stock]));
    return (
        <Panel>
            <div className="section-bar">
                <h2 className="section-title">Your stocks · {portfolio.length}</h2>
                <Link className="inline-action" to="/user">Find stocks <ArrowUpRight className="size-4" aria-hidden /></Link>
            </div>
            {!ready ? <SkeletonRows rows={3} /> : !portfolio.length ?
                <Notice title="You don’t own shares yet" to="/user" action="Browse the market">Buy your first share to track its value here.</Notice> :
                <>
                    <ul className="lines">
                        {portfolio.map(item => {
                            const stock = byTicker.get(item.ticker);
                            const total = stock ? stock.price * item.amount : 0;
                            const cost = item.amount * item.tradePrice;
                            const gain = Math.round((total - cost) * 100) / 100;
                            return (
                                <li key={item.ticker} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 p-4 md:grid-cols-[minmax(0,1fr)_auto_auto] md:gap-x-8">
                                    <div className="min-w-0">
                                        <strong>{item.ticker}</strong>
                                        <span className="ml-2 text-xs text-phosphor-mid">{count(item.amount)} {item.amount === 1 ? "share" : "shares"}</span>
                                        <p className="truncate text-xs text-phosphor-mid">{stock?.name ?? "No longer listed"}</p>
                                    </div>
                                    {stock && <div className="text-right md:col-start-2">
                                        <strong className="text-base">{money(total)}</strong>
                                        <p className={`text-xs ${gain === 0 ? "text-phosphor-mid" : gain > 0 ? "gain" : "loss"}`}>
                                            {signedMoney(gain)} {cost > 0 && `(${signedPercent(gain / cost * 100)})`}
                                        </p>
                                    </div>}
                                    <div className="col-start-1 text-xs leading-relaxed text-phosphor-mid md:col-span-2">
                                        Last buy {money(item.tradePrice)}{stock && <span className="block min-[480px]:ml-5 min-[480px]:inline">Now {money(stock.price)}</span>}
                                    </div>
                                    {stock && <Link to={`/user/trade?stock=${stock._id}`} className="inline-action justify-self-end md:col-start-3 md:row-span-2 md:row-start-1">
                                        Trade {item.ticker}<ChevronRight className="size-4" aria-hidden />
                                    </Link>}
                                </li>
                            );
                        })}
                    </ul>
                    <div className="section-bar !border-b-0 border-t border-phosphor/20 bg-ink-raised">
                        <span>Holdings value</span><strong>{money(value)}</strong>
                    </div>
                </>}
        </Panel>
    );
}

export default function UserPortfolio() {
    const { portfolio, balance, refreshAccount, debt, loan, terms, accountError,
        getNetWorth, getPortfolioValue, getProfitLoss, getProfitLossPercentage } = useTradeStore();
    const { endedAt, stocks, fetchAllStocks, isStocksLoading, stocksError } = useMarketStore();
    const ready = terms && !accountError && !stocksError && (!isStocksLoading || stocks.length > 0);
    const value = getPortfolioValue();
    const gain = getProfitLoss();
    return (
        <UserLayout title="Portfolio" actions={<Refresh busy={isStocksLoading} onClick={() => { refreshAccount(); fetchAllStocks(); }} />}>
            <div className="grid items-start gap-5 min-[960px]:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[23rem_minmax(0,1fr)]">
                <div className="space-y-5">
                    <Panel ticks>
                        <div className="section-bar">
                            <h2 className="section-title">Net worth</h2>
                            <strong className="text-xl tracking-tight text-phosphor">{ready ? money(getNetWorth()) : "—"}</strong>
                        </div>
                        <dl className="lines px-4">
                            <div><dt>Cash</dt><dd>{ready ? money(balance) : "—"}</dd></div>
                            <div><dt>Stocks</dt><dd>{ready ? signedMoney(value) : "—"}</dd></div>
                            <div><dt>Debt with interest</dt><dd className={debt ? "loss" : ""}>{ready ? money(-debt || 0) : "—"}</dd></div>
                            <div><dt>Since you started</dt><dd className={gain > 0 ? "gain" : gain < 0 ? "loss" : ""}>
                                {ready ? `${signedMoney(gain)} (${signedPercent(getProfitLossPercentage())})` : "—"}
                            </dd></div>
                        </dl>
                    </Panel>
                    <Panel>
                        <div className="section-bar !border-b-0">
                            <h2 className="text-sm">{loan && endedAt ? "Final debt" : loan ? <>Loan {loan.status === "overdue" ? "overdue" : "due in"} <LoanClock loan={loan} /></> : terms ? "No active loan" : "Loans"}</h2>
                            <Link to="/user/loans" className="inline-action">{loan && !endedAt ? "Manage" : "View loans"}<ChevronRight className="size-4" aria-hidden /></Link>
                        </div>
                        {loan && <div className="px-4 pb-4 text-[13px] leading-relaxed text-phosphor-mid">
                            {money(loan.principal)} borrowed + {money(debt - loan.principal)} interest
                            {!endedAt && balance < debt && <p className="loss">{money(debt - balance)} more cash needed</p>}
                        </div>}
                    </Panel>
                </div>
                <div className="min-w-0 space-y-3">
                    <Holdings portfolio={portfolio} stocks={stocks} ready={ready} value={value} />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        {portfolio.length > 0 && <p className="text-xs text-phosphor-mid">Stock gains compare the current price with your last buy.</p>}
                        <Link to="/user/history" className="inline-action">Trade history <ChevronRight className="size-4" aria-hidden /></Link>
                    </div>
                </div>
            </div>
        </UserLayout>
    );
}
