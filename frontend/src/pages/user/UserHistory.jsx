import { useEffect, useState } from "react";
import UserLayout from "../../layouts/UserLayout";
import { useTradeStore } from "../../store/useTradeStore";
import { Panel } from "../../components/ui/Panel";
import { Button } from "../../components/ui/Button";
import { SkeletonRows } from "../../components/ui/Feedback";
import { Filter, Notice, Refresh, SearchBox } from "../../components/user/ParticipantTools";
import { count, dateTime, money, signedMoney } from "../../lib/format";

const PAGE = 20;
const total = trade => trade.total ?? trade.amount * trade.tradePrice;

export default function UserHistory() {
    const { tradeHistory, isLoadingHistory, viewHistory, historyError } = useTradeStore();
    const [visible, setVisible] = useState(PAGE);
    const [side, setSide] = useState("All");
    const [search, setSearch] = useState("");
    useEffect(() => { viewHistory(); }, [viewHistory]);

    const query = search.trim().toLowerCase();
    const orders = tradeHistory.filter(trade => (side === "All" || trade.type === side.toLowerCase()) &&
        `${trade.stockId?.ticker ?? trade.ticker ?? ""} ${trade.stockId?.name ?? ""}`.toLowerCase().includes(query));
    const volume = orders.reduce((sum, trade) => sum + Number(total(trade)), 0);
    const buys = orders.filter(trade => trade.type === "buy").length;
    const remaining = orders.length - visible;

    return (
        <UserLayout title="Trade history" actions={<Refresh onClick={viewHistory} busy={isLoadingHistory} />}>
            <div className="mx-auto max-w-4xl space-y-4">
                <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                    <SearchBox label="Find a stock" value={search} onChange={value => { setSearch(value); setVisible(PAGE); }} />
                    <Filter label="Order type" options={["All", "Buy", "Sell"]} value={side} onChange={value => { setSide(value); setVisible(PAGE); }} />
                </div>
                <Panel>
                    {historyError && <p role="alert" className="p-4 text-sm">Couldn’t refresh your history. Try Refresh.</p>}
                    {isLoadingHistory && !tradeHistory.length ? <SkeletonRows /> : orders.length ? <>
                        <div className="section-bar">
                            <h2 className="section-title">{count(orders.length)} {orders.length === 1 ? "trade" : "trades"}</h2>
                            <span className="text-xs text-phosphor-mid">Bought {buys} · Sold {orders.length - buys}</span>
                        </div>
                        <div className="flex flex-wrap justify-between gap-1 bg-ink-raised px-4 py-2 text-xs text-phosphor-mid">
                            <span>Traded {money(volume)} · Avg {money(volume / orders.length)}</span>
                            <span>Cash change</span>
                        </div>
                        <ul className="lines">
                            {orders.slice(0, visible).map(trade => {
                                const buy = trade.type === "buy";
                                return <li key={trade._id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                                    <div>
                                        <strong>{buy ? "Bought" : "Sold"} {trade.stockId?.ticker ?? trade.ticker ?? "Delisted stock"}</strong>
                                        <span className="ml-3 hidden text-xs text-phosphor-mid sm:inline">{trade.stockId?.name}</span>
                                        <p className="mt-1 text-xs text-phosphor-mid">{count(trade.amount)} × {money(trade.tradePrice)}</p>
                                    </div>
                                    <div className="ml-auto text-right">
                                        <span className={buy ? "" : "gain"}>{signedMoney(total(trade) * (buy ? -1 : 1))}</span>
                                        <time className="mt-1 block text-[11px] text-phosphor-mid sm:text-xs">{dateTime(trade.createdAt)}</time>
                                    </div>
                                </li>;
                            })}
                        </ul>
                        {remaining > 0 && <div className="border-t border-phosphor/20 p-4 text-center">
                            <Button onClick={() => setVisible(n => n + PAGE)}>Show {Math.min(PAGE, remaining)} more</Button>
                        </div>}
                    </> : tradeHistory.length ? <Notice title="No matching trades">
                        <button className="inline-action" onClick={() => { setSearch(""); setSide("All"); }}>Clear filters</button>
                    </Notice> : !historyError && <Notice title="No trades yet" to="/user" action="Browse the market">Your purchases and sales will appear here.</Notice>}
                </Panel>
            </div>
        </UserLayout>
    );
}
