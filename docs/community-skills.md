# Community skills

Codex discovers the vendored skills under `.agents/skills/` when starting a session in this repository.

| Skill | Upstream revision | Use |
| --- | --- | --- |
| [Impeccable](https://github.com/pbakaus/impeccable) | `8bffc9d223d0f884d443320bd5276353df083354` | Ask Codex to run `$impeccable audit` on a named screen. Review the rendered result at mobile widths. |
| [Security Best Practices](https://github.com/openai/skills/tree/main/skills/.curated/security-best-practices) | `49f948faa9258a0c61caceaf225e179651397431` | Ask Codex to run `$security-best-practices` on a named feature or pull request. Run `npm run test:db` for Supabase access rules. |

The Impeccable launcher can download its pinned engine and verify the checksum. For a source-only check, use `.agents/skills/impeccable/scripts/impeccable detect --json src`. For a rendered check, pass the local URL and `--viewport 390x844`. The detector uses exit code 2 for findings. Read the findings in the context of Side Quest's visual style.

Both skill directories include their upstream license. Update either skill by reviewing and replacing its files from an explicit upstream revision, then updating the revision here. Skill files are excluded from application linting.
