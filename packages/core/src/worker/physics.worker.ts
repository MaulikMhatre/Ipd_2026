// packages/core/src/worker/physics.worker.ts
import type { PhysicsNode, WorkerMessage, WorkerEventPayloadMap, RegisterNodePayload } from '../shared/types';

const nodes = new Map<string, PhysicsNode>();
let canvasW = 1200;
const bufferPool: Float32Array[] = [];

let isRunning = false;
let consecutiveSleepFrames = 0;

function wakeUp() {
  consecutiveSleepFrames = 0;
  if (!isRunning) {
    isRunning = true;
    stepSimulation();
  }
}

self.onmessage = (e: MessageEvent<WorkerMessage>) => {
  const { type, payload } = e.data;

  if (type === 'REGISTER_NODE') {
    const data = payload as RegisterNodePayload;
    const idealW = data.idealWidth || 400;
    const idealH = data.idealHeight || 300;
    const width = data.width ?? idealW;
    const height = data.height ?? idealH;

    nodes.set(data.id, { 
      id: data.id,
      x: data.targetX ?? 0,
      y: data.targetY ?? 0,
      oldX: data.targetX ?? 0,
      oldY: data.targetY ?? 0,
      vx: 0, 
      vy: 0, 
      ax: 0, 
      ay: 0, 
      targetX: data.targetX ?? 0,
      targetY: data.targetY ?? 0,
      width,
      height,
      idealWidth: idealW,
      idealHeight: idealH,
      minWidth: data.minWidth ?? data.constraints?.minWidth ?? 200,
      priority: data.priority ?? 0,
      flow: data.flow ?? 'stack',
      rigid: data.rigid ?? false,
      stiffness: data.stiffness ?? 0.18,
      damping: data.damping ?? 0.78,
      mass: data.mass ?? 1,
      radius: data.radius ?? 100,
      constraints: data.constraints
    });
    wakeUp();
  } else if (type === 'UNREGISTER_NODE') {
    nodes.delete((payload as { id: string }).id);
  } else if (type === 'UPDATE_CONTAINER') {
    const data = payload as WorkerEventPayloadMap['UPDATE_CONTAINER'];
    canvasW = Math.max(data.width, 320);
    wakeUp();
  } else if (type === 'RETURN_BUFFER') {
    bufferPool.push(payload as WorkerEventPayloadMap['RETURN_BUFFER']);
  }
};

