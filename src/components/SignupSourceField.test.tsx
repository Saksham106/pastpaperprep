import { afterEach, describe, expect, it, vi } from "vitest";
import { render, waitFor } from "@testing-library/react";

vi.mock("@/app/auth/actions", () => ({
  requestMagicLink: vi.fn(),
  createAccountWithPassword: vi.fn(),
  resendSignupConfirmation: vi.fn(),
  signInWithGoogle: vi.fn(),
  verifyEmailCode: vi.fn(),
}));

import { MagicLinkForm } from "@/components/MagicLinkForm";
import { PasswordSignUpForm } from "@/components/PasswordSignUpForm";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";

// A cold, direct landing on a sign-in page: nothing captured yet when the form first renders.
describe("sign-up forms post the first touch on a cold landing", () => {
  afterEach(() => { window.sessionStorage.clear(); window.history.replaceState({}, "", "/"); });

  for (const [name, element] of [
    ["magic link", <MagicLinkForm key="m" next="/account" />],
    ["password sign-up", <PasswordSignUpForm key="p" next="/account" />],
    ["Google", <GoogleSignInButton key="g" next="/account" />],
  ] as const) {
    it(`${name} form`, async () => {
      window.history.replaceState({}, "", "/login?utm_source=newsletter");
      expect(window.sessionStorage.getItem("ppp_first_touch")).toBeNull();
      const { container } = render(element);
      const form = container.querySelector("form")!;
      await waitFor(() => expect(JSON.parse(String(new FormData(form).get("signup_source")) || "{}")).toMatchObject({ landing: "/login", utm_source: "newsletter" }));
    });
  }
});
