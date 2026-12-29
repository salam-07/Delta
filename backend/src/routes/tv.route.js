import express from "express";
import mongoose from "mongoose";
import { once } from "node:events";
import { pipeline } from "node:stream/promises";
import { adminRoute } from "../middleware/auth.middleware.js";
import { io } from "../lib/socket.js";
import { broadcast, bucket, check, command } from "../lib/tvProgram.js";
import { newsItems, dismissNews } from "../lib/tvNews.js";
import { speechFile } from "../lib/tvSpeech.js";
import { frame, rundown } from "../../../shared/tv.mjs";

const tv = express.Router();
tv.use(adminRoute);
tv.get("/", async (_req, res) => res.json({ ...await broadcast(), now: Date.now() }));

// Serialize removing media with committing a script that may reference it.
let pending = Promise.resolve();
function write(task) {
    const result = pending.then(task);
    pending = result.catch(() => {});
    return result;
}

tv.post("/", async (req, res) => {
    const result = await write(() => command(req.body));
    const packet = { ...result, now: Date.now() };
    io.to("admins").emit("tvChanged", packet.revision);
    res.json(packet);
});

tv.get("/news", async (_req, res) => res.json(await newsItems()));
tv.delete("/news/:id", async (req, res) => {
    await dismissNews(req.params.id);
    res.sendStatus(204);
});

const formats = {
    "video/mp4": b => b.toString("ascii", 4, 8) === "ftyp",
    "video/webm": b => b.readUInt32BE(0) === 0x1a45dfa3,
    "audio/wav": b => b.toString("ascii", 8, 12) === "WAVE",
    "audio/mpeg": b => b.toString("ascii", 0, 3) === "ID3" || (b[0] === 255 && b[1] >= 224),
    "image/png": b => b.readUInt32BE(0) === 0x89504e47,
    "image/jpeg": b => b.readUInt16BE(0) === 0xffd8,
};
formats["audio/mp4"] = formats["video/mp4"];
formats["audio/webm"] = formats["video/webm"];

const fileInfo = file => ({ id: String(file._id), name: file.filename, ...file.metadata });
tv.post("/speech", async (req, res) => {
    const audio = await speechFile(bucket(), req.body?.text, req.body?.voice);
    io.to("admins").emit("tvSpeech", fileInfo(audio));
    res.json(fileInfo(audio));
});
tv.get("/media", async (_req, res) => {
    const files = await bucket().find().sort({ uploadDate: -1 }).toArray();
    res.json(files.map(fileInfo));
});

// Raw bodies go directly into private GridFS chunks, never a base64 string
// in the program or a buffer the size of the commercial.
tv.post("/media", async (req, res) => {
    const size = Number(req.headers["content-length"]);
    const type = req.headers["content-type"];
    check(size >= 12 && size <= 250 * 1024 * 1024, "Choose a file up to 250 MB.", 413);
    check(Object.hasOwn(formats, type), "Unsupported media type.", 415);
    const kind = type.split("/")[0];
    const ms = kind === "image" ? 0 : Number(req.query.ms);
    check(kind === "image" || (Number.isInteger(ms) && ms >= 500 && ms <= 3600000), "Invalid media duration.");
    const filename = String(req.query.name || "Media").slice(0, 120);
    let stream, header = Buffer.alloc(0);
    try {
        for await (let chunk of req) {
            if (!stream) {
                header = Buffer.concat([header, chunk]);
                if (header.length < 12) continue;
                check(formats[type](header), "File does not match its format.", 415);
                stream = bucket().openUploadStream(filename, { metadata: { type, ms, kind } });
                // Writes also report errors through the callbacks awaited below.
                stream.on("error", () => {});
                chunk = header;
            }
            await new Promise((resolve, reject) => stream.write(chunk, err => err ? reject(err) : resolve()));
        }
        check(stream && req.complete, "Incomplete upload.");
        const done = once(stream, "finish");
        stream.end();
        await done;
        io.to("admins").emit("tvMedia");
        res.status(201).json(fileInfo(stream.gridFSFile));
    } catch (error) {
        await stream?.abort().catch(() => {});
        throw error;
    }
});

function fileId(req) {
    check(/^[a-f0-9]{24}$/.test(req.params.id));
    return new mongoose.Types.ObjectId(req.params.id);
}

tv.delete("/media/:id", async (req, res) => {
    const key = fileId(req);
    await write(async () => {
        const { program, clock } = await broadcast();
        const live = frame(clock, rundown(program.scenes), Date.now());
        check(live.flash?.media !== req.params.id && !program.scenes.some(s => s.media === req.params.id),
            "Remove this file from the broadcast first.", 409);
        await bucket().delete(key);
    });
    io.to("admins").emit("tvMedia");
    res.sendStatus(204);
});

tv.get("/media/:id", async (req, res) => {
    const key = fileId(req);
    const storage = bucket();
    const file = await storage.find({ _id: key }).next();
    check(file, "File unavailable.", 404);
    const size = file.length;
    res.set({ "Accept-Ranges": "bytes", "Content-Type": file.metadata.type,
        "Cache-Control": "private, no-cache", "X-Content-Type-Options": "nosniff" });
    const ranges = req.range(size);
    if (ranges && (ranges.type !== "bytes" || ranges.length !== 1 || ranges[0].start < 0)) {
        return res.set("Content-Range", "bytes */" + size).sendStatus(416);
    }
    const { start, end } = ranges?.[0] ?? { start: 0, end: size - 1 };
    if (ranges) res.status(206).set("Content-Range", "bytes " + start + "-" + end + "/" + size);
    res.set("Content-Length", String(end - start + 1));
    if (req.method === "HEAD") return res.end();
    await pipeline(storage.openDownloadStream(key, { start, end: end + 1 }), res);
});

tv.use((error, _req, res, next) => {
    if (res.destroyed) return;
    if (res.headersSent) return next(error);
    if (!error.status) console.error("Delta TV", error);
    res.status(error.status || 500).json({ message: error.status ? error.message : "TV unavailable. Please retry." });
});
export default tv;
