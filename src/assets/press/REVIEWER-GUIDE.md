# Tapeout PT3 — Independent Technical Reviewer Guide

**Revision:** `PT3-20261229.3`  
**Base Commit:** `9c09128` (+ website/web-embed polish; see `BUILD.json` inside your archive for exact `sourceId`)  
**Developer:** Dream Rocket Design (`marcelle.j@dreamrocketdesign.com`)  
**Website:** https://www.playtapeout.com  

> This guide is written for hardware journalists, engineering reviewers, and educators evaluating Tapeout independently. Every claim, circuit, and benchmark command below can be reproduced on your own machine without developer intervention.

---

## 1. Build Editions at a Glance

Tapeout ships distinct build-time editions so playtesters, demo players, and technical reviewers know exactly what is included:

| Build Flag / Edition | Campaign Scope | Key Capabilities & Intentional Locks | Intended Audience |
| --- | --- | --- | --- |
| **Browser Sample** (`/play/`) | 33 levels (earlier Switches & Numbers campaign) | Single-threaded WebAssembly (WebGPU / WebGL 2), browser IndexedDB saves, touch + mouse/keyboard. **No** Sandbox, Assemble, chip sign-off, native JIT codegen, or hardware I/O. | Public instant web preview |
| `--playtest-build` (**PT3 Playtest**) | 49 levels (1/4 of planned 196-level campaign, through `c4-gates`), 3 chapter exams | Core tape/logic/silicon workbench, W14 build tools, selected layouts, tapeout peek. Assemble tab & sign-off locked. | Public PT3 playtesters |
| `--demo-build` (**Demo**) | 98 levels (first half, through `co-snake`), 7 chapter exams | Full console creation, Art/Sound/Scene/Code/Play layouts, cartridges, Assemble; second-half unlocks remain locked. | Upcoming free desktop demo |
| `--complete-build` (**Complete / Reviewer**) | All 148 currently implemented levels, 13 exams, full examples | Everything enabled: Silicon, Logic, Assemble + KiCad/Gerber PCB export, 8-bit console, 32-bit RISC-V Linux boot, Pixel-4 GPU, Quad-Core 64-bit, Apogee. | Internal & authorized technical reviewers |

---

## 2. Five-Minute Introduction

### What Tapeout Is
Tapeout is a digital-logic and computer-architecture sandbox/game built on a custom high-speed four-state (`0`, `1`, `X`, `Z`) simulator in .NET 10 / BRUTAL. Instead of placing abstract boxes connected by rubber-band lines, you lay conductive **tape** and **gate tape** directly on a board. Gates are formed where gate tape crosses signal tape; completed boards wrap into reusable chips whose internals can always be opened and inspected down to individual transistors.

### Navigating the Interface
- **Mouse + Keyboard:** Drag to lay orthogonal tape (`Alt` for free angle, `F` to flip bend direction, `Right-click`/`Esc` to back up one corner); scroll to zoom; middle/right-drag to pan; `Space` to run/pause the clock; `B` for paint brush (`C` for color wheel, `I` to sample); `Ctrl/Cmd+Z` for single-step undo of entire strokes or drags.
- **Keyboard-only & Gamepad:** Every workbench tool, layout, and W14 multi-lane/block tool works via keyboard-only navigation (`J` jumps between regions/controls) and standard gamepads.
- **Layouts:** Switch between **Simple**, **Code**, **Memory**, **Art**, **Scene**, **Sound**, **Debug**, and **Play** from the top layout grid, or create and save custom layouts.

### Try Your First Circuit (2 Minutes)
1. Launch Tapeout and open **Campaign → Switches → First Light** (`s1-first-light`).
2. Drag a strip of signal tape from the input switch to the output lamp. Observe live signal propagation stripes moving along the tape.
3. Advance to **Inverter** (`s1-not`) and **NAND** (`s1-nand`), then click **Verify** (or let self-checking levels auto-grade). Notice that when a circuit fails, Tapeout highlights the exact failing truth-table row rather than giving a generic error.

### Inspect a Real CPU or GPU (2 Minutes)
1. Return to **Home → Projects → Examples** (in Complete/Reviewer builds, or open `examples/Apogee/Apogee.tapeout` / `src/Editor/Examples/`).
2. Open **Pixel-4 GPU** (3,175 gates, 4 parallel lanes filling an 8×8 framebuffer) or **Apogee** (32-bit processor running a live flight program) or **Catch the Star** (playable 8-bit console game).
3. Double-click any blueprint chip to descend inside it — all the way down to individual gates and flip-flops. Nothing is faked in C#; the displayed pixels and scores come from simulated memory and registers.

