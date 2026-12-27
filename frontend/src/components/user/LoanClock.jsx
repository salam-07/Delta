import { useEffect, useState } from "react";

export default function LoanClock({ loan, next = false }) {
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        if (!loan.running) return;
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [loan.running]);

    const elapsed = loan.running ? Math.max(0, now - loan.syncedAt) : 0;
    const offset = next ? loan.nextCheckMs - loan.dueAtMarketMs : 0;
    const remaining = loan.remainingMs + offset - elapsed;
    const seconds = Math.abs(Math.ceil(remaining / 1000));
    const pad = value => String(value).padStart(2, "0");
    return (
        <span role="timer" className={remaining <= 60000 ? "text-signal-down" : ""}>
            {remaining < 0 ? "−" : ""}{pad(Math.floor(seconds / 60))}:{pad(seconds % 60)}{loan.running ? "" : " paused"}
        </span>
    );
}
