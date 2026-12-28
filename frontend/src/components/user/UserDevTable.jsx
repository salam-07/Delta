import { useState } from "react";
import { ArrowRight, ChevronRight, Newspaper } from "lucide-react";
import { Link } from "react-router-dom";
import { Panel } from "../ui/Panel";
import { SkeletonRows } from "../ui/Feedback";
import { Notice, SearchBox } from "./ParticipantTools";
import { dateTime } from "../../lib/format";
import { useMarketStore } from "../../store/useMarketStore";

function NewsStatus() {
    const { isDevsLoading, newsError, fetchAllDev } = useMarketStore();
    if (isDevsLoading) return <SkeletonRows rows={2} />;
    if (newsError) return <Notice title="Couldn’t load developments">
        <button className="inline-action" onClick={fetchAllDev}>Try again</button>
    </Notice>;
    return <p className="p-4 text-sm text-phosphor-mid">No developments yet. New headlines will appear here.</p>;
}

export function LatestDevelopment() {
    const items = useMarketStore(s => s.devs);
    const latest = items.find(item => item.posted);
    const [reading, setReading] = useState(null);
    // Keep an expanded article stable if a new development arrives.
    const article = items.find(item => item._id === reading && item.posted) ?? latest;
    const readingOlder = article !== latest;
    const showFull = article && article._id === reading;
    const text = article?.content ?? "";
    const brief = text.length > 160 ? text.slice(0, 160).replace(/\s+\S*$/, "").trimEnd() + "…" : text;
    return (
        <Panel ticks>
            <div className="section-bar !py-1.5">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                    <Newspaper aria-hidden className="size-4 text-signal-cyan" />{readingOlder ? "Development" : "Latest development"}
                </h2>
                <Link className="inline-action" to="/user/developments">All news <ArrowRight aria-hidden className="size-4" /></Link>
            </div>
            {article ? <article className="px-4 py-3 sm:px-5 sm:py-4">
                {readingOlder && <button className="inline-action mb-1" onClick={() => setReading(null)}>Read latest · {latest.title}</button>}
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                    <h3 className="min-w-0 break-words text-lg font-bold leading-snug tracking-tight sm:text-xl">
                        <Link className="hover:text-phosphor" to={`/user/developments/${article._id}`}>{article.title}</Link>
                    </h3>
                    <time className="text-xs text-signal-cyan">{dateTime(article.publishedAt ?? article.createdAt)}</time>
                </div>
                <p className="mt-2 max-w-[75ch] break-words leading-relaxed text-phosphor-mid">
                    <span className={showFull ? "whitespace-pre-wrap" : ""}>{showFull ? text : brief}</span>{" "}
                    {(showFull || text !== brief) && <button aria-expanded={showFull} className="whitespace-nowrap text-phosphor underline underline-offset-4"
                        onClick={() => setReading(showFull ? null : article._id)}>{showFull ? "Show less" : "Read more"}</button>}
                </p>
            </article> : <NewsStatus />}
        </Panel>
    );
}

export default function UserDevTable() {
    const items = useMarketStore(s => s.devs);
    const [search, setSearch] = useState("");
    const query = search.trim().toLowerCase();
    const published = items.filter(item => item.posted);
    const results = published.filter(item => `${item.title} ${item.content}`.toLowerCase().includes(query));
    return (
        <div className="mx-auto max-w-4xl space-y-4">
            <SearchBox label="Search developments" value={search} onChange={setSearch} />
            <Panel>
                {!published.length ? <NewsStatus /> : !results.length ? <Notice title="No matching developments">
                    <button className="inline-action" onClick={() => setSearch("")}>Clear search</button>
                </Notice> : <ul className="lines">
                    {results.map(item => <li key={item._id}>
                        <Link to={`/user/developments/${item._id}`} className="block p-4 hover:bg-phosphor/5 sm:p-6">
                            <div className="flex items-start justify-between gap-4">
                                <h2 className="min-w-0 break-words text-base font-bold">{item.title}</h2>
                                <ChevronRight className="mt-1 size-4 shrink-0 text-phosphor" aria-hidden />
                            </div>
                            <time className="mt-1 block text-xs text-signal-cyan">{dateTime(item.publishedAt ?? item.createdAt)}</time>
                            <p className="mt-2 line-clamp-2 max-w-[72ch] break-words text-sm leading-relaxed text-phosphor-mid">{item.content}</p>
                        </Link>
                    </li>)}
                </ul>}
            </Panel>
        </div>
    );
}
