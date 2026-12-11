# NOTICE

## Third-party software
- [fflate](https://github.com/101arrowz/fflate) (MIT) — ZIP reading and writing.
- [@lobehub/ui](https://github.com/lobehub/lobe-ui) (MIT), [React](https://react.dev) (MIT), [motion](https://motion.dev) (MIT), [lucide-react](https://lucide.dev) (ISC) — the interface.
- Build and test tooling (not shipped in the bundle): Vite, Vitest, TypeScript, pngjs, `@types/*` — see `package.json` and `pnpm-lock.yaml` for their licenses.

## Ideas and acknowledgements
The rendering passes (stencil-clipped eyes, the bangs' cast shadow, see-through lashes and brows over hair, coupled multi-segment hair physics) follow techniques described in
the open-source project [Misakago/langcore-live2d-studio](https://github.com/Misakago/langcore-live2d-studio) and its documentation. That project is dual-licensed: code under AGPL-3.0, character art under CC BY-NC-ND 4.0. We did not copy its code or assets; the rendering code here was written independently from the described techniques.
The Studio layout also follows that project's information architecture: expression / motion chips, the Params / Layers / Physics inspector tabs, and double-click-to-reset sliders. Credit to LangCore for these UX ideas.
The overall idea (layered parts from an image model, rigged in the browser) follows a demo by [@de_nier_ai](https://x.com/de_nier_ai/status/2130450398960091426).

## Sample assets (not covered by the MIT license)
Every sample asset and its source is listed in [docs/SAMPLE_PROVENANCE.md](docs/SAMPLE_PROVENANCE.md).
- `public/sample/claude/` and the screenshots in `docs/assets/`: an original character ("Claude") created for this project by its maintainers with image generation, then split into transparent layers with this studio. No third-party character is used; it is released under the same MIT license as the code.
- `public/sample/sample-character.*`: an original illustration drawn for this project's tests (MIT).
- Nano Banana is a Google model; check its terms for the outputs you generate with it.
- `public/sample/{moon-pianist,field-reporter,sleepy-fox,blue-fan}{,-ultra}/`: four original characters made for this project by its maintainers with image generation, then split into transparent layers with this studio's own split pipeline (`scripts/pack`). No third-party character is used; released under the same MIT license as the code.
