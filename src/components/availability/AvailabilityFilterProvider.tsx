'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';

/** A tab with a watchlist filter, named after the root of its section. */
export type FilterTab = '/series' | '/movies';

interface FilterState {
  activeTab: FilterTab | null;
  setActiveTab: (tab: FilterTab | null) => void;
}

const FilterContext = createContext<FilterState | null>(null);

/**
 * Holds which tab has its "Available to you" filter on. It lives in the app
 * layout, so the filter survives opening a title and coming back, or changing
 * the sort, and it is turned off as soon as the path leaves that tab's section.
 * Not a query param: the stored Series page is only served without one.
 */
export function AvailabilityFilterProvider({ children }: { children: ReactNode }) {
  const [activeTab, setActiveTab] = useState<FilterTab | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    setActiveTab((tab) =>
      tab && (pathname === tab || pathname.startsWith(`${tab}/`)) ? tab : null,
    );
  }, [pathname]);

  return <FilterContext value={{ activeTab, setActiveTab }}>{children}</FilterContext>;
}

/** The filter of one tab: whether it is on, and a setter. */
export function useAvailabilityFilter(tab: FilterTab): [boolean, (on: boolean) => void] {
  const context = useContext(FilterContext);
  if (!context) {
    throw new Error('useAvailabilityFilter needs an AvailabilityFilterProvider');
  }
  return [context.activeTab === tab, (on) => context.setActiveTab(on ? tab : null)];
}
