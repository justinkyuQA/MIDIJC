# MIDIJC

A local-first browser instrument for clean single-note guitar, voice, and other pitched inputs. No upload, account, or server processing.

- **Phone:** Open the HTTPS page, allow mic permission, tap Record, hum three separated notes, then tap Stop. Preview, delete stray notes, and download MIDI.
- **Guitar:** Guitar → instrument cable → interface in INST/Hi-Z → USB. Find inputs, choose the interface and correct channel, then use dry single notes. Headphones recommended for monitoring.
- **Live:** Choose Live pads or Pads + bass before recording. Defaults: E kick, G snare, A hat, any octave. Tap Load demo for a no-hardware check. Switch Replay as between Synth notes and Mapped drums to check pitch and rhythm on the same take.
- The exported file includes the original note lane, plus mapped percussion and optional bass on separate MIDI channels. Audio import is local and intended for short monophonic clips. This release does not implement polyphonic transcription, live external MIDI ports or direct integration with other apps. Physical latency varies and needs hardware testing.

Open the deployed page once to cache the app for offline use (browser support and storage settings apply). Local development: `python3 -m http.server 8000` and open http://localhost:8000. Logic tests: `node --test test.mjs`.
