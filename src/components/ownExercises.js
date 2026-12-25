import { createContext } from 'react';

/**
 * Los ejercicios propios, para el buscador y los paneles, estén donde estén.
 * `own`: la lista (domain/own.js). `onSave(ejercicio, nombreDeAntes?, { off }?)`
 * devuelve si se ha guardado. Los pone App.jsx.
 */
export const OwnExercises = createContext({ own: [], onSave: async () => false });
