import express from "express";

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
    getAnalytics
} from "../controllers/admin.controller.js";

// admin only route checking
import { adminRoute } from "../middleware/auth.middleware.js";

const router = express.Router();

// stocks management routes
router.post("/createstock", adminRoute, createStock);
router.put("/updatestock/:id", adminRoute, updatePrice);
router.get("/price-moves", adminRoute, showPriceMoves);
router.delete("/deletestock/:id", adminRoute, deleteStock);

//development management routes
router.get("/devs", adminRoute, showDevelopments);
router.get("/dev/:id", adminRoute, showDevelopment);
router.post("/createdev", adminRoute, newDevelopment);
router.put("/editdev/:id", adminRoute, editDevelopment);
router.delete("/deletedev/:id", adminRoute, deleteDevelopment);
router.put("/postdev/:id", adminRoute, postDevelopment);

// management related routes
router.get("/users", adminRoute, showUsers);
router.get("/tradehistory", adminRoute, showTradingHistory);

// market status management
router.put("/marketstatus", adminRoute, setMarketStatus);
router.put("/loan-rate", adminRoute, setLoanRate);

// analytics
router.get("/analytics", adminRoute, getAnalytics);

export default router;
