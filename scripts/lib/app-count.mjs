// Finds app counts in the instruction files that do not match the registry (#1817). A count written in prose goes stale with
// every new app, so the files point to sync.config.json and docs/projects.md; a count that is still there must be right.

/** The files an agent reads as instructions, besides everything in .claude/rules/. */
export const INSTRUCTION_FILES = ['AGENTS.md', 'CLAUDE.md', 'README.md'];

const WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const COUNT = new RegExp(`\\b(\\d+|${WORDS.join('|')})\\s+(?:other\\s+|web\\s+)?apps\\b`, 'gi');

/** @param {Record<string, string>} files file name to text  @param {number} apps active apps in the registry */
export function appCountErrors(files, apps) {
  const errors = [];
  for (const [file, text] of Object.entries(files)) {
    text.split(/\r?\n/).forEach((line, index) => {
      for (const [phrase, count] of line.matchAll(COUNT)) {
        const n = WORDS.indexOf(count.toLowerCase()) + 1 || Number(count);
        if (n !== apps) errors.push(`${file}:${index + 1}: "${phrase}", but the registry has ${apps} active apps. Leave the count out and link to docs/projects.md`);
      }
    });
  }
  return errors;
}
