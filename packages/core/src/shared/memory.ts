// packages/core/src/shared/memory.ts
// Phase 1: Lock-free triple-buffered SharedArrayBuffer ring for zero-copy IPC.
//
// Memory layout (all offsets in bytes):
//   [0..63]   Header section (16 × Int32, cache-line aligned)
//   [64..]    Triple-buffered ring: 3 slots, each holding 4*N Float32 values
//
// Header fields (Int32Array indices):
//   [0] writeSequence — monotonically increasing counter; writer publishes via Atomics.store
//   [1] nodeCount     — current number of active physics nodes (N)
//   [2] workerStatus  — 0 = idle/sleeping, 1 = running
//   [3] maxNodes      — maximum node capacity this buffer was allocated for
//
// Triple-buffer protocol:
//   Writer (worker): writes to slot (seq+1) % 3, then Atomics.store(header, 0, seq+1)
//   Reader (main):   Atomics.load(header, 0) → reads from slot seq % 3
//   Invariant: reader never accesses the slot currently being written.

/** Number of Int32 slots in the header section. */
export const HEADER_INT32_COUNT = 16;

/** Byte size of the header section (64 bytes = 1 cache line). */
export const HEADER_BYTES = HEADER_INT32_COUNT * 4; // 64

/** Number of ring buffer slots (triple-buffering). */
export const SLOT_COUNT = 3;

/** Floats per node: x, y, w, h. */
export const FLOATS_PER_NODE = 4;

// Header Int32Array index constants
export const HDR_WRITE_SEQUENCE = 0;
export const HDR_NODE_COUNT = 1;
export const HDR_WORKER_STATUS = 2;
export const HDR_MAX_NODES = 3;

/** Worker status flag values. */
export const WORKER_IDLE = 0;
export const WORKER_RUNNING = 1;

/**
 * Descriptor returned by `createSharedMemory` containing
 * the raw buffer and pre-built typed-array views.
 */
export interface SharedMemoryDescriptor {
  /** The underlying SharedArrayBuffer. */
  sab: SharedArrayBuffer;
  /** Int32 view over the 64-byte header. */
  header: Int32Array;
  /** Float32 views for each of the 3 ring slots. */
  slots: [Float32Array, Float32Array, Float32Array];
  /** Maximum node count this buffer supports. */
  maxNodes: number;
}

/**
 * Compute the total byte size needed for a given max node capacity.
 */
export function computeBufferSize(maxNodes: number): number {
  const slotBytes = maxNodes * FLOATS_PER_NODE * Float32Array.BYTES_PER_ELEMENT;
  return HEADER_BYTES + SLOT_COUNT * slotBytes;
}

/**
 * Allocate a SharedArrayBuffer and return typed-array views.
 *
 * @param maxNodes  Maximum number of physics nodes the buffer must support.
 *                  Must be ≥ 1.
 * @returns SharedMemoryDescriptor with pre-built views.
 */
export function createSharedMemory(maxNodes: number): SharedMemoryDescriptor {
  if (maxNodes < 1) throw new RangeError('maxNodes must be >= 1');

  const totalBytes = computeBufferSize(maxNodes);
  const sab = new SharedArrayBuffer(totalBytes);

  return buildDescriptor(sab, maxNodes);
}

/**
 * Reconstruct typed-array views from an existing SharedArrayBuffer
 * (used on the worker side after receiving the SAB via postMessage).
 */
export function attachSharedMemory(
  sab: SharedArrayBuffer,
  maxNodes: number
): SharedMemoryDescriptor {
  return buildDescriptor(sab, maxNodes);
}

/**
 * Internal helper: create typed views over a SAB.
 */
function buildDescriptor(sab: SharedArrayBuffer, maxNodes: number): SharedMemoryDescriptor {
  const header = new Int32Array(sab, 0, HEADER_INT32_COUNT);
  const floatsPerSlot = maxNodes * FLOATS_PER_NODE;

  const slots: [Float32Array, Float32Array, Float32Array] = [
    new Float32Array(sab, HEADER_BYTES, floatsPerSlot),
    new Float32Array(sab, HEADER_BYTES + floatsPerSlot * 4, floatsPerSlot),
    new Float32Array(sab, HEADER_BYTES + floatsPerSlot * 4 * 2, floatsPerSlot),
  ];

  return { sab, header, slots, maxNodes };
}

// ─── Atomic convenience helpers ───────────────────────────────────────────

/**
 * (Worker) Publish a new frame by atomically incrementing the write sequence.
 * Must be called AFTER the worker has finished writing node data to the
 * write slot.
 */
export function publishFrame(header: Int32Array): number {
  const prev = Atomics.load(header, HDR_WRITE_SEQUENCE);
  const next = prev + 1;
  Atomics.store(header, HDR_WRITE_SEQUENCE, next);
  return next;
}

/**
 * (Main thread) Read the latest published sequence number.
 */
export function readSequence(header: Int32Array): number {
  return Atomics.load(header, HDR_WRITE_SEQUENCE);
}

/**
 * Compute which slot index a given sequence maps to.
 */
export function slotForSequence(sequence: number): 0 | 1 | 2 {
  // Ensure non-negative modulo for any sequence value
  return (((sequence % SLOT_COUNT) + SLOT_COUNT) % SLOT_COUNT) as 0 | 1 | 2;
}

/**
 * (Worker) Determine the slot to write the next frame into.
 * This is `(currentSequence + 1) % 3`.
 */
export function getWriteSlot(header: Int32Array): 0 | 1 | 2 {
  const seq = Atomics.load(header, HDR_WRITE_SEQUENCE);
  return slotForSequence(seq + 1);
}

/**
 * (Main thread) Determine the slot to read the latest committed frame from.
 * This is `currentSequence % 3`.
 */
export function getReadSlot(header: Int32Array): 0 | 1 | 2 {
  const seq = Atomics.load(header, HDR_WRITE_SEQUENCE);
  return slotForSequence(seq);
}

/**
 * Store the current node count in the header (called when nodes are added/removed).
 */
export function setNodeCount(header: Int32Array, count: number): void {
  Atomics.store(header, HDR_NODE_COUNT, count);
}

/**
 * Read the current node count from the header.
 */
export function getNodeCount(header: Int32Array): number {
  return Atomics.load(header, HDR_NODE_COUNT);
}

/**
 * Set worker status flag.
 */
export function setWorkerStatus(header: Int32Array, status: number): void {
  Atomics.store(header, HDR_WORKER_STATUS, status);
}
