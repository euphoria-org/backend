const express = require("express");
const router = express.Router();
const AdminController = require("../controller/AdminController");
const AdminOverview = require("../controller/AdminOverviewController");
const { verifyAdmin } = require("../middleware/Auth");

router.post("/login", AdminController.loginAdmin);
// Only a signed-in admin can create another admin. The first admin is created with
// `npm run create-admin` on the server.
router.use(verifyAdmin);

router.post("/signup", AdminController.signupAdmin);

router.get("/profile", AdminController.getAdminProfile);
router.put("/profile", AdminOverview.updateProfile);
router.put("/password", AdminOverview.updatePassword);
router.put("/avatar", AdminOverview.updateAvatar);

router.get("/logs", AdminController.getAdminLogs);
router.get("/activity-logs", AdminOverview.getActivity);

router.get("/overview", AdminOverview.getOverview);

module.exports = router;
