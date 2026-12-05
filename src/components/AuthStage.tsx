import type { ReactNode } from "react";
import { AuthBackdrop } from "@/components/AuthBackdrop";

/** Full-width area behind the calm auth card, with the drifting subject backdrop. */
export function AuthStage({ children }: { children: ReactNode }) {
  return (
    <div className="auth-stage">
      <AuthBackdrop />
      {children}
    </div>
  );
}
