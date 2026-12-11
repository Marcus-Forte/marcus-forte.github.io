const dataNode = document.getElementById("pdf-cv-data");
const rawData = dataNode?.getAttribute("data-json") ?? "";
const parsedData = rawData ? JSON.parse(decodeURIComponent(rawData)) : {};
const cvData = parsedData.cv ?? {};
const skillKindsData: string[] = parsedData.skillKinds ?? [];
const photoUrl: string = parsedData.photoUrl ?? "";

const PHOTO_SIZE_PT = 80;
const PHOTO_SIZE_PX = 320;

// pdfmake cannot clip images, so the photo is cropped to a circle on a canvas and embedded as a PNG data URL.
// Returns null on any failure so the PDF is still exported without the photo.
const loadCircularPhoto = async (url: string): Promise<string | null> => {
  if (!url) return null;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const bitmap = await createImageBitmap(await response.blob());

    const canvas = document.createElement("canvas");
    canvas.width = PHOTO_SIZE_PX;
    canvas.height = PHOTO_SIZE_PX;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("2D canvas context unavailable");

    // Centre-crop to a square, then clip to a circle.
    const side = Math.min(bitmap.width, bitmap.height);
    context.beginPath();
    context.arc(PHOTO_SIZE_PX / 2, PHOTO_SIZE_PX / 2, PHOTO_SIZE_PX / 2, 0, Math.PI * 2);
    context.clip();
    context.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      PHOTO_SIZE_PX,
      PHOTO_SIZE_PX,
    );
    bitmap.close();

    return canvas.toDataURL("image/png");
  } catch (error) {
    console.warn("Could not load profile photo for PDF; exporting without it", error);
    return null;
  }
};

export type PdfTheme = "dark" | "light";

interface Palette {
  background?: string;
  text: string;
  heading: string;
  accent: string;
  company: string;
  muted: string;
  rule: string;
}

const PALETTES: Record<PdfTheme, Palette> = {
  dark: {
    background: "#0d1117",
    text: "#c9d1d9",
    heading: "#f0f6fc",
    accent: "#58a6ff",
    company: "#6ca4dc",
    muted: "#8b949e",
    rule: "#30363d",
  },
  light: {
    text: "#24292f",
    heading: "#0d1117",
    accent: "#0969da",
    company: "#1f5aa6",
    muted: "#57606a",
    rule: "#d0d7de",
  },
};

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const PAGE_MARGINS: [number, number, number, number] = [40, 40, 40, 48];
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGINS[0] - PAGE_MARGINS[2];

const HEADLINE = "Software Architect · Eindhoven, Netherlands";
const CONTACTS = [
  { label: "davi2812@hotmail.com", url: "mailto:davi2812@hotmail.com" },
  { label: "github.com/Marcus-Forte", url: "https://github.com/Marcus-Forte" },
  { label: "linkedin.com/in/marcus-forte-4b500a118", url: "https://www.linkedin.com/in/marcus-forte-4b500a118" },
  { label: "youtube.com/@practicalsoftwaremarcus", url: "https://www.youtube.com/@practicalsoftwaremarcus" },
];

const normalizeLineBreaks = (value: string) => value.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

// The bundled Roboto font has no arrow glyphs, so they are replaced before rendering.
const textToPdfText = (value: unknown) =>
  normalizeLineBreaks(String(value ?? ""))
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/→/g, "»")
    .trim();

const htmlToPlainText = (value: unknown) => textToPdfText(value ?? "");

