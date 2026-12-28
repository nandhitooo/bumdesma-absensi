const router = require("express").Router();
const asyncHandler = require("../middlewares/asyncHandler");
const { authenticate, authorize } = require("../middlewares/auth.middleware");
const { ROLES } = require("../utils/constants");
const { requireAdminPassword } = require("../middlewares/adminPassword.middleware");
const ctrl = require("../controllers/setting.controller");

router.use(authenticate);

router.get(
  "/",
  authorize(ROLES.ADMIN, ROLES.PIMPINAN, ROLES.PEGAWAI),
  asyncHandler(ctrl.getSettings),
);
router.put(
  "/",
  authorize(ROLES.ADMIN),
  requireAdminPassword,
  asyncHandler(ctrl.updateSettings),
);
router.put(
  "/work-schedule/:dayType",
  authorize(ROLES.ADMIN),
  requireAdminPassword,
  asyncHandler(ctrl.updateWorkSchedule),
);

router.get(
  "/qr-code",
  authorize(ROLES.ADMIN, ROLES.PIMPINAN),
  asyncHandler(ctrl.getActiveQrCode),
);
router.post(
  "/qr-code/generate",
  authorize(ROLES.ADMIN),
  requireAdminPassword,
  asyncHandler(ctrl.generateQrCode),
);

module.exports = router;
