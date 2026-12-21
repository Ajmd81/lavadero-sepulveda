import { buscarCoche, crearCatalogo, nombreModelo, textoCoche } from '../coches';
import { PATRON_MODELO } from '../validacionReserva';

describe('nombreModelo', () => {
  test.each([
    ['Audi', 'a3-sedan', 'A3-Sedan'],
    ['Mazda', 'cx-5', 'CX-5'],
    ['Mazda', 'mazda 3', '3'],
    ['Cupra', 'cupra-formentor', 'Formentor'],
    ['Aston Martin', 'Aston-Martin-DB12', 'DB12'],
    ['MG', 'mg4', '4'],
    ['Range Rover', 'Range Rover', 'Range Rover'],
    ['Hyundai', 'i30', 'i30'],
    ['Hyundai', 'ix20', 'ix20'],
    ['Hyundai', 'santa-fe', 'Santa-Fe'],
    ['BMW', 'ix3', 'iX3'],
    ['Mercedes', 'gla', 'GLA'],
    ['Smart', 'Smart-#1', '#1'],
    ['Chrysler', 'town-&-country', 'Town & Country'],
    ['Toyota', 'c-hr-/-c-hr', 'C-HR'],
  ])('%s %s → %s', (marca, nombre, esperado) => expect(nombreModelo(marca, nombre)).toBe(esperado));
});

const catalogo = crearCatalogo({
  Seat: [{ id: 5, name: 'leon' }, { id: 6, name: 'arona' }],
  Honda: [{ id: 1, name: 'crv' }, { id: 2, name: 'cr-v' }, { id: 3, name: 'cr-v' }, { id: 'x', name: 'civic' }],
  Audi: [{ id: 8, name: 'a3-sedan' }, { id: 9, name: 'a3 sedan' }],
  Vacia: [],
});

test('crearCatalogo: ordenado, sin marcas vacías y un modelo por cada grupo de repetidos con todos sus ids', () => {
  expect(catalogo).toEqual([
    { nombre: 'Audi', modelos: [{ ids: [8, 9], nombre: 'A3 Sedan' }] },
    { nombre: 'Honda', modelos: [{ ids: [1, 2, 3], nombre: 'CR-V' }] },
    { nombre: 'Seat', modelos: [{ ids: [6], nombre: 'Arona' }, { ids: [5], nombre: 'Leon' }] },
  ]);
});

test('textoCoche solo lleva caracteres que admite el servidor', () => {
  expect(textoCoche('Smart', '#1')).toBe('Smart 1');
  expect(textoCoche('Lynk & Co', '01')).toBe('Lynk Co 01');
  expect(textoCoche('Citroën', 'C4 Picasso')).toMatch(PATRON_MODELO);
});

test('buscarCoche: encuentra el de una reserva anterior aunque cambien tildes o guiones', () => {
  expect(buscarCoche(catalogo, 'seat león')?.modelo.nombre).toBe('Leon');
  expect(buscarCoche(catalogo, 'Honda CRV')?.modelo.ids).toEqual([1, 2, 3]);
  expect(buscarCoche(catalogo, 'Seat')).toBeNull();
  expect(buscarCoche(catalogo, 'Coche rojo')).toBeNull();
});
