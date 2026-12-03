import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PrivacyPage from "./page";

// The policy is deliberately general. These checks keep the commitments a reader relies on, not the wording.
describe("privacy policy", () => {
  it("covers what we collect, why, sharing, retention, rights and changes", () => {
    render(<PrivacyPage />);
    for (const heading of [/what we collect/i, /how we use it/i, /cookies and analytics/i, /referrals/i, /study helper/i, /who we share it with/i, /how long we keep it/i, /your choices and rights/i, /changes/i]) {
      expect(screen.getByRole("heading", { name: heading })).toBeInTheDocument();
    }
  });

  it("discloses cookies, account-linked analytics and how to opt out", () => {
    render(<PrivacyPage />);
    const analytics = screen.getByText(/We use cookies and similar technologies/i);
    expect(analytics).toHaveTextContent(/linked to your account when you.re signed in/i);
    expect(analytics).toHaveTextContent(/email us and we.ll stop/i);
    // No banner, so the policy must not point at a cookie choice that no longer exists.
    expect(screen.queryByText(/Cookie settings/i)).not.toBeInTheDocument();
  });

  it("discloses referral tracking, the AI provider and how to make a request", () => {
    render(<PrivacyPage />);
    expect(screen.getByText(/referral link/i)).toHaveTextContent(/connect it to your account/i);
    expect(screen.getByText(/passed to our AI provider/i)).toHaveTextContent(/keep the text of these conversations.*not your photos/i);
    expect(screen.getByText(/never stored by PastPaperPrep/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "hello@pastpaperprep.com" })).toHaveAttribute("href", "mailto:hello@pastpaperprep.com");
    expect(screen.getByText(/don.t sell your personal information/i)).toBeInTheDocument();
  });
});
