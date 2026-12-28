# Graba las frases con una voz latinoamericana (Piper, es_MX "claude", licencia Apache 2.0) y las guarda en src/voz/clips.json.
# Uso: pip install piper-tts; node scripts/frases.mjs > /tmp/frases.json && python3 scripts/voz.py <modelo.onnx> /tmp/frases.json
import sys, json, base64, subprocess
import numpy as np
from piper import PiperVoice, SynthesisConfig
v = PiperVoice.load(sys.argv[1]); cfg = SynthesisConfig(length_scale=1.15)
out, total = {}, 0
for t in json.load(open(sys.argv[2])):
    parts = [c.audio_float_array for c in v.synthesize(t, cfg)]; sr = v.config.sample_rate; gap = np.zeros(int(sr * 0.28), dtype=np.float32)
    x = np.concatenate([y for p in parts for y in (p, gap)][:-1]); assert len(x) > sr * 0.3, t
    x = x * 0.85 / np.abs(x).max(); total += len(x) / sr
    mp3 = subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '40k', '-f', 'mp3', '-'], input=x.astype('<f4').tobytes(), capture_output=True, check=True).stdout
    out[t] = base64.b64encode(mp3).decode()
json.dump(out, open('src/voz/clips.json', 'w'), ensure_ascii=False, indent=0)
print(len(out), 'frases,', round(total), 's,', round(sum(map(len, out.values())) / 1024), 'KB')
