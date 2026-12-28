import { RefreshCw, Search } from "lucide-react";
import { Link } from "react-router-dom";

export function Refresh({ onClick, busy = false }) {
    return <button className="inline-action" disabled={busy} onClick={onClick}>
        <RefreshCw className={`size-4 ${busy ? "animate-spin" : ""}`} aria-hidden />Refresh
    </button>;
}

export function SearchBox({ value, onChange, label }) {
    return <label className="relative block min-w-0 flex-1">
        <Search aria-hidden className="absolute left-3 top-3.5 size-4 text-phosphor-mid" />
        <input type="search" className="control !pl-10" placeholder={label} aria-label={label}
            autoComplete="off" value={value} onChange={e => onChange(e.target.value)} />
    </label>;
}

export function Filter({ options, value, onChange, label }) {
    return <div role="group" aria-label={label} className="switch">
        {options.map(option => <button key={option} aria-pressed={value === option} onClick={() => onChange(option)}>{option}</button>)}
    </div>;
}

export function Notice({ title, children, to, action }) {
    return <div className="mx-auto max-w-lg px-4 py-8 text-center">
        <p className="font-bold">{title}</p>
        {children && <p className="mt-2 text-sm leading-relaxed text-phosphor-mid">{children}</p>}
        {to && <Link to={to} className="inline-action mt-3 underline">{action}</Link>}
    </div>;
}
