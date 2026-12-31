# Tapeout · Playtest 3 reviewer guide

**Dream Rocket Design** · marcelle.j@dreamrocketdesign.com · December 30, 2026
**Desktop** [PT3-20261230.2-Playtest](https://github.com/coolaedev-boop/tapeout-playtest/releases/tag/PT3-20261230.2) · game commit `96162a5e4e9be8c953f8ff79d96e7f6c1f0949d0`
**Browser sample in this site build** `2e93f3af8a04c66a` · separate 33-level Switches and Numbers campaign

Tapeout is a single-player logic game. Lay conductive tape between switches and lights, cross signals with gate tape and turn working circuits into reusable chips. You can inspect a gate down to its digital transistor model.

## What you can evaluate

The public Playtest includes 49 levels, three chapter exams and a sandbox. The last level is *Paint by Gates*. Try Memory, Sound and Play on boards with the required hardware. The Tapeout bench previews estimated design costs, power and timing. These figures come from a model.

The press images show the wider game. Code, Art, Scene, Debug, Assemble, PCB export and chip sign-off are outside the public build. Pixel-4, the quad-core example, Apogee and the Linux boot demo are not included in the three example files. The browser sample has no sandbox, native circuit code generation or device connections. It uses a single WebAssembly thread and keeps progress in your browser.

## Five minutes

1. **Launch.** Extract the archive and compare its SHA-256 to the release manifest. Check the edition, commit and build in `BUILD.json`. Open `Tapeout.exe`, `Tapeout Playtest.app` or `./Tapeout`. The Mac app is ad-hoc signed and the Windows app is unsigned. Report any OS block without turning off protections.
2. **Make a circuit.** Open *First Light*. Press **W** and drag from the switch’s signal pin to the light. A continuous connection lights the lamp when the input is high. Press **V** to select, **F** to fit the board and **H** for a hint. **T** flips a bend while drawing. **A** toggles free-angle routing.
3. **Look inside the console.** In Sandbox, open *Catch the Star* under Examples. Return to the board if you are in Play. Select a chip and choose **Go inside** or double-click it. Trace a signal toward a memory or display. Press **Esc** to go up one level. **F8** opens layouts.
4. **Check a known result.** Run the Orbit command below. The final state should be `0BDA6C2A1BFEF507`. For a quick local timing, use the campaign command below. Its wall time includes startup and grading.

## Thirty minutes at the bench

| Minutes | Task | Expected observation |
| --- | --- | --- |
| 0–4 | In Sandbox, place a NOT gate and switch. Select the gate and press F5. For an editable version choose Build cell and join PMOS from supply to output and NMOS from output to ground. Drive both gates from A. | With A low, Y is high. With A high, Y is low. Verify & promote checks the cell. The live mirror itself is read-only. |
| 4–8 | Draw two input strips through AND gate tape, with the output pointing toward a light. Flip each switch. Then try XOR. | AND lights only for 11. XOR lights for 01 and 10. |
| 8–12 | Wire XOR as Sum and AND as Carry on the same inputs. Compare with *Two Coins*. Swap XOR for OR and check 11. | Carry/Sum should read 00, 01, 01, 10 in input order 00, 01, 10, 11. The deliberate error gives 11 on the last row. |
| 12–16 | Select the gate pair, choose Make chip (Ctrl+E or Cmd+E), name it, place a second copy and inspect each. Save, close and reopen the board. | Wires across the selection become pins. Both copies use the same design and can carry different values. Recheck all four rows after loading. |
| 16–21 | Open *Catch the Star*. Compare the logic board, Memory and Play. Use the controls listed in Play. Return to the board, pause with Space and scrub the tape deck. | The actual inputs drive a simulated machine. Rewind should restore the earlier screen and state. A new input at an earlier tick creates a branch. |
| 21–25 | Open *Title Screen* or a board with a speaker and suitable memory. Compare a beat or tune with its words in Memory. Change a step on a copy. | Listen uses attached sound hardware when available. Quick listen identifies a preview. Editing stored data differs from writing a new program. The source editor is locked. |
| 25–30 | Run Orbit, replay its trace and run campaign verification below. Compare with the attached engine measurements. Inspect the Tapeout preview. | Orbit hashes match on replay. Campaign reports 49 levels through Paint by Gates. Native benchmark results apply to their specified workload only. PCB export is locked. |

## Checks included with the download

Run these from the extracted folder. On macOS or Linux use a shell. Change the first line to `app=./Tapeout` on Linux.

```sh
app='./Tapeout Playtest.app/Contents/MacOS/VirtualLogicSimulator'
"$app" --verify-orbit pt3-orbit.trace
"$app" --replay-orbit pt3-orbit.trace
time "$app" --verify-campaign > pt3-campaign.txt
"$app" --verify-engineering
```

On Windows, use PowerShell and wait for the GUI executable to exit. Output is redirected to files. Use an empty working directory for generated reports or choose unused filenames.

```powershell
function Invoke-TapeoutCheck([string]$Options, [string]$Log) {
    $process = Start-Process -FilePath .\Tapeout.exe -ArgumentList $Options -RedirectStandardOutput $Log -Wait -PassThru
    if ($process.ExitCode -ne 0) { throw "Tapeout failed with exit code $($process.ExitCode)" }
    Get-Content $Log
}
Invoke-TapeoutCheck '--verify-orbit pt3-orbit.trace' 'orbit.txt'
Invoke-TapeoutCheck '--replay-orbit pt3-orbit.trace' 'replay.txt'
Measure-Command { Invoke-TapeoutCheck '--verify-campaign' 'pt3-campaign.txt' }
Invoke-TapeoutCheck '--verify-engineering' 'engineering.txt'
```

Orbit replays 128 edges. Look for frame `3EF69F7D`, disk `B76B65C4` and state `0BDA6C2A1BFEF507`. The engineering check runs six reference designs. “Starter misses” describes an intentional exercise failure. These checks exercise reference answers and replay. They do not demonstrate that a player has completed the lessons.

## Engine measurements and reproduction

The kit’s `measurements/` folder contains the raw Apogee workload JSON and separate reference checks for Apogee and Relay32. These are development harness runs on Apple M1, 8 GB, macOS 27.3.1 ARM64, .NET 10 Release. The harness and its processor files require the developer source checkout. The public player can run the preceding checks independently. The public GitHub repository contains release materials only.

For a reviewer with the source checkout at the revision above, run from the directory containing `VirtualLogicSimulator.sln`.

```sh
project=benchmarks/VLS.Benchmarks/VLS.Benchmarks.csproj
dotnet build "$project" -c Release
dotnet run --no-build -c Release --project "$project" -- --workload apogee --oracle
dotnet run --no-build -c Release --project "$project" -- --workload relay32 --oracle
time dotnet run --no-build -c Release --project "$project" -- --workload apogee > my-apogee.json
```

Apogee loads a simulated processor running a flight program with W held. Compare SaveHash and ProgramHash before comparing rates. Check the checkpoint hashes, write hash `E65BF5791420A708`, sample endpoints, and each projected-edge count. Probes are off in this run, so the probe hash alone proves nothing. The separate four-state oracle covers tested inputs and checkpoints. It cannot certify every possible program.

- **ExactEdges** counts transitions actually computed. A compiled transition may replace many gate operations. Both None/Auto and All/Auto can use compiled code. Neither is the four-state oracle.
- **ProjectedEdges** counts clock advancement through repeated state. Report these separately from evaluated transitions, especially for idle programs.
- **MedianEdgesPerSecond** summarizes five timed blocks after warm-up. The fastest block is a peak. P5 describes the lower end. A short test cannot establish sustained performance over hours.
- **SetupMs** covers preparation. **SimulationMs**, **PublishMs** and **ProbeMs** show separate work inside a sample. Shell time covers the whole command, including startup. Compare repeated runs at the same power settings and record other load.

### December 30 · Apogee · e75c491

| Options | Median evaluated edges/s | P5 | Fastest block | Setup |
| --- | ---: | ---: | ---: | ---: |
| None/Auto | 11.95 million | 11.55 million | 12.08 million | 864.6 ms |
| All/Auto | 38.02 million | 37.87 million | 41.35 million | 483.8 ms |

Each of the five blocks per setting covers 524,288 computed edges, with zero projected edges. The timed command for both settings together took 4.02 seconds including startup, warm-up and reporting. The two oracle commands ran separately. Apogee matched through tick 1,179,648. Relay32 matched through tick 1,970,176. This is one short run while other work was running on the host.

For comparison, screenshots of completed boards and the older December 22 and 25 measurements on the speed page describe different workloads. Earlier Windows tests ran on a physical Ryzen 5 3600 and RX 6600 with OpenGL fallback. Ubuntu 24.04 tests used a VirtualBox guest with software graphics. Neither is a measurement of this Mac run or a final native retest of these downloads.

Known gaps include physical Linux graphics, the CachyOS cursor report, macOS 15.6 dragging while recording and physical mobile browsers. Include your OS, GPU, build and reproduction steps when reporting a discrepancy.

© 2026 Dream Rocket Design
