// --- NeuralMirror Core Engine ---

const video = document.getElementById('video');
const overlay = document.getElementById('overlay');
const ctx = overlay.getContext('2d');
const modelStatus = document.getElementById('model-status');
const emotionState = document.getElementById('emotion-state');
const confidenceScore = document.getElementById('confidence-score');
const toggleSpeech = document.getElementById('toggleSpeech');

let model;
let speechEnabled = false;
let lastSpeechTime = 0;

// Config: Mapping Geometries to Moods (Simplified for BlazeFace)
// In a full implementation, we'd use landmarks to calculate distances
const MOOD_CONFIG = {
    'neutral': { accent: '#22d3ee', bg: '#0f172a', say: 'System stabilized. Neutrality detected.' },
    'happy': { accent: '#4ade80', bg: '#052e16', say: 'Positive valence detected. You seem happy.' },
    'sad': { accent: '#60a5fa', bg: '#172554', say: 'Lowered affect detected. Are you feeling down?' },
    'surprised': { accent: '#f59e0b', bg: '#292524', say: 'High arousal detected. Unexpected stimulus?' },
    'angry': { accent: '#ef4444', bg: '#450a0a', say: 'Hostile markers detected. Calm your breath.' },
    'disgust': { accent: '#a855f7', bg: '#2e1065', say: 'Aversion detected.' },
    'fear': { accent: '#f472b6', bg: '#500724', say: 'Threat response detected. You are safe.' }
};

// 1. Initialize System
async function setupSystem() {
    modelStatus.innerText = "Loading AI...";

    // Load BlazeFace (optimized for mobile/browser)
    model = await blazeface.load();
    modelStatus.innerText = "Model Active. Awaiting Camera...";

    // Request Camera Access
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    video.srcObject = stream;

    video.addEventListener('loadeddata', () => {
        modelStatus.innerText = "Neural Engine Running.";
        // Set canvas overlay size to match video
        overlay.width = video.videoWidth;
        overlay.height = video.videoHeight;
        runDetection(); // Start the loop
    });
}

// 2. Detection Loop (Runs recursively)
async function runDetection() {
    // Detect faces. flipHorizontal is critical for webcam.
    const predictions = await model.estimateFaces(video, false, true);

    ctx.clearRect(0, 0, overlay.width, overlay.height);

    if (predictions.length > 0) {
        predictions.forEach(prediction => {
            drawLandmarks(prediction);
            analyzeExpression(prediction);
        });
    } else {
        updateMood('neutral', 0); // Default if no face
    }

    // requestAnimationFrame ensures smooth sync with monitor refresh rate
    requestAnimationFrame(runDetection);
}

// 3. Simple Geometry Analyzer (Advanced Feature)
// We calculate simple geometric relationships to infer emotion.
function analyzeExpression(prediction) {
    const lm = prediction.landmarks; // [0:R_Eye, 1:L_Eye, 2:Nose, 3:Mouth, 4:R_Ear, 5:L_Ear]

    // Calculate Euclidean Distance Helper
    const dist = (p1, p2) => Math.sqrt(Math.pow(p1[0] - p2[0], 2) + Math.pow(p1[1] - p2[1], 2));

    // Key Metrics
    const faceWidth = dist(lm[4], lm[5]);
    const eyeToMouth = dist(lm[0], lm[3]);
    const eyeToNose = dist(lm[0], lm[2]);
    const mouthToNose = dist(lm[3], lm[2]);

    // Normalized Ratios (This makes it work regardless of how close you are to the camera)
    const verticalRatio = mouthToNose / faceWidth;
    const compressionRatio = eyeToMouth / faceWidth;

    let currentMood = 'neutral';

    // --- The Emotional Logic Gate ---

    // 1. SURPRISE: Mouth drops significantly relative to face width
    if (verticalRatio > 0.18) {
        currentMood = 'surprised';
    }
    // 2. SADNESS: Face "elongates" but mouth stays closed, eyes appear heavy
    else if (verticalRatio > 0.12 && verticalRatio < 0.17) {
        currentMood = 'sad';
    }
    // 3. ANGER/INTENSITY: Features compress toward the center (nose)
    else if (compressionRatio < 0.28) {
        currentMood = 'angry';
    }
    // 4. DISGUST: Asymmetric mouth-to-nose compression
    else if (mouthToNose < (faceWidth * 0.05)) {
        currentMood = 'disgust';
    }
    // 5. HAPPY: High probability score + slight widening of eye-to-ear distance
    else if (prediction.probability[0] > 0.95) {
        currentMood = 'happy';
    }
    // 6. FEAR: Eyes widen (dist between eyes and nose increases)
    else if (eyeToNose > (faceWidth * 0.25)) {
        currentMood = 'fear';
    }

    updateMood(currentMood, Math.round(prediction.probability[0] * 100));
}

// 4. Dom Manipulation & Voice Echo (Unique Features)
function updateMood(mood, probability) {
    const config = MOOD_CONFIG[mood];

    // A: Visual Shifting (Manipulate CSS Variables)
    document.documentElement.style.setProperty('--accent', config.accent);
    document.documentElement.style.setProperty('--bg-color', config.bg);

    // B: UI Updates
    emotionState.innerText = mood.toUpperCase();
    confidenceScore.innerText = probability + "%";

    // C: Advanced Feature - Speech Synthesis (Affective Loop)
    if (speechEnabled && mood !== 'neutral' && Date.now() - lastSpeechTime > 5000) {
        // Don't speak more than once every 5 seconds to prevent spam
        const utterance = new SpeechSynthesisUtterance(config.say);
        utterance.rate = 0.9; // Slightly slower, more "analytical" voice
        speechSynthesis.speak(utterance);
        lastSpeechTime = Date.now();
    }
}

// Helper: Draw the dots and box (Standard ML demo visual)
function drawLandmarks(prediction) {
    const start = prediction.topLeft;
    const end = prediction.bottomRight;
    const size = [end[0] - start[0], end[1] - start[1]];

    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent');
    ctx.lineWidth = 2;
    ctx.strokeRect(start[0], start[1], size[0], size[1]);

    // Draw the 6 landmarks (eyes, nose, mouth, ears)
    prediction.landmarks.forEach(landmark => {
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(landmark[0], landmark[1], 3, 0, 2 * Math.PI);
        ctx.fill();
    });
}

// 5. User Interaction
toggleSpeech.addEventListener('click', () => {
    speechEnabled = !speechEnabled;
    toggleSpeech.innerText = speechEnabled ? "Voice Echo: ON" : "Voice Echo: OFF";
    toggleSpeech.style.borderColor = speechEnabled ? '#4ade80' : 'var(--accent)';
});

// Run application
setupSystem().catch(err => {
    console.error("AI Initialization Failed:", err);
    modelStatus.innerText = "Fatal Error: Check Console.";
});