### Run a Quick Benchmark (1 Minute)
From the repository root (`VirtualLogicSimulator/VirtualLogicSimulator`):
```bash
dotnet run -c Release --project benchmarks/VLS.Benchmarks/VLS.Benchmarks.csproj -- --workload apogee
```
This reopens `examples/Apogee/Apogee.tapeout`, executes both unoptimized (`WordOptimizations.None`) and optimized (`WordOptimizations.All`) paths, verifies identical `WriteHash`, `ProbeHash`, and per-interval pixel/memory/net checkpoints, and prints structured `tapeout.workload.v2` JSON.

---

## 3. 30-Minute Technical Walkthrough

Follow this sequence in a **Complete / Reviewer** build (`--complete-build` or `dotnet run -c Release --project VirtualLogicSimulator.csproj`):

| Time | Area | What to Do | Expected Observable Result |
| --- | --- | --- | --- |
| 0–4 min | **Silicon Bench (Transistors)** | Open *Silicon* mode on an inverter or switch level. Wire PMOS/NMOS transistors between `VDD`, `GND`, input `A`, and output `Y`. | Toggling `A` visually opens/closes transistor channels and drives `Y = !A`. |
| 4–8 min | **Logic Gates & W14 Build Tools** | Open a blank board in *Logic* mode. Use **Lane pencil** (2–16 parallel lanes), **Wire many pins**, **Pick whole signal**, and **Move/Copy block** ghost with rotation/mirror. Drag a chip with tape attached (W2c). | Attached ribbons dynamically route around obstacles and settle with damped-spring physics (instant under Reduced Motion); one Undo reverts the entire move. |
| 8–12 min | **Arithmetic & Reusable Blueprints** | Build or open **Half Adder** → **Full Adder** → **Calculator** (Chapter 2). Wrap a sub-circuit into a chip, instantiate it twice, then open one instance. | Pin widths match ribbons automatically; editing inside a chip updates its blueprint cleanly. |
| 12–17 min | **8-Bit Console & Studio Suite (W1–W12)** | Open **Catch the Star** or **Title Screen** (`src/Editor/Examples/`). Switch across **Art**, **Sound**, **Scene**, **Code**, and **Play** layouts. | Edit a sprite in **Art** or tune a jump constant live (W6) while the game runs; scrub backwards through minutes of play on the rewind deck (W5); click **Why this?** (W8) on any lit screen pixel to jump directly to the instruction that wrote it. |
| 17–21 min | **Assembly, Small C & Own Language** | Open **Code** layout. Compile and run a small program in Tapeout-8 Assembly, built-in **C (small)** (W12), and custom `my.lang` (W11). Export a `.tapecart` cartridge (W10) and open it in **Play**. | All three languages assemble to the simulated ROM and execute on the gate-level processor; `.tapecart` opens standalone without network access. |
| 21–25 min | **32-Bit RISC-V & Linux Boot** | Inspect the Chapter 7/C7 RISC-V core or run the C7 speed trial (`Relay32`, 9,907 gates, 833 flops). | Boots to a Linux shell in 28.6M clock edges (~19–56 s across three distinct core builds on Apple M1, well under the 2-minute target). |
| 25–28 min | **Reference vs Optimized Sim & Verification** | Run `--workload apogee --oracle` and `--workload relay32 --oracle`. | Both report exact match against the four-state reference simulator (`0` divergences across all checkpoints and memory banks). |
| 28–30 min | **Assemble Bench & PCB Export** | *(Demo/Complete builds)* Switch to **Assemble** mode, seat a chip onto a breadboard/PCB, run design-rule checks, and export Gerber/KiCad files. | Produces valid PCB layout/export artifacts; gracefully locked in `--playtest-build` and stripped from the Browser Sample. |

---

## 4. Advanced Benchmark Review & Methodology

### Reading the Performance Counters Honestly
Tapeout explicitly separates four fundamentally different metrics so reviewers are never misled by inflated headline numbers:

