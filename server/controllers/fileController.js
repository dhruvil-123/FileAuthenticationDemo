const File = require('../models/File');
const User = require('../models/User');
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');

// @desc    Upload file
// @route   POST /api/files/upload
// @access  Private
const uploadFile = async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded' });
    }

    try {
        const file = await File.create({
            user: req.user.id,
            filename: req.file.filename,
            originalName: req.file.originalname,
            path: req.file.path,
            size: req.file.size,
            mimetype: req.file.mimetype
        });

        res.status(201).json(file);
    } catch (error) {
        // Cleanup file if DB insert fails
        fs.unlinkSync(req.file.path);
        res.status(500).json({ message: error.message });
    }
};

// @desc    Get user files
// @route   GET /api/files
// @access  Private
const getFiles = async (req, res) => {
    try {
        const files = await File.find({ user: req.user.id })
            .populate('allowedUsers', 'username email')
            .sort({ createdAt: -1 });
        res.json(files);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Delete file
// @route   DELETE /api/files/:id
// @access  Private
const deleteFile = async (req, res) => {
    try {
        const file = await File.findById(req.params.id);

        if (!file) {
            return res.status(404).json({ message: 'File not found' });
        }

        // Check ownership
        if (file.user.toString() !== req.user.id) {
            return res.status(401).json({ message: 'Not authorized' });
        }

        // Delete from filesystem
        if (fs.existsSync(file.path)) {
            fs.unlinkSync(file.path);
        }

        await file.deleteOne();

        res.json({ id: req.params.id, message: 'File removed' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Generate share link
// @route   PUT /api/files/share/:id
// @access  Private
const shareFile = async (req, res) => {
    try {
        const file = await File.findById(req.params.id);

        if (!file) {
            return res.status(404).json({ message: 'File not found' });
        }

        if (file.user.toString() !== req.user.id) {
            return res.status(401).json({ message: 'Not authorized' });
        }

        // Generate token if not exists
        if (!file.shareToken) {
            file.shareToken = uuidv4();
        }

        // Toggle public status if provided in body, default to false (restricted)
        if (req.body.isPublic !== undefined) {
            file.isPublic = req.body.isPublic;
        }

        await file.save();

        res.json({
            shareToken: file.shareToken,
            link: `/shared/${file.shareToken}`,
            isPublic: file.isPublic
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Get shared file info (checks permissions)
// @route   GET /api/files/shared/:token
// @access  Public (but checks internal permissions)
const getSharedFile = async (req, res) => {
    try {
        const file = await File.findOne({ shareToken: req.params.token });

        if (!file) {
            return res.status(404).json({ message: 'Link expired or invalid' });
        }

        // Check permissions
        const isPublic = file.isPublic;
        const isOwner = req.user && file.user.toString() === req.user.id;
        const isAllowed = req.user && (
            file.allowedUsers.some(uid => uid.toString() === req.user.id) ||
            (file.allowedEmails && file.allowedEmails.includes(req.user.email))
        );

        // Guest Token Validation
        let isGuest = false;
        if (req.query.guestToken) {
            const guestSession = file.guestRequests.find(r => r.token === req.query.guestToken);
            if (guestSession) isGuest = true;
        }

        // Persistent Verification Check (New)
        const isVerified = req.user && file.verifiedUsers && file.verifiedUsers.some(uid => uid.toString() === req.user.id);

        if (isPublic || isOwner || isGuest || isVerified) {
            return res.json(file);
        }

        // Access Denied - Return 403 with metadata for "Request Access"
        return res.status(403).json({
            message: 'Access denied',
            fileId: file._id,
            ownerId: file.user,
            filename: file.originalName, // Show name so they know what they are requesting
            isAllowedUser: isAllowed
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Get files shared with the logged-in user
// @route   GET /api/files/shared-with-me
// @access  Private
const getSharedWithMeFiles = async (req, res) => {
    try {
        console.log('DEBUG SHARED:', req.user._id, req.user.email);
        const files = await File.find({
            $or: [
                { allowedUsers: req.user._id },
                { allowedUsers: req.user.id },
                { allowedEmails: req.user.email },
                { verifiedUsers: req.user._id },
                { verifiedUsers: req.user.id }
            ]
        }).populate('user', 'username email').sort({ createdAt: -1 });

        res.json(files);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Request access to a file
// @route   POST /api/files/request-access/:id
// @access  Private
const requestAccess = async (req, res) => {
    try {
        const file = await File.findById(req.params.id);
        if (!file) return res.status(404).json({ message: 'File not found' });

        // Check if already requested
        const existingRequest = file.accessRequests.find(r => r.userId.toString() === req.user.id);
        if (existingRequest) {
            return res.status(400).json({ message: 'Request already pending or processed' });
        }

        file.accessRequests.push({
            userId: req.user.id,
            email: req.user.email || 'Unknown', // Assuming email is in req.user
            status: 'pending'
        });

        await file.save();
        res.json({ message: 'Access request sent' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Grant access to a user
// @route   PUT /api/files/grant-access/:id
// @access  Private (Owner only)
const grantAccess = async (req, res) => {
    try {
        const file = await File.findById(req.params.id);
        if (!file) return res.status(404).json({ message: 'File not found' });

        if (file.user.toString() !== req.user.id) {
            return res.status(401).json({ message: 'Not authorized' });
        }

        const { userId, action } = req.body; // action: 'approve' or 'reject'

        const request = file.accessRequests.find(r => r.userId.toString() === userId);
        if (!request) return res.status(404).json({ message: 'Request not found' });

        request.status = action === 'approve' ? 'approved' : 'rejected';

        if (action === 'approve' && !file.allowedUsers.includes(userId)) {
            file.allowedUsers.push(userId);
        }

        await file.save();
        res.json({ message: `Request ${action}ed` });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Invite user by email (Directly grants access)
// @route   POST /api/files/invite/:id
// @access  Private (Owner only)
const inviteUser = async (req, res) => {
    try {
        const file = await File.findById(req.params.id);
        if (!file) return res.status(404).json({ message: 'File not found' });

        if (file.user.toString() !== req.user.id) {
            return res.status(401).json({ message: 'Not authorized' });
        }

        const { email } = req.body;
        if (!email) return res.status(400).json({ message: 'Email is required' });

        const userToInvite = await User.findOne({ email });

        console.log('[DEBUG LOG] Invite Request:', {
            fileId: file._id,
            invitedEmail: email,
            foundUser: userToInvite ? userToInvite._id : 'Not Found',
            currentUser: req.user._id
        });

        if (userToInvite) {
            // Registerd User
            if (!file.allowedUsers.includes(userToInvite._id)) {
                console.log('[DEBUG LOG] Adding user to allowedUsers:', userToInvite._id);
                file.allowedUsers.push(userToInvite._id);
            }
            // Also clean up any pending requests from this user
            const existingRequest = file.accessRequests.find(r => r.userId.toString() === userToInvite._id.toString());
            if (existingRequest) {
                existingRequest.status = 'approved';
            }
        } else {
            // Non-registered User (Email only)
            if (!file.allowedEmails) file.allowedEmails = [];
            if (!file.allowedEmails.includes(email)) {
                console.log('[DEBUG LOG] Adding email to allowedEmails:', email);
                file.allowedEmails.push(email);
            }
        }

        await file.save();
        console.log('[DEBUG LOG] File Saved. Allowed Users:', file.allowedUsers);

        const updatedFile = await File.findById(file._id).populate('allowedUsers', 'username email');

        res.json({
            message: `Access granted to ${userToInvite ? userToInvite.username : email}`,
            file: updatedFile
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Send OTP to allow guest access
// @route   POST /api/files/send-otp/:id
// @access  Public (Validated by presence of file)
const sendAccessOTP = async (req, res) => {
    try {
        const file = await File.findById(req.params.id).populate('user', 'email');
        if (!file) return res.status(404).json({ message: 'File not found' });

        const { email } = req.body;
        if (!email) return res.status(400).json({ message: 'Email is required' });

        // Check if file exists (already done above)

        // Allow anyone to request OTP initiated to OWNER
        // The authorization happens when the owner decides to share the OTP or not.

        // Generate 6-digit OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();

        // Save to guestRequests
        // Remove existing request for this email if any
        file.guestRequests = file.guestRequests.filter(r => r.email !== email);

        file.guestRequests.push({
            email,
            otp,
            expiresAt: new Date(Date.now() + 10 * 60 * 1000) // 10 minutes
        });

        await file.save();

        // Send Email to OWNER
        // NOTE: Configuring transporter - for prod use environment variables
        // For simple request: we will console log it too for testing
        console.log(`[OTP] Access Request for ${file.originalName} from ${email}. OTP: ${otp}`);

        // Try sending email if credentials exist
        if (process.env.SMTP_USER || process.env.EMAIL_USER) {
            const transporter = nodemailer.createTransport({
                host: process.env.SMTP_HOST || 'smtp.gmail.com',
                port: process.env.SMTP_PORT || 587,
                secure: process.env.SMTP_SECURE === 'true', // true for 465, false for other ports
                auth: {
                    user: process.env.SMTP_USER || process.env.EMAIL_USER,
                    pass: process.env.SMTP_PASS || process.env.EMAIL_PASS
                }
            });

            await transporter.sendMail({
                from: process.env.SMTP_USER || process.env.EMAIL_USER,
                to: file.user.email, // Send to the OWNER
                subject: `Access Request Code: ${otp}`,
                text: `User ${email} is requesting access to "${file.originalName}".\n\nShare this code with them to grant access: ${otp}\n\nThis code expires in 10 minutes.`
            });
            console.log(`OTP request email sent to owner ${file.user.email}`);
        } else {
            console.log(`[DEV MODE] Email credentials not set. OTP for ${email} (to be shared by owner): ${otp}`);
        }

        res.json({ message: `OTP sent to file owner. Ask them for the code.` });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: error.message });
    }
};

// @desc    Verify OTP and return Access Token
// @route   POST /api/files/verify-otp/:id
// @access  Public
const verifyAccessOTP = async (req, res) => {
    try {
        const file = await File.findById(req.params.id);
        if (!file) return res.status(404).json({ message: 'File not found' });

        const { email, otp } = req.body;

        const request = file.guestRequests.find(r =>
            r.email === email &&
            r.otp === otp &&
            new Date() < new Date(r.expiresAt)
        );

        if (!request) {
            return res.status(400).json({ message: 'Invalid or expired OTP' });
        }

        // Generate a simple token (uuid) for this session
        const token = uuidv4();
        request.token = token;

        // Persistent Login Logic
        // If the verified email belongs to a registered user, add them to verifiedUsers
        const verifiedUser = await User.findOne({ email });
        if (verifiedUser) {
            if (!file.verifiedUsers) file.verifiedUsers = [];
            if (!file.verifiedUsers.includes(verifiedUser._id)) {
                file.verifiedUsers.push(verifiedUser._id);
            }
        }

        await file.save();

        res.json({ message: 'Verified', token });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    View file (Stream content, no download)
// @route   GET /api/files/view/:token
// @access  Public (checks permissions)
const viewFile = async (req, res) => {
    try {
        const file = await File.findOne({ shareToken: req.params.token });
        if (!file) return res.status(404).json({ message: 'Link expired' });

        const isPublic = file.isPublic;
        const isOwner = req.user && file.user.toString() === req.user.id;
        const isAllowed = req.user && (
            file.allowedUsers.some(uid => uid.toString() === req.user.id) ||
            (file.allowedEmails && file.allowedEmails.includes(req.user.email))
        );

        // Guest Token Validation
        let isGuest = false;
        if (req.query.guestToken) {
            const guestSession = file.guestRequests.find(r => r.token === req.query.guestToken);
            // Optional: Check expiry again if needed, or if token is present it's good
            if (guestSession) isGuest = true;
        }

        // Persistent Verification Check
        const isVerified = req.user && file.verifiedUsers && file.verifiedUsers.some(uid => uid.toString() === req.user.id);

        if (!isPublic && !isOwner && !isAllowed && !isGuest && !isVerified) {
            return res.status(403).json({ message: 'Access denied' });
        }

        // Serve file with "inline" disposition
        res.setHeader('Content-Type', file.mimetype);
        res.setHeader('Content-Disposition', `inline; filename="${file.originalName}"`);

        const fileStream = fs.createReadStream(file.path);
        fileStream.pipe(res);

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

// @desc    Download file (helper route for shared files)
// @route   GET /api/files/download/:id
// @access  Private
const downloadFile = async (req, res) => {
    try {
        const file = await File.findById(req.params.id);
        if (!file) return res.status(404).json({ message: 'Not found' });

        // Check ownership
        if (file.user.toString() !== req.user.id) {
            return res.status(401).json({ message: 'Not authorized' });
        }

        res.download(file.path, file.originalName);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

// Special route to download shared file by token - RESTRICTED NOW
const downloadSharedFile = async (req, res) => {
    // REMOVED / DISABLED for view-only security
    return res.status(403).json({ message: 'Direct download is disabled for shared files.' });
}

module.exports = {
    uploadFile,
    getFiles,
    getSharedWithMeFiles,
    deleteFile,
    shareFile,
    getSharedFile,
    downloadFile,
    downloadSharedFile,
    requestAccess,
    grantAccess,
    inviteUser,
    sendAccessOTP,
    verifyAccessOTP,
    viewFile
};
