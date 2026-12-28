import express from "express";

// controller functions
import {
    buy,
    sell,
    viewHistory,
    viewPortfolioStock
} from "../controllers/trade.controller.js";
import { account, borrow, repay } from "../controllers/loan.controller.js";
import { loadAccount } from "../lib/loans.js";
import { protectRoute } from "../middleware/auth.middleware.js";
import { marketAction } from "../lib/marketEnd.js";
import { showPerformance } from "../controllers/performance.controller.js";
import { dismissDividend } from "../controllers/dividend.controller.js";

const router = express.Router();

router.use(protectRoute);
router.get("/performance", showPerformance);
router.delete("/dividends/:id/notice", dismissDividend);
router.use(loadAccount);
router.post("/buy", marketAction(buy));
router.post("/sell", marketAction(sell));
router.get(["/account", "/balance", "/portfolio"], account);
router.post("/loans", marketAction(borrow));
router.post("/loans/:id/repay", marketAction(repay));

router.get("/history", viewHistory);
router.get("/view-portfolio-stock/:id", viewPortfolioStock);

export default router;
