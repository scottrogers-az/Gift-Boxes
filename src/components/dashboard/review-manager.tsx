"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Check,
  X,
  Trash2,
  Star,
  DatabaseZap,
  Download,
} from "lucide-react";
import {
  getAllReviews,
  updateReview,
  deleteReview,
} from "@/lib/firestore/reviews";
import { seedReviews } from "@/lib/firestore/seed-reviews";
import { importGoogleReviews } from "@/lib/google/import-reviews";
import type { ReviewDoc, ReviewStatus } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Filter = "all" | ReviewStatus;

const STATUS_COLORS: Record<ReviewStatus, string> = {
  pending: "bg-yellow-500/10 text-yellow-600 dark:text-yellow-400",
  approved: "bg-green-500/10 text-green-600 dark:text-green-400",
  rejected: "bg-red-500/10 text-red-600 dark:text-red-400",
};

const SOURCE_LABELS: Record<string, string> = {
  customer: "Customer",
  google: "Google",
  seed: "Seed",
};

function StarRating({ rating }: { rating: number }) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <svg
          key={i}
          className={`h-3.5 w-3.5 ${i <= rating ? "fill-yellow-500 text-yellow-500" : "fill-muted text-muted"}`}
          viewBox="0 0 20 20"
        >
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      ))}
    </div>
  );
}

export function ReviewManager() {
  const [reviews, setReviews] = useState<ReviewDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [placeId, setPlaceId] = useState("");
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    try {
      const data = await getAllReviews();
      setReviews(data);
    } catch (err) {
      console.error("Failed to load reviews:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const filtered =
    filter === "all" ? reviews : reviews.filter((r) => r.status === filter);

  const counts = {
    all: reviews.length,
    pending: reviews.filter((r) => r.status === "pending").length,
    approved: reviews.filter((r) => r.status === "approved").length,
    rejected: reviews.filter((r) => r.status === "rejected").length,
  };

  async function handleSeed() {
    setSeeding(true);
    try {
      const result = await seedReviews();
      if (result.skipped) {
        alert("Reviews already exist. Delete all reviews first to re-seed.");
      }
      await loadReviews();
    } catch (err) {
      console.error("Failed to seed reviews:", err);
    } finally {
      setSeeding(false);
    }
  }

  async function handleStatusChange(id: string, status: ReviewStatus) {
    try {
      await updateReview(id, { status });
      await loadReviews();
    } catch (err) {
      console.error("Failed to update review:", err);
    }
  }

  async function handleToggleFeatured(review: ReviewDoc) {
    try {
      await updateReview(review.id, { featured: !review.featured });
      await loadReviews();
    } catch (err) {
      console.error("Failed to toggle featured:", err);
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteReview(id);
      setDeleteConfirmId(null);
      await loadReviews();
    } catch (err) {
      console.error("Failed to delete review:", err);
    }
  }

  async function handleImport() {
    setImporting(true);
    setImportResult(null);
    try {
      const result = await importGoogleReviews(placeId);
      if (result.error) {
        setImportResult(`Error: ${result.error}`);
      } else {
        setImportResult(`Successfully imported ${result.imported} review(s).`);
        await loadReviews();
      }
    } catch {
      setImportResult("Failed to import reviews.");
    } finally {
      setImporting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[30vh] items-center justify-center">
        <p className="text-muted-foreground">Loading reviews...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {reviews.length} {reviews.length === 1 ? "review" : "reviews"} total
          {counts.pending > 0 && (
            <span className="ml-2 font-medium text-yellow-600 dark:text-yellow-400">
              ({counts.pending} pending)
            </span>
          )}
        </p>
        <div className="flex gap-2">
          {reviews.length === 0 && (
            <Button onClick={handleSeed} variant="outline" className="gap-2" disabled={seeding}>
              <DatabaseZap className="h-4 w-4" />
              {seeding ? "Seeding..." : "Seed Defaults"}
            </Button>
          )}
          <Button onClick={() => { setImportOpen(true); setImportResult(null); }} variant="outline" className="gap-2">
            <Download className="h-4 w-4" />
            Import from Google
          </Button>
        </div>
      </div>

      <div className="flex gap-1 rounded-lg border p-1">
        {(["all", "pending", "approved", "rejected"] as Filter[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
              filter === f
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            }`}
          >
            {f} ({counts[f]})
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <p className="text-muted-foreground">
              {filter === "all" ? "No reviews yet" : `No ${filter} reviews`}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((review) => (
            <Card key={review.id} className={review.status === "rejected" ? "opacity-50" : ""}>
              <CardContent className="py-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">{review.authorName}</span>
                      <StarRating rating={review.rating} />
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${STATUS_COLORS[review.status]}`}>
                        {review.status}
                      </span>
                      <Badge variant="outline" className="text-[10px]">
                        {SOURCE_LABELS[review.source] ?? review.source}
                      </Badge>
                      {review.verified && (
                        <Badge variant="outline" className="text-[10px]">
                          Verified buyer
                        </Badge>
                      )}
                      {review.featured && (
                        <span className="rounded-full bg-yellow-500/10 px-2 py-0.5 text-[10px] font-medium text-yellow-600 dark:text-yellow-400">
                          Featured
                        </span>
                      )}
                    </div>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {review.body}
                    </p>
                    {review.authorEmail && (
                      <p className="text-[11px] text-muted-foreground">
                        {review.authorEmail}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {review.status !== "approved" && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-green-600 hover:text-green-600"
                        onClick={() => handleStatusChange(review.id, "approved")}
                        title="Approve"
                      >
                        <Check className="h-4 w-4" />
                      </Button>
                    )}
                    {review.status !== "rejected" && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-red-500 hover:text-red-500"
                        onClick={() => handleStatusChange(review.id, "rejected")}
                        title="Reject"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className={`h-8 w-8 ${review.featured ? "text-yellow-500" : "text-muted-foreground"}`}
                      onClick={() => handleToggleFeatured(review)}
                      title={review.featured ? "Remove from featured" : "Feature on homepage"}
                    >
                      <Star className={`h-4 w-4 ${review.featured ? "fill-yellow-500" : ""}`} />
                    </Button>
                    {deleteConfirmId === review.id ? (
                      <div className="flex items-center gap-1">
                        <Button
                          variant="destructive"
                          size="sm"
                          className="h-8 text-xs"
                          onClick={() => handleDelete(review.id)}
                        >
                          Confirm
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 text-xs"
                          onClick={() => setDeleteConfirmId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => setDeleteConfirmId(review.id)}
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Import Google Reviews</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="place-id">Google Place ID</Label>
              <Input
                id="place-id"
                value={placeId}
                onChange={(e) => setPlaceId(e.target.value)}
                placeholder="ChIJ..."
              />
              <p className="text-xs text-muted-foreground">
                Find your Place ID at{" "}
                <a
                  href="https://developers.google.com/maps/documentation/places/web-service/place-id"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  Google Place ID Finder
                </a>
              </p>
            </div>
            {importResult && (
              <p className={`text-sm ${importResult.startsWith("Error") ? "text-destructive" : "text-green-600 dark:text-green-400"}`}>
                {importResult}
              </p>
            )}
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleImport} disabled={importing || !placeId.trim()} className="gap-2">
              <Download className="h-4 w-4" />
              {importing ? "Importing..." : "Import Reviews"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
