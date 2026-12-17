import { Route, Routes } from 'react-router';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { Layout } from './components/Layout';
import { CustomerOnly, GuestOnly, RequireAdmin, RequireAuth } from './components/RouteGuards';
import { ToastProvider } from './components/Toast';
import { AdminPage } from './pages/AdminPage';
import { EventDetailsPage } from './pages/EventDetailsPage';
import { EventsPage } from './pages/EventsPage';
import { LoginPage } from './pages/LoginPage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PlatformWalletPage } from './pages/PlatformWalletPage';
import { RegisterPage } from './pages/RegisterPage';
import { TicketCheckPage } from './pages/TicketCheckPage';
import { WalletPage } from './pages/WalletPage';
import { WalletProvider } from './wallet/WalletContext';

/** Customers see their own demo wallet; admins see the platform wallet customers pay into. */
function WalletRoute() {
  const { isAdmin } = useAuth();
  return isAdmin ? <PlatformWalletPage /> : <WalletPage />;
}

export function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <WalletProvider>
          <Routes>
            {/* Public: what a ticket's QR code opens, logged in or not. */}
            <Route path="/tickets/:code" element={<TicketCheckPage />} />

            <Route element={<GuestOnly />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
            </Route>

            <Route element={<RequireAuth />}>
              <Route element={<Layout />}>
                <Route element={<CustomerOnly />}>
                  <Route index element={<EventsPage />} />
                  <Route path="/events/:id" element={<EventDetailsPage />} />
                  <Route path="/bookings" element={<MyBookingsPage />} />
                </Route>
                <Route path="/wallet" element={<WalletRoute />} />
                <Route element={<RequireAdmin />}>
                  <Route path="/admin" element={<AdminPage />} />
                </Route>
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>
          </Routes>
        </WalletProvider>
      </ToastProvider>
    </AuthProvider>
  );
}
