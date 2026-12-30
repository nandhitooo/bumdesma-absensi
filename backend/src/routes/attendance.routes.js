const router = require("express").Router();
const asyncHandler = require("../middlewares/asyncHandler");
const { authenticate, authorize } = require("../middlewares/auth.middleware");
const { ROLES } = require("../utils/constants");
const { requireAdminPassword } = require("../middlewares/adminPassword.middleware");
const ctrl = require("../controllers/attendance.controller");

router.use(authenticate);

// Pegawai - scan QR untuk absen masuk/pulang (mobile app)
router.post("/scan", authorize(ROLES.PEGAWAI), asyncHandler(ctrl.scan));
router.get("/me", authorize(ROLES.PEGAWAI), asyncHandler(ctrl.myAttendance));

// Admin & Pimpinan - monitoring
router.get(
  "/",
  authorize(ROLES.ADMIN, ROLES.PIMPINAN),
  asyncHandler(ctrl.getAll),
);
router.get(
  "/dashboard-summary",
  authorize(ROLES.ADMIN, ROLES.PIMPINAN),
  asyncHandler(ctrl.dashboardSummary),
);

// Admin - koreksi manual
router.post("/", authorize(ROLES.ADMIN), asyncHandler(ctrl.createManual)); // <-- baru
router.put("/:id", authorize(ROLES.ADMIN), asyncHandler(ctrl.correctManually));
router.delete(
  "/:id/pulang",
  authorize(ROLES.ADMIN),
  requireAdminPassword,
  asyncHandler(ctrl.removeCheckout),
);
router.delete(
  "/:id",
  authorize(ROLES.ADMIN),
  requireAdminPassword,
  asyncHandler(ctrl.remove),
);

module.exports = router;
