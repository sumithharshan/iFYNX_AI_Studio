import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, vi } from "vitest";

const { push, replace } = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
export { replace };
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn(), replace }),
  usePathname: () => location.pathname,
}));

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("confirm", vi.fn(() => true));
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("Unexpected network request"); }));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  localStorage.clear();
});

// The workspace reads browser storage on the first animation frame after hydration.
export async function openPage(page: ReactElement) {
  const view = render(page);
  await act(async () => { await new Promise(requestAnimationFrame); });
  return view;
}

export const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));

export function change(field: HTMLElement, value: string) {
  fireEvent.change(field, { target: { value } });
}
