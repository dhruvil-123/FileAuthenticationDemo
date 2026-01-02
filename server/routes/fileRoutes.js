const express = require('express');
const router = express.Router();
const {
    uploadFile, getFiles, getSharedWithMeFiles, deleteFile, shareFile,
    getSharedFile, downloadFile, requestAccess,
    grantAccess, viewFile, inviteUser, sendAccessOTP, verifyAccessOTP
} = require('../controllers/fileController');
const { protect, optionalProtect } = require('../middleware/auth');
const upload = require('../middleware/upload');

router.post('/upload', protect, upload.single('file'), uploadFile);
router.get('/', protect, getFiles);
router.get('/shared-with-me', protect, getSharedWithMeFiles);
router.delete('/:id', protect, deleteFile);
router.put('/share/:id', protect, shareFile);

// Shared File Routes
router.get('/shared/:token', optionalProtect, getSharedFile); // Uses optional auth to check permissions
router.get('/view/:token', optionalProtect, viewFile); // View-only (stream)

// Access Control Routes
router.post('/request-access/:id', protect, requestAccess); // Must be logged in to request
router.put('/grant-access/:id', protect, grantAccess); // Owner only
router.post('/invite/:id', protect, inviteUser); // Owner only
router.post('/send-otp/:id', sendAccessOTP); // Public
router.post('/verify-otp/:id', verifyAccessOTP); // Public

// Downloads
router.get('/download/:id', protect, downloadFile); // Download as owner
// router.get('/download/shared/:token', downloadSharedFile); // Disabled


module.exports = router;
