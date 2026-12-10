import { initializeDemoAccess } from './demo-access-controller.js?v=20261207-design-system-access-2';

initializeDemoAccess({
  loadPage: () => import('./app.js?v=20261210-project-settings-fields'),
});
