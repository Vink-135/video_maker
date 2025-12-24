// Video generator using Canvas + MediaRecorder

export async function generateVideo(transcription, audioFile, hookVideoFile, titleText, images, onProgress, onFrameProgress) {
    const width = 540;
    const height = 960;
    const fps = 30;

    // Sequence Timings
    const HOOK_DURATION = 8;
    const TITLE_DURATION = 2;
    const INTRO_DURATION = HOOK_DURATION + TITLE_DURATION;

    // Parse transcription chunks
    const chunks = transcription.chunks || [];

    // Get audio duration
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const arrayBuffer = await audioFile.arrayBuffer();
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
    const audioDuration = audioBuffer.duration;
    const totalDuration = INTRO_DURATION + audioDuration;

    // Load Hook Video if exists
    let hookVideoElement = null;
    let hookAudioSource = null;

    if (hookVideoFile) {
        hookVideoElement = document.createElement('video');
        hookVideoElement.src = URL.createObjectURL(hookVideoFile);
        hookVideoElement.muted = false; // Enable audio
        hookVideoElement.crossOrigin = "anonymous";
        // Pre-load metadata
        await new Promise((resolve) => {
            hookVideoElement.onloadedmetadata = resolve;
        });
    }

    // Load User Images
    const loadedImages = new Map();
    if (images && images.length > 0) {
        for (const img of images) {
            const imgBitmap = await createImageBitmap(img.file);
            loadedImages.set(img.wordIndex, imgBitmap);
        }
    }

    // Create canvas
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Optimize for quality
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Create video stream from canvas
    const stream = canvas.captureStream(fps);

    // Audio Setup
    const audioUrl = URL.createObjectURL(audioFile);
    const mainAudioElement = new Audio(audioUrl);

    // Mix Audio
    const dest = audioContext.createMediaStreamDestination();

    // 1. Connect Main Audio
    const mainSource = audioContext.createMediaElementSource(mainAudioElement);
    mainSource.connect(dest);
    mainSource.connect(audioContext.destination); // For monitoring

    // 2. Connect Hook Audio (if exists)
    if (hookVideoElement) {
        // Note: Creating MediaElementSource from a video element captures its audio
        try {
            hookAudioSource = audioContext.createMediaElementSource(hookVideoElement);
            hookAudioSource.connect(dest);
            hookAudioSource.connect(audioContext.destination);
        } catch (e) {
            console.warn("Could not create audio source from hook video (maybe silent?)", e);
        }
    }

    // Combine streams
    const combinedStream = new MediaStream([
        ...stream.getVideoTracks(),
        ...dest.stream.getAudioTracks()
    ]);

    const mediaRecorder = new MediaRecorder(combinedStream, {
        mimeType: 'video/webm;codecs=vp9',
        videoBitsPerSecond: 8000000 // Increased bitrate for clarity
    });

    const recordedChunks = [];
    mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunks.push(e.data);
    };

    return new Promise((resolve, reject) => {
        let startTime = null;
        let animationFrame = null;
        let audioStarted = false;
        let hookPlayed = false;

        const animate = (timestamp) => {
            if (!startTime) startTime = timestamp;
            const globalTime = (timestamp - startTime) / 1000;

            // Handle Hook Start
            if (globalTime < HOOK_DURATION) {
                if (hookVideoElement && !hookPlayed) {
                    hookVideoElement.play().catch(e => console.error("Hook play error", e));
                    hookPlayed = true;
                }
            } else {
                if (hookVideoElement && !hookVideoElement.paused) {
                    hookVideoElement.pause();
                }
            }

            // Handle Audio Start
            if (globalTime >= INTRO_DURATION && !audioStarted) {
                mainAudioElement.play();
                audioStarted = true;
            }

            // Render Logic
            ctx.fillStyle = '#000';
            ctx.fillRect(0, 0, width, height);

            if (globalTime < HOOK_DURATION) {
                // Phase 1: Hook Video
                if (hookVideoElement) {
                    // Draw current video frame without seeking (prevents stutter)
                    const scale = Math.max(width / hookVideoElement.videoWidth, height / hookVideoElement.videoHeight);
                    const w = hookVideoElement.videoWidth * scale;
                    const h = hookVideoElement.videoHeight * scale;
                    const x = (width - w) / 2;
                    const y = (height - h) / 2;
                    ctx.drawImage(hookVideoElement, x, y, w, h);
                } else {
                    ctx.fillStyle = '#111';
                    ctx.fillRect(0, 0, width, height);
                    ctx.fillStyle = '#fff';
                    ctx.textAlign = 'center';
                    ctx.fillText("Hook Video Placeholder", width / 2, height / 2);
                }
            } else if (globalTime < INTRO_DURATION) {
                // Phase 2: Title
                const alpha = globalTime < (HOOK_DURATION + 0.5) ? (globalTime - HOOK_DURATION) * 2 :
                    globalTime > (INTRO_DURATION - 0.5) ? (INTRO_DURATION - globalTime) * 2 : 1;

                ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
                ctx.fillStyle = '#f5f5f5'; // Cream background
                ctx.fillRect(0, 0, width, height);

                ctx.fillStyle = '#000';
                ctx.font = '700 48px "Playfair Display", Georgia, serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                const words = titleText.split(' ');
                let y = height / 2 - (words.length * 30);
                for (let word of words) {
                    ctx.fillText(word, width / 2, y);
                    y += 60;
                }
                ctx.globalAlpha = 1.0;
            } else {
                // Phase 3: Main Content
                const contentTime = globalTime - INTRO_DURATION;
                renderContentFrame(ctx, chunks, contentTime, width, height, loadedImages);
            }

            if (onFrameProgress) {
                const p = Math.min(100, Math.round((globalTime / totalDuration) * 100));
                onFrameProgress(p);
            }

            if (globalTime < totalDuration) {
                animationFrame = requestAnimationFrame(animate);
            } else {
                mediaRecorder.stop();
                if (hookVideoElement) URL.revokeObjectURL(hookVideoElement.src);
            }
        };

        mediaRecorder.onstop = () => {
            URL.revokeObjectURL(audioUrl);
            const blob = new Blob(recordedChunks, { type: 'video/webm' });
            resolve(blob);
        };

        mediaRecorder.start(100);
        animationFrame = requestAnimationFrame(animate);
    });
}

