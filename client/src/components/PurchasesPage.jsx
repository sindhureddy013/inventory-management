import { useEffect, useState } from 'react';
import Layout from './Layout';
import { api } from '../api';
import { hasRole } from '../auth';

export default function PurchasesPage() {
  const isAdmin = hasRole('admin');
  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [branches, setBranches] = useState([]);
  const [history, setHistory] = useState([]);
  const [form, setForm] = useState({ productId: '', supplierId: '', branchId: '', quantity: '', unitCost: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadData = async () => {
    const [productData, meta, historyData] = await Promise.all([api.getProducts(), api.getMeta(), api.getPurchaseHistory()]);
    setProducts(productData);
    setSuppliers(meta.suppliers);
    setBranches(meta.branches);
    setHistory(historyData);
    setForm((prev) => ({
      productId: prev.productId || String(productData[0]?.id || ''),
      supplierId: prev.supplierId || String(meta.suppliers[0]?.id || ''),
      branchId: prev.branchId || String(meta.branches[0]?.id || ''),
      quantity: prev.quantity,
      unitCost: prev.unitCost
    }));
  };

  useEffect(() => { loadData(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage(''); setError('');
    try {
      const result = await api.createPurchase({ productId: Number(form.productId), supplierId: Number(form.supplierId), branchId: Number(form.branchId), quantity: Number(form.quantity), unitCost: Number(form.unitCost) });
      setMessage(result.message);
      setForm((prev) => ({ ...prev, quantity: '', unitCost: '' }));
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Layout title="Purchases & stock-in tracking" subtitle="Receive stock, link suppliers, and maintain purchase history">
      <div className="grid two-cols">
        <section className="panel">
          <div className="panel-header"><h3>Record purchase</h3>{!isAdmin && <span className="role-chip warning">Admin only</span>}</div>
          {!isAdmin ? <p className="info-text">Staff can review purchase history, but only admins can create stock-in records.</p> : (
            <form onSubmit={handleSubmit} className="stack-form">
              <select value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })}>{products.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
              <select value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })}>{suppliers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
              <select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>{branches.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
              <div className="grid two-cols compact">
                <input type="number" min="1" placeholder="Quantity received" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} required />
                <input type="number" min="0" placeholder="Unit cost" value={form.unitCost} onChange={(e) => setForm({ ...form, unitCost: e.target.value })} required />
              </div>
              <button type="submit">Record purchase</button>
            </form>
          )}
          {message && <p className="success-text">{message}</p>}
          {error && <p className="error-text">{error}</p>}
        </section>

        <section className="panel">
          <div className="panel-header"><h3>Purchase history</h3><span>{history.length} records</span></div>
          <ul className="product-list history-list">
            {history.map((item) => (
              <li key={item.id}>
                <div>
                  <strong>{item.productName}</strong>
                  <span>{item.supplierName || 'No supplier'} · {item.branchName}</span>
                  <span className="muted-text">{new Date(item.purchasedAt).toLocaleString()}</span>
                </div>
                <span className="sale-badge">+{item.quantity}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Layout>
  );
}
