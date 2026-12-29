# Fridge Manager

This is an npm workspace with a React frontend, NestJS API and PostgreSQL on Neon.
Before editing a workspace, read its AGENTS.md. Run commands from the repository root.

## Development

- Use TypeScript in both apps. Keep changes scoped to the requested feature.
- Check README.md and docs/flows/ for the intended behavior. Update affected flow docs when changing contracts.
- Start both apps with `npm run dev`. Use `npm run build` for production builds.
- Run `npm run lint` and `npm run test:cov` after code changes. Append `-w frontend` or `-w backend` for a single workspace.
- Maintain at least 90% coverage for lines, statements, branches and functions in each workspace. Test observable behavior and failure paths. Keep coverage thresholds enabled.
- Keep secrets out of source control, logs and fixtures. Use isolated databases for automated tests.

## Code review

- Always use at least one subagent for every code review. Verify its findings against the code before reporting them.
