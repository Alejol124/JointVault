export const TYPE = [
    'Figura adicional',
    'Rostro',
    'Manos',
    'Armas',
    'Efectos',
    'Vestimenta',
    'Base',
    'Escenario',
    'Piezas',
    'Otros'
] as const;
export type Type = (typeof TYPE)[number];

export const STATUS = [
    'Deseado',
    'Reservado',
    'Comprado',
    'En tránsito',
    'Recibido',
    'En uso',
    'Almacenado'
] as const;
export type Status = (typeof STATUS)[number];
