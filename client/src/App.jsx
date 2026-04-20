import { Navigate, Route, Routes } from 'react-router-dom';
import LoginPage from './components/LoginPage';
import DashboardPage from './components/DashboardPage';
import ProductsPage from './components/ProductsPage';
import SalesPage from './components/SalesPage';
import PurchasesPage from './components/PurchasesPage';
import TransfersPage from './components/TransfersPage';
import MastersPage from './components/MastersPage';
import { getToken } from './auth';

function ProtectedRoute({ children }) {
  return getToken() ? children : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LoginPage />} />
      <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
      <Route path="/products" element={<ProtectedRoute><ProductsPage /></ProtectedRoute>} />
      <Route path="/purchases" element={<ProtectedRoute><PurchasesPage /></ProtectedRoute>} />
      <Route path="/sales" element={<ProtectedRoute><SalesPage /></ProtectedRoute>} />
      <Route path="/transfers" element={<ProtectedRoute><TransfersPage /></ProtectedRoute>} />
      <Route path="/masters" element={<ProtectedRoute><MastersPage /></ProtectedRoute>} />
    </Routes>
  );
}
