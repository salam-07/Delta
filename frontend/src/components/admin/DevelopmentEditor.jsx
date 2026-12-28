import { useState } from "react";
import { useAdminStore } from "../../store/useAdminStore";
import { useMarketStore } from "../../store/useMarketStore";
import { Panel, PanelHeader } from "../ui/Panel";
import { Button } from "../ui/Button";
import { FieldLabel, InlineNumberField, TextAreaField, TextField } from "../ui/Field";
import { EmptyState, LoadingPanel } from "../ui/Feedback";
import { priceSpeeds, speedLabel } from "../../lib/priceSpeeds";
import { money } from "../../lib/format";

export default function DevelopmentEditor({ development, onClose, compact = false }) {
    const { createDev, updateDev, creatingDev, updatingDev } = useAdminStore();
    const { stocks, isStocksLoading } = useMarketStore();
    const [form, setForm] = useState(() => ({
        title: development?.title ?? "",
        content: development?.content ?? "",
        targets: (development?.stockPriceChanges ?? []).map(({ stockId, ticker, newPrice, speed }) => ({
            stockId, ticker, newPrice, speed: speed ?? "normal",
        })),
    }));
    const isEdit = Boolean(development?._id);
    const saving = isEdit ? updatingDev : creatingDev;

    const setField = (name, value) => setForm((prev) => ({ ...prev, [name]: value }));

    const targets = form.targets.filter(target => target.newPrice !== "");
    const targetsByStock = new Map(form.targets.map(target => [target.stockId, target]));

    const setTarget = (stock, patch) => {
        setForm(prev => {
            const current = prev.targets.find(target => target.stockId === stock._id);
            const rest = prev.targets.filter(target => target.stockId !== stock._id);
            const target = current ?? { stockId: stock._id, ticker: stock.ticker, newPrice: "", speed: "normal" };
            return { ...prev, targets: [...rest, { ...target, ...patch }] };
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!form.title.trim() || !form.content.trim()) return;

        const payload = {
            title: form.title.trim(),
            content: form.content.trim(),
            stockPriceChanges: targets.map(target => ({ ...target, newPrice: Number(target.newPrice) })),
        };

        // The form stays filled on failure — a duplicate title rejects the
        // whole request, and losing the draft to it would be worse than the
        // rejection itself.
        const saved = isEdit ? await updateDev(development._id, payload) : await createDev(payload);
        if (saved) onClose();
    };

    return (
        <Panel ticks>
            <PanelHeader label={isEdit ? "Edit development" : "New development"} />

            <form onSubmit={handleSubmit} className={compact ? "space-y-3 p-4" : "space-y-5 px-4 py-5"}>
                <TextField
                    label="Headline"
                    value={form.title}
                    onChange={(e) => setField("title", e.target.value)}
                    placeholder="Central bank holds rates"
                    autoComplete="off"
                    hint={compact ? undefined : "Must be unique across all developments."}
                    required
                />

                <TextAreaField
                    label="Body"
                    value={form.content}
                    onChange={(e) => setField("content", e.target.value)}
                    placeholder="What happened, and what it means for the market."
                    rows={compact ? 3 : 8}
                    required
                />

                <div className="space-y-2">
                    <FieldLabel>Price targets — optional</FieldLabel>
                    {!compact && <p className="font-term text-[11px] leading-relaxed text-phosphor-mid">
                        Set a target and speed for each stock you want to move. Prices update every second after publication. Leave other targets blank.
                    </p>}

                    {isStocksLoading && stocks.length === 0 ? (
                        <div className="panel-inset">
                            <LoadingPanel label="Loading listings" />
                        </div>
                    ) : stocks.length === 0 ? (
                        <div className="panel-inset">
                            <EmptyState
                                label="No listings"
                                description="There are no stocks to move. This development can still be published as news."
                            />
                        </div>
                    ) : (
                        <div className="panel-inset max-h-72 overflow-y-auto">
                            <ul>
                                {stocks.map((stock) => (
                                    <li
                                        key={stock._id}
                                        className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)] items-center gap-2 border-b border-phosphor/10 px-3 py-2.5 last:border-b-0 sm:grid-cols-[1fr_7rem_11rem] sm:gap-4"
                                    >
                                        <span className="col-span-2 min-w-0 sm:col-span-1">
                                            <span className="block font-term text-xs text-phosphor-bright">
                                                {stock.ticker}
                                            </span>
                                            <span className="block truncate font-term text-[11px] text-phosphor-mid">
                                                Base {money(stock.basePrice ?? stock.price)} · Market {money(stock.price)} · {stock.name}
                                            </span>
                                        </span>
                                        <InlineNumberField
                                            value={targetsByStock.get(stock._id)?.newPrice ?? ""}
                                            onChange={(e) => setTarget(stock, { newPrice: e.target.value })}
                                            placeholder="Target $"
                                            step="0.01"
                                            min="0.01"
                                            className="!h-9 w-full min-w-0"
                                            aria-label={`Target price for ${stock.ticker} in dollars`}
                                        />
                                        <select
                                            aria-label={`Speed for ${stock.ticker}`}
                                            className="h-9 min-w-0 border border-phosphor/25 bg-ink px-1 font-term text-xs text-phosphor-bright hover:border-phosphor/40 focus:border-phosphor sm:px-2"
                                            value={targetsByStock.get(stock._id)?.speed ?? "normal"}
                                            onChange={e => setTarget(stock, { speed: e.target.value })}
                                        >
                                            {Object.entries(priceSpeeds).map(([speed, label]) => (
                                                <option key={speed} value={speed}>{label}</option>
                                            ))}
                                        </select>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {targets.length > 0 ? (
                        <ul className="flex flex-wrap gap-x-5 gap-y-1 font-term text-[11px] leading-relaxed text-signal-cyan">
                            {targets.map(target => (
                                <li key={target.stockId}>{target.ticker} → {money(target.newPrice)} ({speedLabel(target.speed)})</li>
                            ))}
                        </ul>
                    ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-3 border-t border-phosphor/15 pt-4">
                    <Button type="submit" variant="primary" loading={saving}>
                        {isEdit ? "Save changes" : "Save draft"}
                    </Button>
                    <Button variant="ghost" onClick={onClose} disabled={saving}>
                        Cancel
                    </Button>
                    {!compact && !isEdit ? (
                        <span className="font-term text-[11px] text-phosphor-mid">
                            Saved as a draft. Nothing reaches participants until you publish it.
                        </span>
                    ) : null}
                </div>
            </form>
        </Panel>
    );
}
