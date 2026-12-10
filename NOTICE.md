# NOTICE

## Third-party software
- [fflate](https://github.com/101arrowz/fflate) (MIT) — ZIP reading and writing.
- [@lobehub/ui](https://github.com/lobehub/lobe-ui) (MIT), [React](https://react.dev) (MIT), [motion](https://motion.dev) (MIT), [lucide-react](https://lucide.dev) (ISC) — the interface.
- Build and test tooling (not shipped in the bundle): Vite, Vitest, TypeScript, pngjs, `@types/*` — see `package.json` and `pnpm-lock.yaml` for their licenses.

## Ideas and acknowledgements
The rendering passes (stencil-clipped eyes, the bangs' cast shadow, see-through lashes and brows over hair, coupled multi-segment hair physics) follow techniques described in
the open-source project [Misakago/langcore-live2d-studio](https://github.com/Misakago/langcore-live2d-studio) and its documentation. That project has no license file, so **no code or assets were copied**: everything here was written from scratch.
The overall idea (layered parts from an image model, rigged in the browser) follows a demo by [@de_nier_ai](https://x.com/de_nier_ai/status/2130450398960091426).

## Sample assets (not covered by the MIT license)
- `public/sample/nanobanana/` and the screenshots in `docs/assets/`: a character derived from the illustration shown in [@de_nier_ai's demo post](https://x.com/de_nier_ai/status/2130450398960091426), processed with Nano Banana 3 (background removal, relighting) and split into transparent layers with the scripts in `scripts/nanobanana/`. The character design belongs to its original artist. These files are provided only to demonstrate the software; no license is granted for reuse, redistribution or commercial use. If you are the rights holder and want them removed, open an issue and they will be taken down.
- `public/sample/sample-character.*`: an original illustration drawn for this project's tests (MIT).
- Nano Banana is a Google model; check its terms for the outputs you generate with it.
