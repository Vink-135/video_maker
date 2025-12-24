import { useState } from 'react';
import AudioUploader from './components/AudioUploader';
import ProgressBar from './components/ProgressBar';
import VideoPreview from './components/VideoPreview';
import { transcribeWithBackend } from './utils/backendTranscription';
import { createManualTranscription } from './utils/transcription';
import { generateVideo } from './utils/videoGenerator';
import './App.css';

function App() {
  const [audioFile, setAudioFile] = useState(null);
  const [transcription, setTranscription] = useState(null);
  const [videoBlob, setVideoBlob] = useState(null);

  // New Feature States
  const [hookVideo, setHookVideo] = useState(null);
  const [titleText, setTitleText] = useState('');
  const [images, setImages] = useState([]); // Array of { wordIndex, file }

  const [step, setStep] = useState('upload'); // upload, transcribing, preview, generating, done
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');

  // Manual transcription input
  const [showManualInput, setShowManualInput] = useState(false);
  const [manualText, setManualText] = useState('');

  // Download format
  const [downloadFormat, setDownloadFormat] = useState('webm');
  const [isConverting, setIsConverting] = useState(false);

  const handleAudioLoaded = (file) => {
    setAudioFile(file);
    setTranscription(null);
    setVideoBlob(null);
    setStep('upload');
    setShowManualInput(false);
    setManualText('');
  };

  const handleHookVideoUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      setHookVideo(file);
    }
  };

  const handleTranscriptEdit = (newText, index) => {
    const newChunks = [...transcription.chunks];
    newChunks[index] = { ...newChunks[index], text: newText };
    setTranscription({ ...transcription, chunks: newChunks, text: newChunks.map(c => c.text).join(' ') });
  };

  const handleAddImage = (file, wordIndex) => {
    setImages([...images, { file, wordIndex }]);
  };

  const handleManualTranscribe = () => {
    if (!manualText.trim()) {
      alert('Please enter some text to use as transcription');
      return;
    }

    const result = createManualTranscription(manualText.trim());
    setTranscription(result);
    setStep('preview');
    setShowManualInput(false);
  };

  const handleTranscribe = async () => {
    if (!audioFile) return;

    setStep('transcribing');
    setProgress(0);
    setProgressLabel('Connecting to Whisper server...');

    try {
      const result = await transcribeWithBackend(audioFile, (p) => {
        setProgress(p);
        if (p < 10) {
          setProgressLabel('🔗 Connecting to Whisper server...');
        } else if (p < 30) {
          setProgressLabel('📤 Uploading audio...');
        } else if (p < 80) {
          setProgressLabel('🎤 Transcribing with Whisper (small model)...');
        } else {
          setProgressLabel('✨ Finalizing...');
        }
      });

      setProgressLabel('Transcription complete!');
      setProgress(100);
      setTranscription(result);
      setStep('preview');
    } catch (error) {
      console.error('Transcription error:', error);
      alert('Error during transcription: ' + error.message + '\n\nMake sure the backend server is running!');
      setStep('upload');
    }
  };

  const handleGenerateVideo = async () => {
    if (!transcription || !audioFile) return;

    setStep('generating');
    setProgress(0);
    setProgressLabel('🎬 Rendering video...');

    try {
      const blob = await generateVideo(
        transcription,
        audioFile,
        hookVideo,
        titleText,
        images,
        (p) => {
          // Progress callback
        },
        (p) => {
          setProgress(p);
          setProgressLabel(`🎬 Rendering frames: ${p}%`);
        }
      );

      setVideoBlob(blob);
      setStep('done');
    } catch (error) {
      console.error('Video generation error:', error);
      alert('Error generating video: ' + error.message);
      setStep('preview');
    }
  };

  const handleDownload = async () => {
    if (!videoBlob) return;

    if (downloadFormat === 'webm') {
      // Direct download WebM
      const url = URL.createObjectURL(videoBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `video_${Date.now()}.webm`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } else {
      // Convert to other format using backend
      setIsConverting(true);
      try {
        const formData = new FormData();
        formData.append('video', videoBlob, 'video.webm');
        formData.append('format', downloadFormat);

        const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5001'}/convert`, {
          method: 'POST',
          body: formData
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.error || 'Conversion failed');
        }

        const convertedBlob = await response.blob();
        const url = URL.createObjectURL(convertedBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `video_${Date.now()}.${downloadFormat}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      } catch (error) {
        alert('Conversion failed: ' + error.message + '\n\nMake sure FFmpeg is installed: brew install ffmpeg');
      } finally {
        setIsConverting(false);
      }
    }
  };

  const handleReset = () => {
    setAudioFile(null);
    setTranscription(null);
    setVideoBlob(null);
    setHookVideo(null);
    setTitleText('');
    setImages([]);
    setStep('upload');
    setProgress(0);
  };

  return (
    <div className="app">
      <div className="app-container">
        <header className="app-header">
          <div className="logo">
            <div className="logo-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="23 7 16 12 23 17 23 7" />
                <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
              </svg>
            </div>
            <h1>Voice to Video</h1>
          </div>
          <p className="tagline">Transform your voice recordings into stunning 9:16 videos</p>
        </header>

        <main className="app-main">
          {/* Step 1: Upload */}
          <section className={`step-section ${step === 'upload' ? 'active' : ''}`}>
            <div className="step-header">
              <span className="step-number">1</span>
              <h2>Upload Your Recording</h2>
            </div>
            <AudioUploader
              onAudioLoaded={handleAudioLoaded}
              disabled={step !== 'upload' && step !== 'preview'}
            />
            {/* Hook Video & Title Inputs */}
            <div className="extra-inputs">
              <div className="input-group">
                <label>Hook Video (8s start)</label>
                <input
                  type="file"
                  accept="video/*"
                  onChange={handleHookVideoUpload}
                  className="file-input"
                />
                {hookVideo && <span className="file-name">{hookVideo.name}</span>}
              </div>
              <div className="input-group">
                <label>Title Text (2s transition)</label>
                <input
                  type="text"
                  value={titleText}
                  onChange={(e) => setTitleText(e.target.value)}
                  placeholder="Enter video title..."
                  className="text-input"
                />
              </div>
            </div>

            {audioFile && step === 'upload' && (
              <button className="primary-button" onClick={handleTranscribe}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                  <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                  <line x1="12" x2="12" y1="19" y2="22" />
                </svg>
                Transcribe Audio
              </button>
            )}
          </section>

          {/* Step 2: Transcribing */}
          {step === 'transcribing' && (
            <section className="step-section active processing">
              <div className="step-header">
                <span className="step-number">2</span>
                <h2>Transcribing</h2>
              </div>
              <ProgressBar
                progress={progress}
                label={progressLabel}
                sublabel={progress < 30 ? "~40MB model download (cached after first use)" : "This may take a moment..."}
              />
            </section>
          )}

          {/* Step 3: Preview */}
          {(step === 'preview' || step === 'generating' || step === 'done') && transcription && (
            <section className={`step-section ${step === 'preview' ? 'active' : ''}`}>
              <div className="step-header">
                <span className="step-number">2</span>
                <h2>Preview</h2>
              </div>

              <div className="transcription-preview">
                <h3>Transcription & Editing</h3>
                <div className="transcription-editor">
                  {transcription.chunks.map((chunk, index) => (
                    <span key={index} className="word-chunk">
                      <span
                        contentEditable
                        suppressContentEditableWarning
                        onBlur={(e) => handleTranscriptEdit(e.target.innerText, index)}
                        className="editable-word"
                      >
                        {chunk.text}
                      </span>
                      <label className="image-upload-label" title="Add Image here">
                        🖼️
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            if (e.target.files[0]) handleAddImage(e.target.files[0], index);
                          }}
                          style={{ display: 'none' }}
                        />
                      </label>
                      {images.some(img => img.wordIndex === index) && <span className="image-marker">📸</span>}
                    </span>
                  ))}
                </div>
              </div>

              <VideoPreview
                transcription={transcription}
                audioFile={audioFile}
                hookVideo={hookVideo}
                titleText={titleText}
                images={images}
              />

              {step === 'preview' && (
                <button className="primary-button" onClick={handleGenerateVideo}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polygon points="23 7 16 12 23 17 23 7" />
                    <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                  </svg>
                  Generate Video
                </button>
              )}
            </section>
          )}

          {/* Step 4: Generating */}
          {step === 'generating' && (
            <section className="step-section active processing">
              <div className="step-header">
                <span className="step-number">3</span>
                <h2>Generating Video</h2>
              </div>
              <ProgressBar
                progress={progress}
                label={progressLabel}
                sublabel="Creating your 9:16 video..."
              />
            </section>
          )}

          {/* Step 5: Done */}
          {step === 'done' && videoBlob && (
            <section className="step-section active done">
              <div className="step-header">
                <span className="step-number">✓</span>
                <h2>Your Video is Ready!</h2>
              </div>

              <div className="video-result">
                <video
                  src={URL.createObjectURL(videoBlob)}
                  controls
                  className="result-video"
                />
              </div>

              <div className="format-selector">
                <label htmlFor="format">Format:</label>
                <select
                  id="format"
                  value={downloadFormat}
                  onChange={(e) => setDownloadFormat(e.target.value)}
                  disabled={isConverting}
                >
                  <option value="webm">WebM (Original)</option>
                  <option value="mp4">MP4 (Universal)</option>
                  <option value="mov">MOV (Apple)</option>
                  <option value="gif">GIF (Animated)</option>
                </select>
              </div>

              <div className="action-buttons">
                <button
                  className="primary-button"
                  onClick={handleDownload}
                  disabled={isConverting}
                >
                  {isConverting ? (
                    <>
                      <span className="spinner"></span>
                      Converting...
                    </>
                  ) : (
                    <>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                        <polyline points="7 10 12 15 17 10" />
                        <line x1="12" x2="12" y1="15" y2="3" />
                      </svg>
                      Download {downloadFormat.toUpperCase()}
                    </>
                  )}
                </button>
                <button className="secondary-button" onClick={handleReset}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
                    <path d="M21 3v5h-5" />
                    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
                    <path d="M8 16H3v5" />
                  </svg>
                  Start Over
                </button>
              </div>
            </section>
          )}
        </main>

        <footer className="app-footer">
          <p>100% Free • No API Keys • Runs in Your Browser</p>
        </footer>
      </div>
    </div>
  );
}

export default App;
