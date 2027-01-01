// packages/core/src/worker/SpatialHash.ts
// Phase 2: O(N) 2D Spatial Hash Grid for broad-phase collision and barrier forces.
// Replaces the naive O(N^2) all-pairs test with a spatial cell hash grid.
// Based on Teschner et al. (VMV 2003): "Optimized Spatial Hashing for Collision Detection".

export interface SpatialNode {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  mass: number;
  ax: number;
  ay: number;
  rigid?: boolean;
}

/**
 * SpatialHashGrid indexes 2D axis-aligned bounding boxes (AABBs) into
 * uniform spatial cells of width and height `cellSize`.
 *
 * Query complexity: O(1) per cell lookup, yielding O(N) expected broad-phase
 * pairwise candidate generation for bounded component densities.
 */
export class SpatialHashGrid {
  private cellSize: number;
  private invCellSize: number;
  // Hash map from packed cell coordinate key to pooled array of node indices
  private grid: Map<number, number[]> = new Map();
  private cellPool: number[][] = [];

  // Open-addressing typed-array hash set for O(1) pair deduplication without GC
  private pairCapacity = 4096;
  private pairMask = 4095;
  private pairKeys = new Int32Array(4096);
  private pairStamps = new Uint32Array(4096);
  private pairCount = 0;
  private frameStamp = 1;

  /**
   * @param cellSize Cell dimension in pixels. Typically 1.0x to 2.0x average node size (default: 120px).
   */
  constructor(cellSize: number = 120) {
    this.cellSize = Math.max(16, cellSize);
    this.invCellSize = 1.0 / this.cellSize;
  }

  public setCellSize(cellSize: number): void {
    this.cellSize = Math.max(16, cellSize);
    this.invCellSize = 1.0 / this.cellSize;
  }

  /**
   * Hashes two integer grid coordinates (gx, gy) into a single 32-bit integer key.
   * Uses large prime multiplication to minimize hash collisions.
   */
  private hashCoords(gx: number, gy: number): number {
    // 73856093 and 19349663 are large primes from Teschner et al.
    return ((gx * 73856093) ^ (gy * 19349663)) | 0;
  }

  /**
   * Hashes an unordered pair of node indices (i, j) where i < j into a unique identifier.
   */
  private hashPair(i: number, j: number): number {
    const a = i < j ? i : j;
    const b = i < j ? j : i;
    // Combine two 16-bit indices into a 32-bit unique key
    return (a << 16) | (b & 0xffff) | 0;
  }

  private clearTestedPairs(): void {
    this.frameStamp = (this.frameStamp + 1) >>> 0;
    if (this.frameStamp === 0) {
      this.pairStamps.fill(0);
      this.frameStamp = 1;
    }
    this.pairCount = 0;
  }

  private markPairTested(pairKey: number): boolean {
    if (this.pairCount * 2 >= this.pairCapacity) {
      const oldCap = this.pairCapacity;
      const oldKeys = this.pairKeys;
      const oldStamps = this.pairStamps;
      const newCap = oldCap * 2;
      const newMask = newCap - 1;
      const newKeys = new Int32Array(newCap);
      const newStamps = new Uint32Array(newCap);
      const stamp = this.frameStamp;

      for (let i = 0; i < oldCap; i++) {
        if (oldStamps[i] === stamp) {
          let slot = (oldKeys[i] * 0x9e3779b1) & newMask;
          while (newStamps[slot] === stamp) {
            slot = (slot + 1) & newMask;
          }
          newKeys[slot] = oldKeys[i];
          newStamps[slot] = stamp;
        }
      }
      this.pairCapacity = newCap;
      this.pairMask = newMask;
      this.pairKeys = newKeys;
      this.pairStamps = newStamps;
    }

    const mask = this.pairMask;
    const stamp = this.frameStamp;
    let slot = (pairKey * 0x9e3779b1) & mask;
    while (this.pairStamps[slot] === stamp) {
      if (this.pairKeys[slot] === pairKey) {
        return false; // Already tested this frame
      }
      slot = (slot + 1) & mask;
    }
    this.pairKeys[slot] = pairKey;
    this.pairStamps[slot] = stamp;
    this.pairCount++;
    return true;
  }

