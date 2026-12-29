// Program time advances independently of the exchange. Only commands change
// the stored anchor. A late projector can recover the exact frame from it.
export function rundown(scenes) {
    let total = 0;
    const cues = scenes.map(scene => {
        const start = total;
        total += scene.ms;
        return { ...scene, start };
    });
    return { total, cues };
}

export const standby = { mode: "standby", at: 0, position: 0, flash: null };

export function frame(clock, timeline, now) {
    const elapsed = clock.mode === "playing" ? Math.max(0, now - clock.at) : 0;
    const hold = ["full", "guest"].includes(clock.flash?.kind);
    const spent = Math.min(elapsed, clock.flash?.left ?? 0);
    const position = Math.min(timeline.total, clock.position + elapsed - (hold ? spent : 0));
    const ended = position >= timeline.total;
    const flash = !ended && clock.flash?.left > spent
        ? { ...clock.flash, left: clock.flash.left - spent } : null;
    const index = timeline.cues.findLastIndex(cue => cue.start <= position);
    const cue = timeline.cues[index];
    return { mode: ended ? "ended" : clock.mode, at: now, position, flash,
        index, cue, local: position - (cue?.start ?? 0) };
}

export function speechMs(text) {
    return Math.max(3000, Math.ceil(text.trim().split(/\s+/).length / 2.45) * 1000);
}

export const styles = ["bob", "waves", "crop", "part"];
export const tones = ["porcelain", "honey", "bronze", "umber"];
export const colors = ["espresso", "chestnut", "silver", "gold"];
export const jackets = ["navy", "wine", "teal", "charcoal", "ivory"];
export const types = ["studio", "interview", "breaking", "ad"];

export const voices = [
    "af_heart", "af_bella", "af_nicole", "af_sarah", "af_sky", "af_nova",
    "am_michael", "am_adam", "am_echo", "am_liam", "am_onyx", "am_eric",
    "bf_alice", "bf_emma", "bf_isabella", "bf_lily",
    "bm_daniel", "bm_george", "bm_fable", "bm_lewis",
];

// Translate the original voice descriptions when opening an existing show.
export function voiceOf(person) {
    if (voices.includes(person.voice)) return person.voice;
    if (person.voice === "Contralto") return "bf_emma";
    if (person.voice === "Baritone" || ["part", "crop"].includes(person.style)) return "am_michael";
    return "af_heart";
}

export function starter() {
    const people = [
        { id: "maya", name: "Maya Rahman", role: "Anchor", company: "Delta TV", style: "waves", tone: "honey",
            hair: "espresso", jacket: "wine", glasses: false, voice: "af_heart", character: "Measured, direct" },
        { id: "adam", name: "Adam Reyes", role: "Market analyst", company: "Delta Research", style: "part", tone: "bronze",
            hair: "espresso", jacket: "navy", glasses: true, voice: "am_michael", character: "Analytical" },
        { id: "nora", name: "Nora Clarke", role: "CEO", company: "Meridian", style: "bob", tone: "umber",
            hair: "chestnut", jacket: "ivory", glasses: false, voice: "bf_emma", character: "Confident" },
    ];
    const scenes = [
        ["open", "studio", "maya", "The opening bell", "Welcome to Delta TV. I'm Maya Rahman. We're at the market desk with the latest prices and the stories shaping today's session."],
        ["watch", "studio", "maya", "Stocks in focus", "Watch the tape at the foot of your screen. The figures there show how each company is trading against its opening price."],
        ["intro", "interview", "maya", "The analyst’s view", "Adam Reyes joins me from Delta Research. Adam, what should investors look for when a new announcement hits the wire?"],
        ["answer", "interview", "adam", "Reading the market", "Start with the company behind the headline. Ask what changed for its customers, its costs and its ability to earn a profit."],
        ["close", "studio", "maya", "Back to the desk", "Thanks, Adam. Stay with Delta TV for more from the trading floor as the session unfolds."],
    ].map(([id, kind, speaker, headline, text]) => ({
        id, kind, speaker, headline, text, ms: speechMs(text), ticker: "", media: "",
        guest: speaker === "maya" ? "adam" : "maya",
    }));
    return { people, scenes, ticker: "Welcome to Delta TV   •   Live prices and company news throughout the session" };
}
