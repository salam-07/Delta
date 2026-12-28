import { isObjectIdOrHexString } from "mongoose";
import { endMarket } from "../lib/marketEnd.js";
import Performance from "../models/performance.model.js";
import Market from "../models/market.model.js";

export async function finishCompetition(req, res) {
    if (req.body?.confirm !== true) return res.status(400).json({ message: "Confirm Market End first." });
    try {
        const market = await endMarket();
        res.json({ endedAt: market.endedAt, resultsReady: true, isOpen: false });
    } catch (error) {
        console.error("Could not finalize results", error);
        res.status(503).json({ message: "Results couldn’t be saved. Retry Market End to finish." });
    }
}

export async function showPerformance(req, res) {
    const id = req.user.role === "admin" ? req.params.id : req.user._id;
    if (!isObjectIdOrHexString(id)) return res.status(400).json({ message: "Invalid participant." });
    if (!await Market.exists({ resultsReady: true })) {
        return res.status(409).json({ message: "Final results aren’t available yet." });
    }
    const result = await Performance.findById(id).select("-_id").lean();
    if (!result) return res.status(404).json({ message: "No result found for this participant." });
    res.set("Cache-Control", "private, no-store").json(result);
}
