import mp5 from './assets/mp5.glb';
const files = { 'mp5.glb': mp5 };
export const modelFile = async name => files[name].slice().buffer;
