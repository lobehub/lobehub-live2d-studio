import { createFigure } from './figure.ts';

// Browser global for hosts without a bundler (LobePet's renderer loads this file with a <script> tag).
(window as unknown as { PetStudioRig: unknown }).PetStudioRig = { createFigure };
