# Platform, Reach and Web-Native Engine Strategy

**Status:** Strategic architecture decision  
**Version:** 1.0  
**Date:** 3 August 2026  
**Supersedes:** The previous recommendation to build the core game as a Godot project with a web export

---

## Executive Decision

To maximise reach, the product should be built as a **web-native, installable Progressive Web App**, using **Three.js as the 3D rendering foundation** and a **custom TypeScript game and learning engine** built specifically for the needs of the adaptive mathematics platform.

The strategic direction is:

> **Build a custom web-native learning-game engine around Three.js; distribute it instantly through the browser; store learner data locally by default; support offline installation as a PWA; and offer optional private synchronisation for families who want multi-device convenience.**

This decision replaces the earlier proposal to make Godot the primary application runtime.

Three.js should not be treated as a complete game engine. It is a lightweight, cross-browser 3D library providing renderers, scenes, cameras, materials, animation and asset support. The project will build the remaining application, learning and game systems as modular TypeScript components.

The result should feel like a polished animal-care game to the child, while remaining a normal, accessible web application underneath.

---

## Why the Strategy Has Changed

The original platform proposal correctly prioritised:

- immediate web access;
- local-first learner data;
- offline use;
- optional synchronisation;
- privacy and family ownership;
- broad device compatibility;
- freedom from compulsory accounts.

Those priorities remain unchanged.

The change concerns the technology used to deliver them. The research and design process has increasingly shown that the defining value of the product is not a conventional game-engine feature set. Its defining systems are:

- the mathematical curriculum and task ontology;
- the multidimensional learner model;
- misconception hypotheses and diagnostic tasks;
- spaced retrieval and adaptive scheduling;
- digital manipulatives and representation transitions;
- accessibility adaptations;
- ethical motivation and session management;
- mathematical content generation and validation;
- durable-learning and transfer measurement;
- local-first learner ownership.

These systems are application and data architecture problems as much as game-development problems. A web-native stack gives them direct access to browser standards, accessible HTML interfaces, local databases, web testing tools, analytics controls and ordinary application infrastructure.

Three.js then supplies the visual, animated animal world without forcing the rest of the product to live inside a compiled game-engine canvas.

---

## The Product Is a Web Application With a Game World

The intended product is best described as:

> **A web-native adaptive mathematics platform presented through an engaging animal-care game world.**

It is not primarily:

> A conventional 3D game into which mathematics exercises are inserted.

This distinction matters because it determines the architecture.

The child-facing experience may include:

- animated animals;
- habitats and care spaces;
- food, water and equipment;
- mathematical manipulatives embodied as world objects;
- exploration and lightweight character movement;
- visual consequences and relationships;
- playful task transitions;
- sound, narration and expressive feedback.

At the same time, the wider product requires:

- accessible instructions and alternative controls;
- parent and teacher views;
- account-free learner profiles;
- backup and restore;
- privacy settings;
- learning reports;
- task-authoring and validation tools;
- research and telemetry consent;
- subscriptions or licensing if commercialised;
- content deployment and versioning;
- robust automated testing.

A web-native application can provide all of these through one coherent platform rather than dividing the child’s game from a separate management website.

---

## What “Custom Engine” Means

The project should **not** attempt to build a graphics renderer from scratch or fork Three.js unnecessarily.

The custom engine is the set of reusable systems built above Three.js and the browser platform.

It should include:

### Rendering and World Layer

- Three.js scene management;
- cameras and responsive viewports;
- lighting and environment presets;
- glTF asset loading;
- animation state management;
- object pooling and instancing;
- picking, raycasting and spatial interaction;
- visual effects and feedback;
- performance-quality tiers;
- asset lifecycle and disposal.

### Interaction Layer

- pointer, touch, mouse, keyboard and switch-compatible input;
- tap, select, drag, arrange, pour, group and measure interactions;
- equivalent non-drag alternatives;
- focus and selection state;
- undo, retry and safe experimentation;
- input abstraction independent of the rendered object;
- deterministic event recording for learner evidence.

### Learning Core

- curriculum and task ontology;
- learner-state estimation;
- misconception evidence;
- confidence and uncertainty updates;
- adaptive task selection;
- review scheduling and retrieval practice;
- representation progression;
- scaffolding selection and fading;
- transfer probes;
- session and motivation rules.

