// packages/core/src/shared/types.ts

export const BUFFER_LAYOUT_VERSION = 2;

export type ElasticFlowBehavior = 'stack' | 'shrink' | 'wrap' | 'fixed';

export interface AspectRatioConstraint {
  readonly ratio: number;
  readonly strict?: boolean;
}

export interface NodeConstraints {
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
  flexibility?: number; // 0 = rigid, 1 = fluid
  poissonRatio?: number;
  yieldStressLimit?: number;
  aspectRatio?: AspectRatioConstraint;
  clearancePadding?: number;
}

export const HEADER_UINT32_SIZE = 4;
export const NODE_STRIDE_BYTES = 16; // [x, y, w, h] in Float32

export interface PhysicsNode {
  readonly id: string;
  x: number;
  y: number;
  oldX: number;
  oldY: number;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  targetX: number;
  targetY: number;
  width: number;
  height: number;
  idealWidth: number;
  idealHeight: number;
  minWidth: number;
  priority: number;
  group?: string;
  flow: ElasticFlowBehavior;
  rigid: boolean;
  stiffness: number;
  damping: number;
  mass: number;
  radius: number;
  constraints?: NodeConstraints;
}

export interface ElasticEngineBridgeOptions {
  gap?: number;
  stiffness?: number;
  damping?: number;
  onSettle?: () => void;
  onError?: (error: ErrorEvent | Error) => void;
}

export type WorkerMessageType =
  | 'INIT_SHARED_MEMORY'
  | 'REGISTER_NODE'
  | 'UPDATE_NODE'
  | 'UNREGISTER_NODE'
  | 'UPDATE_CONTAINER'
  | 'UPDATE_CONFIG'
  | 'SET_REDUCED_MOTION'
  | 'TICK_UPDATE'
  | 'RETURN_BUFFER';

export interface RegisterNodePayload {
  id: string;
  width?: number;
  height?: number;
  idealWidth: number;
  idealHeight: number;
  minWidth?: number;
  priority?: number;
  group?: string;
  flow?: ElasticFlowBehavior;
  rigid?: boolean;
  stiffness?: number;
  damping?: number;
  mass?: number;
  radius?: number;
  targetX?: number;
  targetY?: number;
  constraints?: NodeConstraints;
}

export interface UpdateNodePayload {
  id: string;
  rigid?: boolean;
  group?: string;
  priority?: number;
  minWidth?: number;
  idealWidth?: number;
  idealHeight?: number;
}

export interface WorkerEventPayloadMap {
  INIT_SHARED_MEMORY: { sab: SharedArrayBuffer; maxNodes: number };
  REGISTER_NODE: RegisterNodePayload;
  UPDATE_NODE: UpdateNodePayload;
  UNREGISTER_NODE: { id: string };
  UPDATE_CONTAINER: { width: number; height: number };
  UPDATE_CONFIG: { gap?: number };
  SET_REDUCED_MOTION: { enabled: boolean };
  TICK_UPDATE: Float32Array;
  RETURN_BUFFER: Float32Array;
}

export type WorkerMessage<T extends WorkerMessageType = WorkerMessageType> = {
  type: T;
  payload: WorkerEventPayloadMap[T];
};
