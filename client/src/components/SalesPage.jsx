import { useEffect, useState } from 'react';
import Layout from './Layout';
import { api } from '../api';

export default function SalesPage() {
  const [products, setProducts] = useState([]);
  const [branches, setBranches] = useState([]);
  const [salesHistory, setSalesHistory] = useState([]);
  const [stockHistory, setStockHistory] = useState([]);
  const [form, setForm] = useState({ productId: '', branchId: '', quantity: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadData = async () => {
    const [productsData, meta, salesData, stockData] = await Promise.all([api.getProducts(), api.getMeta(), api.getSalesHistory(), api.getStockHistory()]);
    setProducts(productsData);
    setBranches(meta.branches);
    setSalesHistory(salesData);
    setStockHistory(stockData.slice(0, 10));
    setForm((prev) => ({ productId: prev.productId || String(productsData[0]?.id || ''), branchId: prev.branchId || String(meta.branches[0]?.id || ''), quantity: prev.quantity }));
  };

  useEffect(() => { loadData(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      const result = await api.createSale({ productId: Number(form.productId), branchId: Number(form.branchId), quantity: Number(form.quantity) });
      setMessage(result.message);
      setForm((prev) => ({ ...prev, quantity: '' }));
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Layout title="Sales & stock-out tracking" subtitle="Capture sales, maintain history, and review inventory movement">
      <div className="grid two-cols sales-layout">
        <section className="panel">
          <h3>Record sale</h3>
          <form onSubmit={handleSubmit} className="stack-form">
            <select value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })} required>
              {products.map((product) => <option key={product.id} value={product.id}>{product.name} (Qty: {product.totalQuantity})</option>)}
            </select>
            <select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })} required>
              {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
            </select>
            <input type="number" min="1" placeholder="Quantity sold" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} required />
            <button type="submit">Confirm sale</button>
          </form>
          {message && <p className="success-text">{message}</p>}
          {error && <p className="error-text">{error}</p>}
        </section>

        <section className="panel">
          <div className="panel-header"><h3>Sales history</h3><span>{salesHistory.length} transactions</span></div>
          <ul className="product-list history-list">
            {salesHistory.map((sale) => (
              <li key={sale.id}>
                <div>
                  <strong>{sale.productName}</strong>
                  <span>{sale.branchName} · Qty sold: {sale.quantity}</span>
                  <span className="muted-text">{new Date(sale.soldAt).toLocaleString()}</span>
                </div>
                <span className="sale-badge">₹{Math.round(sale.unitPrice * sale.quantity)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="panel">
        <div className="panel-header"><h3>Historical stock movement</h3><span>{stockHistory.length} recent entries</span></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Product</th><th>Branch</th><th>Type</th><th>Qty</th><th>Time</th></tr></thead>
            <tbody>
              {stockHistory.map((row) => <tr key={row.id}><td>{row.productName}</td><td>{row.branchName}</td><td>{row.movementType}</td><td>{row.quantity}</td><td>{new Date(row.createdAt).toLocaleString()}</td></tr>)}
            </tbody>
          </table>
        </div>
      </section>
    </Layout>
  );
}
