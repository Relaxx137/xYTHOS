// AudioWorklet processor — captures mic frames at the AudioContext's native
// rate, downmixes to mono, and posts Float32 frames to the main thread.
// The main thread resamples to 16 kHz, converts to Int16, and sends to relay.
//
// This file is loaded via audioWorklet.addModule() from /worklets/pcm-recorder.js
// (served from /public/worklets/).

class PCMRecorderProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;
    const ch0 = input[0];
    // Downmix to mono if multi-channel
    let frame;
    if (input.length === 1) {
      frame = new Float32Array(ch0.length);
      frame.set(ch0);
    } else {
      frame = new Float32Array(ch0.length);
      for (let i = 0; i < ch0.length; i++) {
        let sum = 0;
        for (let c = 0; c < input.length; c++) sum += input[c][i];
        frame[i] = sum / input.length;
      }
    }
    // post a copy so the buffer can be reused
    this.port.postMessage(frame.slice(), [frame.slice().buffer]);
    return true;
  }
}

registerProcessor("pcm-recorder", PCMRecorderProcessor);
