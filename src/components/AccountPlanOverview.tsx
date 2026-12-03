import Link from "next/link";

export function AccountPlanOverview({ hasBankAccess, setupPending = false }: { hasBankAccess: boolean; setupPending?: boolean }) {
  const pending = setupPending && !hasBankAccess;
  return (
    <div className="account-plan-overview" data-plan={hasBankAccess ? "access" : "free"}>
      <div>
        <span className="account-plan-badge">{hasBankAccess ? "Bank access" : pending ? "Setting up" : "Free account"}</span>
        <strong>{hasBankAccess ? "Your banks are unlocked" : pending ? "Your new plan is on its way" : "Free questions in every bank"}</strong>
        <span>{hasBankAccess
          ? "Every year, worked solutions, PDFs and more Pepper credits. Banks and renewal dates are under Billing."
          : pending
            ? "It will show here in a moment."
            : "Upgrade for every year, PDFs and more Pepper credits."}</span>
      </div>
      <div className="account-plan-actions">
        {pending ? null : <Link className={hasBankAccess ? "button secondary" : "button primary"} href={hasBankAccess ? "/account/subscription" : "/pricing"}>{hasBankAccess ? "Plan details" : "See plans"}</Link>}
      </div>
    </div>
  );
}
