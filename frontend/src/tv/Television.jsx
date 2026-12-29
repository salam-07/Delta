import { memo, useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, MonitorUp, Pause, Play, Plus, Radio, SkipBack, SkipForward, Square, Trash2, X } from "lucide-react";
import toast from "react-hot-toast";
import AdminLayout from "../layouts/AdminLayout";
import { Button } from "../components/ui/Button";
import { axiosInstance as api } from "../lib/axios";
import { speechMs, voiceOf } from "../../../shared/tv.mjs";
import { base, time, useBroadcast, report, source } from "./useBroadcast";
import Screen, { Projector } from "./Screen";
import { SceneEditor, Library, Cast } from "./Editors";
import "./desk.css";

const CueList = memo(function CueList({ currentId, program, timeline, busy, send, edit, generateAll, batch, files }) {
    const ref = useRef();
    useEffect(() => {
        const list = ref.current;
        const item = list.querySelector("[aria-current=true]");
        if (item) list.scrollTop = item.offsetTop - 30;
    }, [currentId]);
    function change(index, direction) {
        const scenes = [...program.scenes];
        const [entry] = scenes.splice(index, 1);
        if (direction) scenes.splice(index + direction, 0, entry);
        else if (!confirm("Remove “" + entry.headline + "” from the script?")) return;
        send("save", { program: { ...program, scenes } });
    }
    return <>
        <div className="tv-row tv-tools">
            <button onClick={() => edit({})}><Plus/>Scene</button>
            <button onClick={() => edit({ kind: "ad" })}><Plus/>Ad break</button>
            <span className="tv-grow"/>
            <button disabled={busy || !!batch} onClick={generateAll}>{batch || "Generate all"}</button>
        </div>
        <div className="tv-list" ref={ref}>
            {timeline.cues.map((cue, index) => {
                const active = cue.id === currentId;
                const person = program.people.find(p => p.id === cue.speaker);
                return <article key={cue.id} aria-current={active}>
                    <div className="tv-row"><button className="tv-stamp" title="Jump to scene" onClick={() => send("seek", { position: cue.start })}>
                        {active && <Radio/>}{time(cue.start)}</button>
                        <strong className="tv-grow">{cue.kind === "ad" ? "Ad break" : person?.name}</strong>
                        <span>{time(cue.ms)}</span>
                        <span className={cue.media ? "ready" : ""}>{cue.kind === "ad" ? "Ad" :
                            cue.media ? files.find(f => f.id === cue.media)?.voice ? "Kokoro" : "Uploaded" : "Subtitles"}</span>
                    </div>
                    <button className="tv-copy" onClick={() => edit({ cue })}>
                        <b>{cue.headline}</b><p>{cue.text}</p>{cue.ticker && <small>Strip · {cue.ticker}</small>}
                    </button>
                    <div className="tv-row tv-actions">
                        <button onClick={() => edit({ cue })}>Edit</button>
                        <button onClick={() => edit({ after: cue.id })}><Plus/>Insert after</button>
                        <span className="tv-grow"/>
                        <button aria-label="Move up" disabled={busy || !index} onClick={() => change(index, -1)}><ArrowUp/></button>
                        <button aria-label="Move down" disabled={busy || index === timeline.cues.length-1} onClick={() => change(index, 1)}><ArrowDown/></button>
                        <button aria-label="Remove scene" disabled={busy || timeline.cues.length === 1} onClick={() => change(index, 0)}><Trash2/></button>
                    </div>
                </article>;
            })}
        </div>
    </>;
});

