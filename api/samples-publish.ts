import { getSamplesStore, handleSamplesPublish } from '../src/server/samples/handlers.js';

export function POST(request: Request): Promise<Response> {
  return handleSamplesPublish(request, { store: getSamplesStore(), token: process.env.SAMPLES_PUBLISH_TOKEN });
}
