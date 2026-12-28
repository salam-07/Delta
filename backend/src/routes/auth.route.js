import express from "express";

// controller functions
import { checkAuth, login, logout, signup, checkAdmin } from "../controllers/auth.controller.js";
// protected route checking
import { protectRoute } from "../middleware/auth.middleware.js";
import { marketAction } from "../lib/marketEnd.js";

const router = express.Router();

// authentication routes
router.post("/signup", marketAction(signup));
router.post("/login", login);
router.post("/logout", logout);

// if authenticated, then calls next function
router.get("/check", protectRoute, checkAuth);
router.get("/admin", protectRoute, checkAdmin);

export default router;
