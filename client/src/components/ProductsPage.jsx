import { useEffect, useMemo, useRef, useState } from 'react';
import Layout from './Layout';
import { api } from '../api';
import { hasRole } from '../auth';

const initialForm = { name: '', quantity: '', branchId: '', categoryId: '', supplierId: '', reorderLevel: 5, targetStock: 20, unitPrice: '' };

export default function ProductsPage() {
  const isAdmin = hasRole('admin');
  const [products, setProducts] = useState([]);
  const [meta, setMeta] = useState({ branches: [], categories: [], suppliers: [] });
  const [form, setForm] = useState(initialForm);
  const [selectedProductId, setSelectedProductId] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const blurTimeoutRef = useRef(null);

  const loadData = async () => {
    const [productsData, metaData] = await Promise.all([api.getProducts(), api.getMeta()]);
    setProducts(productsData);
    setMeta(metaData);
    if (!form.branchId && metaData.branches.length) setForm((prev) => ({ ...prev, branchId: String(metaData.branches[0].id) }));
  };

  useEffect(() => { loadData(); }, []);

  useEffect(() => {
    if (!form.name.trim()) return setSuggestions([]);
    api.getProductSuggestions(form.name).then((rows) => { setSuggestions(rows); setHighlightedIndex(rows.length ? 0 : -1); }).catch(() => setSuggestions([]));
  }, [form.name]);

  const matchingProduct = useMemo(() => products.find((product) => product.name.toLowerCase() === form.name.trim().toLowerCase()) || null, [form.name, products]);

  useEffect(() => {
    if (!matchingProduct) return;
    setSelectedProductId(matchingProduct.id);
    setForm((prev) => ({
      ...prev,
      quantity: String(matchingProduct.totalQuantity),
      categoryId: matchingProduct.categoryId ? String(matchingProduct.categoryId) : prev.categoryId,
      supplierId: matchingProduct.supplierId ? String(matchingProduct.supplierId) : prev.supplierId,
      reorderLevel: matchingProduct.reorderLevel,
      targetStock: matchingProduct.targetStock,
      unitPrice: matchingProduct.unitPrice
    }));
  }, [matchingProduct]);

  const selectSuggestion = (suggestion) => {
    const full = products.find((product) => product.id === suggestion.id);
    if (!full) return;
    setSelectedProductId(full.id);
    setForm({
      name: full.name,
      quantity: String(full.totalQuantity),
      branchId: form.branchId || (meta.branches[0] ? String(meta.branches[0].id) : ''),
      categoryId: full.categoryId ? String(full.categoryId) : '',
      supplierId: full.supplierId ? String(full.supplierId) : '',
      reorderLevel: full.reorderLevel,
      targetStock: full.targetStock,
      unitPrice: full.unitPrice
    });
    setShowSuggestions(false);
    setMessage(`Loaded ${full.name}. Quantity auto-filled for quick review.`);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      const payload = {
        name: form.name.trim(),
        quantity: Number(form.quantity || 0),
        branchId: Number(form.branchId),
        categoryId: form.categoryId ? Number(form.categoryId) : null,
        supplierId: form.supplierId ? Number(form.supplierId) : null,
        reorderLevel: Number(form.reorderLevel),
        targetStock: Number(form.targetStock),
        unitPrice: Number(form.unitPrice || 0)
      };
      if (selectedProductId) {
        await api.updateProduct(selectedProductId, payload);
        setMessage('Product details updated successfully.');
      } else {
        await api.addProduct(payload);
        setMessage('Product created successfully.');
      }
      setForm((prev) => ({ ...initialForm, branchId: prev.branchId || '' }));
      setSelectedProductId(null);
      setSuggestions([]);
      setShowSuggestions(false);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Layout title="Inventory" subtitle="Product, category, branch, and supplier-linked stock management">
      <div className="grid two-cols inventory-layout">
        <section className="panel">
          <div className="panel-header stacked-mobile">
            <div>
              <h3>{selectedProductId ? 'Update product' : 'Add product'}</h3>
              <span>Suggestions, dropdown box, keyboard navigation, and quantity auto-fill included</span>
            </div>
            {!isAdmin && <span className="role-chip warning">Read only for staff</span>}
          </div>
          {!isAdmin ? <p className="info-text">Only admins can create, update, or delete products. Staff can still review stock by branch.</p> : (
            <form onSubmit={handleSubmit} className="stack-form autocomplete-form">
              <div className="autocomplete-box">
                <input
                  type="text"
                  placeholder="Product name"
                  value={form.name}
                  onChange={(e) => { setForm({ ...form, name: e.target.value }); setShowSuggestions(true); }}
                  onFocus={() => setShowSuggestions(true)}
                  onBlur={() => { blurTimeoutRef.current = setTimeout(() => setShowSuggestions(false), 120); }}
                  onKeyDown={(e) => {
                    if (!showSuggestions || !suggestions.length) return;
                    if (e.key === 'ArrowDown') { e.preventDefault(); setHighlightedIndex((prev) => (prev + 1) % suggestions.length); }
                    if (e.key === 'ArrowUp') { e.preventDefault(); setHighlightedIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1)); }
                    if (e.key === 'Enter' && highlightedIndex >= 0) { e.preventDefault(); selectSuggestion(suggestions[highlightedIndex]); }
                    if (e.key === 'Escape') { setShowSuggestions(false); setHighlightedIndex(-1); }
                  }}
                  required
                />
                {showSuggestions && !!suggestions.length && <ul className="suggestion-list">{suggestions.map((item, index) => (
                  <li key={item.id} className={index === highlightedIndex ? 'highlighted' : ''} onMouseEnter={() => setHighlightedIndex(index)} onMouseDown={(e) => { e.preventDefault(); if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current); selectSuggestion(item); }}>
                    <div><strong>{item.name}</strong><span>Current total: {item.totalQuantity}</span></div><span className="suggestion-tag">Use</span>
                  </li>
                ))}</ul>}
              </div>
              <div className="grid two-cols compact">
                <select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })} required>
                  <option value="">Select branch</option>
                  {meta.branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                </select>
                <input type="number" min="0" placeholder="Opening / total qty" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} required />
              </div>
              <div className="grid two-cols compact">
                <select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
                  <option value="">Select category</option>
                  {meta.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
                <select value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })}>
                  <option value="">Select supplier</option>
                  {meta.suppliers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </div>
              <div className="grid three-cols compact">
                <input type="number" min="0" placeholder="Reorder level" value={form.reorderLevel} onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })} required />
                <input type="number" min="0" placeholder="Target stock" value={form.targetStock} onChange={(e) => setForm({ ...form, targetStock: e.target.value })} required />
                <input type="number" min="0" placeholder="Unit price" value={form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: e.target.value })} required />
              </div>
              <button type="submit">{selectedProductId ? 'Update product' : 'Add product'}</button>
            </form>
          )}
          {message && <p className="success-text">{message}</p>}
          {error && <p className="error-text">{error}</p>}
        </section>

        <section className="panel">
          <div className="panel-header"><h3>Product catalog</h3><span>{products.length} items</span></div>
          <ul className="product-list interactive-list">
            {products.map((product) => (
              <li key={product.id} className="interactive-row align-start">
                <div>
                  <strong>{product.name}</strong>
                  <span>{product.categoryName || 'Uncategorized'} · {product.supplierName || 'No supplier'}</span>
                  <span>Qty: {product.totalQuantity} · Reorder: {product.reorderLevel} · Target: {product.targetStock}</span>
                  <div className="mini-tags">{product.inventoryByBranch?.map((branch) => <span key={branch.id} className="mini-tag">{branch.name}: {branch.quantity}</span>)}</div>
                </div>
                {isAdmin ? <button className="danger-btn" onClick={() => api.deleteProduct(product.id).then(loadData)}>Delete</button> : <span className="sale-badge neutral">View only</span>}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Layout>
  );
}
