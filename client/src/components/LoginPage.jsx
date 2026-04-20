import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { saveAuth } from '../auth';

export default function LoginPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const data = await api.login(form);
      saveAuth(data.token, data.user);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-box hero-card">
        <p className="eyebrow">Inventory Management For Small Businesses</p>
        <form onSubmit={handleSubmit}>
          <input type="text" placeholder="Username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required />
          <input type="password" placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
          <button type="submit" disabled={loading}>{loading ? 'Signing In...' : 'Login'}</button>
        </form>
        {error && <p className="error-text">{error}</p>}
        <div className="demo-box grid two-cols compact">
          <div><strong>Admin</strong><div>admin / admin123</div></div>
          <div><strong>Staff</strong><div>staff / staff123</div></div>
        </div>
      </div>
    </div>
  );
}
