import { memo, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Pencil, Plus } from "lucide-react";
import { useAdminStore } from "../../store/useAdminStore";
import { money, clockTime } from "../../lib/format";
import { speedLabel } from "../../lib/priceSpeeds";
import { Panel, PanelHeader } from "../ui/Panel";
import { Button } from "../ui/Button";
import DevelopmentEditor from "./DevelopmentEditor";

function PublishButton({ development, next = false }) {
    const { postDev, postingDevId } = useAdminStore();
    return (
        <Button size={next ? "md" : "sm"} variant={next ? "primary" : "default"}
            className={next ? "max-xl:!px-2" : "min-h-8 max-xl:!px-2"}
            loading={postingDevId === development._id} disabled={Boolean(postingDevId)}
            onClick={() => postDev(development._id, { status: !development.posted })}>
            {next ? "Publish next" : development.posted ? "Withdraw" : "Publish"}
        </Button>
    );
}

export function NextDevelopment({ drafts, loading, onEdit }) {
    const next = drafts[0];
    return (
        <Panel ticks className="flex min-w-0 items-center justify-between gap-3 p-3 xl:p-4">
            <div className="min-w-0">
                <h2 className="mb-1.5 text-[10px] uppercase tracking-label text-phosphor-mid">Next development</h2>
                {next ? (
                    <button className="line-clamp-2 w-full break-words text-left text-sm hover:underline xl:text-base"
                        title={next.title} onClick={() => onEdit(next)}>{next.title}</button>
                ) : <p className="text-sm">{loading ? "Loading…" : "Queue empty"}</p>}
            </div>
            {next ? <PublishButton development={next} next /> :
                <Button onClick={() => onEdit({})} disabled={loading}>New draft</Button>}
        </Panel>
    );
}

export function CurrentTargets({ current, stocks, moves, loading, className }) {
    const targets = current?.publishedTargets ?? current?.stockPriceChanges ?? [];
    const byId = new Map(stocks.map(stock => [stock._id, stock]));
    return (
        <Panel className={`flex min-h-0 min-w-0 flex-col ${className}`}>
            <PanelHeader label={`Current targets · ${targets.length}`}>
                {current && <span className="text-[11px] text-signal-cyan">{clockTime(current.publishedAt ?? current.updatedAt ?? current.createdAt)}</span>}
            </PanelHeader>
            {current && <Link to={`/admin/developments/${current._id}`}
                className="block shrink-0 truncate border-b border-phosphor/15 bg-ink-raised px-4 py-2 text-sm hover:underline" title={current.title}>
                {current.title}
            </Link>}
            {targets.length ? (
                <ul className="min-h-0 overflow-y-auto" aria-label="Published targets" tabIndex={0}>
                    {targets.map(target => {
                        const stock = byId.get(target.stockId);
                        const move = moves.get(target.stockId);
                        const running = move && move.developmentId === current._id;
                        const status = !stock ? (loading ? "…" : "Delisted") : running ? `${move.left}s`
                            : move ? "Replaced" : (stock.basePrice ?? stock.price) === target.newPrice ? "Reached" : "Off target";
                        return (
                            <li key={target.stockId} className="flex items-center justify-between gap-2 border-b border-phosphor/10 px-3 py-2 text-xs xl:px-4">
                                <span className="min-w-0">
                                    {stock ? <Link to={`/admin/stocks/${stock._id}`} className="hover:underline">{target.ticker}</Link> : target.ticker}
                                    <span className="mt-0.5 block text-[10px] text-phosphor-mid">{speedLabel(target.speed)}</span>
                                </span>
                                <span className="text-right">
                                    {money(stock?.basePrice ?? stock?.price)} <span className="text-phosphor-mid">→</span> <span className="text-signal-cyan">{money(target.newPrice)}</span>
                                    <span className={`mt-0.5 block text-[11px] ${running || status === "Reached" ? "text-phosphor" : "text-phosphor-mid"}`}>{status}</span>
                                </span>
                            </li>
                        );
                    })}
                </ul>
            ) : <p className="p-4 text-xs text-phosphor-mid">{loading ? "Loading…" : current ? "No price targets" : "No published development"}</p>}
        </Panel>
    );
}

export function DevelopmentDialog({ development, onClose }) {
    const dialog = useRef(null);
    useEffect(() => {
        const element = dialog.current;
        element.showModal();
        return () => element.close();
    }, []);
    return (
        <dialog ref={dialog} className="m-auto max-h-[92dvh] w-[94vw] max-w-2xl overflow-y-auto bg-ink text-phosphor-bright backdrop:bg-ink/85"
            onCancel={onClose} aria-label={development._id ? "Edit development" : "New development"}>
            <DevelopmentEditor compact development={development} onClose={onClose} />
        </dialog>
    );
}

export const OverviewDevelopments = memo(function OverviewDevelopments({ drafts, published, loading, onEdit, className }) {
    const [live, setLive] = useState(false);
    const list = live ? published : drafts;
    return (
        <Panel className={`flex min-h-0 min-w-0 flex-col ${className}`}>
            <PanelHeader label="Developments">
                <Button size="sm" variant="ghost" onClick={() => onEdit({})}><Plus className="size-3.5" aria-hidden />Draft</Button>
                <Button size="sm" icon variant="ghost" as={Link} to="/admin/developments" aria-label="Manage developments">
                    <ArrowUpRight className="size-4" aria-hidden />
                </Button>
            </PanelHeader>
            <div className="flex shrink-0 border-b border-phosphor/20 bg-ink-raised">
                {[`Drafts · ${drafts.length}`, `Published · ${published.length}`].map((label, i) => (
                    <button key={i} aria-pressed={live === Boolean(i)} onClick={() => setLive(Boolean(i))}
                        className="flex-1 border-b-2 border-transparent py-2 text-xs text-phosphor-mid hover:text-phosphor-bright aria-pressed:border-phosphor aria-pressed:text-phosphor">{label}</button>
                ))}
            </div>
            <ul key={String(live)} className="min-h-0 flex-1 overflow-y-auto" aria-label="Development list" tabIndex={0}>
                {list.map(dev => (
                    <li key={dev._id} className="flex items-center gap-1 border-b border-phosphor/10 px-3 py-2.5 xl:gap-2 xl:px-4">
                        <Link to={`/admin/developments/${dev._id}`} className="min-w-0 flex-1 text-xs hover:text-phosphor" title={dev.title}>
                            <span className="block truncate">{dev.title}</span>
                            <span className="mt-1 block truncate text-[11px] text-phosphor-mid">
                                {dev.stockPriceChanges?.length > 0 && <span className="text-signal-cyan">{dev.stockPriceChanges.map(c => c.ticker).join(", ")} · </span>}
                                {dev.content}
                            </span>
                        </Link>
                        <Button icon variant="ghost" onClick={() => onEdit(dev)} aria-label={`Edit ${dev.title}`}>
                            <Pencil className="size-3.5" aria-hidden />
                        </Button>
                        <PublishButton development={dev} />
                    </li>
                ))}
                {!list.length && <li className="p-4 text-xs text-phosphor-mid">
                    {loading ? "Loading…" : live ? "Nothing published" : "No drafts"}
                </li>}
            </ul>
        </Panel>
    );
});
