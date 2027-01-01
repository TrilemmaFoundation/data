"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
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
  const router = useRouter();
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
  const pendingSearchRef = useRef<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const resultsTitleRef = useRef<HTMLHeadingElement>(null);
  const scrollToResultsRef = useRef(false);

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
      pendingSearchRef.current = nextSearch;
      setLocationSearch(nextSearch);
      const url = query ? `${pathname}?${query}` : pathname;
      // A page change pushes before the new rows render. WebKit saves the scroll
      // position at push time, so a later push would save it clamped.
      if (push) window.history.pushState(null, "", url);
      else router.replace(url, { scroll: false });
    },
    [datasets, pathname, router, vocabulary],
  );

  useEffect(() => {
    filtersRef.current = filters;
    sortRef.current = sort;
  }, [filters, sort]);

  useEffect(() => {
    const applyLocation = (source: "init" | "history" | "popstate") => {
      const nextSearch = catalogSearchFromLocation(
        pathname,
        window.location.pathname,
        window.location.search,
      );
      if (nextSearch === null) return;
      if (source === "popstate") scrollToResultsRef.current = false;
      // Only a re-run of this effect can see a URL that router.replace has not
      // written yet. A push or Back is a real navigation, so it always applies.
      if (source !== "init") {
        pendingSearchRef.current = null;
      } else if (pendingSearchRef.current !== null) {
        if (nextSearch === pendingSearchRef.current) pendingSearchRef.current = null;
        return;
      }
      if (nextSearch === locationSearchRef.current) return;
      const state = searchStringToCatalogState(nextSearch, filterOptions, vocabulary);
      const canonicalPage = deriveCatalogPage(
        datasets,
        state.filters,
        state.sort,
        state.page,
        vocabulary,
      ).paginated.page;
      if (searchRef.current) {
        searchRef.current.value = state.filters.query;
      }
      if (!isCanonicalPage(state.params, canonicalPage)) {
        updateState(state.filters, state.sort, canonicalPage);
        return;
      }
      locationSearchRef.current = nextSearch;
      setLocationSearch(nextSearch);
    };
    applyLocation("init");
    const onPopState = () => applyLocation("popstate");
    window.addEventListener("popstate", onPopState);
    const history = window.history;
    // Next patches pushState too, and on a direct load it wraps this wrapper.
    // Cleanup must not remove that patch, so a buried wrapper only passes through.
    const previousPushState = history.pushState;
    let active = true;
    const pushState = (...args: Parameters<History["pushState"]>) => {
      previousPushState.apply(history, args);
      if (!active) return;
      // Next pushes from an insertion effect, where React forbids state updates.
      queueMicrotask(() => {
        if (active) applyLocation("history");
      });
      // Scroll only after the push, so Back returns to where the old page was left.
      if (scrollToResultsRef.current) {
        scrollToResultsRef.current = false;
        requestAnimationFrame(() => {
          const title = resultsTitleRef.current;
          const headerBottom = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
          if (title && title.getBoundingClientRect().top < headerBottom) {
            title.scrollIntoView({ block: "start" });
          }
        });
      }
    };
    history.pushState = pushState;
    return () => {
      active = false;
      window.removeEventListener("popstate", onPopState);
      if (history.pushState === pushState) history.pushState = previousPushState;
    };
  }, [datasets, filterOptions, pathname, updateState, vocabulary]);

  const { results, paginated } = useMemo(
    () => deriveCatalogPage(datasets, filters, sort, requestedPage, vocabulary),
    [datasets, filters, requestedPage, sort, vocabulary],
  );

  const handleChange = useCallback(
    (next: Filters) => {
      const synchronized = reconcileFilterChange(filters, next, filtersRef.current);
      if (searchRef.current) searchRef.current.value = synchronized.query;
      updateState(synchronized, sortRef.current);
    },
    [filters, updateState],
  );

  const handleSearchChange = useCallback(
    (query: string) => {
      const nextFilters = { ...filtersRef.current, query };
      filtersRef.current = nextFilters;
      const encoded = filtersToParams(nextFilters, sortRef.current, 1).toString();
      const nextSearch = encoded ? `?${encoded}` : "";
      locationSearchRef.current = nextSearch;
      pendingSearchRef.current = nextSearch;
      setLocationSearch(nextSearch);
      window.history.replaceState(
        window.history.state,
        "",
        nextSearch ? `${pathname}${nextSearch}` : pathname,
      );
    },
    [pathname],
  );

  const handleSortChange = useCallback(
    (next: CatalogSort) => updateState(filtersRef.current, next),
    [updateState],
  );

  const handlePageChange = useCallback(
    (page: number) => {
      if (page === paginated.page) return;
      scrollToResultsRef.current = true;
      updateState(filtersRef.current, sortRef.current, page, true);
      resultsTitleRef.current?.focus({ preventScroll: true });
    },
    [paginated.page, updateState],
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
