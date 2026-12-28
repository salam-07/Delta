import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Presentation, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import { axiosInstance } from "../../lib/axios";
import { useMarketStore } from "../../store/useMarketStore";
import { useSocketStore } from "../../store/useSocketStore";
import AdminLayout from "../../layouts/AdminLayout";
import OverviewStocks from "../../components/admin/OverviewStocks";
import { CurrentTargets, DevelopmentDialog, NextDevelopment, OverviewDevelopments } from "../../components/admin/OverviewDevelopments";
import { Panel } from "../../components/ui/Panel";
import { Button } from "../../components/ui/Button";
import { TextField } from "../../components/ui/Field";
import { Lamp } from "../../components/ui/Feedback";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import AdminStockTable from "../../components/admin/AdminStockTable";
import { dateTime } from "../../lib/format";

function MarketControl() {
    const { marketOpen, isMarketStatusLoading, toggleMarketStatus } = useMarketStore();
    return (
        <Panel className="col-span-2 flex min-w-0 items-center justify-between gap-2 px-3 py-2 xl:col-span-1 xl:flex-col xl:items-stretch xl:p-2.5">
            <h2 className="flex items-center gap-2 text-[10px] uppercase tracking-label text-phosphor-mid">
                <Lamp on={marketOpen} />Market {marketOpen ? "open" : "closed"}
            </h2>
            <Button variant={marketOpen ? "danger" : "buy"} className="!h-10 xl:!px-1 max-sm:!text-[10px]"
                onClick={toggleMarketStatus} loading={isMarketStatusLoading}>
                {marketOpen ? "Close market" : "Open market"}
            </Button>
        </Panel>
    );
}

function RateControl({ id, label, rate, onSave, max }) {
    const [draft, setDraft] = useState(null);
    const [saving, setSaving] = useState(false);
    const value = draft ?? rate ?? "";
    const save = async event => {
        event.preventDefault();
        if (saving || value === "") return;
        setSaving(true);
        if (await onSave(Number(value))) setDraft(null);
        setSaving(false);
    };

    return (
        <Panel className="min-w-0 p-2.5">
            <form onSubmit={save} className="flex h-full flex-col justify-between gap-2">
                <label htmlFor={id} className="text-[10px] uppercase tracking-label text-phosphor-mid">
                    {id === "loan-rate" ? <>Loan <span className="max-[389px]:hidden">interest </span>rate</> : label}
                </label>
                <div className="flex gap-1.5">
                    <TextField id={id} aria-label={label} type="number" value={value} min="0" max={max} step="0.01"
                        required inputMode="decimal" suffix="%" containerClassName="min-w-0 flex-1" className="!pl-2 !pr-6" disabled={saving}
                        onChange={event => setDraft(event.target.value)} />
                    <Button type="submit" className="!h-10 !px-2" loading={saving}
                        aria-label={`Apply ${label.toLowerCase()}`} disabled={rate == null || value === "" || Number(value) === rate}>OK</Button>
                </div>
            </form>
        </Panel>
    );
}

function usePriceMoves(stocks) {
    const [moves, setMoves] = useState([]);
    const request = useRef(0);
    const fetchMoves = useCallback(async () => {
        const id = ++request.current;
        try {
            const { data } = await axiosInstance.get("/admin/price-moves");
            if (id === request.current) setMoves(data);
        } catch {
            toast.error("Could not load active price changes.");
        }
    }, []);

    const active = useMemo(() => {
        const byId = new Map(stocks.map(stock => [stock._id, stock]));
        const result = new Map();
        for (const move of moves) {
            const stock = byId.get(move.stockId);
            if (!stock) continue;
            const left = Math.ceil((move.endsAt - Math.max(stock.priceAt ?? 0, move.startedAt)) / 1000);
            if (left > 0) result.set(stock._id, { ...move, left });
        }
        return result;
    }, [stocks, moves]);

    return { active, fetchMoves };
}

const publicationTime = dev => dev.publishedAt ?? dev.updatedAt ?? dev.createdAt ?? "";
const sections = ["Stocks", "Targets", "Developments"];

