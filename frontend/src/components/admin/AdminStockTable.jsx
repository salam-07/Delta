import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronUp, Landmark, RefreshCw, Trash2 } from "lucide-react";
import { useMarketStore } from "../../store/useMarketStore";
import { useAdminStore } from "../../store/useAdminStore";
import { Panel, PanelHeader } from "../ui/Panel";
import { Button } from "../ui/Button";
import { Change } from "../ui/Readout";
import { InlineNumberField } from "../ui/Field";
import { EmptyState, SkeletonRows } from "../ui/Feedback";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { money, priceChange } from "../../lib/format";
import { axiosInstance } from "../../lib/axios";
import toast from "react-hot-toast";

const DEFAULT_STEP = 10;

function dividendKey() {
    // getRandomValues also works over HTTP on a classroom LAN.
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, "0")).join("");
}

/**
 * Market control: every listing, its live price, and the controls that move it.
 *
 * One link per row, on the ticker. Every cell used to be wrapped in its own
 * `<Link>` to the same stock, which put five identical links in the tab order
 * per row and made the price controls sit inside a navigation target.
 */
const AdminStockTable = ({
    showActions = true,
    showDeleteColumn = true,
    showRefreshButton = true,
    title = "Listings",
}) => {
    const [steps, setSteps] = useState({});
    const [dividends, setDividends] = useState({});
    const [pendingDelete, setPendingDelete] = useState(null);

    const { stocks, isStocksLoading, fetchAllStocks, endedAt } = useMarketStore();
    const { updateStock, deleteStock, updatingStockId, deletingStockId } = useAdminStore();

    useEffect(() => {
        fetchAllStocks();
    }, [fetchAllStocks]);

    const step = (stockId) => {
        const raw = steps[stockId];
        const parsed = parseFloat(raw);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_STEP;
    };

    const adjust = (stock, direction) => {
        const delta = step(stock._id) * direction;
        const newPrice = Math.max(0.01, (stock.basePrice ?? stock.price) + delta);
        updateStock(stock._id, { newPrice });
    };

    const dividendControls = ({ _id, ticker }) => {
        const draft = dividends[_id] ?? { value: "" };
        const update = next => setDividends(prev => ({ ...prev, [_id]: next }));
        const send = async event => {
            event.preventDefault();
            if (!draft.value || draft.busy) return;
            const perShare = Number(draft.value);
            const requestId = draft.requestId ?? dividendKey();
            update({ ...draft, requestId, busy: true });
            try {
                const { data } = await axiosInstance.post(`/admin/stocks/${_id}/dividends`, { perShare, requestId });
                update({ value: "" });
                if (data.holders) {
                    toast.success(`${ticker} dividend sent. ${money(data.total)} paid to ${data.holders} ${data.holders === 1 ? "holder" : "holders"}.`);
                } else {
                    toast(`Nobody holds ${ticker}. No dividend paid.`);
                }
            } catch (error) {
                update({ ...draft, requestId, busy: false });
                toast.error(error.response?.data?.message || "Couldn’t confirm payment. Retry with the same amount.");
            }
        };
        return (
            <form onSubmit={send} aria-label={`${ticker} dividend`} className="flex items-center justify-center gap-2 max-xl:mt-3">
                <label className="flex min-w-0 flex-1 items-center gap-2 text-xs text-phosphor-mid xl:flex-none">
                    <span className="shrink-0 xl:hidden">$/share</span>
                    <InlineNumberField aria-label={`Dividend per share for ${ticker} in dollars`}
                        className="min-w-0 flex-1 placeholder:text-phosphor-mid max-xl:!h-10 xl:w-20"
                        min="0.01" step="0.01" inputMode="decimal" placeholder="0.00" required
                        value={draft.value} disabled={draft.busy}
                        onChange={event => update({ value: event.target.value })} />
                </label>
                <Button type="submit" size="sm" className="max-xl:!h-10" loading={draft.busy}
                    disabled={!draft.value}>Send dividend</Button>
            </form>
        );
    };

    const priceControls = (stock) => {
        const busy = updatingStockId === stock._id;
        return (
            <div className="flex items-center justify-center gap-1.5">
                <Button
                    size="sm"
                    variant="buy"
                    icon
                    onClick={() => adjust(stock, 1)}
                    disabled={busy}
                    aria-label={`Raise ${stock.ticker} by ${money(step(stock._id))}`}
                >
                    <ChevronUp className="size-3.5" aria-hidden="true" />
                </Button>
                <InlineNumberField
                    value={steps[stock._id] ?? DEFAULT_STEP}
                    onChange={(e) => setSteps((prev) => ({ ...prev, [stock._id]: e.target.value }))}
                    min="0.01"
                    step="1"
                    className="w-16"
                    aria-label={`Price step for ${stock.ticker} in dollars`}
                />
                <Button
                    size="sm"
                    variant="sell"
                    icon
                    onClick={() => adjust(stock, -1)}
                    disabled={busy}
                    aria-label={`Lower ${stock.ticker} by ${money(step(stock._id))}`}
                >
                    <ChevronDown className="size-3.5" aria-hidden="true" />
                </Button>
            </div>
        );
    };

    const ticker = (stock) => (
        <Link
            to={`/admin/stocks/${stock._id}`}
            className="border border-phosphor/30 bg-phosphor/10 px-1.5 py-0.5 font-term text-xs text-phosphor
                transition-colors hover:border-phosphor hover:bg-phosphor/20"
        >
            {stock.ticker}
        </Link>
    );

    return (
        <>
            <Panel ticks>
                <PanelHeader label={title}>
                    {showRefreshButton ? (
                        <Button size="sm" variant="ghost" onClick={fetchAllStocks} disabled={isStocksLoading}>
                            <RefreshCw
                                className={`size-3 shrink-0 ${isStocksLoading ? "animate-spin" : ""}`}
                                aria-hidden="true"
                            />
                            Refresh
                        </Button>
                    ) : null}
                </PanelHeader>

                {isStocksLoading && stocks.length === 0 ? (
                    <SkeletonRows rows={5} />
                ) : stocks.length === 0 ? (
                    <EmptyState
                        icon={Landmark}
                        label="No listings"
                        description={endedAt ? "The market ended without any listings." : "The market has nothing to trade. List a stock to open the board."}
                        action={!endedAt &&
                            <Button as={Link} to="/admin/stocks" variant="primary">
                                List a stock
                            </Button>
                        }
                    />
                ) : (
                    <>
                        <div className={`hidden overflow-x-auto ${showActions ? "xl:block" : "lg:block"}`}>
                            <table className={`w-full ${showActions ? "max-[1440px]:[&_td]:px-2 max-[1440px]:[&_th]:px-2" : ""}`}>
                                <caption className="sr-only">
                                    Listed stocks with live prices{showActions && ", price controls and dividends"}
                                </caption>
                                <thead>
                                    <tr className="border-b border-phosphor/20 bg-ink-raised">
                                        <th scope="col" className="px-4 py-2 text-left font-term text-[10px] uppercase tracking-label text-phosphor-mid">
                                            Ticker
                                        </th>
                                        <th scope="col" className="px-4 py-2 text-left font-term text-[10px] uppercase tracking-label text-phosphor-mid">
                                            Name
                                        </th>
                                        <th scope="col" className="px-4 py-2 text-right font-term text-[10px] uppercase tracking-label text-phosphor-mid">
                                            Open
                                        </th>
                                        <th scope="col" className="px-4 py-2 text-right font-term text-[10px] uppercase tracking-label text-phosphor-mid">
                                            Market
                                        </th>
                                        <th scope="col" className="px-4 py-2 text-right font-term text-[10px] uppercase tracking-label text-phosphor-mid">
                                            Change
                                        </th>
                                        {showActions ? (
                                            <th scope="col" className="px-4 py-2 text-center font-term text-[10px] uppercase tracking-label text-phosphor-mid">
                                                Adjust base
                                            </th>
                                        ) : null}
                                        {showActions && (
                                            <th scope="col" className="px-2 py-2 text-center font-term text-[10px] uppercase tracking-label text-phosphor-mid">
                                                Dividend ($/share)
                                            </th>
                                        )}
                                        {showDeleteColumn ? (
                                            <th scope="col" className="px-4 py-2 text-right font-term text-[10px] uppercase tracking-label text-phosphor-mid">
                                                Delist
                                            </th>
                                        ) : null}
                                    </tr>
                                </thead>
                                <tbody>
                                    {stocks.map((stock) => {
                                        const change = priceChange(stock);
                                        return (
                                            <tr key={stock._id} className="data-row">
                                                <td className="px-4 py-3">{ticker(stock)}</td>
                                                <td title={stock.name} className="max-w-[14rem] truncate px-4 py-3 font-term text-sm text-phosphor-bright max-[1440px]:max-w-32">
                                                    {stock.name}
                                                </td>
                                                <td className="px-4 py-3 text-right font-term text-sm text-phosphor-mid">
                                                    {money(stock.openingPrice)}
                                                </td>
                                                <td className="px-4 py-3 text-right font-term text-sm text-phosphor-bright">
                                                    {money(stock.price)}
                                                    <span className="mt-0.5 block whitespace-nowrap text-[11px] text-phosphor-mid">Base {money(stock.basePrice ?? stock.price)}</span>
                                                </td>
                                                <td className="px-4 py-3 text-right text-xs">
                                                    <Change absolute={change.absolute} percent={change.percent} />
                                                </td>
                                                {showActions ? (
                                                    <td className="px-4 py-3">{priceControls(stock)}</td>
                                                ) : null}
                                                {showActions && <td className="px-2 py-3">{dividendControls(stock)}</td>}
                                                {showDeleteColumn ? (
                                                    <td className="px-4 py-3 text-right">
                                                        <Button
                                                            size="sm"
                                                            variant="danger"
                                                            icon
                                                            onClick={() => setPendingDelete(stock)}
                                                            loading={deletingStockId === stock._id}
                                                            aria-label={`Delist ${stock.ticker}`}
                                                        >
                                                            <Trash2 className="size-3.5" aria-hidden="true" />
                                                        </Button>
                                                    </td>
                                                ) : null}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        <ul className={showActions ? "md:grid md:grid-cols-2 md:divide-x md:divide-phosphor/15 xl:hidden" : "lg:hidden"}>
                            {stocks.map((stock) => {
                                const change = priceChange(stock);
                                return (
                                    <li key={stock._id} className="border-b border-phosphor/15 px-4 py-3.5 last:border-b-0">
                                        <div className="flex items-center justify-between gap-3">
                                            {ticker(stock)}
                                            <span className="flex flex-wrap justify-end gap-x-3 font-term text-xs text-phosphor-mid">
                                                <span>Base {money(stock.basePrice ?? stock.price)}</span>
                                                <span>Market <strong className="text-phosphor-bright">{money(stock.price)}</strong></span>
                                            </span>
                                        </div>
                                        <div className="mt-1.5 flex items-baseline justify-between gap-3">
                                            <span className="min-w-0 truncate font-term text-xs text-phosphor-mid">
                                                {stock.name}
                                            </span>
                                            <Change
                                                absolute={change.absolute}
                                                percent={change.percent}
                                                className="shrink-0 text-xs"
                                            />
                                        </div>
                                        {showActions || showDeleteColumn ? (
                                            <div className="mt-3 flex items-center justify-between gap-3">
                                                {showActions ? priceControls(stock) : <span />}
                                                {showDeleteColumn ? (
                                                    <Button
                                                        size="sm"
                                                        variant="danger"
                                                        icon
                                                        onClick={() => setPendingDelete(stock)}
                                                        loading={deletingStockId === stock._id}
                                                        aria-label={`Delist ${stock.ticker}`}
                                                    >
                                                        <Trash2 className="size-3.5" aria-hidden="true" />
                                                    </Button>
                                                ) : null}
                                            </div>
                                        ) : null}
                                        {showActions && dividendControls(stock)}
                                    </li>
                                );
                            })}
                        </ul>
                    </>
                )}
            </Panel>

            <ConfirmDialog
                open={!endedAt && Boolean(pendingDelete)}
                title={`Delist ${pendingDelete?.ticker ?? ""}?`}
                description={
                    pendingDelete
                        ? `${pendingDelete.name} is removed from the market board and can no longer be traded. Participants keep any shares they already hold, and this cannot be undone.`
                        : undefined
                }
                confirmLabel="Delist"
                loading={deletingStockId === pendingDelete?._id}
                onConfirm={async () => {
                    const id = pendingDelete._id;
                    setPendingDelete(null);
                    await deleteStock(id);
                }}
                onCancel={() => setPendingDelete(null)}
            />
        </>
    );
};

export default AdminStockTable;
