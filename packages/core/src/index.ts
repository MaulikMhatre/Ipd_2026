// packages/core/src/index.ts
import { ElasticEngineBridge } from './main/EngineBridge.js';
import type { 
  PhysicsNode, 
  NodeConstraints, 
  AspectRatioConstraint, 
  RegisterNodePayload, 
  WorkerMessage, 
  WorkerMessageType 
} from './shared/types.js';

export { ElasticEngineBridge };
export type { 
  PhysicsNode, 
  NodeConstraints, 
  AspectRatioConstraint, 
  RegisterNodePayload, 
  WorkerMessage, 
  WorkerMessageType 
};