import { useState, useSyncExternalStore } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useMarketStore } from "../../store/useMarketStore";
import { useTradeStore } from "../../store/useTradeStore";
import { Panel } from "../ui/Panel";
import { SkeletonRows } from "../ui/Feedback";
import { money, priceChange, signedPercent, signedMoney, count } from "../../lib/format";
import OrderTicket from "./OrderTicket";
import { Filter, Notice, SearchBox } from "./ParticipantTools";

const wide = window.matchMedia("(min-width: 900px)");
function subscribe(callback) {
    wide.addEventListener("change", callback);
    return () => wide.removeEventListener("change", callback);
}

export default function UserStockTable() {
    const stocks = useMarketStore(s => s.stocks);
    const loading = useMarketStore(s => s.isStocksLoading);
    const error = useMarketStore(s => s.stocksError);
    const portfolio = useTradeStore(s => s.portfolio);
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState("All");
    const [selected, setSelected] = useState(null);
    const desktop = useSyncExternalStore(subscribe, () => wide.matches);
    const owned = new Map(portfolio.map(h => [h.ticker, h.amount]));
    const query = search.trim().toLowerCase();
    const listings = stocks.filter(stock => (filter === "All" || owned.has(stock.ticker)) &&
        `${stock.ticker} ${stock.name}`.toLowerCase().includes(query));
    const active = listings.find(stock => stock._id === selected) ?? (desktop ? listings[0] : null);
    const columns = "grid grid-cols-[minmax(0,1fr)_auto_5.5rem_1rem] items-center gap-2 px-3 min-[370px]:px-4 sm:gap-5 sm:grid-cols-[minmax(0,1fr)_auto_7rem_1rem]";

    return (
        <div className={`grid items-start gap-5 ${active ? "min-[900px]:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[minmax(0,1fr)_24rem]" : ""}`}>
            <Panel className="min-w-0">
                <div className="flex flex-wrap gap-2 p-3 min-[370px]:p-4">
                    <SearchBox label="Find a stock" value={search} onChange={setSearch} />
                    <Filter label="Show stocks" options={["All", "Owned"]} value={filter} onChange={setFilter} />
                </div>
                <div className={`${columns} border-y border-phosphor/15 bg-ink-raised py-2 text-right text-xs text-phosphor-mid`}>
                    <span className="text-left">Stock · {listings.length}</span><span>Price</span><span>Since open</span>
                </div>
                {!stocks.length && loading ? <SkeletonRows /> : !listings.length ? (
                    <Notice title={error ? "Prices unavailable" : !stocks.length ? "No stocks listed yet" :
                        query ? "No matching stocks" : "You don’t own shares yet"}>
                        {stocks.length > 0 && <button className="inline-action" onClick={() => { setSearch(""); setFilter("All"); }}>Show all stocks</button>}
                    </Notice>
                ) : (
                    <ul className="lines">
                        {listings.map(stock => {
                            const change = priceChange(stock);
                            const selected = active?._id === stock._id;
                            const Icon = selected && !desktop ? ChevronDown : ChevronRight;
                            return (
                                <li key={stock._id}>
                                    <button className={`${columns} w-full scroll-mt-3 py-3 text-right hover:bg-phosphor/5 focus-visible:-outline-offset-2 ${selected ? "bg-phosphor/10" : ""}`}
                                        aria-expanded={!desktop ? selected : undefined} aria-pressed={desktop ? selected : undefined}
                                        onClick={event => {
                                            setSelected(selected && !desktop ? null : stock._id);
                                            const row = event.currentTarget;
                                            if (!desktop && !selected) requestAnimationFrame(() => row.scrollIntoView({ block: "start" }));
                                        }}>
                                        <span className="min-w-0 text-left">
                                            <span className="sr-only">Trade </span>
                                            <strong className={selected ? "text-phosphor" : ""}>{stock.ticker}</strong>
                                            {!desktop && !selected && !owned.has(stock.ticker) && <span className="ml-2 text-[11px] text-phosphor" aria-hidden>Trade</span>}
                                            {owned.has(stock.ticker) && <span className="ml-2 text-xs text-signal-cyan">{count(owned.get(stock.ticker))} held</span>}
                                            <span className="mt-0.5 block truncate text-xs text-phosphor-mid" title={stock.name}>{stock.name}</span>
                                        </span>
                                        <span>{money(stock.price)}</span>
                                        <span className={`text-[13px] ${change.absolute > 0 ? "gain" : change.absolute < 0 ? "loss" : "text-phosphor-mid"}`}>
                                            {change.percent == null ? "—" : signedPercent(change.percent)}
                                            {change.absolute != null && <span className="block text-xs">{signedMoney(change.absolute)}</span>}
                                        </span>
                                        <Icon aria-hidden className="size-4 text-phosphor-mid" />
                                    </button>
                                    {selected && !desktop && <OrderTicket stock={stock} quick />}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </Panel>
            {desktop && active && <Panel ticks className="!sticky top-4">
                <OrderTicket quick key={active._id} stock={active} />
            </Panel>}
        </div>
    );
}