function renderContentFrame(ctx, chunks, currentTime, width, height, loadedImages) {
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect(0, 0, width, height);

    if (chunks.length === 0) return;

    // Check for active image (last passed word index with an image)
    let activeImage = null;
    let currentWordIndex = -1;

    // Find current word index
    for (let i = 0; i < chunks.length; i++) {
        if (currentTime >= (chunks[i].timestamp?.[0] ?? 0)) {
            currentWordIndex = i;
        } else {
            break;
        }
    }

    // Find applicable image
    if (loadedImages && loadedImages.size > 0 && currentWordIndex >= 0) {
        // Look backwards from current word for the most recent image
        for (let i = currentWordIndex; i >= 0; i--) {
            if (loadedImages.has(i)) {
                activeImage = loadedImages.get(i);
                // Only show image for 3 seconds or until next image??
                // User said "show or add an image at particular word". Usually implies overlay or cutaway.
                // Let's do a cutaway/overlay style.
                break;
            }
        }
    }

    if (activeImage) {
        // Draw Image Mode
        const scale = Math.max(width / activeImage.width, height / activeImage.height);
        const w = activeImage.width * scale;
        const h = activeImage.height * scale;
        const x = (width - w) / 2;
        const y = (height - h) / 2;
        ctx.drawImage(activeImage, x, y, w, h);

        // Optional: darken slightly to show text over it? Or just show image?
        // User request: "show or add an image". Let's show image BEHIND text or verify.
        // Usually kinetic type has text OVER image.
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(0, 0, width, height);
    }

    // Text Rendering
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const fontSize = Math.round(width * 0.09);
    // User requested "change font style to this" (Serif).
    // Using Playfair Display or generic Georgia as fallback.
    ctx.font = `600 ${fontSize}px "Playfair Display", Georgia, "Times New Roman", serif`;

    const maxWidth = width - (width * 0.12);
    const lineHeight = fontSize * 1.5;
    const lines = [];
    let currentLine = [];

    // Layout Text
    for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const start = chunk.timestamp?.[0] ?? 0;
        const isCompleted = currentTime >= start;
        const wordObj = { text: chunk.text.trim(), index: i, isCompleted };

        const testText = currentLine.length > 0
            ? currentLine.map(w => w.text).join(' ') + ' ' + wordObj.text
            : wordObj.text;

        if (ctx.measureText(testText).width > maxWidth && currentLine.length > 0) {
            lines.push(currentLine);
            currentLine = [wordObj];
        } else {
            currentLine.push(wordObj);
        }
    }
    if (currentLine.length > 0) lines.push(currentLine);

    // Scrolling and Active Line Logic
    let firstIncompleteLineIndex = lines.length;
    for (let i = 0; i < lines.length; i++) {
        if (lines[i].some(w => !w.isCompleted)) {
            firstIncompleteLineIndex = i;
            break;
        }
    }

    const maxVisibleLines = 4;
    let startLine = 0;
    if (firstIncompleteLineIndex >= 2) startLine = firstIncompleteLineIndex - 2;

    const endLine = Math.min(lines.length, startLine + maxVisibleLines);
    const displayLines = lines.slice(startLine, endLine);
    const totalHeight = maxVisibleLines * lineHeight;
    let y = (height / 2) - (totalHeight / 2) + (lineHeight / 2);

    for (const lineWords of displayLines) {
        const lineText = lineWords.map(w => w.text).join(' ');
        const lineWidth = ctx.measureText(lineText).width;
        let x = (width - lineWidth) / 2;

        for (const wordObj of lineWords) {
            if (wordObj.isCompleted) {
                ctx.fillStyle = activeImage ? '#fff' : '#1a1a1a'; // White on image, Black on bg
            } else {
                ctx.fillStyle = activeImage ? 'rgba(255,255,255,0.5)' : '#c0c0c0';
            }
            ctx.fillText(wordObj.text, x, y);
            x += ctx.measureText(wordObj.text + ' ').width;
        }
        y += lineHeight;
    }
}

export function createPreviewCanvas(transcription, duration, width = 540, height = 960) {
    // This is for the live preview component. 
    // It should ideally mimic the sequencer, but for now we might just show content?
    // User requested "run this on browser".

    // For faithful preview, we need to handle the time offset (-10s)
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const chunks = transcription.chunks || [];

    return {
        canvas,
        render: (currentTime) => {
            // In preview, we receive raw audio time (0...duration).
            // But the video structure is Hook (8s) + Title (2s) + Content.
            // So if we are previewing just the audio, we are only seeing the content part.
            // We should render the content part treating `currentTime` as `contentTime`.
            renderContentFrame(ctx, chunks, currentTime, width, height, null);
        }
    };
}