### Content Runtime

- declarative task templates;
- procedural parameter generation;
- mathematical validators;
- distractor generation;
- difficulty and incidental-demand metadata;
- activity versioning;
- authored and generated content pipelines;
- deterministic replay from a task seed;
- quarantine and rollback of defective content.

### Accessibility Layer

- semantic HTML controls and instructions;
- captions and narration;
- keyboard and assistive-technology navigation;
- reduced-motion and reduced-stimulation modes;
- scalable text and high-contrast presentation;
- motor-access alternatives;
- configurable timing;
- accessible parallel representations of canvas interactions.

### Persistence and Ownership

- IndexedDB learner storage;
- transactional saves and recovery points;
- schema migrations;
- encrypted backup and restore;
- optional encrypted synchronisation;
- deletion and data export;
- offline asset caching;
- device and storage-health checks.

### Developer and Research Tooling

- activity inspector;
- task replay;
- evidence-event viewer;
- learner-state debugger;
- accessibility-demand auditing;
- automated mathematical property tests;
- visual regression tests;
- performance profiling;
- experiment and feature-flag controls.

---

## Why Three.js Is the Right Rendering Foundation

Three.js describes itself as an easy-to-use, lightweight, cross-browser, general-purpose JavaScript 3D library. It provides WebGL and WebGPU renderers while remaining directly embedded in an ordinary webpage.

This creates several strategic advantages.

### 1. Immediate, Frictionless Reach

A browser version can be opened from a link without requiring an app-store visit, installation approval, account creation or platform-specific package.

This supports:

- parents trying the game immediately;
- teachers opening it on managed devices;
- children using Chromebooks and low-cost laptops;
- demonstrations embedded in the public website;
- instant sharing between families;
- trials launched from QR codes, newsletters or school portals;
- identical deployment across operating systems.

Progressive Web Apps preserve ordinary web discoverability and linkability while adding installation and offline capabilities. This gives the game two modes of access from the same codebase:

1. open instantly as a website;
2. install to the home screen and use it like an application.

### 2. A Real Web Interface Around the 3D World

Three.js renders into an HTML canvas, but the rest of the application can remain standard HTML and CSS.

This means that:

- instructions can be selectable, scalable text;
- buttons can be real browser controls;
- focus order can be managed explicitly;
- keyboard navigation can use established web conventions;
- screen-reader labels can be attached to interactive alternatives;
- settings can be normal accessible forms;
- parent reports can use ordinary tables and charts;
- subscriptions, backups and account controls do not need to be recreated inside a game UI.

The canvas remains a visual presentation layer rather than becoming the only interface.

This is especially important because the accessibility research concluded that children must be offered alternative routes when dragging, timing, visual density, language or motor demands obscure their mathematical competence.

### 3. Direct Access to the Browser Platform

A web-native application can use browser capabilities without an engine bridge:

- IndexedDB for structured local learner data;
- Cache Storage and service workers for offline assets;
- the Storage Manager API for persistence status and requests;
- Web Audio and speech facilities;
- file import and export for learner backups;
- web workers for background computation;
- responsive layout and device adaptation;
- standard cryptographic APIs;
- mature browser testing and automation tools.

This reduces integration boundaries around the systems that matter most to the product.

### 4. Modular Loading and Fast First Use

The application can load only the minimum shell, starter habitat and first activities required to begin.

Further content can be downloaded in the background or when needed:

- additional animals;
- new habitats;
- optional narration packs;
- higher-resolution assets;
- advanced mathematical domains;
- parent-report modules;
- authoring and diagnostic tools.

This makes it possible to optimise for a rapid “click to first meaningful interaction” rather than requiring the entire game world to be loaded at startup.

Three.js supports glTF assets and common compression-related extensions, allowing a modern Blender-to-web asset pipeline.

### 5. Rendering Technology Can Evolve Independently

Three.js currently provides an established WebGL renderer and a newer WebGPU renderer. The project should initially target the most reliable widely supported path and treat WebGPU as an enhancement rather than a requirement.

Because the learning engine is separated from rendering, improvements to the renderer, materials or visual quality should not require changes to learner state, task logic or save data.

### 6. Freedom to Build Only What the Product Needs

A general-purpose game engine supplies many systems, but it also imposes its own runtime, scene model, export process and UI conventions.

