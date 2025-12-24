// Transcription using Whisper via Transformers.js (runs locally in browser)
import { pipeline, env } from '@xenova/transformers';

// Configure environment for browser usage
env.allowLocalModels = false;
env.useBrowserCache = true;

let transcriber = null;

// Initialize the Whisper model (downloads on first use, ~40MB)
let modelLoadProgress = { encoder: 0, decoder: 0 };

async function getTranscriber(onProgress) {
    if (!transcriber) {
        if (onProgress) onProgress(2);
        console.log('⬇️ Loading Whisper model (first time will download ~40MB)...');

        transcriber = await pipeline(
            'automatic-speech-recognition',
            'Xenova/whisper-tiny.en',
            {
                progress_callback: (progress) => {
                    // Track progress of the main ONNX model files
                    if (progress.status === 'progress' && progress.file) {
                        if (progress.file.includes('encoder') && progress.total) {
                            modelLoadProgress.encoder = (progress.loaded / progress.total) * 100;
                        } else if (progress.file.includes('decoder') && progress.total) {
                            modelLoadProgress.decoder = (progress.loaded / progress.total) * 100;
                        }

                        // Combined progress (encoder ~10MB, decoder ~30MB, so weight decoder more)
                        const combinedProgress = (modelLoadProgress.encoder * 0.25) + (modelLoadProgress.decoder * 0.75);
                        const mappedProgress = 2 + Math.round(combinedProgress * 0.28); // Map 0-100 to 2-30

                        if (onProgress) onProgress(Math.min(mappedProgress, 30));

                        // Log every 10%
                        if (Math.round(combinedProgress) % 10 === 0) {
                            console.log(`📦 Model download: ${Math.round(combinedProgress)}%`);
                        }
                    }

                    if (progress.status === 'done') {
                        console.log(`✅ Downloaded: ${progress.file}`);
                    }
                }
            }
        );

        console.log('🎉 Whisper model loaded successfully!');
        if (onProgress) onProgress(30);
    }
    return transcriber;
}

// Convert audio file to 16kHz mono Float32Array for Whisper
async function prepareAudio(audioFile, onProgress) {
    console.log('🎵 Preparing audio file:', audioFile.name, audioFile.type, audioFile.size, 'bytes');

    // First, decode the audio at its native sample rate
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const arrayBuffer = await audioFile.arrayBuffer();

    console.log('🔊 Decoding audio data...');
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);

    console.log('📊 Original audio:', {
        sampleRate: audioBuffer.sampleRate,
        duration: audioBuffer.duration.toFixed(2) + 's',
        numberOfChannels: audioBuffer.numberOfChannels,
        length: audioBuffer.length
    });

    // Whisper requires 16kHz sample rate
    const targetSampleRate = 16000;

    // Calculate new length for 16kHz
    const newLength = Math.ceil(audioBuffer.duration * targetSampleRate);

    // Create offline context to resample to 16kHz mono
    const offlineContext = new OfflineAudioContext(1, newLength, targetSampleRate);

    // Create a buffer source with the original audio
    const source = offlineContext.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(offlineContext.destination);
    source.start(0);

    console.log('🔄 Resampling audio to 16kHz...');
    if (onProgress) onProgress(38);

    // Render the resampled audio
    const resampledBuffer = await offlineContext.startRendering();

    console.log('📊 Resampled audio:', {
        sampleRate: resampledBuffer.sampleRate,
        duration: resampledBuffer.duration.toFixed(2) + 's',
        length: resampledBuffer.length
    });

    // Get the mono channel data
    const audioData = resampledBuffer.getChannelData(0);

    // Check if audio has actual content (not silence)
    let maxAmplitude = 0;
    let sumSquares = 0;
    for (let i = 0; i < audioData.length; i++) {
        const abs = Math.abs(audioData[i]);
        if (abs > maxAmplitude) maxAmplitude = abs;
        sumSquares += audioData[i] * audioData[i];
    }
    const rms = Math.sqrt(sumSquares / audioData.length);

    console.log('📈 Audio analysis BEFORE normalization:', {
        maxAmplitude: maxAmplitude.toFixed(6),
        rms: rms.toFixed(6),
        samples: audioData.length
    });

    // Normalize audio if it's too quiet (boost volume)
    // Target max amplitude of 0.9 for good signal
    if (maxAmplitude > 0.001 && maxAmplitude < 0.5) {
        const gain = 0.9 / maxAmplitude;
        console.log(`🔊 Boosting audio volume by ${gain.toFixed(2)}x (audio was quiet)`);
        for (let i = 0; i < audioData.length; i++) {
            audioData[i] = audioData[i] * gain;
        }

        // Recalculate stats after normalization
        let newMax = 0;
        let newSumSquares = 0;
        for (let i = 0; i < audioData.length; i++) {
            const abs = Math.abs(audioData[i]);
            if (abs > newMax) newMax = abs;
            newSumSquares += audioData[i] * audioData[i];
        }
        console.log('📈 Audio analysis AFTER normalization:', {
            maxAmplitude: newMax.toFixed(6),
            rms: Math.sqrt(newSumSquares / audioData.length).toFixed(6)
        });
    } else if (maxAmplitude <= 0.001) {
        console.warn('⚠️ Audio appears to be silent or nearly silent!');
    } else {
        console.log('✅ Audio volume is good, no normalization needed');
    }

    // Close the original context
    await audioContext.close();

    return audioData;
}

