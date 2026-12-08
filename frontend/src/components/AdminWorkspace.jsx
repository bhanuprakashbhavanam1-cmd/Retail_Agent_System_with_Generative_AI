import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ApiError,
  fetchAdminConversations,
  fetchAdminCustomers,
  fetchAdminOrders,
  fetchAdminOverview,
  fetchAdminProducts,
  updateAdminOrderStatus,
  updateAdminPolicy,
  updateAdminProduct,
} from "../api";
import { AgentProgressBar } from "./AgentProgressBar";
import {
  ArrowUpIcon,
  CheckIcon,
  ChevronDownIcon,
  FileTextIcon,
  IntentIcon,
  LayoutGridIcon,
  LogOutIcon,
  MessageSquareIcon,
  MoonIcon,
  NorthstarLogo,
  RefreshIcon,
  SearchIcon,
  SidebarIcon,
  SlidersIcon,
  SunIcon,
  TrashIcon,
  UsersIcon,
} from "./Icons";

const ADMIN_TABS = [
  { id: "overview", label: "Overview", icon: LayoutGridIcon },
  { id: "orders", label: "Orders", icon: () => <IntentIcon intent="order" size={15} /> },
  { id: "products", label: "Catalog", icon: () => <IntentIcon intent="product" size={15} /> },
  { id: "customers", label: "Customers", icon: UsersIcon },
  { id: "logs", label: "Support Logs", icon: MessageSquareIcon },
  { id: "policies", label: "Policies", icon: SlidersIcon },
  { id: "copilot", label: "AI Copilot", icon: () => <NorthstarLogo size={14} /> },
];

const ORDER_STATUSES = ["processing", "shipped", "delivered", "returned", "cancelled"];
const PAGE_SIZE = 20;

function formatCurrency(value) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "USD",
  }).format(Number(value || 0));
}

function formatTime(isoString) {
  if (!isoString) return "";
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(isoString));
  } catch {
    return "";
  }
}

function getEngineName(health) {
  if (!health) return "offline";
  if (health.llm_mode === "openai") return health.openai_model || "gpt-4o-mini";
  if (health.llm_mode === "gemini") return health.gemini_model || "gemini";
  return "local-demo";
}

