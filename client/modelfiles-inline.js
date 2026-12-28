import mp5 from './assets/mp5.glb';
import runner from './assets/runner.glb';
const files = { 'mp5.glb': mp5, 'runner.glb': runner };
export const modelFile = async name => files[name].slice().buffer;
