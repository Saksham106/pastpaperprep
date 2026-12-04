import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import LoginPage from "@/app/login/page";

describe("LoginPage", () => {
  it("opens the existing account form for the explicit signup mode", async () => {
    render(await LoginPage({ searchParams: Promise.resolve({ mode: "sign-up", next: "/banks/ib-sl?free=1" }) }));

    expect(screen.getByRole("heading", { name: /create your free account/i })).toBeInTheDocument();
  });

  it("opens the email-link method after an invalid link so a fresh one can be requested", async () => {
    render(await LoginPage({ searchParams: Promise.resolve({ error: "invalid_link" }) }));

    expect(screen.getByRole("tab", { name: /email link/i })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: /send sign-in link/i })).toBeInTheDocument();
  });

  it("keeps the password method by default", async () => {
    render(await LoginPage({ searchParams: Promise.resolve({}) }));

    expect(screen.getByRole("tab", { name: /password/i })).toHaveAttribute("aria-selected", "true");
  });

  it("announces an invalid sign-in link with explicit error feedback", async () => {
    render(await LoginPage({ searchParams: Promise.resolve({ error: "invalid_link" }) }));

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(/sign-in link is invalid or expired/i);
    expect(alert).toHaveClass("auth-link-error");
  });

  it("treats a Microsoft error as an unfinished OAuth sign-in, not a bad link", async () => {
    render(await LoginPage({ searchParams: Promise.resolve({ error: "microsoft" }) }));

    expect(screen.getByRole("alert")).toHaveTextContent(/microsoft sign-in didn’t finish/i);
    expect(screen.getByRole("tab", { name: /password/i })).toHaveAttribute("aria-selected", "true");
  });

  it("shows the plan and price when sign-in interrupted a checkout", async () => {
    render(await LoginPage({ searchParams: Promise.resolve({ next: "/pricing?interval=annual&banks=ib-hl,ib-physics-hl&continue=1" }) }));

    expect(screen.getByRole("heading", { name: "Sign in to check out" })).toBeInTheDocument();
    expect(screen.getByText("2 banks")).toBeInTheDocument();
    expect(document.querySelector(".auth-checkout-price")).toHaveTextContent("$7/mobilled yearly");
  });

  it("shows a monthly plan at its monthly price", async () => {
    render(await LoginPage({ searchParams: Promise.resolve({ next: "/pricing?interval=monthly&banks=ib-hl,ib-physics-hl&continue=1" }) }));

    expect(document.querySelector(".auth-checkout-price")).toHaveTextContent("$10/mo");
    expect(screen.queryByText("billed yearly")).not.toBeInTheDocument();
  });

  it("keeps the usual copy for other sign-ins and unknown plans", async () => {
    render(await LoginPage({ searchParams: Promise.resolve({ next: "/pricing?product=bank_evil&continue=1" }) }));

    expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
  });
});
