import { ElasticEngineBridge } from '../../packages/core/src/index.ts';
import workerUrl from '../../packages/core/src/worker/physics.worker.ts?worker&url';

// -----------------------------------------
// FPS & Frame Drop Monitor
// -----------------------------------------
const fpsCounter = document.getElementById('fps-counter')!;
const dropCounter = document.getElementById('drop-counter')!;

let lastFrameTime = performance.now();
let frames = 0;
let drops = 0;
let lastFpsUpdateTime = performance.now();

function updateMetrics(now: number) {
    const delta = now - lastFrameTime;
    frames++;
    
    // If a frame takes longer than 24ms, consider it a dropped frame (targeting 60fps = 16.6ms)
    if (delta > 24) {
        drops++;
        dropCounter.innerText = drops.toString();
    }

    if (now - lastFpsUpdateTime >= 1000) {
        fpsCounter.innerText = frames.toString();
        frames = 0;
        lastFpsUpdateTime = now;
    }

    lastFrameTime = now;
    requestAnimationFrame(updateMetrics);
}
requestAnimationFrame(updateMetrics);

// -----------------------------------------
// Dual-Engine Orchestrator
// -----------------------------------------
const grid = document.getElementById('telemetry-grid')!;
const btnRouteA = document.getElementById('btn-route-a')!;
const btnRouteB = document.getElementById('btn-route-b')!;
let engineBridge: ElasticEngineBridge | null = null;
let currentMode = 'native'; // 'native' | 'elastic'

function setMode(mode: 'native' | 'elastic') {
    if (mode === currentMode) return;
    currentMode = mode;

    if (mode === 'native') {
        btnRouteA.classList.add('active');
        btnRouteB.classList.remove('active');
        grid.classList.add('native-mode');
        
        // Terminate elastic engine if running
        if (engineBridge) {
            // Revert absolute positioning styles for native reflow
            const cards = document.querySelectorAll('.dash-card');
            cards.forEach(card => {
                const el = card as HTMLElement;
                el.style.position = '';
                el.style.left = '';
                el.style.top = '';
                el.style.width = '';
                el.style.height = '';
                el.style.transform = '';
            });
            grid.style.minHeight = '';
            
            // Detach and clean up engine
            engineBridge.destroy();
            engineBridge = null; 

        }
    } else {
        btnRouteB.classList.add('active');
        btnRouteA.classList.remove('active');
        grid.classList.remove('native-mode');
        
        // Instantiate the off-thread physics engine with layout grid target container
        engineBridge = new ElasticEngineBridge(workerUrl, grid);
        console.log('Elastic Engine Initialized');
    }
}

btnRouteA.addEventListener('click', () => setMode('native'));
btnRouteB.addEventListener('click', () => setMode('elastic'));


// -----------------------------------------
// High-Frequency Network Simulator
// -----------------------------------------
const btnNetwork = document.getElementById('btn-network-load')!;
let networkInterval: number | null = null;

const logStreams = document.querySelectorAll('.log-stream:not(.console)');
const bigValues = [
    document.getElementById('val-btc'),
    document.getElementById('val-eth'),
    document.getElementById('val-sol'),
    document.getElementById('val-xrp')
];

// GPU Telemetry elements
const gpuElements = [
    document.getElementById('gpu0'),
    document.getElementById('gpu1'),
    document.getElementById('gpu2'),
    document.getElementById('gpu3')
];
const logGpu = document.getElementById('log-gpu');
let currentEpoch = 45;

// Browser GPU Capability Detection
function detectBrowserGPU() {
    try {
        const canvas = document.createElement('canvas');
        const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
        if (gl) {
            const debugInfo = (gl as WebGLRenderingContext).getExtension('WEBGL_debug_renderer_info');
            const renderer = debugInfo 
                ? (gl as WebGLRenderingContext).getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) 
                : (gl as WebGLRenderingContext).getParameter((gl as WebGLRenderingContext).RENDERER);
            console.log('Detected Hardware GPU:', renderer);
            if (logGpu) {
                logGpu.innerText = `GPU HW: ${renderer} | Epoch ${currentEpoch}/1000... Loss: 0.042`;
            }
        }
        if ('gpu' in navigator) {
            console.log('WebGPU is supported on this browser.');
        }
    } catch (e) {
        console.warn('GPU detection error:', e);
    }
}
detectBrowserGPU();

