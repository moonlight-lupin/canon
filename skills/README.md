# Claude skills for Canon

`canon/` is a Claude skill (`canon-church-assistant`) that teaches Claude how to work in Canon through the Canon MCP connector: confirm before writing, respect the church's languages, privacy and copyright, and follow the playbooks (plan a service, suggest hymns, check the rota, proofread, catechism series, translations, member care, groups).

The skill only guides Claude. The data comes from the **Canon MCP connector**, so connect that first:

1. In Canon: set the public address in **Settings → Church**, then **Settings → AI / MCP** → enable the server, choose module access, **Save AI access**.
2. In claude.ai: **Settings → Connectors → Add custom connector** → `https://<your Canon address>/mcp` → sign in to Canon and approve.

## Apps that take the skill by themselves (0.24.0)

Canon also offers this skill over the connection itself (the MCP Skills extension, `io.modelcontextprotocol/skills`): the resource `skill://canon-church-assistant/SKILL.md` and its reference files, always the ones that belong to that version of Canon. An AI app that supports the extension needs no installation, and nothing grows old. Claude Code does this from Canon 0.25.0 (Claude Code 2.1.331 or later; for a connector added in claude.ai, 2.1.347 or later): type `/mcp` and choose Canon; **View skills** shows it. The Claude app lists and loads it too (tried on 2026-12-27); if it doesn't by itself, ask it to load the skill. It doesn't in `claude -p`, and on Team and Enterprise plans an owner may have to allow skills from connectors first. For the others, install the folder as below, and again after updating Canon.

## Install in claude.ai (or the Claude desktop app)

1. Zip the `canon` folder so that `canon/SKILL.md` is inside the zip (e.g. right-click → *Send to → Compressed (zipped) folder*).
2. In claude.ai: **Settings → Capabilities → Skills** → **Upload skill**, choose the zip, and turn it on.

## Install in Claude Code

Copy the folder into a skills directory:

```bash
# for every project on this computer
cp -r skills/canon ~/.claude/skills/canon
# or only for one project
cp -r skills/canon <project>/.claude/skills/canon
```

Claude Code also needs the MCP connection, e.g. `claude mcp add --transport http canon https://<your Canon address>/mcp`.

## Keeping it in step

The playbooks mirror the MCP prompts in `server/mcp-prompts.ts` and the agent handbook `docs/AGENT-PLAYBOOKS.md` (also served as the resource `canon://guide/agents`). `tests/mcp-prompts.test.ts` checks that every tool name mentioned in these files exists.