  /**
   * Clears grid cells (recycling arrays) and inserts all active nodes.
   */
  public build(nodes: SpatialNode[]): void {
    for (const cell of this.grid.values()) {
      cell.length = 0;
      this.cellPool.push(cell);
    }
    this.grid.clear();
    const len = nodes.length;

    for (let i = 0; i < len; i++) {
      const n = nodes[i];
      if (
        !Number.isFinite(n.x) ||
        !Number.isFinite(n.y) ||
        !Number.isFinite(n.width) ||
        !Number.isFinite(n.height)
      ) {
        continue;
      }
      const w = Math.max(0, n.width);
      const h = Math.max(0, n.height);
      const minGx = Math.floor(n.x * this.invCellSize);
      const maxGx = Math.floor((n.x + w) * this.invCellSize);
      const minGy = Math.floor(n.y * this.invCellSize);
      const maxGy = Math.floor((n.y + h) * this.invCellSize);

      for (let gy = minGy; gy <= maxGy; gy++) {
        for (let gx = minGx; gx <= maxGx; gx++) {
          const key = this.hashCoords(gx, gy);
          let cell = this.grid.get(key);
          if (cell === undefined) {
            cell = this.cellPool.pop() ?? [];
            this.grid.set(key, cell);
          }
          cell.push(i);
        }
      }
    }
  }

  /**
   * Queries broad-phase candidate pairs and applies repulsive barrier forces
   * with narrow-phase AABB penetration resolution.
   *
   * @param nodes Array of spatial physics nodes
   * @param k_b Barrier stiffness constant (default 20.0)
   */
  public applyBarrierForces(nodes: SpatialNode[], k_b: number = 20.0): number {
    this.clearTestedPairs();
    let collisionCount = 0;

    for (const cell of this.grid.values()) {
      const cellLen = cell.length;
      if (cellLen < 2) continue;

      for (let aIdx = 0; aIdx < cellLen; aIdx++) {
        const i = cell[aIdx];
        const a = nodes[i];

        for (let bIdx = aIdx + 1; bIdx < cellLen; bIdx++) {
          const j = cell[bIdx];
          const pairKey = this.hashPair(i, j);

          // Deduplicate pairs spanning multiple adjacent grid cells
          if (!this.markPairTested(pairKey)) continue;

          const b = nodes[j];

          // Narrow-phase AABB penetration test
          const aCenterX = a.x + a.width * 0.5;
          const aCenterY = a.y + a.height * 0.5;
          const bCenterX = b.x + b.width * 0.5;
          const bCenterY = b.y + b.height * 0.5;

          const dx = bCenterX - aCenterX;
          const dy = bCenterY - aCenterY;

          const minDistX = (a.width + b.width) * 0.5;
          const minDistY = (a.height + b.height) * 0.5;

          const penetrationX = minDistX - Math.abs(dx);
          const penetrationY = minDistY - Math.abs(dy);

          if (penetrationX > 0 && penetrationY > 0) {
            if (a.rigid && b.rigid) continue;
            collisionCount++;
            // Push apart along axis of least penetration; rigid (pinned) nodes never move
            if (penetrationX < penetrationY) {
              const dirX = dx >= 0 ? 1 : -1;
              const forceX = k_b * penetrationX;
              const invMassA = a.rigid ? 0 : 1.0 / Math.max(0.01, a.mass);
              const invMassB = b.rigid ? 0 : 1.0 / Math.max(0.01, b.mass);
              a.ax -= dirX * forceX * (b.rigid ? 2 * invMassA : invMassA);
              b.ax += dirX * forceX * (a.rigid ? 2 * invMassB : invMassB);
            } else {
              const dirY = dy >= 0 ? 1 : -1;
              const forceY = k_b * penetrationY;
              const invMassA = a.rigid ? 0 : 1.0 / Math.max(0.01, a.mass);
              const invMassB = b.rigid ? 0 : 1.0 / Math.max(0.01, b.mass);
              a.ay -= dirY * forceY * (b.rigid ? 2 * invMassA : invMassA);
              b.ay += dirY * forceY * (a.rigid ? 2 * invMassB : invMassB);
            }
          }
        }
      }
    }

    return collisionCount;
  }
}