function NewsDesk({ tv, insert }) {
    const { live, program, news, send, busy } = tv;
    const [text, setText] = useState("");
    const [speaker, setSpeaker] = useState("");
    const [duration, setDuration] = useState(12);
    const [tab, select] = useState("Quick news");
    const [take, setTake] = useState(null);
    const [recording, setRecording] = useState(false);
    const guest = tab === "Guest";
    const ticker = tab === "Ticker";
    const person = program.people.find(p => p.id === speaker) ?? program.people[0];
    const ready = take?.text === text && take.file.voice === voiceOf(person) && tv.files.some(f => f.id === take.file.id);
    async function record() {
        setRecording(true);
        try { setTake({ file: await tv.generate(text, person), text }); }
        catch (error) { report(error); }
        finally { setRecording(false); }
    }
    const disabled = busy || !text.trim() || live.mode !== "playing" || (!guest && !(duration >= 1 && duration <= 300));
    const dismiss = id => api.delete(base + "/news/" + id).catch(report);
    async function flash(kind, copy, id) {
        if (await send("flash", { text: copy, kind, speaker: person.id,
            media: ready && ["guest", "full"].includes(kind) ? take.file.id : "",
            ms: kind === "guest" ? speechMs(copy) : Math.round((id ? 12 : duration) * 1000) })) {
            if (id) dismiss(id);
            else setText("");
        }
    }
    return <section className="tv-panel">
        <div className="tv-tabs">{["Quick news","Inbox","Guest","Ticker"].map(name =>
            <button key={name} aria-pressed={name === tab} onClick={() => select(name)}>
                {name}{name === "Inbox" ? " (" + news.length + ")" : ""}
            </button>)}</div>
        {live.flash && <div className="tv-row tv-notice"><span className="tv-grow">{live.flash.kind} · {time(live.flash.left)} · {live.flash.text}</span>
            <button onClick={() => send("clear")}><X/>Clear</button></div>}
        {tab === "Inbox" ? <div className="tv-inbox">
            {!news.length && <p>No pending market announcements.</p>}
            {news.map(n => <div className="tv-item" key={n.id}>
                <p>{n.source} · {new Date(n.at).toLocaleTimeString()}</p><b>{n.text}</b>
                <div className="tv-row">
                    <button disabled={busy || live.mode !== "playing"} onClick={() => flash("banner", n.text, n.id)}>Air banner</button>
                    <button onClick={() => { setText(n.text); select("Quick news"); }}>Edit</button>
                    <button onClick={() => insert({ text: n.text })}>+ Script</button>
                    <button aria-label="Dismiss" onClick={() => dismiss(n.id)}><X/></button>
                </div>
            </div>)}
        </div> : ticker ? <form className="tv-form" key={program.ticker} onSubmit={e => {
            e.preventDefault();
            send("save", { program: { ...program, ticker: e.target.elements.strip.value } });
        }}>
            <label>Channel news strip<textarea name="strip" rows={2} maxLength={500} defaultValue={program.ticker}/></label>
            <div className="tv-row"><button disabled={busy}>Update ticker</button>{live.cue.ticker && <span>Scene override active</span>}</div>
        </form> : <div className="tv-form">
            <div className="tv-row">
                <select aria-label="Live speaker" value={person.id} onChange={e => setSpeaker(e.target.value)}>
                    {program.people.map(p => <option key={p.id} value={p.id}>{p.name} · {p.role}</option>)}</select>
                <button className="shrink-0" disabled={recording || !text.trim()} onClick={record}>
                    {recording ? "Generating…" : "Generate speech"}</button>
            </div>
            {ready && <><span>{guest ? "Guest" : "Full screen"} · Kokoro · {time(take.file.ms)}</span>
                <audio controls crossOrigin="use-credentials" src={source(take.file.id)}/></>}
            <textarea rows={2} aria-label={guest ? "Guest script" : "News headline"} placeholder={guest ? "What should the guest say?" : "Type a breaking headline…"}
                maxLength={guest ? 4000 : 160} value={text} onChange={e => setText(e.target.value)}/>
            <div className="tv-row tv-quick">
                {guest ? <button disabled={disabled || recording} onClick={() => flash("guest", text)}>Bring on air · {time(ready ? take.file.ms : speechMs(text))}</button> :
                    <>
                        <input type="number" min={1} max={300} title="Seconds" aria-label="Seconds on air" value={duration} onChange={e => setDuration(e.target.value)}/>sec
                        {["ticker","banner","full"].map(kind => <button key={kind} disabled={disabled || text.length > 160 || (recording && kind === "full")}
                            onClick={() => flash(kind, text)}>{kind === "full" ? "Full screen" : kind}</button>)}
                    </>}
            </div>
        </div>}
    </section>;
}

function Transport({ tv }) {
    const { timeline, live, send, busy } = tv;
    const playing = live.mode === "playing";
    const seek = position => send("seek", { position });
    const [drag, setDrag] = useState(null);
    return <>
        <div className="tv-row tv-transport">
            <button disabled={busy} aria-label="Stop and return to standby" title="Stop and return to standby" onClick={() => send("stop")}><Square/></button>
            <button disabled={busy || !live.position} aria-label="Previous scene" onClick={() => seek(timeline.cues[Math.max(0, live.index - 1)].start)}><SkipBack/></button>
            <button className="affirm" disabled={busy} onClick={() => send(playing ? "pause" : "play")}>
                {playing ? <Pause/> : <Play/>}{playing ? "Pause" : live.mode === "paused" ? "Resume" : live.mode === "ended" ? "Replay" : "Go live"}
            </button>
            <button disabled={busy || !timeline.cues[live.index+1]} aria-label="Next scene" onClick={() => seek(timeline.cues[live.index+1].start)}><SkipForward/></button>
            <span className="tv-grow"/><b>{time(drag ?? live.position)}</b> / {time(timeline.total)}
        </div>
        <input aria-label="Broadcast position" className="tv-scrub" type="range" min={0} max={timeline.total} step={100}
            value={drag ?? live.position} onChange={e => setDrag(+e.target.value)}
            onPointerUp={e => { seek(+e.currentTarget.value); setDrag(null); }}
            onPointerCancel={() => setDrag(null)}
            onKeyUp={() => { if (drag !== null) seek(drag); setDrag(null); }}/>
    </>;
}

