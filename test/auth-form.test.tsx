// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { change, click, openPage, replace } from "./ui-support";
import AuthForm from "../components/AuthForm";

const auth = vi.hoisted(() => ({ signUp: vi.fn(), signInWithPassword: vi.fn() }));
vi.mock("../lib/supabase/client", () => ({ getSupabaseBrowserClient: () => ({ auth }) }));

function submit(password: string) {
  const field = screen.getByPlaceholderText("At least 8 characters");
  change(screen.getByPlaceholderText("you@example.com"), "review@example.org");
  change(field, password);
  fireEvent.submit(field.closest("form")!);
}

it("validates before sending, keeps failed sign-ins on the form and supports retry", async () => {
  await openPage(<AuthForm next="/agents" />);
  submit("short");
  expect(screen.getByText(/at least 8 characters/i)).toBeTruthy();
  expect(auth.signInWithPassword).not.toHaveBeenCalled();
  auth.signInWithPassword.mockResolvedValueOnce({ error: new Error("Please retry") })
    .mockResolvedValueOnce({ error: null });
  submit("test-input");
  await screen.findByText("Please retry");
  expect(replace).not.toHaveBeenCalled();
  submit("test-input");
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/agents"));
});

it("requires email confirmation before entering the studio when signup returns no session", async () => {
  auth.signUp.mockResolvedValueOnce({ data: { session: null } });
  await openPage(<AuthForm next="https://example.org" />);
  click("Create account");
  submit("test-input");
  await screen.findByText(/Check your inbox/);
  expect(auth.signUp).toHaveBeenCalledWith(expect.objectContaining({
    options: { emailRedirectTo: location.origin + "/auth/callback?next=%2Fchat" },
  }));
  expect(replace).not.toHaveBeenCalled();
});
