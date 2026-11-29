export const COMMERCIAL_STATUS = [
  'Anunciada',
  'Preventa disponible',
  'Próximo lanzamiento',
  'Disponible',
  'Agotada',
  'Descontinuada',
] as const;
export type CommercialStatus = (typeof COMMERCIAL_STATUS)[number];

export const ACQUISITION_STATUS = [
  'Deseada',
  'Reservada',
  'Comprada',
  'En tránsito',
  'En colección',
] as const;
export type AcquisitionStatus = (typeof ACQUISITION_STATUS)[number];

export const PURCHASE_PRIORITY = [
  'Urgente',
  'Alta',
  'Media',
  'Baja',
] as const;
export type PurchasePriority = (typeof PURCHASE_PRIORITY)[number];