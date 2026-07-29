"use client";

import { useCallback, useEffect } from "react";

const WARNING = "Закрыть форму? Введённые данные не будут сохранены.";

export function useUnsavedForm(dirty: boolean, onClose: () => void) {
  const requestClose = useCallback(() => {
    if (dirty && !window.confirm(WARNING)) return false;
    onClose();
    return true;
  }, [dirty, onClose]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") requestClose();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [dirty, requestClose]);

  return requestClose;
}
