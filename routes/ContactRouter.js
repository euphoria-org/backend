const express = require("express");
const router = express.Router();
const ContactController = require("../controller/ContactController");
const { verifyAdmin } = require("../middleware/Auth");

// Public: the website's contact form.
router.post("/", ContactController.submitContact);

// Admin only: read and manage contact messages.
router.get("/", verifyAdmin, ContactController.listContacts);
router.patch("/:id", verifyAdmin, ContactController.updateContactStatus);
router.delete("/:id", verifyAdmin, ContactController.deleteContact);

module.exports = router;