1. **Exact Evaluated Edges (`ExactEdges`):** Clock steps where the simulator actually evaluates the circuit transition logic for every step (reference or compiled word-level).
2. **Optimized Computational Execution (`WordOptimizations.All`):** Multi-word JIT/specialized transition kernels compiled from the user's netlist after structural register/arithmetic recovery. Every transition still computes the real state update; guard checks fall back to the exact simulator if a branch diverges, memory is self-modified, or external inputs change.
3. **Effective Clock Advancement (`ProjectedEdges`):** Cycles skipped in bulk when the entire machine (registers, RAM, and inputs) returns to an identical state (e.g., an idle waiting GPU or finished program loop). **Idle rates measure simulated clock advancement, NOT new frames or independent gate evaluations.**
4. **Setup & Verification Overhead (`SetupMs`, `ReplayMs`):** Time spent compiling/optimizing the netlist and verifying parity against the reference simulator before optimized execution touches the live board. Always consider `SetupMs` alongside steady-state `MedianEdgesPerSecond` and `P5EdgesPerSecond`.

### Exact Reproduction Commands

All commands run from `VirtualLogicSimulator/VirtualLogicSimulator`:

```bash
# 1. Active real-program workload (Apogee 32-bit processor, W key held, 0 projected/skipped edges)
dotnet run -c Release --project benchmarks/VLS.Benchmarks/VLS.Benchmarks.csproj -- --workload apogee

# 2. Four-state reference oracle parity checks (Apogee & Relay32)
dotnet run -c Release --project benchmarks/VLS.Benchmarks/VLS.Benchmarks.csproj -- --workload apogee --oracle
dotnet run -c Release --project benchmarks/VLS.Benchmarks/VLS.Benchmarks.csproj -- --workload relay32 --oracle

# 3. Raw exact-evaluated micro-benchmarks (1-thread gate sweeps, 0 steady-state GC allocation)
dotnet run -c Release --project benchmarks/VLS.Benchmarks/VLS.Benchmarks.csproj -- --runs 3

# 4. Sustained throughput check (e.g. 60 seconds, includes reload/verify in wall time)
dotnet run -c Release --project benchmarks/VLS.Benchmarks/VLS.Benchmarks.csproj -- --workload apogee --sustain 60
```

### Verified Reference Measurements (December 29, 2026)

#### A. Native Physical Hardware — Apple Silicon M1 (8 GB RAM, macOS 27.3.1, ARM64, .NET 10.0.14)
Raw files: `PT3-review/mac/bench-apogee.json`, `PT3-review/mac/bench-apogee-oracle.txt`, `PT3-review/mac/bench-relay32-oracle.txt`, `PT3-review/mac/bench-micro.txt`.

- **Workload:** `examples/Apogee/Apogee.tapeout` (`SaveHash`: `913635349fdf3892476d34ac318566ce057e2ca66e0aa65fa9e5978ad61a6af8`, `ProgramHash`: `84befebc58929479fdbb8cb5f2b44a7a7573b74988f5f46309614d69d5f70a1d`)
- **Deterministic Verification Hashes:** `WriteHash = E65BF5791420A708`, `ProbeHash = CBF29CE484222325` (100% identical across `None` and `All`, 10/10 checkpoints matched)
- **Measured Throughput (2,621,440 `ExactEdges`, `0` `ProjectedEdges`):**
  - `WordOptimizations.None / Auto`: **11.72M edges/s** median (P5: **11.12M edges/s**), Setup: **990.4 ms**
  - `WordOptimizations.All / Auto`: **38.19M edges/s** median (P5: **37.51M edges/s**), Setup: **547.6 ms** (**3.26× speedup**)
- **Four-State Reference Oracles:**
  - `apogee --oracle`: **PASS** — 11,774 nets, 3 banks, 1,179,648 ticks, 1,169,712 loop edges, 0 mismatches.
  - `relay32 --oracle`: **PASS** — 8,465 nets, 4 banks, 1,970,176 ticks, 1,908,127 loop edges, 0 mismatches.
- **Exact Evaluated 1-Thread Micro-Benchmarks (`--runs 3`, 0 B steady-state allocation):**
  - `adder-32` (160 gates): **1,495,148 sw/s** (191.4 M ops/s)
  - `wide-10k` (10,000 gates, depth 2): **10,564 sw/s** (101.8 M ops/s)
  - `narrow-10k` (10,000 gates, depth 10,000): **22,026 sw/s** (216.5 M ops/s)
  - `mixed-10k` (10,000 gates, depth 60): **10,560 sw/s** (105.8 M ops/s)
  - `clocked-10k` (10,000 gates, depth 94): **10,623 sw/s** (104.7 M ops/s)

