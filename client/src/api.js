import { getToken } from './auth';

const API_BASE_URL = 'http://localhost:5001/api';

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  if (response.status === 204) return null;

  const data = await response.json();
  if (!response.ok) throw new Error(data.message || 'Something went wrong.');
  return data;
}

export const api = {
  login: (payload) => request('/login', { method: 'POST', body: JSON.stringify(payload) }),
  getDashboard: () => request('/dashboard'),
  getMeta: () => request('/meta'),
  getProducts: () => request('/products'),
  getProductSuggestions: (query = '') => request(`/products/suggestions?q=${encodeURIComponent(query)}`),
  addProduct: (payload) => request('/products', { method: 'POST', body: JSON.stringify(payload) }),
  updateProduct: (id, payload) => request(`/products/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteProduct: (id) => request(`/products/${id}`, { method: 'DELETE' }),
  addCategory: (payload) => request('/categories', { method: 'POST', body: JSON.stringify(payload) }),
  addSupplier: (payload) => request('/suppliers', { method: 'POST', body: JSON.stringify(payload) }),
  addBranch: (payload) => request('/branches', { method: 'POST', body: JSON.stringify(payload) }),
  createSale: (payload) => request('/sales', { method: 'POST', body: JSON.stringify(payload) }),
  getSalesHistory: () => request('/sales/history'),
  createPurchase: (payload) => request('/purchases', { method: 'POST', body: JSON.stringify(payload) }),
  getPurchaseHistory: () => request('/purchases/history'),
  createTransfer: (payload) => request('/transfers', { method: 'POST', body: JSON.stringify(payload) }),
  getTransferHistory: () => request('/transfers/history'),
  getStockHistory: () => request('/stock/history')
};
