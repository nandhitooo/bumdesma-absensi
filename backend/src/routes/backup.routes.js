const router = require('express').Router();
const asyncHandler = require('../middlewares/asyncHandler');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const { ROLES } = require('../utils/constants');
const { requireAdminPassword } = require('../middlewares/adminPassword.middleware');
const multer = require('multer');
const ctrl = require('../controllers/backup.controller');

// Upload restore pakai memoryStorage supaya buffer bisa langsung dibaca
// (JSON lama maupun arsip ZIP berisi database + uploads). Batas 100 MB
// memberi ruang untuk file upload dalam arsip backup.
const uploadBackup = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 },
});

// Endpoint backup/restore hanya untuk Admin
router.use(authenticate, authorize(ROLES.ADMIN));
router.get('/export', asyncHandler(ctrl.exportBackup));
router.get('/export-zip', asyncHandler(ctrl.exportBackupZip));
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
