"use client";

import { useEffect, useState } from "react";
import { BOARD_CHANGE_EVENT, readRememberedBoard } from "@/lib/remembered-board";

/**
 * "Past papers" opens the student's remembered board (set by the home tabs, pricing, banks and paper pages) when that
 * board has a past-papers hub (`paperBoards`, from pastPaperHubBoards); otherwise, and for a board without whole papers
 * yet (CBSE), the all-board index /past-papers. Re-read on each navigation, after hydration.
 */
export function usePapersHref(pathname: string, paperBoards: readonly string[]): string {
  const [href, setHref] = useState("/past-papers");
  useEffect(() => {
    const sync = () => {
      const board = readRememberedBoard();
      setHref(board && paperBoards.includes(board) ? `/past-papers/${board}` : "/past-papers");
    };
    sync();
    // The page below may remember a new board after this effect runs (a board hub, a bank); follow it.
    window.addEventListener(BOARD_CHANGE_EVENT, sync);
    return () => window.removeEventListener(BOARD_CHANGE_EVENT, sync);
  }, [pathname, paperBoards]);
  return href;
}
