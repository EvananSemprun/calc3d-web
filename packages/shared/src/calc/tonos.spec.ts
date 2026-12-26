import { tonoDeColor } from './tonos';

describe('tonoDeColor', () => {
  it.each(['Marrón', 'marron', '  MARRÓN '])('reconoce «%s» sin mirar acentos ni mayúsculas', (n) => {
    expect(tonoDeColor(n)).toBe('#6d4c41');
  });

  it('da los tonos que ya usan las opciones de la tienda', () => {
    expect(['Rojo', 'Amarillo', 'Dorado', 'Blanco'].map(tonoDeColor)).toEqual([
      '#c62828', '#f2c200', '#d4af37', '#ffffff',
    ]);
  });

  it.each(['Azul galaxia', '', 'constructor'])('«%s» no tiene tono: no inventa uno', (n) => {
    expect(tonoDeColor(n)).toBeNull();
  });
});
