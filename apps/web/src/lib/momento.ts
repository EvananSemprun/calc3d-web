const FORMATO = new Intl.DateTimeFormat('es-VE', {
  timeZone: 'America/Caracas',
  dateStyle: 'short',
  timeStyle: 'short',
});

/** Un INSTANTE (no un día de negocio) con fecha y hora de Venezuela; sin él, «nunca». */
export const momento = (iso: string | null) => (iso ? FORMATO.format(new Date(iso)) : 'nunca');
