# Agent instructions for AI Inspect

Follow the canonical [Choondrise engineering standards](../Choondrise-Standards/agent-rules/AGENTS.md). Read the applicable rules before implementing, coding, testing, pushing, or verifying.

## Project-specific instructions

- Preserve the approved offline design as the reference for the [desktop pilot](./docs/pilot.md). Use synthetic data in the review and automated fixtures. Keep real documents, credentials, and server state outside Git. Deployment needs separate authorization.
- Read [current project context](./docs/current-context.md) before changing scope. Review the shared React and design standards for renderer changes and the Electron security playbook before adding desktop integration.
- Keep the review shell separate from the workflow renderer and simulated operations. The review build must open from disk without network requests.
- Use `npm run fast` and `npm run slow` to verify the review artifact. Run `npm run policy` on staged paths and `npm run security:static` before pushing. Use `npm run dev` for iterative source review.