const TimelineBar = memo(function TimelineBar({ active, send, timeline, rail }) {
    return <div className="tv-rail" ref={rail}>
        {timeline.cues.map(c => <button key={c.id} aria-current={c.id === active}
            style={{width: Math.max(148, Math.min(c.ms * .019, 420))}} onClick={() => send("seek", { position: c.start })}>
            <span>{time(c.start)} · {c.kind}</span><b>{c.headline}</b>
            {c.id === active && <i style={{width: "var(--progress)"}}/>}
        </button>)}
    </div>;
});

function Desk({ tv }) {
    const { live, timeline, unavailable } = tv;
    const [tab, select] = useState("Script");
    const [edit, setEdit] = useState(null);
    const panel = useRef(null);
    const rail = useRef(null);
    useEffect(() => {
        const active = rail.current.querySelector("[aria-current=true]");
        if (active) rail.current.scrollLeft = active.offsetLeft - 30;
    }, [live.index, timeline]);
    const insert = useCallback(values => {
        select("Script");
        setEdit(values);
        if (matchMedia("(max-width: 850px)").matches) panel.current.scrollIntoView();
    }, []);
    function launch() {
        const popup = window.open(base + "/output", "deltaTV", "popup=yes,width=1280,height=720,menubar=no,toolbar=no,location=no");
        if (!popup) toast.error("Allow pop-ups for Delta to open the projector.");
        else popup.focus();
    }
    return <AdminLayout title="Delta TV" actions={<Button size="sm" onClick={launch}><MonitorUp size={15}/>Start TV</Button>}>
        <div className="tv-desk">
            {unavailable && <p role="alert">Connection interrupted. Reconnecting…</p>}
            <div className="tv-columns">
                <div className="tv-monitor">
                    <section className="tv-panel">
                        <div className="tv-row tv-label"><strong className={live.mode === "playing" ? "on-air" : ""}>
                            {live.mode === "playing" ? "● On air" : live.mode}</strong>
                            <span className="tv-grow"/>{live.mode === "standby" ? "Preview" : "Program"} · muted
                        </div>
                        <Screen {...tv}/>
                        <Transport tv={tv}/>
                    </section>
                    <NewsDesk tv={tv} insert={insert}/>
                </div>
                <section className="tv-panel tv-script" ref={panel}>
                    <div className="tv-tabs">{["Script","Personalities","Media"].map(name =>
                        <button aria-pressed={name === tab} key={name} onClick={() => { select(name); setEdit(null); }}>{name}</button>)}</div>
                    {edit ? <SceneEditor tv={tv} edit={edit} close={() => setEdit(null)}/> :
                        tab === "Personalities" ? <Cast tv={tv}/> :
                        tab === "Media" ? <Library tv={tv} edit={insert}/> :
                        <CueList currentId={live.cue.id} program={tv.program} timeline={timeline} busy={tv.busy} send={tv.send}
                            edit={insert} files={tv.files} generateAll={tv.generateAll} batch={tv.batch}/>}
                </section>
            </div>
            <section className="tv-panel" style={{ "--progress": (100 * live.local/live.cue.ms) + "%" }}>
                <div className="tv-row tv-label"><strong>Timeline</strong><span className="tv-grow"/>
                    <span>{live.index + 1} / {timeline.cues.length} · {time(live.cue.ms - live.local)} left</span>
                </div>
                <TimelineBar active={live.cue.id} send={tv.send} timeline={timeline} rail={rail}/>
            </section>
        </div>
    </AdminLayout>;
}

export default function Television({ output }) {
    const tv = useBroadcast(output);
    if (!tv.live) return <div className="grid h-full place-items-center">{tv.unavailable ?
        <button onClick={() => tv.refresh()}>Delta TV unavailable · Retry</button> : "Loading Delta TV…"}</div>;
    return output ? <Projector tv={tv}/> : <Desk tv={tv}/>;
}
