import { IntentPrefetchLink } from "@/components/IntentPrefetchLink";
import { QUALIFICATIONS, qualifiedBankTitle } from "@/lib/qualifications";
import { BookOpenText } from "@phosphor-icons/react/dist/ssr";
import { getCatalogBanksForDisplay } from "@/lib/catalog";
import { CookieSettingsLink } from "@/components/CookieSettingsLink";
import { IB_BIOLOGY_NOTES_HREF, IB_BUSINESS_MANAGEMENT_NOTES_HREF, IB_CHEMISTRY_NOTES_HREF, IB_COMPUTER_SCIENCE_NOTES_HREF, IB_ECONOMICS_NOTES_HREF, IB_HISTORY_NOTES_HREF, IB_ESS_NOTES_HREF, IB_MATHS_AI_NOTES_HREF, IB_PHYSICS_NOTES_HREF, IB_PSYCHOLOGY_NOTES_HREF, IGCSE_ADDITIONAL_MATHS_NOTES_HREF, IGCSE_BIOLOGY_NOTES_HREF, IGCSE_CHEMISTRY_NOTES_HREF, IGCSE_COORDINATED_SCIENCES_NOTES_HREF, IGCSE_COMPUTER_SCIENCE_NOTES_HREF, IGCSE_ECONOMICS_NOTES_HREF, IGCSE_MATHS_NOTES_HREF, IGCSE_PHYSICS_NOTES_HREF, NOTES_INDEX_HREF, aaNotesVisible, ibBiologyNotesVisible, ibBusinessManagementNotesVisible, ibChemistryNotesVisible, ibComputerScienceNotesVisible, ibEconomicsNotesVisible, ibEssNotesVisible, ibHistoryNotesVisible, ibMathsAiNotesVisible, ibPhysicsNotesVisible, ibPsychologyNotesVisible, igcseAdditionalMathsNotesVisible, igcseBiologyNotesVisible, igcseChemistryNotesVisible, igcseCoordinatedSciencesNotesVisible, igcseComputerScienceNotesVisible, igcseEconomicsNotesVisible, igcseMathsNotesVisible, igcsePhysicsNotesVisible } from "@/lib/course-notes/visibility";
import { pastPaperLinksEnabled } from "@/lib/past-paper-nav";
import { FooterSkyline } from "@/components/FooterSkyline";
import { GooglePreferredSourceButton } from "@/components/GooglePreferredSourceButton";

function FooterGroup({ title, links }: { title: string; links: readonly (readonly [string, string])[] }) {
  return <section className="footer-group"><h2>{title}</h2><div>{links.map(([href, label]) => <IntentPrefetchLink href={href} key={href}>{label}</IntentPrefetchLink>)}</div></section>;
}

