import React, { useState, useEffect, useContext } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { AuthContext } from '../context/AuthContext';

const SharedView = () => {
    const { token } = useParams();
    const navigate = useNavigate();
    const { user, loading: authLoading } = useContext(AuthContext);
    const [file, setFile] = useState(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    const [accessDenied, setAccessDenied] = useState(false);
    const [requestInfo, setRequestInfo] = useState(null);
    const [requestSent, setRequestSent] = useState(false);
    const [previewUrl, setPreviewUrl] = useState(null);

    // OTP State
    const [guestEmail, setGuestEmail] = useState('');
    const [otp, setOtp] = useState('');
    const [otpSent, setOtpSent] = useState(false);

    const handleSendOTP = async () => {
        const email = user ? user.email : guestEmail;
        if (!email) return alert('Please enter your email');
        try {
            await api.post(`/files/send-otp/${requestInfo.fileId}`, { email });
            setOtpSent(true);
            alert(`Verification code sent to the owner! Ask them for it.`);
        } catch (err) {
            alert(err.response?.data?.message || 'Failed to send OTP');
        }
    };

    const handleVerifyOTP = async () => {
        const email = user ? user.email : guestEmail;
        if (!otp) return alert('Please enter the code');
        try {
            const res = await api.post(`/files/verify-otp/${requestInfo.fileId}`, { email, otp });
            // On success, reload page or refetch with token
            // Refetching with guestToken query param
            navigate(`/shared/${token}?guestToken=${res.data.token}`, { replace: true });
        } catch (err) {
            alert(err.response?.data?.message || 'Verification failed');
        }
    };

    const [searchParams] = useSearchParams();
    const guestToken = searchParams.get('guestToken');

    // Redirect logic removed to allow Guest Access
    /*
    useEffect(() => {
        if (!authLoading && !user) {
             navigate(...)
        }
    }, ...);
    */

    useEffect(() => {
        if (authLoading) return; // Wait for auth check to complete (even if user is null)

        const fetchFileInfo = async () => {
            setLoading(true);
            setAccessDenied(false);
            setError('');
            try {
                // 1. Get Metadata
                const res = await api.get(`/files/shared/${token}`, {
                    params: { guestToken }
                });
                setFile(res.data);

                // 2. If allowed, fetch Content (Blob)
                if (res.data) {
                    try {
                        const blobRes = await api.get(`/files/view/${token}`, {
                            responseType: 'blob',
                            params: { guestToken }
                        });
                        const url = window.URL.createObjectURL(new Blob([blobRes.data], { type: res.data.mimetype }));
                        setPreviewUrl(url);
                    } catch (blobErr) {
                        console.error('Failed to load preview', blobErr);
                    }
                }

            } catch (err) {
                if (err.response && err.response.status === 403) {
                    setAccessDenied(true);
                    setRequestInfo(err.response.data); // Contains fileId, ownerId, filename
                } else {
                    setError('File not found or link expired');
                }
            } finally {
                setLoading(false);
            }
        };
        fetchFileInfo();

        // Cleanup object URL
        return () => {
            if (previewUrl) window.URL.revokeObjectURL(previewUrl);
        }
    }, [token, user, authLoading, guestToken]); // Added authLoading to dependencies to trigger when it changes

    if (authLoading) return <div className="text-white text-center mt-20">Verifying session...</div>;
    // if (!user) ... Check removed for Guest Access
    if (loading) return <div className="text-white text-center mt-20">Fetching file...</div>;

    // Access Denied UI
    if (accessDenied && requestInfo) {
        return (
            <div className="min-h-screen bg-gray-900 flex items-center justify-center text-white p-4">
                <div className="bg-gray-800 p-10 rounded-2xl shadow-2xl max-w-lg w-full border border-gray-700 text-center">
                    <div className="text-6xl mb-6">🔒</div>
                    <h2 className="text-3xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-red-400 to-orange-400">Access Restricted</h2>
                    <p className="text-gray-300 mb-6">You need permission to view <strong>{requestInfo.filename}</strong>.</p>

                    {/* OTP Flow */}
                    {/* OTP Flow */}
                    {!user ? (
                        // NOT LOGGED IN -> Show Login Button
                        <div className="space-y-4 max-w-xs mx-auto text-center">
                            <p className="text-gray-300">You must be logged in to view this file.</p>
                            <button
                                onClick={() => navigate(`/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`)}
                                className="w-full py-3 bg-blue-600 hover:bg-blue-700 rounded-xl font-bold transition"
                            >
                                Login to Access
                            </button>
                        </div>
                    ) : (
                        // LOGGED IN
                        (requestInfo && requestInfo.isAllowedUser) ? (
                            // ALLOWED USER -> Show OTP Flow
                            !otpSent ? (
                                <div className="space-y-4 max-w-xs mx-auto">
                                    <div className="bg-blue-900/20 p-3 rounded border border-blue-800/50 mb-2">
                                        <p className="text-sm text-blue-200">Verifying as <span className="font-bold text-white">{user.email}</span></p>
                                    </div>
                                    <button
                                        onClick={handleSendOTP}
                                        className="w-full py-3 bg-blue-600 hover:bg-blue-700 rounded-xl font-bold transition"
                                    >
                                        Send Verification Code
                                    </button>
                                    <p className="text-xs text-gray-400 mt-2">A code will be sent to the file owner.</p>
                                </div>
                            ) : (
                                <div className="space-y-4 max-w-xs mx-auto">
                                    <div className="bg-blue-900/30 p-3 rounded border border-blue-800 text-sm text-blue-200 mb-4">
                                        Verification code sent to the owner. Please ask them for the code.
                                    </div>
                                    <input
                                        type="text"
                                        placeholder="Enter 6-digit Code"
                                        className="w-full p-3 bg-gray-700 rounded border border-gray-600 focus:outline-none focus:border-blue-500 text-center tracking-widest text-xl"
                                        value={otp}
                                        onChange={e => setOtp(e.target.value)}
                                    />
                                    <button
                                        onClick={handleVerifyOTP}
                                        className="w-full py-3 bg-green-600 hover:bg-green-700 rounded-xl font-bold transition"
                                    >
                                        Verify & View
                                    </button>
                                </div>
                            )
                        ) : (
                            // NOT ALLOWED -> Show Hard Block
                            <div className="space-y-4 max-w-xs mx-auto text-center">
                                <div className="bg-red-900/30 p-4 rounded border border-red-800 text-red-200">
                                    <p className="font-bold mb-2">Private File</p>
                                    <p className="text-sm">Logged in as: <span className="text-white">{user.email}</span></p>
                                    <p className="text-sm mt-2">You do not have permission to view this file.</p>
                                    <p className="text-xs mt-1 opacity-70">Ask the owner to share it with you.</p>
                                </div>
                            </div>
                        )
                    )}
                </div>
            </div>
        );
    }

    if (error) return (
        <div className="min-h-screen bg-gray-900 flex items-center justify-center text-white">
            <div className="bg-red-900/50 p-8 rounded-xl border border-red-700 text-center">
                <h2 className="text-2xl font-bold mb-2">Error</h2>
                <p>{error}</p>
            </div>
        </div>
    );

    // View UI
    const isImage = file.mimetype.startsWith('image/');
    const isPdf = file.mimetype === 'application/pdf';

    return (
        <div className="min-h-screen bg-gray-900 flex flex-col items-center text-white p-4">
            <div className="bg-gray-800 p-6 rounded-2xl shadow-2xl max-w-4xl w-full border border-gray-700 mb-6 flex justify-between items-center">
                <div>
                    <h2 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-green-400">{file.originalName}</h2>
                    <p className="text-gray-400 text-sm">{(file.size / 1024).toFixed(1)} KB</p>
                </div>
                <div className="text-xs text-gray-500 bg-gray-900 px-3 py-1 rounded-full border border-gray-700">
                    View Only
                </div>
            </div>

            <div className="w-full max-w-5xl bg-black/50 rounded-xl overflow-hidden border border-gray-700 flex justify-center items-center min-h-[400px]">
                {previewUrl ? (
                    isImage ? (
                        <img src={previewUrl} alt="Preview" className="max-w-full max-h-[80vh] object-contain" />
                    ) : isPdf ? (
                        <iframe src={previewUrl} className="w-full h-[80vh]" title="Preview"></iframe>
                    ) : (
                        <div className="text-center p-10">
                            <div className="text-4xl mb-4">📄</div>
                            <p className="text-xl">Preview not available for this file type.</p>
                            <p className="text-gray-400 text-sm mt-2">Downloading is disabled by the owner.</p>
                        </div>
                    )
                ) : (
                    <div className="text-center p-10">
                        <p className="text-xl">Loading Preview...</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default SharedView;
