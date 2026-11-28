import { useEffect, useState } from "react";
import type { CognitiveNeighborhoodResponse } from "../../backend/models";
import type { SupportedLocale } from "../../i18n";

export function useCognitiveNeighborhood(
  sessionId: string | null | undefined,
  locale: SupportedLocale
) {
  const [scope, setScope] = useState<"global" | "friends">("global");
  const [data, setData] = useState<CognitiveNeighborhoodResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionId) {
      setData(null);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const fetchNeighborhood = async () => {
      try {
        const res = await fetch(
          `/api/sessions/${encodeURIComponent(sessionId)}/neighborhood?k=15&scope=${scope}&lang=${encodeURIComponent(locale)}`,
          { headers: { "Accept-Language": locale } }
        );
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || `HTTP ${res.status}`);
        }
        const json = (await res.json()) as CognitiveNeighborhoodResponse;
        if (!cancelled) {
          setData(json);
        }
      } catch (e: any) {
        if (!cancelled) {
          setError(e?.message || "Failed to load neighborhood");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchNeighborhood();
    return () => {
      cancelled = true;
    };
  }, [sessionId, scope, locale]);

  return {
    data,
    loading,
    error,
    scope,
    setScope,
  };
}