#### B. Native Physical Hardware — Windows 11 Pro x86-64 (AMD Ryzen 5 3600, 32 GiB RAM, AMD Radeon RX 6600, .NET 10.0.14)
Raw report: `PT3-review/remote/DESKTOP-WIN-LINUX-REPORT.md` (host: `DESKTOP-U4128P7`, non-admin user, Adrenalin 26.8.1).

- **Deterministic Verification Hashes:** `WriteHash = E65BF5791420A708`, `ProbeHash = CBF29CE484222325` (**100% bit-identical to Apple M1 ARM64**, 10/10 checkpoints matched).
- **Measured Throughput (`ExactEdges = 524,288` per block, `0` `ProjectedEdges`):**
  - `WordOptimizations.None / Auto`: **5.80M edges/s** median (P5: **4.94M edges/s**), Setup: **1,505.5 ms**
  - `WordOptimizations.All / Auto`: **22.42M edges/s** median (P5: **21.84M edges/s**), Setup: **1,133.9 ms** (**3.86× speedup**)
- **Exact Evaluated 1-Thread Micro-Benchmarks (`--runs 3`, 0 B steady-state allocation, all 5 `Hash(D/O)` bit-identical to ARM64):**
  - `adder-32`: **500,909 sw/s** (72.6 M ops/s) | `wide-10k`: **7,510 sw/s** | `narrow-10k`: **7,549 sw/s** | `mixed-10k`: **7,304 sw/s** | `clocked-10k`: **6,992 sw/s**

#### C. Virtual Machine — Linux x86-64 (Ubuntu 24.04.5 LTS, VirtualBox 7.1.6, 1 vCPU, 4 GiB RAM, `llvmpipe` software GPU)
> **VM Performance Caveat:** The numbers below were measured inside a 1-vCPU VirtualBox guest with 3D acceleration disabled (`accelerate3d=off`, Mesa `llvmpipe`). They validate compatibility, JIT execution, and cross-platform determinism — **not** native physical Linux hardware performance.

- **Deterministic Verification Hashes:** `WriteHash = E65BF5791420A708`, `ProbeHash = CBF29CE484222325` (**100% bit-identical to both macOS ARM64 and Windows x86-64**).
- **Four-State Oracle (`apogee --oracle`, x86-64):** **PASS** — `tick=1,179,648`, 11,774 nets, 3 banks, 19 checkpoints, 1,169,712 loop edges, 15,378,291 IR bytes (identical to ARM64).
- **VM Measured Throughput (`0` `ProjectedEdges`):**
  - Native `dotnet run` (`All / Auto`): **10.82M edges/s** median (P5: **9.28M edges/s**), Setup: **1,714.4 ms**
  - Self-contained `linux-x64` (`None / Auto`): **3.81M edges/s** median (P5: **3.49M edges/s**), Setup: **2,882.8 ms**
  - Self-contained `linux-x64` (`All / Auto`): **10.14M edges/s** median (P5: **9.07M edges/s**), Setup: **1,382.0 ms**
- **Micro-Benchmarks (`--runs 3`, VM, all 5 `Hash(D/O)` bit-identical to ARM64 & Windows x64, 0 B alloc):**
  - `adder-32`: **76,239 sw/s** | `wide-10k`: **3,881 sw/s** | `narrow-10k`: **8,840 sw/s** | `mixed-10k`: **5,837 sw/s** | `clocked-10k`: **5,564 sw/s**

### Known Limitations & Transparency Notes
- **Browser Sample vs Desktop:** The web embed at `https://www.playtapeout.com/play/` compiles to single-threaded WebAssembly (`.NET 10` AOT WASM). It does **not** use native machine-code specialization or multi-threaded lanes; desktop benchmarks do not apply to the browser version.
- **Warm-up & Compilation:** First-run optimization incurs ~0.5–1.0 s of background compilation (`SetupMs`). Short interactive stepping or self-modifying code naturally spends more time in the exact reference path.
- **Idle Cycle-Skipping:** Historical multi-billion-step idle rates (`Pixel-4 GPU` waiting: 46B effective; `Quad-Core 64-bit` waiting: 70B effective) explicitly count skipped repeated states, as disclosed on `https://www.playtapeout.com/speed/`. Active rendering/computation scales with actual state transitions.
- **AI Disclosure:** AI tools assisted with code development and generated the music, ambience, sound effects, Bobbin voice cues, and video voiceover. No AI runs or generates content during gameplay.
