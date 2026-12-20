// A lesson page: a thin wrapper around the shared course-notes page module.
// Lean and survey lessons (low-demand options, noindex) render on their first visit and are then cached, so the build
// prerenders fewer pages; every other lesson is prerendered as usual. An unknown path still 404s (the page calls notFound).
import { courseLessonRoute } from "@/components/course-notes/pages/lesson";
import { getCourse, lessonPath } from "@/lib/course-notes/course";

const route = courseLessonRoute("ib-history");

export const dynamicParams = true;
export const generateStaticParams = () => {
  const course = getCourse("ib-history");
  const onDemand = new Set(
    (course?.items.items ?? [])
      .filter((entry) => (entry as { depth?: string }).depth === "lean" || (entry as { depth?: string }).depth === "survey")
      .map((entry) => course!.lessons.find((lesson) => lesson.item === entry.item))
      .filter((lesson) => lesson !== undefined)
      .map((lesson) => lessonPath(course!, lesson).split("/").slice(3).join("/")),
  );
  return route.generateStaticParams().filter((params) => !onDemand.has(`${params.topic}/${params.lesson}`));
};
export const generateMetadata = route.generateMetadata;
export default route.Page;
