import { useQuery } from "@tanstack/react-query";
import axios from "../utils/axios";
import { Indexer, ServicesStatus } from "../types";

const POLLING_INTERVAL_MS = 15_000;

interface IndexerResponse {
  indexers: Indexer[];
  services: ServicesStatus;
}

const fetchIndexers = async (): Promise<IndexerResponse> => {
  const response = await axios.get("/api/indexers");
  return response.data;
};

const fetchIndexersLatest = async (): Promise<IndexerResponse> => {
  const response = await axios.get("/api/indexers/latest");
  return response.data;
};

export const useIndexers = () => {
  return useQuery({
    queryKey: ["indexers"],
    queryFn: fetchIndexers,
    refetchInterval: POLLING_INTERVAL_MS,
    refetchIntervalInBackground: false,
    retry: 2,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 10000),
    placeholderData: () => {
      const cached = sessionStorage.getItem("indexersLatest");
      return cached ? JSON.parse(cached) : undefined;
    },
  });
};

export const fetchAndCacheLatest = async (): Promise<void> => {
  try {
    const data = await fetchIndexersLatest();
    sessionStorage.setItem("indexersLatest", JSON.stringify(data));
  } catch {
    // silent — the real query will retry
  }
};
