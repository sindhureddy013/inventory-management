import { useEffect, useState } from 'react';
import Layout from './Layout';
import { api } from '../api';
import { hasRole } from '../auth';

export default function MastersPage() {
  const isAdmin = hasRole('admin');
  const [meta, setMeta] = useState({ branches: [], categories: [], suppliers: [] });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [forms, setForms] = useState({ category: '', branchName: '', branchLocation: '', supplierName: '', contactName: '', phone: '', email: '' });

  const loadData = async () => setMeta(await api.getMeta());
  useEffect(() => { loadData(); }, []);

  const handleCreate = async (type) => {
    setMessage(''); setError('');
    try {
      if (type === 'category') await api.addCategory({ name: forms.category });
      if (type === 'branch') await api.addBranch({ name: forms.branchName, location: forms.branchLocation });
      if (type === 'supplier') await api.addSupplier({ name: forms.supplierName, contactName: forms.contactName, phone: forms.phone, email: forms.email });
      setMessage(`${type[0].toUpperCase() + type.slice(1)} added successfully.`);
      setForms({ category: '', branchName: '', branchLocation: '', supplierName: '', contactName: '', phone: '', email: '' });
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Layout title="Suppliers, categories, and branches" subtitle="Master data for procurement and branch-wise tracking">
      {!isAdmin && <div className="panel"><p className="info-text">Staff can review master data. Creating new categories, branches, or suppliers is limited to admins.</p></div>}
      <div className="grid three-cols">
        <section className="panel">
          <div className="panel-header"><h3>Categories</h3><span>{meta.categories.length}</span></div>
          {isAdmin && <div className="stack-form"><input placeholder="New category" value={forms.category} onChange={(e) => setForms({ ...forms, category: e.target.value })} /><button onClick={() => handleCreate('category')}>Add category</button></div>}
          <ul className="list-table">{meta.categories.map((item) => <li key={item.id}><strong>{item.name}</strong></li>)}</ul>
        </section>

        <section className="panel">
          <div className="panel-header"><h3>Branches</h3><span>{meta.branches.length}</span></div>
          {isAdmin && <div className="stack-form"><input placeholder="Branch name" value={forms.branchName} onChange={(e) => setForms({ ...forms, branchName: e.target.value })} /><input placeholder="Location" value={forms.branchLocation} onChange={(e) => setForms({ ...forms, branchLocation: e.target.value })} /><button onClick={() => handleCreate('branch')}>Add branch</button></div>}
          <ul className="list-table">{meta.branches.map((item) => <li key={item.id}><strong>{item.name}</strong><span>{item.location || 'No location'}</span></li>)}</ul>
        </section>

        <section className="panel">
          <div className="panel-header"><h3>Suppliers</h3><span>{meta.suppliers.length}</span></div>
          {isAdmin && <div className="stack-form"><input placeholder="Supplier name" value={forms.supplierName} onChange={(e) => setForms({ ...forms, supplierName: e.target.value })} /><input placeholder="Contact person" value={forms.contactName} onChange={(e) => setForms({ ...forms, contactName: e.target.value })} /><input placeholder="Phone" value={forms.phone} onChange={(e) => setForms({ ...forms, phone: e.target.value })} /><input placeholder="Email" value={forms.email} onChange={(e) => setForms({ ...forms, email: e.target.value })} /><button onClick={() => handleCreate('supplier')}>Add supplier</button></div>}
          <ul className="list-table">{meta.suppliers.map((item) => <li key={item.id}><strong>{item.name}</strong><span>{item.contactName || 'No contact'} · {item.phone || 'No phone'}</span></li>)}</ul>
        </section>
      </div>
      {message && <p className="success-text">{message}</p>}
      {error && <p className="error-text">{error}</p>}
    </Layout>
  );
}