export function SiteFooter() {
  const banks = getCatalogBanksForDisplay();
  const hasALevel = banks.some((bank) => bank.qualification === "Cambridge A Level");
  const hasCbse = banks.some((bank) => bank.qualification === "CBSE");
  const groups = new Map<string, [string, string][]>();
  for (const bank of banks) {
    const group = bank.qualification === "Cambridge IGCSE" ? QUALIFICATIONS.igcse.groupLabel : bank.qualification === "Cambridge A Level" ? QUALIFICATIONS["a-level"].groupLabel : bank.qualification === "CBSE" ? QUALIFICATIONS.cbse.groupLabel : bank.subject.startsWith("Mathematics") ? "IB Mathematics" : bank.subject === "Computer Science" ? "IB Computer Science" : bank.subject === "Business Management" ? "IB Business Management" : bank.subject === "Psychology" ? "IB Psychology" : bank.subject === "History" ? "IB History" : bank.subject === "Environmental Systems and Societies" ? "IB ESS" : "IB Sciences & Economics";
    const links = groups.get(group) ?? [];
    const label = bank.title.replace(/ Higher Level$/, " HL").replace(/ Standard Level$/, " SL");
    links.push([bank.route, bank.qualification === "IB Diploma" ? label : qualifiedBankTitle({ qualification: bank.qualification, title: label })]);
    groups.set(group, links);
  }
  return (
    <footer className="site-footer">
      <div className="footer-brand"><IntentPrefetchLink href="/" aria-label="PastPaperPrep home"><BookOpenText weight="bold" /><strong>PastPaperPrep</strong></IntentPrefetchLink><p>Focused practice for Cambridge IGCSE{hasALevel ? ", Cambridge A Level" : ""}{hasCbse ? ", IB Diploma and CBSE" : " and IB Diploma"} question banks.</p><GooglePreferredSourceButton className="footer-preferred-source" /></div>
      <nav className="footer-links" aria-label="Footer navigation">
        {[...groups.entries()].map(([title, links]) => <FooterGroup title={title} links={links} key={title} />)}
        <FooterGroup title="Exam-style practice" links={[["/banks/ib-sl/exam-style", "IB Math AA SL"], ["/banks/ib-hl/exam-style", "IB Math AA HL"], ["/banks/igcse/exam-style", "IGCSE 0580"], ["/banks/igcse-additional/exam-style", "IGCSE 0606"], ["/banks/ib-economics/exam-style", "IB Economics"]]} />
        <FooterGroup title="Resources" links={[...(pastPaperLinksEnabled() ? [["/past-papers", "Free past papers"] as const] : []), ["/cambridge-igcse", "Cambridge IGCSE hub"], ["/ib", "IB Diploma hub"], ...(hasALevel ? [[QUALIFICATIONS["a-level"].hubPath, "Cambridge A Level hub"] as const] : []), ...(hasCbse ? [[QUALIFICATIONS.cbse.hubPath, "CBSE hub"] as const] : []), ["/revision-notes", "Revision notes"], ...(aaNotesVisible() ? [[NOTES_INDEX_HREF, "IB Maths AA notes"] as const] : []), ...(ibMathsAiNotesVisible() ? [[IB_MATHS_AI_NOTES_HREF, "IB Maths AI notes"] as const] : []), ...(igcseMathsNotesVisible() ? [[IGCSE_MATHS_NOTES_HREF, "IGCSE Maths notes"] as const] : []), ...(igcseAdditionalMathsNotesVisible() ? [[IGCSE_ADDITIONAL_MATHS_NOTES_HREF, "IGCSE Additional Maths notes"] as const] : []), ...(igcsePhysicsNotesVisible() ? [[IGCSE_PHYSICS_NOTES_HREF, "IGCSE Physics notes"] as const] : []), ...(igcseChemistryNotesVisible() ? [[IGCSE_CHEMISTRY_NOTES_HREF, "IGCSE Chemistry notes"] as const] : []), ...(igcseBiologyNotesVisible() ? [[IGCSE_BIOLOGY_NOTES_HREF, "IGCSE Biology notes"] as const] : []), ...(igcseCoordinatedSciencesNotesVisible() ? [[IGCSE_COORDINATED_SCIENCES_NOTES_HREF, "IGCSE Co-ordinated Sciences notes"] as const] : []), ...(igcseComputerScienceNotesVisible() ? [[IGCSE_COMPUTER_SCIENCE_NOTES_HREF, "IGCSE Computer Science notes"] as const] : []), ...(igcseEconomicsNotesVisible() ? [[IGCSE_ECONOMICS_NOTES_HREF, "IGCSE Economics notes"] as const] : []), ...(ibChemistryNotesVisible() ? [[IB_CHEMISTRY_NOTES_HREF, "IB Chemistry notes"] as const] : []), ...(ibPhysicsNotesVisible() ? [[IB_PHYSICS_NOTES_HREF, "IB Physics notes"] as const] : []), ...(ibBiologyNotesVisible() ? [[IB_BIOLOGY_NOTES_HREF, "IB Biology notes"] as const] : []), ...(ibEconomicsNotesVisible() ? [[IB_ECONOMICS_NOTES_HREF, "IB Economics notes"] as const] : []), ...(ibComputerScienceNotesVisible() ? [[IB_COMPUTER_SCIENCE_NOTES_HREF, "IB Computer Science notes"] as const] : []), ...(ibBusinessManagementNotesVisible() ? [[IB_BUSINESS_MANAGEMENT_NOTES_HREF, "IB Business Management notes"] as const] : []), ...(ibPsychologyNotesVisible() ? [[IB_PSYCHOLOGY_NOTES_HREF, "IB Psychology notes"] as const] : []), ...(ibEssNotesVisible() ? [[IB_ESS_NOTES_HREF, "IB ESS notes"] as const] : []), ...(ibHistoryNotesVisible() ? [[IB_HISTORY_NOTES_HREF, "IB History notes"] as const] : []), ["/grade-calculator", "Grade calculator"], ["/teachers", "For teachers"], ["/about", "About PastPaperPrep"], ["/updates", "What's new"], ["/articles", "Revision guides"], ["/faq", "Frequently asked questions"]]} />
      </nav>
      {/* The skyline stands behind the wordmark, on the same ground line. */}
      <div className="footer-mark" aria-hidden="true"><FooterSkyline /><p className="footer-wordmark" aria-hidden="true">PastPaperPrep</p></div>
      <div className="footer-base"><small>Independent practice platform. Exam-board names identify the relevant qualifications.</small><div className="footer-policy-links"><IntentPrefetchLink href="/terms">Terms</IntentPrefetchLink><IntentPrefetchLink href="/privacy">Privacy</IntentPrefetchLink><IntentPrefetchLink href="/refund-policy">Refunds</IntentPrefetchLink><CookieSettingsLink /><a href="mailto:hello@pastpaperprep.com">hello@pastpaperprep.com</a></div></div>
    </footer>
  );
}
