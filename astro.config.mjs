import { defineConfig } from "astro/config";

// These sections used to be separate pages; keep their old URLs working.
const sections = ["education", "skills", "milestones", "publications", "personal-projects", "contact"];

export default defineConfig({
  site: "https://marcus-forte.github.io",
  outDir: "dist",
  redirects: Object.fromEntries(sections.map((id) => [`/${id}`, `/#${id}`])),
});
