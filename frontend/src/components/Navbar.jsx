import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LogOut } from "lucide-react";
import { useAuthStore } from "../store/useAuthStore";
import { useMarketStore } from "../store/useMarketStore";
import { Lamp } from "./ui/Feedback";
import { clockTime } from "../lib/format";

/**
 * The administrator's status bar:
 * identity on the left, live session state on the right, one hairline below.
 */
const Navbar = () => {
    const { logout, authUser } = useAuthStore();
    const endedAt = useMarketStore(state => state.endedAt);
    const marketOpen = useMarketStore(state => state.marketOpen);
    const [now, setNow] = useState(clockTime);

    useEffect(() => {
        const id = setInterval(() => setNow(clockTime()), 1000);
        return () => clearInterval(id);
    }, []);

    return (
        <header className="z-40 h-12 md:h-10 shrink-0 border-b border-phosphor/35 bg-ink">
            <div className="flex h-full items-center gap-2 px-2 font-term text-[10px] uppercase tracking-label sm:px-5">
                <Link
                    to="/"
                    className="flex shrink-0 items-center gap-3 transition-opacity hover:opacity-80"
                    aria-label="Delta home"
                >
                    <img src="/logo.svg" alt="" className="size-4 shrink-0" />
                    <span className="font-board text-[16px] tracking-cell text-phosphor">DELTA</span>
                </Link>
                <span className="hidden text-phosphor-dim lg:inline" aria-hidden="true">
                    |
                </span>
                <span className="hidden truncate text-phosphor-mid lg:inline">
                    Market Control
                </span>

                <div className="ml-auto flex items-center gap-2 min-[370px]:gap-4 sm:gap-5">
                    <span className="flex items-center gap-1.5">
                        <Lamp on={marketOpen} />
                        <span className={marketOpen ? "text-signal-up" : "text-signal-down"}>
                            {endedAt ? "Ended" : marketOpen ? "Open" : "Closed"}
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
