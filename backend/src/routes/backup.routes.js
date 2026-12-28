const router = require('express').Router();
const asyncHandler = require('../middlewares/asyncHandler');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const { ROLES } = require('../utils/constants');
const { requireAdminPassword } = require('../middlewares/adminPassword.middleware');
const multer = require('multer');
const ctrl = require('../controllers/backup.controller');

// Upload restore pakai memoryStorage supaya buffer JSON bisa langsung
// di-parse; batas 20 MB jauh melampaui kebutuhan file backup ukuran wajar.
const uploadBackup = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

// Endpoint backup/restore hanya untuk Admin
router.use(authenticate, authorize(ROLES.ADMIN));
router.get('/export', asyncHandler(ctrl.exportBackup));
router.get('/stats', asyncHandler(ctrl.backupStats));
// Password admin divalidasi SETELAH multer membaca field multipart
// (`adminPassword`) supaya nilainya sudah ada di req.body.
router.post(
  '/restore',
  uploadBackup.single('file'),
  requireAdminPassword,
  asyncHandler(ctrl.restoreBackup),
);

module.exports = router;
