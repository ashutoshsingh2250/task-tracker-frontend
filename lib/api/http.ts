import { requestError } from '../../i18n/request-error';
export type ProblemDetails = {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  errors?: Array<{ property?: string; constraints?: Record<string, string> }>;
  blockers?: Array<{ kind: string; count: number }>;
};

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly problem?: ProblemDetails,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type ApiRequestOptions = Omit<RequestInit, 'body' | 'credentials' | 'cache'> & {
  body?: unknown;
};

export async function apiRequest<TResponse>(path: `/api/v1/${string}`, options: ApiRequestOptions = {}): Promise<TResponse> {
  const response = await fetch(path, {
    ...options,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      Accept: 'application/json, application/problem+json',
      ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers,
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  if (!response.ok) {
    const problem = await readProblem(response);
    throw new ApiError(problem?.detail ?? problem?.title ?? requestError(), response.status, problem);
  }
  if (response.status === 204) return undefined as TResponse;
  const text = await response.text();
  if (text.trim() === '') return undefined as TResponse;
  return JSON.parse(text) as TResponse;
}

async function readProblem(response: Response): Promise<ProblemDetails | undefined> {
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('json')) return undefined;
  try {
    return await response.json() as ProblemDetails;
  } catch {
    return undefined;
  }
}
