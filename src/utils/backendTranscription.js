// Backend-based transcription - calls Python Whisper server running locally
// This uses the Whisper 'small' model (~466MB) for better accuracy

const BACKEND_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001';

/**
 * Check if the backend server is running
 */
export async function checkBackendHealth() {
    try {
        const response = await fetch(`${BACKEND_URL}/health`, {
            method: 'GET',
            timeout: 5000
        });
        return response.ok;
    } catch (error) {
        return false;
    }
}

/**
 * Transcribe audio using the backend Whisper server
 * @param {File} audioFile - The audio file to transcribe
 * @param {Function} onProgress - Progress callback (0-100)
 * @returns {Promise<{text: string, chunks: Array}>}
 */
export async function transcribeWithBackend(audioFile, onProgress) {
    console.log('🚀 Starting backend transcription for:', audioFile.name);

    // Check if backend is available
    if (onProgress) onProgress(5);

    const isBackendUp = await checkBackendHealth();
    if (!isBackendUp) {
        throw new Error(
            'Backend server not running. Please start it with:\n' +
            'cd server && pip install -r requirements.txt && python app.py'
        );
    }

    if (onProgress) onProgress(10);
    console.log('✅ Backend server is running');

    // Create form data with audio file
    const formData = new FormData();
    formData.append('audio', audioFile);

    if (onProgress) onProgress(20);
    console.log('📤 Uploading audio to backend...');

    try {
        const response = await fetch(`${BACKEND_URL}/transcribe`, {
            method: 'POST',
            body: formData
        });

        if (onProgress) onProgress(80);

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Transcription failed');
        }

        const result = await response.json();

        if (onProgress) onProgress(100);
        console.log('✅ Transcription complete:', result.text?.substring(0, 100) + '...');

        return result;

    } catch (error) {
        console.error('❌ Backend transcription error:', error);
        throw error;
    }
}
