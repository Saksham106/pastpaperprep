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

  it("keeps optional analytics optional and says how to change the choice", () => {
    render(<PrivacyPage />);
    expect(screen.getByText(/cookie-free statistics/i)).toHaveTextContent(/if you.re signed in, these are linked to your account/i);
    expect(screen.getByText(/Optional analytics cookies are used only if you allow them/i)).toHaveTextContent(/add your email address/i);
    expect(screen.getByText(/Cookie settings in the footer/i)).toBeInTheDocument();
  });

  it("discloses referral tracking, the AI provider and how to make a request", () => {
    render(<PrivacyPage />);
    expect(screen.getByText(/referral link/i)).toHaveTextContent(/connect it to your account/i);
    expect(screen.getByText(/passed to our AI provider/i)).toHaveTextContent(/don.t keep these conversations or photos/i);
    expect(screen.getByText(/never stored by PastPaperPrep/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "hello@pastpaperprep.com" })).toHaveAttribute("href", "mailto:hello@pastpaperprep.com");
    expect(screen.getByText(/don.t sell your personal information/i)).toBeInTheDocument();
  });
});
