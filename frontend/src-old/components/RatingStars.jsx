// Renders a doctor's real, DB-derived rating. No fabricated numbers:
// when there are no reviews yet, it says so instead of inventing stars.
const RatingStars = ({ rating = 0, count = 0, size = "text-sm", showCount = true }) => {
  const filled = Math.round(Number(rating) || 0);

  return (
    <div className="flex items-center gap-1.5">
      <div className="flex" aria-label={count > 0 ? `Rated ${rating} out of 5` : "No ratings yet"}>
        {[1, 2, 3, 4, 5].map((star) => (
          <span
            key={star}
            className={`${size} ${star <= filled ? "text-yellow-400" : "text-gray-200"}`}
          >
            ★
          </span>
        ))}
      </div>
      {showCount && (
        count > 0 ? (
          <span className="text-xs text-gray-500">
            {Number(rating).toFixed(1)} ({count})
          </span>
        ) : (
          <span className="text-xs text-gray-400">No reviews yet</span>
        )
      )}
    </div>
  );
};

export default RatingStars;
