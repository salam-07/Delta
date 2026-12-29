import mongoose from "mongoose";
import { speechKey } from "./tvSpeech.js";
import { speechMs, voiceOf } from "../../../shared/tv.mjs";
import { frame, rundown, standby, starter, styles, tones, colors, jackets, types } from "../../../shared/tv.mjs";

const Broadcast = mongoose.model("Broadcast", new mongoose.Schema({
    _id: String, revision: Number, clock: Object, program: Object,
}));

export function check(ok, message = "Invalid TV command.", status = 400) {
    if (!ok) throw Object.assign(new Error(message), { status });
}

export async function broadcast() {
    const current = await Broadcast.findById("main").lean();
    if (current) return current;
    return Broadcast.findOneAndUpdate({ _id: "main" }, {
        $setOnInsert: { revision: 0, program: starter(), clock: standby },
    }, { upsert: true, new: true }).lean();
}

function line(value, max, optional = false) {
    check(typeof value === "string" && (optional || value.trim()) && value.length <= max, "Check the text and field lengths.");
    return value.trim();
}

function id(value) {
    check(typeof value === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(value));
    return value;
}

function oneOf(value, options) {
    check(options.includes(value));
    return value;
}

function duration(ms) {
    check(Number.isInteger(ms) && ms >= 500 && ms <= 3600000, "Duration must be between half a second and an hour.");
    return ms;
}

function unique(rows, max) {
    check(Array.isArray(rows) && rows.length && rows.length <= max && new Set(rows.map(row => id(row?.id))).size === rows.length,
        "Use unique entries and keep at least one item.");
}

export const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: "tvMedia" });

async function validate(input) {
    unique(input?.people, 80);
    unique(input?.scenes, 1000);
    const people = input.people.map(p => ({
        id: p.id, name: line(p.name, 40), role: line(p.role, 40), company: line(p.company, 50, true),
        voice: voiceOf(p), character: line(p.character, 90, true), glasses: !!p.glasses,
        style: oneOf(p.style, styles), tone: oneOf(p.tone, tones), hair: oneOf(p.hair, colors), jacket: oneOf(p.jacket, jackets),
    }));
    const ids = people.map(p => p.id);
    const files = new Map();
    const scenes = input.scenes.map(s => {
        const kind = oneOf(s.kind, types);
        const ad = kind === "ad";
        if (ad) check(s.media, "Choose an ad video or image.");
        if (s.media) {
            check(typeof s.media === "string" && /^[a-f0-9]{24}$/.test(s.media));
            const classes = ad ? ["video", "image"] : ["audio"];
            check(!files.has(s.media) || files.get(s.media).includes(classes[0]));
            files.set(s.media, classes);
        }
        if (kind === "interview") check(s.speaker !== s.guest, "Choose two different people.");
        return {
            id: s.id, kind, speaker: oneOf(s.speaker, ids), guest: kind === "interview" ? oneOf(s.guest, ids) : "",
            headline: line(s.headline, 160), text: line(s.text, 4000, ad || kind === "breaking"),
            ticker: line(s.ticker, 500, true), ms: duration(s.ms), media: s.media || "",
        };
    });
    if (files.size) {
        const rows = await bucket().find({ _id: { $in: [...files.keys()].map(key => new mongoose.Types.ObjectId(key)) } }).toArray();
        check(rows.length === files.size && rows.every(r => files.get(String(r._id)).includes(r.metadata.kind)),
            "A selected file is missing or has the wrong format.");
        const tracks = new Map(rows.map(r => [String(r._id), r.metadata]));
        for (const scene of scenes) {
            const audio = tracks.get(scene.media);
            if (!audio?.ms) continue;
            const person = people.find(p => p.id === scene.speaker);
            // Never air a previous take after a script or voice change.
            if (audio.speechKey && audio.speechKey !== speechKey(scene.text, person.voice)) {
                scene.media = "";
                scene.ms = speechMs(scene.text);
            } else scene.ms = audio.ms;
        }
    }
    return { people, scenes, ticker: line(input.ticker, 500, true) };
}

export async function command(body) {
    const state = await broadcast();
    const conflict = "The show changed in another window. Review the latest version and retry.";
    check(state.revision === body?.revision, conflict, 409);
    let program = state.program;
    if (body.action === "save") program = await validate(body.program);
    const now = Date.now();
    const old = frame(state.clock, rundown(state.program.scenes), now);
    let { position, mode, flash } = old;
    const { total, cues } = rundown(program.scenes);
    switch (body.action) {
        case "save": {
            // Edits above the playhead must not restart the current line.
            const same = cues.find(s => s.id === old.cue.id);
            if (mode === "ended") position = total;
            else if (mode === "standby" && position === 0) position = 0;
            else if (same) position = same.start + Math.min(old.local, same.ms);
            else position = cues[old.index]?.start ?? total;
            if (flash?.speaker && !program.people.some(p => p.id === flash.speaker)) flash = null;
            break;
        }
        case "play":
            if (mode === "ended") position = 0;
            mode = "playing";
            break;
        case "pause":
            check(mode === "playing", "The broadcast is not running.");
            mode = "paused";
            break;
        case "stop":
            mode = "standby";
            position = 0;
            flash = null;
            break;
        case "seek":
            check(Number.isInteger(body.position) && body.position >= 0 && body.position <= total);
            position = body.position;
            if (mode === "ended") mode = "standby";
            flash = null;
            break;
        case "clear":
            flash = null;
            break;
        case "flash": {
            check(mode === "playing", "Go live before sending news.");
            const kind = oneOf(body.kind, ["ticker", "banner", "full", "guest"]);
            const ms = duration(body.ms);
            flash = { kind, ms, left: ms, text: line(body.text, kind === "guest" ? 4000 : 160),
                speaker: kind === "guest" ? oneOf(body.speaker, program.people.map(p => p.id)) : null };
            if (body.media) {
                check(["guest", "full"].includes(kind) && /^[a-f0-9]{24}$/.test(body.media));
                const file = await bucket().find({ _id: new mongoose.Types.ObjectId(body.media) }).next();
                const speaker = program.people.find(p => p.id === body.speaker);
                check(speaker && file?.metadata.speechKey === speechKey(flash.text, voiceOf(speaker)),
                    "Generate the speech again for this text and voice.");
                flash.media = body.media;
                flash.left = flash.ms = file.metadata.ms;
            }
            break;
        }
        default: check(false);
    }
    const result = await Broadcast.findOneAndUpdate({ _id: "main", revision: state.revision }, {
        $set: { clock: { at: now, mode, position, flash }, ...(body.action === "save" && { program }) },
        $inc: { revision: 1 },
    }, { new: true }).lean();
    check(result, conflict, 409);
    return result;
}
