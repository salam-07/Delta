import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LogOut } from "lucide-react";
import { useAuthStore } from "../store/useAuthStore";
import { useMarketStore } from "../store/useMarketStore";
import { useTradeStore } from "../store/useTradeStore";
import { Lamp } from "./ui/Feedback";
import { clockTime, compactMoney, money } from "../lib/format";

/**
 * The application's status bar — sibling to the landing terminal's own chrome:
 * identity on the left, live session state on the right, one hairline below.
 *
 * It is the only persistent bar in the product. Market state and a participant's
 * cash and net worth are session facts, not page facts, so they live here and
 * stay on screen while pages change beneath them.
 */
const AccountFigure = ({ label, value }) => {
    const amount = value == null ? "——" : money(value);
    return (
        <span className="flex flex-col items-end gap-0.5 leading-tight md:flex-row md:items-baseline md:gap-2">
            <span className="text-signal-cyanDim">{label}</span>
            <span title={amount} className="text-[11px] tracking-normal text-phosphor-bright sm:text-xs">
                {amount.length > 11 ? (
                    <><span className="sm:hidden">{compactMoney(value)}</span><span className="hidden sm:inline">{amount}</span></>
                ) : amount}
            </span>
        </span>
    );
};

const Navbar = () => {
    const { logout, authUser, isAdmin } = useAuthStore();
    const { marketOpen, isStocksLoading } = useMarketStore();
    const { balance, getNetWorth, terms } = useTradeStore();
    const [now, setNow] = useState(clockTime);

    useEffect(() => {
        const id = setInterval(() => setNow(clockTime()), 1000);
        return () => clearInterval(id);
    }, []);

    const isParticipant = Boolean(authUser) && !isAdmin;
    const netWorth = getNetWorth();

    return (
        <header className="z-40 h-12 md:h-10 shrink-0 border-b border-phosphor/35 bg-ink">
            <div className="flex h-full items-center gap-2 px-2 font-term text-[10px] uppercase tracking-label sm:px-5">
                <Link
                    to="/"
                    className="flex shrink-0 items-center gap-3 transition-opacity hover:opacity-80"
                    aria-label="Delta home"
                >
                    <img src="/logo.svg" alt="" className="size-4 shrink-0" />
                    <span className={`font-board text-[16px] tracking-cell text-phosphor ${isParticipant ? "hidden lg:inline" : ""}`}>DELTA</span>
                </Link>
                <span className="hidden text-phosphor-dim lg:inline" aria-hidden="true">
                    |
                </span>
                <span className="hidden truncate text-phosphor-mid lg:inline">
                    {isAdmin ? "Market Control" : "Trading Simulation"}
                </span>

                <div className="ml-auto flex items-center gap-2 min-[370px]:gap-4 sm:gap-5">
                    {isParticipant ? (
                        <>
                            <AccountFigure label="Cash" value={terms ? balance : null} />
                            <AccountFigure label="Net worth" value={terms && !isStocksLoading ? netWorth : null} />
                        </>
                    ) : null}

                    <span className="flex items-center gap-1.5">
                        <Lamp on={marketOpen} />
                        <span className={marketOpen ? "text-signal-up" : "text-signal-down"}>
                            {marketOpen ? "Open" : "Closed"}
                        </span>
                    </span>

                    <span className="hidden text-phosphor-bright lg:inline">{now}</span>

                    {authUser ? (
                        <button
                            aria-label="Sign out"
                            onClick={logout}
                            className="-mr-2 flex items-center gap-2 px-2 py-1.5 font-term text-[10px] uppercase tracking-label text-phosphor-mid transition-colors hover:bg-phosphor/10 hover:text-phosphor-bright"
                        >
                            <LogOut className="size-3.5 shrink-0" aria-hidden="true" />
                            <span className="hidden lg:inline">Sign out</span>
                        </button>
                    ) : null}
                </div>
            </div>
        </header>
    );
};

export default Navbar;