export function AdminWorkspace({
  token,
  user,
  health,
  onRefreshHealth,
  theme,
  onToggleTheme,
  onSignOut,
  onSessionExpired,
  activeSessionId,
  chatMessages,
  streamingProgress,
  isStreaming,
  chatError,
  onSendMessage,
  onDeleteSession,
  deletingSessionId,
  onDismissChatError,
}) {
  const [activeTab, setActiveTab] = useState("overview");
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth > 900 : true
  );
  const [showSystemInfo, setShowSystemInfo] = useState(false);
  const [toast, setToast] = useState("");
  const [errorBanner, setErrorBanner] = useState("");

  // Overview + Policies
  const [overview, setOverview] = useState(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [policyDrafts, setPolicyDrafts] = useState({});
  const [savingPolicy, setSavingPolicy] = useState("");

  // Orders
  const [ordersData, setOrdersData] = useState({ total: 0, orders: [] });
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatus, setOrderStatus] = useState("");
  const [orderOffset, setOrderOffset] = useState(0);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [savingOrderId, setSavingOrderId] = useState(null);

  // Products
  const [productsData, setProductsData] = useState({
    total: 0,
    categories: [],
    products: [],
  });
  const [productSearch, setProductSearch] = useState("");
  const [productCategory, setProductCategory] = useState("");
  const [productOffset, setProductOffset] = useState(0);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [productEdits, setProductEdits] = useState({});
  const [savingProductId, setSavingProductId] = useState(null);

  // Customers
  const [customersData, setCustomersData] = useState({ total: 0, customers: [] });
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerOffset, setCustomerOffset] = useState(0);
  const [loadingCustomers, setLoadingCustomers] = useState(false);

  // Support Logs
  const [logsData, setLogsData] = useState([]);
  const [logsSearch, setLogsSearch] = useState("");
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Embedded Copilot
  const [draft, setDraft] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const popoverRef = useRef(null);
  const chatEndRef = useRef(null);

  const notify = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? "" : curr));
    }, 2400);
  }, []);

  const handleApiError = useCallback(
    (err, fallback) => {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired?.("Your session expired. Please sign in again.");
        return;
      }
      setErrorBanner(err?.message || fallback);
    },
    [onSessionExpired]
  );

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const data = await fetchAdminOverview(token);
      setOverview(data);
      const drafts = {};
      for (const policy of data.policies || []) {
        drafts[policy.topic] = policy.details;
      }
      setPolicyDrafts(drafts);
      setErrorBanner("");
    } catch (err) {
      handleApiError(err, "Failed to load admin overview.");
    } finally {
      setLoadingOverview(false);
    }
  }, [token, handleApiError]);

  const loadOrders = useCallback(async () => {
    setLoadingOrders(true);
    try {
      const data = await fetchAdminOrders(token, {
        search: orderSearch,
        status: orderStatus,
        limit: PAGE_SIZE,
        offset: orderOffset,
      });
      setOrdersData(data);
      setErrorBanner("");
    } catch (err) {
      handleApiError(err, "Failed to load orders.");
    } finally {
      setLoadingOrders(false);
    }
  }, [token, orderSearch, orderStatus, orderOffset, handleApiError]);

  const loadProducts = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const data = await fetchAdminProducts(token, {
        search: productSearch,
        category: productCategory,
        limit: PAGE_SIZE,
        offset: productOffset,
      });
      setProductsData(data);
      const edits = {};
      for (const item of data.products || []) {
        edits[item.id] = { price: String(item.price), stock: String(item.stock) };
      }
      setProductEdits(edits);
      setErrorBanner("");
    } catch (err) {
      handleApiError(err, "Failed to load products.");
    } finally {
      setLoadingProducts(false);
    }
  }, [token, productSearch, productCategory, productOffset, handleApiError]);

  const loadCustomers = useCallback(async () => {
    setLoadingCustomers(true);
    try {
      const data = await fetchAdminCustomers(token, {
        search: customerSearch,
        limit: PAGE_SIZE,
        offset: customerOffset,
      });
      setCustomersData(data);
      setErrorBanner("");
    } catch (err) {
      handleApiError(err, "Failed to load customers.");
    } finally {
      setLoadingCustomers(false);
    }
  }, [token, customerSearch, customerOffset, handleApiError]);

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const data = await fetchAdminConversations(token, {
        search: logsSearch,
        limit: 60,
      });
      setLogsData(data.messages || []);
      setErrorBanner("");
    } catch (err) {
      handleApiError(err, "Failed to load support logs.");
    } finally {
      setLoadingLogs(false);
    }
  }, [token, logsSearch, handleApiError]);

  useEffect(() => {
    if (activeTab === "overview" || activeTab === "policies") {
      loadOverview();
    } else if (activeTab === "orders") {
      loadOrders();
    } else if (activeTab === "products") {
      loadProducts();
    } else if (activeTab === "customers") {
      loadCustomers();
    } else if (activeTab === "logs") {
      loadLogs();
    }
  }, [activeTab, loadOverview, loadOrders, loadProducts, loadCustomers, loadLogs]);

  useEffect(() => {
    function handleOutsideClick(event) {
      if (popoverRef.current && !popoverRef.current.contains(event.target)) {
        setShowSystemInfo(false);
      }
    }
    if (showSystemInfo) {
      document.addEventListener("mousedown", handleOutsideClick);
      return () => document.removeEventListener("mousedown", handleOutsideClick);
    }
  }, [showSystemInfo]);

  useEffect(() => {
    if (activeTab === "copilot") {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [activeTab, chatMessages.length, isStreaming, streamingProgress?.completedAgents?.length]);

  useEffect(() => {
    if (!confirmClear) return;
    const timer = setTimeout(() => setConfirmClear(false), 3000);
    return () => clearTimeout(timer);
  }, [confirmClear]);

  async function handleOrderStatusChange(orderId, nextStatus) {
    setSavingOrderId(orderId);
    try {
      const updated = await updateAdminOrderStatus(token, orderId, nextStatus);
      setOrdersData((prev) => ({
        ...prev,
        orders: prev.orders.map((row) => (row.id === orderId ? updated : row)),
      }));
      notify(`Order #${orderId} updated to ${nextStatus}`);
    } catch (err) {
      handleApiError(err, "Could not update order status.");
    } finally {
      setSavingOrderId(null);
    }
  }

  async function handleSaveProduct(productId) {
    const edit = productEdits[productId];
    if (!edit) return;
    const price = Number(edit.price);
    const stock = Number(edit.stock);
    if (!Number.isFinite(price) || price <= 0 || !Number.isInteger(stock) || stock < 0) {
      setErrorBanner("Enter a valid positive price and non-negative integer stock.");
      return;
    }
    setSavingProductId(productId);
    try {
      const updated = await updateAdminProduct(token, productId, { price, stock });
      setProductsData((prev) => ({
        ...prev,
        products: prev.products.map((p) => (p.id === productId ? updated : p)),
      }));
      notify(`Saved ${updated.name}`);
    } catch (err) {
      handleApiError(err, "Could not update product.");
    } finally {
      setSavingProductId(null);
    }
  }

  async function handleSavePolicy(topic) {
    const details = (policyDrafts[topic] || "").trim();
    if (details.length < 5) {
      setErrorBanner("Policy details must be at least 5 characters.");
      return;
    }
    setSavingPolicy(topic);
    try {
      const updated = await updateAdminPolicy(token, topic, details);
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              policies: prev.policies.map((p) => (p.topic === topic ? updated : p)),
            }
          : prev
      );
      notify(`${topic.charAt(0).toUpperCase() + topic.slice(1)} policy saved`);
    } catch (err) {
      handleApiError(err, "Could not update policy.");
    } finally {
      setSavingPolicy("");
    }
  }

  function selectTab(tabId) {
    setActiveTab(tabId);
    setErrorBanner("");
    if (window.innerWidth <= 900) {
      setSidebarOpen(false);
    }
  }

  const maxStatusCount = Math.max(
    1,
    ...(overview?.orders_by_status?.map((s) => s.count) || [1])
  );
  const maxIntentCount = Math.max(
    1,
    ...(overview?.chats_by_intent?.map((i) => i.count) || [1])
  );
  const engineLabel = getEngineName(health);

  return (
    <div className={`gpt-workspace ${sidebarOpen ? "sidebar-open" : "sidebar-closed"}`}>
      {sidebarOpen && (
        <div
          className="sidebar-scrim"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className="gpt-sidebar glass-sidebar" aria-label="Admin navigation">
        <div className="sidebar-top">
          <div className="brand-lockup">
            <span className="brand-mark">
              <NorthstarLogo size={16} />
            </span>
            <div className="brand-text-stack">
              <span className="brand-name">Northstar</span>
              <span className="admin-sidebar-tag">Admin Control</span>
            </div>
          </div>

          <button
            type="button"
            className="sidebar-icon-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          >
            <SidebarIcon size={16} />
          </button>
        </div>

        <nav className="admin-nav-list" aria-label="Admin sections">
          {ADMIN_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                className={`admin-nav-item ${isActive ? "is-active glass-panel" : ""}`}
                onClick={() => selectTab(tab.id)}
              >
                <span className="admin-nav-icon">
                  <Icon size={15} />
                </span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user glass-panel">
            <span className="user-avatar" aria-hidden="true">
              A
            </span>
            <div className="sidebar-user-meta">
              <span className="sidebar-user-email">{user?.email}</span>
              <span className="sidebar-user-role">Administrator</span>
            </div>
            <button
              type="button"
              className="sidebar-icon-btn"
              onClick={onSignOut}
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOutIcon size={15} />
            </button>
          </div>
        </div>
      </aside>

      <div className="gpt-main-column">
        <header className="gpt-topbar">
          <div className="topbar-left">
            {!sidebarOpen && (
              <button
                type="button"
                className="icon-glass-btn"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open sidebar"
                title="Open sidebar"
              >
                <SidebarIcon size={16} />
              </button>
            )}

            <div className="system-pill-wrap" ref={popoverRef}>
              <button
                type="button"
                className="model-selector-pill glass-panel"
                onClick={() => setShowSystemInfo((open) => !open)}
                aria-expanded={showSystemInfo}
              >
                <span
                  className={`status-dot ${health ? "is-online" : "is-offline"}`}
                  aria-hidden="true"
                />
                <span className="model-selector-name">Admin Console</span>
                <span className="model-selector-sub">{engineLabel}</span>
                <ChevronDownIcon size={13} />
              </button>

              {showSystemInfo && (
                <div className="system-popover glass-panel" role="dialog" aria-label="Backend status">
                  <div className="popover-head">
                    <span className="popover-title">System Status</span>
                    <button
                      type="button"
                      className="popover-refresh"
                      onClick={() => {
                        onRefreshHealth();
                        if (activeTab === "overview") loadOverview();
                      }}
                      title="Refresh status"
                    >
                      <RefreshIcon size={13} />
                    </button>
                  </div>
                  {health ? (
                    <div className="popover-grid">
                      <div className="popover-row">
                        <span>Engine</span>
                        <strong>{engineLabel}</strong>
                      </div>
                      <div className="popover-row">
                        <span>Policy RAG</span>
                        <strong>
                          {health.rag_mode === "chroma" ? "Chroma Vector" : "TF-IDF SQLite"}
                        </strong>
                      </div>
                      <div className="popover-row">
                        <span>Customers</span>
                        <strong>{health.data?.customers?.toLocaleString() ?? "—"}</strong>
                      </div>
                      <div className="popover-row">
                        <span>Products</span>
                        <strong>{health.data?.products?.toLocaleString() ?? "—"}</strong>
                      </div>
                      <div className="popover-row">
                        <span>Orders</span>
                        <strong>{health.data?.orders?.toLocaleString() ?? "—"}</strong>
                      </div>
                    </div>
                  ) : (
                    <p className="popover-offline">Backend unreachable.</p>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="topbar-right">
            {toast && (
              <div className="admin-toast glass-panel" role="status">
                <CheckIcon size={12} />
                <span>{toast}</span>
              </div>
            )}

            {activeTab === "copilot" && activeSessionId && chatMessages.length > 0 && (
              <button
                type="button"
                className={`clear-btn ${confirmClear ? "is-confirming" : ""}`}
                onClick={async () => {
                  if (!confirmClear) {
                    setConfirmClear(true);
                    return;
                  }
                  setConfirmClear(false);
                  await onDeleteSession?.(activeSessionId);
                }}
                disabled={isStreaming || Boolean(deletingSessionId)}
              >
                <TrashIcon size={14} />
                <span className="clear-label">
                  {deletingSessionId ? "Clearing…" : confirmClear ? "Confirm?" : "Clear"}
                </span>
              </button>
            )}

            <button
              type="button"
              className="icon-glass-btn"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} appearance`}
              title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
            >
              {theme === "light" ? <MoonIcon size={16} /> : <SunIcon size={16} />}
            </button>
          </div>
        </header>

        {activeTab !== "copilot" ? (
          <main className="admin-scroll-area">
            <div className="admin-container">
              {errorBanner && (
                <div className="chat-error glass-panel" role="alert">
                  <span>{errorBanner}</span>
                  <button
                    type="button"
                    className="dismiss-error-btn"
                    onClick={() => setErrorBanner("")}
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {activeTab === "overview" && (
                <section className="admin-section">
                  <div className="admin-section-head">
                    <div>
                      <h1 className="admin-title">Store Overview</h1>
                      <p className="admin-subtitle">
                        Live operational telemetry across all customers, orders, catalog, and AI support.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="clear-btn"
                      onClick={loadOverview}
                      disabled={loadingOverview}
                    >
                      <RefreshIcon size={13} />
                      <span>{loadingOverview ? "Refreshing…" : "Refresh"}</span>
                    </button>
                  </div>

                  <div className="kpi-grid">
                    <div className="kpi-card glass-panel">
                      <span className="kpi-label">Total Revenue</span>
                      <strong className="kpi-value">
                        {overview ? formatCurrency(overview.total_revenue) : "—"}
                      </strong>
                      <span className="kpi-meta">
                        Avg order {overview ? formatCurrency(overview.avg_order_value) : "—"}
                      </span>
                    </div>
                    <div className="kpi-card glass-panel">
                      <span className="kpi-label">Orders</span>
                      <strong className="kpi-value">
                        {overview ? overview.counts.orders.toLocaleString() : "—"}
                      </strong>
                      <span className="kpi-meta">
                        {overview ? overview.counts.order_items.toLocaleString() : "—"} line items
                      </span>
                    </div>
                    <div className="kpi-card glass-panel">
                      <span className="kpi-label">Customers</span>
                      <strong className="kpi-value">
                        {overview ? overview.counts.customers.toLocaleString() : "—"}
                      </strong>
                      <span className="kpi-meta">
                        {overview ? overview.counts.users : "—"} registered accounts
                      </span>
                    </div>
                    <div className="kpi-card glass-panel">
                      <span className="kpi-label">Catalog & RAG</span>
                      <strong className="kpi-value">
                        {overview ? overview.counts.products.toLocaleString() : "—"}
                      </strong>
                      <span className="kpi-meta">
                        {overview
                          ? `${overview.low_stock_count} low-stock · ${
                              overview.rag_mode === "chroma" ? "Chroma Vector" : "TF-IDF SQLite"
                            }`
                          : "—"}
                      </span>
                    </div>
                  </div>

                  <div className="admin-two-col">
                    <div className="admin-card glass-panel">
                      <h2 className="admin-card-title">Orders by Status</h2>
                      <div className="bar-list">
                        {(overview?.orders_by_status || []).map((row) => (
                          <div key={row.status} className="bar-row">
                            <div className="bar-row-top">
                              <span className="bar-label">{row.status}</span>
                              <span className="bar-count">{row.count}</span>
                            </div>
                            <div className="bar-track">
                              <div
                                className="bar-fill"
                                style={{
                                  width: `${Math.round((row.count / maxStatusCount) * 100)}%`,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="admin-card glass-panel">
                      <h2 className="admin-card-title">Support Chats by Intent</h2>
                      {overview?.chats_by_intent?.length ? (
                        <div className="bar-list">
                          {overview.chats_by_intent.map((row) => (
                            <div key={row.intent} className="bar-row">
                              <div className="bar-row-top">
                                <span className="bar-label">{row.intent}</span>
                                <span className="bar-count">{row.count}</span>
                              </div>
                              <div className="bar-track">
                                <div
                                  className="bar-fill"
                                  style={{
                                    width: `${Math.round((row.count / maxIntentCount) * 100)}%`,
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="admin-empty-copy">
                          No support conversations logged yet.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="admin-card glass-panel">
                    <div className="admin-card-head">
                      <h2 className="admin-card-title">Recent Support Activity</h2>
                      <button
                        type="button"
                        className="text-link-btn"
                        onClick={() => selectTab("logs")}
                      >
                        View all logs
                      </button>
                    </div>
                    {overview?.recent_chats?.length ? (
                      <div className="activity-list">
                        {overview.recent_chats.map((item) => (
                          <div key={item.id} className="activity-row">
                            <div className="activity-top">
                              <span className="activity-email">{item.email}</span>
                              <span className="intent-badge">{item.intent}</span>
                              <span className="time-label">{formatTime(item.created_at)}</span>
                            </div>
                            <p className="activity-q">{item.question}</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="admin-empty-copy">No chat messages recorded yet.</p>
                    )}
                  </div>
                </section>
              )}

              {activeTab === "orders" && (
                <section className="admin-section">
                  <div className="admin-section-head">
                    <div>
                      <h1 className="admin-title">All Orders</h1>
                      <p className="admin-subtitle">
                        Manage fulfillment statuses across all {ordersData.total.toLocaleString()} matching orders.
                      </p>
                    </div>
                  </div>

                  <div className="admin-toolbar glass-panel">
                    <div className="search-field">
                      <SearchIcon size={14} />
                      <input
                        type="text"
                        className="toolbar-input"
                        placeholder="Search order #, customer name, email, or city…"
                        value={orderSearch}
                        onChange={(e) => {
                          setOrderOffset(0);
                          setOrderSearch(e.target.value);
                        }}
                      />
                    </div>
                    <select
                      className="toolbar-select"
                      value={orderStatus}
                      onChange={(e) => {
                        setOrderOffset(0);
                        setOrderStatus(e.target.value);
                      }}
                      aria-label="Filter by order status"
                    >
                      <option value="">All statuses</option>
                      {ORDER_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="table-card glass-panel">
                    <div className="table-scroll">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>Order</th>
                            <th>Customer</th>
                            <th>City</th>
                            <th>Date</th>
                            <th>Total</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {loadingOrders ? (
                            <tr>
                              <td colSpan={6} className="table-empty">
                                Loading orders…
                              </td>
                            </tr>
                          ) : ordersData.orders.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="table-empty">
                                No matching orders found.
                              </td>
                            </tr>
                          ) : (
                            ordersData.orders.map((order) => (
                              <tr key={order.id}>
                                <td className="mono-cell">#{order.id}</td>
                                <td>
                                  <div className="cell-stack">
                                    <strong>{order.customer_name}</strong>
                                    <span>{order.customer_email}</span>
                                  </div>
                                </td>
                                <td>{order.city}</td>
                                <td className="mono-cell">{order.order_date}</td>
                                <td className="mono-cell">{formatCurrency(order.total)}</td>
                                <td>
                                  <select
                                    className="inline-select"
                                    value={order.status}
                                    disabled={savingOrderId === order.id}
                                    onChange={(e) =>
                                      handleOrderStatusChange(order.id, e.target.value)
                                    }
                                    aria-label={`Status for order #${order.id}`}
                                  >
                                    {ORDER_STATUSES.map((s) => (
                                      <option key={s} value={s}>
                                        {s}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>

                    <div className="table-pagination">
                      <span>
                        Showing {ordersData.orders.length ? orderOffset + 1 : 0}–
                        {orderOffset + ordersData.orders.length} of{" "}
                        {ordersData.total.toLocaleString()}
                      </span>
                      <div className="pagination-btns">
                        <button
                          type="button"
                          className="clear-btn"
                          disabled={orderOffset === 0}
                          onClick={() =>
                            setOrderOffset((prev) => Math.max(0, prev - PAGE_SIZE))
                          }
                        >
                          Previous
                        </button>
                        <button
                          type="button"
                          className="clear-btn"
                          disabled={orderOffset + PAGE_SIZE >= ordersData.total}
                          onClick={() => setOrderOffset((prev) => prev + PAGE_SIZE)}
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {activeTab === "products" && (
                <section className="admin-section">
                  <div className="admin-section-head">
                    <div>
                      <h1 className="admin-title">Product Catalog</h1>
                      <p className="admin-subtitle">
                        Update pricing and inventory across {productsData.total.toLocaleString()} products.
                      </p>
                    </div>
                  </div>

                  <div className="admin-toolbar glass-panel">
                    <div className="search-field">
                      <SearchIcon size={14} />
                      <input
                        type="text"
                        className="toolbar-input"
                        placeholder="Search product name, category, or ID…"
                        value={productSearch}
                        onChange={(e) => {
                          setProductOffset(0);
                          setProductSearch(e.target.value);
                        }}
                      />
                    </div>
                    <select
                      className="toolbar-select"
                      value={productCategory}
                      onChange={(e) => {
                        setProductOffset(0);
                        setProductCategory(e.target.value);
                      }}
                      aria-label="Filter by category"
                    >
                      <option value="">All categories</option>
                      {(productsData.categories || []).map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="table-card glass-panel">
                    <div className="table-scroll">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>ID</th>
                            <th>Product</th>
                            <th>Category</th>
                            <th>Price ($)</th>
                            <th>Stock</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {loadingProducts ? (
                            <tr>
                              <td colSpan={6} className="table-empty">
                                Loading products…
                              </td>
                            </tr>
                          ) : productsData.products.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="table-empty">
                                No matching products found.
                              </td>
                            </tr>
                          ) : (
                            productsData.products.map((product) => {
                              const edit = productEdits[product.id] || {
                                price: String(product.price),
                                stock: String(product.stock),
                              };
                              const dirty =
                                Number(edit.price) !== product.price ||
                                Number(edit.stock) !== product.stock;
                              return (
                                <tr key={product.id}>
                                  <td className="mono-cell">#{product.id}</td>
                                  <td>
                                    <strong>{product.name}</strong>
                                  </td>
                                  <td>
                                    <span className="intent-badge">{product.category}</span>
                                  </td>
                                  <td>
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0.01"
                                      className="inline-num-input"
                                      value={edit.price}
                                      onChange={(e) =>
                                        setProductEdits((prev) => ({
                                          ...prev,
                                          [product.id]: { ...edit, price: e.target.value },
                                        }))
                                      }
                                      aria-label={`Price for ${product.name}`}
                                    />
                                  </td>
                                  <td>
                                    <div className="stock-cell">
                                      <input
                                        type="number"
                                        step="1"
                                        min="0"
                                        className="inline-num-input"
                                        value={edit.stock}
                                        onChange={(e) =>
                                          setProductEdits((prev) => ({
                                            ...prev,
                                            [product.id]: { ...edit, stock: e.target.value },
                                          }))
                                        }
                                        aria-label={`Stock for ${product.name}`}
                                      />
                                      {Number(edit.stock) < 15 && (
                                        <span className="low-stock-tag">Low</span>
                                      )}
                                    </div>
                                  </td>
                                  <td>
                                    <button
                                      type="button"
                                      className={`save-row-btn ${dirty ? "is-dirty" : ""}`}
                                      disabled={!dirty || savingProductId === product.id}
                                      onClick={() => handleSaveProduct(product.id)}
                                    >
                                      {savingProductId === product.id ? "Saving…" : "Save"}
                                    </button>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    <div className="table-pagination">
                      <span>
                        Showing {productsData.products.length ? productOffset + 1 : 0}–
                        {productOffset + productsData.products.length} of{" "}
                        {productsData.total.toLocaleString()}
                      </span>
                      <div className="pagination-btns">
                        <button
                          type="button"
                          className="clear-btn"
                          disabled={productOffset === 0}
                          onClick={() =>
                            setProductOffset((prev) => Math.max(0, prev - PAGE_SIZE))
                          }
                        >
                          Previous
                        </button>
                        <button
                          type="button"
                          className="clear-btn"
                          disabled={productOffset + PAGE_SIZE >= productsData.total}
                          onClick={() => setProductOffset((prev) => prev + PAGE_SIZE)}
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {activeTab === "customers" && (
                <section className="admin-section">
                  <div className="admin-section-head">
                    <div>
                      <h1 className="admin-title">Customers</h1>
                      <p className="admin-subtitle">
                        Directory across all {customersData.total.toLocaleString()} customer profiles.
                      </p>
                    </div>
                  </div>

                  <div className="admin-toolbar glass-panel">
                    <div className="search-field">
                      <SearchIcon size={14} />
                      <input
                        type="text"
                        className="toolbar-input"
                        placeholder="Search customer ID, name, email, or city…"
                        value={customerSearch}
                        onChange={(e) => {
                          setCustomerOffset(0);
                          setCustomerSearch(e.target.value);
                        }}
                      />
                    </div>
                  </div>

                  <div className="table-card glass-panel">
                    <div className="table-scroll">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>ID</th>
                            <th>Name</th>
                            <th>Email</th>
                            <th>City</th>
                            <th>Orders</th>
                            <th>Total Spent</th>
                          </tr>
                        </thead>
                        <tbody>
                          {loadingCustomers ? (
                            <tr>
                              <td colSpan={6} className="table-empty">
                                Loading customers…
                              </td>
                            </tr>
                          ) : customersData.customers.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="table-empty">
                                No matching customers found.
                              </td>
                            </tr>
                          ) : (
                            customersData.customers.map((customer) => (
                              <tr key={customer.id}>
                                <td className="mono-cell">#{customer.id}</td>
                                <td>
                                  <strong>{customer.name}</strong>
                                </td>
                                <td>{customer.email}</td>
                                <td>{customer.city}</td>
                                <td className="mono-cell">{customer.order_count}</td>
                                <td className="mono-cell">
                                  {formatCurrency(customer.total_spent)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>

                    <div className="table-pagination">
                      <span>
                        Showing {customersData.customers.length ? customerOffset + 1 : 0}–
                        {customerOffset + customersData.customers.length} of{" "}
                        {customersData.total.toLocaleString()}
                      </span>
                      <div className="pagination-btns">
                        <button
                          type="button"
                          className="clear-btn"
                          disabled={customerOffset === 0}
                          onClick={() =>
                            setCustomerOffset((prev) => Math.max(0, prev - PAGE_SIZE))
                          }
                        >
                          Previous
                        </button>
                        <button
                          type="button"
                          className="clear-btn"
                          disabled={customerOffset + PAGE_SIZE >= customersData.total}
                          onClick={() => setCustomerOffset((prev) => prev + PAGE_SIZE)}
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {activeTab === "logs" && (
                <section className="admin-section">
                  <div className="admin-section-head">
                    <div>
                      <h1 className="admin-title">Support Logs</h1>
                      <p className="admin-subtitle">
                        Inspect AI support conversations across every user account.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="clear-btn"
                      onClick={loadLogs}
                      disabled={loadingLogs}
                    >
                      <RefreshIcon size={13} />
                      <span>Refresh</span>
                    </button>
                  </div>

                  <div className="admin-toolbar glass-panel">
                    <div className="search-field">
                      <SearchIcon size={14} />
                      <input
                        type="text"
                        className="toolbar-input"
                        placeholder="Filter by user email, intent, or message text…"
                        value={logsSearch}
                        onChange={(e) => setLogsSearch(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="logs-stack">
                    {loadingLogs ? (
                      <div className="admin-card glass-panel">Loading logs…</div>
                    ) : logsData.length === 0 ? (
                      <div className="admin-card glass-panel">
                        No support messages match your filter.
                      </div>
                    ) : (
                      logsData.map((entry) => (
                        <article key={entry.id} className="log-card glass-panel">
                          <div className="log-card-head">
                            <div className="log-user-meta">
                              <strong>{entry.email}</strong>
                              <span className="mode-badge">{entry.role}</span>
                            </div>
                            <span className="intent-badge">
                              <IntentIcon intent={entry.intent} size={11} />
                              <span>{entry.intent}</span>
                            </span>
                            <span className="time-label">
                              {formatTime(entry.created_at)}
                            </span>
                          </div>
                          <div className="log-qa">
                            <p className="log-q">
                              <span>Customer:</span> {entry.question}
                            </p>
                            <p className="log-a">
                              <span>Assistant:</span> {entry.answer}
                            </p>
                          </div>
                        </article>
                      ))
                    )}
                  </div>
                </section>
              )}

              {activeTab === "policies" && (
                <section className="admin-section">
                  <div className="admin-section-head">
                    <div>
                      <h1 className="admin-title">Store Policies</h1>
                      <p className="admin-subtitle">
                        Edit SQLite store policies for TF-IDF retrieval. Active RAG:{" "}
                        <strong>
                          {overview?.rag_mode === "chroma" ? "Chroma Vector Index" : "TF-IDF SQLite"}
                        </strong>
                        {overview?.embedding_model ? ` (${overview.embedding_model})` : ""}.
                      </p>
                    </div>
                  </div>

                  <div className="policy-stack">
                    {(overview?.policies || []).map((policy) => {
                      const draftValue = policyDrafts[policy.topic] ?? policy.details;
                      const dirty = draftValue.trim() !== policy.details.trim();
                      return (
                        <div key={policy.id} className="policy-card glass-panel">
                          <div className="policy-card-head">
                            <h2 className="policy-topic">{policy.topic}</h2>
                            <button
                              type="button"
                              className={`save-row-btn ${dirty ? "is-dirty" : ""}`}
                              disabled={!dirty || savingPolicy === policy.topic}
                              onClick={() => handleSavePolicy(policy.topic)}
                            >
                              {savingPolicy === policy.topic ? "Saving…" : "Save policy"}
                            </button>
                          </div>
                          <textarea
                            rows={3}
                            className="policy-textarea"
                            value={draftValue}
                            onChange={(e) =>
                              setPolicyDrafts((prev) => ({
                                ...prev,
                                [policy.topic]: e.target.value,
                              }))
                            }
                            aria-label={`${policy.topic} policy text`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          </main>
        ) : (
          <>
            <main className="gpt-scroll-area">
              <div className="gpt-thread-container">
                {chatMessages.length === 0 && !isStreaming ? (
                  <section className="gpt-empty-state">
                    <div className="welcome-emblem glass-panel">
                      <NorthstarLogo size={24} />
                    </div>
                    <h1 className="welcome-title">Admin AI Copilot</h1>
                    <p className="welcome-subtitle">
                      Test live LangGraph routing, product stock answers, and updated store policies.
                    </p>
                  </section>
                ) : (
                  <div className="gpt-message-list" aria-live="polite">
                    {chatMessages.map((item) => (
                      <article key={item.id} className="gpt-turn">
                        <div className="gpt-user-row">
                          <div className="gpt-user-bubble">{item.question}</div>
                        </div>
                        {item.answer !== null && item.answer !== undefined && (
                          <div className="gpt-assistant-row">
                            <div className="gpt-assistant-avatar glass-panel" aria-hidden="true">
                              <NorthstarLogo size={14} />
                            </div>
                            <div className="gpt-assistant-content glass-panel">
                              <div className="gpt-assistant-body">{item.answer}</div>
                              {Array.isArray(item.sources) && item.sources.length > 0 && (
                                <div className="source-chips">
                                  {item.sources.map((src, idx) => (
                                    <span
                                      key={`${src.type || "src"}-${src.id || idx}`}
                                      className="source-chip"
                                    >
                                      <FileTextIcon size={11} />
                                      <span>{src.title || src.type}</span>
                                      {typeof src.score === "number" && (
                                        <span className="source-score">
                                          {src.score.toFixed(2)}
                                        </span>
                                      )}
                                    </span>
                                  ))}
                                </div>
                              )}
                              <div className="gpt-assistant-footer">
                                <span className="intent-badge">
                                  <IntentIcon intent={item.intent} size={11} />
                                  <span>{item.intent || "Support"}</span>
                                </span>
                                {item.llm_mode && (
                                  <span className="mode-badge">{item.llm_mode}</span>
                                )}
                                <span className="time-label">{formatTime(item.created_at)}</span>
                              </div>
                            </div>
                          </div>
                        )}
                      </article>
                    ))}
                    {isStreaming && streamingProgress && (
                      <div className="gpt-assistant-row">
                        <div className="gpt-assistant-avatar glass-panel" aria-hidden="true">
                          <NorthstarLogo size={14} />
                        </div>
                        <AgentProgressBar progress={streamingProgress} />
                      </div>
                    )}
                  </div>
                )}

                {chatError && (
                  <div className="chat-error glass-panel" role="alert">
                    <span>{chatError}</span>
                    <button
                      type="button"
                      className="dismiss-error-btn"
                      onClick={onDismissChatError}
                    >
                      Dismiss
                    </button>
                  </div>
                )}
                <div ref={chatEndRef} className="scroll-anchor" />
              </div>
            </main>

            <footer className="gpt-composer-dock">
              <div className="gpt-composer-inner">
                <form
                  className="composer-box glass-panel"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const trimmed = draft.trim();
                    if (!trimmed || isStreaming) return;
                    setDraft("");
                    onSendMessage(trimmed);
                  }}
                >
                  <textarea
                    rows={1}
                    maxLength={2000}
                    className="composer-input"
                    placeholder="Test Northstar AI Copilot…"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        const trimmed = draft.trim();
                        if (!trimmed || isStreaming) return;
                        setDraft("");
                        onSendMessage(trimmed);
                      }
                    }}
                    disabled={isStreaming}
                  />
                  <div className="composer-controls">
                    <button
                      type="submit"
                      className="send-btn"
                      disabled={!draft.trim() || isStreaming}
                      aria-label="Send message"
                    >
                      <ArrowUpIcon size={16} />
                    </button>
                  </div>
                </form>
              </div>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
