import { coursePaths } from "@/lib/course-notes/course";

/** Notes paths for the sitemap: only pages that ask to be indexed (lessons and topic cheat sheets are held, see course.ts). */
export const notesPaths = (): string[] => coursePaths({ indexableOnly: true });
