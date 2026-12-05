const express = require("express");
const router = express.Router();
const EQController = require("../controller/EQController");
const { verifyAdmin, verifyUser } = require("../middleware/Auth");

// Public
router.get("/questions", EQController.getAllQuestions);
router.post("/submit-test-guest", EQController.submitTestGuest);

// Signed-in users
router.post("/submit-test", verifyUser, EQController.submitTest);
router.get("/result/:resultId", verifyUser, EQController.getResultDetails);
router.post("/claim-result", verifyUser, EQController.claimTemporaryResult);
router.get("/my-results", verifyUser, EQController.getUserResults);

// Admin
router.get("/admin/questions", verifyAdmin, EQController.getAllQuestionsAdmin);
router.post("/questions", verifyAdmin, EQController.addQuestion);
router.put("/questions/:id", verifyAdmin, EQController.updateQuestion);
router.delete("/questions/:id", verifyAdmin, EQController.deleteQuestion);
router.get("/all-results", verifyAdmin, EQController.getAllResults);
router.get("/analytics", verifyAdmin, EQController.getAnalytics);

module.exports = router;
