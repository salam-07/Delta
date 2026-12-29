import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { KokoroTTS } from "kokoro-js";

const local = fileURLToPath(new URL("../../.kokoro", import.meta.url));
const model = process.env.KOKORO_MODEL_PATH || (existsSync(local + "/onnx/model_quantized.onnx")
    ? local : "onnx-community/Kokoro-82M-v1.0-ONNX");
let synth;
process.on("disconnect", () => process.exit(0));

// Bound each phonemization pass to avoid silently truncating long scripts.
function* phrases(text) {
    while (text.length > 220) {
        const head = text.slice(0, 220);
        const boundary = Math.max(head.lastIndexOf(". "), head.lastIndexOf("! "), head.lastIndexOf("? "));
        const space = head.lastIndexOf(" ");
        const cut = boundary >= 90 ? boundary + 1 : space > 0 ? space : 220;
        yield text.slice(0, cut);
        text = text.slice(cut).trimStart();
    }
    if (text) yield text;
}

process.on("message", async ({ text, voice }) => {
    try {
        synth ??= await KokoroTTS.from_pretrained(model, { dtype: "q8", device: "cpu" });
        const parts = [];
        let count = 0;
        for (const phrase of phrases(text)) {
            const sound = await synth.generate(phrase, { voice });
            if (!sound.audio.length || sound.sampling_rate !== 24000) throw new Error("Unexpected Kokoro output");
            count += sound.audio.length;
            parts.push(sound);
        }
        const samples = new Float32Array(Math.max(12000, count));
        let offset = 0;
        for (const part of parts) {
            samples.set(part.audio, offset);
            offset += part.audio.length;
        }
        const audio = parts[0];
        audio.audio = samples;
        process.send({ wav: Buffer.from(audio.toWav()), ms: Math.ceil(samples.length / 24) });
    } catch (error) {
        console.error("Kokoro generation failed", error);
        process.send({ error: synth ? "Kokoro could not read this line. Check the text and retry."
            : "Kokoro could not load. Check the server model cache or download connection." });
    }
});
