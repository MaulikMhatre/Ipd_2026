# ⚡ Elastic Layout Engine

> **Continuous physics-driven off-thread UI layout simulation engine for zero-reflow 60 FPS web applications.**

[![npm version](https://img.shields.io/npm/v/@elastic-layout/core.svg?style=flat-square)](https://www.npmjs.com/package/@elastic-layout/core)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.4-blue.svg?style=flat-square)](https://www.typescriptlang.org/)
[![Size Limit](https://img.shields.io/badge/bundle%20size-4.5%20kB-brightgreen.svg?style=flat-square)](packages/core)

---

## 📖 Overview

**Elastic Layout** is a next-generation web layout engine designed to eliminate main-thread layout thrashing, browser reflow bottlenecks, and choppy UI stutter during dynamic data updates or high-frequency resizes.

Traditional browser layouts (CSS Grid, Flexbox) force synchronous geometry recalculations (**reflows**) whenever DOM node dimensions or text log streams fluctuate. **Elastic Layout** moves layout physics calculations off the main thread into a dedicated **Web Worker**. Using **Symplectic Velocity Verlet Integration**, **Poisson Expansion/Compression**, and **CSS Typed OM hardware acceleration**, it transforms web elements into smooth physical spring-damper particles operating at a locked **60+ FPS**.

---

## 🖼 Architecture

![Elastic Layout Engine Architecture](./docs/architecture.png)

```mermaid
graph TD
    subgraph MainThread["DOM Layer (Main Thread)"]
        DOM["HTML DOM Nodes ([data-elastic-node])"]
        MO["MutationObserver"]
        RO["ResizeObserver"]
        Bridge["ElasticEngineBridge"]
        Render["CSS Typed OM / GPU Renderer (translate3d)"]
    end

    subgraph TransferLayer["Zero-Copy Shared Pipeline"]
        Buf1["Float32Array Buffer Pool [x, y, w, h]"]
    end

    subgraph WorkerThread["Physics Layer (Web Worker Thread)"]
        Worker["physics.worker.ts"]
        Solver["Symplectic Velocity Verlet Integrator"]
        Poisson["Poisson Packing & Flex-Wrap Solver"]
        Sleep["Kinetic Energy Sleep Engine (<1e-5 J)"]
    end

    DOM -->|Scan Attributes| MO
    MO -->|Register/Unregister| Bridge
    RO -->|UPDATE_CONTAINER| Bridge
    Bridge -->|Transfer Buffer| Worker
    Worker -->|Velocity & Force Step| Solver
    Solver -->|Row Packing & Aspect Ratios| Poisson
    Poisson -->|Check Kinetic Energy| Sleep
    Worker -->|TICK_UPDATE (Transferable Buffer)| Bridge
    Bridge -->|Direct GPU Composite| Render
    Render -->|Recycle Buffer| Buf1
```

---

## ✨ Key Features

- 🏎 **Zero-Reflow Off-Thread Physics**: Calculates element positions inside a Web Worker. Avoids triggering browser layout calculations (`reflow`) on the main thread.
- ⚡ **Zero-Copy Memory Pipeline**: Uses `Transferable` `Float32Array` typed arrays to pass packed spatial vectors (`[x, y, width, height]`) back and forth between threads with 0 garbage collection (GC) pauses.
- 🎨 **CSS Typed OM & GPU Composite Acceleration**: Positions elements using `CSSTransformValue` and `translate3d()`, routing all rendering directly to GPU compositing layers.
- 🏷 **Declarative HTML Data Attributes**: Tag any DOM element with `data-elastic-node`, `data-elastic-priority`, `data-elastic-min`, etc., for instant physics auto-binding.
- 📐 **Poisson Compression & Aspect Ratio Locking**: Intelligently expands or compresses nodes within viewport bounds while preserving minimum sizes and ideal aspect ratios.
- 💤 **Kinetic Energy Sleep Engine**: Automatically pauses physics loops when total system kinetic energy drops below $10^{-5}$ Joules, minimizing battery and CPU usage.
- 📊 **Telemetry & Benchmark Suite**: Includes live FPS monitors, dropped-frame detectors, network load stress simulators, and WebGL/WebGPU hardware detection.

---

## 📦 Installation

```bash
# Using pnpm
pnpm add @elastic-layout/core

# Using npm
npm install @elastic-layout/core

# Using yarn
yarn add @elastic-layout/core
```

---

## 🚀 Quick Start

### 1. Declarative HTML Setup

Simply add `data-elastic-*` attributes to elements inside your layout container:

```html
<main id="app-viewport" style="position: relative; width: 100%;">
  <!-- Priority 1 Node -->
  <div class="card" 
       data-elastic-node="true" 
       data-elastic-priority="1" 
       data-elastic-min="240" 
       data-elastic-ideal-w="320" 
       data-elastic-ideal-h="180">
    <h2>BTC / USD</h2>
    <p class="price">$64,230.50</p>
  </div>

  <!-- Priority 2 Node -->
  <div class="card" 
       data-elastic-node="true" 
       data-elastic-priority="2" 
       data-elastic-min="300" 
       data-elastic-ideal-w="450" 
       data-elastic-ideal-h="250">
    <h2>System Telemetry</h2>
    <p>CPU: 45% | MEM: 16GB</p>
  </div>
</main>
```

### 2. Instantiate the Engine Bridge

Import and connect `ElasticEngineBridge` with the off-thread physics worker:

```typescript
import { ElasticEngineBridge } from '@elastic-layout/core';
import workerUrl from '@elastic-layout/core/worker?worker&url';

// Initialize engine bridge
const engine = new ElasticEngineBridge(workerUrl);

// The engine automatically observes DOM insertions, removals, and viewport resizes!
```

---

## 📑 Data Attributes & API Reference

### Declarative HTML Attributes

| Attribute | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `data-elastic-node` | `boolean` | `false` | Enables Elastic Layout tracking on the DOM element. |
| `data-elastic-priority` | `number` | `0` | Packing priority order (lower numbers packed first). |
| `data-elastic-min` | `number` (px) | `300` | Hard minimum width bound for the component. |
| `data-elastic-ideal-w` | `number` (px) | `400` | Target ideal width during relaxed layout equilibrium. |
| `data-elastic-ideal-h` | `number` (px) | `300` | Target ideal height during relaxed layout equilibrium. |
| `data-elastic-flow` | `string` | `'stack'` | Flow strategy (`'stack'`, `'shrink'`, `'wrap'`, `'fixed'`). |
| `data-elastic-rigid` | `boolean` | `false` | Sets element rigidity (disables soft spring deformation). |

### Programmatic Types (`NodeConstraints`)

```typescript
export interface NodeConstraints {
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
  flexibility?: number;     // 0 = rigid, 1 = fluid
  poissonRatio?: number;    // Multi-axis strain elasticity
  yieldStressLimit?: number;// Force override limit before snap
  aspectRatio?: { ratio: number; strict?: boolean };
  clearancePadding?: number;
}
```

---

## 🛠 Project Structure & Demos

This repository is structured as a monorepo containing the engine core and interactive demonstration applications:

```
elastic-layout/
├── docs/
│   └── architecture.png           # Architecture diagram asset
├── examples/
│   ├── simple-demo/               # Basic physics & layout demonstration
│   │   ├── index.html
│   │   ├── main.ts
│   │   └── vite.config.ts (Port 5173)
│   └── telemetry-dashboard/       # High-frequency trading & GPU load dashboard
│       ├── index.html
│       ├── main.ts
│       └── vite.config.ts (Port 5174)
└── packages/
    └── core/                      # Engine core package (@elastic-layout/core)
        ├── src/
        │   ├── main/EngineBridge.ts
        │   ├── worker/physics.worker.ts
        │   └── shared/types.ts
        └── tsup.config.ts
```

### Running Examples Locally

```bash
# Build core package
pnpm build

# Launch Simple Demo (http://localhost:5173)
pnpm dev:simple

# Launch Telemetry & GPU Dashboard (http://localhost:5174)
pnpm dev:telemetry
```

---

## 🧪 Telemetry & GPU Performance Benchmarking

The **Telemetry Dashboard** (`pnpm dev:telemetry`) includes built-in stress testing tools:

1. **Simulate Network Load**: Triggers high-frequency ticker updates, GPU node cluster load simulations (`GPU0`–`GPU3`), and height-expanding log injections.
2. **Resize Stress Test**: Oscillates container width dynamically at 60 Hz to measure spring response times and frame drop metrics.
3. **Engine Mode Toggle**: Switch between **CSS Native (Reflow)** and **Elastic (Off-Thread)** to observe real-time FPS comparison.
4. **Hardware GPU Detection**: Automatically detects browser WebGL/WebGPU graphics hardware (`WEBGL_debug_renderer_info`) and displays GPU render specs directly in the interface console.

---

## 📄 License

[MIT License](LICENSE) © 2026 Elastic Layout Team
