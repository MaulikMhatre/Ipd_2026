// packages/core/src/main/EngineBridge.ts
import type { WorkerMessage } from '../shared/types';

export class ElasticEngineBridge {
  private worker: Worker;
  private registry = new Map<string, HTMLElement>();
  private observer: MutationObserver | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private containerElement: HTMLElement | null = null;
  private pendingBuffer: Float32Array | null = null;
  private isRendering = false;

  constructor(workerPath: string, container?: HTMLElement | string | null) {
    this.worker = new Worker(workerPath, { type: 'module' });
    this.worker.onmessage = this.handleWorkerMessage.bind(this);
    this.initResizeOrchestrator(container);
    this.observeDOM();
  }

  private initResizeOrchestrator(container?: HTMLElement | string | null): void {
    if (typeof ResizeObserver === 'undefined') return;

    if (typeof container === 'string') {
      this.containerElement = document.querySelector(container) as HTMLElement | null;
    } else if (container instanceof HTMLElement) {
      this.containerElement = container;
    }

    this.resizeObserver = new ResizeObserver(entries => {
      for (const entry of entries) {
        const width = entry.contentRect.width;
        const height = entry.contentRect.height;
        if (width > 0) {
          this.worker.postMessage({
            type: 'UPDATE_CONTAINER',
            payload: { width, height }
          });
        }
      }
    });

    const targetToObserve = this.containerElement || document.body;
    this.resizeObserver.observe(targetToObserve);
  }

  private observeDOM(): void {
    if (typeof MutationObserver === 'undefined') return;
    this.observer = new MutationObserver(mutations => {
      let shouldScan = false;
      for (const m of mutations) {
        if (m.type === 'childList') {
          m.addedNodes.forEach(node => {
            if (node instanceof HTMLElement && node.hasAttribute('data-elastic-node')) {
              shouldScan = true;
            }
          });
          m.removedNodes.forEach(node => {
            if (node instanceof HTMLElement && node.hasAttribute('data-elastic-node')) {
              if (node.id && this.registry.has(node.id)) {
                this.registry.delete(node.id);
                this.worker.postMessage({ type: 'UNREGISTER_NODE', payload: { id: node.id } });
              }
            }
          });
        }
      }
      if (shouldScan) this.scanDeclarativeNodes();
    });
    this.observer.observe(document.body, { childList: true, subtree: true });
    this.scanDeclarativeNodes();
  }

  private scanDeclarativeNodes(): void {
    const targets = document.querySelectorAll('[data-elastic-node]');
    
    if (!this.containerElement && targets.length > 0) {
      const parent = (targets[0] as HTMLElement).parentElement;
      if (parent) {
        this.containerElement = parent;
        if (this.resizeObserver) {
          this.resizeObserver.observe(parent);
        }
      }
    }

    const containerTarget = this.containerElement || document.body;
    const containerRect = containerTarget.getBoundingClientRect();
    if (containerRect.width > 0) {
      this.worker.postMessage({
        type: 'UPDATE_CONTAINER',
        payload: { width: containerRect.width, height: containerRect.height }
      });
    }

    targets.forEach((el, index) => {
      const htmlEl = el as HTMLElement;
      if (!htmlEl.id) {
        htmlEl.id = `elastic-decl-${index}`;
      }
      if (this.registry.has(htmlEl.id)) return;

      const priority = parseInt(htmlEl.getAttribute('data-elastic-priority') || '0', 10);
      const minWidth = parseInt(htmlEl.getAttribute('data-elastic-min') || '300', 10);
      const idealWidth = parseInt(htmlEl.getAttribute('data-elastic-ideal-w') || '400', 10);
      const idealHeight = parseInt(htmlEl.getAttribute('data-elastic-ideal-h') || '300', 10);

      this.registerNode(htmlEl, minWidth, idealWidth, idealHeight, priority);
    });
  }

  private registerNode(htmlEl: HTMLElement, minWidth: number, idealWidth: number, idealHeight: number, priority: number): void {
    this.registry.set(htmlEl.id, htmlEl);
    
    // Force absolute positioning inside the parent layout canvas
    htmlEl.style.position = 'absolute';
    htmlEl.style.left = '0';
    htmlEl.style.top = '0';
    htmlEl.style.willChange = 'transform, width, height';

    const rect = htmlEl.getBoundingClientRect();

    this.worker.postMessage({
      type: 'REGISTER_NODE',
      payload: {
        id: htmlEl.id,
        width: rect.width,
        height: htmlEl.offsetHeight || idealHeight,
        idealWidth,
        idealHeight,
        minWidth,
        priority,
        flow: 'stack',
        rigid: false,
        stiffness: 0.18,
        damping: 0.78,
        mass: 1,
        radius: 100
      }
    });
  }

  public destroy(): void {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    this.registry.clear();
    this.worker.terminate();
  }

  private handleWorkerMessage(e: MessageEvent<WorkerMessage<'TICK_UPDATE'>>): void {
    if (e.data.type !== 'TICK_UPDATE') return;

    // Frame Dropping: If a previous frame hasn't rendered yet, immediately recycle it back to the worker
    if (this.pendingBuffer) {
      this.worker.postMessage({ type: 'RETURN_BUFFER', payload: this.pendingBuffer }, { transfer: [this.pendingBuffer.buffer] });
    }

    this.pendingBuffer = e.data.payload;

    if (!this.isRendering) {
      this.isRendering = true;
      requestAnimationFrame(this.renderFrame.bind(this));
    }
  }

  private renderFrame(): void {
    this.isRendering = false;
    const buffer = this.pendingBuffer;
    if (!buffer) return;
    this.pendingBuffer = null;

    let index = 0;
    let maxBottom = 0;
    let targetContainer: HTMLElement | null = this.containerElement;

    for (const [id, element] of this.registry) {
      if (index >= buffer.length) break;
      const x = buffer[index++];
      const y = buffer[index++];
      const w = buffer[index++];
      const h = buffer[index++];

      element.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0px)`;
      element.style.width = `${w.toFixed(2)}px`;
      element.style.height = `${h.toFixed(2)}px`;

      const bottom = y + h;
      if (bottom > maxBottom) {
        maxBottom = bottom;
      }

      if (!targetContainer && element.parentElement) {
        targetContainer = element.parentElement;
      }
    }

    if (targetContainer && maxBottom > 0) {
      targetContainer.style.position = 'relative';
      targetContainer.style.minHeight = `${Math.ceil(maxBottom + 32)}px`;
    }

    // Return buffer to worker for zero-copy pool loop (completing the VSync cycle)
    this.worker.postMessage({ type: 'RETURN_BUFFER', payload: buffer }, { transfer: [buffer.buffer] });
  }
}