# Project skills

Claude Code skills used on Night Studio, committed so every contributor's Claude Code session loads them from `.claude/skills/`. They are copies of upstream skills; update one by replacing its folder with the newer upstream version. Oxlint ignores this folder, because the copies stay as published.

| Skill | Used for | Source | License |
|---|---|---|---|
| `vercel-react-best-practices` | React performance: lazy routes, preloading, rendering costs | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) | MIT, as declared in the skill's `SKILL.md`; the upstream repository has no license file |
| `design-taste-frontend` | Art direction and layout for screens | [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) | MIT, see `design-taste-frontend/LICENSE` |
| `unslop` | Making screens look designed rather than AI-generic | Damir Sokolovsky | CC-BY-4.0, see `unslop/LICENSE` |
| `find-skills` | Finding and vetting further skills before installing them | [vercel-labs/skills](https://github.com/vercel-labs/skills) | MIT, see `find-skills/LICENSE` |

The `dataviz` skill (charts, such as the scan coverage donut) is bundled with Claude Code and needs no copy.

`design-taste-frontend/scripts` drives a local headless browser for screenshots and can search public image archives; `unslop/scripts` uses FFmpeg. Neither needs credentials.

Local Claude Code state in `.claude/` (such as `settings.local.json`) stays ignored by Git; only this folder is shared.
