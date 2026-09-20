// packages/core/src/shared/types.ts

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
  flow: ElasticFlowBehavior;
  rigid: boolean;
  stiffness: number;
  damping: number;
  mass: number;
  radius: number;
  constraints?: NodeConstraints;
}

export type WorkerMessageType = 
  | 'REGISTER_NODE' 
  | 'UNREGISTER_NODE' 
  | 'UPDATE_CONTAINER' 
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

export interface WorkerEventPayloadMap {
  REGISTER_NODE: RegisterNodePayload;
  UNREGISTER_NODE: { id: string };
  UPDATE_CONTAINER: { width: number; height: number };
  TICK_UPDATE: Float32Array; // Memory block: Packed [x, y, width, height]
  RETURN_BUFFER: Float32Array; // Memory block: Returned from main thread for reuse
}

export type WorkerMessage<T extends WorkerMessageType = WorkerMessageType> = {
  type: T;
  payload: WorkerEventPayloadMap[T];
};