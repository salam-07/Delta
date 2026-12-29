import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Maximize, Volume2 } from "lucide-react";
import { useMarketStore } from "../store/useMarketStore";
import Presenter from "./Presenter";
import { source } from "./useBroadcast";
import "./screen.css";

function Logo() {
    return <strong className="dtv-logo"><i/>DELTA <b>TV</b></strong>;
}

function caption(text, local, ms) {
    const parts = [];
    let words = 0;
    for (const word of text.match(/\S{1,50}/gu) ?? []) {
        if (!parts.length || parts.at(-1).line.length + word.length > 54) parts.push({ start: words, line: "" });
        parts.at(-1).line += word + " ";
        words++;
    }
    return parts.findLast(p => p.start <= words * local / ms)?.line;
}

function Quote({ stock }) {
    const change = stock.openingPrice ? (stock.price / stock.openingPrice - 1) * 100 : 0;
    return <span><b>{stock.ticker}</b> ${stock.price.toFixed(2)} <em className={change < 0 ? "loss" : ""}>
        {change < 0 ? "▼" : "▲"} {Math.abs(change).toFixed(2)}%</em></span>;
}

const Board = memo(function Board({ stocks }) {
    return <div className="dtv-board">
        <h3>Market watch</h3>
        {stocks.length ? stocks.slice(0, 4).map(s => <Quote stock={s} key={s._id}/>) : <Logo/>}
    </div>;
});

function Strip({ text, stocks, position }) {
    const ref = useRef();
    const seconds = stocks ? Math.max(18, stocks.length * 5) : Math.max(16, text.length / 6);
    useEffect(() => {
        const motion = ref.current.getAnimations()[0];
        if (!motion) return;
        const phase = position % (seconds * 1000);
        if (Math.abs(motion.currentTime % (seconds * 1000) - phase) > 220) motion.currentTime = phase;
    }, [position, seconds]);
    const content = useMemo(() => stocks?.length ? stocks.map(s => <Quote key={s._id} stock={s}/>) :
        <span>{text}</span>, [stocks, text]);
    return <div className={"dtv-strip " + (stocks ? "prices" : "headlines")}>
        <div ref={ref} style={{ animationDuration: seconds + "s" }}>
            <div>{content}</div><div aria-hidden>{content}</div>
        </div>
        <strong>{stocks ? "MARKETS" : "NEWS"}</strong>
    </div>;
}

function Playback({ cue, local, playing, output, file, enabled }) {
    const ref = useRef();
    const [failed, setFailed] = useState(false);
    const [blocked, setBlocked] = useState(false);
    useEffect(() => {
        const el = ref.current;
        if (!el || failed) return;
        if (el.readyState && Math.abs(el.currentTime - local / 1000) > .38) el.currentTime = local / 1000;
        if (!playing) el.pause();
        else if (el.paused && !el.ended && !blocked) el.play().catch(error => {
            if (error.name === "NotAllowedError") setBlocked(true);
            else if (error.name !== "AbortError") setFailed(true);
        });
    }, [local, playing, blocked, failed, file, enabled]);
    if (!file || failed) return cue.kind === "ad" ? <div className="dtv-slate"><Logo/><b>Commercial break</b></div> : null;
    const props = { ref, crossOrigin: "use-credentials", src: source(file.id), muted: !output || !enabled,
        onError: () => setFailed(true), onLoadedMetadata: e => { e.currentTarget.currentTime = local / 1000; } };
    return <>
        {file.kind === "image" ? <img className="dtv-ad" src={props.src} alt={cue.headline} onError={props.onError}/>
            : file.kind === "video" ? <video className="dtv-ad" playsInline {...props}/> : <audio {...props}/>}
        {blocked && <button className="dtv-unlock" onClick={() => ref.current.play().then(() => setBlocked(false))}>Play media</button>}
    </>;
}

function Name({ person }) {
    return <div className="dtv-name"><b>{person.name}</b><span>{[person.role, person.company].filter(Boolean).join(" · ")}</span></div>;
}

function Studio({ speaker, guest, stocks, playing, talking }) {
    return <div className={"dtv-studio" + (guest ? " split" : "")}>
        <div className="dtv-set"><i/><i/><i/></div>
        {guest && <div className="dtv-guest"><Presenter person={guest}/><Name person={guest}/></div>}
        <div className="dtv-anchor">
            <Presenter person={speaker} speaking={playing && talking}/><Name person={speaker}/>
        </div>
        {!guest && <Board stocks={stocks}/>}
    </div>;
}

