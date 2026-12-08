// yaml-lite: a small, safe reader for the config files in this folder.
//
// It understands only the part of YAML we need:
//   - `# comments` (whole line, or after a space at the end of a line)
//   - maps:   `key: value`, nested by indenting with spaces
//   - lists:  `- value`, and lists of maps (`- id: x` then more keys under it)
//   - values: plain text, "double quoted", 'single quoted', numbers,
//             true / false, null
//   - long text: `|` keeps line breaks, `>` joins lines into one paragraph
//             (`|-` / `>-` drop the last line break, `|+` / `>+` keep all)
//
// It refuses (throws YamlLiteError with the line number):
//   tabs used for indenting, anchors `&x`, aliases `*x`, tags `!x`,
//   the same key twice in one map, the keys __proto__ / constructor /
//   prototype, `[...]` / `{...}` inline lists and maps, and files over
//   200,000 characters.
//
// No imports, no eval, no network. It only turns text into plain data.

export type YamlValue = string | number | boolean | null | YamlValue[] | { [key: string]: YamlValue };

export const YAML_LITE_MAX_CHARS = 200_000;
const MAX_DEPTH = 64;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const PLAIN_KEY = /^[A-Za-z0-9_][A-Za-z0-9_ .-]*$/;
const NUMBER = /^[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/;

export class YamlLiteError extends Error {
  /** 1-based line number, or 0 when the problem is the whole file. */
  readonly line: number;
  constructor(line: number, message: string) {
    super(line > 0 ? `line ${line}: ${message}` : message);
    this.name = "YamlLiteError";
    this.line = line;
  }
}

type Line = {
  no: number; // 1-based line number
  raw: string; // the whole line, without the line break
  indent: number; // count of leading spaces
  text: string; // the line after the indent, trailing spaces removed
  blank: boolean; // empty, spaces only, or a whole-line comment
};

/** Parse the YAML subset described above. An empty file (or comments only) gives null. */
export function parseYamlLite(input: string): YamlValue {
  if (typeof input !== "string") throw new YamlLiteError(0, "config text is not a string");
  if (input.length > YAML_LITE_MAX_CHARS) {
    throw new YamlLiteError(0, `config file is too long (${input.length} characters, the limit is ${YAML_LITE_MAX_CHARS})`);
  }
  const source = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const lines: Line[] = source.split(/\r?\n/).map((raw, i) => {
    const no = i + 1;
    const lead = /^[ \t]*/.exec(raw)![0];
    if (lead.includes("\t")) throw new YamlLiteError(no, "a tab is used for indenting; use spaces only (2 per level)");
    const text = raw.slice(lead.length).replace(/\s+$/, "");
    return { no, raw, indent: lead.length, text, blank: text === "" || text.startsWith("#") };
  });
  const parser = new Parser(lines);
  const value = parser.parseDocument();
  return value;
}

class Parser {
  private i = 0;
  private depth = 0;
  constructor(private readonly lines: Line[]) {}

  parseDocument(): YamlValue {
    const first = this.peek();
    if (!first) return null;
    if (first.indent !== 0) throw new YamlLiteError(first.no, "the first line must not be indented");
    if (first.text === "---") throw new YamlLiteError(first.no, "`---` documents are not supported; remove the line");
    const value = this.parseNode(0);
    const rest = this.peek();
    if (rest) throw new YamlLiteError(rest.no, "unexpected indentation or text here (check the spaces at the start of the line)");
    return value;
  }

  /** Next line that is not blank or a comment, without consuming it. */
  private peek(): Line | undefined {
    while (this.i < this.lines.length && this.lines[this.i]!.blank) this.i++;
    return this.lines[this.i];
  }

  private enter(no: number): void {
    this.depth++;
    if (this.depth > MAX_DEPTH) throw new YamlLiteError(no, `nested too deeply (more than ${MAX_DEPTH} levels)`);
  }

  /** A map or a list starting at the next line, which must be indented at least minIndent. */
  private parseNode(minIndent: number): YamlValue {
    const line = this.peek();
    if (!line || line.indent < minIndent) return null;
    return isDash(line.text) ? this.parseList(line.indent) : this.parseMap(line.indent);
  }

  private parseMap(indent: number): YamlValue {
    const first = this.peek()!;
    this.enter(first.no);
    const out: { [key: string]: YamlValue } = {};
    for (;;) {
      const line = this.peek();
      if (!line || line.indent < indent) break;
      if (line.indent > indent) {
        throw new YamlLiteError(line.no, "unexpected indentation (for long text use `key: |` or `key: >` and indent the text below it)");
      }
      if (isDash(line.text)) {
        throw new YamlLiteError(line.no, "a list item `- ` is not allowed here; it must be indented under a `key:`");
      }
      const split = splitKey(line.text, line.no);
      if (!split) throw new YamlLiteError(line.no, "expected `key: value`");
      const { key, rest } = split;
      if (FORBIDDEN_KEYS.has(key)) throw new YamlLiteError(line.no, `the key "${key}" is not allowed`);
      if (Object.prototype.hasOwnProperty.call(out, key)) throw new YamlLiteError(line.no, `the key "${key}" appears twice`);
      this.i++;
      out[key] = this.parseValueAfterIndicator(rest, line, indent);
    }
    this.depth--;
    return out;
  }

  private parseList(indent: number): YamlValue {
    const first = this.peek()!;
    this.enter(first.no);
    const out: YamlValue[] = [];
    for (;;) {
      const line = this.peek();
      if (!line || line.indent < indent) break;
      if (line.indent > indent) throw new YamlLiteError(line.no, "unexpected indentation inside a list");
      if (!isDash(line.text)) break; // a `key:` at the same indent ends the list (parent map continues)
      const rest = line.text.slice(1).replace(/^ +/, "");
      const contentIndent = line.indent + (line.text.length - rest.length);
      if (rest !== "" && !rest.startsWith("#") && (isDash(rest) || splitKey(rest, line.no))) {
        // `- key: value` or `- - value`: reuse this line as the first line of a nested map/list
        this.lines[this.i] = { no: line.no, raw: line.raw, indent: contentIndent, text: rest, blank: false };
        out.push(isDash(rest) ? this.parseList(contentIndent) : this.parseMap(contentIndent));
      } else {
        this.i++;
        out.push(this.parseValueAfterIndicator(rest, line, indent));
      }
    }
    this.depth--;
    return out;
  }

  /** The value after `key:` or `- `. parentIndent is the indent of the key or dash. */
  private parseValueAfterIndicator(rest: string, line: Line, parentIndent: number): YamlValue {
    if (rest === "" || rest.startsWith("#")) {
      const next = this.peek();
      if (!next) return null;
      if (next.indent > parentIndent) return this.parseNode(parentIndent + 1);
      // YAML allows a list at the same indent as its key: `key:\n- a\n- b`
      if (next.indent === parentIndent && isDash(next.text) && !isDash(line.text)) return this.parseList(parentIndent);
      return null;
    }
    if (rest[0] === "|" || rest[0] === ">") return this.parseBlockScalar(rest, line, parentIndent);
    return parseScalar(rest, line.no);
  }

  private parseBlockScalar(header: string, line: Line, parentIndent: number): string {
    const m = /^([|>])([+-]?)(\s+#.*)?$/.exec(header);
    if (!m) throw new YamlLiteError(line.no, "after `|` or `>` only `-` or `+` is allowed (put the text on the lines below, indented)");
    const folded = m[1] === ">";
    const chomp = m[2]; // "", "-" or "+"
    // Collect raw lines: blank ones, and ones indented deeper than the key.
    const body: { no: number; raw: string }[] = [];
    let blockIndent = -1;
    while (this.i < this.lines.length) {
      const l = this.lines[this.i]!;
      const spacesOnly = l.raw.trim() === "";
      if (!spacesOnly) {
        if (l.indent <= parentIndent) break;
        if (blockIndent < 0) blockIndent = l.indent;
        if (l.indent < blockIndent && l.text.startsWith("#")) break; // a less-indented comment ends the text
        if (l.indent < blockIndent) {
          throw new YamlLiteError(l.no, "this line of long text is indented less than the first line of the text");
        }
      }
      body.push({ no: l.no, raw: l.raw });
      this.i++;
    }
    // Trailing blank lines are kept only with `+` (they are blank, so nothing else is lost).
    const content = body.map((b) => (b.raw.trim() === "" ? "" : b.raw.slice(blockIndent)));
    let trailing = 0;
    while (content.length > 0 && content[content.length - 1] === "") {
      content.pop();
      trailing++;
    }
    if (content.length === 0) return chomp === "+" ? "\n".repeat(trailing) : "";
    const text = folded ? foldLines(content) : content.join("\n");
    if (chomp === "-") return text;
    if (chomp === "+") return text + "\n" + "\n".repeat(trailing);
    return text + "\n";
  }
}

function isDash(text: string): boolean {
  return text === "-" || text.startsWith("- ");
}

/** `>` folding: single line breaks between plain lines become spaces; blank lines become line breaks;
 *  lines that start with extra spaces keep their line breaks. */
function foldLines(content: string[]): string {
  let out = "";
  let blanks = 0;
  let prev: "none" | "normal" | "more" = "none";
  for (const l of content) {
    if (l === "") {
      blanks++;
      continue;
    }
    const more = l.startsWith(" ");
    if (prev === "none") out += "\n".repeat(blanks);
    else if (prev === "normal" && !more) out += blanks === 0 ? " " : "\n".repeat(blanks);
    else out += "\n".repeat(blanks + 1);
    out += l;
    prev = more ? "more" : "normal";
    blanks = 0;
  }
  return out;
}

/** Split `key: rest`. Returns null when the text is not a key line. */
function splitKey(text: string, no: number): { key: string; rest: string } | null {
  if (text[0] === '"' || text[0] === "'") {
    const q = readQuoted(text, no);
    const after = text.slice(q.end);
    const m = /^\s*:(?:\s+(.*))?$/.exec(after);
    if (!m) return null;
    return { key: q.value, rest: (m[1] ?? "").trim() };
  }
  const m = /^([^:]*?)\s*:(?:\s+(.*))?$/.exec(text);
  if (!m) return null;
  const key = m[1]!;
  if (!PLAIN_KEY.test(key)) {
    if (/^[&*!]/.test(key)) throw new YamlLiteError(no, "anchors (&), aliases (*) and tags (!) are not allowed");
    return null;
  }
  return { key, rest: (m[2] ?? "").trim() };
}

/** Read a quoted string starting at text[0]. `end` is the index just after the closing quote. */
function readQuoted(text: string, no: number): { value: string; end: number } {
  const quote = text[0]!;
  let value = "";
  let i = 1;
  while (i < text.length) {
    const c = text[i]!;
    if (quote === "'") {
      if (c === "'") {
        if (text[i + 1] === "'") {
          value += "'";
          i += 2;
          continue;
        }
        return { value, end: i + 1 };
      }
      value += c;
      i++;
      continue;
    }
    if (c === '"') return { value, end: i + 1 };
    if (c === "\\") {
      const e = text[i + 1];
      const simple: Record<string, string> = { '"': '"', "\\": "\\", "/": "/", n: "\n", t: "\t", r: "\r", "0": "\0" };
      if (e !== undefined && Object.prototype.hasOwnProperty.call(simple, e)) {
        value += simple[e];
        i += 2;
        continue;
      }
      if (e === "u" && /^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) {
        value += String.fromCharCode(parseInt(text.slice(i + 2, i + 6), 16));
        i += 6;
        continue;
      }
      throw new YamlLiteError(no, `unknown escape "\\${e ?? ""}" in double-quoted text (write \\\\ for a backslash)`);
    }
    value += c;
    i++;
  }
  throw new YamlLiteError(no, "the closing quote is missing (quoted text must end on the same line; use | or > for long text)");
}

function parseScalar(text: string, no: number): YamlValue {
  const c = text[0]!;
  if (c === '"' || c === "'") {
    const q = readQuoted(text, no);
    const after = text.slice(q.end);
    if (after !== "" && !/^\s+#/.test(after) && after.trim() !== "") {
      throw new YamlLiteError(no, "unexpected text after the closing quote");
    }
    return q.value;
  }
  if (c === "&" || c === "*" || c === "!") throw new YamlLiteError(no, "anchors (&), aliases (*) and tags (!) are not allowed");
  if (c === "[" || c === "{") throw new YamlLiteError(no, "inline lists [..] and maps {..} are not supported; use `- ` lines or indented keys");
  if (c === "@" || c === "`" || c === "%" || c === "?") throw new YamlLiteError(no, `text cannot start with "${c}" unless it is in quotes`);
  // Strip a trailing ` # comment`.
  const hash = text.search(/\s#/);
  const plain = (hash >= 0 ? text.slice(0, hash) : text).trim();
  if (plain.includes(": ")) throw new YamlLiteError(no, 'text that contains ": " must be in quotes');
  if (plain === "true" || plain === "True" || plain === "TRUE") return true;
  if (plain === "false" || plain === "False" || plain === "FALSE") return false;
  if (plain === "null" || plain === "Null" || plain === "NULL" || plain === "~") return null;
  if (NUMBER.test(plain)) return Number(plain);
  return plain;
}
