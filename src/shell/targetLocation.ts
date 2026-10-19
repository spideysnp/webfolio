/**
 * The router's real (target) pathname, for the few shell pieces that follow a
 * navigation the moment it's made rather than when the page swaps under the
 * bubble flood: the nav pill and the menu's close-on-route-change. Everything
 * inside `<Routes location={shown}>` that calls `useLocation()` gets the shown
 * location instead. Without a provider (a component tested alone) the target
 * is just the router's location.
 */
import { createContext, useContext } from 'react';
import { useLocation } from 'react-router-dom';

export const TargetPathContext = createContext<string | null>(null);

export function useTargetPathname(): string {
  const { pathname } = useLocation();
  return useContext(TargetPathContext) ?? pathname;
}
