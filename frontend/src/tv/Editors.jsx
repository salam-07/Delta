import { useState } from "react";
import { Check, Pencil, Trash2, Upload, X } from "lucide-react";
import toast from "react-hot-toast";
import { axiosInstance as api } from "../lib/axios";
import { styles, tones, colors, jackets, speechMs, types, voiceOf } from "../../../shared/tv.mjs";
import { base, source, time, report, upload, voiceOptions } from "./useBroadcast";
import Presenter from "./Presenter";

const makeId = () => crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);

function Pick({ label, options, value, change }) {
    return <label>{label}<select value={value} onChange={e => change(e.target.value)}>
        {options.map(o => typeof o === "string" ? <option key={o}>{o}</option> :
            <option key={o.id} value={o.id}>{o.name}</option>)}
    </select></label>;
}

function Actions({ busy, close, label = "Save changes" }) {
    return <div className="tv-row">
        <button className="affirm" type="submit" disabled={busy}><Check/>{label}</button>
        <button type="button" onClick={close}>Cancel</button>
    </div>;
}

function Uploader({ audio = false, done }) {
    const [uploading, progress] = useState(null);
    async function choose(e) {
        const file = e.target.files?.[0];
        if (!file) return;
        e.target.value = "";
        progress(0);
        try {
            const entry = await upload(file, progress);
            done?.(entry);
            toast.success("Uploaded " + entry.name);
        } catch (error) { report(error); }
        finally { progress(null); }
    }
    return <label className="tv-upload"><Upload/>{uploading === null ? "Upload" : uploading + "%"}
        <input type="file" aria-label={audio ? "Upload speech" : "Upload ad"} disabled={uploading !== null}
            accept={audio ? "audio/mpeg,audio/wav,audio/mp4,audio/webm" : "video/mp4,video/webm,image/png,image/jpeg"}
            onChange={choose}/>
    </label>;
}

