import { proxyImage } from '../src/server/lobehub/imageProxy.js';

export function GET(request: Request): Promise<Response> {
  return proxyImage(request);
}
