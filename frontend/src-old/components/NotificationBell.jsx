import React, { useState, useEffect, useRef, useCallback } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { FiBell } from "react-icons/fi";

const API = import.meta.env.VITE_API_URL;
const PAGE_SIZE   = 10;
const BASE_POLL   = 30000;   // 30s when healthy
const MAX_POLL    = 300000;  // back off up to 5 min on repeated failure

// In-app notification bell for any signed-in role (patient, doctor, admin):
// shows the unread count and a paginated dropdown of the user's real
// notifications. Polling backs off when requests fail and recovers on success.
export default function NotificationBell() {
  const [open,          setOpen]          = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount,   setUnreadCount]   = useState(0);
  const [page,          setPage]          = useState(1);
  const [hasMore,       setHasMore]       = useState(false);
  const [loading,       setLoading]       = useState(false);
  const ref        = useRef(null);
  const failures   = useRef(0);
  const timer      = useRef(null);
  const navigate   = useNavigate();

  const token = localStorage.getItem("token");
  const authHeader = { headers: { Authorization: `Bearer ${token}` } };

  const load = useCallback(async (targetPage = 1, append = false) => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await axios.get(
        `${API}/api/notifications?page=${targetPage}&limit=${PAGE_SIZE}`,
        authHeader,
      );
      const incoming = res.data.notifications ?? [];
      setNotifications((prev) => (append ? [...prev, ...incoming] : incoming));
      setUnreadCount(res.data.unreadCount ?? 0);
      setHasMore(res.data.pagination?.hasMore ?? false);
      setPage(targetPage);
      failures.current = 0; // healthy → reset backoff
    } catch {
      failures.current += 1;
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Self-scheduling poll with exponential backoff on failure.
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    const tick = async () => {
      await load(1, false);
      if (cancelled) return;
      const delay = failures.current === 0
        ? BASE_POLL
        : Math.min(BASE_POLL * 2 ** failures.current, MAX_POLL);
      timer.current = setTimeout(tick, delay);
    };
    tick();
    return () => { cancelled = true; clearTimeout(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Close on outside click.
  useEffect(() => {
    const onClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const markAllRead = () => {
    axios
      .patch(`${API}/api/notifications/read-all`, {}, authHeader)
      .then(() => {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
      })
      .catch(() => {});
  };

  const openNotification = (n) => {
    if (!n.isRead) {
      axios.patch(`${API}/api/notifications/${n.id}/read`, {}, authHeader).catch(() => {});
      setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    setOpen(false);
    if (n.link) navigate(n.link);
  };

  const fmt = (d) => new Date(d).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => { setOpen((o) => !o); if (!open) load(1, false); }}
        aria-label="Notifications"
        className="relative w-10 h-10 rounded-full flex items-center justify-center text-gray-600 hover:bg-gray-100 transition focus:outline-none focus:ring-2 focus:ring-blue-400"
      >
        <FiBell className="text-xl" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden z-50">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
            <p className="text-sm font-semibold text-gray-800">Notifications</p>
            {unreadCount > 0 && (
              <button onClick={markAllRead} className="text-xs text-blue-600 hover:underline">
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="px-4 py-6 text-sm text-gray-400 text-center">No notifications yet.</p>
            ) : (
              <>
                {notifications.map((n) => (
                  <button
                    key={n.id}
                    onClick={() => openNotification(n)}
                    className={`w-full text-left px-4 py-3 border-b border-gray-50 hover:bg-gray-50 transition ${n.isRead ? "" : "bg-blue-50/60"}`}
                  >
                    <div className="flex items-start gap-2">
                      {!n.isRead && <span className="mt-1.5 w-2 h-2 rounded-full bg-blue-500 flex-shrink-0" />}
                      <div className={n.isRead ? "pl-4" : ""}>
                        <p className="text-sm font-medium text-gray-800">{n.title}</p>
                        <p className="text-xs text-gray-500">{n.message}</p>
                        <p className="text-[10px] text-gray-400 mt-1">{fmt(n.createdAt)}</p>
                      </div>
                    </div>
                  </button>
                ))}
                {hasMore && (
                  <button
                    onClick={() => load(page + 1, true)}
                    disabled={loading}
                    className="w-full py-3 text-xs font-medium text-blue-600 hover:bg-blue-50 transition disabled:opacity-50"
                  >
                    {loading ? "Loading…" : "Load more"}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
