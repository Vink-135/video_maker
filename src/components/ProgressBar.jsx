export default function ProgressBar({ progress, label, sublabel }) {
    return (
        <div className="progress-container">
            <div className="progress-header">
                <span className="progress-label">{label}</span>
                <span className="progress-value">{progress}%</span>
            </div>
            <div className="progress-bar">
                <div
                    className="progress-fill"
                    style={{ width: `${progress}%` }}
                />
            </div>
            {sublabel && <span className="progress-sublabel">{sublabel}</span>}
        </div>
    );
}