// "MM/YYYY - ..." -> sortable month index; unknown periods sort last.
const periodStart = (period: unknown) => {
  const match = /^(\d{1,2})\/(\d{4})/.exec(String(period ?? "").trim());
  return match ? Number(match[2]) * 12 + Number(match[1]) - 1 : -Infinity;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyProject = any;

const newestFirst = (projects: AnyProject[]) =>
  projects
    .map((project, index) => ({ project, index }))
    .sort((a, b) => periodStart(b.project.period) - periodStart(a.project.period) || a.index - b.index)
    .map(({ project }) => project);

// Heading levels for pageBreakBefore. pdfmake checks each node once, top to bottom, so a section title
// needs a stricter limit than the block header after it, or the header moves and leaves the title behind.
const SECTION = 1;
const BLOCK = 2;
const SUBTITLE = 3;
const BREAK_BELOW: Record<number, number> = { [SECTION]: 0.74, [BLOCK]: 0.82, [SUBTITLE]: 0.9 };

const sectionTitle = (text: string, palette: Palette) => ({
  stack: [
    { text, style: "sectionTitle" },
    {
      canvas: [{ type: "line", x1: 0, y1: 0, x2: CONTENT_WIDTH, y2: 0, lineWidth: 0.75, lineColor: palette.rule }],
    },
  ],
  margin: [0, 18, 0, 10],
  headlineLevel: SECTION,
});

const subTitle = (text: string) => ({ text, style: "subTitle", headlineLevel: SUBTITLE });

interface BlockOptions {
  compact?: boolean;
  responsabilitiesTitle?: string;
}

// Role first (as on the site), then "Project · Company", the period on the right.
const buildProjectBlock = (
  project: AnyProject,
  skillsById: Map<string, string>,
  palette: Palette,
  { compact = false, responsabilitiesTitle = "Responsibilities" }: BlockOptions = {},
) => {
  const heading = project.role ?? project.title;
  // Skills sit in the header so they never end up alone at the top of the next page.
  const skillNames = (project.skills ?? []).map((skillId: string) => skillsById.get(skillId) ?? skillId);
  const subline = [project.role ? project.title : null, project.company].filter(Boolean).join("  ·  ");

  const header = {
    stack: [
      {
        columns: [
          { text: textToPdfText(heading), style: "blockTitle", width: "*" },
          project.period
            ? { text: String(project.period), style: "period", width: "auto", margin: [10, 2, 0, 0] }
            : { text: "", width: "auto" },
        ],
      },
      ...(subline ? [{ text: textToPdfText(subline), color: palette.company, fontSize: 9.5, margin: [0, 1, 0, 0] }] : []),
      ...(skillNames.length > 0
        ? [{ text: skillNames.join("  •  "), color: palette.muted, fontSize: 8, margin: [0, 3, 0, 0] }]
        : []),
    ],
    margin: [0, 0, 0, 5],
    unbreakable: true,
    headlineLevel: BLOCK,
  };

  const lines: unknown[] = [header];
  const body = compact ? (project.summary ?? project.description) : project.description;
  lines.push({ text: htmlToPlainText(body), margin: [0, 0, 0, 5] });

  if (!compact && (project.responsabilities?.length ?? 0) > 0) {
    lines.push(subTitle(responsabilitiesTitle));
    lines.push({
      ul: project.responsabilities.map((item: unknown) => htmlToPlainText(item)),
      markerColor: palette.accent,
      margin: [0, 0, 0, 5],
    });
  }

  if (!compact && project.demo) {
    lines.push(subTitle("Live demo"));
    lines.push({
      text: [
        { text: String(project.demo.label), link: String(project.demo.url), color: palette.accent },
        { text: `  ${String(project.demo.url)}`, color: palette.muted },
      ],
      margin: [0, 0, 0, 5],
    });
  }

  if (!compact && (project.repositories?.length ?? 0) > 0) {
    lines.push(subTitle("Repositories"));
    lines.push({
      ul: project.repositories.map((repo: AnyProject) => ({
        text: [
          { text: String(repo.name), link: String(repo.url), color: palette.accent },
          { text: `  ${String(repo.url)}`, color: palette.muted },
        ],
      })),
      markerColor: palette.accent,
      margin: [0, 0, 0, 5],
    });
  }

  return { stack: lines, margin: [0, 0, 0, 16] };
};

const buildHeader = (photoDataUrl: string | null, palette: Palette) => {
  // Two contacts per line, so the line never wraps mid-list.
  const contactLine = (contacts: typeof CONTACTS) => ({
    text: contacts.flatMap((contact, index) => [
      ...(index > 0 ? [{ text: "   ·   ", color: palette.muted }] : []),
      { text: contact.label, link: contact.url, color: palette.text },
    ]),
  });

  const identity = {
    stack: [
      { text: "Marcus Forte", color: palette.heading, bold: true, fontSize: 26, lineHeight: 1.1 },
      { text: HEADLINE, color: palette.accent, fontSize: 11.5, margin: [0, 4, 0, 8] },
      { stack: [contactLine(CONTACTS.slice(0, 2)), contactLine(CONTACTS.slice(2))], fontSize: 8.5 },
    ],
    margin: [photoDataUrl ? 18 : 0, photoDataUrl ? 10 : 0, 0, 0],
  };

  return {
    stack: [
      photoDataUrl
        ? { columns: [{ image: photoDataUrl, width: PHOTO_SIZE_PT, height: PHOTO_SIZE_PT }, identity], columnGap: 0 }
        : identity,
    ],
    margin: [0, 0, 0, 4],
  };
};

export const generateAndDownloadPdf = async (btnToUpdate?: HTMLButtonElement | null, theme: PdfTheme = "dark") => {
  const originalLabel = btnToUpdate?.textContent ?? "Export";
  if (btnToUpdate) {
    btnToUpdate.disabled = true;
    btnToUpdate.textContent = "Generating PDF...";
  }

  try {
    const [pdfMakeModule, pdfFontsModule] = await Promise.all([
      import("pdfmake/build/pdfmake"),
      import("pdfmake/build/vfs_fonts"),
    ]);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const pdfMake = (pdfMakeModule as any).default ?? pdfMakeModule;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fontVfs = (pdfFontsModule as any)?.default ?? (pdfFontsModule as any)?.["module.exports"] ?? pdfFontsModule;

    if (!fontVfs) {
      throw new Error("Could not resolve pdfmake virtual font data (vfs)");
    }

    pdfMake.addVirtualFileSystem(fontVfs);

    const palette = PALETTES[theme];
    const skillsById = new Map<string, string>(
      (cvData.skills ?? []).map((skill: { id: string; name: string }) => [skill.id, skill.name]),
    );
    const allProjects: AnyProject[] = cvData.projects ?? [];
    const mainProjects = newestFirst(allProjects.filter((project) => !project.secondary));
    const sideQuests = newestFirst(allProjects.filter((project) => project.secondary));

    const photoDataUrl = await loadCircularPhoto(photoUrl);

    const documentDefinition = {
      pageSize: "A4",
      pageMargins: PAGE_MARGINS,
      info: { title: "Marcus Forte - Curriculum Vitae", author: "Marcus Forte" },
      background: palette.background
        ? () => ({ canvas: [{ type: "rect", x: 0, y: 0, w: PAGE_WIDTH, h: PAGE_HEIGHT, color: palette.background }] })
        : undefined,
      footer: (currentPage: number, pageCount: number) => ({
        columns: [
          { text: "Marcus Forte · Curriculum Vitae" },
          { text: `${currentPage} / ${pageCount}`, alignment: "right" },
        ],
        color: palette.muted,
        fontSize: 8,
        margin: [PAGE_MARGINS[0], 18, PAGE_MARGINS[2], 0],
      }),
      // Keep headings with what follows: move a heading that starts too close to the page bottom.
      pageBreakBefore: (node: { headlineLevel?: number; startPosition: { verticalRatio: number } }) =>
        node.headlineLevel !== undefined && node.startPosition.verticalRatio > BREAK_BELOW[node.headlineLevel],
      defaultStyle: { color: palette.text, fontSize: 9.5, lineHeight: 1.35 },
      styles: {
        sectionTitle: { color: palette.accent, bold: true, fontSize: 13, margin: [0, 0, 0, 4] },
        blockTitle: { color: palette.heading, bold: true, fontSize: 11.5 },
        subTitle: { color: palette.heading, bold: true, fontSize: 9.5, margin: [0, 4, 0, 3] },
        period: { color: palette.accent, bold: true, fontSize: 8.5 },
      },
      content: [
        buildHeader(photoDataUrl, palette),

        sectionTitle("About", palette),
        { text: htmlToPlainText(cvData.about) },

        sectionTitle("Professional Experience", palette),
        ...mainProjects.map((project) => buildProjectBlock(project, skillsById, palette)),

        ...(sideQuests.length > 0
          ? [
              sectionTitle("Side Quests", palette),
              ...sideQuests.map((project) => buildProjectBlock(project, skillsById, palette, { compact: true })),
            ]
          : []),

        sectionTitle("Personal Projects", palette),
        ...(cvData.personalProjects ?? []).map((project: AnyProject) =>
          buildProjectBlock(project, skillsById, palette, { responsabilitiesTitle: "What's so cool about it" }),
        ),

        sectionTitle("Education", palette),
        ...(cvData.educations ?? []).map(
          (education: { period: string; degree: string; institution: string; course: string }) => ({
            stack: [
              {
                columns: [
                  { text: education.degree, style: "blockTitle", width: "*" },
                  { text: education.period, style: "period", width: "auto", margin: [10, 2, 0, 0] },
                ],
              },
              { text: education.institution, color: palette.company, fontSize: 9.5, margin: [0, 1, 0, 3] },
              { text: education.course },
            ],
            margin: [0, 0, 0, 12],
            unbreakable: true,
            headlineLevel: BLOCK,
          }),
        ),
        subTitle("Courses & Trainings"),
        { ul: cvData.qualifications ?? [], markerColor: palette.accent },

        sectionTitle("Skills", palette),
        ...skillKindsData.map((kind) => ({
          stack: [
            subTitle(kind),
            {
              text: (cvData.skills ?? [])
                .filter((skill: { kind: string }) => skill.kind === kind)
                .map((skill: { name: string; level: number }) => `${skill.name} (${skill.level}/10)`)
                .join("  •  "),
            },
          ],
          margin: [0, 0, 0, 6],
        })),

        sectionTitle("Languages", palette),
        {
          text: (cvData.languages ?? [])
            .map((language: { name: string; level: number }) => `${language.name} ${language.level}/10`)
            .join("  •  "),
        },

        sectionTitle("Publications", palette),
        ...(["Journal article", "Conference paper"] as const).flatMap((category) => {
          const publications = (cvData.publications ?? []).filter(
            (publication: { category: string }) => publication.category === category,
          );

          return [
            subTitle(category === "Journal article" ? "Journal Articles" : "Conference Papers"),
            ...publications.map(
              (publication: { authors: string; title: string; venue: string; year: number; details?: string }) => ({
                stack: [
                  {
                    text: [
                      { text: `${publication.authors.trim().replace(/\.+$/, "")}. ` },
                      { text: publication.title, bold: true, color: palette.heading },
                    ],
                  },
                  {
                    text: [publication.venue, publication.year, publication.details].filter(Boolean).join(", "),
                    color: palette.muted,
                  },
                ],
                margin: [0, 0, 0, 8],
                unbreakable: true,
              }),
            ),
          ];
        }),

        sectionTitle("Additional Milestones", palette),
        { ul: cvData.milestones ?? [], markerColor: palette.accent },
      ],
    };

    pdfMake.createPdf(documentDefinition).download(theme === "light" ? "Marcus-Forte-CV-light.pdf" : "Marcus-Forte-CV.pdf");
  } catch (error) {
    console.error("PDF export failed", error);
    alert("Could not generate PDF. Please try again.");
  } finally {
    if (btnToUpdate) {
      btnToUpdate.disabled = false;
      btnToUpdate.textContent = originalLabel;
    }
  }
};

const isTheme = (value: unknown): value is PdfTheme => value === "dark" || value === "light";

// "Export PDF" opens a small dialog to pick the theme; its buttons close it with "dark" or "light".
const exportDialog = document.querySelector<HTMLDialogElement>("[data-export-dialog]");
let exportTrigger: HTMLButtonElement | null = null;

document.querySelectorAll("[data-export-pdf]").forEach((exportButton) => {
  if (!(exportButton instanceof HTMLButtonElement)) return;

  exportButton.addEventListener("click", () => {
    exportTrigger = exportButton;
    if (exportDialog) {
      exportDialog.returnValue = "";
      exportDialog.showModal();
    } else {
      generateAndDownloadPdf(exportButton);
    }
  });
});

exportDialog?.addEventListener("click", (event) => {
  // A click on the backdrop lands on the dialog itself.
  if (event.target === exportDialog) exportDialog.close("cancel");
});

exportDialog?.addEventListener("close", () => {
  const theme = exportDialog.returnValue;
  if (isTheme(theme)) generateAndDownloadPdf(exportTrigger, theme);
});

// ?export (dark), ?export=light or ?export&theme=light triggers a download on load.
const urlParams = new URLSearchParams(window.location.search);
if (urlParams.has("export") || urlParams.get("pdf") === "true" || urlParams.get("download") === "pdf") {
  const firstButton = document.querySelector("[data-export-pdf]");
  const buttonEl = firstButton instanceof HTMLButtonElement ? firstButton : null;
  const requestedTheme = urlParams.get("theme") ?? urlParams.get("export");

  // Clean up URL parameters so it doesn't re-trigger on manual page refresh
  const cleanUrl = new URL(window.location.href);
  ["export", "pdf", "download", "theme"].forEach((param) => cleanUrl.searchParams.delete(param));
  window.history.replaceState({}, "", cleanUrl.toString());

  generateAndDownloadPdf(buttonEl, isTheme(requestedTheme) ? requestedTheme : "dark");
}
