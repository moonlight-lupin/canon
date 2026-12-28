# Numbered notation (jianpu) for Canon melodies

How to write a song's melody for `canon_melody` and `canon_save_melody`. Canon draws melodies with
[jpFun](https://github.com/madderscientist/jpFun) (Apache-2.0); this is a short guide, in our words, to the part of its
notation a hymn needs. jpFun's own full reference (in Chinese) is its `grammar.md`. This describes jpFun 2.0.0 (Canon
0.25.1). If you know an older version: **parentheses are a slur or a tie** (they moved notes down an octave before), **a
held beat (`-`) takes a word**, and **`@br()` takes no count of lines**. All three are below.

Check every melody with `canon_melody {"source": …}` before saving it. Its problems come back by line and column, in
plain English.

## The shape of a melody

```jianpu
@1(G4)
@meter(4, 4)
N: {
  1 - 1 7, | 6, 5, 1 2 | 3 - - - | @br()
  3 3 3 2 | 1 4 3 - | 2 - - - ||
}
L: Praise {} God, from whom all bless- ings flow; {} {} {} praise him, all crea- tures here be- {} low;
L: 赞{}美真神万福之根，{}{}{}世上万民都当颂{}扬，
```

1. `@1(G4)` is the key: "1 = G". It takes a note name, an optional `#` or `b`, and an octave: `@1(C4)`, `@1(Eb4)`,
   `@1(F#4)`. Octave 4 is the one around middle C.
2. `@meter(4, 4)` is the time signature (`@meter(3, 4)`, `@meter(6, 8)`). Canon draws the key and the time signature (and
   a `@tempo(90)` beside them) on a line of their own above the notes, by itself (from 0.25.5): don't add a `@br()`, an
   empty line or a `@head(…)` for it. A change of key or time among the notes is drawn where it happens. The bulletin prints
   the song's author and composer at the right of that line (from 0.25.6): keep them in the song, not in the melody.
3. `N: { … }` holds the notes. The braces let the notes run over several source lines. **Without them, two `N:`
   lines become two parts sung at the same time**, stacked like a choir score.
4. `L:` lines hold the words, one line per stanza and language. Name each after its stanza — `L(1):`, `L(2):`,
   `L(R):` — so the slides show each stanza's own words with its melody and the bulletin numbers them; a plain `L:`
   goes with every stanza (a one-verse response). A line with Chinese characters is taken as the Chinese one.

## Notes

| Write | Means |
|---|---|
| `1` … `7` | the notes of the scale (do re mi fa sol la ti) |
| `0` | a rest |
| `5,` `5,,` | an octave lower, two octaves lower (a comma per octave) |
| `1'` `1''` | an octave higher, two octaves higher (an apostrophe per octave) |
| `#4` `b7` `n7` | sharp, flat, natural (before the number) |

A plain note is one beat (a crotchet). Then:

| Write | Means |
|---|---|
| `1 -` | the note held one more beat (a minim); `1 - - -` is four beats. A `-` can carry a note over a bar line: `3 - | - 2`. Each `-` takes a word: write `{}` for it |
| `1/` | half a beat (a quaver); `1//` a quarter beat (a semiquaver) |
| `1.` | dotted: one and a half beats; `1/.` a dotted quaver |
| `(5 6)` | a slur: a curve from the first note to the last, for one syllable sung over them. Every note in it still takes a word: write `{}` for each after the first |
| `(5 - \| 5)` | a tie, written the same way: the same note held over, sung as one, also over a bar line or `@br()` |

Write what belongs to a note inside the parentheses, with it: `(1/ 2/)`, not `(1 2)/`. One note alone in parentheses is
pointed out (`W_TIE_SINGLE_ENDPOINT`): `(5)` is **not** a low 5, write `5,`. Square brackets mean nothing. Curves can share a
note: `(1 (2) 3)` joins 1 to 2 and 2 to 3. (The longer form still works: `5@a … 5@b`, with `@tie(a, b)` after the notes.)

Bar lines: `|` a bar line, `||` a double bar (the end), `|:` and `:|` repeat signs.

Each bar should fill the time signature. The first bar may be short (an upbeat), as in `5, | 1 1 2 | 3 - - ||` in 3/4.
`canon_melody` warns about a bar that doesn't fill it.

## Lines

`@br()` starts a new line of music. **Keep the parentheses**: a bare `@br` is ignored without any warning. Break where
the hymnal breaks (usually at the end of a phrase or a line of the words), so the words have room. A whole hymn on one
line is squeezed until its words overlap: when a melody has no `@br()` at all, Canon starts a new line every 4 bars
and says so (`C_AUTO_BREAKS`, a warning) — better to place them yourself.

