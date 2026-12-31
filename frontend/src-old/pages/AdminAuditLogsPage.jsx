import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import AdminLayout from "../layouts/AdminLayout";
import { AiOutlineLoading3Quarters } from "react-icons/ai";

const API = import.meta.env.VITE_API_URL;

const ACTOR_OPTIONS = [
  { value: "",        label: "All actors" },
  { value: "ADMIN",   label: "Admin" },
  { value: "DOCTOR",  label: "Doctor" },
  { value: "PATIENT", label: "Patient" },
  { value: "SYSTEM",  label: "System" },
];

export default function AdminAuditLogsPage() {
  const [logs,       setLogs]       = useState([]);
  const [actorType,  setActorType]  = useState("");
  const [action,     setAction]     = useState("");
  const [loading,    setLoading]    = useState(true);

  const token = localStorage.getItem("token");

  const load = useCallback((actor, act) => {
    setLoading(true);
    const params = new URLSearchParams();
    if (actor) params.set("actorType", actor);
    if (act)   params.set("action", act.trim());
    axios
      .get(`${API}/api/admin/audit-logs?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((res) => setLogs(res.data.logs ?? []))
      .catch(() => setLogs([]))
      .finally(() => setLoading(false));
  }, [token]);

  useEffect(() => { load("", ""); }, [load]);

  const onActorChange = (e) => {
    const next = e.target.value;
    setActorType(next);
    load(next, action);
  };

  const onSubmit = (e) => {
    e.preventDefault();
    load(actorType, action);
  };

  const fmt = (d) => new Date(d).toLocaleString(undefined, {
    year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });

  return (
    <AdminLayout>
      <div className="p-6 md:p-8">
        <h1 className="text-2xl font-bold text-gray-800 mb-6">Audit Logs</h1>

        {/* Filters */}
        <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3 mb-6">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Actor</label>
            <select
              aria-label="Filter by actor"
              value={actorType}
              onChange={onActorChange}
              className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-200"
            >
              {ACTOR_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-medium text-gray-500 mb-1">Action</label>
            <input
              aria-label="Filter by action"
              value={action}
              onChange={(e) => setAction(e.target.value)}
              placeholder="e.g. DOCTOR_APPROVED"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
            />
          </div>
          <button
            type="submit"
            className="bg-blue-600 text-white px-5 py-2 rounded-lg text-sm font-semibold hover:bg-blue-700 transition"
          >
            Filter
          </button>
        </form>

        {loading ? (
          <div className="flex justify-center py-12">
            <AiOutlineLoading3Quarters className="animate-spin text-2xl text-blue-600" />
          </div>
        ) : logs.length === 0 ? (
          <p className="text-sm text-gray-400">No audit logs match these filters.</p>
        ) : (
          <div className="overflow-x-auto bg-white rounded-xl border border-gray-100 shadow-sm">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                <tr>
                  <th className="text-left px-4 py-3">When</th>
                  <th className="text-left px-4 py-3">Actor</th>
                  <th className="text-left px-4 py-3">Action</th>
                  <th className="text-left px-4 py-3">Target</th>
                  <th className="text-left px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id} className="border-t border-gray-50">
                    <td className="px-4 py-3 text-gray-500 whitespace-nowrap">{fmt(log.createdAt)}</td>
                    <td className="px-4 py-3">
                      <span className="inline-block px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 text-xs font-medium">
                        {log.actorType}
                      </span>
                      {log.actorName && <span className="text-gray-500 ml-2">{log.actorName}</span>}
                    </td>
                    <td className="px-4 py-3 font-medium text-gray-800">{log.action}</td>
                    <td className="px-4 py-3 text-gray-500">
                      {log.targetType ? `${log.targetType} #${log.targetId}` : "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-600">{log.details || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
