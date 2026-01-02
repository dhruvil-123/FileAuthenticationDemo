const mongoose = require('mongoose');

const fileSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    filename: {
        type: String,
        required: true
    },
    originalName: {
        type: String,
        required: true
    },
    path: {
        type: String,
        required: true
    },
    size: {
        type: Number,
        required: true
    },
    mimetype: {
        type: String,
        required: true
    },
    shareToken: {
        type: String,
        default: null
    },
    isPublic: {
        type: Boolean,
        default: false
    },
    allowedUsers: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }],
    allowedEmails: [{
        type: String // For non-registered users
    }],
    accessRequests: [{
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
        },
        email: String, // For display purposes
        status: {
            type: String,
            enum: ['pending', 'approved', 'rejected'],
            default: 'pending'
        },
        requestedAt: {
            type: Date,
            default: Date.now
        }
    }],
    verifiedUsers: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }],
    guestRequests: [{
        email: String,
        otp: String,
        expiresAt: Date,
        token: String // Temporary access token after verification
    }]
}, { timestamps: true });

module.exports = mongoose.model('File', fileSchema);
