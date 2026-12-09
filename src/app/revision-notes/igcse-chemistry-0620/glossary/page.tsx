// The glossary: a thin wrapper around the shared course-notes page module.
import { courseGlossaryRoute } from "@/components/course-notes/pages/glossary";

const route = courseGlossaryRoute("igcse-chemistry-0620");

export const dynamicParams = false;
export const generateStaticParams = route.generateStaticParams;
export const generateMetadata = route.generateMetadata;
export default route.Page;
