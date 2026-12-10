import { initializeDemoAccess } from '../demo-access-controller.js?v=20261207-design-system-access-2';

initializeDemoAccess({
  contentSelector: '#design-system-app',
  focusSelector: '#design-system-main',
  openError: 'Couldn’t open the design system. Refresh the page and try again.',
  restoreFragment: true,
  loadPage: () => import('./guide.js?v=20261210-project-settings-fields'),
});
