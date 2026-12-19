import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';
import { AppLayout } from '@/components/AppLayout';
import { PageSkeleton } from '@/components/ui';
import { LoginPage } from '@/pages/Login';
import { ForgotPasswordPage } from '@/pages/ForgotPassword';
import { ResetPasswordPage } from '@/pages/ResetPassword';
import { CalculatorPage } from '@/pages/Calculator';
// El Dashboard carga Recharts (pesado): se separa en su propio chunk bajo demanda.
const DashboardPage = lazy(() =>
  import('@/pages/Dashboard').then((m) => ({ default: m.DashboardPage })),
);
import { SalesPage } from '@/pages/Sales';
import { ExpensesPage } from '@/pages/Expenses';
import { OrdersPage } from '@/pages/Orders';
import { OrderDetailPage } from '@/pages/OrderDetail';
import { CalendarPage } from '@/pages/Calendar';
import { ReceivablesPage } from '@/pages/Receivables';
import { LoansPage } from '@/pages/Loans';
import { CashPage } from '@/pages/Cash';
import { PurchasesPage } from '@/pages/Purchases';
import { GoalsPage } from '@/pages/Goals';
import { ProductionPage } from '@/pages/Production';
// La lista de Publicidad carga Recharts (gráficos) → chunk aparte bajo demanda.
const CampaignsPage = lazy(() => import('@/pages/Campaigns').then((m) => ({ default: m.CampaignsPage })));
import { CampaignDetailPage } from '@/pages/CampaignDetail';
import { StorePage } from '@/pages/Store';
import { StoreRequestsPage } from '@/pages/StoreRequests';
import { StoreBannersPage } from '@/pages/StoreBanners';
import { StoreTrabajosPage } from '@/pages/StoreTrabajos';
import { StoreColeccionesPage } from '@/pages/StoreColecciones';
import { StoreProductDetailPage } from '@/pages/StoreProductDetail';
// CRM: cargan Leaflet (pesado) → chunk aparte bajo demanda.
const ContactsPage = lazy(() => import('@/pages/Contacts').then((m) => ({ default: m.ContactsPage })));
const ContactDetailPage = lazy(() =>
  import('@/pages/ContactDetail').then((m) => ({ default: m.ContactDetailPage })),
);
const ContactsMapPage = lazy(() =>
  import('@/pages/ContactsMap').then((m) => ({ default: m.ContactsMapPage })),
);
import { SettingsPage } from '@/pages/Settings';
import { CatalogPage } from '@/pages/Catalog';
import {
  FilamentAnalysisPage,
  FilamentConteoRapidoPage,
  FilamentPurchasesPage,
  FilamentStockPage,
} from '@/pages/Filament';

function Protected({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="h-8 w-8 animate-pulse rounded-lg bg-brand-yellow/70 shadow-glow-sm" aria-label="Cargando" />
      </div>
    );
  }
  return user ? <>{children}</> : <Navigate to="/login" replace />;
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route
        element={
          <Protected>
            <AppLayout />
          </Protected>
        }
      >
        <Route path="/" element={<CalculatorPage />} />
        <Route
          path="/dashboard"
          element={
            <Suspense
              fallback={<PageSkeleton />}
            >
              <DashboardPage />
            </Suspense>
          }
        />
        <Route path="/sales" element={<SalesPage />} />
        <Route path="/expenses" element={<ExpensesPage />} />
        {/* Encargos: TRES pestañas del mismo dato, cada una con su dirección
            (así "atrás" funciona y el enlace se puede compartir). Las rutas
            literales van ANTES de `:id` por claridad; React Router igual les da
            prioridad sobre el segmento dinámico. */}
        <Route path="/orders" element={<OrdersPage />} />
        <Route path="/orders/calendario" element={<CalendarPage />} />
        <Route path="/orders/por-cobrar" element={<ReceivablesPage />} />
        <Route path="/orders/:id" element={<OrderDetailPage />} />
        {/* Direcciones viejas: redirigen para no romper favoritos. */}
        <Route path="/calendar" element={<Navigate to="/orders/calendario" replace />} />
        <Route path="/receivables" element={<Navigate to="/orders/por-cobrar" replace />} />
        <Route path="/compras" element={<PurchasesPage />} />
        <Route path="/cash" element={<CashPage />} />
        <Route path="/loans" element={<LoansPage />} />
        <Route path="/goals" element={<GoalsPage />} />
        <Route path="/production" element={<ProductionPage />} />
        <Route
          path="/campaigns"
          element={
            <Suspense fallback={<PageSkeleton />}>
              <CampaignsPage />
            </Suspense>
          }
        />
        <Route path="/campaigns/:id" element={<CampaignDetailPage />} />
        <Route path="/store" element={<StorePage />} />
        <Route path="/store/requests" element={<StoreRequestsPage />} />
        <Route path="/store/banners" element={<StoreBannersPage />} />
        <Route path="/store/trabajos" element={<StoreTrabajosPage />} />
        <Route path="/store/colecciones" element={<StoreColeccionesPage />} />
        <Route path="/store/:id" element={<StoreProductDetailPage />} />
        <Route
          path="/contacts"
          element={
            <Suspense fallback={<PageSkeleton />}>
              <ContactsPage />
            </Suspense>
          }
        />
        <Route
          path="/contacts/:id"
          element={
            <Suspense fallback={<PageSkeleton />}>
              <ContactDetailPage />
            </Suspense>
          }
        />
        <Route
          path="/map"
          element={
            <Suspense fallback={<PageSkeleton />}>
              <ContactsMapPage />
            </Suspense>
          }
        />
        {/* Filamento: tres páginas. `/filament` sola sigue andando (enlaces viejos). */}
        <Route path="/filament" element={<Navigate to="/filament/stock" replace />} />
        <Route path="/filament/stock" element={<FilamentStockPage />} />
        <Route path="/filament/stock/rapido" element={<FilamentConteoRapidoPage />} />
        <Route path="/filament/compras" element={<FilamentPurchasesPage />} />
        <Route path="/filament/analisis" element={<FilamentAnalysisPage />} />
        {/* Materiales ya no tiene página (2026-09-14): la ficha vive en Stock del mes. */}
        <Route path="/catalogs/materials" element={<Navigate to="/filament/stock" replace />} />
        {/* Proveedores dejó de ser un catálogo aparte (2026-10-09): son contactos. */}
        <Route path="/catalogs/providers" element={<Navigate to="/contacts" replace />} />
        <Route path="/catalogs/:resource" element={<CatalogPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
