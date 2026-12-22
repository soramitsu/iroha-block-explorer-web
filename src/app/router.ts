import { createRouter, createWebHistory, type RouteLocation } from 'vue-router';

export const routes = [
  {
    path: '/',
    name: 'home',
    component: () => import('@/pages/HomePage.vue'),
  },
  {
    path: '/blocks',
    name: 'blocks-list',
    component: () => import('@/pages/BlocksList.vue'),
  },
  {
    path: '/blocks/:heightOrHash',
    name: 'blocks-details',
    component: () => import('@/pages/BlockDetails.vue'),
  },
  {
    path: '/assets',
    name: 'assets',
    component: () => import('@/pages/AssetsList.vue'),
  },
  {
    path: '/assets/:id',
    name: 'asset-details',
    component: () => import('@/pages/AssetDetails.vue'),
  },
  {
    path: '/econometrics',
    name: 'econometrics',
    component: () => import('@/pages/Econometrics.vue'),
  },
  {
    path: '/dataspaces',
    name: 'dataspaces',
    component: () => import('@/pages/Dataspaces.vue'),
  },
  {
    path: '/dataspaces/:laneId/:dataspaceId',
    name: 'dataspaces-details',
    component: () => import('@/pages/DataspaceDetails.vue'),
  },
  {
    path: '/nfts',
    name: 'nfts',
    component: () => import('@/pages/AssetsList.vue'),
  },
  {
    path: '/nfts/:id',
    name: 'nft-details',
    component: () => import('@/pages/NFTDetails.vue'),
  },
  {
    path: '/rwas',
    name: 'rwas',
    component: () => import('@/pages/AssetsList.vue'),
  },
  {
    path: '/rwas/:id',
    name: 'rwa-details',
    component: () => import('@/pages/RWADetails.vue'),
  },
  {
    path: '/accounts',
    name: 'accounts-list',
    component: () => import('@/pages/AccountsList.vue'),
  },
  {
    path: '/accounts/:id',
    name: 'account-details',
    component: () => import('@/pages/AccountDetails.vue'),
  },
  {
    path: '/domains',
    name: 'domains-list',
    component: () => import('@/pages/DomainsList.vue'),
  },
  {
    path: '/domains/:id',
    name: 'domain-details',
    component: () => import('@/pages/DomainDetails.vue'),
  },
  {
    path: '/transactions',
    name: 'transactions-list',
    component: () => import('@/pages/TransactionsList.vue'),
  },
  {
    path: '/transactions/:hash',
    name: 'transaction-details',
    component: () => import('@/pages/TransactionDetails.vue'),
  },
  {
    path: '/search',
    name: 'search-results',
    component: () => import('@/pages/SearchResults.vue'),
  },
  {
    path: '/tracing',
    name: 'tracing-workspace',
    component: () => import('@/pages/TracingWorkspace.vue'),
  },
  {
    path: '/studio',
    name: 'kotodama-studio',
    component: () => import('@/pages/KotodamaStudio.vue'),
  },
  {
    path: '/soracloud',
    name: 'soracloud',
    component: () => import('@/pages/SoracloudPage.vue'),
  },
  {
    path: '/dashboards',
    redirect: (to: RouteLocation) => ({ name: 'dashboard-network', query: to.query }),
  },
  {
    path: '/dashboards/network',
    name: 'dashboard-network',
    component: () => import('@/pages/dashboards/NetworkDashboard.vue'),
  },
  {
    path: '/dashboards/activity',
    name: 'dashboard-activity',
    component: () => import('@/pages/dashboards/ActivityDashboard.vue'),
  },
  {
    path: '/dashboards/ledger',
    name: 'dashboard-ledger',
    component: () => import('@/pages/dashboards/LedgerDashboard.vue'),
  },
  {
    path: '/how-blocks-are-made',
    name: 'block-round',
    component: () => import('@/pages/BlockRoundPage.vue'),
  },
  {
    path: '/telemetry',
    name: 'telemetry',
    component: () => import('@/pages/NodesTelemetry.vue'),
  },
  {
    path: '/parameters',
    name: 'system-parameters',
    component: () => import('@/pages/SystemParameters.vue'),
  },
  {
    path: '/soracles',
    name: 'soracles',
    component: () => import('@/pages/SoraclesPage.vue'),
  },
  {
    path: '/kaigi/relays',
    name: 'kaigi-relays',
    component: () => import('@/pages/KaigiRelays.vue'),
  },
  {
    path: '/governance',
    name: 'governance-dashboard',
    component: () => import('@/pages/GovernanceDashboard.vue'),
  },
  {
    path: '/contracts',
    name: 'smart-contracts',
    component: () => import('@/pages/SmartContractsPage.vue'),
  },
  {
    path: '/sorafs/registry',
    name: 'sorafs-registry',
    component: () => import('@/pages/SorafsRegistry.vue'),
  },
  {
    path: '/zk/registry',
    name: 'zk-registry',
    component: () => import('@/pages/ZkRegistry.vue'),
  },
  {
    path: '/vpn',
    name: 'vpn-stats',
    component: () => import('@/pages/VpnStats.vue'),
  },
  {
    path: '/:pathMatch(.*)*',
    component: () => import('@/pages/NotFound.vue'),
  },
];

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
});

export default router;
