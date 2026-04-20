import { useEffect, useState } from 'react';
import Layout from './Layout';
import { api } from '../api';
import { hasRole } from '../auth';

export default function TransfersPage() {
  const isAdmin = hasRole('admin');
  const [products, setProducts] = useState([]);
  const [branches, setBranches] = useState([]);
  const [history, setHistory] = useState([]);
  const [form, setForm] = useState({ productId: '', fromBranchId: '', toBranchId: '', quantity: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadData = async () => {
    const [productData, meta, transferData] = await Promise.all([api.getProducts(), api.getMeta(), api.getTransferHistory()]);
    setProducts(productData);
    setBranches(meta.branches);
    setHistory(transferData);
    setForm((prev) => ({ productId: prev.productId || String(productData[0]?.id || ''), fromBranchId: prev.fromBranchId || String(meta.branches[0]?.id || ''), toBranchId: prev.toBranchId || String(meta.branches[1]?.id || meta.branches[0]?.id || ''), quantity: prev.quantity }));
  };

  useEffect(() => { loadData(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage(''); setError('');
    try {
      const result = await api.createTransfer({ productId: Number(form.productId), fromBranchId: Number(form.fromBranchId), toBranchId: Number(form.toBranchId), quantity: Number(form.quantity) });
      setMessage(result.message);
      setForm((prev) => ({ ...prev, quantity: '' }));
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Layout title="Branch transfers" subtitle="Track stock transfers between branches with accountability history">
      <div className="grid two-cols">
        <section className="panel">
          <div className="panel-header"><h3>Transfer stock</h3>{!isAdmin && <span className="role-chip warning">Admin only</span>}</div>
          {!isAdmin ? <p className="info-text">Staff can view transfer records, but only admins can transfer stock between branches.</p> : (
            <form onSubmit={handleSubmit} className="stack-form">
              <select value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })}>{products.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
              <div className="grid two-cols compact">
                <select value={form.fromBranchId} onChange={(e) => setForm({ ...form, fromBranchId: e.target.value })}>{branches.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
                <select value={form.toBranchId} onChange={(e) => setForm({ ...form, toBranchId: e.target.value })}>{branches.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
              </div>
              <input type="number" min="1" placeholder="Quantity to transfer" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} required />
              <button type="submit">Transfer stock</button>
            </form>
          )}
          {message && <p className="success-text">{message}</p>}
          {error && <p className="error-text">{error}</p>}
        </section>

        <section className="panel">
          <div className="panel-header"><h3>Transfer history</h3><span>{history.length} records</span></div>
          <ul className="product-list history-list">
            {history.map((item) => (
              <li key={item.id}>
                <div>
                  <strong>{item.productName}</strong>
                  <span>{item.fromBranchName} → {item.toBranchName}</span>
                  <span className="muted-text">{new Date(item.transferredAt).toLocaleString()}</span>
                </div>
                <span className="sale-badge">{item.quantity}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Layout>
  );
}
