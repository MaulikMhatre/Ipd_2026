// packages/core/src/worker/BarrierField.ts
import type { PhysicsNode } from '../shared/types';

/**
 * Barrier Energy Field & Non-Overlap Penalty (AABB Gaps)
 * U_barrier = 0.5 * k_b * max(0, d0 - g_ij)^2
 */
export class BarrierField {
  public k_b: number = 20.0;
  public d0: number = 5; // Clearance padding threshold

  /**
   * Applies non-overlap repulsive forces between nodes
   */
  public applyBarrierForces(nodes: PhysicsNode[]): void {
    const len = nodes.length;

    for (let i = 0; i < len; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < len; j++) {
        const b = nodes[j];

        const aCenterX = a.x + a.width / 2;
        const aCenterY = a.y + a.height / 2;
        const bCenterX = b.x + b.width / 2;
        const bCenterY = b.y + b.height / 2;

        const dx = bCenterX - aCenterX;
        const dy = bCenterY - aCenterY;

        const minDistX = (a.width + b.width) / 2;
        const minDistY = (a.height + b.height) / 2;

        const penetrationX = minDistX - Math.abs(dx);
        const penetrationY = minDistY - Math.abs(dy);

        if (penetrationX > 0 && penetrationY > 0) {
          // Push apart along axis of minimum penetration
          if (penetrationX < penetrationY) {
            const dirX = dx >= 0 ? 1 : -1; // Correct push direction: if b is right of a, push b right (+), a left (-)
            const forceX = this.k_b * penetrationX;
            a.ax -= (dirX * forceX) / Math.max(0.01, a.mass);
            b.ax += (dirX * forceX) / Math.max(0.01, b.mass);
          } else {
            const dirY = dy >= 0 ? 1 : -1;
            const forceY = this.k_b * penetrationY;
            a.ay -= (dirY * forceY) / Math.max(0.01, a.mass);
            b.ay += (dirY * forceY) / Math.max(0.01, b.mass);
          }
        }
      }
    }
  }

  /**
   * Calculates total overlap area across all node pairs
   */
  public calculateTotalOverlapArea(nodes: PhysicsNode[]): number {
    let totalOverlap = 0;
    const len = nodes.length;

    for (let i = 0; i < len; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < len; j++) {
        const b = nodes[j];

        const xOverlap = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
        const yOverlap = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

        totalOverlap += xOverlap * yOverlap;
      }
    }

    return totalOverlap;
  }
}
