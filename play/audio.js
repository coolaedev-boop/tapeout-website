// Plays what the game mixes. The game keeps about a tenth of a second ahead.
let context, node, played = 0, sent = 0;
const worklet = `registerProcessor('tapeout', class extends AudioWorkletProcessor {
  constructor() { super(); this.queue = []; this.at = 0; this.played = 0; this.port.onmessage = e => this.queue.push(e.data); }
  process(_, [out]) {
    const l = out[0], r = out[1] ?? out[0];
    for (let i = 0; i < l.length; i++) {
      const b = this.queue[0]; if (!b) break;
      l[i] = b[this.at * 2] / 32768; r[i] = b[this.at * 2 + 1] / 32768; this.played++;
      if (++this.at * 2 >= b.length) { this.queue.shift(); this.at = 0; }
    }
    this.port.postMessage(this.played); return true;
  } });`;

/** Browsers allow sound only from inside a click, a key or a touch. */
export async function unlock() {
  if (context) { if (context.state !== 'running') context.resume().catch(() => {}); return; }
  try {
    context = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
    context.resume().catch(() => {});
    const url = URL.createObjectURL(new Blob([worklet], { type: 'text/javascript' }));
    await context.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const made = new AudioWorkletNode(context, 'tapeout', { numberOfInputs: 0, outputChannelCount: [2] });
    made.port.onmessage = e => { played = e.data; };
    made.connect(context.destination);
    node = made;
  } catch (e) { close(); console.warn('No sound', e); }
}
export function close() {
  node?.disconnect();
  context?.close().catch(() => {});
  node = context = undefined;
  played = sent = 0;
}
export const lead = () => !node || context.state !== 'running' ? -1 : sent - played;
export function play(samples, frames) { node.port.postMessage(samples, [samples.buffer]); sent += frames; }
export const pause = hidden => { if (context) (hidden ? context.suspend() : context.resume()).catch(() => {}); };

/** Fetches one piece of music and unpacks it to the plain 16-bit file the game reads. */
export async function track(name) {
  try {
    const packed = await (await fetch(`music/${name}.m4a`)).arrayBuffer();
    const sound = await new OfflineAudioContext(2, 1, 32000).decodeAudioData(packed), l = sound.getChannelData(0), r = sound.getChannelData(sound.numberOfChannels > 1 ? 1 : 0);
    const out = new Uint8Array(44 + l.length * 4), head = new DataView(out.buffer), body = new Int16Array(out.buffer, 44);
    const text = (at, s) => { for (let i = 0; i < 4; i++) out[at + i] = s.charCodeAt(i); };
    text(0, 'RIFF'); head.setUint32(4, 36 + l.length * 4, true); text(8, 'WAVE'); text(12, 'fmt '); head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 2, true);
    head.setUint32(24, 32000, true); head.setUint32(28, 128000, true); head.setUint16(32, 4, true); head.setUint16(34, 16, true); text(36, 'data'); head.setUint32(40, l.length * 4, true);
    for (let i = 0; i < l.length; i++) { body[i * 2] = Math.max(-1, Math.min(1, l[i])) * 32767; body[i * 2 + 1] = Math.max(-1, Math.min(1, r[i])) * 32767; }
    return out;
  } catch (e) { console.warn('No music', e); return null; }
}