The proposed product does not require every conventional game feature. A purpose-built framework can focus on:

- small, high-quality interactive habitats;
- deterministic mathematical interactions;
- strong accessibility;
- reliable evidence recording;
- procedural task construction;
- low-end device performance;
- rapid web deployment.

This can produce a smaller and more understandable architecture than adapting a full game engine around an unusually sophisticated learning platform.

### 7. Permissive Open-Source Foundation

Three.js is released under the MIT licence. This permits commercial use, modification and redistribution while avoiding dependence on a proprietary engine vendor.

That supports both mainstream commercial distribution and the project’s freedom-native principles.

---

## Supporting Reach Beyond Freedom-Native Users

The technology should embody privacy and autonomy without requiring ordinary families to understand a specialist philosophy.

The mainstream experience should be:

1. Follow a link.
2. Start playing without an account.
3. Continue on the same device automatically.
4. Install the game when useful.
5. Receive a clear reminder to back up valuable progress.
6. Optionally synchronise across family devices.

Public-facing benefits can be expressed simply:

- starts instantly;
- works on most devices;
- no adverts;
- no account required to begin;
- works offline after installation;
- progress belongs to the family;
- easy backup and deletion;
- optional multi-device use;
- no sale of children’s data;
- healthy, non-manipulative engagement.

The same architecture can still serve highly privacy-conscious users through:

- local-only profiles;
- documented backup formats;
- offline use;
- optional self-hosting later;
- no mandatory identity provider;
- no compulsory telemetry;
- open standards and portable data.

The project therefore does not need to choose between mainstream reach and freedom-native principles. The principles become a product-quality advantage rather than a niche onboarding requirement.

---

## Local-First Data Remains the Default

The move to Three.js does not alter the local-first strategy. It strengthens it by giving the application direct control over browser storage.

The learner model may contain sensitive inferred information, including:

- mathematical knowledge estimates;
- misconceptions and competing explanations;
- retrieval strength and review schedules;
- reading and language support preferences;
- motor and sensory adaptations;
- response times and hint dependence;
- confidence, persistence and frustration signals;
- world and animal progress.

The primary learner record should live locally in IndexedDB.

IndexedDB is designed for persistent structured browser data and can support rich offline applications. The game should use it for learner state rather than relying on small synchronous key-value stores.

### Storage Requirements

The persistence system should provide:

- transactional writes;
- checksums or integrity validation;
- an immutable previous recovery point;
- schema and content versions;
- migration testing;
- explicit storage-health checks;
- safe handling of multiple open tabs;
- deterministic conflict handling;
- periodic backup reminders;
- export and restore.

### Persistent Storage Requests

The application should check whether its browser storage has been granted persistent status and request it when appropriate.

Browser permission is not guaranteed. The interface must therefore distinguish between:

- local storage currently available;
- storage confirmed persistent;
- storage that may be evicted under pressure;
- private-browsing or restricted conditions;
- failed storage.

The game should never imply that a browser-local save is indestructible.

### Clear Family-Facing Language

A suitable message is:

> **Progress is saved privately on this device. Create a backup or turn on optional synchronisation to protect it if this device is lost or its browser data is cleared.**

---

## Progressive Web App Strategy

The game should be released as an installable PWA from the beginning rather than retrofitted later.

The PWA should provide:

- a web app manifest;
- a home-screen icon;
- standalone display mode;
- a controlled orientation where appropriate;
- service-worker asset caching;
- an offline startup path;
- staged asset downloads;
- safe update activation;
- version compatibility checks;
- clear storage and installation status.

A PWA remains a normal website in browsers that do not support or expose installation. This progressive enhancement is central to maximising reach.

### Offline Behaviour

The application shell, learning core, current habitat and a meaningful set of activities should work without a connection after initial installation.

The offline design should not require every asset to be cached immediately. Content can be divided into packs and prioritised by likely use.

The application must distinguish:

- code and shell assets in Cache Storage;
- learner state in IndexedDB;
- optional downloaded content packs;
- synchronised encrypted backups;
- temporary caches safe to evict.

### Updates

Updates must not corrupt a learner save or strand an offline user.

The deployment system should:

- version application code, task schemas and assets separately;
- keep the previous working shell until the replacement is complete;
- migrate learner data transactionally;
- allow rollback of defective tasks;
- avoid silently changing the meaning of an existing task-template identifier.

