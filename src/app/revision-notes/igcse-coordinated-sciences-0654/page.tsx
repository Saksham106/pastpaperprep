// Own static route tree: a static segment beats [subject], and keeps the course CSS off the other revision-notes pages.
// The course home: a thin wrapper around the shared course-notes page module.
import { courseHomeRoute } from "@/components/course-notes/pages/home";

const route = courseHomeRoute("igcse-coordinated-sciences-0654");

export const dynamicParams = false;
export const generateStaticParams = route.generateStaticParams;
export const generateMetadata = route.generateMetadata;
export default route.Page;
