import { initializeDemoAccess } from './demo-access-controller.js?v=20261207-design-system-access';

initializeDemoAccess({
  loadPage: () => import('./app.js?v=20261124-closable-tabs-empty'),
});
