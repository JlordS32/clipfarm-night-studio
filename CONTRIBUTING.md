# Contributing

Thanks for helping. For anything larger than a small fix, open an issue first so we can agree on the approach.

## Set up

Use Node.js 24 or newer.

```powershell
npm ci
npm run dev
```

The [README](README.md) explains how to connect the backend. You do not need it for the tests, which use a stand-in backend with made-up data.

## Before you open a pull request

```powershell
npm run lint
npm test
npm run build
npm run test:e2e
```

- Keep each pull request to one change and say how you checked it. Add a screenshot for anything visible.
- Follow [the design guide](docs/DESIGN.md) for screens and [AGENTS.md](AGENTS.md) for code style.
- Changes that need a new API route also need a pull request in [ClipFarm](https://github.com/JlordS32/clipfarm-backend).
- Never commit `.env` files, API keys, account details or other people's footage.

By contributing, you agree that your work is released under the [MIT License](LICENSE).
