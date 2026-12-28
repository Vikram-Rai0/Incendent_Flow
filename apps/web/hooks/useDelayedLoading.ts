"use client";

import { useEffect, useState } from "react";

export function useDelayedLoading(loading: boolean, delay = 300) {
  const [showLoading, setShowLoading] = useState(false);

  useEffect(() => {
    if (!loading) {
      const resetTimeout = window.setTimeout(() => setShowLoading(false), 0);
      return () => window.clearTimeout(resetTimeout);
    }

    const timeout = window.setTimeout(() => setShowLoading(true), delay);
    return () => window.clearTimeout(timeout);
  }, [loading, delay]);

  return showLoading;
}
