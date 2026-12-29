import express from "express";
import tv from "./tv.route.js";

// controller functions
import {
    createStock,
    updatePrice,
    showPriceMoves,
    deleteStock,
    newDevelopment,
    editDevelopment,
    deleteDevelopment,
    postDevelopment,
    showDevelopments,
    showDevelopment,
    showUsers,
    showTradingHistory,
    setMarketStatus,
    setLoanRate,
    setVolatility,
    getAnalytics
} from "../controllers/admin.controller.js";

// admin only route checking
import { adminRoute } from "../middleware/auth.middleware.js";
import { marketAction } from "../lib/marketEnd.js";
import { finishCompetition, showPerformance } from "../controllers/performance.controller.js";
import { sendDividend } from "../controllers/dividend.controller.js";

const router = express.Router();
router.use("/tv", tv);

// stocks management routes
router.post("/createstock", adminRoute, marketAction(createStock));
router.post("/stocks/:id/dividends", adminRoute, marketAction(sendDividend));
router.put("/updatestock/:id", adminRoute, marketAction(updatePrice));
router.get("/price-moves", adminRoute, showPriceMoves);
router.delete("/deletestock/:id", adminRoute, marketAction(deleteStock));

//development management routes
router.get("/devs", adminRoute, showDevelopments);
router.get("/dev/:id", adminRoute, showDevelopment);
router.post("/createdev", adminRoute, marketAction(newDevelopment));
router.put("/editdev/:id", adminRoute, marketAction(editDevelopment));
router.delete("/deletedev/:id", adminRoute, marketAction(deleteDevelopment));
router.put("/postdev/:id", adminRoute, marketAction(postDevelopment));

// management related routes
router.get("/users", adminRoute, showUsers);
router.get("/tradehistory", adminRoute, showTradingHistory);

// market status management
router.put("/marketstatus", adminRoute, marketAction(setMarketStatus));
router.put("/loan-rate", adminRoute, marketAction(setLoanRate));
router.put("/volatility", adminRoute, marketAction(setVolatility));
router.post("/market/end", adminRoute, finishCompetition);
router.get("/users/:id/performance", adminRoute, showPerformance);

// analytics
router.get("/analytics", adminRoute, getAnalytics);

export default router;
