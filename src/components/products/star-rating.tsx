import { Star } from "lucide-react";

interface StarRatingProps {
  rating: number;
  count?: number;
  size?: "sm" | "md";
  showCount?: boolean;
  className?: string;
}

export function StarRating({
  rating,
  count,
  size = "sm",
  showCount = true,
  className = "",
}: StarRatingProps) {
  const rounded = Math.round(rating * 2) / 2;
  const pixel = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";

  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      <div className="flex items-center">
        {[1, 2, 3, 4, 5].map((n) => {
          const filled = rounded >= n;
          const half = !filled && rounded >= n - 0.5;
          return (
            <div key={n} className="relative">
              <Star
                className={`${pixel} text-muted-foreground/40`}
                strokeWidth={1.5}
              />
              {(filled || half) && (
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ width: half ? "50%" : "100%" }}
                >
                  <Star
                    className={`${pixel} fill-amber-400 text-amber-400`}
                    strokeWidth={1.5}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
      {showCount && typeof count === "number" && count > 0 && (
        <span className="text-xs text-muted-foreground">({count})</span>
      )}
    </div>
  );
}
