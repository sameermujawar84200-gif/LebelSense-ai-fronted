import { useCallback, useEffect, useState } from 'react';
import { MOCK_PRODUCTS } from '../data/mockProducts';
import { ProductAnalysis } from '../types/ingredient';
import {
  clearScansDb,
  deleteScanFromDb,
  normalizeScanRecord,
  putManyScansInDb,
  putScanInDb,
} from '../utils/indexedDbHistory';
import { saveHistory } from '../utils/storage';
import {
  apiClearScans,
  apiDeleteScan,
  apiListScans,
  apiSetScanFavorite,
  apiUpsertManyScans,
  apiUpsertScan,
} from '../services/backendApi';

export function useScanHistory(authUserId: string | null) {
  const [history, setHistory] = useState<ProductAnalysis[]>([]);
  const [dbReady, setDbReady] = useState(false);

  useEffect(() => {
    let active = true;
    // Always clear previous user's scans from memory and browser cache on user switch or logout.
    setHistory([]);
    saveHistory([]);
    void clearScansDb();

    if (!authUserId) {
      setDbReady(true);
      return () => {
        active = false;
      };
    }

    setDbReady(false);
    (async () => {
      try {
        const remoteScans = await apiListScans();
        if (!active) return;
        const normalized = Array.isArray(remoteScans)
          ? remoteScans.map(normalizeScanRecord)
          : [];
        setHistory(normalized);
        saveHistory(normalized);
        if (normalized.length > 0) {
          void putManyScansInDb(normalized);
        }
        setDbReady(true);
      } catch {
        if (active) setDbReady(true);
      }
    })();

    return () => {
      active = false;
    };
  }, [authUserId]);

  const addScan = useCallback(
    (scan: ProductAnalysis) => {
      const normalized = normalizeScanRecord(scan);
      setHistory((prev) => {
        const existing = prev.find((item) => item.id === normalized.id);
        const merged: ProductAnalysis = {
          ...normalized,
          isFavorite: normalized.isFavorite ?? existing?.isFavorite ?? false,
        };
        if (authUserId) {
          void putScanInDb(merged);
          void apiUpsertScan(merged);
        }
        const filtered = prev.filter((item) => item.id !== merged.id);
        const next = [merged, ...filtered];
        if (authUserId) saveHistory(next);
        return next;
      });
    },
    [authUserId]
  );

  const toggleFavorite = useCallback(
    (id: string) => {
      setHistory((prev) => {
        const target = prev.find((item) => item.id === id);
        if (!target) return prev;
        const updated = { ...target, isFavorite: !target.isFavorite };
        if (authUserId) {
          void putScanInDb(updated);
          void apiSetScanFavorite(id, updated.isFavorite);
        }
        const next = prev.map((item) => (item.id === id ? updated : item));
        if (authUserId) saveHistory(next);
        return next;
      });
    },
    [authUserId]
  );

  const deleteScan = useCallback(
    (id: string) => {
      if (authUserId) {
        void deleteScanFromDb(id);
        void apiDeleteScan(id);
      }
      setHistory((prev) => {
        const next = prev.filter((item) => item.id !== id);
        if (authUserId) saveHistory(next);
        return next;
      });
    },
    [authUserId]
  );

  const clearHistory = useCallback(() => {
    void clearScansDb();
    if (authUserId) {
      void apiClearScans();
    }
    setHistory([]);
    saveHistory([]);
  }, [authUserId]);

  const loadDemoSuite = useCallback(() => {
    const stamped = MOCK_PRODUCTS.map((item, idx) => ({
      ...item,
      scannedAt: item.scannedAt || new Date(Date.now() - idx * 3600_000).toISOString(),
    }));
    setHistory((prev) => {
      const favoriteMap = new Map(prev.map((p) => [p.id, Boolean(p.isFavorite)]));
      const customScans = prev.filter((p) => !MOCK_PRODUCTS.some((m) => m.id === p.id));
      const mergedDemos = stamped.map((d) => ({
        ...d,
        isFavorite: favoriteMap.get(d.id) ?? false,
      }));
      if (authUserId) {
        void putManyScansInDb(mergedDemos);
        void apiUpsertManyScans(mergedDemos);
      }
      const next = [...mergedDemos, ...customScans];
      if (authUserId) saveHistory(next);
      return next;
    });
  }, [authUserId]);

  const updateScanImage = useCallback(
    (id: string, imageUrl: string, fallbackProduct?: ProductAnalysis) => {
      setHistory((prev) => {
        const existing = prev.find((item) => item.id === id) ?? fallbackProduct;
        if (!existing) return prev;
        const updated: ProductAnalysis = {
          ...existing,
          imageUrl,
          imageSource: 'user-upload',
        };
        if (authUserId) {
          void putScanInDb(updated);
          void apiUpsertScan(updated);
        }
        const existsInPrev = prev.some((item) => item.id === id);
        const next = existsInPrev
          ? prev.map((item) => (item.id === id ? updated : item))
          : [updated, ...prev];
        if (authUserId) saveHistory(next);
        return next;
      });
    },
    [authUserId]
  );

  const updateScanDates = useCallback(
    (
      id: string,
      dates: { mfgDate?: string; expiryDate?: string; bestBeforeText?: string },
      fallbackProduct?: ProductAnalysis
    ) => {
      setHistory((prev) => {
        const existing = prev.find((item) => item.id === id) ?? fallbackProduct;
        if (!existing) return prev;
        const updated: ProductAnalysis = {
          ...existing,
          mfgDate: dates.mfgDate,
          expiryDate: dates.expiryDate,
          bestBeforeText: dates.bestBeforeText,
        };
        if (authUserId) {
          void putScanInDb(updated);
          void apiUpsertScan(updated);
        }
        const existsInPrev = prev.some((item) => item.id === id);
        const next = existsInPrev
          ? prev.map((item) => (item.id === id ? updated : item))
          : [updated, ...prev];
        if (authUserId) saveHistory(next);
        return next;
      });
    },
    [authUserId]
  );

  return {
    history,
    dbReady,
    addScan,
    toggleFavorite,
    deleteScan,
    clearHistory,
    loadDemoSuite,
    updateScanImage,
    updateScanDates,
  };
}