function Headline({ text }) {
    const size = text.length > 120 ? 1.68 : text.length > 86 ? 1.98 : text.length > 40 ? 2.46 : text.length > 30 ? 2.85 : 3.7;
    return <div className="dtv-title" style={{ fontSize: size + "cqw" }}>{text}</div>;
}

export default function Screen({ program, live, output = false, files, enabled = false }) {
    const stocks = useMarketStore(s => s.stocks);
    const { cue, mode, local, position, flash } = live;
    const playing = mode === "playing";
    const standby = mode === "standby" || mode === "ended";
    const interrupt = flash?.kind === "guest";
    const full = flash?.kind === "full";
    const breaking = full || (!interrupt && cue.kind === "breaking");
    const ad = !interrupt && !full && cue.kind === "ad";
    const banner = flash?.kind === "banner";
    const get = id => program.people.find(p => p.id === id);
    const speaker = get(interrupt ? flash.speaker : cue.speaker);
    const guest = interrupt ? get(cue.speaker) : cue.kind === "interview" ? get(cue.guest) : null;
    const text = interrupt ? flash.text : cue.text;
    const title = interrupt ? "In conversation with " + speaker.name : cue.headline;
    const ticker = flash?.kind === "ticker" ? flash.text : cue.ticker || program.ticker || title;
    const card = full ? flash.text : title;
    const line = interrupt ? caption(text, flash.ms - flash.left, flash.ms) : caption(text, local, cue.ms);
    const show = mode !== "ended" && (!standby || !output);
    const key = interrupt || full ? flash.kind + flash.text : cue.id;
    return <div className={"dtv" + (playing ? "" : " still")}>
        {!show ? <div className="dtv-slate"><Logo/><b>{mode === "ended" ? "End of broadcast" : "Standing by"}</b></div> :
            <>
                <div key={key} className="dtv-scene">
                    {flash?.media && <Playback key={flash.media} cue={flash} local={flash.ms - flash.left}
                        {...{ playing, output, enabled }} file={files.find(f => f.id === flash.media)}/>}
                    {!ad && (breaking ? <div className="dtv-breaking">
                        <strong>BREAKING NEWS</strong>
                        <h1 style={{fontSize: (card.length > 100 ? 3.7 : card.length > 54 ? 4.7 : 6.2) + "cqw"}}>{card}</h1>
                    </div> : <Studio speaker={speaker} guest={guest === speaker ? null : guest} stocks={stocks}
                        playing={playing} talking={!!text}/>)}
                    {cue.media && !full && !interrupt && <Playback key={cue.media} {...{ cue, local, playing, output, enabled }}
                        file={files.find(f => f.id === cue.media)}/>}
                    {!ad && <>
                        <div className="dtv-brand"><Logo/>{playing && <b>LIVE</b>}</div>
                        {!breaking && !banner && <Headline text={title}/>}
                        {line && !full && <div className="dtv-sub"><span>{line}</span></div>}
                    </>}
                    <div className="dtv-wipe"/>
                </div>
                {banner && <div className="dtv-banner"><b>BREAKING NEWS</b><Headline text={flash.text}/></div>}
                {(!ad || flash?.kind === "ticker") && <>
                    <Strip stocks={stocks} position={position} text="Delta TV Market Desk"/>
                    <Strip key={ticker} text={ticker} position={flash?.kind === "ticker" ? flash.ms - flash.left : cue.ticker ? local : position}/>
                </>}
            </>}
    </div>;
}

export function Projector({ tv }) {
    const [enabled, setEnabled] = useState(false);
    const [full, setFull] = useState(false);
    useEffect(() => {
        const update = () => setFull(!!document.fullscreenElement);
        document.addEventListener("fullscreenchange", update);
        return () => document.removeEventListener("fullscreenchange", update);
    }, []);
    function activate() {
        setEnabled(true);
        if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    }
    return <div className="dtv-output" onDoubleClick={activate}>
        <Screen {...tv} output enabled={enabled}/>
        {!full && <div className="dtv-tools">
            {!enabled && <button onClick={() => setEnabled(true)}><Volume2 size={16}/> Enable sound</button>}
            <button onClick={activate}><Maximize size={16}/> Full screen</button>
        </div>}
    </div>;
}
