import { proxyTrpc } from '../../../src/server/lobehub/proxy.js';

const handler = (request: Request): Promise<Response> => {
  const procedure = decodeURIComponent(new URL(request.url).pathname.split('/').pop() ?? '');
  return proxyTrpc(request, procedure);
};

export { handler as GET, handler as POST };
