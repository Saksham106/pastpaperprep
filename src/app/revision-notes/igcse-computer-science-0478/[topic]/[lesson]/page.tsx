// A lesson page: a thin wrapper around the shared course-notes page module.
import { courseLessonRoute } from "@/components/course-notes/pages/lesson";

const route = courseLessonRoute("igcse-computer-science-0478");

export const dynamicParams = false;
export const generateStaticParams = route.generateStaticParams;
export const generateMetadata = route.generateMetadata;
export default route.Page;
