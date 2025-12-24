import { useRef, useEffect, useState } from 'react';
import { createPreviewCanvas } from '../utils/videoGenerator';

export default function VideoPreview({ transcription, audioFile }) {
    const containerRef = useRef(null);
    const canvasRef = useRef(null);
    const audioRef = useRef(null);
    const animationRef = useRef(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const previewRef = useRef(null);

    useEffect(() => {
        if (!transcription || !audioFile) return;

        // Create audio URL
        const audioUrl = URL.createObjectURL(audioFile);
        if (audioRef.current) {
            audioRef.current.src = audioUrl;
        }

        return () => URL.revokeObjectURL(audioUrl);
    }, [audioFile]);

    useEffect(() => {
        if (!transcription || !audioFile) return;

        // Initialize preview canvas
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        audioFile.arrayBuffer().then(buffer => {
            audioContext.decodeAudioData(buffer).then(audioBuffer => {
                setDuration(audioBuffer.duration);
                previewRef.current = createPreviewCanvas(transcription, audioBuffer.duration);
                if (containerRef.current && previewRef.current) {
                    containerRef.current.innerHTML = '';
                    containerRef.current.appendChild(previewRef.current.canvas);
                    previewRef.current.render(0);
                }
            });
        });
    }, [transcription, audioFile]);

    const updatePreview = () => {
        if (audioRef.current && previewRef.current) {
            const time = audioRef.current.currentTime;
            setCurrentTime(time);
            previewRef.current.render(time);

            if (isPlaying && !audioRef.current.paused) {
                animationRef.current = requestAnimationFrame(updatePreview);
            }
        }
    };

    const togglePlay = () => {
        if (!audioRef.current) return;

        if (isPlaying) {
            audioRef.current.pause();
            if (animationRef.current) {
                cancelAnimationFrame(animationRef.current);
            }
        } else {
            audioRef.current.play();
            animationRef.current = requestAnimationFrame(updatePreview);
        }
        setIsPlaying(!isPlaying);
    };

    const handleAudioEnd = () => {
        setIsPlaying(false);
        if (animationRef.current) {
            cancelAnimationFrame(animationRef.current);
        }
    };

    const formatTime = (time) => {
        const mins = Math.floor(time / 60);
        const secs = Math.floor(time % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    return (
        <div className="video-preview">
            <div className="preview-canvas" ref={containerRef} />

            <audio
                ref={audioRef}
                onEnded={handleAudioEnd}
                onTimeUpdate={() => {
                    if (previewRef.current && audioRef.current) {
                        previewRef.current.render(audioRef.current.currentTime);
                        setCurrentTime(audioRef.current.currentTime);
                    }
                }}
            />

            <div className="preview-controls">
                <button className="play-button" onClick={togglePlay}>
                    {isPlaying ? (
                        <svg viewBox="0 0 24 24" fill="currentColor">
                            <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" />
                        </svg>
                    ) : (
                        <svg viewBox="0 0 24 24" fill="currentColor">
                            <path d="M8 5v14l11-7z" />
                        </svg>
                    )}
                </button>

                <div className="time-display">
                    <span>{formatTime(currentTime)}</span>
                    <span className="time-separator">/</span>
                    <span>{formatTime(duration)}</span>
                </div>
            </div>
        </div>
    );
}