---

## Accessibility as an Architectural Advantage

A custom Three.js engine must be deliberately designed so that the 3D canvas is never the only route to essential information or action.

The architecture should follow a **dual-layer interaction model**:

### Visual World Layer

The child sees and manipulates animals, food, containers, groups, paths, enclosures and other mathematical objects through Three.js.

### Semantic Interaction Layer

The application exposes equivalent or complementary controls using HTML, text, audio and accessible focusable elements.

Examples include:

- tap-to-select followed by tap-to-place instead of dragging;
- increment and decrement controls for quantities;
- a structured list of objects currently in the scene;
- spoken and animated demonstrations;
- captions for narration;
- keyboard-operable alternatives;
- reduced-motion feedback;
- simplified visual layouts;
- adjustable response timing;
- explicit “show me another way” controls.

The goal is not to duplicate every visual flourish in text. It is to preserve the same mathematical opportunity through more than one usable interaction route.

WCAG guidance requires alternatives for non-text content and supports alternative presentations and input methods. The web-native architecture makes these requirements more achievable than an application whose full interface exists only inside a game canvas.

---

## Proposed Technical Architecture

```text
Web Application Shell
├── routing and screens
├── PWA installation and updates
├── family and learner profiles
├── privacy, backup and sync controls
├── parent/teacher reporting
└── HTML accessibility layer

Custom Learning-Game Engine
├── runtime and activity lifecycle
├── event bus and deterministic state
├── input abstraction
├── interaction primitives
├── audio and narration
├── scene/activity orchestration
└── performance and quality management

Learning Core
├── curriculum/task ontology
├── learner model
├── misconception model
├── adaptive scheduler
├── retrieval system
├── scaffolding and fading
├── accessibility adaptation
├── motivation/session model
└── transfer and validation probes

Content System
├── authored task templates
├── procedural generators
├── mathematical validators
├── content metadata
├── asset manifests
├── versioning and migrations
└── QA and quarantine pipeline

Presentation
├── Three.js renderer
├── scenes, cameras and lighting
├── glTF models and animation
├── visual manipulatives
├── animal behaviours
└── effects and feedback

Persistence
├── IndexedDB local learner records
├── recovery points
├── encrypted export/import
├── optional encrypted sync
└── minimised opt-in telemetry
```

### Core Architectural Rule

> **The learning state must never depend on a Three.js object or scene instance.**

The renderer should display application state, not own it.

This makes it possible to:

- test mathematics without graphics;
- replay a learner interaction deterministically;
- replace a visual representation without changing the task;
- offer accessible alternative interfaces;
- render the same task in 2D, 3D or text;
- migrate to another renderer later if necessary;
- run validators and simulations in Node.js.

---

## Recommended Technology Direction

The exact libraries should remain replaceable, but the baseline stack should be:

- **TypeScript** for the complete application and learning core;
- **Three.js** for 3D rendering;
- a modern ES-module build system;
- standard HTML and CSS for application and accessibility UI;
- **IndexedDB** through a small well-tested persistence abstraction;
- service workers for offline operation;
- Web Workers for expensive learner-model or content-validation work where useful;
- glTF 2.0 for 3D scenes and animated assets;
- browser-native testing plus headless end-to-end testing;
- schema validation for tasks, saves and content manifests.

The project should avoid coupling itself to a large frontend framework until a prototype demonstrates that one is necessary. A framework may help with parent dashboards and application state, but the learning core and Three.js runtime should remain framework-independent.

---

## Performance and Device Reach

Maximising theoretical browser compatibility is not enough. The game must work well on the devices families and schools actually possess.

The engine should be designed for:

- modest Chromebooks;
- older iPads;
- budget Android tablets;
- integrated laptop graphics;
- touchscreens with inconsistent pointer behaviour;
- intermittent connectivity;
- limited free storage;
- low-memory browser tabs.

### Performance Principles

- Prefer small, bounded scenes over a seamless open world.
- Use low-poly stylised assets with strong silhouettes.
- Use compressed textures and appropriately sized texture atlases.
- Use instancing and object pooling for repeated objects.
- Limit real-time shadows and expensive post-processing.
- Provide automatic quality tiers.
- Pause rendering when the application is not visible.
- Dispose of unused GPU resources explicitly.
- Load the first playable activity before optional cosmetic assets.
- Use performance budgets for download size, memory, draw calls and frame time.
- Test touch latency and interaction correctness, not only frame rate.

