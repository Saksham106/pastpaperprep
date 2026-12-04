import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AuthEntry } from "@/components/AuthEntry";

vi.mock("@/components/SignInMethods", () => ({ SignInMethods: () => <div>Existing sign-in methods</div> }));
vi.mock("@/components/PasswordSignUpForm", () => ({ PasswordSignUpForm: () => <div>New account form</div> }));
vi.mock("@/app/auth/actions", () => ({ signInWithGoogle: vi.fn(), signInWithMicrosoft: vi.fn() }));
const track = vi.hoisted(() => vi.fn());
vi.mock("@/lib/product-analytics", async (importOriginal) => ({ ...(await importOriginal<object>()), trackProductEvent: track }));

describe("AuthEntry", () => {
  it("makes account creation explicit without changing the default sign-in flow", () => {
    render(<AuthEntry next="/dashboard" />);

    expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
    expect(screen.getByText("Existing sign-in methods")).toBeInTheDocument();
    expect(screen.queryByText("New account form")).not.toBeInTheDocument();
    expect(screen.getByText(/new here\?/i)).toHaveClass("auth-mode-switch");

    fireEvent.click(screen.getByRole("button", { name: /create a free account/i }));

    expect(screen.getByRole("heading", { name: "Create your free account" })).toBeInTheDocument();
    expect(screen.getByText("New account form")).toBeInTheDocument();
    expect(screen.queryByText("Existing sign-in methods")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByText("Existing sign-in methods")).toBeInTheDocument();
  });

  it("counts each auth mode shown with a bounded destination, and Google clicks by mode", () => {
    track.mockClear();
    render(<AuthEntry next="/banks/ib-hl?free=1&topic=Calculus" initialMode="sign-up" />);
    expect(track).toHaveBeenCalledWith("auth_page_view", { mode: "sign-up", from: "bank", bank: "ib-hl" });
    fireEvent.submit(screen.getByRole("button", { name: /continue with google/i }).closest("form")!);
    expect(track).toHaveBeenCalledWith("google_auth_click", { mode: "sign-up" });
    fireEvent.submit(screen.getByRole("button", { name: /continue with microsoft/i }).closest("form")!);
    expect(track).toHaveBeenCalledWith("microsoft_auth_click", { mode: "sign-up" });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(track).toHaveBeenCalledWith("auth_page_view", { mode: "sign-in", from: "bank", bank: "ib-hl" });
    expect(track.mock.calls.filter(([name]) => name === "auth_page_view")).toHaveLength(2);
  });

  it("opens directly in signup mode when requested", () => {
    render(<AuthEntry next="/banks/ib-hl?free=1" initialMode="sign-up" />);
    expect(screen.getByRole("heading", { name: "Create your free account" })).toBeInTheDocument();
    expect(screen.getByText("New account form")).toBeInTheDocument();
  });

  it("moves keyboard focus to the new mode heading", async () => {
    const user = userEvent.setup();
    render(<AuthEntry next="/dashboard" />);

    const createAccount = screen.getByRole("button", { name: /create a free account/i });
    createAccount.focus();
    await user.keyboard("{Enter}");

    expect(screen.getByRole("heading", { name: "Create your free account" })).toHaveFocus();

    const signIn = screen.getByRole("button", { name: "Sign in" });
    signIn.focus();
    await user.keyboard(" ");

    expect(screen.getByRole("heading", { name: "Welcome back" })).toHaveFocus();
  });

  it("preserves the invalid-link message in the sign-in flow", () => {
    render(<AuthEntry next="/dashboard" hasLinkError />);

    expect(screen.getByRole("alert")).toHaveTextContent(/invalid or expired/i);
    fireEvent.click(screen.getByRole("button", { name: /create a free account/i }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/invalid or expired/i);
  });

  it("offers Google first in both modes and explains an unfinished Google sign-in", () => {
    render(<AuthEntry next="/dashboard" oauthError="google" />);
    expect(screen.getByRole("button", { name: "Continue with Google" }).closest("form")!.querySelector("input[name=next]")).toHaveValue("/dashboard");
    expect(screen.getByRole("alert")).toHaveTextContent(/google sign-in didn’t finish/i);
    expect(screen.queryByText(/sign-in link is invalid/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /create a free account/i }));
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeInTheDocument();
  });

  it("shows one real quote on sign-up only, and the checkout plan when a checkout sent them", () => {
    const { unmount } = render(<AuthEntry next="/dashboard" />);
    expect(document.querySelector(".auth-quote")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /create a free account/i }));
    expect(document.querySelector(".auth-quote figcaption")).toHaveTextContent("Ryan H.");
    unmount();

    render(<AuthEntry next="/pricing?continue=1" initialMode="sign-up" checkout={{ label: "2 banks", price: "$7/mo", billedYearly: true }} />);
    expect(screen.getByRole("heading", { name: "Create your account" })).toBeInTheDocument();
    expect(screen.getByText("One step to checkout")).toBeInTheDocument();
    expect(screen.getByText("2 banks")).toBeInTheDocument();
    expect(document.querySelector(".auth-quote figcaption")).toHaveTextContent("Lucas M.");
  });

  it("offers Microsoft alongside Google and explains an unfinished Microsoft sign-in", () => {
    render(<AuthEntry next="/dashboard" oauthError="microsoft" />);
    expect(screen.getByRole("button", { name: "Continue with Microsoft" }).closest("form")!.querySelector("input[name=next]")).toHaveValue("/dashboard");
    expect(screen.getByRole("alert")).toHaveTextContent(/microsoft sign-in didn’t finish/i);
  });
});
