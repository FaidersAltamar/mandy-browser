import { expect, it } from 'vitest';
import { kindOf } from '../../../src/renderer/antidetect/kinds';

it('files each thing done under one kind', () => {
  expect(['Iniciado', 'En pausa', 'Perfil creado', 'Enviado a la papelera', 'Eliminado para siempre', 'Restaurado', 'Etiqueta: Bloqueado'].map(kindOf)).toEqual([
    'runs',
    'runs',
    'made',
    'erased',
    'erased',
    'edited',
    'edited',
  ]);
});
