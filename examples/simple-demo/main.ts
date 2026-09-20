// examples/simple-demo/main.ts
import { ElasticEngineBridge } from '../../packages/core/dist/index.js';
import workerUrl from '../../packages/core/src/worker/physics.worker.ts?worker&url';

const bridge = new ElasticEngineBridge(workerUrl);

// EngineBridge will now automatically discover and track elements with [data-elastic-node]
console.log('Elastic Layout Engine initialized off-thread.');