import React, { useState, useEffect, useContext } from 'react';
import api from '../api/axios';
import { AuthContext } from '../context/AuthContext';
import ShareModal from './ShareModal';

const Dashboard = () => {
    const [files, setFiles] = useState([]);
    const [sharedFiles, setSharedFiles] = useState([]); // New State
    const [uploading, setUploading] = useState(false);
    const [isShareModalOpen, setIsShareModalOpen] = useState(false);
    const [selectedFile, setSelectedFile] = useState(null);
    const { user, logout } = useContext(AuthContext);

    const fetchFiles = async () => {
        try {
            const res = await api.get('/files');
            setFiles(res.data);
        } catch (error) {
            console.error(error);
        }
    };

    const fetchSharedFiles = async () => {
        try {
            const res = await api.get('/files/shared-with-me');
            setSharedFiles(res.data);
        } catch (error) {
            console.error("Failed to fetch shared files", error);
        }
    };

    useEffect(() => {
        fetchFiles();
        fetchSharedFiles();
    }, []);

    const handleUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const formData = new FormData();
        formData.append('file', file);

        setUploading(true);
        try {
            await api.post('/files/upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            fetchFiles();
        } catch (error) {
            console.error(error);
            alert('Upload failed');
        }
        setUploading(false);
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Delete this file?')) return;
        try {
            await api.delete(`/files/${id}`);
            setFiles(files.filter(f => f._id !== id));
        } catch (error) {
            console.error(error);
        }
    };

    const handleShare = async (file) => {
        try {
            // Ensure token exists before opening modal
            const res = await api.put(`/files/share/${file._id}`);
            const updatedFile = { ...file, shareToken: res.data.shareToken, isPublic: res.data.isPublic };

            // Update local state to reflect the new token without full refetch
            setFiles(files.map(f => f._id === file._id ? updatedFile : f));

            setSelectedFile(updatedFile);
            setIsShareModalOpen(true);
        } catch (error) {
            console.error("Failed to init share", error);
            alert("Could not load share settings");
        }
    };

    const handleDownload = async (file) => {
        try {
            const response = await api.get(`/files/download/${file._id}`, { responseType: 'blob' });
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', file.originalName);
            document.body.appendChild(link);
            link.click();
            link.parentNode.removeChild(link);
        } catch (error) {
            console.error("Download fail", error);
        }
    };



    const handleFileUpdate = (updatedFile) => {
        setFiles(prev => prev.map(f => f._id === updatedFile._id ? updatedFile : f));
        if (selectedFile && selectedFile._id === updatedFile._id) {
            setSelectedFile(updatedFile);
        }
    };

    return (
        <div className="min-h-screen bg-gray-900 text-white font-sans">
            <nav className="bg-gray-800 shadow-md p-4 flex justify-between items-center border-b border-gray-700">
                <h1 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-green-400">DriveLite</h1>
                <div className="flex items-center gap-4">
                    <span className="text-gray-300">Welcome, {user && user.username}</span>
                    <button onClick={logout} className="px-4 py-2 bg-red-600 rounded-lg hover:bg-red-700 transition">Logout</button>
                </div>
            </nav>



            <main className="container mx-auto p-8">



                <div className="flex justify-between items-center mb-8">
                    <h2 className="text-3xl font-bold">My Files</h2>
                    <label className="cursor-pointer px-6 py-3 bg-blue-600 rounded-lg hover:bg-blue-700 transition shadow-lg flex items-center gap-2">
                        <span>{uploading ? 'Uploading...' : 'Upload File'}</span>
                        <input type="file" className="hidden" onChange={handleUpload} disabled={uploading} />
                    </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {files.map(file => (
                        <div key={file._id} className="bg-gray-800 p-6 rounded-xl border border-gray-700 shadow-lg hover:shadow-2xl transition duration-300">
                            <div className="flex items-center justify-between mb-4">
                                <div className="text-4xl text-blue-400">📄</div>
                                <div className="text-gray-400 text-sm">{(file.size / 1024).toFixed(1)} KB</div>
                            </div>
                            <h3 className="text-xl font-semibold mb-2 truncate" title={file.originalName}>{file.originalName}</h3>
                            <div className="flex justify-between items-center mt-4">
                                <div className="space-x-2">
                                    <button onClick={() => handleDownload(file)} className="text-green-400 hover:text-green-300">Download</button>
                                </div>
                                <div className="space-x-3">
                                    <button onClick={() => handleShare(file)} className="text-blue-400 hover:text-blue-300">Share</button>
                                    <button onClick={() => handleDelete(file._id)} className="text-red-400 hover:text-red-300">Delete</button>
                                </div>
                            </div>
                            {/* Show Access Status Badge */}
                            <div className="mt-4 pt-4 border-t border-gray-700 text-xs text-gray-500 flex justify-between">
                                <span>{file.isPublic ? '🌐 Public' : '🔒 Restricted'}</span>
                                <span>{file.allowedUsers?.length || 0} users allowed</span>
                            </div>
                        </div>
                    ))}
                    {files.length === 0 && (
                        <div className="col-span-full text-center text-gray-500 py-12">
                            No files uploaded yet. Start by uploading a file!
                        </div>
                    )}
                </div>

                {/* Shared With Me Section */}
                <div className="mt-16">
                    <h2 className="text-3xl font-bold mb-8 text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-pink-400">Shared With Me</h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {sharedFiles.map(file => (
                            <a
                                key={file._id}
                                href={`/shared/${file.shareToken}`}
                                target="_blank"
                                rel="noreferrer"
                                className="bg-gray-800 p-6 rounded-xl border border-gray-700 shadow-lg hover:shadow-2xl hover:border-purple-500 transition duration-300 block group"
                            >
                                <div className="flex items-center justify-between mb-4">
                                    <div className="text-4xl">📬</div>
                                    <div className="text-gray-400 text-sm">{(file.size / 1024).toFixed(1)} KB</div>
                                </div>
                                <h3 className="text-xl font-semibold mb-2 truncate group-hover:text-purple-400 transition" title={file.originalName}>{file.originalName}</h3>
                                <p className="text-sm text-gray-400 mt-2">Owner: <span className="text-white">{file.user?.email}</span></p>
                                <div className="mt-4 pt-4 border-t border-gray-700 text-xs text-green-400 flex items-center gap-2">
                                    <span>Open File</span>
                                    <span>↗</span>
                                </div>
                            </a>
                        ))}
                        {sharedFiles.length === 0 && (
                            <div className="col-span-full text-center text-gray-500 py-12 bg-gray-800/50 rounded-xl border border-dashed border-gray-700">
                                No files have been shared with you yet.
                            </div>
                        )}
                    </div>
                </div>
            </main>

            <ShareModal
                file={selectedFile}
                isOpen={isShareModalOpen}
                onClose={() => setIsShareModalOpen(false)}
                onUpdate={handleFileUpdate}
            />
        </div>
    );
};

export default Dashboard;
