import type { Metadata } from "next";
import { CheckoutResumeNotice } from "@/components/CheckoutResumeNotice";
import { PaymentFailedNotice } from "@/components/PaymentFailedNotice";
import { PRIVATE_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = { robots: PRIVATE_ROBOTS };

export default function DashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <><PaymentFailedNotice placement="dashboard" className="shell" /><CheckoutResumeNotice placement="dashboard" className="shell" />{children}</>;
}