export async function transcribeAudio(audioFile, onProgress) {
    try {
        if (onProgress) onProgress(2);

        console.log('🚀 Starting transcription for:', audioFile.name);

        // Get or initialize the Whisper model
        const whisper = await getTranscriber(onProgress);

        if (onProgress) onProgress(35);
        console.log('✅ Whisper model ready, preparing audio...');

        // Prepare audio data (resample to 16kHz mono)
        const audioData = await prepareAudio(audioFile, onProgress);

        if (onProgress) onProgress(45);

        console.log('🎤 Running Whisper transcription on', audioData.length, 'samples...');
        console.log('Audio duration:', (audioData.length / 16000).toFixed(2), 'seconds');

        // Run transcription - simplified parameters for better compatibility
        const result = await whisper(audioData, {
            return_timestamps: 'word',
            language: 'en',
            task: 'transcribe',
        });

        if (onProgress) onProgress(90);

        console.log('📝 Whisper RAW result:', JSON.stringify(result, null, 2));
        console.log('Result type:', typeof result);
        console.log('Result keys:', result ? Object.keys(result) : 'null');
        console.log('Result.text:', result?.text);
        console.log('Result.chunks:', result?.chunks);

        // Process the result
        let chunks = [];
        let fullText = '';

        if (result.chunks && result.chunks.length > 0) {
            console.log('📊 Found', result.chunks.length, 'chunks with timestamps');
            // Word-level timestamps available
            chunks = result.chunks.map(chunk => ({
                text: chunk.text.trim(),
                timestamp: chunk.timestamp || [0, 0]
            })).filter(chunk => chunk.text.length > 0);

            fullText = chunks.map(c => c.text).join(' ');
        } else if (result.text) {
            console.log('📊 Using result.text (no word timestamps)');
            // No word timestamps, create approximate ones
            fullText = result.text.trim();
            const words = fullText.split(/\s+/).filter(w => w.length > 0);
            const avgWordDuration = 0.4;
            let currentTime = 0;

            chunks = words.map(word => {
                const chunk = {
                    text: word,
                    timestamp: [currentTime, currentTime + avgWordDuration]
                };
                currentTime += avgWordDuration;
                return chunk;
            });
        }

        if (onProgress) onProgress(100);

        if (!fullText || fullText.length === 0) {
            console.warn('⚠️ No speech detected in audio');
            console.log('Full result object for debugging:', result);
            return {
                text: 'No speech detected. The audio may be too quiet or unclear.',
                chunks: []
            };
        }

        console.log('✅ Transcription complete:', fullText);
        console.log('📊 Total chunks:', chunks.length);

        return {
            text: fullText,
            chunks: chunks
        };

    } catch (error) {
        console.error('❌ Transcription error:', error);
        console.error('Error stack:', error.stack);
        throw new Error(`Transcription failed: ${error.message}`);
    }
}

// Manual transcription input for better accuracy
export function createManualTranscription(text) {
    const words = text.split(' ').filter(w => w.length > 0);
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
        text: text,
        chunks: chunks
    };
}
