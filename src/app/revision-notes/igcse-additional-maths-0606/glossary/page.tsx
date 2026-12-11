// The glossary: a thin wrapper around the shared course-notes page module.
import { courseGlossaryRoute } from "@/components/course-notes/pages/glossary";

const route = courseGlossaryRoute("igcse-additional-maths-0606");

export const dynamicParams = false;
export const generateStaticParams = route.generateStaticParams;
export const generateMetadata = route.generateMetadata;
export default route.Page;