export function SceneEditor({ tv, edit, close }) {
    const { program, files, busy, send } = tv;
    const { people, scenes } = program;
    const [scene, setScene] = useState(() => edit.cue ?? {
        id: makeId(), kind: edit.kind ?? "studio", headline: edit.file?.name ?? "", text: edit.text || "",
        speaker: people[0].id, guest: people[1]?.id ?? "", ticker: "", ms: edit.file?.ms || 10000,
        media: edit.file?.id || "",
    });
    const [auto, setAuto] = useState(!scene.media && (!edit.cue || scene.ms === speechMs(scene.text)));
    const [after, setAfter] = useState(edit.after ?? scenes.at(-1).id);
    const [generating, setGenerating] = useState(false);
    const speaker = people.find(p => p.id === scene.speaker);
    const ad = scene.kind === "ad";
    const interview = scene.kind === "interview";
    const media = files.filter(f => (f.kind !== "audio") === ad && (!f.speechKey || f.id === scene.media));
    const file = media.find(f => f.id === scene.media);
    const set = patch => {
        if (file?.speechKey && ("text" in patch || "speaker" in patch)) {
            patch.media = "";
            setAuto(true);
        }
        setScene(s => ({ ...s, ...patch }));
    };
    async function speak() {
        setGenerating(true);
        try {
            const audio = await tv.generate(scene.text, speaker);
            setScene(s => s.text === scene.text && s.speaker === scene.speaker && s.kind === scene.kind
                ? { ...s, media: audio.id, ms: audio.ms } : s);
            toast.success("Kokoro recording saved in Media.");
        } catch (error) { report(error); }
        finally { setGenerating(false); }
    }
    const attach = f => {
        set({ media: f?.id ?? "", ms: f?.ms || scene.ms, headline: scene.headline || f?.name || "" });
        setAuto(!f && !ad);
    };
    const ms = file?.ms || (auto && !ad && scene.text ? speechMs(scene.text) : scene.ms);
    async function save(e) {
        e.preventDefault();
        const rows = [...scenes];
        const index = rows.findIndex(s => s.id === scene.id);
        if (edit.cue && index < 0) return toast.error("That scene was removed.");
        const entry = { ...scene, ms };
        if (edit.cue) rows[index] = entry;
        else rows.splice(rows.findIndex(s => s.id === after) + 1, 0, entry);
        if (await send("save", { program: { ...program, scenes: rows } })) close();
    }
    return <form className="tv-form" onSubmit={save}>
        <div className="tv-row"><h3>{edit.cue ? "Edit scene" : "Insert scene"}</h3><button type="button" aria-label="Close" onClick={close}><X/></button></div>
        <div className="tv-fields">
            <Pick label="Scene" value={scene.kind} options={types} change={kind => {
                set({ kind, media: "", guest: people.find(p => p.id !== scene.speaker)?.id || "" });
                setAuto(kind !== "ad");
            }}/>
            {!edit.cue && <Pick label="Insert after" value={after} options={[{ id: "", name: "At the beginning" },
                ...scenes.map(s => ({ id: s.id, name: s.headline }))]} change={setAfter}/>}
            {!ad && <Pick label="Speaker" value={scene.speaker} options={people}
                change={speaker => set({ speaker, guest: speaker === scene.guest ? scene.speaker : scene.guest })}/>}
            {interview && <Pick label="Also on screen" value={scene.guest}
                options={people.filter(p => p.id !== scene.speaker)} change={guest => set({ guest })}/>}
        </div>
        <label>{ad ? "Ad name" : "Headline"}<input required maxLength={160} value={scene.headline} onChange={e => set({ headline: e.target.value })}/></label>
        {!ad && <>
            <label>Script<textarea rows="4" required={scene.kind !== "breaking"} value={scene.text} maxLength={4000}
                onChange={e => set({ text: e.target.value })}/></label>
            {file && edit.cue?.media === file.id && edit.cue.text !== scene.text &&
                <p role="status">The script changed. Check the attached recording before saving.</p>}
            <label>News strip<input maxLength={500} placeholder="Use channel ticker" value={scene.ticker} onChange={e => set({ ticker: e.target.value })}/></label>
        </>}
        <div className="tv-row align-end">
            <Pick label={ad ? "Ad video or image" : "Speech track"} options={[{ id: "", name: ad ? "Select media" : "Simulated · subtitles only" }, ...media]}
                value={scene.media} change={id => attach(media.find(f => f.id === id))}/>
            <Uploader key={ad ? "ad" : "audio"} audio={!ad} done={attach}/>
        </div>
        {file?.kind === "audio" && <audio controls crossOrigin="use-credentials" src={source(file.id)}/>}
        {!ad && speaker && <div className="tv-row">
            <button disabled={generating || !scene.text.trim() || !!tv.batch} type="button" onClick={speak}>
                {generating ? "Generating…" : "Generate speech"}</button>
            <span>Kokoro · {voiceOptions.find(v => v.id === voiceOf(speaker)).name}</span>
        </div>}
        <div className="tv-row align-end">
            <label>Duration (seconds)<input type="number" min=".5" max="3600" step=".001" required disabled={!!file?.ms || (auto && !ad && !!scene.text)}
                value={ms ? ms/1000 : ""} onChange={e => set({ ms: Math.round(Number(e.target.value) * 1000) })}/></label>
            {!ad && !file && <label className="tv-check"><input type="checkbox" checked={auto} onChange={() => setAuto(!auto)}/>Auto timing</label>}
        </div>
        <Actions busy={busy || generating || (ad && !file)} close={close} label={edit.cue ? "Save scene" : "Insert scene"}/>
    </form>;
}

