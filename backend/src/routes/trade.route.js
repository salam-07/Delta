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

const router = express.Router();

router.use(protectRoute, loadAccount);
router.post("/buy", buy);
router.post("/sell", sell);
router.get(["/account", "/balance", "/portfolio"], account);
router.post("/loans", borrow);
router.post("/loans/:id/repay", repay);

router.get("/history", viewHistory);
router.get("/view-portfolio-stock/:id", viewPortfolioStock);

export default router;
