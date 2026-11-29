// What is allowed on screen. A trailer gets posted publicly, so anything that
// hints at a leak, a person's contact details or a vulnerability is held back.
const SECURITY = /\b(secrets?|passwords?|passwd|passphrase|credentials?|creds|tokens?|api[ _-]?keys?|private[ _-]?keys?|access[ _-]?keys?|service[ _-]?account|\.?env[ _-]?(file|var|vars|variables)?s?|vuln\w*|cve-?\d*|exploit\w*|xss|csrf|ssrf|sqli|rce|injection|backdoor|security|bypass|auth[a-z]* (hole|bug|issue|error)|leak(s|ed|ing)?|expos(ed|ing))\b|(^|[\s/])\.env\b/i;
const BENIGN = /\bmemory[ -]leaks?\b|\bdependency injection\b/gi;
// A real email has a lettered top-level domain; send@1.2.0 is a package version.
const PERSONAL = /[\w.+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}\b|\b\d{1,3}(\.\d{1,3}){3}\b|https?:\/\/\S+|(?<![\w.-])\+\d[\d ()-]{8,}\d\b/i;
const SECRETISH = /\b(?=[A-Za-z0-9+/_-]*\d)(?=[A-Za-z0-9+/_-]*[A-Za-z])[A-Za-z0-9+/_-]{24,}={0,2}\b|\b(sk|pk|ghp|gho|xox[abp]|AKIA)[-_A-Za-z0-9]{8,}/;
const PROFANE = /\b(f+u+c+k\w*|sh[i1]t\w*|b[i1]tch\w*|c[u]nt\w*|bastard\w*|assholes?|dick\w*|retard\w*|fag\w*|n[i1]gg\w*|whore\w*|slut\w*)\b/i;

export function holdBackReason(subject) {
  const s = subject.replace(BENIGN, ' ');
  if (SECRETISH.test(s) || SECURITY.test(s)) return 'security';
  if (PERSONAL.test(s)) return 'personal';
  if (PROFANE.test(s)) return 'profanity';
  return null;
}

// Control characters and bidi overrides can disguise text; emoji have no glyph
// in the bundled fonts.
export function cleanText(s) {
  return String(s)
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁩﻿]/g, ' ')
    .replace(/[\p{Extended_Pictographic}️\u{1f1e6}-\u{1f1ff}\u{1f3fb}-\u{1f3ff}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const BOT = /\[bot\]|\bbots?\b|dependabot|renovate|github[- ]actions?|auto[- ]?commit|semantic-release|greenkeeper|snyk|codecov|allcontributors|pre-commit-ci|mergify|weblate|crowdin|transifex|^(server|root|ubuntu|ec2-user|admin|administrator|user|unknown|deploy(er)?|ci|build|builder|jenkins|your name|runner|www-data)$/i;
// Claude, Devin, Jules and Gemini are also people's names. A first name alone never
// makes someone a machine: it takes a full product name or the tool's own address.
const AI_NAME = /^(claude (code|opus|sonnet|haiku|fable)\b.*|codex|chatgpt|(github )?copilot( swe agent| coding agent)?|copilot-swe-agent|cursor ?agent|devin ai( integration)?|devin-ai-integration|gemini (cli|code assist).*|google-labs-jules|aider \(.*\)|windsurf)$/i;
const AI_MAIL = /^(noreply@anthropic\.com|cursoragent@cursor\.com|.*(copilot|devin-ai-integration|google-labs-jules|gemini-code-assist).*@users\.noreply\.github\.com|(noreply|codex)@openai\.com)$/i;
const BRANDS = [['claude', 'Claude'], ['codex', 'Codex'], ['chatgpt', 'ChatGPT'], ['copilot', 'Copilot'], ['cursor', 'Cursor'], ['devin', 'Devin AI'], ['gemini', 'Gemini'], ['jules', 'Google Jules'], ['aider', 'Aider'], ['windsurf', 'Windsurf']];
export const aiBrand = (name) => (BRANDS.find(([k]) => name.toLowerCase().includes(k)) || [0, name])[1];
export function roleOf(name, email = '') {
  if (AI_NAME.test(name.trim().replace(/\[bot\]$/, '')) || AI_MAIL.test(email)) return 'ai';
  if (BOT.test(name) || /\[bot\]@/.test(email)) return 'bot';
  return 'human';
}

// Names are shown on screen, so a name that is really an address is cut down.
export function displayName(name) {
  const n = cleanText(name).replace(/^[\w.-]+\\(?=\S)/, ''); // DOMAIN\login
  return /@/.test(n) ? n.split('@')[0] : n;
}

const GENERATED = /(^|\/)(node_modules|vendor|third_party|dist|build|out|target|coverage|\.next|\.astro|__pycache__|generated|__generated__|fixtures|testdata|snapshots|__snapshots__|migrations|[\w.-]*-out)\/|(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|poetry\.lock|uv\.lock|Cargo\.lock|go\.sum|composer\.lock|Gemfile\.lock)$|\.min\.|\.bundle\.|\.(pb|gen|generated)\./i;
const CODE = /\.(c|h|cc|cpp|cxx|hpp|cs|java|kt|kts|scala|swift|m|mm|go|rs|zig|py|pyx|rb|php|pl|lua|r|jl|ex|exs|erl|hs|ml|mli|clj|cljs|fs|dart|js|jsx|mjs|cjs|ts|tsx|mts|vue|svelte|astro|css|scss|sass|less|html|sql|sh|bash|zsh|fish|ps1|vim|el|nix|tf|proto|graphql|sol|v|sv|vhd|asm|s|glsl|wgsl)$/i;
// Dot-folders (.agents, .claude, .idea...) hold installed tooling, and one file
// arriving with thousands of lines is almost always vendored or generated.
const DOT_DIR = /(^|\/)\.[^/]+\//;
const PASTED = 4000;
export const isProjectFile = (file) => !GENERATED.test(file) && !DOT_DIR.test(file);
export const isProjectCode = (file, added = 0) => CODE.test(file) && !GENERATED.test(file) && !DOT_DIR.test(file) && added < PASTED;
