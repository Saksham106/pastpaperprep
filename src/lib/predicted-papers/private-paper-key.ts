/** Paid predicted papers: bundled JSON in the private R2 bucket at this key (shared by the site and the upload script). */
export const privatePaperKey = (subject: string, slug: string) => `predicted-papers/${subject}/${slug}.json`;
