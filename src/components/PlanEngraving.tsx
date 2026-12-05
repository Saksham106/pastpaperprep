import Image from "next/image";

/** The faint line artwork behind each pricing card (subscription and exam pass cards alike). */
export function PlanEngraving({ stage }: { stage: "single" | "builder" | "all" }) {
  const artwork = {
    single: "/artwork/pricing-one-bank-engraving.svg",
    builder: "/artwork/pricing-builder-corridor.svg",
    all: "/artwork/pricing-all-access-city.svg",
  }[stage];
  return <Image className={`pricing-plan-engraving pricing-plan-engraving-${stage}`} src={artwork} width={340} height={230} unoptimized alt="" aria-hidden="true" loading="eager" decoding="async" />;
}
