import { NavLink, useNavigate } from 'react-router-dom';
import { clearAuth, getUser, hasRole } from '../auth';

export default function Layout({ title, subtitle, children }) {
  const user = getUser();
  const navigate = useNavigate();
  const isAdmin = hasRole('admin');

  const navItems = [
    ['/dashboard', 'Dashboard'],
    ['/products', 'Inventory'],
    ['/purchases', 'Purchases'],
    ['/sales', 'Sales'],
    ['/transfers', 'Transfers'],
    ['/masters', 'Suppliers & Setup']
  ];

  return (
    <div className="app-shell">
      <header className="top-bar glass">
        <div>
          <p className="eyebrow">Small business inventory suite</p>
          <h1>{title || 'Inventory Management'}</h1>
          {subtitle && <p className="subtitle">{subtitle}</p>}
        </div>
        <div className="top-actions">
          <nav>
            {navItems.map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}
          </nav>
          <div className="user-pill">
            <div>
              <strong>{user?.username}</strong>
              <div className="muted-text">{isAdmin ? 'Administrator' : 'Staff member'}</div>
            </div>
            <span className={`role-chip ${isAdmin ? '' : 'warning'}`}>{isAdmin ? 'Admin access' : 'Staff access'}</span>
            <button onClick={() => { clearAuth(); navigate('/'); }}>Logout</button>
          </div>
        </div>
      </header>
      <main className="content">{children}</main>
    </div>
  );
}