Write `@br()` with nothing inside. A number inside is the space above the next line, not a count of lines: `@br(2)`
leaves 2 points, so the lines run into each other (the check says so: `C_BR_NUMBER`). For an empty line between two
lines, write `@br() @br()`; for more room above a line, give a size: `@br(2em)`. There is no `@pagebreak()`.

## Words

- Each `L:` line gives one syllable to each note, **to each rest** (`0`) **and to each held beat** (`-`), and to the
  second note of a tie. Only a whole-bar rest (`@rest()`) takes none.
- **A held beat**: write `{}` for each `-` that has words after it, so it gets no word: `5 - - 3` with `L: Lord {} {}
  have`. Without it, the next word is printed under the `-`, and every word after it one place early. The check says so
  (`C_WORDS_UNDER_HELD`, with the first word under a held beat). Held beats at the very end of the melody need nothing.
- **A rest**: write `{}` where the rest is, so it gets no word. Without it, the word meant for the next note is printed
  under the rest, and every word after it one note early. The check says so (`C_WORDS_UNDER_REST`, with the first word
  under a rest).

  ```jianpu
  @1(D4)
  @meter(4, 4)
  N: { 1 1 2 0 | 3 3 2 0 | 1 - - - || }
  L: Hear us, Lord; {} hear our prayer; {} Lord.
  L: 主垂听，{}听祷告，{}主。
  ```
- **Chinese** is split into characters by itself: write the line as it is printed, punctuation included
  (`赞美真神万福之根，`).
- **English**: separate words with spaces, and split a word into syllables with a hyphen and a space: `bless- ings`,
  `crea- tures`. The hyphen is printed.
- **A syllable held over two different notes** (a slur), **or over a tie**: write `{}` for the second note, which gives
  it no word: `(1 2) 3 4` with `L: a {} b c`.
- **Two characters on one note**: wrap them in braces: `{你好}`.
- Keep each `L:` on one source line.
- More words than notes: the words left over are not drawn, and the check says so (`C_WORDS_LEFT_OVER`, with the first
  word left over). Count the syllables against the notes again.
- Don't use `""` (it is printed as two quote marks) or `_` as an empty syllable.
- In the words, `*`, `_` and `^` style what follows (`*italic*`, `**bold**`, `_underlined_`, `^raised^`). To print one
  of them, put a backslash before it: `\*`.

## A second example: 3/4 with an upbeat, quavers and a held syllable

This is a made-up tune, to show the notation:

```jianpu
@1(F4)
@meter(3, 4)
N: {
  5, | 1 1/ 2/ 3 | 2 - 1 | 3 4 5 | 6 - @br()
  5 | 6 5 4 | 3 2 1 | 2 - 7, | 1 - - ||
}
L: Glo- ry be to God our {} King, for his good- ness {} {} let us sing; our prais- es ev- {} er bring.
L: 荣耀尊贵都归{}给天上君王，{}{}同声歌唱赞美主{}圣名。
```

## What Canon checks, and the rules

- `canon_melody {"source": …}` returns `ok` (no errors), the problems (each with `line`, `column`, a `message` in
  English and `jpfun_message`, jpFun's own words in Chinese) and a summary (key, time signature, lines, lines of words).
  Fix every error. Fix the warnings too, unless one is intended (a short first bar).
- `canon_save_melody` refuses a melody with errors. It replaces a song's melody only with `"replace": true`: a
  musician may have typed it, so ask the user first.
- Only songs the administrator allows: public-domain songs, or every song when the church's licence lets it copy or
  arrange the music (Settings → AI / MCP → Library → Melodies). Write the tune the church sings, from its own
  hymnal's sheet music (`canon_sheet_music`, when shared) or from the user. Never write a melody from memory.
- The melody is for the church's musicians inside Canon. Don't pass the jianpu text on outside the conversation.
- `%` starts a comment that runs to the end of the line.
- Chinese-keyboard punctuation in the notes is read as notation ("，" as `,`, "’" as `'`, "－" as `-`, "｜" as `|`,
  full-width digits as digits); `read_as_notation` lists what was. Write the plain characters yourself.
- Far more than a hymn needs is refused (numbers in the thousands, more than 400 bars or 120 lines),
  and a check that takes more than a few seconds is stopped (`C_TOO_SLOW`).
