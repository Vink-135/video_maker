"""
Whisper Transcription Server
Runs locally on your laptop to transcribe audio using OpenAI's Whisper model.
Uses the 'small' model (~466MB) for good accuracy and reasonable speed.
"""

import os
import tempfile
import subprocess
from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
import whisper

app = Flask(__name__)
CORS(app)  # Enable CORS for frontend requests

# Load model once at startup (will download on first run)
print("🔄 Loading Whisper 'small' model (~466MB, this may take a moment on first run)...")
model = whisper.load_model("small")
print("✅ Whisper model loaded successfully!")


@app.route('/health', methods=['GET'])
def health():
    """Health check endpoint"""
    return jsonify({"status": "ok", "model": "whisper-small"})


@app.route('/transcribe', methods=['POST'])
def transcribe():
    """
    Transcribe audio file.
    Expects: multipart/form-data with 'audio' file
    Returns: JSON with 'text' and 'chunks' (word-level timestamps)
    """
    if 'audio' not in request.files:
        return jsonify({"error": "No audio file provided"}), 400
    
    audio_file = request.files['audio']
    
    if audio_file.filename == '':
        return jsonify({"error": "No audio file selected"}), 400
    
    try:
        # Save uploaded file temporarily
        with tempfile.NamedTemporaryFile(delete=False, suffix='.wav') as tmp:
            audio_file.save(tmp.name)
            tmp_path = tmp.name
        
        print(f"🎤 Transcribing: {audio_file.filename}")
        
        # Transcribe with word-level timestamps
        result = model.transcribe(
            tmp_path,
            language="en",
            task="transcribe",
            word_timestamps=True
        )
        
        # Clean up temp file
        os.unlink(tmp_path)
        
        # Extract word-level chunks
        chunks = []
        if 'segments' in result:
            for segment in result['segments']:
                if 'words' in segment:
                    for word_info in segment['words']:
                        chunks.append({
                            "text": word_info['word'].strip(),
                            "timestamp": [word_info['start'], word_info['end']]
                        })
        
        # If no word timestamps, create from segments
        if not chunks and 'segments' in result:
            for segment in result['segments']:
                words = segment['text'].strip().split()
                segment_duration = segment['end'] - segment['start']
                word_duration = segment_duration / len(words) if words else 0
                
                current_time = segment['start']
                for word in words:
                    if word.strip():
                        chunks.append({
                            "text": word.strip(),
                            "timestamp": [current_time, current_time + word_duration]
                        })
                        current_time += word_duration
        
        full_text = result['text'].strip()
        
        print(f"✅ Transcription complete: {len(chunks)} words")
        print(f"📝 Text: {full_text[:100]}...")
        
        return jsonify({
            "text": full_text,
            "chunks": chunks
        })
        
    except Exception as e:
        print(f"❌ Transcription error: {str(e)}")
        return jsonify({"error": str(e)}), 500


@app.route('/convert', methods=['POST'])
def convert_video():
    """
    Convert video to different format using FFmpeg.
    Expects: multipart/form-data with 'video' file and optional 'format' field
    Returns: Converted video file
    """
    if 'video' not in request.files:
        return jsonify({"error": "No video file provided"}), 400
    
    video_file = request.files['video']
    target_format = request.form.get('format', 'mp4')
    
    if video_file.filename == '':
        return jsonify({"error": "No video file selected"}), 400
    
    try:
        # Save uploaded WebM file
        with tempfile.NamedTemporaryFile(delete=False, suffix='.webm') as tmp_in:
            video_file.save(tmp_in.name)
            input_path = tmp_in.name
        
        # Create output file path
        output_path = tempfile.mktemp(suffix=f'.{target_format}')
        
        print(f"🔄 Converting video to {target_format}...")
        
        # FFmpeg command for conversion
        if target_format == 'mp4':
            cmd = [
                'ffmpeg', '-y', '-i', input_path,
                '-c:v', 'libx264', '-preset', 'fast',
                '-c:a', 'aac', '-b:a', '128k',
                '-movflags', '+faststart',
                output_path
            ]
        elif target_format == 'mov':
            cmd = [
                'ffmpeg', '-y', '-i', input_path,
                '-c:v', 'libx264', '-preset', 'fast',
                '-c:a', 'aac', '-b:a', '128k',
                output_path
            ]
        elif target_format == 'gif':
            cmd = [
                'ffmpeg', '-y', '-i', input_path,
                '-vf', 'fps=15,scale=320:-1:flags=lanczos',
                '-loop', '0',
                output_path
            ]
        else:
            # Default conversion
            cmd = ['ffmpeg', '-y', '-i', input_path, output_path]
        
        # Run FFmpeg
        result = subprocess.run(cmd, capture_output=True, text=True)
        
        if result.returncode != 0:
            print(f"❌ FFmpeg error: {result.stderr}")
            os.unlink(input_path)
            return jsonify({"error": f"Conversion failed: {result.stderr}"}), 500
        
        print(f"✅ Video converted to {target_format}")
        
        # Clean up input file
        os.unlink(input_path)
        
        # Send the converted file
        return send_file(
            output_path,
            mimetype=f'video/{target_format}',
            as_attachment=True,
            download_name=f'video.{target_format}'
        )
        
    except FileNotFoundError:
        return jsonify({"error": "FFmpeg not found. Please install FFmpeg: brew install ffmpeg"}), 500
    except Exception as e:
        print(f"❌ Conversion error: {str(e)}")
        return jsonify({"error": str(e)}), 500


if __name__ == '__main__':
    print("\n" + "="*60)
    print("🎙️  Whisper Transcription Server")
    print("="*60)
    print("Model: whisper-small (~466MB)")
    print("Server: http://localhost:5001")
    print("Endpoints:")
    print("  POST /transcribe - Transcribe audio")
    print("  POST /convert    - Convert video (WebM to MP4/MOV/GIF)")
    print("="*60 + "\n")
    
    app.run(host='0.0.0.0', port=5001, debug=False)
