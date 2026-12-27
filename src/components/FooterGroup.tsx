"use client";

import { IntentPrefetchLink } from "@/components/IntentPrefetchLink";

export function FooterGroup({ title, links }: { title: string; links: readonly (readonly [string, string])[] }) {
  return <section className="footer-group"><h2>{title}</h2><div>{links.map(([href, label]) => <IntentPrefetchLink href={href} key={href}>{label}</IntentPrefetchLink>)}</div></section>;
}
