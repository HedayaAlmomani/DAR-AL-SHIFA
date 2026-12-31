import React, { useState, useEffect } from "react";
import axios from "axios";
import RatingStars from "./RatingStars";

const API = import.meta.env.VITE_API_URL;

// Read-only panel for a doctor's OWN dashboard: their real average rating,
// total review count, and recent patient reviews (all from the DB).
export default function DoctorRatingPanel({ doctorId }) {
  const [data,    setData]    = useState({ averageRating: 0, reviewCount: 0, reviews: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!doctorId) { setLoading(false); return; }
    let active = true;
    axios
      .get(`${API}/api/reviews/doctor/${doctorId}`)
      .then((res) => { if (active) setData(res.data); })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [doctorId]);

  const fmt = (d) => new Date(d).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base sm:text-lg font-semibold text-gray-800">My Rating &amp; Reviews</h2>
        <RatingStars rating={data.averageRating} count={data.reviewCount} size="text-lg" />
      </div>

      <div className="flex items-center gap-6 mb-4">
        <div>
          <p className="text-3xl font-bold text-gray-800">
            {data.reviewCount > 0 ? Number(data.averageRating).toFixed(1) : "—"}
          </p>
          <p className="text-xs text-gray-400">Average rating</p>
        </div>
        <div>
          <p className="text-3xl font-bold text-gray-800">{data.reviewCount}</p>
          <p className="text-xs text-gray-400">Total reviews</p>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-gray-400">Loading reviews…</p>
      ) : data.reviews.length === 0 ? (
        <p className="text-sm text-gray-400">No reviews yet.</p>
      ) : (
        <ul className="space-y-3 max-h-64 overflow-y-auto">
          {data.reviews.slice(0, 10).map((r) => (
            <li key={r.id} className="border border-gray-100 rounded-lg p-3">
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-medium text-gray-800">{r.patientName}</span>
                <span className="text-xs text-gray-400">{fmt(r.createdAt)}</span>
              </div>
              <RatingStars rating={r.rating} count={1} showCount={false} />
              {r.comment && <p className="text-sm text-gray-600 mt-1">{r.comment}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
