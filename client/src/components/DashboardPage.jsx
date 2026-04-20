import { useEffect, useState } from 'react';
import Layout from './Layout';
import { api } from '../api';

function StatCard({ label, value, help }) {
  return <div className="stat-card"><div className="muted-text">{label}</div><h3>{value}</h3><p>{help}</p></div>;
}

export default function DashboardPage() {
  const [data, setData] = useState(null);

  useEffect(() => { api.getDashboard().then(setData); }, []);
  if (!data) return <Layout title="Dashboard" subtitle="Loading analytics..." />;

  return (
    <Layout title="Dashboard" subtitle="Analytics, alerts, branch stock, and recent activity">
      <section className="grid dashboard-stats">
        <StatCard label="Products" value={data.overview.totalProducts} help="Catalog currently tracked" />
        <StatCard label="Suppliers" value={data.overview.totalSuppliers} help="Supplier records maintained" />
        <StatCard label="Branches" value={data.overview.totalBranches} help="Locations tracked" />
        <StatCard label="Inventory Units" value={data.overview.totalInventoryUnits} help="Current stock across branches" />
        <StatCard label="Sales Value" value={`₹${Math.round(data.overview.totalSalesValue)}`} help="Historical revenue captured" />
        <StatCard label="Purchase Value" value={`₹${Math.round(data.overview.totalPurchaseValue)}`} help="Historical procurement total" />
      </section>

      <section className="grid two-cols">
        <div className="panel">
          <div className="panel-header"><h3>Low-stock alerts</h3><span>{data.lowStockProducts.length}</span></div>
          <ul className="list-table">
            {data.lowStockProducts.map((item) => (
              <li key={item.id}><strong>{item.name}</strong><span>Qty {item.totalQuantity} / reorder {item.reorderLevel}</span></li>
            ))}
            {!data.lowStockProducts.length && <p>No low-stock items right now.</p>}
          </ul>
        </div>

        <div className="panel">
          <div className="panel-header"><h3>Overstock signals</h3><span>{data.overstockProducts.length}</span></div>
          <ul className="list-table">
            {data.overstockProducts.map((item) => (
              <li key={item.id}><strong>{item.name}</strong><span>Qty {item.totalQuantity} / target {item.targetStock}</span></li>
            ))}
            {!data.overstockProducts.length && <p>No overstock issues detected.</p>}
          </ul>
        </div>
      </section>

      <section className="grid two-cols">
        <div className="panel">
          <h3>Sales trend (last 7 days)</h3>
          <div className="chart-list">
            {data.salesTrend.map((point) => (
              <div key={point.day} className="bar-row">
                <span>{point.day}</span>
                <div className="bar-track"><div className="bar-fill" style={{ width: `${Math.max(8, point.quantity * 14)}px` }} /></div>
                <strong>{point.quantity}</strong>
              </div>
            ))}
          </div>
        </div>

        <div className="panel">
          <h3>Branch-wise stock</h3>
          <ul className="list-table">
            {data.branchStock.map((branch) => <li key={branch.id}><strong>{branch.name}</strong><span>{branch.totalQuantity} units</span></li>)}
          </ul>
        </div>
      </section>

      <section className="grid two-cols">
        <div className="panel">
          <h3>Demand insight</h3>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Product</th><th>Sold (14d)</th><th>Current</th><th>Insight</th></tr></thead>
              <tbody>
                {data.demandInsights.map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}</td><td>{item.soldLast14Days}</td><td>{item.totalQuantity}</td><td>{item.recommendation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <h3>Recent stock movement</h3>
          <ul className="product-list history-list">
            {data.recentActivity.map((row) => (
              <li key={row.id}>
                <div>
                  <strong>{row.productName}</strong>
                  <span>{row.branchName} · {row.movementType.replace('_', ' ')}</span>
                  <span className="muted-text">{new Date(row.createdAt).toLocaleString()}</span>
                </div>
                <span className={`sale-badge ${row.quantity < 0 ? 'danger' : ''}`}>{row.quantity > 0 ? `+${row.quantity}` : row.quantity}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </Layout>
  );
}
