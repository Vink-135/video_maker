# Whisper Transcription Server

Local Python server for accurate speech-to-text using OpenAI's Whisper model.

## Quick Start

```bash
# Install dependencies (first time only)
cd server
pip install -r requirements.txt

# Start the server
python app.py
```

The server will:
1. Download the Whisper "small" model (~466MB) on first run
2. Start listening on http://localhost:5001

## Model Info

- **Model**: whisper-small (~466MB)
- **Accuracy**: ~6% WER (Word Error Rate)
- **Supported**: English (optimized)

## API Endpoints

### Health Check
```
GET http://localhost:5001/health
```

### Transcribe Audio
```
POST http://localhost:5001/transcribe
Content-Type: multipart/form-data

audio: <audio file>
```

Returns:
```json
{
  "text": "Full transcription text",
  "chunks": [
    {"text": "word", "timestamp": [0.0, 0.5]},
    ...
  ]
}
```
