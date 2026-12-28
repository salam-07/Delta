import { useEffect, useState } from "react";
import PerformanceDialog from "../PerformanceDialog";
import { Link, Outlet } from "react-router-dom";
import { LogOut, X } from "lucide-react";
import { useAuthStore } from "../../store/useAuthStore";
import { useMarketStore } from "../../store/useMarketStore";
import { useTradeStore } from "../../store/useTradeStore";
import { useSocketStore } from "../../store/useSocketStore";
import { compactMoney, count, money } from "../../lib/format";
import { Lamp } from "../ui/Feedback";
import "./participant.css";

function Figure({ label, value }) {
    const amount = value == null ? "—" : money(value);
    return (
        <span className="flex flex-col items-end gap-0.5 leading-tight sm:flex-row sm:items-baseline sm:gap-3">
            <span className="text-[11px] text-phosphor-mid sm:text-sm">{label}</span>
            <strong className="text-[13px] sm:text-base" title={amount}>
                {amount.length > 11 ? <><span className="sm:hidden">{compactMoney(value)}</span><span className="hidden sm:inline">{amount}</span></> : amount}
            </strong>
        </span>
    );
}

function ParticipantHeader() {
    const logout = useAuthStore(s => s.logout);
    const { marketOpen, endedAt, stocks, stocksError, isStocksLoading } = useMarketStore();
    const { balance, terms, getNetWorth, accountError } = useTradeStore();
    const ready = terms && !accountError;
    return (
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-phosphor/25 px-3 sm:h-16 sm:gap-6 sm:px-6">
            <Link to="/user" aria-label="Delta market" className="flex items-center gap-2.5">
                <img src="/logo.svg" alt="" className="size-5" />
                <span className="hidden font-board text-2xl tracking-cell text-phosphor sm:inline">DELTA</span>
            </Link>
            <span className="flex items-center gap-1.5 text-[11px] sm:text-sm">
                {terms && <Lamp on={marketOpen} />}
                <span className="hidden md:inline">Market</span>{endedAt ? "Ended" : terms ? marketOpen ? "Open" : "Closed" : "…"}
            </span>
            <Link to="/user/portfolio" className="ml-auto flex items-center gap-3 hover:text-phosphor min-[370px]:gap-5 sm:gap-8">
                <Figure label="Cash" value={ready ? balance : null} />
                <Figure label="Net worth" value={ready && !stocksError && (!isStocksLoading || stocks.length) ? getNetWorth() : null} />
            </Link>
            <button onClick={logout} className="hidden items-center gap-2 px-2 py-3 text-sm text-phosphor-mid hover:text-phosphor-bright lg:flex">
                <LogOut className="size-4" aria-hidden />Sign out
            </button>
        </header>
    );
}

function DividendNotice() {
    const pending = useTradeStore(s => s.pendingDividends);
    const dismiss = useTradeStore(s => s.dismissDividend);
    const payment = pending[0];
    if (!payment) return null;
    return (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-phosphor/25 bg-phosphor/10 pl-3 pr-1 sm:pl-6 sm:pr-3">
            <div role="status" className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1 py-2 text-xs sm:text-sm">
                <strong className="break-words text-phosphor">{payment.ticker} dividend +{money(payment.amount)}</strong>
                <span>{count(payment.shares)} {payment.shares === 1 ? "share" : "shares"} × {money(payment.perShare)}</span>
            </div>
            <button onClick={() => dismiss(payment._id)} aria-label="Dismiss dividend notification"
                className="flex h-11 shrink-0 items-center gap-2 px-3 text-xs text-phosphor-mid hover:text-phosphor-bright">
                {pending.length > 1 && <span>1 of {count(pending.length)}</span>}<X className="size-4" aria-hidden />
            </button>
        </div>
    );
}

// Keep account polling and the loan reminder clock alive across participant routes.
export default function ParticipantSession() {
    const fetchStocks = useMarketStore(s => s.fetchAllStocks);
    const fetchNews = useMarketStore(s => s.fetchAllDev);
    const open = useMarketStore(s => s.marketOpen);
    const endedAt = useMarketStore(s => s.endedAt);
    const resultsReady = useMarketStore(s => s.resultsReady);
    const [dismissed, setDismissed] = useState(false);
    const socket = useSocketStore(s => s.socket);
    const refreshAccount = useTradeStore(s => s.refreshAccount);
    const removeNotice = useTradeStore(s => s.removeDividendNotice);
    const loan = useTradeStore(s => s.loan);
    const terms = useTradeStore(s => s.terms);

    useEffect(() => {
        fetchStocks();
        fetchNews();
    }, [fetchStocks, fetchNews]);

    useEffect(() => {
        socket?.on("connect", fetchNews);
        socket?.on("connect", refreshAccount);
        socket?.on("dividendPaid", refreshAccount);
        socket?.on("dividendDismissed", removeNotice);
        return () => {
            socket?.off("connect", fetchNews);
            socket?.off("connect", refreshAccount);
            socket?.off("dividendPaid", refreshAccount);
            socket?.off("dividendDismissed", removeNotice);
        };
    }, [socket, fetchNews, refreshAccount, removeNotice]);

    useEffect(() => {
        refreshAccount();
        if (resultsReady) return;
        const poll = setInterval(refreshAccount, 15000);
        window.addEventListener("focus", refreshAccount);
        return () => {
            clearInterval(poll);
            window.removeEventListener("focus", refreshAccount);
        };
    }, [refreshAccount, open, resultsReady]);

    useEffect(() => {
        if (endedAt || !loan?.running) return;
        const elapsed = loan.termMs - loan.remainingMs;
        const untilReminder = terms.reminderMs - (elapsed % terms.reminderMs);
        const delay = loan.syncedAt + untilReminder - Date.now();
        const timer = setTimeout(refreshAccount, Math.max(100, delay + 50));
        return () => clearTimeout(timer);
    }, [loan, terms, refreshAccount, endedAt]);

    return (
        <div className="participant flex h-full flex-col">
            <ParticipantHeader />
            <DividendNotice />
            {endedAt && <div className="flex min-h-11 shrink-0 items-center justify-between gap-2 border-b border-phosphor/25 bg-ink-raised px-3 text-xs sm:px-6 sm:text-sm">
                <span>Market ended</span>
                {resultsReady ? <button className="py-3 text-phosphor underline" onClick={() => setDismissed(false)}>View performance card</button> :
                    <span role="status">Saving results…</span>}
            </div>}
            {resultsReady && !dismissed && <PerformanceDialog onClose={() => setDismissed(true)} />}
            <Outlet />
        </div>
    );
}