function stepSimulation(): void {
  if (!isRunning) return;

  const nodeList = Array.from(nodes.values());
  if (nodeList.length === 0) {
    isRunning = false;
    return;
  }

  let totalKineticEnergy = 0;

  // Dynamically orchestrate grouped component tracking maps based on prefix
  const groupsMap = new Map<string, PhysicsNode[]>();
  nodeList.forEach(n => {
    // Extract prefix, assuming format "prefix-index"
    const lastDash = n.id.lastIndexOf('-');
    const groupClass = lastDash > 0 ? n.id.substring(0, lastDash) : 'default-group';
    if (!groupsMap.has(groupClass)) {
      groupsMap.set(groupClass, []);
    }
    groupsMap.get(groupClass)!.push(n);
  });

  groupsMap.forEach((unsortedItems) => {
    const items = unsortedItems.sort((a, b) => a.priority - b.priority);
    if (items.length === 0) return;

    const gap = 24;
    const padding = 0;
    const availableWidth = Math.max(280, canvasW - (padding * 2));

    // 1. Justifiable Flex-Wrap Particle Packing
    const rows: PhysicsNode[][] = [];
    let currentRow: PhysicsNode[] = [];
    let currentMinSum = 0;

    items.forEach(n => {
      const minW = n.minWidth || n.constraints?.minWidth || 200;
      const nextGaps = currentRow.length > 0 ? gap : 0;
      
      // If adding this item exceeds available width at absolute minimum compression, force a wrap
      if (currentMinSum + minW + nextGaps > availableWidth && currentRow.length > 0) {
        rows.push(currentRow);
        currentRow = [n];
        currentMinSum = minW;
      } else {
        currentRow.push(n);
        currentMinSum += minW + nextGaps;
      }
    });
    if (currentRow.length > 0) rows.push(currentRow);

    // 2. Poisson Expansion/Compression per Row & Aspect Ratio Bounds
    let yOffset = padding;
    rows.forEach(row => {
      const rowGaps = gap * (row.length - 1);
      const rowAvailW = Math.max(100, availableWidth - rowGaps);
      
      const sumIdealW = row.reduce((sum, n) => sum + (n.idealWidth || 400), 0);
      const sumMinW = row.reduce((sum, n) => sum + (n.minWidth || 200), 0);
      
      let xOffset = padding;
      let maxH = 0;

      row.forEach(n => {
        const idealW = n.idealWidth || 400;
        const idealH = n.idealHeight || 300;
        const minW = n.minWidth || n.constraints?.minWidth || 200;
        const maxW = n.constraints?.maxWidth || 1600;
        
        let finalW = idealW;
        if (sumIdealW > rowAvailW) {
          // Compress proportionally between ideal and min
          const compressRatio = (sumIdealW - rowAvailW) / Math.max(1, sumIdealW - sumMinW);
          finalW = idealW - (idealW - minW) * Math.min(1, compressRatio);
        } else if (sumIdealW < rowAvailW) {
          // Expand proportionally
          const extraSpace = rowAvailW - sumIdealW;
          finalW = idealW + (extraSpace * (idealW / Math.max(1, sumIdealW)));
        }

        finalW = Math.min(maxW, Math.max(minW, finalW));
        n.width += (finalW - n.width) * 0.3;
        
        // Dynamic target height accommodation (Poisson Mass or Aspect Ratio Lock)
        let targetH = idealH;
        if (n.constraints?.aspectRatio?.ratio) {
          targetH = finalW / n.constraints.aspectRatio.ratio;
        } else {
          targetH = (idealW * idealH) / Math.max(1, finalW);
        }

        // Clamp height within strict safety boundaries
        const minH = n.constraints?.minHeight || idealH * 0.5;
        const maxHBound = n.constraints?.maxHeight || idealH * 2.5;
        targetH = Math.min(maxHBound, Math.max(minH, targetH));

        n.height += (targetH - n.height) * 0.3;

        n.targetX = xOffset;
        n.targetY = yOffset;

        xOffset += finalW + gap;
        maxH = Math.max(maxH, targetH);
      });
      yOffset += maxH + gap;
    });

    // 3. Multi-Axis Anti-Overlap & Viewport Boundary Clamping
    items.forEach(n => {
      // Guard NaN target positions
      if (isNaN(n.targetX)) n.targetX = 0;
      if (isNaN(n.targetY)) n.targetY = 0;
      if (isNaN(n.x)) n.x = n.targetX;
      if (isNaN(n.y)) n.y = n.targetY;

      // Delta Guard Boundary & Plastic Yield Stress Override Fail-Safe
      const deltaX = Math.abs(n.x - n.targetX);
      const deltaY = Math.abs(n.y - n.targetY);
      const stress = n.stiffness * Math.sqrt(deltaX * deltaX + deltaY * deltaY);
      const maxYield = n.constraints?.yieldStressLimit || 2000;

      if (deltaX > 3000 || deltaY > 3000 || stress > maxYield) {
        n.x = n.targetX;
        n.y = n.targetY;
        n.vx = 0;
        n.vy = 0;
        n.ax = 0;
        n.ay = 0;
        return;
      }

      // Symplectic Velocity Verlet Integration
      n.x += n.vx + 0.5 * n.ax;
      n.y += n.vy + 0.5 * n.ay;

      // Viewport Edge Boundary Containment Clamp
      const minXBound = padding;
      const maxXBound = Math.max(minXBound, canvasW - n.width - padding);
      if (n.x < minXBound) {
        n.x = minXBound;
        n.vx = 0;
      } else if (n.x > maxXBound) {
        n.x = maxXBound;
        n.vx = 0;
      }

      if (n.y < 0) {
        n.y = 0;
        n.vy = 0;
      }

      // Intermediate half-step velocity
      const vHalfX = n.vx + 0.5 * n.ax;
      const vHalfY = n.vy + 0.5 * n.ay;

      // Restoring & Damping Forces: F = -k(x - x_target) - c*v
      const nextAx = (-(n.x - n.targetX) * n.stiffness - vHalfX * n.damping) / Math.max(0.1, n.mass);
      const nextAy = (-(n.y - n.targetY) * n.stiffness - vHalfY * n.damping) / Math.max(0.1, n.mass);

      // Final velocity update
      n.vx = vHalfX + 0.5 * nextAx;
      n.vy = vHalfY + 0.5 * nextAy;

      n.ax = nextAx;
      n.ay = nextAy;
      
      // Calculate kinetic energy
      totalKineticEnergy += 0.5 * n.mass * (n.vx * n.vx + n.vy * n.vy);
    });
  });

  // Packed matrix data output block (x, y, width, height)
  const requiredLength = nodeList.length * 4;
  let buffer = bufferPool.find(b => b.length === requiredLength);

  if (buffer) {
    bufferPool.splice(bufferPool.indexOf(buffer), 1);
  } else {
    buffer = new Float32Array(requiredLength);
  }

  for (let i = 0; i < nodeList.length; i++) {
    const n = nodeList[i];
    const idx = i * 4;
    buffer[idx] = n.x;
    buffer[idx + 1] = n.y;
    buffer[idx + 2] = n.width;
    buffer[idx + 3] = n.height;
  }

  self.postMessage({ type: 'TICK_UPDATE', payload: buffer }, { transfer: [buffer.buffer] });

  // Hybrid Kinetic Energy Sleep Engine
  if (totalKineticEnergy < 1e-4) {
    consecutiveSleepFrames++;
    if (consecutiveSleepFrames >= 10) {
      isRunning = false;
    }
  } else {
    consecutiveSleepFrames = 0;
  }

  if (isRunning) {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(stepSimulation);
    } else {
      setTimeout(stepSimulation, 1000 / 60);
    }
  }
}

wakeUp();