function generateRandomLog() {
    const logs = [
        "Connection established...",
        "Receiving payload...",
        "Decoding headers...",
        "Error: Packet loss detected in sector 7G",
        "Retrying block 45992...",
        "Success: Block validated",
        "WARN: Memory limit approaching",
        "Syncing peer 192.168.1.1...",
        "Executing trade order...",
        "Order matched at 64,235.00"
    ];
    return logs[Math.floor(Math.random() * logs.length)];
}

function simulateNetworkTick() {
    // Randomly update numbers
    bigValues.forEach(val => {
        if (!val) return;
        const current = parseFloat(val.innerText.replace(/,/g, ''));
        if (isNaN(current)) return;
        const change = (Math.random() - 0.5) * current * 0.005; 
        val.innerText = (current + change).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
    });

    // Update GPU Telemetry load percentages
    gpuElements.forEach((gpuEl) => {
        if (gpuEl && Math.random() > 0.3) {
            const load = Math.min(100, Math.max(70, Math.floor(90 + (Math.random() - 0.5) * 20)));
            gpuEl.innerText = `${load}%`;
        }
    });

    // Update GPU console loss/epoch logs periodically
    if (logGpu && Math.random() > 0.7) {
        currentEpoch += 1;
        const loss = (0.042 * (1000 / (currentEpoch + 950))).toFixed(4);
        logGpu.innerText = `Epoch ${currentEpoch}/1000... Loss: ${loss} | VRAM: ${(8.2 + Math.random() * 0.4).toFixed(1)}GB`;
    }

    // Randomly inject logs to force height reflows
    if (Math.random() > 0.4) {
        const stream = logStreams[Math.floor(Math.random() * logStreams.length)] as HTMLElement;
        if (stream) {
            // Append log, keep last 3-6 lines to make height fluctuate
            const lines = stream.innerText.split('\n');
            lines.push(generateRandomLog());
            if (lines.length > Math.floor(Math.random() * 4) + 3) {
                lines.shift();
            }
            stream.innerText = lines.join('\n');
            
            // If Elastic Engine is running, we need to notify it that height might have changed.
            // Ideally we use a ResizeObserver on the card itself, but the EngineBridge handles 
            // this if it tracks mutations. We simulate a container update just to trigger the physics solver if needed.
            if (engineBridge) {
                 // Trigger a recalculation based on new intrinsic height
                 // (In a complete integration, EngineBridge might observe mutations)
                 const event = new Event('resize');
                 window.dispatchEvent(event);
            }
        }
    }
}

btnNetwork.addEventListener('click', () => {
    if (networkInterval) {
        clearInterval(networkInterval);
        networkInterval = null;
        btnNetwork.classList.remove('active');
        btnNetwork.innerText = "Simulate Network Load";
    } else {
        networkInterval = window.setInterval(simulateNetworkTick, 16);
        btnNetwork.classList.add('active');
        btnNetwork.innerText = "Stop Network Load";
    }
});


// -----------------------------------------
// Resize Stress Tester
// -----------------------------------------
const btnResize = document.getElementById('btn-resize-stress')!;
let resizeStressActive = false;
let resizePhase = 0;

function runResizeStress() {
    if (!resizeStressActive) return;
    
    // Oscillate container width between 40% and 100%
    resizePhase += 0.02;
    const widthPercent = 70 + 30 * Math.sin(resizePhase);
    grid.style.width = `${widthPercent}%`;
    
    requestAnimationFrame(runResizeStress);
}

btnResize.addEventListener('click', () => {
    resizeStressActive = !resizeStressActive;
    const viewport = document.querySelector('.dashboard-viewport');
    if (resizeStressActive) {
        btnResize.classList.add('active');
        btnResize.innerText = "Stop Resize Stress";
        grid.style.maxWidth = 'none'; // Override max-width for testing
        grid.classList.add('resizing');
        if (viewport) viewport.classList.add('resizing');
        runResizeStress();
    } else {
        btnResize.classList.remove('active');
        btnResize.innerText = "Resize Stress Test";
        grid.style.width = '100%';
        grid.style.maxWidth = '1600px';
        grid.classList.remove('resizing');
        if (viewport) viewport.classList.remove('resizing');
    }
});
