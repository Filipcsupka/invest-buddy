type Section = { id: string; top: number };

const lowest = (sections: readonly Section[]) => sections.reduce((last, section) => (section.top > last.top ? section : last)).id;

export function currentSection(sections: readonly Section[], line: number, end?: { target: string; height: number }): string | undefined {
  if (!sections.length) return undefined;
  if (end) return sections.find(({ id, top }) => id === end.target && top >= 0 && top < end.height)?.id ?? lowest(sections);
  const passed = sections.filter((section) => section.top <= line);
  return passed.length ? lowest(passed) : sections[0].id;
}
