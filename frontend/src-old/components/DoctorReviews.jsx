import React, { useState, useEffect } from "react";
import axios from "axios";
import RatingStars from "./RatingStars";

const API = import.meta.env.VITE_API_URL;

// Real doctor-review section: shows the DB-backed average and review list,
// and lets a patient who completed an appointment (and hasn't reviewed yet)
// post one review. All data comes from the backend — nothing fabricated.
export default function DoctorReviews({ doctorId }) {
  const [summary,     setSummary]     = useState({ averageRating: 0, reviewCount: 0, reviews: [] });
  const [eligibility, setEligibility] = useState(null);
  const [rating,      setRating]      = useState(0);
  const [hover,       setHover]       = useState(0);
  const [comment,     setComment]     = useState("");
  const [submitting,  setSubmitting]  = useState(false);
  const [message,     setMessage]     = useState("");
  const [error,       setError]       = useState("");

  const token = localStorage.getItem("token");
  const role  = localStorage.getItem("role");

  const loadReviews = () => {
    axios
      .get(`${API}/api/reviews/doctor/${doctorId}`)
      .then((res) => setSummary(res.data))
      .catch(() => {});
  };

  useEffect(() => {
    loadReviews();
    if (token && role === "patient") {
      axios
        .get(`${API}/api/reviews/doctor/${doctorId}/eligibility`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        .then((res) => setEligibility(res.data))
        .catch(() => setEligibility(null));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doctorId]);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    if (rating < 1) {
      setError("Please select a star rating.");
      return;
    }
    setSubmitting(true);
    try {
      await axios.post(
        `${API}/api/reviews`,
        { doctorId: Number(doctorId), rating, comment },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setMessage("Thank you! Your review has been posted.");
      setComment("");
      setRating(0);
      loadReviews();
      setEligibility((prev) => (prev ? { ...prev, canReview: false, alreadyReviewed: true } : prev));
    } catch (err) {
      setError(err.response?.data?.message || "Could not submit your review. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const fmtDate = (d) =>
    new Date(d).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });

  return (
    <section className="max-w-6xl mx-auto px-6 mt-4 mb-16">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-bold text-[#012047]">Patient Reviews</h2>
        <RatingStars rating={summary.averageRating} count={summary.reviewCount} size="text-lg" />
      </div>

      {token && role === "patient" && eligibility?.canReview && (
        <form onSubmit={submit} className="bg-gray-50 border border-gray-200 rounded-xl p-5 mb-6">
          <p className="text-sm font-medium text-gray-700 mb-2">Share your experience</p>
          <div className="flex items-center gap-1 mb-3" role="radiogroup" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                aria-label={`${star} star${star > 1 ? "s" : ""}`}
                onClick={() => setRating(star)}
                onMouseEnter={() => setHover(star)}
                onMouseLeave={() => setHover(0)}
                className={`text-2xl ${star <= (hover || rating) ? "text-yellow-400" : "text-gray-300"}`}
              >
                ★
              </button>
            ))}
          </div>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={1000}
            rows={3}
            placeholder="Tell other patients about your visit (optional)"
            className="w-full border border-gray-200 rounded-lg p-3 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-blue-200"
          />
          {error && <p className="text-sm text-red-600 mb-2">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="bg-blue-600 text-white px-5 py-2 rounded-lg text-sm font-semibold hover:bg-blue-700 transition disabled:opacity-50"
          >
            {submitting ? "Submitting…" : "Submit Review"}
          </button>
        </form>
      )}

      {message && <p className="text-sm text-green-600 mb-4">{message}</p>}

      {token && role === "patient" && eligibility && !eligibility.canReview && !message && (
        <p className="text-sm text-gray-500 mb-6">
          {eligibility.alreadyReviewed
            ? "You have already reviewed this doctor."
            : "You can review this doctor after completing an appointment with them."}
        </p>
      )}

      {summary.reviews.length === 0 ? (
        <p className="text-sm text-gray-400">No reviews yet. Be the first to review after your visit.</p>
      ) : (
        <ul className="space-y-4">
          {summary.reviews.map((r) => (
            <li key={r.id} className="border border-gray-100 rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between mb-1">
                <span className="font-medium text-gray-800">{r.patientName}</span>
                <span className="text-xs text-gray-400">{fmtDate(r.createdAt)}</span>
              </div>
              <RatingStars rating={r.rating} count={1} showCount={false} />
              {r.comment && <p className="text-sm text-gray-600 mt-2">{r.comment}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