export default function AdminHome() {
    const { fetchMarketStatus, fetchAllStocks, stocks, isStocksLoading, devs, isDevsLoading, fetchAllDevsAsAdmin } = useMarketStore();
    const socket = useSocketStore(state => state.socket);
    const { active, fetchMoves } = usePriceMoves(stocks);
    const [editing, setEditing] = useState(null);
    const [section, setSection] = useState("Stocks");
    const { endedAt, resultsReady, finishMarket, isEnding } = useMarketStore();
    const { loanRate, setLoanRate, volatility, setVolatility } = useMarketStore();
    const [confirmEnd, setConfirmEnd] = useState(false);
    const cancelEnd = useCallback(() => {
        if (!isEnding) setConfirmEnd(false);
    }, [isEnding]);

    const loadBoard = useCallback(() => {
        fetchAllDevsAsAdmin();
        fetchMoves();
    }, [fetchAllDevsAsAdmin, fetchMoves]);

    useEffect(() => {
        fetchAllStocks();
        loadBoard();
        socket?.on("connect", loadBoard);
        socket?.on("developmentsChanged", loadBoard);
        socket?.on("draftsChanged", fetchAllDevsAsAdmin);
        socket?.on("priceMovesChanged", fetchMoves);
        return () => {
            socket?.off("connect", loadBoard);
            socket?.off("developmentsChanged", loadBoard);
            socket?.off("draftsChanged", fetchAllDevsAsAdmin);
            socket?.off("priceMovesChanged", fetchMoves);
        };
    }, [fetchAllStocks, loadBoard, socket, fetchAllDevsAsAdmin, fetchMoves]);

    // The server returns newest drafts first, using _id to break timestamp ties.
    const drafts = useMemo(() => devs.filter(dev => !dev.posted).reverse(), [devs]);
    const published = useMemo(() => devs.filter(dev => dev.posted)
        .sort((a, b) => publicationTime(b).localeCompare(publicationTime(a))), [devs]);

    const actions = (
        <>
            <Button size="sm" icon variant="ghost" className="max-[380px]:!hidden" aria-label="Refresh overview" disabled={isDevsLoading || isStocksLoading}
                onClick={() => { fetchMarketStatus(); fetchAllStocks(); loadBoard(); }}>
                <RefreshCw className={`size-3.5 ${isDevsLoading || isStocksLoading ? "animate-spin" : ""}`} aria-hidden />
            </Button>
            <Button as={Link} to="/admin/display" target="_blank" rel="noopener" size="sm" aria-label="Display" className="max-sm:!h-10">
                <Presentation className="size-3.5" aria-hidden /><span className="hidden sm:inline">Display</span>
            </Button>
            {!endedAt && <Button variant="danger" size="sm" className="max-sm:!h-10" onClick={() => setConfirmEnd(true)}>Market End</Button>}
        </>
    );
    if (endedAt) return (
        <AdminLayout title="Overview" actions={actions}>
            <div className="space-y-4">
                <Panel ticks className="flex flex-wrap items-center justify-between gap-4 p-5">
                    <div>
                        <h2 className="text-lg text-phosphor-bright">Market ended</h2>
                        <p className="mt-1 text-sm text-phosphor-mid">{dateTime(endedAt)}</p>
                    </div>
                    {resultsReady ? <Button as={Link} to="/admin/users" variant="primary">Participant cards</Button> :
                        <Button loading={isEnding} onClick={finishMarket}>Retry saving results</Button>}
                </Panel>
                <AdminStockTable title="Final prices" showActions={false} showDeleteColumn={false} showRefreshButton={false} />
            </div>
        </AdminLayout>
    );
    const visibility = name => section === name ? "" : "max-md:hidden";
    return (
        <AdminLayout title="Overview" actions={actions}>
            <div className="grid h-[calc(100dvh-8.5rem)] grid-rows-[auto_auto_auto_minmax(19rem,1fr)] gap-3 sm:h-[calc(100dvh-9.5rem)] md:h-[min(58rem,calc(100dvh-9rem))] md:grid-cols-2 md:grid-rows-[auto_minmax(26rem,1fr)]">
                <div className="grid min-w-0 grid-cols-2 gap-2 xl:grid-cols-3 xl:gap-3">
                    <MarketControl />
                    <RateControl id="loan-rate" label="Loan interest rate" rate={loanRate} onSave={setLoanRate} />
                    <RateControl id="volatility" label="Volatility" rate={volatility} onSave={setVolatility} max={100} />
                </div>
                <NextDevelopment drafts={drafts} loading={isDevsLoading} onEdit={setEditing} />

                <div role="group" aria-label="Overview sections" className="flex border border-phosphor/30 md:hidden">
                    {sections.map(name => (
                        <button type="button" key={name} aria-pressed={section === name} onClick={() => setSection(name)}
                            className="h-10 flex-auto text-xs text-phosphor-mid aria-pressed:bg-phosphor/15 aria-pressed:text-phosphor">{name}</button>
                    ))}
                </div>
                <div className="grid min-w-0 grid-rows-1 gap-3 md:col-span-2 md:grid-cols-2 md:grid-rows-[2fr_3fr]">
                    <OverviewStocks stocks={stocks} moves={active} loading={isStocksLoading}
                        className={`min-h-0 md:row-span-2 ${visibility("Stocks")}`}
                        onApplied={() => { if (!socket?.connected) fetchMoves(); }} />
                    <CurrentTargets current={published[0]} stocks={stocks} moves={active}
                        loading={isDevsLoading || isStocksLoading} className={visibility("Targets")} />
                    <OverviewDevelopments drafts={drafts} published={published} onEdit={setEditing}
                        loading={isDevsLoading} className={visibility("Developments")} />
                </div>
            </div>
            {editing && <DevelopmentDialog development={editing} onClose={() => setEditing(null)} />}
            <ConfirmDialog open={confirmEnd} focusCancel title="End the market permanently?"
                description="Trading and signups will stop. Prices and final balances will freeze, and each participant will see their performance card. You can’t reopen the market."
                confirmLabel="End market" loading={isEnding} onCancel={cancelEnd}
                onConfirm={async () => { await finishMarket(); setConfirmEnd(false); }} />
        </AdminLayout>
    );
}
