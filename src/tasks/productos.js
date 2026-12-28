export const FORMAS = { botella: 'la botella', lata: 'la lata', caja: 'la caja', frasco: 'el frasco' };
export const COLS = { roja: 0xd9342b, azul: 0x2a6fd6, verde: 0x2f9e5b, amarilla: 0xf2c230, blanca: 0xf0f0ea, violeta: 0x8a5cc7 };
const masc = { roja: 'rojo', amarilla: 'amarillo', blanca: 'blanco' };
export const producto = (f, c) => `${FORMAS[f]} ${f === 'frasco' ? masc[c] || c : c}`;
