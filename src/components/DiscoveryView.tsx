"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { CatalogDataset } from "@/lib/schema";
import { reconcileFilterChange } from "@/lib/catalog-chips";
import {
  deriveCatalogPage,
  getFilterOptions,
  type CatalogSort,
  type DatasetFilters as Filters,
} from "@/lib/search";
import {
  catalogSearchFromLocation,
  filtersToParams,
  isCanonicalPage,
  searchStringToCatalogState,
} from "@/lib/filter-params";
import type { VocabularySnapshot } from "@/lib/vocabulary-snapshot";
import { CatalogView } from "@/components/CatalogView";
import type { CollectionCardModel } from "@/components/BuildPathCards";

export function DiscoveryView({
  datasets,
  collections,
  starterIds,
  trustSummary,
  vocabulary,
}: {
  datasets: CatalogDataset[];
  collections: CollectionCardModel[];
  starterIds: string[];
  trustSummary: string;
  vocabulary: VocabularySnapshot;
}) {
  const pathname = usePathname();
  const filterOptions = useMemo(
    () => getFilterOptions(datasets, vocabulary),
    [datasets, vocabulary],
  );
  const [locationSearch, setLocationSearch] = useState("");
  const { filters, sort, page: requestedPage } = useMemo(
    () => searchStringToCatalogState(locationSearch, filterOptions, vocabulary),
    [filterOptions, locationSearch, vocabulary],
  );
  const filtersRef = useRef(filters);
  const sortRef = useRef<CatalogSort>(sort);
  const locationSearchRef = useRef(locationSearch);
  const searchRef = useRef<HTMLInputElement>(null);
  const resultsTitleRef = useRef<HTMLHeadingElement>(null);

  // Query-string state is local to this view, so every change is written to the
  // History API synchronously from the latest state. Passing the current history
  // state keeps Next's router from treating the write as an external change, so no
  // router navigation starts. A router navigation per change can fall back to a
  // full page load under load, and a late router commit can overwrite a newer URL
  // with a stale one.
  const updateState = useCallback(
    (nextFilters: Filters, nextSort: CatalogSort, nextPage = 1, push = false) => {
      filtersRef.current = nextFilters;
      sortRef.current = nextSort;
      const canonicalPage = deriveCatalogPage(
        datasets,
        nextFilters,
        nextSort,
        nextPage,
        vocabulary,
      ).paginated.page;
      const query = filtersToParams(nextFilters, nextSort, canonicalPage).toString();
      const nextSearch = query ? `?${query}` : "";
      locationSearchRef.current = nextSearch;
      setLocationSearch(nextSearch);
      window.history[push ? "pushState" : "replaceState"](
        window.history.state,
        "",
        query ? `${pathname}?${query}` : pathname,
      );
    },
    [datasets, pathname, vocabulary],
  );

  useEffect(() => {
    filtersRef.current = filters;
    sortRef.current = sort;
  }, [filters, sort]);

  useEffect(() => {
    // Adopts the URL as state. Runs on mount, on back/forward, and after pushState.
    // Our own writes already set locationSearchRef, so their echoes are no-ops.
    const applyLocation = () => {
      const nextSearch = catalogSearchFromLocation(
        pathname,
        window.location.pathname,
        window.location.search,
      );
      if (nextSearch === null) return;
      if (nextSearch === locationSearchRef.current) return;
      const state = searchStringToCatalogState(nextSearch, filterOptions, vocabulary);
      const canonicalPage = deriveCatalogPage(
        datasets,
        state.filters,
        state.sort,
        state.page,
        vocabulary,
      ).paginated.page;
      if (searchRef.current && searchRef.current.value.trim() !== state.filters.query) {
        searchRef.current.value = state.filters.query;
      }
      if (!isCanonicalPage(state.params, canonicalPage)) {
        updateState(state.filters, state.sort, canonicalPage);
        return;
      }
      locationSearchRef.current = nextSearch;
      setLocationSearch(nextSearch);
    };
    const history = window.history;
    const previousScrollRestoration = history.scrollRestoration;
    history.scrollRestoration = "manual";
    applyLocation();
    const onPopState = () => applyLocation();
    window.addEventListener("popstate", onPopState);

    // Next's router wraps pushState as well, and in the first load it wraps ours after
    // we install. Restore ours only while it is still outermost; otherwise leave it in
    // place as a pass-through so that we never drop the router's wrapper.
    let mounted = true;
    const previousPushState = history.pushState;
    const pushStateWithAdoption: History["pushState"] = (...args) => {
      previousPushState.apply(history, args);
      if (mounted) applyLocation();
    };
    history.pushState = pushStateWithAdoption;
    return () => {
      mounted = false;
      window.removeEventListener("popstate", onPopState);
      if (history.pushState === pushStateWithAdoption) history.pushState = previousPushState;
      history.scrollRestoration = previousScrollRestoration;
    };
  }, [datasets, filterOptions, pathname, updateState, vocabulary]);

  const handleChange = useCallback(
    (next: Filters) => {
      const synchronized = reconcileFilterChange(filters, next, filtersRef.current);
      // Keep the raw input text (for example a trailing space) unless the trimmed query changed.
      if (searchRef.current && searchRef.current.value.trim() !== synchronized.query) {
        searchRef.current.value = synchronized.query;
      }
      updateState(synchronized, sortRef.current);
    },
    [filters, updateState],
  );

  const handleSearchChange = useCallback(
    (query: string) => updateState({ ...filtersRef.current, query }, sortRef.current),
    [updateState],
  );

  const handleSortChange = useCallback(
    (next: CatalogSort) => updateState(filtersRef.current, next),
    [updateState],
  );

  const handlePageChange = useCallback(
    (page: number) => {
      updateState(filtersRef.current, sortRef.current, page, true);
      resultsTitleRef.current?.focus({ preventScroll: true });
    },
    [updateState],
  );

  const { results, paginated } = useMemo(
    () => deriveCatalogPage(datasets, filters, sort, requestedPage, vocabulary),
    [datasets, filters, requestedPage, sort, vocabulary],
  );

  return (
    <CatalogView
      collections={collections}
      starterIds={starterIds}
      trustSummary={trustSummary}
      filterOptions={filterOptions}
      filters={filters}
      results={results}
      paginated={paginated}
      sort={sort}
      searchInputRef={searchRef}
      resultsTitleRef={resultsTitleRef}
      onFiltersChange={handleChange}
      onSearchChange={handleSearchChange}
      onSortChange={handleSortChange}
      onPageChange={handlePageChange}
    />
  );
}
