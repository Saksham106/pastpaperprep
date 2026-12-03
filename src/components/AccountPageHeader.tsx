import type { ReactNode } from "react";

/** The one header every account tab uses: small label, serif title, one short line, optional action on the right. */
export function AccountPageHeader({ title, lede, action, eyebrow = "Account" }: { title: string; lede?: ReactNode; action?: ReactNode; eyebrow?: string }) {
  return (
    <header className="account-page-header">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {lede ? <p className="account-page-lede">{lede}</p> : null}
      </div>
      {action ? <div className="account-page-header-action">{action}</div> : null}
    </header>
  );
}
