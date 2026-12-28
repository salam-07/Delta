import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Check, Minus, Plus, Search } from "lucide-react";
import toast from "react-hot-toast";
import { useAdminStore } from "../../store/useAdminStore";
import { money, priceChange, signedPercent } from "../../lib/format";
import { priceSpeeds } from "../../lib/priceSpeeds";
import { Panel, PanelHeader } from "../ui/Panel";
import { Button } from "../ui/Button";
import { InlineNumberField } from "../ui/Field";

function PriceControl({ stock, move, onApplied }) {
    const [target, setTarget] = useState("");
    const [step, setStep] = useState("10");
    const [speed, setSpeed] = useState("normal");
    const { updateStock, updatingStockId } = useAdminStore();
    const busy = Boolean(updatingStockId);
    const amount = Number(step);
    const newPrice = Number(target);
    const basePrice = stock.basePrice ?? stock.price;
    const adjust = sign => {
        const base = newPrice > 0 ? newPrice : basePrice;
        setTarget(Math.max(0.01, base + sign * amount).toFixed(2));
    };
    const apply = async event => {
        event.preventDefault();
        if (busy || !target || newPrice === basePrice) return;
        if (await updateStock(stock._id, { newPrice, speed })) {
            setTarget("");
            toast.success(`${stock.ticker} → ${money(newPrice)} · ${priceSpeeds[speed]}`);
            onApplied();
        }
    };
    return (
        <form onSubmit={apply} className="space-y-3 border-b border-phosphor/20 p-3 xl:p-4">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 max-[359px]:gap-x-1.5">
                <Link to={`/admin/stocks/${stock._id}`} className="inline-flex items-center gap-1 text-base text-phosphor hover:underline">
                    {stock.ticker}<ArrowUpRight className="size-3.5" aria-hidden />
                </Link>
                <span className="text-xs text-phosphor-mid">Base <strong className="text-phosphor-bright min-[360px]:text-sm">{money(basePrice)}</strong></span>
                <span className="text-xs text-phosphor-mid">Market <strong className="text-phosphor min-[360px]:text-sm">{money(stock.price)}</strong></span>
                <span className="ml-auto truncate text-xs">
                    {move ? <span className="text-signal-cyan">→ {money(move.target)} · {move.left}s</span>
                        : <span className="hidden text-phosphor-mid xl:inline">Open {money(stock.openingPrice)}</span>}
                </span>
            </div>
            <div className="grid grid-cols-[1fr_1.45fr] items-end gap-3">
                <label className="min-w-0">
                    <span className="mb-1 block text-[10px] uppercase tracking-label text-phosphor-mid">Base target $</span>
                    <InlineNumberField aria-label="Target price" inputMode="decimal" min="0.01" step="0.01"
                        className="!h-10 w-full !text-sm placeholder:text-phosphor-mid" required disabled={busy}
                        value={target} placeholder={basePrice.toFixed(2)} onChange={e => setTarget(e.target.value)} />
                </label>
                <div className="min-w-0">
                    <label htmlFor="step-dollars" className="mb-1 block text-[10px] uppercase tracking-label text-phosphor-mid">Step $</label>
                    <div className="flex gap-1">
                        <Button variant="sell" icon className="!size-10" aria-label="Decrease target" onClick={() => adjust(-1)} disabled={busy || !(amount > 0)}>
                            <Minus className="size-4" aria-hidden />
                        </Button>
                        <InlineNumberField id="step-dollars" inputMode="decimal" min="0.01" step="0.01"
                            className="!h-10 min-w-0 flex-1 !text-sm" value={step} onChange={e => setStep(e.target.value)} />
                        <Button variant="buy" icon className="!size-10" aria-label="Increase target" onClick={() => adjust(1)} disabled={busy || !(amount > 0)}>
                            <Plus className="size-4" aria-hidden />
                        </Button>
                    </div>
                </div>
            </div>
            <div className="flex gap-2">
                <select value={speed} onChange={e => setSpeed(e.target.value)} aria-label="Price pace" disabled={busy}
                    className="h-10 min-w-0 flex-1 cursor-pointer border border-phosphor/25 bg-ink px-2 text-xs hover:border-phosphor/50">
                    {Object.entries(priceSpeeds).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
                <Button type="submit" variant="primary" className="!h-10 min-w-24" loading={updatingStockId === stock._id}
                    disabled={busy || !(newPrice > 0) || newPrice === basePrice}>{move ? "Replace" : "Apply"}</Button>
            </div>
        </form>
    );
}

export default function OverviewStocks({ stocks, moves, loading, onApplied, className }) {
    const [query, setQuery] = useState("");
    const [selected, setSelected] = useState(null);
    const active = stocks.find(stock => stock._id === selected) ?? stocks[0];
    const search = query.trim().toLowerCase();
    const matches = search ? stocks.filter(stock => `${stock.ticker} ${stock.name}`.toLowerCase().includes(search)) : stocks;
    return (
        <Panel className={`flex min-w-0 flex-col ${className}`}>
            <PanelHeader label={`Stocks · ${stocks.length}`}>
                <label className="flex items-center gap-1.5 border-b border-phosphor/30 py-1 text-phosphor-mid focus-within:border-phosphor">
                    <Search className="size-3.5" aria-hidden />
                    <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Find stock"
                        className="w-24 bg-transparent text-xs text-phosphor-bright placeholder:text-phosphor-mid xl:w-36" aria-label="Find stock" />
                </label>
                <Button as={Link} to="/admin/stocks" size="sm" icon variant="ghost" aria-label="Manage stocks">
                    <ArrowUpRight className="size-4" aria-hidden />
                </Button>
            </PanelHeader>
            {active && <PriceControl key={active._id} stock={active} move={moves.get(active._id)} onApplied={onApplied} />}
            <div role="region" aria-label="Stock list" tabIndex={0} className="min-h-0 flex-1 overflow-y-auto">
                <div className="sticky top-0 z-10 grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_4rem] gap-1 border-b border-phosphor/20 bg-ink-raised px-3 py-2 text-right text-[10px] uppercase tracking-label text-phosphor-mid xl:grid-cols-[1fr_6rem_6rem_5rem] xl:px-4">
                    <span className="text-left">Listing</span><span>Base</span><span>Market</span><span>vs open</span>
                </div>
                {matches.map(stock => {
                    const { percent, direction } = priceChange(stock);
                    const chosen = active._id === stock._id;
                    const move = moves.get(stock._id);
                    return (
                        <button type="button" key={stock._id} onClick={() => setSelected(stock._id)}
                            aria-pressed={chosen} title={stock.name}
                            className={`relative grid w-full scroll-mt-9 grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_4rem] items-center gap-1 border-b border-phosphor/10 px-3 py-2 text-right text-xs hover:bg-phosphor/10 focus-visible:-outline-offset-2 xl:grid-cols-[1fr_6rem_6rem_5rem] xl:px-4 ${chosen ? "bg-phosphor/10" : ""}`}>
                            <span className="truncate text-left">
                                <span className="sr-only">Adjust </span>
                                <span className={chosen ? "text-phosphor" : ""}>{stock.ticker}</span>
                                {chosen && <Check aria-hidden className="ml-1.5 inline size-3.5 text-phosphor" />}
                                <span className="mt-0.5 block truncate text-[11px] text-phosphor-mid">{stock.name}</span>
                            </span>
                            <span className="text-phosphor-mid">{money(stock.basePrice ?? stock.price)}
                                {move && <span className="mt-0.5 block text-[11px] text-signal-cyan"><span className="sr-only">Target </span><span aria-hidden>→ </span>{money(move.target)}</span>}
                            </span>
                            <span>{money(stock.price)}</span>
                            <span className={direction === "up" ? "text-signal-up" : direction === "down" ? "text-signal-down" : "text-phosphor-mid"}>
                                <span className="sr-only">Change since open </span>
                                {percent == null ? "—" : signedPercent(percent)}
                            </span>
                        </button>
                    );
                })}
                {!matches.length && <div className="p-4 text-xs text-phosphor-mid">
                    {loading ? "Loading stocks…" : stocks.length ? "No matches" : <Link to="/admin/stocks" className="text-phosphor underline">List a stock</Link>}
                </div>}
            </div>
        </Panel>
    );
}
