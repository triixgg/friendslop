import mp5 from './assets/mp5.glb';
import runner from './assets/runner.glb';
import rx from './assets/hit-rxsound8.wav';
import tok from './assets/hit-tok4.wav';
import pew from './assets/hit-pew.wav';
import perc from './assets/hit-perc.wav';
const files = { 'hit-rxsound8.wav': rx, 'hit-tok4.wav': tok, 'hit-pew.wav': pew, 'hit-perc.wav': perc, 'mp5.glb': mp5, 'runner.glb': runner };
export const modelFile = async name => files[name].slice().buffer;
