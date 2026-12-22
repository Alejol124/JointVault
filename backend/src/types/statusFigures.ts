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

// Statuses where the figure is already paid for: only these can have an acquisition_date.
// Same list as the CHECK chk_acquisition_date_status and the trigger tg_set_acquisition_date.
export const OWNED_ACQUISITION_STATUS: readonly AcquisitionStatus[] = ['Comprada', 'En tránsito', 'En colección'];

// What the catalog item is. A 'Figura' has exactly one character; a 'Set de accesorios'
// (e.g. an option-parts pack for several figures) has one or more. Same list as CHECK chk_figures_item_type.
export const ITEM_TYPE = [
  'Figura',
  'Set de accesorios',
] as const;
export type ItemType = (typeof ITEM_TYPE)[number];

export const PURCHASE_PRIORITY = [
  'Urgente',
  'Alta',
  'Media',
  'Baja',
] as const;
export type PurchasePriority = (typeof PURCHASE_PRIORITY)[number];