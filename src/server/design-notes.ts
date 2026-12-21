import { normalize } from "./catalog";

// get_tweak_guide: the parts of an item's DESIGN.md that matter for one
// change. A DESIGN.md is split on its `##` headings; the rule lists (Do,
// Don't, and the Visual / Interface design summaries) always come back,
// because they're what a change must not break; the other sections are
// ranked by how well they match the change, with a few everyday words
// mapped onto the headings DESIGN.md files use.

export interface Section {
  body: string;
  heading: string;
}

export const splitSections = (markdown: string) => {
  const sections: Section[] = [];
  let intro = "";
  let current: Section | null = null;
  for (const line of markdown.split("\n")) {
    const heading = line.match(/^##\s+(.+?)\s*$/);
    if (heading) {
      if (current) {
        sections.push(current);
      }
      current = { body: "", heading: heading[1] };
    } else if (current) {
      current.body += `${line}\n`;
    } else if (!line.startsWith("# ")) {
      intro += `${line}\n`;
    }
  }
  if (current) {
    sections.push(current);
  }
  return {
    intro: intro.trim(),
    sections: sections.map((section) => ({
      ...section,
      body: section.body.trim(),
    })),
  };
};

const RULE_HEADINGS = /^(do|don't|dont|visual design|interface design)$/i;

// Everyday words → words DESIGN.md headings and text use.
const SYNONYMS: Record<string, string[]> = {
  a11y: ["accessibility", "keyboard", "screen"],
  accessible: ["accessibility", "keyboard", "screen"],
  animation: ["motion", "storyboard", "spring", "easing", "duration"],
  bigger: ["size", "layout", "spacing"],
  colors: ["colour", "color", "theme", "palette"],
  colours: ["colour", "color", "theme", "palette"],
  copy: ["content", "text", "props"],
  dark: ["colour", "color", "theme", "dark"],
  font: ["type", "typography", "font"],
  grid: ["layout", "columns"],
  light: ["colour", "color", "theme"],
  list: ["layout", "content"],
  mobile: ["layout", "breakpoint", "phone", "responsive", "size"],
  responsive: ["layout", "breakpoint", "phone", "size"],
  smaller: ["size", "layout", "spacing"],
  speed: ["motion", "duration", "timing"],
  text: ["content", "type", "typography", "copy"],
  theme: ["colour", "color", "theme"],
};

const words = (text: string) =>
  normalize(text)
    .split(" ")
    .filter((word) => word.length > 2);

export const tweakGuide = (markdown: string, change: string, limit = 4) => {
  const { intro, sections } = splitSections(markdown);
  const asked = words(change);
  const expanded = [
    ...new Set(asked.flatMap((word) => [word, ...(SYNONYMS[word] ?? [])])),
  ];

  const rules = sections.filter((section) =>
    RULE_HEADINGS.test(section.heading)
  );
  const ranked = sections
    .filter((section) => !RULE_HEADINGS.test(section.heading))
    .map((section) => {
      const heading = words(section.heading);
      const body = words(section.body);
      let score = 0;
      for (const word of expanded) {
        if (heading.some((h) => h.startsWith(word) || word.startsWith(h))) {
          score += 5;
        }
        score += Math.min(body.filter((b) => b.startsWith(word)).length, 5);
      }
      return { score, section };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ section }) => section);

  return {
    allHeadings: sections.map((section) => section.heading),
    intro,
    relevant: ranked,
    rules,
  };
};
