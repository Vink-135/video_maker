// Web Speech API based transcription - uses browser's built-in speech recognition
// Works instantly without downloading any model

export async function transcribeWithWebSpeech(audioFile, onProgress) {
    return new Promise((resolve, reject) => {
        // Check for Web Speech API support
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

        if (!SpeechRecognition) {
            reject(new Error('Web Speech API not supported in this browser. Please use Chrome.'));
            return;
        }

        console.log('🎤 Using Web Speech API for transcription...');
        if (onProgress) onProgress(10);

        // Create audio element to play the file
        const audioUrl = URL.createObjectURL(audioFile);
        const audio = new Audio(audioUrl);

        // Create speech recognition instance
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        let finalTranscript = '';
        let chunks = [];
        let currentTime = 0;

        recognition.onresult = (event) => {
            let interimTranscript = '';

            for (let i = event.resultIndex; i < event.results.length; i++) {
                const result = event.results[i];
                if (result.isFinal) {
                    const text = result[0].transcript.trim();
                    finalTranscript += text + ' ';

                    // Create word chunks with timestamps
                    const words = text.split(/\s+/).filter(w => w.length > 0);
                    words.forEach(word => {
                        chunks.push({
                            text: word,
                            timestamp: [currentTime, currentTime + 0.4]
                        });
                        currentTime += 0.4;
                    });

                    const progress = Math.min(90, 30 + (audio.currentTime / audio.duration) * 60);
                    if (onProgress) onProgress(progress);
                } else {
                    interimTranscript += result[0].transcript;
                }
            }

            console.log('Interim:', interimTranscript);
        };

        recognition.onerror = (event) => {
            console.error('Speech recognition error:', event.error);
            if (event.error === 'no-speech') {
                // Continue, might just be a quiet section
            } else {
                audio.pause();
                URL.revokeObjectURL(audioUrl);
                reject(new Error(`Speech recognition error: ${event.error}`));
            }
        };

        recognition.onend = () => {
            console.log('Recognition ended');
            // Restart if audio is still playing
            if (!audio.paused && !audio.ended) {
                recognition.start();
            }
        };

        audio.onended = () => {
            console.log('Audio playback complete');
            recognition.stop();
            URL.revokeObjectURL(audioUrl);

            if (onProgress) onProgress(100);

            const result = {
                text: finalTranscript.trim(),
                chunks: chunks
            };

            console.log('Web Speech result:', result);

            if (!result.text) {
                resolve({
                    text: 'No speech detected. Try using manual transcription.',
                    chunks: []
                });
            } else {
                resolve(result);
            }
        };

        audio.onerror = (e) => {
            URL.revokeObjectURL(audioUrl);
            reject(new Error('Failed to load audio file'));
        };

        // Start playback and recognition
        if (onProgress) onProgress(20);

        audio.onplay = () => {
            console.log('Starting speech recognition...');
            try {
                recognition.start();
            } catch (e) {
                console.error('Failed to start recognition:', e);
            }
        };

        audio.play().catch(e => {
            URL.revokeObjectURL(audioUrl);
            reject(new Error('Failed to play audio: ' + e.message));
        });
    });
}

// Simple manual transcription - user types the text
export function createManualTranscription(text) {
    const words = text.split(/\s+/).filter(w => w.length > 0);
    const chunks = [];
    let currentTime = 0;
    const wordDuration = 0.4;

    words.forEach(word => {
        chunks.push({
            text: word,
            timestamp: [currentTime, currentTime + wordDuration]
        });
        currentTime += wordDuration;
    });

    return {
        text: text.trim(),
        chunks: chunks
    };
}
