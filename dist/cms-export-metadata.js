export const distributionRoles = Object.freeze(['Deep Explainer', 'Bridge', 'API', 'None']);

export const contentTypes = Object.freeze([
  'Creator video entry',
  'Creator article',
  'Infographic',
  'Social card',
  'Trend overview',
  'Deep explainer',
  'Predictor expert take',
  'Cultural moment',
  'Creator video expert',
]);

// An unset optional field is distinct from the explicit distribution role None.
export function normalizeCmsExportMetadata(value) {
  return {
    distributionRole: distributionRoles.includes(value?.distributionRole) ? value.distributionRole : '',
    contentType: contentTypes.includes(value?.contentType) ? value.contentType : '',
  };
}
