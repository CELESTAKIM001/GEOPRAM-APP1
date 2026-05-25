import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { io } from 'socket.io-client';

const defaultConfig = {
  apiBaseUrl: '',
  socketUrl: '',
  token: '',
  email: '',
  role: 'user'
};

export default function Dashboard({ apiBaseUrl = '', socketUrl = '' }) {
  const [config, setConfig] = useState({
    ...defaultConfig,
    apiBaseUrl,
    socketUrl
  });
  const [items, setItems] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [phone, setPhone] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [newItem, setNewItem] = useState({ title: '', description: '', price: '', type: 'service' });
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('Connect your backend to populate the dashboard.');
  const [statusType, setStatusType] = useState('info');

  const isConfigured = Boolean(config.apiBaseUrl && config.token && config.email);

  const apiConfig = useMemo(() => ({
    headers: { Authorization: `Bearer ${config.token}` }
  }), [config.token]);

  const buildUrl = (path) => {
    if (!config.apiBaseUrl) {
      return '';
    }

    return `${config.apiBaseUrl.replace(/\/$/, '')}${path}`;
  };

  const fetchItems = async () => {
    const url = buildUrl('/api/items');

    if (!url) {
      setItems([]);
      return;
    }

    try {
      const res = await axios.get(url);
      setItems(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      console.error('Failed to fetch items', error);
      setStatusMessage('Unable to load catalog items. Verify your API URL and token.');
      setStatusType('error');
      setItems([]);
    }
  };

  const fetchTransactions = async () => {
    const url = buildUrl('/api/transactions');

    if (!url) {
      setTransactions([]);
      return;
    }

    try {
      const res = await axios.get(url, apiConfig);
      setTransactions(Array.isArray(res.data) ? res.data : []);
      setStatusMessage('Live dashboard data is synced.');
      setStatusType('success');
    } catch (error) {
      console.error('Failed to fetch transactions', error);
      setStatusMessage('Unable to load transactions. Check your backend credentials.');
      setStatusType('error');
      setTransactions([]);
    }
  };

  useEffect(() => {
    if (!isConfigured) {
      setStatusMessage('Connect your backend to populate the dashboard.');
      setStatusType('info');
      setItems([]);
      setTransactions([]);
      return undefined;
    }

    fetchItems();
    fetchTransactions();

    const socketBaseUrl = config.socketUrl || config.apiBaseUrl;

    if (!socketBaseUrl) {
      return undefined;
    }

    const socket = io(socketBaseUrl, { transports: ['websocket'] });
    socket.emit('register', config.email);

    socket.on('transactionUpdated', (updatedTx) => {
      setTransactions((prev) => prev.map((tx) => tx.CheckoutRequestID === updatedTx.CheckoutRequestID ? updatedTx : tx));
    });

    socket.on('adminTransactionUpdate', (updatedTx) => {
      if (config.role === 'admin') {
        setTransactions((prev) => {
          const exists = prev.some((tx) => tx.CheckoutRequestID === updatedTx.CheckoutRequestID);
          if (exists) {
            return prev.map((tx) => tx.CheckoutRequestID === updatedTx.CheckoutRequestID ? updatedTx : tx);
          }
          return [updatedTx, ...prev];
        });
      }
    });

    return () => socket.disconnect();
  }, [config.apiBaseUrl, config.email, config.role, config.socketUrl, isConfigured, apiConfig]);

  const handleCreateItem = async (event) => {
    event.preventDefault();

    if (!isConfigured) {
      setStatusMessage('Add your backend details before creating a catalog item.');
      setStatusType('error');
      return;
    }

    setLoading(true);

    try {
      await axios.post(buildUrl('/api/items'), newItem, apiConfig);
      await fetchItems();
      setNewItem({ title: '', description: '', price: '', type: 'service' });
      setStatusMessage('Catalog item published successfully.');
      setStatusType('success');
    } catch (error) {
      console.error('Failed to create item', error);
      setStatusMessage('Unable to publish the item. Verify the backend and your admin token.');
      setStatusType('error');
    } finally {
      setLoading(false);
    }
  };

  const handlePay = async (amount) => {
    if (!isConfigured) {
      setStatusMessage('Add your backend details before processing a payment.');
      setStatusType('error');
      return;
    }

    const parsedAmount = Number(amount);

    if (!phone) {
      setStatusMessage('Enter a phone number to start a payment request.');
      setStatusType('error');
      return;
    }

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setStatusMessage('Enter a valid payment amount before requesting a payout.');
      setStatusType('error');
      return;
    }

    setLoading(true);

    try {
      await axios.post(buildUrl('/api/pay'), { amount: parsedAmount, phone }, apiConfig);
      await fetchTransactions();
      setStatusMessage('Payment request sent. Await the confirmation response from your backend.');
      setStatusType('success');
    } catch (error) {
      console.error('Failed to initiate payment', error);
      setStatusMessage('Payment initialization failed. Check your backend integration.');
      setStatusType('error');
    } finally {
      setLoading(false);
    }
  };

  const stats = useMemo(() => {
    const successfulTransactions = transactions.filter((transaction) => transaction.Status === 'Success').length;
    const pendingTransactions = transactions.filter((transaction) => transaction.Status === 'Pending').length;
    const totalValue = transactions.reduce((sum, transaction) => sum + Number(transaction.Amount || 0), 0);

    return [
      { label: 'Catalog items', value: items.length, tone: '#92c5ff' },
      { label: 'Successful payments', value: successfulTransactions, tone: '#7ce7b8' },
      { label: 'Pending payments', value: pendingTransactions, tone: '#ffd36e' },
      { label: 'Total value', value: `KES ${totalValue.toLocaleString()}`, tone: '#d7b4ff' }
    ];
  }, [items.length, transactions]);

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(180deg, #07111f 0%, #0c1a2f 45%, #101f35 100%)', color: '#f4f7fb', fontFamily: 'Inter, Segoe UI, Arial, sans-serif', padding: '24px' }}>
      <style>{`
        * { box-sizing: border-box; }
        .dashboard-shell { max-width: 1200px; margin: 0 auto; }
        .hero-card {
          border-radius: 24px;
          background: linear-gradient(135deg, rgba(45, 96, 168, 0.9), rgba(17, 36, 74, 0.95));
          padding: 28px;
          box-shadow: 0 18px 40px rgba(5, 8, 20, 0.35);
          border: 1px solid rgba(145, 181, 255, 0.16);
        }
        .hero-grid {
          display: grid;
          grid-template-columns: 2fr 1fr;
          gap: 24px;
          align-items: start;
        }
        .hero-badge {
          padding: 6px 12px;
          border-radius: 999px;
          background: rgba(124, 231, 184, 0.18);
          color: #bfffe0;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          font-size: 0.9rem;
          margin-bottom: 12px;
        }
        .stats-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 16px;
          margin-top: 24px;
        }
        .stat-card, .panel-card {
          border: 1px solid rgba(145, 181, 255, 0.14);
          border-radius: 20px;
          background: rgba(8, 16, 32, 0.8);
          padding: 18px;
          box-shadow: 0 12px 30px rgba(5, 8, 20, 0.2);
        }
        .stat-value {
          font-size: 1.8rem;
          font-weight: 700;
          margin-top: 10px;
        }
        .section-grid {
          display: grid;
          grid-template-columns: 1.25fr 1fr;
          gap: 20px;
          margin-top: 24px;
        }
        .field-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 12px;
        }
        .dashboard-input, .dashboard-select, .dashboard-textarea {
          width: 100%;
          border-radius: 12px;
          border: 1px solid rgba(145, 181, 255, 0.16);
          background: rgba(13, 22, 39, 0.95);
          color: #f4f7fb;
          padding: 12px 14px;
          font-size: 0.98rem;
        }
        .dashboard-input::placeholder, .dashboard-textarea::placeholder {
          color: #8fa5c8;
        }
        .primary-btn, .secondary-btn {
          border: 0;
          border-radius: 999px;
          padding: 12px 18px;
          font-weight: 700;
          cursor: pointer;
          transition: transform 120ms ease, opacity 120ms ease;
        }
        .primary-btn:hover, .secondary-btn:hover { transform: translateY(-1px); }
        .primary-btn { background: linear-gradient(135deg, #7ce7b8, #51a0ff); color: #07111f; }
        .secondary-btn { background: rgba(124, 231, 184, 0.14); color: #fff; border: 1px solid rgba(124, 231, 184, 0.3); }
        .status-pill {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          border-radius: 999px;
          padding: 6px 12px;
          font-weight: 700;
          font-size: 0.9rem;
          margin-bottom: 18px;
        }
        .status-success { background: rgba(124, 231, 184, 0.15); color: #bfffe0; }
        .status-error { background: rgba(255, 127, 127, 0.16); color: #ffc8c8; }
        .status-info { background: rgba(146, 197, 255, 0.16); color: #d8ebff; }
        .muted { color: #9fb3d5; }
        .catalog-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 16px;
          margin-top: 18px;
        }
        .catalog-card {
          border-radius: 18px;
          padding: 18px;
          background: rgba(10, 18, 32, 0.9);
          border: 1px solid rgba(145, 181, 255, 0.12);
          display: flex;
          flex-direction: column;
          gap: 12px;
          min-height: 220px;
        }
        .catalog-tag {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 4px 10px;
          border-radius: 999px;
          font-size: 0.8rem;
          font-weight: 700;
          text-transform: uppercase;
          background: rgba(82, 160, 255, 0.16);
          color: #d9ebff;
          width: fit-content;
        }
        .table-wrap {
          overflow-x: auto;
          margin-top: 14px;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          min-width: 720px;
        }
        th, td {
          padding: 12px 14px;
          border-bottom: 1px solid rgba(145, 181, 255, 0.12);
          text-align: left;
        }
        th { color: #dce9ff; font-size: 0.9rem; }
        .empty-state {
          padding: 18px;
          border-radius: 16px;
          background: rgba(13, 22, 39, 0.95);
          border: 1px dashed rgba(145, 181, 255, 0.2);
          color: #d4def0;
        }
        @media (max-width: 960px) {
          .hero-grid, .section-grid { grid-template-columns: 1fr; }
        }
      `}</style>

      <div className="dashboard-shell">
        <section className="hero-card">
          <div className="hero-grid">
            <div>
              <div className="hero-badge">🚀 GeoPramTech Operations Desk</div>
              <h1 style={{ margin: '0 0 10px 0', fontSize: '2.1rem' }}>Professional dashboard for your live operations and payments.</h1>
              <p className="muted" style={{ marginTop: 0, maxWidth: 760, lineHeight: 1.7 }}>
                Connect your backend, verify your credentials, and manage services, payments, and transactions from a production-ready workspace. No placeholder values are embedded in the app.
              </p>
              <div style={{ marginTop: 18, display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                <button type="button" className="secondary-btn" onClick={() => setStatusMessage('Use the configuration panel below to connect to your backend and refresh the dashboard.')}>How to connect</button>
              </div>
            </div>

            <div className="panel-card" style={{ padding: 20 }}>
              <p style={{ marginTop: 0, fontWeight: 700 }}>Connection status</p>
              <div className={`status-pill ${statusType === 'success' ? 'status-success' : statusType === 'error' ? 'status-error' : 'status-info'}`}>
                <span>{statusType === 'success' ? '●' : statusType === 'error' ? '●' : '●'}</span>
                {isConfigured ? 'Live sync ready' : 'Awaiting backend configuration'}
              </div>
              <p className="muted" style={{ marginBottom: 12 }}>{statusMessage}</p>
              <div style={{ display: 'grid', gap: 8 }}>
                <div><strong>API URL:</strong> {config.apiBaseUrl || 'Not configured'}</div>
                <div><strong>User email:</strong> {config.email || 'Not configured'}</div>
                <div><strong>Role:</strong> {config.role}</div>
              </div>
            </div>
          </div>

          <div className="stats-grid">
            {stats.map((stat) => (
              <div className="stat-card" key={stat.label}>
                <div className="muted" style={{ fontSize: '0.95rem' }}>{stat.label}</div>
                <div className="stat-value" style={{ color: stat.tone }}>{stat.value}</div>
              </div>
            ))}
          </div>
        </section>

        <div className="section-grid">
          <section className="panel-card">
            <h2 style={{ marginTop: 0 }}>Backend configuration</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Paste your real deployment URLs and token. These inputs are not seeded with sample values.
            </p>
            <div className="field-grid" style={{ marginTop: 16 }}>
              <label>
                <span className="muted" style={{ display: 'block', marginBottom: 6 }}>API base URL</span>
                <input
                  className="dashboard-input"
                  type="url"
                  value={config.apiBaseUrl}
                  placeholder="https://your-backend-url.com"
                  onChange={(event) => setConfig((prev) => ({ ...prev, apiBaseUrl: event.target.value }))}
                />
              </label>
              <label>
                <span className="muted" style={{ display: 'block', marginBottom: 6 }}>Socket URL</span>
                <input
                  className="dashboard-input"
                  type="url"
                  value={config.socketUrl}
                  placeholder="https://your-socket-url.com"
                  onChange={(event) => setConfig((prev) => ({ ...prev, socketUrl: event.target.value }))}
                />
              </label>
              <label>
                <span className="muted" style={{ display: 'block', marginBottom: 6 }}>Access token</span>
                <input
                  className="dashboard-input"
                  type="password"
                  value={config.token}
                  placeholder="Paste JWT or bearer token"
                  onChange={(event) => setConfig((prev) => ({ ...prev, token: event.target.value }))}
                />
              </label>
              <label>
                <span className="muted" style={{ display: 'block', marginBottom: 6 }}>User email</span>
                <input
                  className="dashboard-input"
                  type="email"
                  value={config.email}
                  placeholder="user@example.com"
                  onChange={(event) => setConfig((prev) => ({ ...prev, email: event.target.value }))}
                />
              </label>
              <label>
                <span className="muted" style={{ display: 'block', marginBottom: 6 }}>Role</span>
                <select
                  className="dashboard-select"
                  value={config.role}
                  onChange={(event) => setConfig((prev) => ({ ...prev, role: event.target.value }))}
                >
                  <option value="user">Customer</option>
                  <option value="admin">Admin</option>
                </select>
              </label>
            </div>
          </section>

          <section className="panel-card">
            <h2 style={{ marginTop: 0 }}>Quick actions</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Use the live controls below to publish services, initiate M-Pesa payments, and monitor transaction status.
            </p>

            <div style={{ marginTop: 18, display: 'grid', gap: 12 }}>
              <div className="field-grid">
                <label>
                  <span className="muted" style={{ display: 'block', marginBottom: 6 }}>Customer phone</span>
                  <input
                    className="dashboard-input"
                    type="tel"
                    placeholder="2547XXXXXXXX"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                  />
                </label>
                <label>
                  <span className="muted" style={{ display: 'block', marginBottom: 6 }}>Payment amount</span>
                  <input
                    className="dashboard-input"
                    type="number"
                    min="1"
                    placeholder="2500"
                    value={paymentAmount}
                    onChange={(event) => setPaymentAmount(event.target.value)}
                  />
                </label>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button type="button" className="primary-btn" onClick={() => handlePay(paymentAmount)} disabled={loading}>Run payment flow</button>
                <button type="button" className="secondary-btn" onClick={() => setStatusMessage('Refresh the dashboard to pull the latest transactions and catalog data.')}>Refresh sync</button>
              </div>
            </div>
          </section>
        </div>

        <div className="section-grid">
          <section className="panel-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div>
                <h2 style={{ margin: 0 }}>Catalog management</h2>
                <p className="muted" style={{ marginBottom: 0 }}>Publish live service offerings when your admin backend is connected.</p>
              </div>
            </div>

            {config.role === 'admin' ? (
              <form onSubmit={handleCreateItem} style={{ marginTop: 18, display: 'grid', gap: 12 }}>
                <div className="field-grid">
                  <label>
                    <span className="muted" style={{ display: 'block', marginBottom: 6 }}>Title</span>
                    <input
                      className="dashboard-input"
                      type="text"
                      value={newItem.title}
                      onChange={(event) => setNewItem((prev) => ({ ...prev, title: event.target.value }))}
                      placeholder="Service or product name"
                      required
                    />
                  </label>
                  <label>
                    <span className="muted" style={{ display: 'block', marginBottom: 6 }}>Type</span>
                    <select
                      className="dashboard-select"
                      value={newItem.type}
                      onChange={(event) => setNewItem((prev) => ({ ...prev, type: event.target.value }))}
                    >
                      <option value="service">Service</option>
                      <option value="product">Product</option>
                      <option value="event">Event</option>
                    </select>
                  </label>
                </div>
                <label>
                  <span className="muted" style={{ display: 'block', marginBottom: 6 }}>Description</span>
                  <textarea
                    className="dashboard-textarea"
                    rows="3"
                    value={newItem.description}
                    onChange={(event) => setNewItem((prev) => ({ ...prev, description: event.target.value }))}
                    placeholder="Describe the offer in a few words"
                  />
                </label>
                <div className="field-grid">
                  <label>
                    <span className="muted" style={{ display: 'block', marginBottom: 6 }}>Price (KES)</span>
                    <input
                      className="dashboard-input"
                      type="number"
                      min="0"
                      value={newItem.price}
                      onChange={(event) => setNewItem((prev) => ({ ...prev, price: event.target.value }))}
                      placeholder="2500"
                      required
                    />
                  </label>
                  <div style={{ display: 'flex', alignItems: 'end' }}>
                    <button type="submit" className="primary-btn" disabled={loading} style={{ width: '100%' }}>
                      {loading ? 'Publishing...' : 'Publish listing'}
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <div className="empty-state" style={{ marginTop: 18 }}>
                Switch to <strong>Admin</strong> to publish catalog items and manage the service directory.
              </div>
            )}

            <div className="catalog-grid">
              {items.length > 0 ? (
                items.map((item) => (
                  <div className="catalog-card" key={item._id || `${item.title}-${item.price}`}>
                    <span className="catalog-tag">{item.type}</span>
                    <div>
                      <h3 style={{ margin: '0 0 6px 0' }}>{item.title}</h3>
                      <p className="muted" style={{ margin: 0 }}>{item.description || 'No description provided.'}</p>
                    </div>
                    <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>KES {Number(item.price || 0).toLocaleString()}</strong>
                      <button type="button" className="secondary-btn" onClick={() => handlePay(Number(item.price || 0))}>Buy now</button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="empty-state" style={{ gridColumn: '1 / -1' }}>
                  No catalog items are available yet. Connect to your backend and publish your first listing to populate this section.
                </div>
              )}
            </div>
          </section>

          <section className="panel-card">
            <h2 style={{ marginTop: 0 }}>Recent transactions</h2>
            <p className="muted" style={{ marginTop: 0 }}>The table updates from your live backend and supports both customer and admin views.</p>

            <div className="table-wrap">
              {transactions.length > 0 ? (
                <table>
                  <thead>
                    <tr>
                      {config.role === 'admin' && <th>User account</th>}
                      <th>Receipt</th>
                      <th>Phone</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Response</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.map((transaction) => (
                      <tr key={transaction._id || transaction.CheckoutRequestID}>
                        {config.role === 'admin' && <td>{transaction.UserEmail || 'N/A'}</td>}
                        <td>{transaction.MpesaReceiptNumber || transaction.CheckoutRequestID || 'Pending'}</td>
                        <td>{transaction.PhoneNumber || 'Not provided'}</td>
                        <td>KES {Number(transaction.Amount || 0).toLocaleString()}</td>
                        <td>{transaction.Status || 'Pending'}</td>
                        <td>{transaction.ResultDesc || 'Awaiting backend response.'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="empty-state">
                  No transaction history is available yet. Once your backend is connected, this table will show real payment activity.
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
