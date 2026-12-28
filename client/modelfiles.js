// Where model and sound files come from. The solo build swaps this for modelfiles-inline.js.
export const modelFile = async name => { const r = await fetch('assets/' + name); if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); };
/** Address of a picture in assets/tex. */
export const textureUrl = async name => 'assets/tex/' + name;
/** Address of a picture in assets/brand. */
export const brandPicture = name => 'assets/brand/' + name;
/** Address of a map's picture for the menus. */
export const mapPicture = id => `assets/maps/${id}.webp`;
