// What jpFun's problems mean, in Canon's words (0.21.0). jpFun writes its messages in Chinese; each has a stable code
// and, from jpFun 0.8.0, its details as params (asked for upstream: madderscientist/jpFun issue 4; the codes here are
// those of jpFun 2.0.0, pinned from Canon 0.25.1). For the codes
// someone typing a hymn meets, this gives an English sentence (translated like any other: t() on screen) with jpFun's
// details in it. Other codes keep jpFun's own message. Used by the song editor; English for AI assistants.

/** English templates by jpFun code; {fn} a function's name, {arg} an argument, {value} what was written, {other} what jpFun used instead, {beats}/{meter} a bar, {label} a name after a bare @. */
export const JIANPU_HINTS: Record<string, string> = {
  E_MISSING_REQUIRED_ARG: '@{fn} is missing a value it needs ({arg}). For example: @meter(4, 4), @1(G4).',
  E_POSARG_AFTER_KWARG: 'In @{fn}, put the plain values before the named ones.',
  E_EMPTY_CONTENT: '@{fn} has nothing inside it.',
  E_UNKNOWN_FUNCTION: 'There is no @{fn}: check the spelling (for example @meter, @1, @br()).',
  W_UNKNOWN_FUNCTION: 'There is no @{fn}: check the spelling (for example @meter, @1, @br()).',
  E_UNTERMINATED_CALL: '@{fn}( is not closed: add the ).',
  W_UNMATCHED_BRACE: 'A { has no closing }.',
  W_TOO_MANY_POS_ARGS: '@{fn} was given too many values.',
  W_UNKNOWN_ARG: '@{fn} has no value named “{arg}”: it is ignored.',
  E_EXPR_SYNTAX: '“{value}” can’t be read here. Write a number or a note name; words go in quotation marks.',
  E_VALUE_TYPE: '{value} is not the kind of value needed here (a number, for example).',
  E_UNDEFINED_NAME: 'There is no @{value} to read here.',
  E_INVALID_LENGTH: '“{value}” is not a size. Write a number, or a number with em or px (1.5em, 30px).',
  W_LABEL_WITHOUT_TARGET: '“@{label}” does nothing here. A function needs its parentheses: @br(), not @br.',
  E_KEY_TONALITY: 'The key “{value}” can’t be read. Write a note name and an octave, e.g. @1(G4) or @1(Eb4).',
  W_KEY_TONALITY: 'The key “{value}” isn’t a key Canon can read as written, so {other} is used. Write a note name and an octave, e.g. @1(G4) or @1(Eb4).',
  W_METER_INVALID: 'The time signature can’t be read, so 4/4 is used. Write it as @meter(3, 4).',
  W_METER_MISMATCH: 'This bar has {beats} beats, but the time signature is {meter}.',
  E_WRONG_NOTE_NAME: 'A note can’t be read. Notes are 1 to 7, 0 is a rest; a comma after a note is an octave lower, an apostrophe an octave higher.',
  E_LYRICS_WITHOUT_VOICE_NOTES: 'An L: line has to come right after the notes it goes with (the N: line).',
  W_VOICES_TEXT_BETWEEN: 'There is something between two lines of notes. Put a melody that runs over several lines inside N: { … }.',
  W_EMPTY_LYRIC: 'A line of words is empty.',
  E_BREAK_INSIDE_EVENT: 'A line break cuts through a note that is still sounding. Move the @br() to a bar line.',
  E_PAGE_OVERFLOW: 'A line is too tall for the page.',
  // parentheses are a slur or tie from jpFun 2.0.0 (Canon 0.25.1)
  W_TIE_UNCLOSED: 'This ( has no closing ). Parentheses draw a slur or a tie over the notes inside: (1 2).',
  W_TIE_UNMATCHED_CLOSE: 'This ) has no ( before it. Parentheses draw a slur or a tie over the notes inside: (1 2).',
  W_TIE_SINGLE_ENDPOINT: 'There is one note inside these parentheses: a slur or a tie needs two or more, as in (1 2). For an octave lower write a comma after the note (5,), for an octave higher an apostrophe (5\').',
  W_TIE_EMPTY: 'There is no note inside these parentheses.',
  W_DIV_NO_TARGET: 'This / has no note just before it. Inside a slur, write it with its note: (1/ 2/).',
  // Canon's own (shared/jianpu-prep.ts; C_BUG: jpFun failed without a problem of its own to show)
  C_BUG: 'jpFun could not read this (a fault in jpFun itself).',
  C_BR_NUMBER: 'In @br({value}), the number is the space above the next line, not a count of lines, so the lines run into each other. Write @br() for a new line (twice for an empty line between).',
  C_NUMBER_TOO_LARGE: '{value} is far larger than a melody needs (at most {max}).',
  C_TOO_MANY_BARS: 'This has {value} bars: a melody here can have up to {max}.',
  C_TOO_MANY_HELD: 'This has {value} held beats (-): a melody here can have up to {max}.',
  C_TOO_DEEP: 'Brackets go more than {max} deep.',
  C_TOO_MANY_LINES: 'This would be drawn on {value} lines: a melody here can have up to {max}.',
  C_AUTO_BREAKS: 'No @br() yet, so Canon starts a new line every {bars} bars. Add @br() where the hymnal starts a new line to place them yourself.',
  C_WORDS_LEFT_OVER: 'This line of words has {count} more than there are notes for, from “{first}”: they are not shown.',
  C_WORDS_UNDER_REST: 'In this line of words, “{first}” is under a rest ({count} in all). A rest takes a word, like a note: write {} for each rest, so the words stay with their notes.',
  C_WORDS_UNDER_HELD: 'In this line of words, “{first}” is under a held beat ({count} in all). A held beat (-) takes a word, like a note: write {} for each one, so the words stay with their notes.',
  C_TOO_SLOW: 'This melody takes too long to draw. Look for a very large number or a very long line.',
};

/** jpFun's params under the names Canon's sentences use. */
export function jpFunVars(params: Record<string, string> | undefined): Record<string, string> {
  const p = params ?? {};
  return {
    fn: p.fn ?? '',
    // which value: jpFun says it in Chinese — 第 2 个参数（den）, 第 1 个参数, 参数 "name" — Canon takes the name, or the place
    arg: /（(.+?)）/.exec(p.arg ?? '')?.[1] ?? /"(.+?)"/.exec(p.arg ?? '')?.[1] ?? /\d+/.exec(p.arg ?? '')?.[0] ?? p.arg ?? '',
    // W_KEY_TONALITY: what was written (input) and the key used instead (tonality); E_KEY_TONALITY: what was written;
    // what couldn't be read (token), a value of the wrong kind (ref), a name nothing answers to (name)
    value: p.value ?? p.input ?? p.tonality ?? p.token ?? p.ref ?? p.name ?? '',
    other: p.input != null ? (p.tonality ?? '') : '',
    beats: p.duration ?? '?',
    meter: p.num && p.den ? `${p.num}/${p.den}` : '?',
    label: p.label ?? '',
  };
}

/** Canon's sentence for a problem with its details (jpFun's from its params: jpFunVars; Canon's own C_ codes given); null when the code has none (show jpFun's message). */
export function jianpuHint(code: string | undefined, vars?: Record<string, string>): { template: string; vars: Record<string, string> } | null {
  const template = code ? JIANPU_HINTS[code] : undefined;
  return template ? { template, vars: vars ?? {} } : null;
}

/** Fill a template's {placeholders}. */
export const fillHint = (template: string, vars: Record<string, string>) => template.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
