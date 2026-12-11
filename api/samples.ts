import { getSamplesStore, handleSamplesRead } from '../src/server/samples/handlers.js';

export function GET(request: Request): Promise<Response> {
  return handleSamplesRead(request, getSamplesStore());
}

export function HEAD(request: Request): Promise<Response> {
  return handleSamplesRead(request, getSamplesStore());
}
