# Contributing to Flash-Learn

Thank you for your interest in contributing! This file contains a short, actionable guide to get you started.

## Quick Start

1. Fork the repository and clone your fork:

   ```bash
   git clone git@github.com:YOUR_USER/flash-learn.git
   cd flash-learn
   npm install
   ```

2. Copy environment example and edit locally:

   ```bash
   cp .env.example .env
   # Edit .env to set any required local values
   ```

3. Create a feature branch and make changes:

   ```bash
   git checkout -b feature/brief-description
   # Make changes, add tests where appropriate
   npm test               # run tests locally
   npm run lint           # lint (if configured locally)
   ```

4. Commit and open a Pull Request against `main` with a clear description and testing notes.

## Code style & tests

- Keep code type-checked (TypeScript). Run `npx tsc` to verify types.
- Add unit tests for new logic and keep existing tests green.
- Follow simple commit messages (conventional style preferred):
  - `feat:`, `fix:`, `chore:`, `test:`, `docs:`

## Branching & PRs

- Use descriptive branch names: `feature/xyz`, `fix/issue-123`.
- Rebase on `main` before opening a PR and keep changes focused.
- Include screenshots or logs for non-trivial changes.

## Tests

- Run unit tests with:

  ```bash
  npm test
  ```

- For fast iteration, run specific test files:

  ```bash
  npm test -- LearningAgent.test.ts
  ```

## Reporting Issues

- Open issues for bugs or enhancement requests with reproduction steps and expected behavior.
- For security issues, contact repository owners directly (do not open a public issue with sensitive info).

## Local development helpers

- Run CLI commands during development:

  ```bash
  npm run cli -- process https://example.com/article --skip-notion -o ./output
  ```

- To quickly iterate on TypeScript code without a full build, consider using `ts-node` or `ts-node-dev`.

## Thank you

We appreciate your contributions — small improvements and bug fixes are welcome!
