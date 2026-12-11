export interface Education {
  period: string;
  institution: string;
  degree: string;
  course: string;
}

export interface Publication {
  category: "Journal article" | "Conference paper";
  authors: string;
  title: string;
  venue: string;
  year: number;
  details?: string;
}

export interface Repository {
  name: string;
  url: string;
  description?: string;
}

export interface Project<TSkillId extends string = string> {
  id: string;
  company?: string;
  logo?: string;
  title: string;
  period?: string;
  role?: string;
  description: string;
  /** Side track next to the main job: shown as a compact card on the home page. */
  secondary?: boolean;
  /** One-line summary for the compact card; falls back to the role. */
  summary?: string;
  responsabilities?: string[];
  repositories?: Repository[];
  skills: TSkillId[];
  images?: string[];
  gifUrl?: string;
  videoEmbedUrl?: string;
  gif?: string;
}

export interface ProjectDemo {
  url: string;
  label: string;
  description?: string;
}

export interface PersonalProject<TSkillId extends string = string> extends Project<TSkillId> {
  demo?: ProjectDemo;
}

export type ProficiencyLevel = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export type SkillKind = "Design" | "Technology" | "People" | "Technique";

export interface Language {
  name: string;
  level: ProficiencyLevel;
}

export interface Skill {
  id: string;
  name: string;
  level: ProficiencyLevel;
  kind: SkillKind;
}
export type Milestone = string;

export interface CurriculumVitae<TSkillId extends string = string> {
  name: string;
  about: string;
  skillsSummary: string;
  educations: Education[];
  publications: Publication[];
  projects: Project<TSkillId>[];
  personalProjects: PersonalProject<TSkillId>[];
  languages: Language[];
  skills: readonly Skill[];
  qualifications: string[];
  milestones: Milestone[];
}
