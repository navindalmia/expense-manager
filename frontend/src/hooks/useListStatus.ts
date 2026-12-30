/** The loading, pull-to-refresh and error state every fetched list starts with. */
import { useState } from 'react';

export function useListStatus() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return { loading, setLoading, refreshing, setRefreshing, error, setError };
}
