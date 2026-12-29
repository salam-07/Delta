import { fork } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { voices } from "../../../shared/tv.mjs";

export function speechKey(text, voice) {
    return createHash("sha256").update(JSON.stringify(["kokoro-v1", voice, text.trim()])).digest("hex");
}

let worker;
let idle;
const jobs = new Map();
let queue = Promise.resolve();

function synthesize(text, voice) {
    clearTimeout(idle);
    if (!worker?.connected || worker.killed) {
        worker = fork(new URL("./kokoroWorker.js", import.meta.url), [], {
            execArgv: [], serialization: "advanced", windowsHide: true,
        });
        const active = worker;
        worker.once("exit", () => { if (worker === active) worker = null; });
    }
    const child = worker;
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            child.kill();
            finish({ error: "Kokoro timed out. Check the model download or try a shorter line." });
        }, 300000);
        function failed() {
            if (worker === child) worker = null;
            finish({ error: "Kokoro stopped. Check the server installation and retry." });
        }
        function finish(result) {
            clearTimeout(timer);
            child.off("message", finish);
            child.off("error", failed);
            child.off("exit", failed);
            idle = setTimeout(() => child.kill(), 10 * 60_000);
            idle.unref();
            if (result.error) reject(Object.assign(new Error(result.error), { status: 503 }));
            else resolve(result);
        }
        child.once("message", finish);
        child.once("error", failed);
        child.once("exit", failed);
        child.send({ text, voice }, error => { if (error && child.listenerCount("message")) failed(); });
    });
}

// One model per competition. Collapse simultaneous identical requests, reuse
// stored clips, and serialize CPU work without locking the live TV controls.
export function speechFile(storage, text, voice) {
    if (typeof text !== "string" || text.length > 4000 || !/[\p{L}\p{N}]/u.test(text) || !voices.includes(voice)) {
        throw Object.assign(new Error("Choose a Kokoro voice and enter up to 4,000 characters."), { status: 400 });
    }
    text = text.trim();
    const key = speechKey(text, voice);
    if (jobs.has(key)) return jobs.get(key);
    if (jobs.size >= 5) throw Object.assign(new Error("Speech queue full. Retry shortly."), { status: 429 });
    const job = queue.then(async () => {
        const cached = await storage.find({ "metadata.speechKey": key }).next();
        if (cached) return cached;
        const { wav, ms } = await synthesize(text, voice);
        const name = voice + " · " + text.replace(/\s+/g, " ").slice(0, 54) + ".wav";
        const upload = storage.openUploadStream(name, { metadata: {
            kind: "audio", type: "audio/wav", ms, voice, speechKey: key,
        } });
        const done = once(upload, "finish");
        upload.end(wav);
        await done;
        return upload.gridFSFile;
    }).finally(() => jobs.delete(key));
    jobs.set(key, job);
    queue = job.catch(() => {});
    return job;
}