The visual target should be charming, expressive and readable rather than technically maximal.

---

## Native and App-Store Reach

Choosing Three.js does not prohibit app-store distribution.

The initial priority is direct browser and PWA distribution because that provides the lowest-friction reach. Later options include:

- publishing the PWA through supported store packaging routes;
- using a thin native wrapper where store presence is commercially valuable;
- providing dedicated integrations only when browser capabilities are genuinely insufficient;
- maintaining an APK-style route for users who prefer direct installation.

A wrapper should not fork the learning core or create a separate save format. It should host the same web application and preserve data portability.

True native development should be considered only if evidence shows that a strategically important capability cannot be delivered acceptably through the web platform.

---

## Major Risks and Mitigations

### Risk 1: Rebuilding Too Much of a Game Engine

Three.js does not provide a complete game framework. The project could lose time rebuilding generic systems.

**Mitigation:**

- define the narrow engine scope;
- use established small libraries selectively;
- prioritise reusable interaction primitives;
- avoid building general-purpose physics or open-world systems;
- keep scenes bounded and authored around learning activities;
- prototype the most demanding interaction early.

### Risk 2: Web Performance on Lower-End Devices

Rich 3D scenes can perform poorly on old tablets and school hardware.

**Mitigation:**

- set explicit low-end device targets;
- use stylised low-complexity art;
- provide quality tiers and 2D fallbacks where necessary;
- maintain strict asset and memory budgets;
- include real devices in continuous testing.

### Risk 3: Browser Storage Loss

Local browser data can be cleared or evicted.

**Mitigation:**

- request persistent storage;
- verify storage health;
- maintain recovery points;
- provide visible backup and restore;
- offer optional encrypted synchronisation;
- communicate the risk honestly.

### Risk 4: Canvas Accessibility

A purely canvas-based game would remain difficult for some learners and assistive technologies.

**Mitigation:**

- make HTML the application interface;
- maintain a semantic interaction layer;
- design alternatives alongside each interaction primitive;
- audit accessibility at task-template level;
- validate with disabled children and accessibility specialists.

### Risk 5: Browser Differences

Audio, touch input, PWA installation, storage and rendering can vary across browsers.

**Mitigation:**

- use capability detection rather than browser assumptions;
- establish a supported-browser matrix;
- test Safari/iPadOS early;
- provide clear degraded modes;
- avoid making experimental APIs mandatory.

### Risk 6: Three.js Release Churn

Three.js evolves frequently and maintains migration guidance between releases.

**Mitigation:**

- pin exact versions;
- isolate Three.js behind a rendering adapter;
- upgrade deliberately rather than automatically;
- maintain visual and interaction regression tests;
- avoid depending unnecessarily on experimental features.

### Risk 7: Custom Architecture Becomes Unmaintainable

A bespoke engine can accumulate inconsistent systems.

**Mitigation:**

- define subsystem contracts;
- use typed schemas and events;
- keep learning logic renderer-independent;
- write architecture decision records;
- enforce automated tests;
- favour composition and data-driven templates over scene-specific code.

---

## Delivery Roadmap

### Phase 0: Architecture Spike

Build one complete vertical slice containing:

- one animal and small habitat;
- one mathematically meaningful care activity;
- touch and mouse interaction;
- an equivalent non-drag interaction;
- HTML instructions and controls;
- local learner-state persistence;
- offline PWA installation;
- asset loading and animation;
- deterministic event logging;
- performance tests on a modest Chromebook, iPad and Android tablet.

The purpose is to prove the architecture, not to create broad content.

### Phase 1: Custom Engine Foundation

- activity lifecycle;
- scene and asset management;
- core interaction primitives;
- semantic accessibility layer;
- learner event schema;
- IndexedDB save system;
- backup and restore;
- service-worker updates;
- testing and developer inspection tools.

### Phase 2: Learning-System Integration

- curriculum/task ontology;
- adaptive learner discovery;
- misconception evidence;
- spaced retrieval;
- scaffolding and representation progression;
- session and motivation system;
- accessibility adaptations;
- transfer probes.

