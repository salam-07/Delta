import { useEffect, useRef, useState } from "react";
import { Download, X } from "lucide-react";
import { axiosInstance } from "../lib/axios";
import { money, signedMoney, signedPercent } from "../lib/format";
import { performanceCard } from "../lib/performanceCard";
import { Button } from "./ui/Button";

export default function PerformanceDialog({ participantId, onClose }) {
    const dialog = useRef(null);
    const [card, setCard] = useState(null);
    const [error, setError] = useState(false);
    const [retry, setRetry] = useState(0);
    useEffect(() => {
        const element = dialog.current;
        element.showModal();
        return () => element.close();
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        let url;
        const endpoint = participantId ? `/admin/users/${participantId}/performance` : "/trade/performance";
        async function generate() {
            try {
                const { data } = await axiosInstance.get(endpoint, { signal: controller.signal });
                const blob = await performanceCard(data);
                if (controller.signal.aborted) return;
                url = URL.createObjectURL(blob);
                setCard({ url, data });
            } catch {
                if (!controller.signal.aborted) setError(true);
            }
        }
        generate();
        return () => {
            controller.abort();
            if (url) URL.revokeObjectURL(url);
        };
    }, [participantId, retry]);

    const data = card?.data;
    const file = data && `Delta-${data.fullName.replace(/[^\p{L}\p{N}]+/gu, "-")}-${data.endedAt.slice(0, 10)}.png`;
    return (
        <dialog ref={dialog} aria-labelledby="result-heading" onCancel={onClose}
            className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-auto bg-ink p-0 font-term text-paper backdrop:bg-ink">
            <div className="mx-auto flex min-h-full max-w-5xl flex-col items-center justify-center gap-4 px-4 py-6 sm:px-8 md:flex-row md:gap-10">
                <div className="contents md:flex md:max-w-xs md:flex-1 md:flex-col md:items-start md:gap-5">
                    <h1 id="result-heading" className="text-balance text-center text-xl font-bold tracking-tight md:text-left md:text-2xl">
                        {participantId ? "Performance card" : "The market has ended"}
                    </h1>
                    <div className="order-last flex w-full max-w-sm flex-wrap justify-center gap-2 md:flex-col">
                        {card && <Button as="a" href={card.url} download={file} variant="primary" className="!h-11 !px-3">
                            <Download aria-hidden className="size-4" />Download PNG
                        </Button>}
                        <Button onClick={onClose} className="!h-11 !px-3"><X aria-hidden className="size-4" />Close</Button>
                    </div>
                </div>
                {error ? <div role="alert" className="space-y-4 text-center">
                    <p>Couldn’t generate this card.</p>
                    <Button onClick={() => { setError(false); setRetry(n => n + 1); }}>Try again</Button>
                </div> : !card ? <p role="status" className="py-20 text-sm text-phosphor-mid">Preparing performance card…</p> :
                    <img src={card.url} width="1200" height="1500"
                        className="h-auto w-[min(100%,max(16rem,calc(80dvh-8rem)))] max-w-lg md:w-[min(50%,72dvh)]"
                        alt={`${data.fullName}, ${data.endedAt.slice(0, 10)}. Final net worth ${money(data.netWorth)}. Return ${signedMoney(data.profit)}, ${signedPercent(data.profit / data.startingCash * 100)}. Cash ${money(data.cash)}. Holdings ${money(data.holdings)}. Debt ${money(data.debt)}. ${data.buys} buys, ${data.sells} sells. Total traded ${money(data.traded)}.`} />}
            </div>
        </dialog>
    );
}
