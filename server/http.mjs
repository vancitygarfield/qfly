export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function json(response, status, value) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(value));
}

export function checked(work, status = 400) {
  try {
    return work();
  } catch (error) {
    throw new HttpError(status, error.message);
  }
}

export function checkOrigin(request, configuredOrigin) {
  if (request.headers['sec-fetch-site'] === 'cross-site') throw new HttpError(403, 'Запрос с другого сайта отклонён.');
  const origin = request.headers.origin;
  if (!origin) return;
  let valid = false;
  try {
    const url = new URL(origin);
    valid = configuredOrigin ? url.origin === configuredOrigin :
      ['http:', 'https:'].includes(url.protocol) && url.host === request.headers.host;
  } catch {
    // Reject malformed Origin headers using the same response as cross-site requests.
  }
  if (!valid) throw new HttpError(403, 'Запрос с другого сайта отклонён.');
}

export async function readJson(request) {
  if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new HttpError(415, 'Ожидается JSON.');
  }
  const limit = 16_384;
  if (Number(request.headers['content-length']) > limit) {
    request.resume();
    throw new HttpError(413, 'Слишком большой запрос.');
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > limit) {
      request.resume();
      throw new HttpError(413, 'Слишком большой запрос.');
    }
    chunks.push(chunk);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch {
    // Return the same error for invalid JSON and invalid payload shapes.
  }
  throw new HttpError(400, 'Проверьте данные запроса.');
}

export function apiHandler(router, origin) {
  return async (request, response, pathname) => {
    try {
      if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) checkOrigin(request, origin);
      await router(request, response, pathname);
    } catch (error) {
      if (error instanceof HttpError) json(response, error.status, { error: error.message });
      else {
        console.error(error);
        json(response, 500, { error: 'Ошибка сервера. Попробуйте ещё раз.' });
      }
    }
  };
}
