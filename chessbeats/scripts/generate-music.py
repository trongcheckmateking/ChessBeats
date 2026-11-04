"""Generate four original instrumental demo loops; no external recordings."""
import math, wave, array
from pathlib import Path
root = Path(__file__).resolve().parents[1] / 'server' / 'library'
root.mkdir(parents=True, exist_ok=True)
for slug, notes, tempo in [
 ('quiet-gambit',[48,55,60,64,53,60,65,69],72),
 ('night-knight',[45,52,57,60,43,50,55,59],80),
 ('soft-rook',[50,57,62,65,48,55,60,64],64),
 ('morning-pawn',[48,52,55,60,53,57,60,65],88)]:
 rate=22050; duration=32; samples=array.array('h'); beat=60/tempo
 for i in range(rate*duration):
  t=i/rate; step=int(t/(beat/2)); age=t%(beat/2)
  freq=440*2**((notes[step%len(notes)]-69)/12)
  melody=(math.sin(2*math.pi*freq*t)+.18*math.sin(4*math.pi*freq*t))*math.exp(-age*5)
  bass=math.sin(2*math.pi*(freq/4)*t)*.25
  kick=math.sin(2*math.pi*65*t)*math.exp(-(t%beat)*24)*.2
  fade=min(1,t/1.5,(duration-t)/1.5)
  samples.append(int(max(-1,min(1,(melody*.28+bass+kick)*fade))*32767))
 if __import__('sys').byteorder!='little': samples.byteswap()
 with wave.open(str(root/(slug+'.wav')),'wb') as f:
  f.setnchannels(1);f.setsampwidth(2);f.setframerate(rate);f.writeframes(samples.tobytes())
