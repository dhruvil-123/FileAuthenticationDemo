import React, { useState, useEffect } from 'react';
import api from '../api/axios';

const ShareModal = ({ file, isOpen, onClose, onUpdate }) => {
    const [email, setEmail] = useState('');
    const [isPublic, setIsPublic] = useState(file?.isPublic || false);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (file) {
            setIsPublic(file.isPublic);
        }
    }, [file]);

    const handleInvite = async () => {
        if (!email) return;
        setLoading(true);
        try {
            const res = await api.post(`/files/invite/${file._id}`, { email });
            alert(res.data.message);
            if (res.data.file && onUpdate) {
                onUpdate(res.data.file);
            }
            setEmail('');
        } catch (error) {
            alert(error.response?.data?.message || 'Invite failed');
        }
        setLoading(false);
    };

    const handleAccessChange = async (e) => {
        const publicStatus = e.target.value === 'public';
        setIsPublic(publicStatus);
        try {
            await api.put(`/files/share/${file._id}`, { isPublic: publicStatus });
        } catch (error) {
            console.error('Failed to update access', error);
            setIsPublic(!publicStatus); // Revert on failure
        }
    };

    const copyLink = () => {
        const link = `${window.location.origin}/shared/${file.shareToken}`;
        navigator.clipboard.writeText(link);
        alert('Link copied to clipboard');
    };

    if (!isOpen || !file) return null;

    return (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
            <div className="bg-white text-gray-900 w-full max-w-md rounded-2xl shadow-2xl p-6 font-sans">
                {/* Header */}
                <div className="flex justify-between items-start mb-6">
                    <h2 className="text-xl font-medium truncate pr-4">Share "{file.originalName}"</h2>
                    <div className="flex gap-2">
                        <button className="text-gray-500 hover:bg-gray-100 p-2 rounded-full hidden">⚙️</button>
                        <button className="text-gray-500 hover:bg-gray-100 p-2 rounded-full hidden">❓</button>
                    </div>
                </div>

                {/* Add People */}
                <div className="mb-6">
                    <div className="relative">
                        <input
                            type="email"
                            placeholder="Add people, groups, and calendar events"
                            className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleInvite()}
                        />
                        {email && (
                            <button
                                onClick={handleInvite}
                                disabled={loading}
                                className="absolute right-2 top-2 px-4 py-1 bg-blue-600 text-white rounded text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
                            >
                                {loading ? 'Sending...' : 'Send'}
                            </button>
                        )}
                    </div>
                </div>

                {/* People with access */}
                <div className="mb-6">
                    <h3 className="text-sm font-medium text-gray-700 mb-2">People with access</h3>
                    <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-purple-600 text-white flex items-center justify-center text-sm font-bold">
                                You
                            </div>
                            <div>
                                <p className="text-sm font-medium text-gray-900">You (Owner)</p>
                                <p className="text-xs text-gray-500">prince@example.com</p>
                            </div>
                        </div>
                        <span className="text-xs text-gray-500">Owner</span>
                    </div>
                    {/* Placeholder for allowed users list - We need to populate this from props if available */}
                    {/* Allowed Users List */}
                    {file.allowedUsers && file.allowedUsers.map((u, idx) => (
                        <div key={idx} className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center text-sm font-bold">
                                    {(u.username?.[0] || u.email?.[0] || '?').toUpperCase()}
                                </div>
                                <div>
                                    <p className="text-sm font-medium text-gray-900">{u.username || 'User'}</p>
                                    <p className="text-xs text-gray-500">{u.email}</p>
                                </div>
                            </div>
                            <span className="text-xs text-gray-500">Viewer</span>
                        </div>
                    ))}

                    {/* Allowed Guest Emails */}
                    {file.allowedEmails && file.allowedEmails.map((email, idx) => (
                        <div key={`email-${idx}`} className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-full bg-teal-600 text-white flex items-center justify-center text-sm font-bold">
                                    {email[0].toUpperCase()}
                                </div>
                                <div>
                                    <p className="text-sm font-medium text-gray-900">{email}</p>
                                    <p className="text-xs text-gray-500">Guest (OTP Access)</p>
                                </div>
                            </div>
                            <span className="text-xs text-gray-500">Viewer</span>
                        </div>
                    ))}
                </div>

                {/* General Access */}
                <div className="mb-6">
                    <h3 className="text-sm font-medium text-gray-700 mb-2">General access</h3>
                    <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center ${isPublic ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-500'}`}>
                            {isPublic ? '🌐' : '🔒'}
                        </div>
                        <div className="flex-1">
                            <select
                                value={isPublic ? 'public' : 'restricted'}
                                onChange={handleAccessChange}
                                className="block w-full text-sm font-medium text-gray-700 bg-transparent border-none focus:ring-0 p-0 cursor-pointer"
                            >
                                <option value="restricted">Restricted</option>
                                <option value="public">Anyone with the link</option>
                            </select>
                            <p className="text-xs text-gray-500 mt-1">
                                {isPublic
                                    ? 'Anyone on the Internet with the link can view'
                                    : 'Only people with access can open with the link'
                                }
                            </p>
                        </div>
                        <div className="text-sm font-medium text-gray-600">
                            Viewer
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="flex justify-between items-center mt-8 pt-2">
                    <button
                        onClick={copyLink}
                        className="px-5 py-2 border border-gray-300 rounded-full text-blue-600 font-bold text-sm hover:bg-blue-50 flex items-center gap-2"
                    >
                        🔗 Copy link
                    </button>
                    <button
                        onClick={onClose}
                        className="px-6 py-2 bg-blue-600 text-white rounded-full font-bold text-sm hover:bg-blue-700"
                    >
                        Done
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ShareModal;
