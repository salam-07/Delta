import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { axiosInstance as api } from "../lib/axios";
import { useSocketStore } from "../store/useSocketStore";
import { useMarketStore } from "../store/useMarketStore";
import { frame, rundown, voiceOf, voices } from "../../../shared/tv.mjs";

export const voiceOptions = voices.map(id => ({
    id, name: id[3].toUpperCase() + id.slice(4) + " · " + (id[0] === "b" ? "UK" : "US") + " " + id[1].toUpperCase(),
}));

function remember(files, file) {
    return files.some(f => f.id === file.id) ? files : [file, ...files];
}

export const base = "/admin/tv";
export const source = id => api.getUri({ url: base + "/media/" + id });
export const time = ms => {
    const seconds = Math.floor(ms / 1000);
    return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, "0")).join(":");
};
export const report = e => toast.error(e.response?.data?.message || e.message || "Could not reach Delta TV.");

export function useBroadcast(output) {
    const socket = useSocketStore(s => s.socket);
    const [snapshot, setSnapshot] = useState(null);
    const [unavailable, setUnavailable] = useState(false);
    const [news, setNews] = useState([]);
    const [files, setFiles] = useState([]);
    const [busy, setBusy] = useState(false);
    const [batch, setBatch] = useState("");
    const [now, setNow] = useState(Date.now);
    const current = useRef(null);
    const offset = useRef(0);
    const apply = useCallback((packet, start) => {
        if (packet.revision < current.current?.revision) return;
        const end = Date.now();
        offset.current = packet.now - (start + end) / 2;
        setUnavailable(false);
        setNow(end + offset.current);
        if (packet.revision === current.current?.revision) return;
        current.current = packet;
        setSnapshot(packet);
    }, []);
    const refresh = useCallback(async revision => {
        if (revision !== undefined && revision <= current.current?.revision) return;
        const start = Date.now();
        try {
            const { data } = await api.get(base);
            apply(data, start);
        } catch { setUnavailable(true); }
    }, [apply]);

    useEffect(() => {
        const media = () => api.get(base + "/media").then(r => setFiles(r.data)).catch(report);
        const inbox = () => api.get(base + "/news").then(r => setNews(r.data)).catch(report);
        function sync() {
            refresh();
            media();
            if (!output) inbox();
        }
        sync();
        useMarketStore.getState().fetchAllStocks();
        socket?.on("connect", sync);
        socket?.on("tvChanged", refresh);
        socket?.on("tvMedia", media);
        const onSpeech = file => setFiles(old => remember(old, file));
        socket?.on("tvSpeech", onSpeech);
        if (!output) socket?.on("tvInbox", inbox);
        const timer = setInterval(refresh, 20000);
        window.addEventListener("focus", sync);
        return () => {
            clearInterval(timer);
            window.removeEventListener("focus", sync);
            socket?.off("connect", sync);
            socket?.off("tvChanged", refresh);
            socket?.off("tvMedia", media);
            socket?.off("tvSpeech", onSpeech);
            socket?.off("tvInbox", inbox);
        };
    }, [socket, output, refresh]);

    const timeline = useMemo(() => rundown(snapshot?.program.scenes || []), [snapshot]);
    const live = snapshot && frame(snapshot.clock, timeline, now);
    const playing = live?.mode === "playing";
    useEffect(() => {
        if (!playing) return;
        const tick = () => setNow(Date.now() + offset.current);
        const timer = setInterval(tick, 125);
        document.addEventListener("visibilitychange", tick);
        return () => {
            clearInterval(timer);
            document.removeEventListener("visibilitychange", tick);
        };
    }, [playing]);

    const revision = snapshot?.revision;
    const send = useCallback(async (action, fields = {}) => {
        if (busy) return false;
        setBusy(true);
        const start = Date.now();
        try {
            const { data } = await api.post(base, { revision, action, ...fields });
            apply(data, start);
            return true;
        } catch (e) {
            report(e);
            refresh();
            return false;
        } finally { setBusy(false); }
    }, [busy, revision, apply, refresh]);
    const generate = useCallback(async (text, person) => {
        const { data } = await api.post(base + "/speech", { text, voice: voiceOf(person) });
        setFiles(old => remember(old, data));
        return data;
    }, []);
    const generateAll = useCallback(async () => {
        const { program } = snapshot;
        const scenes = [...program.scenes];
        const todo = scenes.filter(s => s.kind !== "ad" && s.text && !s.media);
        if (!todo.length) return toast.success("All scripted lines have audio.");
        try {
            for (const [i, scene] of todo.entries()) {
                setBatch("Generating " + (i + 1) + "/" + todo.length);
                const file = await generate(scene.text, program.people.find(p => p.id === scene.speaker));
                scenes[scenes.indexOf(scene)] = { ...scene, media: file.id, ms: file.ms };
            }
            // Commit once, and only if the script and transport are unchanged.
            if (await send("save", { program: { ...program, scenes } })) toast.success("Speech attached to " + todo.length + " scenes.");
        } catch (error) { report(error); }
        finally { setBatch(""); }
    }, [snapshot, generate, send]);
    return { program: snapshot?.program, timeline, live, send, busy, unavailable, files, news, refresh, generate, generateAll, batch };
}

export async function upload(file, progress) {
    if (file.size > 250 * 1024 * 1024) throw new Error("Choose a file up to 250 MB.");
    const type = file.type.replace("audio/x-wav", "audio/wav").replace("audio/x-m4a", "audio/mp4");
    const kind = type.split("/")[0];
    const el = document.createElement(kind === "image" ? "img" : kind);
    const url = URL.createObjectURL(file);
    let timer;
    try {
        const ms = await new Promise((resolve, reject) => {
            el.preload = "metadata";
            el.onloadedmetadata = () => {
                // Some WebM recorders omit duration in the container header.
                if (Number.isFinite(el.duration)) return resolve(Math.round(el.duration * 1000));
                el.ondurationchange = () => {
                    if (Number.isFinite(el.duration)) resolve(Math.round(el.duration * 1000));
                };
                el.currentTime = 1e9;
            };
            el.onload = () => resolve(0);
            el.onerror = () => reject(new Error("This browser cannot play that file. Try MP4 or MP3."));
            timer = setTimeout(() => reject(new Error("Could not read the file duration.")), 15000);
            el.src = url;
        });
        const { data } = await api.post(base + "/media", file, {
            params: { name: file.name, ms }, headers: { "Content-Type": type },
            onUploadProgress: e => progress(Math.round(e.loaded * 100 / file.size)),
        });
        return data;
    } finally { clearTimeout(timer); URL.revokeObjectURL(url); }
}