export function Cast({ tv }) {
    const { program, send, busy } = tv;
    const [person, edit] = useState(null);
    const people = program.people;
    const update = async list => {
        if (await send("save", { program: { ...program, people: list } })) edit(null);
    };
    if (person) return <form className="tv-form" onSubmit={e => {
        e.preventDefault();
        update(people.some(p => p.id === person.id) ? people.map(p => p.id === person.id ? person : p) : [...people, person]);
    }}>
        <div className="tv-row"><div className="tv-portrait"><Presenter person={person}/></div>
            <div className="tv-fields">{["name","role","company"].map(k => <label key={k}>{k}
                <input required={k === "name" || k === "role"} maxLength={40} value={person[k]} onChange={e => edit({ ...person, [k]: e.target.value })}/></label>)}
                <Pick label="Kokoro voice" options={voiceOptions} value={voiceOf(person)} change={voice => edit({ ...person, voice })}/>
            </div>
        </div>
        {people.some(p => p.id === person.id && voiceOf(p) !== voiceOf(person)) &&
            <p>Changing voices detaches this presenter’s generated tracks. Use Generate all to record them again.</p>}
        <label>Personality<input value={person.character} maxLength={90} onChange={e => edit({ ...person, character: e.target.value })}/></label>
        <div className="tv-fields">
            {Object.entries({ style: styles, tone: tones, hair: colors, jacket: jackets }).map(([key, options]) =>
                <Pick key={key} label={key} options={options} value={person[key]} change={v => edit({ ...person, [key]: v })}/>)}
        </div>
        <label className="tv-check"><input type="checkbox" checked={person.glasses} onChange={() => edit({ ...person, glasses: !person.glasses })}/>Glasses</label>
        <Actions busy={busy} close={() => edit(null)} label="Save personality"/>
    </form>;
    return <div className="tv-form">
        <button onClick={() => edit({ ...people[0], id: makeId(), name: "", role: "", company: "" })}>+ New personality</button>
        {people.map(p => <div key={p.id} className="tv-row tv-item">
            <div className="tv-portrait"><Presenter person={p}/></div>
            <div className="tv-grow"><b>{p.name}</b><p>{[p.role,p.company].filter(Boolean).join(" · ")}</p><p>{p.character}</p></div>
            <button aria-label={"Edit " + p.name} onClick={() => edit(p)}><Pencil/></button>
            <button aria-label={"Remove " + p.name} disabled={busy || tv.live.flash?.speaker === p.id || people.length === 1 ||
                program.scenes.some(s => s.speaker === p.id || s.guest === p.id)}
                onClick={() => { if (confirm("Remove " + p.name + "?")) update(people.filter(q => q.id !== p.id)); }}><Trash2/></button>
        </div>)}
    </div>;
}

export function Library({ tv, edit }) {
    const [audio, setAudio] = useState(false);
    return <div className="tv-form">
        <div className="tv-row">
            <button aria-pressed={!audio} onClick={() => setAudio(false)}>Ads</button>
            <button aria-pressed={audio} onClick={() => setAudio(true)}>Speech</button>
            <Uploader audio={audio}/>
        </div>
        <p>{audio ? "MP3, WAV, M4A or WebM" : "MP4, WebM, PNG or JPEG"} · up to 250 MB</p>
        {tv.files.filter(f => (f.kind === "audio") === audio).map(f => <div key={f.id} className="tv-item">
            <div className="tv-row"><b className="tv-grow">{f.name}</b>{f.ms > 0 && time(f.ms)}
                {!audio && <button onClick={() => edit({ kind: "ad", file: f })}>+ Ad break</button>}
                <button aria-label={"Delete " + f.name} disabled={tv.program.scenes.some(s => s.media === f.id)} onClick={() => {
                    if (confirm("Delete " + f.name + "?")) api.delete(base + "/media/" + f.id).catch(report);
                }}><Trash2/></button>
            </div>
            {audio ? <audio controls preload="none" src={source(f.id)} crossOrigin="use-credentials"/> :
                f.kind === "image" ? <img alt={f.name} src={source(f.id)}/> :
                    <video preload="metadata" controls crossOrigin="use-credentials" src={source(f.id)}/>}
        </div>)}
    </div>;
}
