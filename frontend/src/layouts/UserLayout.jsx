import { useRef } from "react";
import { Banknote, ChartLine, CircleHelp, Ellipsis, History, Landmark, LogOut, Newspaper, Wallet, X } from "lucide-react";
import { Link, NavLink, useLocation } from "react-router-dom";
import LoanClock from "../components/user/LoanClock";
import { money, initial } from "../lib/format";
import { useAuthStore } from "../store/useAuthStore";
import { useMarketStore } from "../store/useMarketStore";
import { useTradeStore } from "../store/useTradeStore";

const links = [
    ["/user", "Market", Landmark],
    ["/user/developments", "Developments", Newspaper],
    ["/user/trade", "Trade", ChartLine],
    ["/user/portfolio", "Portfolio", Wallet],
    ["/user/loans", "Loans", Banknote],
    ["/user/history", "History", History],
    ["/user/help", "Help", CircleHelp],
];

function Navigation({ mobile = false }) {
    const { authUser, logout } = useAuthStore();
    const { pathname } = useLocation();
    const dialog = useRef(null);
    const moreActive = links.slice(4).some(([to]) => pathname === to);
    const nav = ([to, label, icon], compact = false) => {
        const Icon = icon;
        return (
            <NavLink key={to} to={to} end={to === "/user"} onClick={() => dialog.current?.close()}
                className={compact ? "bottom-link" : "rail-link"}>
                <Icon aria-hidden className="size-[18px]" strokeWidth={1.7} />
                {compact && label === "Developments" ? "News" : label}
            </NavLink>
        );
    };
    const profile = <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center border border-phosphor/30 text-phosphor">{initial(authUser.fullName)}</span>
        <span className="min-w-0 truncate text-sm">{authUser.fullName}<span className="block text-xs text-phosphor-mid">Participant</span></span>
    </div>;

    if (!mobile) return (
        <aside className="hidden w-56 shrink-0 flex-col justify-between overflow-y-auto border-r border-phosphor/20 bg-ink-panel lg:flex">
            <nav aria-label="Participant" className="space-y-1 p-3 pt-5">{links.map(item => nav(item))}</nav>
            <div className="border-t border-phosphor/15 p-4">{profile}
                <p className="mt-4 text-[11px] leading-relaxed text-phosphor-mid">© 2025 Delta™. Developed by Abdus Salam.</p>
            </div>
        </aside>
    );

    return (
        <>
            <nav aria-label="Mobile navigation" className="grid shrink-0 grid-cols-5 border-t border-phosphor/25 bg-ink-panel pb-[env(safe-area-inset-bottom)] lg:hidden">
                {links.slice(0, 4).map(item => nav(item, true))}
                <button className="bottom-link" aria-haspopup="dialog" aria-current={moreActive ? "page" : undefined}
                    onClick={() => dialog.current.showModal()}><Ellipsis className="size-[18px]" aria-hidden />More</button>
            </nav>
            <dialog aria-label="More options" ref={dialog} onClick={e => { if (e.target === dialog.current) dialog.current.close(); }}
                className="m-auto mb-0 w-full max-w-md bg-ink-panel text-phosphor-bright backdrop:bg-ink/80">
                <div className="space-y-2 border border-phosphor/25 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                    <div className="flex items-center justify-between gap-3 border-b border-phosphor/15 pb-3">{profile}
                        <button aria-label="Close menu" className="p-3" onClick={() => dialog.current.close()}><X className="size-5" /></button>
                    </div>
                    <nav aria-label="More destinations">{links.slice(4).map(item => nav(item))}</nav>
                    <button className="rail-link w-full" onClick={logout}><LogOut className="size-[18px]" aria-hidden />Sign out</button>
                </div>
            </dialog>
        </>
    );
}

function Notices() {
    const { pathname } = useLocation();
    const { refreshAccount, loan, balance, debt, accountError } = useTradeStore();
    const stocksError = useMarketStore(s => s.stocksError);
    const endedAt = useMarketStore(s => s.endedAt);
    const fetchStocks = useMarketStore(s => s.fetchAllStocks);
    return (
        <>
            {(accountError || stocksError) && <div role="alert" className="border-b border-phosphor/20 px-4 py-2 text-sm">
                {accountError ? "Couldn’t refresh your account." : "Prices may be out of date."}{" "}
                <button className="text-phosphor underline" onClick={() => { refreshAccount(); fetchStocks(); }}>Retry</button>
            </div>}
            {loan && !endedAt && !["/user/loans", "/user/portfolio"].includes(pathname) && (
                <Link to="/user/loans" className="flex flex-wrap items-center justify-between gap-2 border-b border-phosphor/20 bg-ink-raised px-4 py-2.5 text-xs hover:bg-phosphor/10 sm:px-7 sm:text-sm">
                    <span>{loan.status === "overdue" ? "Loan overdue" : "Loan due in"} <LoanClock loan={loan} /> · {money(debt)}
                        {balance < debt && <span className="loss"> · {money(debt - balance)} short</span>}
                    </span>
                    <span className="text-phosphor underline">View loan</span>
                </Link>
            )}
        </>
    );
}

export default function UserLayout({ children, title, actions }) {
    return (
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
            <Navigation />
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <Notices />
                <main className="min-h-0 flex-1 overflow-y-auto px-3 pb-8 min-[370px]:px-4 sm:px-7">
                    <div className="mx-auto max-w-7xl">
                        <header className="flex min-h-16 flex-wrap items-center justify-between gap-2 py-3 sm:min-h-20">
                            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h1>
                            {actions}
                        </header>
                        {children}
                    </div>
                </main>
                <Navigation mobile />
            </div>
        </div>
    );
}
