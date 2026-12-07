import { createContext, useContext, type ReactNode } from 'react';

/** Lets the room provider place its controls inside the page layout instead of above the app shell. */
export const RoomToolbarContext = createContext<ReactNode>(null);

export function RoomToolbarSlot() {
  return <>{useContext(RoomToolbarContext)}</>;
}