### Phase 3: Private Family Testing

- a small set of deeply validated activities;
- several animal-care loops;
- local-only learner profiles;
- optional research telemetry;
- usability and accessibility testing;
- task-quality review;
- browser/device compatibility work.

### Phase 4: Public Web Launch

- instant browser trial;
- installable offline PWA;
- parent area;
- backup and restore;
- clear privacy controls;
- optional account and encrypted synchronisation;
- staged content delivery;
- safe update and rollback pipeline.

### Phase 5: Wider Distribution

- school deployment features;
- app-store packaging where beneficial;
- direct-install route where appropriate;
- multi-device family features;
- optional self-hosting or community distribution strategy;
- continued empirical validation of learning and transfer.

---

## Architecture Acceptance Criteria

The Three.js strategy should remain the chosen platform only if the vertical slice demonstrates that:

1. A new user can begin a meaningful activity rapidly from a link.
2. The game operates acceptably on defined low-end target devices.
3. Touch, mouse and keyboard interactions are reliable.
4. Essential activities have accessible non-drag alternatives.
5. The learner model runs independently of the renderer.
6. Progress works offline and survives ordinary browser restarts.
7. Backup and restore can move a learner between devices.
8. Updates do not invalidate existing saves.
9. The 3D asset workflow is practical for ongoing content production.
10. Automated tests can validate task mathematics without launching the renderer.
11. The engineering cost of the custom framework remains proportionate to the product.

If these criteria are not met, the project should reconsider a hybrid or conventional engine approach before substantial content production.

---

## Final Strategic Position

The project should optimise for **reach without surrendering ownership**.

A Three.js-based web-native application provides the strongest route to that goal because it can be:

- opened instantly;
- shared through a link;
- installed as a PWA;
- used offline;
- accessed across mainstream family and school devices;
- integrated with accessible HTML interfaces;
- supported by local-first storage;
- developed and tested as a modular learning application;
- packaged for other distribution channels later;
- built on a permissively licensed open-source renderer.

The custom engine must remain deliberately narrow. Its purpose is not to compete with general game engines. Its purpose is to provide exactly the interaction, accessibility, learning, content and persistence systems this mathematics game requires.

The decision to freeze is:

> **The product will be built as a TypeScript web application and installable PWA. Three.js will provide the 3D rendering and animation foundation. A custom, renderer-independent learning-game engine will manage activities, interactions, adaptive learning, accessibility, content and local-first persistence. Browser access will be the primary distribution route, with optional encrypted synchronisation and later store packaging where it meaningfully increases reach.**

---

## Supporting Sources

1. [Three.js Fundamentals](https://threejs.org/manual/en/fundamentals.html) — explains Three.js as a JavaScript 3D library rendering to a canvas through WebGL.
2. [Three.js project README](https://github.com/mrdoob/three.js/) — describes the project as lightweight, cross-browser and general-purpose, with WebGL and WebGPU renderers.
3. [Three.js MIT licence](https://github.com/mrdoob/three.js/blob/dev/LICENSE) — confirms permissive commercial use, modification and redistribution.
4. [Three.js WebGPURenderer guide](https://threejs.org/manual/en/webgpurenderer) — documents the newer renderer and the continuing role of WebGL compatibility.
5. [Three.js GLTFLoader documentation](https://threejs.org/docs/pages/GLTFLoader.html) — documents glTF 2.0 loading and supported compression and material extensions.
6. [MDN: What is a Progressive Web App?](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/What_is_a_progressive_web_app) — explains linkability, installability and service-worker-backed application behaviour.
7. [MDN: Making PWAs installable](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable) — documents manifests and progressive installation behaviour.
8. [MDN: Offline and background operation](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation) — covers service workers and offline application operation.
9. [MDN: Using IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB) — describes persistent structured browser storage and offline use.
10. [MDN: StorageManager.persist()](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist) — documents requesting persistent browser storage and its browser-controlled result.
11. [W3C: WCAG 2 Overview](https://www.w3.org/WAI/standards-guidelines/wcag/) — provides the governing web accessibility standard.
12. [W3C: Understanding Text Alternatives](https://www.w3.org/WAI/WCAG22/Understanding/text-alternatives.html) — explains equivalent information and functionality for non-text content and alternative input/presentation routes.
