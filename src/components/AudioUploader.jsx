import { useState, useRef } from 'react';

export default function AudioUploader({ onAudioLoaded, disabled }) {
    const [dragActive, setDragActive] = useState(false);
    const [fileName, setFileName] = useState('');
    const inputRef = useRef(null);

    const handleFile = (file) => {
        if (file && file.type.startsWith('audio/')) {
            setFileName(file.name);
            onAudioLoaded(file);
        }
    };

    const handleDrag = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === 'dragenter' || e.type === 'dragover') {
            setDragActive(true);
        } else if (e.type === 'dragleave') {
            setDragActive(false);
        }
    };

    const handleDrop = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(false);
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            handleFile(e.dataTransfer.files[0]);
        }
    };

    const handleChange = (e) => {
        e.preventDefault();
        if (e.target.files && e.target.files[0]) {
            handleFile(e.target.files[0]);
        }
    };

    return (
        <div
            className={`audio-uploader ${dragActive ? 'drag-active' : ''} ${fileName ? 'has-file' : ''} ${disabled ? 'disabled' : ''}`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => !disabled && inputRef.current?.click()}
        >
            <input
                ref={inputRef}
                type="file"
                accept="audio/*"
                onChange={handleChange}
                disabled={disabled}
            />

            <div className="upload-icon">
                {fileName ? (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                ) : (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                    </svg>
                )}
            </div>

            <div className="upload-text">
                {fileName ? (
                    <>
                        <span className="file-name">{fileName}</span>
                        <span className="file-hint">Click to change</span>
                    </>
                ) : (
                    <>
                        <span className="upload-title">Drop your voice recording here</span>
                        <span className="upload-hint">or click to browse • MP3, WAV, M4A</span>
                    </>
                )}
            </div>
        </div>
    );
}
